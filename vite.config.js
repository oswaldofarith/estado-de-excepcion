import { defineConfig } from 'vite';
// base relativa para que funcione en GitHub Pages (subcarpeta) y en cualquier hosting estático
export default defineConfig({ base: './', build: { target: 'es2020', chunkSizeWarningLimit: 1500 } });
