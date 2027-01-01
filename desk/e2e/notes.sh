#!/bin/sh
# The two parts of notes.mjs and phone-notes.mjs at once: none needs anything of another.   heavy 90 sh desk/e2e/notes.sh <folder for pictures>
cd "$(dirname "$0")/../.." || exit 1
PART=1 node desk/e2e/browser.mjs desk/e2e/notes.mjs "$1" 47965 > "$1/part1.txt" 2>&1 & a=$!
PART=2 node desk/e2e/browser.mjs desk/e2e/notes.mjs "$1" 47966 > "$1/part2.txt" 2>&1 & b=$!
node desk/e2e/browser.mjs desk/e2e/phone-notes.mjs "$1" 47967 > "$1/part3.txt" 2>&1 & c=$!
wait $a; x=$?; wait $b; y=$?; wait $c; z=$?
cat "$1/part1.txt" "$1/part2.txt" "$1/part3.txt"; echo "saving: $x, around: $y, phone: $z"; [ $x = 0 ] && [ $y = 0 ] && [ $z = 0 ]
