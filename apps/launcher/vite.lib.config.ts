import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  build: {
    lib: {
      entry: path.resolve(__dirname, 'src/index.ts'),
      name: 'InteraOneWidget',
      fileName: () => 'InteraOne.js',
      formats: ['iife']
    },
    outDir: 'dist',
    emptyOutDir: false, // Don't wipe the HTML build
    sourcemap: process.env.NODE_ENV !== 'production',
    minify: 'esbuild',
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        name: 'InteraOneWidget'
      }
    }
  }
});
