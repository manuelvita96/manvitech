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
    // 'always': il CSS è scritto dentro ogni pagina invece che in un file a parte,
    // così il browser non deve aspettare un'altra richiesta prima di disegnare la pagina.
    inlineStylesheets: 'always'
  },

  compressHTML: true
});
