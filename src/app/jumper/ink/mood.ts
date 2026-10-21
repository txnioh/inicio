import * as THREE from 'three';

const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** Jumper's eyes in the ink studio: idle blinks, a gaze that follows the brush tip, a slight
 * squint of focus while painting, a double blink as it starts and closed happy eyes (^ ^) when
 * it finishes. Only the display's eye discs move; the robot itself stays physical. */
export class Mood {
  private display?: THREE.Object3D;
  private parts: { mesh: THREE.Mesh; kind: 'iris' | 'glint' | 'happy'; rest: THREE.Vector3 }[] = [];
  private blinks: number[] = [];
  private nextBlink = 0;
  private gaze = new THREE.Vector2();
  private focus = 0;
  private joy = 0;
  private happyUntil = 0;
  private local = new THREE.Vector3();
  private inverse = new THREE.Matrix4();

  constructor(root: THREE.Object3D) {
    root.traverse(o => {
      if (o.userData.eyes) this.display = o;
      if (o instanceof THREE.Mesh && o.userData.eye) this.parts.push({ mesh: o, kind: o.userData.eye, rest: o.userData.rest });
    });
  }

  /** The copy begins: wake with a double blink, then settle into focus. */
  start(now: number) { this.blinks.push(now, now + .26); this.happyUntil = 0; }
  /** The copy is finished: a short blink, then happy closed eyes for a few seconds. */
  finish(now: number) { this.blinks.push(now); this.happyUntil = now + 3.2; }

  update(now: number, dt: number, tip: THREE.Vector3, painting: boolean) {
    if (!this.display || !this.parts.length) return;
    if (now > this.nextBlink) { if (this.nextBlink) this.blinks.push(now); this.nextBlink = now + 2.6 + Math.random() * 3.4; }
    this.blinks = this.blinks.filter(at => now - at < .2);
    // Lids close and open in 160 ms; overlapping blinks just merge.
    const lid = Math.max(0, ...this.blinks.map(at => now < at ? 0 : Math.sin(Math.PI * Math.min(1, (now - at) / .16))));
    // Gaze: the brush tip in the display's own frame (+X out of the screen, +Y up, +Z across).
    this.display.updateWorldMatrix(true, false);
    this.local.copy(tip).applyMatrix4(this.inverse.copy(this.display.matrixWorld).invert()).normalize();
    const ease = 1 - Math.exp(-dt * 6);
    this.gaze.lerp(new THREE.Vector2(THREE.MathUtils.clamp(this.local.z * .006, -.0028, .0028), THREE.MathUtils.clamp(this.local.y * .005, -.0026, .0018)), ease);
    this.focus += ((painting ? 1 : 0) - this.focus) * (1 - Math.exp(-dt * 3));
    this.joy += ((now < this.happyUntil ? 1 : 0) - this.joy) * (1 - Math.exp(-dt * 5));
    const open = (1 - lid) * (1 - .2 * this.focus), bob = Math.sin(now * 5) * .0004 * this.joy;
    for (const { mesh, kind, rest } of this.parts) {
      const material = mesh.material as THREE.MeshBasicMaterial;
      if (kind === 'happy') {
        mesh.visible = this.joy > .01; material.opacity = smooth(this.joy * 1.4 - .2);
        mesh.position.set(rest.x, rest.y + bob, rest.z);
        continue;
      }
      // Irises flatten from the top and bottom, like lids; glints fade a little faster.
      mesh.scale.set(1, Math.max(.06, open), 1);
      mesh.position.set(rest.x, rest.y * open + this.gaze.y, rest.z + this.gaze.x);
      material.opacity = kind === 'glint' ? smooth(1 - this.joy * 1.6) * (open > .4 ? 1 : 0) : smooth(1 - this.joy * 1.25);
    }
  }
}
