# Jumper Ink

Local route: `/jumper/ink`. Full-bleed 3D studio with a floating drawing card: draw with mouse, touch or stylus, then **Copiar**. Pressure is recorded from a stylus; mouse/touch estimate it from drawing speed. Separate strokes remain separate. Three examples, undo, clear, pause/resume (in the status pill), Taller/Papel/Pincel views, ink refill and PNG export are included. Brush controls and physical telemetry live in the settings popover (sliders icon), closed by default; Escape closes it. On phones the scene, sheet and Copy button fit one screen. Defaults: 100% pressure, soft bristles (0.4), 85% ink, 1.8× speed.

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

`node scripts/verify-ink-physics.mjs` runs the same simulation core as the browser in full MuJoCo: bamboo (four strokes), mountain, ensō, square, canvas edges, isolated dots, spiral, heart, star, zigzag, and bamboo at both pressure/stiffness extremes at 1.8× speed. Checks completion, contact coverage, tracking error below 5 mm, landing/lifting, airborne transfers and pinza-to-paper collisions. Results are saved to `output/jumper-ink-physics.json`.

Browser QA: initial lifted state has zero filament contacts; freehand multi-stroke input can be copied; bamboo, camera, pause, reload and result are visually checked. All processing runs locally in the browser.

## Scene

Robot shells are satin lacquer with clearcoat, the visor glossy and the pale pads soft-touch. The brush is a bamboo handle with nodes and a hanging cord, a lacquered ferrule with a brass band, and a tuft skin rebuilt every frame as the per-ring convex outline of the 61 physical filaments (pale at the root, ink-dark towards the tip by remaining ink). The desk has a walnut board, felt underlay, two paperweights on the margins, an inkstone with ink stick and a celadon brush rest. In the Papel view the painting arm and handle turn translucent so the sheet is visible from above.
