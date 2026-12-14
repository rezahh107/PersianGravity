#!/usr/bin/env bash
# Reconcile only after a successful scan and validation of the exact final commit.
set -euo pipefail
base=${GITHUB_SHA:?}
final=${RADAR_FINAL:?}
remote=${RADAR_REMOTE:?}
repo=${GITHUB_REPOSITORY:?}
branch=${RADAR_BRANCH:?}
api="repos/$repo"
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT

hold() { echo "Radar review HOLD: $*" >&2; exit 1; }

check_refs() {
  local refs main tip
  refs=$(git ls-remote --heads origin refs/heads/main "refs/heads/$branch")
  main=$(awk '$2=="refs/heads/main"{print $1}' <<< "$refs")
  tip=$(awk -v ref="refs/heads/$branch" '$2==ref{print $1}' <<< "$refs")
  echo "base=$main remote=${tip:-absent} expected=$1"
  [[ "$main" == "$base" && "${tip:-absent}" == "$1" ]] || hold 'ref drift or unconfirmed push'
}

# Compare path, operation and full post-image blob, independent of ancestry.
delta() {
  git diff --raw --no-abbrev --no-renames "$1" "$2" -- |
    awk '{print $6, ($5=="A" ? "added" : $5=="M" ? "modified" : "unsupported"), $4}' | LC_ALL=C sort
}

provider_files() {
  gh api --paginate "$api/pulls/$1/files?per_page=100" |
    jq -r '.[] | [.filename,.status,.sha] | join(" ")' | LC_ALL=C sort
}

read_reviews() {
  gh api --paginate "$api/pulls?state=all&head=${repo%/*}:$branch&base=main&per_page=100" | jq -s . > "$dir/pages"
  jq -e --arg repo "$repo" --arg branch "$branch" '
    if type=="array" and length>0 and all(.[]; type=="array")
    then add else error("invalid review list") end |
    if all(.[]; .head.repo.full_name==$repo and .head.ref==$branch and .base.repo.full_name==$repo
      and .base.ref=="main" and (.number|type=="number") and (.head.sha|test("^[a-f0-9]{40}$"))
      and (.state=="open" or (.state=="closed" and has("merged_at"))))
    then . else error("unexpected PR identity or state") end' "$dir/pages" > "$dir/prs"
  open=$(jq -er '[.[]|select(.state=="open")]|if length>1 then error("multiple open PRs") else .[0].number // 0 end' "$dir/prs")
  jq -r '.[] | select(.state=="closed" and .merged_at==null) | .number' "$dir/prs" > "$dir/closed"
  while read -r number; do
    # A branch name or a current head alone cannot establish refused content.
    # Require the original bot snapshot and the frozen pull ref to agree.
    snapshot=$(jq -er --argjson n "$number" '.[]|select(.number==$n and .user.login=="github-actions[bot]")|
      .body | capture("(?m)^Radar snapshot (?<base>[a-f0-9]{40}) (?<head>[a-f0-9]{40})$") | [.base,.head]|join(" ")' "$dir/prs") ||
      hold "ambiguous closure #$number"
    read -r old_base old_head <<< "$snapshot"
    frozen=$(git ls-remote --exit-code origin "refs/pull/$number/head")
    [[ "${frozen%%[[:space:]]*}" == "$old_head" ]] || hold "changed closure #$number"
    ancestor_at_review=$(git merge-base "$old_base" "$old_head") || hold "unknown closure history #$number"
    delta "$ancestor_at_review" "$old_head" > "$dir/refused"
    provider_files "$number" > "$dir/reported"
    [[ -s "$dir/refused" ]] && cmp -s "$dir/refused" "$dir/reported" || hold "unknown closure diff #$number"
    awk 'NR==FNR{seen[$1]=1;next} $1 in seen{print $1}' "$dir/refused" "$dir/pending" > "$dir/overlap"
    [[ ! -s "$dir/overlap" ]] || hold "closed-unmerged #$number covers pending paths: $(cat "$dir/overlap")"
  done < "$dir/closed"
}

check_refs "$remote"
delta "$base" "$final" > "$dir/pending"
if [[ ! -s "$dir/pending" ]]; then
  echo 'No unintegrated observation content. No push or PR creation.'
  exit 0
fi
cat "$dir/pending"
read_reviews
if [[ "$open" != 0 ]]; then
  jq -e --arg sha "$remote" '.[]|select(.state=="open")|.head.sha==$sha' "$dir/prs" >/dev/null || hold 'open head drift'
fi

# Reuse the old tip when its review diff already represents the validated result.
publish=$final
if [[ "$remote" != absent && "$final" == "$RADAR_PRE" ]]; then
  ancestor=$(git merge-base "$base" "$remote")
  git diff --raw --no-abbrev --no-renames "$ancestor" "$remote" > "$dir/old"
  git diff --raw --no-abbrev --no-renames "$base" "$final" > "$dir/new"
  if cmp -s "$dir/old" "$dir/new"; then
    publish=$remote
  fi
fi
check_refs "$remote"
if [[ "$remote" != "$publish" ]]; then
  git push origin "$publish:refs/heads/$branch" || echo 'Push not acknowledged, checking remote'
fi
check_refs "$publish"
read_reviews
if [[ "$open" == 0 ]]; then
  check_refs "$publish"
  gh pr create --repo "$repo" --base main --head "$branch" \
    --title 'chore: record detected upstream observations' \
    --body "Informational DETECTED_ONLY. No package admission or compatibility conclusion. Review required.

Radar snapshot $base $publish" || echo 'Create not acknowledged, checking provider'
  read_reviews
fi
[[ "$open" != 0 ]] || hold 'published observations pending review delivery'
provider_files "$open" > "$dir/files"
cmp -s "$dir/pending" "$dir/files" || hold 'PR files differ from validated observations'
gh api "$api/pulls/$open" | jq -e --arg repo "$repo" --arg sha "$publish" --arg branch "$branch" \
  --arg base "$base" --argjson n "$open" --argjson count "$(wc -l < "$dir/pending")" '
    .number==$n and .state=="open" and .head.repo.full_name==$repo and .head.ref==$branch and
    .head.sha==$sha and .base.repo.full_name==$repo and .base.ref=="main" and
    .base.sha==$base and .changed_files==$count' >/dev/null || hold 'provider readback mismatch'
check_refs "$publish"
echo "Verified review https://github.com/$repo/pull/$open state=open head=$publish base=$base"
