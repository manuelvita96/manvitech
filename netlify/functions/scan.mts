/**
 * /api/scan — analisi "lato server" di un sito, per gli strumenti gratuiti di manvitech.it
 *
 * Fa solo le cose che il browser del visitatore non può fare da solo (per via del CORS):
 *  - legge l'HTML della home (meta tag, anteprima social, indizi sull'"età" del sito)
 *  - controlla HTTPS, certificato SSL, redirect http→https e header di sicurezza
 *  - verifica una manciata di link presenti nella pagina (link rotti)
 *
 * Velocità, punteggi e screenshot invece arrivano da Google PageSpeed, chiamato
 * direttamente dal browser: costano zero crediti Netlify.
 *
 * Pensata per il piano gratuito di Netlify:
 *  - risposta messa in cache sulla CDN per 6 ore per lo stesso URL (le richieste
 *    ripetute non fanno girare la funzione);
 *  - limite di richieste per IP;
 *  - tutto termina entro ~9 secondi, con letture di dimensione limitata.
 */
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';

const UA = 'Mozilla/5.0 (compatible; ManvitechCheckup/1.0; +https://manvitech.it/strumenti)';
const MAX_HTML_BYTES = 1_500_000;
const MAX_LINKS = 20;
const CURRENT_YEAR = new Date().getFullYear();

export const config = {
  path: '/api/scan',
  rateLimit: {
    windowLimit: 12,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};

// ---------------------------------------------------------------------------
// Protezione SSRF: la funzione accetta URL arbitrari, quindi non deve mai
// poter raggiungere indirizzi interni (rete privata, metadata del cloud, ecc.)
// ---------------------------------------------------------------------------

function isPrivateIPv4(ip: string): boolean {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  const [a, b] = p;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function isPrivateIP(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  const v6 = ip.toLowerCase();
  if (v6 === '::' || v6 === '::1') return true;
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6);
}

async function assertPublicUrl(u: URL): Promise<void> {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('protocollo non supportato');
  if (u.port && u.port !== '80' && u.port !== '443') throw new Error('porta non consentita');
  if (u.username || u.password) throw new Error('URL con credenziali non consentito');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('host non consentito');
  }
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIP(a.address))) throw new Error('host non consentito');
}

/** fetch che segue i redirect a mano, validando ogni passaggio. */
async function safeFetch(
  url: string,
  init: { method?: string; signal: AbortSignal; maxRedirects?: number },
): Promise<{ res: Response; finalUrl: string; hops: string[] }> {
  let current = new URL(url);
  const hops: string[] = [];
  for (let i = 0; i <= (init.maxRedirects ?? 5); i++) {
    await assertPublicUrl(current);
    const res = await fetch(current, {
      method: init.method ?? 'GET',
      redirect: 'manual',
      signal: init.signal,
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'it-IT,it;q=0.9' },
    });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      hops.push(current.toString());
      res.body?.cancel().catch(() => {});
      current = new URL(loc, current);
      continue;
    }
    return { res, finalUrl: current.toString(), hops };
  }
  throw new Error('troppi redirect');
}

async function readLimited(res: Response, limit: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  reader.cancel().catch(() => {});
  const buf = new Uint8Array(Math.min(total, limit));
  let off = 0;
  for (const c of chunks) {
    const slice = c.subarray(0, Math.min(c.byteLength, buf.byteLength - off));
    buf.set(slice, off);
    off += slice.byteLength;
    if (off >= buf.byteLength) break;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(buf);
}

// ---------------------------------------------------------------------------
// Parsing HTML (leggero, a espressioni regolari: basta per meta tag e link)
// ---------------------------------------------------------------------------

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  if (!m) return undefined;
  return decodeEntities(m[1] ?? m[2] ?? m[3] ?? '');
}

