import * as THREE from 'three';
import type { PixelFace } from '../pixelFace';

/** Steers Jumper's pixel face in the ink studio: it looks at the brush tip, narrows its eyes
 * while the bristles touch the paper, wakes with a double blink as a copy starts and smiles
 * (^ ^) when it is done. The face itself animates every frame (pixelFace.ts). */
export class Mood {
  private face?: PixelFace;
  private display?: THREE.Object3D;
  private local = new THREE.Vector3();
  private inverse = new THREE.Matrix4();

  constructor(root: THREE.Object3D) {
    root.traverse(o => { if (o.userData.face) { this.face = o.userData.face; this.display = o; } });
  }
  start() { this.face?.wake(); }
  finish() { this.face?.celebrate(3.2); }
  update(tip: THREE.Vector3, painting: boolean) {
    if (!this.face || !this.display) return;
    // The tip in the display's own frame (+X out of the glass, +Y up, +Z across).
    this.display.updateWorldMatrix(true, false);
    this.local.copy(tip).applyMatrix4(this.inverse.copy(this.display.matrixWorld).invert()).normalize();
    this.face.look(this.local.z * 1.6, this.local.y * 1.4);
    this.face.focus(painting);
  }
}
