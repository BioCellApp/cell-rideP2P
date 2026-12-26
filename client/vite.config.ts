import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@fullcalendar/core/locales/en-gb': path.resolve(import.meta.dirname, './src/empty.ts'),
      '@fullcalendar/core/locales/zh-tw': path.resolve(import.meta.dirname, './src/empty.ts'),
      '@fullcalendar/core': path.resolve(import.meta.dirname, './src/empty.ts'),
      '@fullcalendar/vue3': path.resolve(import.meta.dirname, './src/empty.ts'),
      '@fullcalendar/daygrid': path.resolve(import.meta.dirname, './src/empty.ts'),
      '@fullcalendar/timegrid': path.resolve(import.meta.dirname, './src/empty.ts')
    }
  },
  server: {
    watch: {
      ignored: ['**/*.onnx', '**/public/*.onnx']
    }
  }
})
