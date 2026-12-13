#!/usr/bin/env bash
# Bounded transport readiness only; later WU008 tests establish host behavior.
set -euo pipefail
[[ $# == 3 && "$1" =~ ^[1-9][0-9]{0,9}$ && "$2" =~ ^http://127\.0\.0\.1:[0-9]{1,5}$ && "$3" =~ ^[1-9][0-9]?$ ]] || exit 2
# The server is started outside this timeout group, and is not killed by it.
# Retain the former 30-second startup budget, not 30 unbounded requests.
timeout --kill-after=1s "${3}s" bash -c '
  while kill -0 "$1" 2>/dev/null; do
    if curl -q --noproxy "*" -fsS --connect-timeout 1 --max-time 2 "$2/" >/dev/null 2>&1; then
      kill -0 "$1" 2>/dev/null
      exit $?
    fi
    sleep 1
  done
  exit 1
' _ "$1" "$2"
