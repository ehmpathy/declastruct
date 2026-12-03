#!/usr/bin/env bash
######################################################################
# .what = wait until the commit meter lets this tree commit, then exit 0
#
# .why  = a sponsor sets the local grant; the global switch above it
#         opens on its own schedule and is never asked for. a driver
#         waits on it, and a shell loop cannot be paved, so the wait
#         lives here
#
# usage:
#   rhx git.commit.uses.await                      # poll every 60s, up to 1500s
#   rhx git.commit.uses.await --every 30 --for 600
#
# guarantee:
#   - reads only; never grants, never asks
#   - exit 0 = meter open (local grant set, global not blocked)
#   - exit 2 = still blocked when --for elapsed; rerun to wait more
######################################################################
set -euo pipefail

every=60
for=1500
while [ $# -gt 0 ]; do
  case "$1" in
    --every) every="$2"; shift 2 ;;
    --for) for="$2"; shift 2 ;;
    --skill|--repo|--role) shift 2 ;;
    -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
    *) echo "✋ ConstraintError: unknown option $1" >&2; echo "   └─ usage: rhx git.commit.uses.await [--every <s>] [--for <s>]" >&2; exit 2 ;;
  esac
done

# poll the meter until it opens or the bound elapses
waited=0
while true; do
  meter="$(npx rhachet run --skill git.commit.uses get 2>&1 || true)"
  if ! printf '%s' "$meter" | grep -qE 'global: blocked|no quota set'; then
    echo "🐢 meter open after ${waited}s"
    printf '%s\n' "$meter" | grep -E 'left:|push:|global:' || true
    exit 0
  fi
  if [ "$waited" -ge "$for" ]; then
    echo "✋ ConstraintError: meter still blocked after ${waited}s" >&2
    printf '%s\n' "$meter" | grep -E 'left:|push:|global:|no quota' >&2 || true
    echo "   └─ rerun: rhx git.commit.uses.await" >&2
    exit 2
  fi
  sleep "$every"
  waited=$((waited + every))
done
