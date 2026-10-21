# Jumper Ink

Local route: `/jumper/ink`. Draw with mouse, touch or stylus, then **Copiar**. Pressure is recorded from a stylus; mouse/touch estimate it from drawing speed. Separate strokes remain separate. Three examples, undo, clear, pause/resume, orbit/top/detail views, ink refill and PNG export are included. Brush controls and physical telemetry are hidden under **Settings**, closed by default. Defaults: 100% pressure, soft bristles (0.4), 85% ink, 1.8× speed.

## Simulation boundaries

- Original Jumper model and collision geometry, gravity, free base and 22 torque-limited motors in MuJoCo, 2 ms steps. No root teleportation or support force. The left arm uses damped Jacobian inverse kinematics, PD control and bias compensation; other joints maintain a standing pose.
- The calibrated rigid adapter and 8 g brush (180 mm handle, 111 mm from grip to resting tip) are attached to the left palm. This is a simulated mount, not a manufactured or fit-tested accessory.
- 61 reduced-order bristle tips: inertia, spring/damper response, unilateral paper contact, compression-driven spreading, static/sliding friction and ink depletion. The contact centroid, friction force and moment are applied to the robot through MuJoCo. Normal damping smooths landing; all contacting tips remain on the paper plane. Bristles use a separate approximate solver, not MuJoCo flex elements or a continuum hair model.
- Only contacting bristle trajectories deposit ink. Requested strokes are never stamped onto the output. Landing waits for measured contact, drawing pauses on contact loss, and transfers wait for all hairs to clear the page. The final lift keeps painting until the hairs release, producing a tapered ending; initial lifts and airborne transfers do not paint. A bounded force feedback correction adjusts penetration without accumulating the correction between waypoints. Paper grain, absorption and dwell pooling are visual approximations, not fluid dynamics.
- The input is mapped to a 54 mm workspace on a 105 mm paper sheet, positioned and sized to clear the complete pinza, including the corners. Drawings preserve ordering and relative shape; large physical drawing and whole-body locomotion are not implemented. Motion timing is replanned, not a replay of human timestamps. Pressure and speed settings are captured at the start of a copy.
- High tracking error slows progress. Persistent unreachable targets stop the task with a visible error. No learned painting policy, hardware export or sim-to-real validation is claimed.

## Verification

`node scripts/verify-ink.mjs` (Node 24) verifies free/contact states, force vs compression, filament lag, finite states, ink consumption/refill, lifting and stroke resampling. `npm run build` checks TypeScript and production output.

`node scripts/verify-ink-physics.mjs` runs the same simulation core as the browser in full MuJoCo: bamboo (four strokes), mountain, ensō, square, canvas edges, isolated dots, spiral, heart, star, zigzag, and bamboo at both pressure/stiffness extremes at 1.8× speed. Checks completion, contact coverage, tracking error below 5 mm, landing/lifting, airborne transfers and pinza-to-paper collisions. Results are saved to `output/jumper-ink-physics.json`.

Browser QA: initial lifted state has zero filament contacts; freehand multi-stroke input can be copied; bamboo, camera, pause, reload and result are visually checked. All processing runs locally in the browser.
