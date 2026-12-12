// Logica condivisa degli strumenti gratuiti (/strumenti): chiamate a Google
// PageSpeed, chiamata alla funzione /api/scan, calcolo dei punteggi e dei
// risultati "divertenti" (animale, età, CO₂).
//
// PageSpeed viene chiamato direttamente dal browser del visitatore: non passa
// da Netlify e quindi non consuma crediti del piano gratuito. Per avere una
// quota alta (25.000 analisi/giorno) serve una chiave API gratuita in
// PUBLIC_PAGESPEED_KEY (Netlify → Environment variables, scope "Builds").

const PSI_KEY = import.meta.env.PUBLIC_PAGESPEED_KEY as string | undefined;

export function normalizeUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!u.hostname.includes('.')) return null;
    u.hash = '';
    return u.toString();
  } catch {
    return null;
  }
}

export function prettyHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

// ---------------------------------------------------------------------------
// Google PageSpeed Insights
// ---------------------------------------------------------------------------

export type Strategy = 'mobile' | 'desktop';
export type Category = 'performance' | 'seo' | 'accessibility' | 'best-practices';

export interface PsiResult {
  strategy: Strategy;
  scores: Partial<Record<Category, number>>; // 0-100
  lcp?: number; // secondi
  fcp?: number;
  speedIndex?: number;
  tbt?: number; // ms
  cls?: number;
  bytes?: number;
  requests?: number;
  screenshot?: string; // data URL
  failedAudits: { id: string; title: string }[];
}

export class ToolError extends Error {}

export async function runPageSpeed(url: string, strategy: Strategy, categories: Category[], signal?: AbortSignal): Promise<PsiResult> {
  const qs = new URLSearchParams({ url, strategy, locale: 'it' });
  categories.forEach((c) => qs.append('category', c));
  if (PSI_KEY) qs.set('key', PSI_KEY);

  let res: Response;
  try {
    res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${qs}`, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ToolError('Non riusciamo a contattare Google PageSpeed. Controlla la connessione e riprova.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg: string = data?.error?.message ?? '';
    // Il messaggio originale di Google resta nella console, utile per capire i problemi della chiave
    console.warn('[PageSpeed]', res.status, PSI_KEY ? 'con chiave' : 'SENZA chiave', msg);
    if (res.status === 429) {
      throw new ToolError(
        PSI_KEY
          ? 'In questo momento ci sono troppe analisi in corso. Riprova tra un minuto.'
          : 'Il servizio di analisi è molto richiesto in questo momento. Riprova tra un minuto.',
      );
    }
    if (/API key not valid|API_KEY_INVALID|referer|referrer|has not been used|is disabled|SERVICE_DISABLED|PERMISSION_DENIED/i.test(msg)) {
      throw new ToolError('Il servizio di analisi non è configurato correttamente. Riprova più tardi o scrivici.');
    }
    if (/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|DNS_FAILURE|NO_FCP/i.test(msg)) {
      throw new ToolError('Google non riesce ad aprire questo sito: potrebbe essere offline, molto lento o bloccare i controlli automatici.');
    }
    throw new ToolError('Google PageSpeed non è riuscito ad analizzare il sito. Riprova tra poco.');
  }

  const lh = data.lighthouseResult ?? {};
  const audits = lh.audits ?? {};
  const num = (id: string) => (typeof audits[id]?.numericValue === 'number' ? audits[id].numericValue : undefined);
  const scores: PsiResult['scores'] = {};
  for (const c of categories) {
    const s = lh.categories?.[c]?.score;
    if (typeof s === 'number') scores[c] = Math.round(s * 100);
  }

  const failedAudits = Object.values<any>(audits)
    .filter((a) => a && typeof a.score === 'number' && a.score < 0.5 && a.scoreDisplayMode !== 'informative' && a.scoreDisplayMode !== 'manual')
    .map((a) => ({ id: a.id as string, title: (a.title as string).replace(/`/g, '') }));

  return {
    strategy,
    scores,
    lcp: num('largest-contentful-paint') !== undefined ? num('largest-contentful-paint')! / 1000 : undefined,
    fcp: num('first-contentful-paint') !== undefined ? num('first-contentful-paint')! / 1000 : undefined,
    speedIndex: num('speed-index') !== undefined ? num('speed-index')! / 1000 : undefined,
    tbt: num('total-blocking-time'),
    cls: num('cumulative-layout-shift'),
    bytes: num('total-byte-weight'),
    requests: audits['network-requests']?.details?.items?.length,
    screenshot: audits['final-screenshot']?.details?.data,
    failedAudits,
  };
}

