import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js'
import { validateThreeMFArchive } from './validateThreeMFArchive'

/** Enforce archive limits for both URL and local-file 3MF requests. */
export class SafeThreeMFLoader extends ThreeMFLoader {
  override parse(data: ArrayBuffer): ReturnType<ThreeMFLoader['parse']> {
    validateThreeMFArchive(data)
    return super.parse(data)
  }
}
