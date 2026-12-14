import { defineConfig } from 'vitest/config'

// Config separada de vite.config.js (que trae vue() + VitePWA, pensados para
// dev/build de la app): ningún test importa .vue/assets, así que alcanza con
// esto. setupFiles instala el shim de localStorage que necesitan los stores
// (ver tests/setup.js) antes de que corra cualquier test.
export default defineConfig({
  test: {
    setupFiles: ['./tests/setup.js']
  }
})
