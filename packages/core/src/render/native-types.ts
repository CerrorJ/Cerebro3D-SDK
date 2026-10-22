import type { WebGPURenderer } from 'three/webgpu'

/** Native WebGPU device type supplied by the supported Three.js dependency. */
export type NativeWebGPUDevice = NonNullable<
  NonNullable<ConstructorParameters<typeof WebGPURenderer>[0]>['device']
>
