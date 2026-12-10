import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { createWeighingApi } from './server/api.ts'
import { createStore, type WeighingStore } from './server/store.ts'

function reportStore(store: WeighingStore): void {
  void store.list().then(
    (items) => {
      console.log(`[waga] ${items.length} ważeń w ${store.filePath}`)
    },
    (error: unknown) => {
      console.error('[waga] Plik ważeń nie został nadpisany.', error)
    },
  )
}

function weighingApiPlugin(): Plugin {
  const store = createStore()
  return {
    name: 'weighing-api',
    configureServer(server) {
      server.middlewares.use(createWeighingApi(store))
      server.httpServer?.once('listening', () => {
        reportStore(store)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use(createWeighingApi(store))
      reportStore(store)
    },
  }
}

export default defineConfig({
  plugins: [weighingApiPlugin(), react()],
})
