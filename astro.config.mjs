// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import { readdirSync, readFileSync } from 'node:fs';

// Data di pubblicazione/aggiornamento di ogni articolo, letta dal frontmatter:
// finisce nella sitemap come <lastmod>, così Google sa quando ripassare.
const blogDates = {};
for (const file of readdirSync('./src/content/blog')) {
  const src = readFileSync(`./src/content/blog/${file}`, 'utf8');
  const date = (src.match(/^updatedDate:\s*(\S+)/m) || src.match(/^pubDate:\s*(\S+)/m))?.[1];
  if (date) blogDates[`https://manvitech.it/blog/${file.replace(/\.mdx?$/, '')}`] = new Date(date).toISOString();
}

// https://astro.build/config
export default defineConfig({
  site: 'https://manvitech.it',
  trailingSlash: 'never',
  integrations: [
    react(),
    sitemap({
      serialize(item) {
        const date = blogDates[item.url.replace(/\/$/, '')];
        if (date) item.lastmod = date;
        return item;
      },
    }),
    mdx(),
  ],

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
