#!/usr/bin/env bash
set -eu
: "${STUDEV:?absolute path to pinned StuDev host, with Playwright installed}" "${DIST:?absolute path to pinned staged dist}" "${CHROME:?absolute path to Chrome 151 headless-shell}" "${OUT:?absolute output directory}" "${CANDIDATE:?absolute path to candidate launcher.js}"
cd "$(dirname "$0")"
mkdir -p "$OUT"
for label in A1 B1 B2 A2 B3 A3 A4 B4; do
  if [[ -e "$OUT/$label.json" ]]; then
    python -c 'import json,sys;assert json.load(open(sys.argv[1])).get("ok")' "$OUT/$label.json"
    continue
  fi
  if [[ $label == B* ]]; then
    MATCHED=1 node replay.mjs "$label" "$CANDIDATE"
  else
    MATCHED=1 node replay.mjs "$label"
  fi
done
python score.py "$OUT" > "$OUT/result.json"
