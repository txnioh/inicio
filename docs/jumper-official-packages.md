# Jumper in the official simulator

Marea, Qinghua, the two downhill runs and the ink studio as packages for KingKong's toolkit
([jumper-design](https://github.com/KingKongRobotics/jumper-design), protocol
v0.6), which the [BE UNLIMITED simulator](https://beunlimited.me/en/simulator)
loads under *Appearance / Scene → Load mine*:

| File | Kind | What it is |
| --- | --- | --- |
| `marea-v1.skin` | `kk-skin-package/3` | Marea: the original shell with two antennae and round eyes, four shell colours, recoloured limbs |
| `qinghua-v1.skin` | `kk-skin-package/3` | Qinghua (青花): Jumper as Ming blue-and-white porcelain, a lid knob and pale-cobalt eyes, porcelain limbs |
| `jumper-street-run.map` | `kk-scene-package/2` | *Calle*: the obstacle street, skateboard, Marea as default robot |
| `jumper-coast-road.map` | `kk-scene-package/2` | *Costa*: the coast road, longboard, Marea as default robot |
| `jumper-ink-studio.map` | `kk-scene-package/2` | The ink studio at crab scale: 米字格 sheet with 永, the four treasures, Qinghua as default robot |

All five pass jumper-design's `verify-package` against the trusted `jumper`
profile, with MuJoCo loading. The maps also pass its default-robot composition
and spawn-support audit. Those checks cover package integrity and model
loading. They do not establish visual fidelity in the website renderer,
controller behaviour there, or anything physical.

## Marea

`marea_shell.py` builds the shell in original CAD millimetres: the baseline
upper shell, plus antennae and eye discs placed as in `src/app/jumper/marea.ts`.
It also writes a 4-colour AMS 3MF whose triangles match the STL exactly; that
is how `assemble` takes shell colours. `marea_assemble.py` runs jumper-design's
own `assemble`, adding visual-only colour overrides for every other part.

Results: seam p95 0.07 mm (limit 0.25), whole robot 41 links and 22 joints,
URDF matching MJCF, and masses, inertia and collision unchanged. The eyes are
part of the shell visual, because a `.skin` may only recolour the display
module.

## Qinghua

Made by jumper-design's appearance workflow: three distinct candidates were
rendered on the real model (墨客 ink scholar, 青花 porcelain, 乌纱 official's
hat, in `output/costume/`) and the author chose 青花, then asked for more
detail; `output/costume/selection.json` records the choice.

The decoration follows the zones of Yuan and Ming jars (references below): on
the lid, a double-lotus medallion ringed with pearls inside a four-lobed cloud
collar (云肩) of ruyi lappets holding lotus sprays, with cross-shaped clouds
between them; hanging ruyi heads on the shoulder; a scrolling lotus (缠枝莲) on
the belly; pointed lotus-petal panels (莲瓣) below; a classic scroll at the
foot. Outlines are dark cobalt and fills a pale wash, in four AMS colours
(white glaze, cobalt, pale wash, heaped cobalt).

The CAD shell is made of long sliver triangles. Painting those per triangle,
even after splitting them, gave saw-toothed edges and hatching on curves. So:

- In the browser (`qinghua.ts`) the design is a GLSL function evaluated per
  pixel on the original smooth shell, four samples per pixel: no triangle shows.
- For the `.skin`, which can only colour triangles, `qinghua_shell.py` ports
  that function line by line, remeshes the shell isotropically with pymeshlab
  (near-equilateral triangles, 0.62–1.12 mm edges, within 0.03 mm of the CAD
  surface, no T-junctions) and gives each triangle the majority colour of seven
  samples (335k faces). Edges still step by about a millimetre: that is the
  limit of per-triangle colour. The jewel lid knob and the eyes are part of the
  shell; the browser draws an animated pixel face instead of the eye discs.

`qinghua_assemble.py` runs `assemble` with `faces=400000`, so the paint is not
simplified, and recolours the limbs (porcelain white, pale-wash hips and upper
arms, cobalt pads, deep cobalt joints).

Results (v1.1.0): seam p95 0.07 mm (limit 0.25), whole robot 41 links and 22
joints, mass, inertia and collision unchanged, `verify-package` with the
trusted profile and MuJoCo passing; package 21 MB. Renders:
`output/qinghua-skin/`.

References: the [Royal Collection jar and cover](https://col.rct.uk/collection/1125/jar-and-cover)
(ruyi-head bands, lotus-petal foot band), [LACMA's Yuan plate](https://collections.lacma.org/object/18480)
(cloud-collar panels), [Christie's early meiping](https://www.christies.com.cn/lot/lot-214036)
(lotus lappets, cloud lappets on the shoulder) and
[Hongzhi jars](https://orientalceramics.com/product/pair-of-hongzhi-jars-and-covers/) (lotus scrolls between ruyi-head borders).

## The runs: a drop-in start

jumper-design accepts only world-fixed ground under a spawn, so Jumper cannot
start on the rolling board as it does on the site. The maps use a drop-in
instead (`dropin.ts`):

- **Start.** Jumper starts on a fixed platform beside the board, level with
  the deck. The board waits on a level top added to both runs (`road.flat`,
  `coast.flat`), its front wheels 3 cm from the start ramp's clean edge.
- **Board.** A chock behind the back wheels (wheels only) keeps the board from
  rolling backwards. The platform touches only the robot, so the deck cannot
  rub along it.
- **Boarding.** Hold **D** (step right) until Jumper is centred on the deck.
  Its weight tips the board over the edge. Steer by leaning (roll: U / O).
- **Wider deck.** The deck is 60 cm wide in the maps (44–46 cm on the site),
  with the trucks widened to match. On the site, a host-side rider keeps Jumper
  centred; the official simulator has no such rider. On the narrow deck,
  Jumper drifted about 10 cm, put a foot on the road and stopped the board.

`node scripts/jumper-design/test-dropin.mjs calle|costa` drives this with the
shipped controller, policies, motor model and MuJoCo, with no applied forces.
The board waits unloaded, starts once Jumper is on, and rides at about
2.5 m/s. It stops after about 6 m against the first cone on *Calle*, and after
about 8 m against the curb at the first bend on *Costa*: those need steering.
Jumper stays on the deck in both. These are runs in the site's simulator; the
official simulator has not been tested.

The site's own runs are unchanged where the board rides. They gain the level
tops above their start ramps. On the coast, the road boxes on either side of
the ramp edge no longer overlap it, and the grade has no blend there.

## The ink studio

The official simulator has no ink, no brush physics and no code of ours, so
the studio cannot copy strokes there. `build_studio.py` makes it a scene
instead, about eight times real size so Jumper walks on the scholar's desk:

- A 3 m sheet of xuan paper on a felt mat, with a 米字格 grid (solid border,
  dashed cross and diagonals) and 永 in ink. 永 follows the model strokes of
  `brush.ts` `example('yong')`, swept with a width that follows the pressure.
  It is not a copy painted by the simulated brush.
- A 白文 seal in the lower-left cell, with a small 永 cut into it.
- Around the paper: two zitan paper weights (5 cm high, to step over), the duan
  ink stone with its pool and ink stick, the five-peak celadon brush rest with a
  brush across it, the blue-and-white brush pot with three spare brushes, and
  the seal set.
- A loose brush (free body, 0.55 kg) beside the start, for Jumper to push.

Paper, grid, ink and seal are flat display-only meshes on the collision plane.
The weights, ink stone, brush rest (stepped hidden boxes under its
silhouette), brush pot and seal set collide. Jumper starts at (-2.7, 0) facing
the paper. `verify-package` (trusted profile, MuJoCo) and `compose_default`
with Qinghua pass, with no severe spawn contacts. Neither walking nor pushing
the brush has been tested in either simulator. The thumbnail is a native
MuJoCo render, not from the website renderer.

## Scenery

`extract-runs.ts` takes every mesh the site draws, in world coordinates. The
coast ground's shader colour becomes per-vertex colour (`terrainMaterial.ts`'s
formula without its fine grain), clustered into 14 flat colours. A `.map`
carries flat materials only, and the website renderer's fixed `be-web/1` fog
(6–16 m) will haze the distant coast. The sky and the stopper boom are left
out. Native MuJoCo sizes its near clip from the coast's ~3 km extent (about
56 m), so a native viewer close to Jumper needs a smaller `znear`.

## Regenerate

```sh
npm run dev   # port 5191
node scripts/jumper-design/export-runs.mjs RUNS_DIR
# In a jumper-design checkout (git lfs pull; pip install -e ".[sim,dev]" pillow fast_simplification):
python marea_shell.py JUMPER_DESIGN SHELL_DIR
python marea_assemble.py JUMPER_DESIGN SHELL_DIR SIM_DIR
python scripts/shellflow.py export-skin --simulation SIM_DIR --profile robots/jumper/profile.json --id marea-v1 --title Marea --version 1.0.0 --author txnio --license Apache-2.0 --preview PREVIEW.png --output marea-v1.skin
python build_maps.py JUMPER_DESIGN RUNS_DIR marea-v1.skin OUT_DIR
python qinghua_shell.py JUMPER_DESIGN QINGHUA_SHELL
python qinghua_assemble.py JUMPER_DESIGN QINGHUA_SHELL QINGHUA_SIM
python scripts/shellflow.py export-skin --simulation QINGHUA_SIM --profile robots/jumper/profile.json --id qinghua-v1 --title Qinghua --version 1.0.0 --author txnio --license Apache-2.0 --preview PREVIEW.png --output qinghua-v1.skin
python scripts/shellflow.py verify-package qinghua-v1.skin --profile robots/jumper/profile.json --mujoco
python build_studio.py JUMPER_DESIGN qinghua-v1.skin OUT_DIR
```
