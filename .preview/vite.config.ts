import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const root = path.resolve(__dirname, '..');
export default defineConfig({
  root: __dirname, base: './',
  plugins: [{ name: 'memory-router', enforce: 'pre', transform(c, id) {
    if (id === path.join(root, 'components/EntityEditor.tsx')) return c.replace('editor.worker?worker', 'editor.worker?worker&inline');
    if (id === path.join(root, 'App.tsx')) return c.replace(/HashRouter/g, 'MemoryRouter');
  } }, react()],
  resolve: { alias: { '@': root, 'file-saver': path.join(__dirname, 'file-saver.ts') } },
  worker: { format: 'es' },
  build: { rollupOptions: { output: { inlineDynamicImports: true } }, cssCodeSplit: false, outDir: '/tmp/pv/dist', emptyOutDir: true, assetsInlineLimit: 300000, chunkSizeWarningLimit: 99999 },
});
