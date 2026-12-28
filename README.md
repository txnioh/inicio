# inicio

Minimal portfolio for Antonio J. Gonzalez (txnio).

## Jumper

`/jumper` runs KingKong Robotics' original Rust controller and trained ONNX
policies against its 22-joint CAD model in MuJoCo. WASD walks, J/L turns, Space
requests the trained jump, and R resets. The minimal settings menu holds the
other policies, view and appearance controls. Physics uses the upstream servo
limits and contact parameters; physical hardware calibration remains unverified.
See [the playground guide](docs/jumper-playground.md) for provenance and validation.

## Carrete

Carrete opens on Antonio’s archive. **Your photos** opens the device’s native
photo/file selector, a folder selector where supported, or a drop area. Visitors
can add up to 200 photos (40 MB per file), switch between Antonio’s collection
and their own, and clear their selection. Photos are processed in this tab only:
there are no uploads, accounts, or persistent gallery permissions. Reloading or
leaving Carrete clears the personal roll. Folder selection includes subfolders;
unsupported files and duplicates are reported without replacing the current roll.
HEIC/HEIF decoding depends on the browser; JPG, PNG, and WebP are alternatives.
Two files are decoded at a time. Local previews are capped at 512 px and viewer
images at 1600 px; object URLs are released on clearing or leaving the page.

The infinite grid assigns new cells using nearby-photo separation and recency,
with shuffled ties. Photos keep their coordinates during nearby return journeys;
a 4096-cell cache bounds memory, so sufficiently distant revisits may be rearranged.
Wheel and keyboard movement ease toward their destinations; direct dragging
retains time-based inertia. Reduced motion skips easing and inertia.
Run `node --test scripts/test-carrete-grid.mjs` with Node 24+ to check distribution,
six travel directions, small collections, return trips, and cache eviction.

`/carrete` is the photography and film archive, linked from the homepage. Its
intro adapts the radial lens and RGB dispersion from VGPU Lab's `ripple-12`
study to an orbit of circular photographs, with deformation and RGB dispersion
limited to the left and right sides. The grid repeats the
collection in both directions and only mounts the tiles around the viewport.
Tap or click the intro composition to enter once loading completes. There is
no visible entry label, drag hint, or grid navigation footer on either screen size.
Drag with a mouse or touch, or use a trackpad. Keyboard
arrows pan, Home recenters, and Enter opens the central photograph. The viewer
supports left/right arrows and Escape.

**Search** finds photos and films by content, with text in any supported language
or a reference photo. EmbeddingGemma 2 runs in a dedicated WebGPU worker using
Transformers.js 4.3.1. The text and vision encoders download only on the first
search (about 284 MB in q4, plus the runtime), and the browser caches the model.
Photos are embedded from their pixels; films use six evenly spaced frames from
the existing volume atlases. The audio encoder is not loaded. Queries and personal
photos are processed locally and never uploaded. Media vectors remain in memory
for this Carrete session; changing collections clears the results, and clearing
personal photos removes their vectors. Search requires a browser with WebGPU.
Results filter the existing grid and retain its photo and video viewer; **Show all**
restores the collection. Failed media can be retried with another search, and an
empty result offers a new query. Run `node --test scripts/test-carrete-search.mjs`
for cosine ranking, collection isolation, empty results and invalid vectors.

The intro shows a small, muted percentage based on successfully decoded
archive items. Opening Frames shows the same indicator beneath the mode switch,
using the actual number of prepared samples; changing sample counts or loading
a local video uses it too. Atlas processing yields between batches so progress
can paint and cancellation stays responsive, including with cached files.

The circles fade and grow into their orbit in sequence. Grid images use a short
opacity fade, with no masks, staggered delays, or per-image visibility observers.
Two extra rings of decoded tiles are prepared before the plane moves.
Pointer capture belongs to the grid from the start of a gesture, so crossing or
recycling a photograph cannot interrupt a touch drag. Taps open the viewer;
drags never open a photograph. Movement uses requestAnimationFrame and elapsed-time
inertia, following the display refresh rate rather than a fixed 60 Hz timer.
Actual frame rate depends on the browser, device, and power settings.

Photographs expand from their position while the surrounding grid recedes,
and return to their original tile on close. The **Ajustes** button is available
in both views: switch between Entrada and Grid, tune the circle entrance,
orbit and intro glass lens, or change the grid fade duration. Replay previews
the entrance without downloading the collection again or resetting the grid position.
Settings persist locally in this browser and can be restored with Restablecer;
defaults and slider limits live in `src/app/carrete/settings.ts`.

