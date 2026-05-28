export interface InspectorObjectSnapshot {
  id: string
  parentId: string | null
  name: string | null
  type: string
  visible: boolean
  childCount: number
  geometryType: string | null
  materialIds: string[]
}

export interface InspectorMaterialSnapshot {
  id: string
  name: string | null
  type: string
  transparent: boolean | null
  opacity: number | null
  textureIds: string[]
}

export interface InspectorTextureSnapshot {
  id: string
  name: string | null
  type: number
}

export interface InspectorState {
  objectCount: number
  materialCount: number
  textureCount: number
  objects: InspectorObjectSnapshot[]
  materials: InspectorMaterialSnapshot[]
  textures: InspectorTextureSnapshot[]
}
