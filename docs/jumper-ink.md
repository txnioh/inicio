# Jumper Ink

Local route: `/jumper/ink`. The interface is in English. Full-bleed 3D studio with a floating drawing card: draw with mouse, touch or stylus, then **Copy**. Pressure is recorded from a stylus; mouse/touch estimate it from drawing speed. Separate strokes remain separate. Three Chinese examples — 永 (the eight principles of Yong), 山 and 墨竹 ink bamboo — with stroke order and 起笔/行笔/收笔 pressure, undo, clear, pause/resume (in the status pill), Studio/Paper/Brush views, ink refill and PNG export are included. Brush controls and physical telemetry live in the settings popover (sliders icon), closed by default; Escape closes it. On phones the scene, sheet and Copy button fit one screen. Defaults: 100% pressure, soft bristles (0.4), 85% ink, 1.8× speed.

## Simulation boundaries

- Original Jumper model and collision geometry, gravity, free base and 22 torque-limited motors in MuJoCo, 2 ms steps. No root teleportation or support force. The left arm uses damped Jacobian inverse kinematics, PD control and bias compensation; a secondary task in the tip's null space keeps the brush as plumb as the 4-joint arm allows (≈20–30° worst case at the sheet's corners) with a weak pull to the calibrated posture, and J0 is capped so the upper arm never folds into the middle leg. Other joints maintain a standing pose.
- Grip: the left finger is fully closed (J4 = 0) and the 16 mm bamboo handle sits in the pocket between the palm and finger grip inserts (palm frame y 65–110 mm, 16.8 mm high), lying flat in the pads' plane. The calibration pose turns that plane vertical, so the brush hangs plumb. The 8 g brush is 95 mm from grip to resting tip. Contacts between the handle and the jaw bodies are excluded (their convex meshes only approximate the pocket); this is a simulated mount, not a fit-tested accessory.
- The sheet is turned −45° towards the hand, along the arm's low-tilt band, as a person angles a page; drawings are mapped in sheet coordinates, so the copy stays upright.
- 61 reduced-order bristle tips: inertia, spring/damper response, unilateral paper contact, compression-driven spreading, static/sliding friction and ink depletion. The contact centroid, friction force and moment are applied to the robot through MuJoCo. Normal damping smooths landing; all contacting tips remain on the paper plane. Bristles use a separate approximate solver, not MuJoCo flex elements or a continuum hair model.
- Only contacting bristle trajectories deposit ink. Requested strokes are never stamped onto the output. Landing waits for measured contact, drawing pauses on contact loss, and transfers wait for all hairs to clear the page. The final lift keeps painting until the hairs release, producing a tapered ending; initial lifts and airborne transfers do not paint. A bounded force feedback correction adjusts penetration without accumulating the correction between waypoints. Paper grain, absorption and dwell pooling are visual approximations, not fluid dynamics.
- The input is mapped to a 54 mm workspace on a 105 mm paper sheet, positioned and sized to clear the complete pinza, including the corners. Drawings preserve ordering and relative shape; large physical drawing and whole-body locomotion are not implemented. Motion timing is replanned, not a replay of human timestamps. Pressure and speed settings are captured at the start of a copy.
- High tracking error slows progress. Persistent unreachable targets stop the task with a visible error. No learned painting policy, hardware export or sim-to-real validation is claimed.

## Verification

`node scripts/verify-ink.mjs` (Node 24) verifies free/contact states, force vs compression, filament lag, finite states, ink consumption/refill, lifting and stroke resampling. `npm run build` checks TypeScript and production output.

`node scripts/verify-ink-physics.mjs` runs the same simulation core as the browser in full MuJoCo: ink bamboo (eight strokes), 山, 永, square, canvas edges, isolated dots, spiral, heart, star, zigzag, and bamboo at both pressure/stiffness extremes at 1.8× speed. Checks completion, contact coverage, tracking error below 5 mm, landing/lifting, airborne transfers and pinza-to-paper collisions. Results are saved to `output/jumper-ink-physics.json`.

Browser QA: initial lifted state has zero filament contacts; freehand multi-stroke input can be copied; bamboo, camera, pause, reload and result are visually checked. All processing runs locally in the browser.

## Scene

The studio is a Chinese calligrapher's desk, 文房四宝: Robot shells are satin lacquer with clearcoat, the visor glossy and the pale pads soft-touch. The brush is a bamboo handle with nodes and a hanging cord, a lacquered ferrule with a brass band, and a tuft skin rebuilt every frame as the per-ring convex outline of the 61 physical filaments (pale at the root, ink-dark towards the tip by remaining ink). The desk has a rosewood table, black felt, zitan paperweights carved 笔墨精神 and 宁静致远, a purple Duan inkstone (端砚) with a gilt 徽墨 stick, a five-peak celadon brush rest (笔山), a blue-and-white porcelain brush pot (笔筒) with spare brushes, and a Shoushan seal beside its cinnabar paste. The sheet is xuan paper with long fibres and a red 米字格 practice cell around the 54 mm drawing area; the drawing pad shows the same grid as a guide, never copied. When a copy finishes, a white-on-red 墨 seal (白文印) is pressed beside the character, and it is part of the PNG export. The vertical brush matches the 中锋 centred-tip technique. In the Paper view the painting arm and handle turn translucent so the sheet is visible from above.

Jumper paints in its Qinghua costume (青花 blue-and-white porcelain, `src/app/jumper/qinghua.ts`), the same appearance as the official `qinghua-v1.skin` package. `?portrait` in the address opens a portrait of it.

## Start and finish

Subtle, and nothing is faked on the robot. Jumper's face is pixel art on its display (`pixelFace.ts`): a 40 × 14 LED matrix with visible gaps, sharp up close and mipmapped from afar so it never shimmers. It steps at 24 frames a second, so every move lands on whole pixels, and expressions change frame by frame, never by fading:

- **Blink**: the 8 × 10 eye closes row by row to a one-pixel line and reopens (7 frames, 0.29 s). At rest it blinks every 2.6–6 s and glances around.
- **Start**: a double blink, and it looks at the sheet; the arm moves 0.7 s later (Pause during that moment holds it).
- **Painting**: the eyes follow the brush tip (the tip in the display's frame), a pixel per frame, and a flat upper lid drops with a one-pixel slant towards the nose while the bristles touch the paper.
- **Finish**: the seal is pressed; the eyes close, reopen as ^ arcs that rise row by row, overshoot a pixel and bob, with a pulsing four-point sparkle, then close and reopen round after about 3 s. Meanwhile it raises the brush 2 cm, holds it and sets it back through the same IK and torque-limited motors (worst tracking error 1.1 mm in MuJoCo, no paper contact). The sealed copy lifts and settles.

`PixelFace.rows()` prints the matrix as text (`.` off, `#` eye, `o` glint, `*` sparkle) and `render(time)` steps it by hand, which is how every transition above was reviewed frame by frame. In the playground the Qinghua face animates by itself (blinks and glances). The official `qinghua-v1.skin` keeps static eye discs: a `.skin` cannot animate.
