import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig(({ command }) => ({
  base: command === 'serve' ? '/' : '/TaipeiDome_SeatView/',
  plugins: [vue()],
  build: {
    outDir: 'docs',
  },
  server: {
    host: '127.0.0.1', port: 8765, strictPort: true,
    headers: { 'Cache-Control': 'no-store' },
  },
  preview: {
    host: '127.0.0.1', port: 8765, strictPort: true,
  },
}));
