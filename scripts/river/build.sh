#!/bin/sh
# Models the river again from nothing. Needs Blender, ffmpeg and cwebp; about two minutes.
set -e
cd "$(dirname "$0")/../.."; S=scripts/river; T=out/river/v2; APP=${BLENDER:-/Applications/Blender.app/Contents}
B="$APP/MacOS/Blender -b --factory-startup --python-exit-code 1"; PY=$(ls "$APP"/Resources/*/python/bin/python3.* | grep -v config | head -1); mkdir -p $T/tex public/river
want() { [ -z "$ONLY" ] || case ",$ONLY," in *,$1,*) true;; *) false;; esac; }
want sprays && { seq 0 8 | xargs -P 3 -I{} sh -c "$B -P $S/sprays.py -- {} >$T/log-spray{}.txt 2>&1"; }
want atlas && { ffmpeg -v error -y $(for c in 0 1 2 3 4 5 6 7; do echo -i $T/tex/cell$c.png; done) -filter_complex "$(for c in 0 1 2 3 4 5 6 7; do printf "[$c]scale=512:512:flags=area[o$c];"; done)[o0][o1][o2][o3][o4][o5][o6][o7]xstack=inputs=8:layout=0_0|512_0|1024_0|1536_0|0_512|512_512|1024_512|1536_512" -frames:v 1 -pix_fmt rgba $T/tex/atlas.png; }
want plants && "$PY" $S/plants.py
want foliage && "$PY" $S/foliage.py
want world && "$PY" $S/world.py
want props && { printf '%s\n' raft moored quay lawn bridge | xargs -P 5 -I{} sh -c "$B -P $S/props.py -- {} >$T/log-{}.txt 2>&1"; }
want canopy && $B -P $S/canopy.py >$T/log-canopy.txt 2>&1
want pictures && { rm -f public/river/*.webp; "$PY" $S/bleed.py $T/tex/atlas.png 2048x1024 $T/tex/atlas-full.png; "$PY" $S/bleed.py $T/tex/leaf.png 1024x1024 $T/tex/leaf-full.png
  cwebp -quiet -exact -sharp_yuv -q 82 -alpha_q 90 $T/tex/atlas-full.png -o public/river/sprays.webp & cwebp -quiet -exact -sharp_yuv -q 84 $T/tex/leaf-full.png -o public/river/leaves.webp & cwebp -quiet -q 78 $T/tex/canopy.png -o public/river/forest.webp & cwebp -quiet -q 72 -resize 512 512 $T/tex/cell8.png -o public/river/meadow.webp & wait; }
want pack && "$PY" $S/pack.py
ls -la public/river
