#!/bin/bash
# Runs all tests, four at a time, against a local server that it starts and stops itself.
# usage: tests/run-all.sh   or, with the light picture:   PICTURE=light tests/run-all.sh
#        The full output of each test goes to tests/out/log/.
cd "$(dirname "$0")" || exit 1
export PORT=${PORT:-8017}; LOG=out/log${PICTURE:+-$PICTURE}; export LOG; mkdir -p $LOG; rm -f $LOG/*.txt
python3 -m http.server "$PORT" --bind 127.0.0.1 -d .. >/dev/null 2>&1 & SERVER=$!; trap 'kill $SERVER' EXIT; sleep 1
nl -w2 -nrz tests.txt | tr '\t' ' ' | tr '\n' '\0' | xargs -0 -P 4 -I{} bash -c 'read -r n c rest <<< "$1"; node $c $rest > $LOG/$n.txt 2>&1; echo "exit $?" >> $LOG/$n.txt' _ {}
bad=0; i=0
while read -r line; do i=$((i + 1)); f=$LOG/$(printf %02d $i).txt
  if grep -qE 'FAIL|PROBLEMS|ERR|STUCK|open false|closed false|traps: [1-9]|exit [1-9]' "$f"; then echo "FAIL  $line"; grep -E 'FAIL|PROBLEMS|ERR|STUCK|false|traps: [1-9]|Error' "$f" | head -4 | cut -c1-200; bad=$((bad + 1)); else echo "ok    $line"; fi
done < tests.txt
echo "$((i - bad)) of $i passed"; exit $((bad > 0))
