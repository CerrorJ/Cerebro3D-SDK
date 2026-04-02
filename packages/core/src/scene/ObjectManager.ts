import type { Object3D } from 'three'
import { SceneManager } from './SceneManager'

export class ObjectManager {
  constructor(private readonly sceneManager: SceneManager) {}

  public add(object: Object3D): void {
    this.sceneManager.instance.add(object)
  }

  public remove(object: Object3D): void {
    this.sceneManager.instance.remove(object)
  }

  public findByName(name: string): Object3D | null {
    return this.sceneManager.instance.getObjectByName(name) ?? null
  }

  public traverse(callback: (object: Object3D) => void): void {
    this.sceneManager.instance.traverse(callback)
  }

  public disposeObject(object: Object3D): void {
    this.remove(object)
  }
}
