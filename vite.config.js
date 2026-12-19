import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const projectId = env.VITE_FIREBASE_PROJECT_ID
  return {
    plugins: [react()],
    server: {
      proxy: projectId ? {
        '/api/tts': {
          target: 'http://127.0.0.1:5001',
          changeOrigin: true,
          rewrite: () => `/${projectId}/us-central1/tts`,
        },
      } : {},
    },
  }
})
