/**
 * Articoli programmati del blog (vedi src/lib/schedule.ts).
 *
 * Gira solo sulle pagine che elencano o mostrano articoli. Toglie dall'HTML i
 * blocchi con una data di pubblicazione futura e risponde 404 agli articoli non
 * ancora usciti, così si possono caricare tutti gli articoli del mese con un
 * solo deploy. Costo: nessun credito in più oltre alle normali visite.
 *
 * Se per qualche motivo la funzione fallisce, Netlify serve la pagina così
 * com'è (onError: "bypass"): il sito non si rompe mai, al massimo si vede un
 * articolo in anticipo.
 */
import type { Config, Context } from '@netlify/edge-functions';

const BLOCK = /<!--pub:([^|>]+?)(?:\|([\w-]+)\|(\d+))?-->([\s\S]*?)<!--\/pub-->/g;
const PAGE = /<!--pubpage:([^>]+?)-->/;

export default async function handler(request: Request, context: Context) {
  const response = await context.next();
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !(type.includes('text/html') || type.includes('xml'))) return response;

  const now = Date.now();
  let body = await response.text();
  const isFuture = (iso: string) => {
    const t = Date.parse(iso);
    return Number.isFinite(t) && t > now;
  };

  // Articolo non ancora uscito: come se non esistesse
  const page = body.match(PAGE);
  if (page && isFuture(page[1])) {
    const notFound = await fetch(new URL('/404', request.url));
    return new Response(await notFound.text(), {
      status: 404,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  if (type.includes('xml')) {
    // Sitemap: via gli URL con data di modifica nel futuro
    body = body.replace(/<url>(?:(?!<\/url>)[\s\S])*?<lastmod>([^<]+)<\/lastmod>(?:(?!<\/url>)[\s\S])*?<\/url>/g, (block, iso) =>
      isFuture(iso) ? '' : block
    );
  } else {
    const shown: Record<string, number> = {};
    body = body.replace(BLOCK, (_all, iso, group, limit, inner) => {
      if (isFuture(iso)) return '';
      if (group) {
        shown[group] = (shown[group] ?? 0) + 1;
        if (shown[group] > Number(limit)) return '';
      }
      return inner;
    });
  }

  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(body, { status: response.status, headers });
}

export const config: Config = {
  path: ['/', '/blog', '/blog/*', '/mappa-del-sito', '/sitemap-0.xml'],
  onError: 'bypass',
};
