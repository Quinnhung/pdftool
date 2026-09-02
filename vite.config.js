import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    sourcemap: false,
    manifest: true,
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks: {
          'pdf-engine': ['pdfjs-dist', 'pdf-lib'],
          'utility-vendor': ['jszip', 'sortablejs']
        }
      }
    }
  },
  server: {
    port: 5173,
    strictPort: true
  }
});
