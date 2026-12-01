import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'rename-mobile-html-to-index',
      closeBundle() {
        const outDir = path.resolve(process.cwd(), 'dist-mobile');
        const srcHtml = path.join(outDir, 'mobile.html');
        const dstHtml = path.join(outDir, 'index.html');
        if (fs.existsSync(srcHtml)) {
          fs.renameSync(srcHtml, dstHtml);
        }
      }
    }
  ],
  base: './',
  build: {
    outDir: 'dist-mobile',
    emptyOutDir: true,
    rollupOptions: {
      input: 'mobile.html'
    }
  }
});
