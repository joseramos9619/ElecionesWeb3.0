import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/pruebas/configurar.js'],
    css: false,
    // Dirección y red fijas de prueba, para que el resultado no dependa de frontend/.env
    env: {
      VITE_CONTRACT_ADDRESS: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
      VITE_CHAIN_ID: '31337',
    },
  },
})
