import { defineConfig } from 'vite';

// Relative base, so the build works from any folder (GitHub Pages, a subpath, a CDN).
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0 } });
