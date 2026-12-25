import { defineConfig } from 'vite';

// Relative base, so the build works from any folder (GitHub Pages, a subpath, a CDN).
export default defineConfig({ define: { __BUILD__: JSON.stringify(Date.now().toString(36)) }, base: './', build: { target: 'es2022', assetsInlineLimit: 0, rollupOptions: { input: { main: 'index.html', stats: 'stats.html' } } } });