export function parseHtml(html: string, baseUrl: string) {
  const head = html.slice(0, 300_000);
  const metas = [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const meta = (key: string): string | undefined => {
    const k = key.toLowerCase();
    for (const t of metas) {
      const n = (attr(t, 'property') ?? attr(t, 'name') ?? '').toLowerCase();
      if (n === k) return attr(t, 'content');
    }
    return undefined;
  };
  const abs = (u?: string) => {
    if (!u) return undefined;
    try {
      return new URL(u, baseUrl).toString();
    } catch {
      return undefined;
    }
  };

  const titleMatch = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const iconTag = links.find((l) => /rel\s*=\s*["']?[^"'>]*icon/i.test(l));
  const canonicalTag = links.find((l) => /rel\s*=\s*["']?canonical/i.test(l));
  const htmlTag = html.match(/<html\b[^>]*>/i)?.[0] ?? '';

  const scripts = [...html.matchAll(/<script\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decodeEntities(m[1].replace(/<[^>]+>/g, '')));
  const anchors = [...html.matchAll(/<a\b[^>]*\shref\s*=\s*["']([^"'#][^"']*)["']/gi)].map((m) => decodeEntities(m[1]));

  return {
    title: titleMatch ? decodeEntities(titleMatch[1]) : undefined,
    description: meta('description'),
    og: {
      title: meta('og:title'),
      description: meta('og:description'),
      image: abs(meta('og:image') ?? meta('og:image:url') ?? meta('twitter:image')),
      siteName: meta('og:site_name'),
      type: meta('og:type'),
    },
    twitterCard: meta('twitter:card'),
    icon: abs(attr(iconTag ?? '', 'href')) ?? abs('/favicon.ico'),
    canonical: abs(attr(canonicalTag ?? '', 'href')),
    lang: attr(htmlTag, 'lang'),
    viewport: meta('viewport'),
    generator: meta('generator'),
    robots: meta('robots'),
    hasStructuredData: /application\/ld\+json/i.test(html),
    h1: h1s.slice(0, 3),
    h1Count: h1s.length,
    imgCount: imgs.length,
    imgNoAlt: imgs.filter((t) => attr(t, 'alt') === undefined).length,
    scripts,
    anchors,
  };
}

// ---------------------------------------------------------------------------
// "Età" del sito: raccoglie indizi e stima un anno
// ---------------------------------------------------------------------------

type Clue = { text: string; year: number };

export function ageClues(html: string, parsed: ReturnType<typeof parseHtml>, headers: Headers, isHttps: boolean): { clues: Clue[]; estimatedYear: number | null } {
  const clues: Clue[] = [];

  // jQuery: la versione racconta molto
  const jq = [...parsed.scripts, ...(html.match(/jquery[.-]?(\d)\.(\d+)(?:\.\d+)?(?:\.min)?\.js/gi) ?? [])]
    .join(' ')
    .match(/jquery[^"'\s]*?(?:[./-]|ver=)v?(\d)\.(\d+)/i);
  if (jq && Number(jq[1]) < 3) {
    // jQuery 3.x è ancora attuale: segnaliamo solo le versioni vecchie
    const major = Number(jq[1]);
    const minor = Number(jq[2]);
    const year = major === 1 ? (minor <= 4 ? 2010 : minor <= 8 ? 2012 : minor <= 11 ? 2015 : 2016) : major === 2 ? 2014 : minor <= 4 ? 2018 : 2020;
    clues.push({ text: `Usa jQuery ${major}.${minor}`, year });
  }

  // Copyright: "© 2014" oppure "© 2012-2019"
  const tail = html.slice(-40_000);
  const copy = [...tail.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi)].map((m) => Number(m[1])).filter((y) => y > 1995 && y <= CURRENT_YEAR);
  if (copy.length) {
    const y = Math.max(...copy);
    if (y < CURRENT_YEAR - 1) clues.push({ text: `Il copyright in fondo alla pagina è fermo al ${y}`, year: y });
  }

  // CMS e versioni dichiarate
  const gen = parsed.generator ?? '';
  const wp = gen.match(/WordPress\s+(\d+)\.(\d+)/i);
  if (wp) {
    const major = Number(wp[1]);
    const year = major <= 3 ? 2013 : major === 4 ? 2017 : major === 5 ? 2020 : 2023;
    clues.push({ text: `WordPress ${wp[1]}.${wp[2]} dichiarato nel codice`, year });
  }
  const joomla = gen.match(/Joomla!?\s*(\d)/i);
  if (joomla && Number(joomla[1]) < 4) clues.push({ text: `Joomla ${joomla[1]}`, year: Number(joomla[1]) <= 2 ? 2012 : 2017 });

  const php = (headers.get('x-powered-by') ?? '').match(/PHP\/(\d)\.(\d)/i);
  if (php) {
    const v = Number(php[1]) + Number(php[2]) / 10;
    if (v < 8) clues.push({ text: `Il server dichiara PHP ${php[1]}.${php[2]}`, year: v < 7 ? 2014 : 2018 });
  }

  // Tecnologie "vintage"
  if (/\.swf["'?]|application\/x-shockwave-flash/i.test(html)) clues.push({ text: 'Contiene animazioni Flash', year: 2008 });
  if (/<marquee\b/i.test(html)) clues.push({ text: 'Usa il testo scorrevole <marquee>', year: 2004 });
  if (/<font\b/i.test(html)) clues.push({ text: 'Usa il tag <font> per i caratteri', year: 2006 });
  if (/<frameset\b/i.test(html)) clues.push({ text: 'È costruito a frame', year: 2003 });
  if (/<!DOCTYPE\s+html\s+PUBLIC/i.test(html.slice(0, 500))) clues.push({ text: 'Doctype HTML 4 / XHTML', year: 2009 });
  if ((html.match(/<table\b/gi) ?? []).length >= 6 && !/<(?:nav|header|section)\b/i.test(html)) clues.push({ text: 'Impaginato con le tabelle', year: 2007 });
  if (!parsed.viewport) clues.push({ text: 'Non è pensato per lo smartphone (manca il viewport)', year: 2011 });
  if (!isHttps) clues.push({ text: 'Non usa HTTPS', year: 2015 });
  if (/google-analytics\.com\/(?:urchin|ga)\.js/i.test(html)) clues.push({ text: 'Usa il vecchio Google Analytics', year: 2014 });

  if (!clues.length) return { clues, estimatedYear: null };
  // L'indizio più vecchio pesa di più, ma non da solo
  const years = clues.map((c) => c.year).sort((a, b) => a - b);
  const oldest = years[0];
  const median = years[Math.floor(years.length / 2)];
  return { clues, estimatedYear: Math.round(oldest * 0.6 + median * 0.4) };
}

// ---------------------------------------------------------------------------
// Controlli di sicurezza
// ---------------------------------------------------------------------------

function getCertificate(host: string, signal: AbortSignal): Promise<null | { validTo: string; daysLeft: number; issuer: string; authorized: boolean; error?: string }> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: Awaited<ReturnType<typeof getCertificate>>) => {
      if (done) return;
      done = true;
      try {
        socket.destroy();
      } catch {}
      resolve(v);
    };
    const socket = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 4000 }, () => {
      const cert = socket.getPeerCertificate();
      if (!cert || !cert.valid_to) return finish(null);
      const validTo = new Date(cert.valid_to);
      finish({
        validTo: validTo.toISOString(),
        daysLeft: Math.floor((validTo.getTime() - Date.now()) / 86_400_000),
        issuer: (cert.issuer?.O as string) ?? (cert.issuer?.CN as string) ?? 'sconosciuto',
        authorized: socket.authorized,
        error: socket.authorizationError ? String(socket.authorizationError) : undefined,
      });
    });
    socket.on('error', () => finish(null));
    socket.on('timeout', () => finish(null));
    signal.addEventListener('abort', () => finish(null));
  });
}

async function checkHttpRedirect(host: string, signal: AbortSignal): Promise<boolean | null> {
  try {
    const u = new URL(`http://${host}/`);
    await assertPublicUrl(u);
    const res = await fetch(u, { redirect: 'manual', signal, headers: { 'User-Agent': UA } });
    res.body?.cancel().catch(() => {});
    const loc = res.headers.get('location') ?? '';
    return res.status >= 300 && res.status < 400 && loc.startsWith('https://');
  } catch {
    return null;
  }
}

async function checkLinks(anchors: string[], baseUrl: string, signal: AbortSignal) {
  const base = new URL(baseUrl);
  const seen = new Set<string>();
  const internal: string[] = [];
  const external: string[] = [];
  for (const a of anchors) {
    if (/^(mailto|tel|javascript|whatsapp|sms):/i.test(a)) continue;
    let u: URL;
    try {
      u = new URL(a, base);
    } catch {
      continue;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
    u.hash = '';
    const key = u.toString();
    if (seen.has(key) || key === base.toString()) continue;
    seen.add(key);
    (u.hostname === base.hostname ? internal : external).push(key);
  }
  // Priorità ai link interni, poi qualche esterno
  const picked = [...internal.slice(0, 14), ...external.slice(0, 6)].slice(0, MAX_LINKS);

  const results = await Promise.all(
    picked.map(async (url) => {
      const linkSignal = AbortSignal.any([signal, AbortSignal.timeout(4000)]);
      try {
        let { res } = await safeFetch(url, { method: 'HEAD', signal: linkSignal, maxRedirects: 4 });
        if ([403, 405, 501].includes(res.status)) {
          ({ res } = await safeFetch(url, { method: 'GET', signal: linkSignal, maxRedirects: 4 }));
          res.body?.cancel().catch(() => {});
        }
        return { url, status: res.status };
      } catch {
        return { url, status: 0 };
      }
    }),
  );
  return {
    checked: results.length,
    totalFound: seen.size,
    broken: results.filter((r) => r.status === 404 || r.status === 410 || (r.status >= 500 && r.status < 600)),
    unreachable: results.filter((r) => r.status === 0).length,
  };
}

// ---------------------------------------------------------------------------

function json(body: unknown, status = 200, cache = false) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=0, must-revalidate',
  };
  if (cache) {
    // Cache sulla CDN di Netlify: lo stesso URL analizzato nelle 6 ore successive
    // viene servito dalla cache senza far girare (e pagare) la funzione.
    headers['Netlify-CDN-Cache-Control'] = 'public, durable, s-maxage=21600, stale-while-revalidate=3600';
    headers['Netlify-Vary'] = 'query=url';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export default async (req: Request) => {
  const params = new URL(req.url).searchParams;
  let raw = (params.get('url') ?? '').trim();
  if (!raw) return json({ error: 'Inserisci l’indirizzo del sito.' }, 400);
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;

  let target: URL;
  try {
    target = new URL(raw);
    target.hash = '';
    await assertPublicUrl(target);
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
      return json({ error: 'Non troviamo questo dominio: controlla di averlo scritto giusto.' }, 400);
    }
    return json({ error: 'Questo indirizzo non sembra valido.' }, 400);
  }

  const deadline = AbortSignal.timeout(9000);

  // 1) Pagina principale (con fallback a http:// se l'https non risponde)
  let page: Awaited<ReturnType<typeof safeFetch>> | null = null;
  let html = '';
  const started = Date.now();
  for (const candidate of target.protocol === 'https:' ? [target.toString(), target.toString().replace(/^https:/, 'http:')] : [target.toString()]) {
    try {
      page = await safeFetch(candidate, { signal: AbortSignal.any([deadline, AbortSignal.timeout(6000)]) });
      html = await readLimited(page.res, MAX_HTML_BYTES);
      break;
    } catch {
      page = null;
    }
  }
  if (!page) {
    return json({ error: 'Non riusciamo a raggiungere il sito. Controlla l’indirizzo o riprova tra poco.' }, 502);
  }
  const responseMs = Date.now() - started;
  const finalUrl = new URL(page.finalUrl);
  const isHttps = finalUrl.protocol === 'https:';
  const h = page.res.headers;
  const parsed = parseHtml(html, finalUrl.toString());

  // 2) Controlli in parallelo
  const [cert, httpRedirects, links] = await Promise.all([
    getCertificate(finalUrl.hostname, deadline),
    checkHttpRedirect(finalUrl.hostname, AbortSignal.any([deadline, AbortSignal.timeout(3500)])),
    checkLinks(parsed.anchors, finalUrl.toString(), deadline),
  ]);

  const securityHeaders = {
    hsts: h.has('strict-transport-security'),
    csp: h.has('content-security-policy'),
    noSniff: (h.get('x-content-type-options') ?? '').toLowerCase().includes('nosniff'),
    frame: h.has('x-frame-options') || /frame-ancestors/i.test(h.get('content-security-policy') ?? ''),
    referrer: h.has('referrer-policy'),
  };
  const serverBanner = [h.get('server'), h.get('x-powered-by')].filter(Boolean).join(' · ') || null;
  const leaksVersion = /\d+\.\d+/.test(serverBanner ?? '');

  const age = ageClues(html, parsed, h, isHttps);

  return json(
    {
      url: target.toString(),
      finalUrl: finalUrl.toString(),
      status: page.res.status,
      redirects: page.hops.length,
      responseMs,
      htmlKb: Math.round(new TextEncoder().encode(html).byteLength / 1024),
      meta: {
        title: parsed.title,
        description: parsed.description,
        og: parsed.og,
        twitterCard: parsed.twitterCard,
        icon: parsed.icon,
        canonical: parsed.canonical,
        lang: parsed.lang,
        viewport: !!parsed.viewport,
        generator: parsed.generator,
        noindex: /noindex/i.test(parsed.robots ?? '') || /noindex/i.test(h.get('x-robots-tag') ?? ''),
        hasStructuredData: parsed.hasStructuredData,
        h1: parsed.h1,
        h1Count: parsed.h1Count,
        imgCount: parsed.imgCount,
        imgNoAlt: parsed.imgNoAlt,
      },
      security: {
        https: isHttps,
        httpRedirectsToHttps: httpRedirects,
        certificate: cert,
        headers: securityHeaders,
        serverBanner,
        leaksVersion,
      },
      links,
      age,
      checkedAt: new Date().toISOString(),
    },
    200,
    true,
  );
};