// ---------------------------------------------------------------------------
// Funzione Netlify /api/scan
// ---------------------------------------------------------------------------

export interface ScanResult {
  url: string;
  finalUrl: string;
  status: number;
  redirects: number;
  responseMs: number;
  htmlKb: number;
  meta: {
    title?: string;
    description?: string;
    og: { title?: string; description?: string; image?: string; siteName?: string; type?: string };
    twitterCard?: string;
    icon?: string;
    canonical?: string;
    lang?: string;
    viewport: boolean;
    generator?: string;
    noindex: boolean;
    hasStructuredData: boolean;
    h1: string[];
    h1Count: number;
    imgCount: number;
    imgNoAlt: number;
  };
  security: {
    https: boolean;
    httpRedirectsToHttps: boolean | null;
    certificate: null | { validTo: string; daysLeft: number; issuer: string; authorized: boolean; error?: string };
    headers: { hsts: boolean; csp: boolean; noSniff: boolean; frame: boolean; referrer: boolean };
    serverBanner: string | null;
    leaksVersion: boolean;
  };
  links: { checked: number; totalFound: number; broken: { url: string; status: number }[]; unreachable: number };
  age: { clues: { text: string; year: number }[]; estimatedYear: number | null };
}

export async function runScan(url: string, signal?: AbortSignal): Promise<ScanResult> {
  let res: Response;
  try {
    res = await fetch(`/api/scan?url=${encodeURIComponent(url)}`, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ToolError('Non riusciamo a completare i controlli. Riprova tra poco.');
  }
  if (res.status === 429) throw new ToolError('Hai fatto molte analisi di fila: aspetta un minuto e riprova.');
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ToolError(data?.error ?? 'Non riusciamo a completare i controlli. Riprova tra poco.');
  return data as ScanResult;
}

// ---------------------------------------------------------------------------
// Punteggi
// ---------------------------------------------------------------------------

export interface Check {
  ok: boolean | null; // null = non verificabile
  label: string;
  detail?: string;
  weight: number;
}

export function securityChecks(s: ScanResult['security']): Check[] {
  const cert = s.certificate;
  const checks: Check[] = [
    {
      ok: s.https,
      label: s.https ? 'Il sito usa HTTPS' : 'Il sito non usa HTTPS',
      detail: s.https ? undefined : 'I browser lo segnalano come "Non sicuro" e Google lo penalizza.',
      weight: 4,
    },
    {
      ok: cert ? cert.authorized && cert.daysLeft > 0 : s.https ? null : false,
      label: !cert ? 'Certificato SSL non trovato' : cert.daysLeft <= 0 ? 'Il certificato SSL è scaduto!' : cert.authorized ? 'Certificato SSL valido' : 'Certificato SSL non valido',
      detail: cert
        ? cert.daysLeft > 0
          ? `Scade tra ${cert.daysLeft} giorni (${new Date(cert.validTo).toLocaleDateString('it-IT')}) · emesso da ${cert.issuer}`
          : `È scaduto il ${new Date(cert.validTo).toLocaleDateString('it-IT')}: i visitatori vedono un avviso di pericolo.`
        : undefined,
      weight: 4,
    },
  ];
  if (cert && cert.daysLeft > 0 && cert.daysLeft < 15) {
    checks.push({ ok: false, label: 'Il certificato scade a breve', detail: 'Se il rinnovo automatico non funziona, il sito diventerà "non sicuro".', weight: 2 });
  }
  checks.push(
    {
      ok: s.httpRedirectsToHttps,
      label: s.httpRedirectsToHttps ? 'Chi scrive http:// viene portato su https://' : 'Chi scrive http:// non viene portato su https://',
      weight: 2,
    },
    { ok: s.headers.hsts, label: 'Protezione HSTS', detail: s.headers.hsts ? undefined : 'Obbliga il browser a usare sempre la connessione sicura.', weight: 1 },
    { ok: s.headers.noSniff, label: 'Protezione dai file camuffati (nosniff)', weight: 1 },
    { ok: s.headers.frame, label: 'Protezione dal clickjacking', detail: s.headers.frame ? undefined : 'Impedisce ad altri siti di "incorniciare" il tuo per ingannare i visitatori.', weight: 1 },
    { ok: s.headers.csp, label: 'Content Security Policy', detail: s.headers.csp ? undefined : 'Limita gli script che possono girare sul sito.', weight: 1 },
    {
      ok: !s.leaksVersion,
      label: s.leaksVersion ? 'Il server rivela la versione del software' : 'Il server non rivela versioni del software',
      detail: s.leaksVersion && s.serverBanner ? `Dichiara "${s.serverBanner}": un'informazione utile a chi cerca falle.` : undefined,
      weight: 1,
    },
  );
  return checks;
}

export function socialChecks(m: ScanResult['meta']): Check[] {
  return [
    { ok: !!m.title, label: m.title ? 'Titolo della pagina presente' : 'Manca il titolo della pagina', weight: 3 },
    {
      ok: !!m.description && m.description.length >= 50,
      label: !m.description ? 'Manca la descrizione per Google' : m.description.length < 50 ? 'Descrizione per Google troppo corta' : 'Descrizione per Google presente',
      weight: 2,
    },
    { ok: !!m.og.image, label: m.og.image ? 'Immagine di anteprima per i social' : 'Nessuna immagine quando condividi il link', detail: m.og.image ? undefined : 'Su WhatsApp e Facebook il link appare spoglio e attira meno clic.', weight: 3 },
    { ok: !!m.og.title, label: m.og.title ? 'Titolo per i social (og:title)' : 'Manca il titolo per i social (og:title)', weight: 1 },
    { ok: !!m.og.description, label: m.og.description ? 'Descrizione per i social' : 'Manca la descrizione per i social', weight: 1 },
    { ok: !!m.icon, label: 'Icona del sito (favicon)', weight: 1 },
  ];
}

export function seoExtraChecks(m: ScanResult['meta']): Check[] {
  return [
    { ok: !m.noindex, label: m.noindex ? 'Il sito chiede a Google di NON essere indicizzato!' : 'Il sito è visibile a Google', weight: 3 },
    { ok: m.viewport, label: m.viewport ? 'Pensato per lo smartphone' : 'Non è pensato per lo smartphone', weight: 3 },
    { ok: m.h1Count === 1, label: m.h1Count === 1 ? 'Un titolo principale (H1) chiaro' : m.h1Count === 0 ? 'Manca il titolo principale (H1)' : `Ci sono ${m.h1Count} titoli principali (H1)`, weight: 1 },
    { ok: m.imgNoAlt === 0, label: m.imgNoAlt === 0 ? 'Tutte le immagini hanno una descrizione' : `${m.imgNoAlt} immagini senza descrizione (alt)`, weight: 1 },
    { ok: m.hasStructuredData, label: m.hasStructuredData ? 'Dati strutturati per Google' : 'Nessun dato strutturato per Google', weight: 1 },
  ];
}

export function scoreFromChecks(checks: Check[]): number {
  const valid = checks.filter((c) => c.ok !== null);
  const total = valid.reduce((s, c) => s + c.weight, 0);
  if (!total) return 0;
  return Math.round((valid.filter((c) => c.ok).reduce((s, c) => s + c.weight, 0) / total) * 100);
}

export function overallScore(parts: { score: number | undefined; weight: number }[]): number | null {
  const valid = parts.filter((p) => typeof p.score === 'number');
  const w = valid.reduce((s, p) => s + p.weight, 0);
  if (!w) return null;
  return Math.round(valid.reduce((s, p) => s + (p.score as number) * p.weight, 0) / w);
}

export function scoreColor(score: number): string {
  if (score >= 90) return '#16a34a';
  if (score >= 50) return '#ea8a0c';
  return '#dc2626';
}

export function grade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'E';
}

