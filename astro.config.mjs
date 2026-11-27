// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';

// https://astro.build/config
export default defineConfig({
  site: 'https://manvitech.it',
  trailingSlash: 'never',
  integrations: [react(), sitemap(), mdx()],

  vite: {
    plugins: [tailwindcss()]
  },

  build: {
    // 'file' genera /servizi/seo.html invece di /servizi/seo/index.html:
    // così Netlify serve /servizi/seo direttamente, senza il redirect 301
    // verso /servizi/seo/ (che contraddiceva canonical e sitemap).
    format: 'file',
    inlineStylesheets: 'auto'
  },

  compressHTML: true
});
