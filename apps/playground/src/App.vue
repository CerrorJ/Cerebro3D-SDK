<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { CerebroEngine, CerebroError, SDK_VERSION } from '@cerebro3d/core'

const engineRef = shallowRef<CerebroEngine | null>(null)
const showGrid = ref(true)
const statusMessage = ref('Ready')
const fileName = ref('')

onMounted(() => {
  void bootstrapEngine()
})

onBeforeUnmount(() => {
  if (engineRef.value) {
    void engineRef.value.dispose()
  }
})

const handleFileUpload = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file || !engineRef.value) {
    return
  }

  try {
    statusMessage.value = 'Parsing...'
    fileName.value = file.name

    await engineRef.value.assets.loadLocalModel(file)

    statusMessage.value = 'Model Loaded Successfully'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  } finally {
    // Allow selecting the same file again without requiring an intermediate choice.
    input.value = ''
  }
}

const onGridToggle = () => {
  if (engineRef.value) {
    engineRef.value.helpers.setGridVisible(showGrid.value)
  }
}

const bootstrapEngine = async (): Promise<void> => {
  statusMessage.value = 'Initializing Engine...'

  try {
    const engine = await CerebroEngine.create('webgl-container', {
      dracoPath: '/draco/gltf/',
    })

    engineRef.value = engine
    statusMessage.value = 'Engine Ready'
  } catch (error) {
    statusMessage.value = resolveErrorMessage(error)
  }
}

const resolveErrorMessage = (error: unknown): string => {
  if (error instanceof CerebroError) {
    return error.message
  }

  if (error instanceof Error) {
    return error.message
  }

  return 'Unexpected Error'
}
</script>

<template>
  <div id="webgl-container"></div>

  <div class="ui-layer">
    <div class="upload-card">
      <header>
        <h2>Cerebro3D Engine</h2>
        <span class="version">v{{ SDK_VERSION }}</span>
      </header>
      
      <p class="description">支持拖入或选择本地 GLB, FBX, OBJ, STL 格式模型进行预览。</p>
      
      <div class="input-section">
        <label class="custom-file-upload">
          <input 
            type="file" 
            accept=".glb,.gltf,.fbx,.obj,.stl" 
            @change="handleFileUpload" 
          />
          选择本地模型
        </label>
        <div v-if="fileName" class="file-info">
          {{ fileName }}
        </div>
      </div>

      <hr class="divider" />

      <div class="controls-section">
        <label class="checkbox-item">
          <input 
            type="checkbox" 
            v-model="showGrid" 
            @change="onGridToggle" 
          />
          <span>显示网格辅助线</span>
        </label>
      </div>

      <footer class="status-bar">
        <span class="status-indicator"></span>
        {{ statusMessage }}
      </footer>
    </div>
  </div>
</template>

<style scoped>
#webgl-container {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: 1;
  background-color: #1a1a1a;
  outline: none;
}

/* Let pointer events fall through to the canvas so OrbitControls stays usable. */
.ui-layer {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 10;
  padding: 30px;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: flex-start;
}

/* Restore pointer handling only inside the control panel. */
.upload-card {
  pointer-events: auto;
  width: 340px;
  padding: 24px;
  background: rgba(25, 25, 25, 0.85);
  backdrop-filter: blur(15px);
  -webkit-backdrop-filter: blur(15px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
  color: #fff;
  font-family: 'Inter', -apple-system, sans-serif;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

h2 {
  margin: 0;
  font-size: 1.3rem;
  color: #00ff00;
  font-weight: 700;
  letter-spacing: -0.5px;
}

.version {
  font-size: 0.7rem;
  background: rgba(0, 255, 0, 0.1);
  color: #00ff00;
  padding: 2px 8px;
  border-radius: 10px;
  border: 1px solid rgba(0, 255, 0, 0.2);
}

.description {
  font-size: 0.85rem;
  color: #999;
  line-height: 1.5;
  margin-bottom: 24px;
}

.custom-file-upload {
  display: block;
  width: 100%;
  padding: 12px;
  background: #00ff00;
  color: #000;
  text-align: center;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.custom-file-upload:hover {
  background: #00cc00;
  transform: translateY(-2px);
}

.custom-file-upload input[type="file"] {
  display: none;
}

.file-info {
  margin-top: 10px;
  font-size: 0.75rem;
  color: #666;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.divider {
  border: 0;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  margin: 20px 0;
}

.checkbox-item {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  font-size: 0.9rem;
  color: #ddd;
}

.checkbox-item input[type="checkbox"] {
  accent-color: #00ff00;
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.status-bar {
  margin-top: 24px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.75rem;
  color: #888;
}

.status-indicator {
  width: 6px;
  height: 6px;
  background: #00ff00;
  border-radius: 50%;
  box-shadow: 0 0 8px #00ff00;
}
</style>
