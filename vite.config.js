import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Moratorium',
        short_name: 'Moratorium',
        description: 'Place flood coverage inside a moving legal perimeter. Real California flood rules, real geography.',
        theme_color: '#0b1d2a',
        background_color: '#0b1d2a',
        display: 'standalone',
        icons: [],
      },
    }),
  ],
});
