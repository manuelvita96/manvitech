# Manvitech — nuovo sito

Sito statico costruito con **Astro** + **Tailwind CSS v4** + **React** (solo per il form contatti), pensato per essere veloce, responsive e ottimizzato per SEO e visibilità AI.

## Stack tecnico

- **[Astro](https://astro.build)** — framework statico, genera solo HTML/CSS puro tranne dove serve interattività
- **Tailwind CSS v4** — design system con token custom (colori, font) in `src/styles/global.css`
- **React** — usato solo per il form contatti multi-step (`src/components/form/ContactWizard.tsx`)
- **MDX/Markdown** — per i contenuti di blog e local SEO, gestiti come Content Collections tipizzate
- **Netlify Forms** — gestione invii del form contatti, senza backend

## Struttura del progetto

```
src/
  content.config.ts       # Schema delle content collections (blog, local-seo, pages)
  content/
    blog/                  # Articoli del blog, un file .md per articolo
    local-seo/              # Landing page locali (una per città/zona)
    pages/                  # Contenuti delle pagine servizi
  components/
    sections/               # Sezioni riusabili della homepage
    form/                    # Form contatti (React)
    Header.astro / Footer.astro / Seo.astro
  layouts/
    Layout.astro             # Layout base con SEO, header, footer
  pages/                      # Routing: ogni file/cartella = una pagina
    blog/[...slug].astro      # Template articolo blog
    zone/[...slug].astro      # Template landing local SEO
    servizi/[...slug].astro   # Template pagina servizio
public/
  robots.txt                 # Include regole esplicite per crawler AI (GPTBot, ClaudeBot, ecc.)
  llms.txt                    # Riepilogo del sito per gli assistenti AI
```

## Come aggiungere contenuti

### Un nuovo articolo del blog

Crea un file in `src/content/blog/nome-articolo.md`:

```markdown
---
title: "Titolo dell'articolo"
description: "Descrizione per i motori di ricerca, max 160 caratteri"
pubDate: 2026-07-19
category: "Categoria"
tags: ["tag1", "tag2"]
---

Contenuto in Markdown...
```

Il file diventa automaticamente disponibile su `/blog/nome-articolo`.

#### Anno corrente nei titoli

In `title`, `seoTitle` e `description` puoi scrivere `{anno}` (es. `"Quanto costa un sito internet nel {anno}"`):
alla build diventa l'anno in corso, quindi si aggiorna da solo al primo deploy del nuovo anno.
Funziona solo nel frontmatter, non nel testo dell'articolo. Nell'immagine social meglio non mettere l'anno.

#### Articoli programmati (un deploy al mese)

Puoi caricare in un colpo solo tutti gli articoli del mese, ognuno con la sua `pubDate` futura:
online restano invisibili fino a quella data (dalle 01:00 ora italiana) e poi compaiono da soli,
senza nuovi deploy. Prima della data l'articolo risponde 404 e non compare in home, nel blog,
nella mappa del sito né nella sitemap.

Se ne occupa la Edge Function `netlify/edge-functions/scheduled-posts.ts` (vedi anche
`src/lib/schedule.ts`): non consuma crediti oltre alle normali visite. In locale
(`npm run dev` / `npm run preview`) la funzione non gira, quindi vedi anche gli articoli
futuri: comodo per rileggerli. Ricordati di creare anche l'immagine
`public/images/og/blog/nome-articolo.jpg`, usata per i social e come anteprima nelle card.

### Una nuova landing page local SEO

Crea un file in `src/content/local-seo/nome-citta.md`:

```markdown
---
title: "Realizzazione siti internet a [Città]"
description: "Descrizione SEO per la città"
city: "Nome Città"
region: "Regione"
draft: false
---

Contenuto della pagina...
```

Diventa disponibile su `/zone/nome-citta`. Ricorda di togliere `draft: true` per pubblicarla.

## Sviluppo locale

```bash
npm install
npm run dev       # sviluppo su http://localhost:4321
npm run build     # build di produzione in /dist
npm run preview   # anteprima della build di produzione
```

## Deploy: GitHub + Netlify

1. Crea la repository su GitHub (vuota, senza README/licenza generati automaticamente).
2. Nella cartella del progetto:
   ```bash
   git init
   git add .
   git commit -m "Setup iniziale sito Manvitech"
   git branch -M main
   git remote add origin https://github.com/TUO-USERNAME/manvitech.git
   git push -u origin main
   ```
3. Su Netlify: "Add new site" → "Import an existing project" → collega la repository GitHub.
4. Le impostazioni di build sono già in `netlify.toml` (build command `npm run build`, publish `dist`): Netlify le rileva da sole.
5. In Site settings → Domain management, collega il dominio `manvitech.it`.
6. Il form contatti funziona subito grazie a Netlify Forms: le richieste compaiono in Site settings → Forms, da cui puoi impostare le notifiche email.

Da quel momento ogni `git push` su `main` fa partire automaticamente un nuovo deploy.

### Plugin Lighthouse (opzionale)

Il `netlify.toml` include `@netlify/plugin-lighthouse` per monitorare le performance ad ogni deploy. Se non ti serve, rimuovi il blocco `[[plugins]]` dal file.

## Cosa manca / prossimi passi

- Sostituire i contenuti segnaposto in Portfolio, Privacy Policy, Cookie Policy e Termini e condizioni con testi reali (per le pagine legali, meglio farle rivedere da un consulente)
- Scrivere le landing page local SEO reali in `src/content/local-seo/` (quella di esempio ha `draft: true`)
- Aggiungere altri articoli al blog
- Sostituire i riquadri con gradiente segnaposto con foto/screenshot reali dei progetti
- Valutare Decap CMS in futuro per un editor visuale dei Markdown (stesso login GitHub, nessun account nuovo)

## Strumenti gratuiti (/strumenti)

Tre strumenti per i potenziali clienti: **check-up del sito** (`/strumenti/check-up`), **gara di velocità** (`/strumenti/gara`) e **palette dal logo** (`/strumenti/palette`).

- Velocità, punteggi e screenshot arrivano da **Google PageSpeed Insights**, chiamato dal browser del visitatore: non consuma crediti Netlify. Per una quota alta (25.000 analisi/giorno) crea una chiave API gratuita su Google Cloud (API "PageSpeed Insights"), limitala ai referrer `manvitech.it/*` e `*.manvitech.it/*`, e mettila in Netlify → Environment variables come `PUBLIC_PAGESPEED_KEY` (scope "Builds"). Senza chiave funziona lo stesso, ma con una quota condivisa molto bassa.
- Anteprima social, SSL, header di sicurezza, link rotti ed "età" del sito arrivano dalla funzione `netlify/functions/scan.mts` (`/api/scan`): risposte in cache sulla CDN per 6 ore per lo stesso URL e limite di 12 richieste al minuto per IP.
- La palette dal logo lavora solo nel browser.
- I contatti arrivano nel form Netlify **strumenti-gratuiti** (campo `source` = check-up / gara / palette). Il regalo del "gratta e scopri" si cambia in `src/data/strumenti.ts`.
- Piano gratuito Netlify: ogni deploy in produzione costa 15 crediti su 300 al mese. Meglio raggruppare le modifiche in pochi push (i deploy preview dei branch sono gratuiti).

## Minigioco "Costruisci la tua bottega" (/consiglio)

Il visitatore risponde a 4 domande; a ogni risposta Manuel prende un oggetto dal banco e monta un pezzo della bottega. Alla fine c'è il modulo contatti.

- `src/components/chat/Bottega.astro`: struttura e stile. `src/scripts/bottega/gioco.js`: domande, testi, consigli e invio. `src/scripts/bottega/scena.js`: scena 3D (three.js).
- `public/bottega/`: personaggio, immagini e luci precalcolate. Il personaggio viene da Microsoft Rocketbox (licenza MIT): **non togliere** `LICENZA-personaggi.txt`.
- Il 3D (poco più di 1 MB) si scarica solo dopo aver premuto "Gioca". Se il dispositivo non lo supporta, si risponde con i bottoni e il contatto arriva lo stesso.
- I contatti arrivano nel form Netlify **chiedi-a-bit** (nome lasciato uguale per non perdere le notifiche già impostate). Un campo nuovo va aggiunto sia in `gioco.js` sia nel form nascosto di `consiglio.astro`.
- `tools/bottega/`: gli script Blender/Python con cui sono stati creati scena, luci e personaggio. Non servono alla build.
- La versione precedente (Bit sulla mappa 2D, `BitAdvisorMap.astro`) resta nella cronologia di Git, fino al commit "Update 14/12/2026".
