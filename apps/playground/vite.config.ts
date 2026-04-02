import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  build: {
    // The viewer runtime depends on Three.js as a first-class runtime dependency.
    // The default 500 kB warning threshold is too low for this playground baseline.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/vue')) {
            return 'vue-vendor'
          }

          if (id.includes('node_modules/three')) {
            return 'three-vendor'
          }

          if (id.includes('node_modules/gsap')) {
            return 'animation-vendor'
          }

          return undefined
        },
      },
    },
  },
})
