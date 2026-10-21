import loadMujoco, { type MainModule } from '@mujoco/mujoco';
import wasmUrl from '@mujoco/mujoco/mujoco.wasm?url';

export interface AssetManifest {
  runtime: {
    model: string; geometry: string; meshes: string[];
    geometries: { vertices: number; vertexCount: number; normals: number; faces: number; faceCount: number }[];
    visuals: { name: string; body: string; geometry: number; position: number[]; quaternion: number[]; color: number[] }[];
  };
}

let modulePromise: Promise<MainModule> | undefined;
export function mujocoModule() {
  return modulePromise ??= loadMujoco({ locateFile: () => wasmUrl }).catch(error => { modulePromise = undefined; throw error; });
}
