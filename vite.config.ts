import { defineConfig } from 'vite';
export default defineConfig({ build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'feathers.html', 'wing.html', 'next.html'] } } });
