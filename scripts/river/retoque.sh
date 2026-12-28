#!/bin/sh
# Brings the walk retouched in Blender to the page. Save the file in Blender first.
#   sh scripts/river/retoque.sh          the retouched walk
#   sh scripts/river/retoque.sh nuevo 2  makes a file to retouch, with that number, unless there is one
set -e
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}; F="$PWD/out/river/retoque/mujer-del-abrigo-${2:-1}.blend"
if [ "$1" = nuevo ]; then
  mkdir -p out/river/retoque; node scripts/river/walker.mjs out/river/v2/walker.json
  "$B" -b --factory-startup --python-exit-code 1 -P scripts/river/retouch.py -- make out/river/v2/walker.json "$F" 2>&1 | grep -E "saved|Error|existe|knees"
else
  F=$(ls -t "$PWD"/out/river/retoque/*.blend | head -1); echo "$(basename "$F")"
  "$B" -b "$F" --python-exit-code 1 -P scripts/river/retouch.py -- read "$PWD/src/app/river/touch.json" 2>&1 | grep -E "RETOQUE|AVISO|Error|activa"
fi
