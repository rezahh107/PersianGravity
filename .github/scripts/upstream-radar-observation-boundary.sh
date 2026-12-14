#!/usr/bin/env bash
set -euo pipefail

readonly OBSERVATION_PATH_PATTERN='^tools/compatibility/upstream-observations/(gravityforms|gravityflow|gravityview|gravityperks)/[0-9]+(\.[0-9]+){2,3}\.json$'

fail() {
  printf 'Upstream radar observation boundary rejected state: %s\n' "$1" >&2
  exit 1
}

is_allowed_observation_path() {
  [[ "$1" =~ $OBSERVATION_PATH_PATTERN ]]
}

validate_committed_tree() {
  local base_ref="$1"
  local head_ref="$2"
  local metadata path old_mode new_mode old_oid new_oid status base_commit head_commit

  command -v jq >/dev/null 2>&1 || fail 'jq is required for committed observation validation'
  base_commit="$(git rev-parse --verify "${base_ref}^{commit}")" || fail "missing canonical base ref: ${base_ref}"
  head_commit="$(git rev-parse --verify "${head_ref}^{commit}")" || fail "missing candidate head ref: ${head_ref}"

  # Capture the complete NUL-delimited output before consuming it. Process
  # substitution hides the producer exit status from the while loop.
  git diff --raw -z --no-abbrev --no-renames --ignore-submodules=none "$base_commit" "$head_commit" -- > "$records_file" \
    || fail "cannot inspect committed delta: ${base_commit}..${head_commit}"

  while IFS= read -r -d '' metadata; do
    IFS= read -r -d '' path || fail 'malformed git diff record'
    metadata="${metadata#:}"
    read -r old_mode new_mode old_oid new_oid status <<< "$metadata"

    is_allowed_observation_path "$path" || fail "committed non-observation delta: ${path}"
    [[ "$status" == 'A' || "$status" == 'M' ]] || fail "unsupported committed observation status ${status}: ${path}"
    [[ "$new_mode" == '100644' ]] || fail "unsupported committed observation Git mode ${new_mode}: ${path}"
    git cat-file -e "${new_oid}^{blob}" >/dev/null 2>&1 || fail "committed observation is not a normal blob: ${path}"
    git cat-file blob "$new_oid" | jq -e -s 'length == 1 and (.[0] | type == "object")' >/dev/null 2>&1 || fail "malformed committed observation JSON: ${path}"
  done < "$records_file"
}

validate_working_tree() {
  local entry status path
  local -a changed=()

  git status --porcelain=v1 -z --untracked-files=all --no-renames --ignore-submodules=none > "$records_file" \
    || fail 'cannot inspect working-tree status'

  while IFS= read -r -d '' entry; do
    status="${entry:0:2}"
    path="${entry:3}"

    case "$status" in
      '??'|'A '|'AM'|' M'|'M '|'MM') ;;
      *) fail "unsupported working-tree status ${status}: ${path}" ;;
    esac
    is_allowed_observation_path "$path" || fail "non-observation automated mutation: ${path}"
    [[ -f "$path" && ! -L "$path" && ! -x "$path" ]] || fail "working-tree observation is not a normal non-executable file: ${path}"
    changed+=( "$path" )
  done < "$records_file"

  if (( ${#changed[@]} == 0 )); then
    printf 'false\n'
    return 0
  fi

  printf 'true\n'
}

# The live job must not change tracked state, nor leave untracked/ignored
# files other than the explicitly produced scan evidence. Check the same
# snapshot before and after the live operations; no blanket ignored exemption.
validate_read_only_tree() {
  local allow_evidence="${1:-}" entry status path candidate_path
  git status --porcelain=v1 -z --untracked-files=all --ignored=matching --no-renames --ignore-submodules=none > "$records_file" \
    || fail 'cannot inspect read-only tree status'
  while IFS= read -r -d '' entry; do
    status="${entry:0:2}"
    path="${entry:3}"
    if [[ "$allow_evidence" == 'radar-evidence' && "$status" == '??' && -f "$path" && ! -L "$path" ]]; then
      case "$path" in
        radar-evidence/summary.json|radar-evidence/summary.md|radar-evidence/diagnostics/release-headings.json) continue ;;
        radar-evidence/candidates/*)
          candidate_path="tools/compatibility/upstream-observations/${path#radar-evidence/candidates/}"
          if is_allowed_observation_path "$candidate_path"; then continue; fi
          ;;
      esac
    fi
    fail "prohibited read-only tree state ${status}: ${path}"
  done < "$records_file"
}

records_file="$(mktemp)" || fail 'cannot allocate Git record capture'
trap 'rm -f -- "$records_file"' EXIT

case "${1:-}" in
  committed)
    (( $# == 3 )) || fail 'usage: committed <canonical-base-ref> <candidate-head-ref>'
    validate_committed_tree "$2" "$3"
    ;;
  working-tree)
    (( $# == 1 )) || fail 'usage: working-tree'
    validate_working_tree
    ;;
  read-only)
    (( $# == 1 || $# == 2 )) || fail 'usage: read-only [radar-evidence]'
    [[ $# == 1 || "$2" == 'radar-evidence' ]] || fail 'unsupported read-only evidence allowance'
    validate_read_only_tree "${2:-}"
    ;;
  *)
    fail 'usage: <committed|working-tree|read-only> [refs or evidence]'
    ;;
esac
