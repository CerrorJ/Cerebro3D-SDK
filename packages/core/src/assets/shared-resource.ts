import type { Material, Object3D, Texture } from 'three'

const SHARED_RESOURCE_SYMBOL = Symbol('cerebro3d.shared-resource')

type ObjectWithGeometry = Object3D & {
  geometry?: object
}

type ObjectWithMaterial = Object3D & {
  material?: Material | Material[]
}

export function markSharedResource(resource: object | null | undefined): void {
  if (!resource || typeof resource !== 'object') {
    return
  }

  ;(resource as Record<PropertyKey, unknown>)[SHARED_RESOURCE_SYMBOL] = true
}

export function isSharedResource(resource: unknown): boolean {
  return (
    typeof resource === 'object' &&
    resource !== null &&
    (resource as Record<PropertyKey, unknown>)[SHARED_RESOURCE_SYMBOL] === true
  )
}

export function markSharedObjectResources(object: Object3D): void {
  object.traverse((node) => {
    const geometry = (node as ObjectWithGeometry).geometry

    if (geometry) {
      markSharedResource(geometry)
    }

    const material = (node as ObjectWithMaterial).material

    if (!material) {
      return
    }

    const materials = Array.isArray(material) ? material : [material]
    materials.forEach((item) => {
      markSharedResource(item)

      Object.values(item).forEach((value) => {
        if (isTexture(value)) {
          markSharedResource(value)
        }
      })
    })
  })
}

function isTexture(value: unknown): value is Texture {
  return (
    typeof value === 'object' &&
    value !== null &&
    'isTexture' in value &&
    value.isTexture === true
  )
}
