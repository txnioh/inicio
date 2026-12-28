#!/bin/sh
# Models the river again from nothing. Needs Blender, ffmpeg and cwebp; about two minutes.
set -e
cd "$(dirname "$0")/../.."; S=scripts/river; T=out/river/v2; APP=${BLENDER:-/Applications/Blender.app/Contents}
B="$APP/MacOS/Blender -b --factory-startup --python-exit-code 1"; PY=$(ls "$APP"/Resources/*/python/bin/python3.* | grep -v config | head -1); mkdir -p $T/tex public/river
want() { [ -z "$ONLY" ] || case ",$ONLY," in *,$1,*) true;; *) false;; esac; }
want sprays && { seq 0 7 | xargs -P 3 -I{} sh -c "$B -P $S/sprays.py -- {} >$T/log-spray{}.txt 2>&1"; }
want atlas && { ffmpeg -v error -y $(for c in 0 1 2 3 4 5 6 7; do echo -i $T/tex/cell$c.png; done) -filter_complex "$(for c in 0 1 2 3 4 5 6 7; do printf "[$c]scale=512:512:flags=area[o$c];"; done)[o0][o1][o2][o3][o4][o5][o6][o7]xstack=inputs=8:layout=0_0|512_0|1024_0|1536_0|0_512|512_512|1024_512|1536_512" -frames:v 1 -pix_fmt rgba $T/tex/atlas.png; }
want plants && "$PY" $S/plants.py
want foliage && "$PY" $S/foliage.py
want boulders && "$PY" $S/boulders.py
want world && "$PY" $S/world.py
want props && { printf '%s\n' raft moored quay lawn bridge | xargs -P 5 -I{} sh -c "$B -P $S/props.py -- {} >$T/log-{}.txt 2>&1"; }
# The four sample models for VRoid Studio are not kept here: see README for where they come from.
want people && { "$PY" $S/paint.py; cwebp -quiet -exact -sharp_yuv -q 86 -alpha_q 92 $T/tex/people.png -o public/river/people.webp
  printf '%s\n' wLong,wBob wTail,wHat,mHat,wPhone,mPhone mShort,mPart wJacket,wVest,mVest wCoat,wPack,mPack mJacket,mCoat,bones | xargs -P 6 -I{} sh -c "$B -P $S/vroid.py -- {} >$T/log-{}.txt 2>&1"; }
want moves && "$PY" $S/mocap.py
want pictures && { rm -f public/river/sprays.webp public/river/leaves.webp; "$PY" $S/bleed.py $T/tex/atlas.png 2048x1024 $T/tex/atlas-full.png; "$PY" $S/bleed.py $T/tex/leaf.png 1024x1024 $T/tex/leaf-full.png
  for n in atlas:sprays leaf:leaves; do cwebp -quiet -exact -sharp_yuv -q 84 -alpha_q 92 $T/tex/${n%:*}-full.png -o public/river/${n#*:}.webp & done; wait; }
want pack && "$PY" $S/pack.py
ls -la public/river
