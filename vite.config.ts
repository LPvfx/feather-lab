import { defineConfig } from 'vite';
// next.html is a developer page for trying joint values from the address bar; it is built only when NEXT is set.
export default defineConfig({ build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'feathers.html', 'wing.html', ...(process.env.NEXT ? ['next.html'] : [])] } } });
