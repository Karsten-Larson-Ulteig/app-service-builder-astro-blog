// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  vite: {
    server: {
      // Local development: forward /api to the blog API (npm start in api/).
      proxy: { '/api': 'http://127.0.0.1:8080' },
    },
  },
});
