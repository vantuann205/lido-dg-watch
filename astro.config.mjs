import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://dg.esvn.tech',
  output: 'static',
  build: {
    format: 'directory',
  },
});