Video tiles contain real, paused players with no poster image. Opening expands
the same tile and starts its existing player (muted if the browser blocks audible
playback). Closing pauses and returns that same element, preserving its decoded
frame and playback position. The grid and playback view always retain that
player, including original black opening frames. Native controls
remain hidden on mobile and desktop; only the selected player runs.
The selected tile stays mounted during viewport changes. Repeated tiles and
tiles recycled by the virtual grid restore the saved playback position.
Focus returns to the grid without outlining the tapped photograph.

Opening a video offers a **Frames** view: a continuous space/time volume of the
clip. Its WebGL 2 renderer interpolates a 3D texture rather than drawing separated
planes. The selected time divides the solid played interval from the transparent
upcoming interval, using the continuous sampling approach in
[Video Summagator](https://video-summagator.v2space.workers.dev/). The current image
stays at its physical depth and uses the original video player when decoded;
it cannot draw through the volume in front of it.

The Tweakpane panel replaces the previous frame editor. It offers the same groups
as the reference: Video source (Carrete or a local file, Samples), Timeline (time,
play, speed and return to start), Transparent volume (depth, frame outline,
density and brightness), and Camera (automatic rotation, reset and front view).
Samples offers 96, 160 or 240 temporal samples at the same image resolution.
Carrete selects Lite or High automatically from the device and connection, with
no quality selector or saved manual override. This sets the initial sample count
(96 for Lite, 160 for High), without reducing the source video's resolution.
Drag to orbit, scroll or pinch to zoom, use Left/Right to step through time,
Space/Enter or a tap to play/pause, and R to reset the camera. Mobile has a compact
play/scrub control. The **Video** switch returns to the archive player at the same
position. Local files are decoded in the browser and never uploaded.

Video and Frames share the same transparent viewer, blurred gallery background,
stage bounds, header and footer. The View Transition API blends only the video and
volume once the samples are ready; the gallery stays fully visible throughout,
without a white flash. It has an immediate fallback for reduced motion or browsers
without support. Controls start hidden; opening them overlays a white panel with
soft, blurred edges without moving the model. The volume preserves alpha so the
gallery remains visible through the unplayed interval.

Defaults are depth 4, density 0.88, brightness 1.70, with frame outline and auto
rotation off. Each entry opens fully filled in front view, then moves to 30%
filled and the angled camera (22° / 42°) over 700 ms. Playback starts from that
30% position and grows the solid interval. Clicking during the entrance skips
straight to 30%; reduced-motion preferences skip the animation too.

Run `npm run volume:carrete` (FFmpeg and ffprobe required) when videos change.
The checked-in `*-volume/` atlases provide 240 uniformly spaced samples, at up to
320 pixels on the longest edge, including the beginning and end. Smaller sample
counts select from these atlases without shrinking the images. Atlases load only
on entering Frames. Sampling can be retried or cancelled, GPU resources are
released on exit, and a selected-frame fallback remains available without WebGL 2.
Legacy `*-frames/` assets and their generator remain available but are not used by
the continuous viewer.

The collection contains **47 photos and 12 videos from [@txnioh](https://www.instagram.com/txnioh/)**:
all slides of the 22 profile publications, including six reels and six videos
inside carousels. Post permalinks, slide positions, dimensions, descriptions and embedded tiny previews are recorded
in `src/app/carrete/instagram.json`; optimized WebP files live in
`public/carrete/instagram/`, alongside MP4 clips and their WebP covers. Images retain their original aspect ratio, are at
most 1600 px on the longest edge, and load entirely from this site. There is no
Instagram embed, login requirement, or dependency on expiring Instagram CDN URLs.
To add more media, update `collection` in `src/app/carrete/media.ts`:

```ts
{ id: 'photo-01', type: 'image', src: '/carrete/photo-01.webp',
  width: 1600, height: 1067, alt: 'A description of the photograph',
  preview: '/carrete/photo-01-preview.webp', title: 'Optional title' }

{ id: 'film-01', type: 'video', src: '/carrete/film-01.mp4',
  poster: '/carrete/film-01.webp', width: 1920, height: 1080,
  alt: 'A description of the film', preview: '/carrete/film-01-preview.webp' }
```

Use the real dimensions: the grid and viewer preserve their aspect ratio.
The loader downloads and decodes photographs and the decorative orbit's covers
before enabling entry. Mounted video tiles preload metadata and decode their
initial paused frame; opening reuses the player without assigning a new source.
The orbit's covers are never used as grid or viewer video posters.
MP4 files use H.264, preserve available audio, and put metadata first for
progressive playback. Progress counts successful
pieces, not elapsed time. Tiny previews make the orbit available while the
full collection loads. Failed files can be retried or skipped explicitly.

The effect uses WebGL without an extra dependency, falls back to a 2D orbit
when unavailable, pauses in background tabs, and stops after entry. Reduced
motion uses a still composition and disables inertia and transitions.

## River

`/river` is a bend of the river at Yangshuo, modelled in 3D from one phone photo and drawn
with three.js in the manner of an anime adventure game (what miHoYo has told about Genshin
Impact: fresh, bright and clean). No material of the game is used. The photo decides what is
there: its camera was read off the picture (horizon, lens, 14.5 m above the water), and an
upright window opens on the same frame. Peaks, banks, landing, raft, tents, balloon and
branches stand where it shows them, in its colours and under its cloudy sky. Only what it
does not show, such as the bridge under the viewer and the valley behind, is made up.

`scripts/river` builds it with Blender: bunches of leaves as masks without colour
(`sprays.py`), trees and bamboo in up to four levels of detail (`plants.py`), boulders
(`boulders.py`), the valley, its peaks and where everything stands (`world.py`), the raft,
landing and bridge with the open sky each corner sees (`props.py`, `solid.py`) and
the climber in front (`foliage.py`). `pack.py` joins them in `public/river/river.bin`.

In the page, `light.ts` has the shaders: a veiled sun ahead and to the left, so that peaks turn
to silhouettes and leaves light through, and three hand-picked tones for each
kind of leaf and stone. `scene.ts` has the rest. Shade is drawn once into three maps (river,
peaks, raft), since only the raft moves and its map travels with it. The river is drawn from
a second view from below, and slow machines get fewer pixels.

The people start from four of pixiv's sample models for VRoid Studio: Sendagaya Shino, Sakurada
Fumiriya, HairSample_Female and HairSample_Male, all [CC0](https://vroid.pixiv.help/hc/en-us/articles/4402614652569).
`vroid.py` takes them apart and lays heads, hair, hands and clothes on 88 bones of our own; it
closes a dress into a coat, draws a hoodie out into a parka and fits life jackets, packs and hats
over them. `paint.py` turns their painted cloth and hair into folds that any colour can tint. Beside
the bones a pose moves there are helpers: half joints that keep the volume of a bent knee or elbow,
twists along the arms, fingers, eight chains round the waist for a coat and others for long hair
(`people.py`). `people.ts` moves them with takes of a real person from
[100STYLE](https://www.ianxmason.com/100style/) by Ian Mason ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)),
changed as follows. `mocap.py` finds the steps in a take, keeps eight cycles in a row and says them again in the angles of our
skeleton, in parts of a leg; the page fits them to each body and pace, widens the arms and the hips of women a little, and adds
the fingers, which were not recorded. How a foot travels between two prints is kept apart from where they are, as
[Valve did](https://history.siggraph.org/wp-content/uploads/2022/06/2021-Talks-Heuvel_The-Right-Foot-in-the-Wrong-Place.pdf) for Half-Life: Alyx. The walk of the woman in the long coat can be
gone over by hand: `sh scripts/river/retoque.sh nuevo` makes `out/river/retoque/mujer-del-abrigo-1.blend`, with controls and an empty layer
over the recording, and `sh scripts/river/retoque.sh` brings what was changed to `touch.json`. A foot on the ground is fixed to the world and the legs are solved to
reach it, so it does not slide when its owner walks, turns, stops or sets off; coats and hair are
simulated and kept out of the legs and the back. `cast.ts` says who is there, dressed how, where
they go and where they stop.

`lens.ts` is the camera. The valley is drawn on a film with room above white, and then come
shafts of light (a walk through the shade map in the haze), a glow made of a pyramid of blurs
without threshold, the red-orange fringe of film, a soft curve with cool shade and warm light,
darker corners and grain 24 times a second.

```bash
scripts/river/build.sh                  # everything, about two minutes
ONLY=props,pack scripts/river/build.sh  # some of the steps
```

The models and the takes are not kept here. For `ONLY=moves`, put the `FW` and `ID` files of the styles named in
`mocap.py`, and `Frame_Cuts.csv`, from [Zenodo](https://zenodo.org/records/8127870) into `out/river/mocap`. For `ONLY=people`, unzip each one from
[OpenGameArt](https://opengameart.org/content/vroid-studio-cc0-models) into `out/river/vrm/<name of the zip>`
and its pictures, as PNG files under their own names, into `out/river/vrm/tex/<name of the zip>`.

## MiOlivo

`miolivo/` is a separate Vite app: a tree-by-tree digital twin of an olive farm, in Spanish, running on a simulated farm in Jaén. See [miolivo/README.md](miolivo/README.md).

## Writing

Read the [editorial guide](docs/writing-style.md) before drafting an article or designing its demos. It records the reference structures, writing rules, section template, and review checklist used in Inicio.

The first article, **Making SVG feel like ink**, lives at `/writing/ink`. It explains the drawing technique through interactive demos, without code blocks or source downloads. The demo uses synthetic curves rather than economic predictions.

## Identity

The mark is the pixel robot. The favicon SVG/ICO/PNG files and the Apple touch icon draw its face on a 16 × 16 grid, with a light outline that only shows on dark tabs; the 1200 × 630 social preview draws the robot from `src/app/robot/sprites.ts`. They are linked in `index.html`, with a version in each URL to refresh cached copies: change it when the drawings change. The earlier ink circle remains in `public/identity/`.

Regenerate them with `node --experimental-strip-types scripts/render-identity.mjs` (verified with Node 24). The script uses Sharp and Canvas from the workspace runtime; `INK_RENDER_NODE_MODULES` can point to another installation. These packages are not added to the website bundle.

## Development

### Neural animation

`/neural` has two manually controlled pixel-art scenes, based on
[DotCSV's neural network video](https://x.com/DotCSV/status/2102737776219168939)
and [Scr44gr's rabbit animation](https://x.com/Scr44gr/status/2102772799248986562).
The neural scene uses an eight-second cycle with blue forward propagation,
probability bars and pink gradients flowing backward. The diffusion scene uses
a 24-second cycle with a typed caption, conditioning paths, network pulses and
ten noise-removal passes. It visually reconstructs the selected image; it is
not a text-to-image model. The default rabbit is original procedural pixel art.

Play/pause is the only playback button; Space also works outside form fields.
Both scenes start paused and play original synthesized effects synchronized to
the audio clock. Background tabs suspend playback. Inputs never change
automatically: choose a reference example, draw in the preview, select a shape,
type literal text or open a local image. Color and the digit target can also be
changed manually. Editing an input pauses and resets the scene. Double-click
the drawing preview, or focus it and press Delete, to clear it. Images stay in
the browser and are never uploaded.

The `784 → 16 → 16 → 10` ReLU/softmax network was trained from scratch on all
60,000 MNIST training images with Adam (12 epochs, seed 42). Its held-out test
accuracy is **95.30% on 9,993 images**. The reference examples replay recorded
forward passes, cross-entropy gradients and SGD updates. Custom inputs run
inference and calculate gradients in the browser using the exported weights in
`public/neural/model.json`; they do not persistently retrain the model. The
classifier recognizes digits 0–9, so shapes, photos and non-digit text are still
assigned one of those ten classes. The same seven handwritten images
as the reference were identified in MNIST: test indices 409, 1551, 996, 7435,
1374, 4068 and 1800. These seven demonstration images are excluded from held-out
evaluation before their recorded updates. All predictions are the model's actual
outputs, including the final misclassification of a 6 as a 4.
The displayed input column selects
14 of 784 real pixels. Intensities are normalized per layer, and the largest
gradients are emphasized for legibility. Each recorded update reduces its
example's cross-entropy loss. Full metrics, source indices, activations, displayed
weights and gradients are in `public/neural/training.json`.

To regenerate, install NumPy in your Python environment, download the four IDX
gzip files from the [MNIST mirror](https://github.com/cvdfoundation/mnist) into a
directory as `train-images.gz`, `train-labels.gz`, `test-images.gz`, and
`test-labels.gz`, then run:

```bash
python3 scripts/train-neural.py --data-dir /tmp/inicio-mnist
```

The demo loads its data and renderer only when `/neural` is visited.
To export the same canvas and synthesized audio as a clean 56-second, 1080p,
60 fps MP4, use Node 24+,
FFmpeg and `@napi-rs/canvas`: `node scripts/render-neural.mjs`. The default output
is `out/neural/mnist-pixel-training.mp4`; `NEURAL_CANVAS_MODULE` can point at a
bundled Canvas package without adding a website dependency.

```bash
npm install
npm run dev
```

## Production and performance

`npm run build` renders the homepage into `dist/index.html`, including its small
stylesheet. React hydrates that HTML in the browser. `dist/app.html` is the client
shell for the article and unknown routes; the Vercel rewrites and Vite preview
middleware select the appropriate document. A different static host needs the
same fallback to `app.html` for non-home routes.

Measure the production build with Chrome and Lighthouse:

```bash
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
# In another terminal (Chrome must be installed):
npm run perf
```

The audit pins Lighthouse 13.4.1 and runs three cold loads per device, sequentially.
JSON reports and a summary go to `out/performance/`. Pass a URL to measure a
deployed build: `npm run perf -- https://txnio.com/`.
See [the measured results](docs/performance.md).

Original artwork and the original WOFF font are retained for production scripts.
Regenerate responsive covers, logos and textures with
`node scripts/optimize-images.mjs`; it uses the same Sharp runtime and
`INK_RENDER_NODE_MODULES` override as the identity renderer. The checked-in WOFF2
fonts need no build dependency. The Latin subset retains all variable weights;
the complete WOFF2 remains available for other characters. Track duration and
vinyl-label color are stored in `src/app/music.ts` so neither audio metadata nor
canvas image analysis is required on page load.
