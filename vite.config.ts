import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 3000,
    open: false,
    // Linked dependencies resolve outside the project on some development machines.
    fs: { allow: [fileURLToPath(new URL('.',import.meta.url)),
      realpathSync(fileURLToPath(new URL('./node_modules/katex/dist/fonts',import.meta.url)))] },
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/react-router-dom/') ||
            normalized.includes('/node_modules/zod/') ||
            normalized.includes('/node_modules/zustand/')
          ) {
            return 'vendor';
          }
          if (
            normalized.includes('/node_modules/katex/') ||
            normalized.includes('/node_modules/dompurify/')
          ) {
            return 'katex';
          }
          if (normalized.includes('/node_modules/motion/')) {
            return 'motion';
          }
          if (
            normalized.includes('/node_modules/firebase/') ||
            normalized.includes('/node_modules/@firebase/')
          ) {
            return 'cloud';
          }
          if (
            normalized.includes('/content/revision-sheets/') ||
            normalized.includes('/src/features/sheets/')
          ) {
            return 'revision-sheets';
          }
          if (normalized.includes('/content/missions/')) {
            return 'missions-content';
          }
          return undefined;
        },
      },
    },
  },
});