// ---------------------------------------------------------------------------
// I risultati divertenti
// ---------------------------------------------------------------------------

export interface Animal {
  emoji: string;
  name: string;
  line: string;
}

export function siteAnimal(score: number, estimatedYear: number | null): Animal {
  if (estimatedYear && estimatedYear < 2012) {
    return { emoji: '🦕', name: 'un dinosauro', line: 'Maestoso, rispettabile… ma di un\'altra era geologica del web.' };
  }
  if (score >= 90) return { emoji: '🐆', name: 'un ghepardo', line: 'Scattante, elegante e difficile da raggiungere. Complimenti!' };
  if (score >= 75) return { emoji: '🦊', name: 'una volpe', line: 'Sveglio e in forma: con qualche ritocco diventa imbattibile.' };
  if (score >= 60) return { emoji: '🐕', name: 'un labrador', line: 'Simpatico e affidabile, ma ogni tanto si distrae e rallenta.' };
  if (score >= 40) return { emoji: '🐢', name: 'una tartaruga', line: 'Arriva al traguardo… ma i clienti nel frattempo vanno altrove.' };
  return { emoji: '🦥', name: 'un bradipo', line: 'Adorabile, ma i visitatori si addormentano prima che il sito si apra.' };
}

export function ageLine(year: number | null): { title: string; line: string } {
  const now = new Date().getFullYear();
  if (!year) return { title: 'Giovane e in forma', line: 'Non abbiamo trovato segni evidenti di vecchiaia. 🎉' };
  const age = now - year;
  if (year <= 2005) return { title: `Circa ${age} anni`, line: 'Ha l\'età di un Nokia 3310 📱: indistruttibile, ma oggi un po\' scomodo.' };
  if (year <= 2009) return { title: `Circa ${age} anni`, line: 'Contemporaneo del primo iPhone 📱 e dei DVD a noleggio 📀.' };
  if (year <= 2012) return { title: `Circa ${age} anni`, line: 'Coetaneo del Gangnam Style 🕺: famoso un tempo, oggi fa un po\' tenerezza.' };
  if (year <= 2016) return { title: `Circa ${age} anni`, line: 'È nato ai tempi dei Pokémon GO 🐭: andava di moda, ma il web nel frattempo è cambiato molto.' };
  if (year <= 2019) return { title: `Circa ${age} anni`, line: 'Qualche ruga c\'è: niente di grave, ma un tagliando gli farebbe bene 🔧.' };
  return { title: 'Abbastanza recente', line: 'Qualche dettaglio datato, ma nel complesso è al passo coi tempi 👍.' };
}

/**
 * Stima della CO₂ per visita (modello "Sustainable Web Design", semplificato):
 * ~0,81 kWh per GB trasferito, 442 g CO₂ per kWh (media mondiale),
 * con il 25% di visitatori di ritorno che scaricano solo il 2% della pagina.
 */
export function co2PerVisit(bytes: number): number {
  const gb = bytes / 1e9;
  const energy = gb * 0.81;
  const adjusted = energy * (0.75 + 0.25 * 0.02);
  return adjusted * 442;
}

export function co2Line(grams: number): { label: string; color: string } {
  if (grams < 0.3) return { label: 'Leggerissimo 🌱', color: '#16a34a' };
  if (grams < 0.8) return { label: 'Nella media 🌿', color: '#ea8a0c' };
  return { label: 'Pesante 🏭', color: '#dc2626' };
}

export function formatBytes(b?: number): string {
  if (b === undefined) return '—';
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / 1024 / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB`;
}

export function formatSec(s?: number): string {
  if (s === undefined) return '—';
  return `${s.toLocaleString('it-IT', { maximumFractionDigits: 1 })} s`;
}

export function track(event: string, data?: Record<string, string | number>) {
  try {
    (window as any).umami?.track(event, data);
  } catch {}
}
