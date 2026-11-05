import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    chunkSizeWarningLimit: 3000,
    // ARTIFACT=1 produces one bundle that is inlined into a single page for hosting as a claude.ai artifact.
    cssCodeSplit: process.env.ARTIFACT !== '1',
    modulePreload: process.env.ARTIFACT === '1' ? false : undefined,
    rollupOptions:
      process.env.ARTIFACT === '1'
        ? { output: { inlineDynamicImports: true } }
        : { output: { manualChunks: { three: ['three', '@react-three/fiber', '@react-three/drei'] } } },
  },
  test: { globals: true, environment: 'node' },
});
