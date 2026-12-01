import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/TaipeiDome_SeatView/' : '/',
  plugins: [vue()],
  server: {
    host: '127.0.0.1', port: 8765, strictPort: true,
    headers: { 'Cache-Control': 'no-store' },
  },
  preview: {
    host: '127.0.0.1', port: 8765, strictPort: true,
  },
});
