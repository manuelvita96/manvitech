import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ToolError,
  ageLine,
  co2Line,
  co2PerVisit,
  formatBytes,
  formatSec,
  grade,
  normalizeUrl,
  overallScore,
  prettyHost,
  runPageSpeed,
  runScan,
  scoreColor,
  scoreFromChecks,
  securityChecks,
  seoExtraChecks,
  siteAnimal,
  socialChecks,
  track,
  type PsiResult,
  type ScanResult,
} from '../../lib/checkup';
import { Card, CheckRow, LeadForm, LoadingLines, ScoreRing, ScratchCard, ShareButton } from './ui';
import { PRIZE } from '../../data/strumenti';

type Part<T> = { state: 'idle' | 'loading' | 'done' | 'error'; data?: T; error?: string };

const STEPS = [
  { key: 'mobile', label: 'Velocità su smartphone' },
  { key: 'desktop', label: 'Velocità su computer' },
  { key: 'scan', label: 'Sicurezza, social e link' },
] as const;

export default function SiteCheckup() {
  const [input, setInput] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [inputError, setInputError] = useState('');
  const [mobile, setMobile] = useState<Part<PsiResult>>({ state: 'idle' });
  const [desktop, setDesktop] = useState<Part<PsiResult>>({ state: 'idle' });
  const [scan, setScan] = useState<Part<ScanResult>>({ state: 'idle' });
  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  function start(raw: string) {
    const u = normalizeUrl(raw);
    if (!u) {
      setInputError('Scrivi l’indirizzo del sito, per esempio: www.ilmiosito.it');
      return;
    }
    setInputError('');
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setUrl(u);
    setInput(prettyHost(u));
    const qs = new URLSearchParams({ url: u });
    history.replaceState(null, '', `${location.pathname}?${qs}`);
    track('checkup-avviato');

    const run = <T,>(fn: () => Promise<T>, set: (p: Part<T>) => void) => {
      set({ state: 'loading' });
      fn()
        .then((data) => !ac.signal.aborted && set({ state: 'done', data }))
        .catch((e) => {
          if (ac.signal.aborted) return;
          set({ state: 'error', error: e instanceof ToolError ? e.message : 'Qualcosa è andato storto. Riprova tra poco.' });
        });
    };
    run(() => runPageSpeed(u, 'mobile', ['performance', 'seo', 'accessibility', 'best-practices'], ac.signal), setMobile);
    run(() => runPageSpeed(u, 'desktop', ['performance'], ac.signal), setDesktop);
    run(() => runScan(u, ac.signal), setScan);
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('url');
    if (q) start(q);
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    start(input);
  }

  const parts = { mobile, desktop, scan };
  const loading = Object.values(parts).some((p) => p.state === 'loading');
  const allDone = url && !loading;
  const allFailed = allDone && Object.values(parts).every((p) => p.state === 'error');

  return (
    <div>
      <form onSubmit={onSubmit} className="mx-auto flex max-w-2xl flex-col gap-3 sm:flex-row">
        <label htmlFor="checkup-url" className="sr-only">
          Indirizzo del sito
        </label>
        <input
          id="checkup-url"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="www.ilmiosito.it"
          inputMode="url"
          autoComplete="url"
          className="tool-input flex-1 text-lg"
        />
        <button type="submit" disabled={loading} className="btn-primary shrink-0 disabled:opacity-60">
          {loading ? 'Analisi in corso…' : 'Fai il check-up'}
        </button>
      </form>
      {inputError && <p className="mt-2 text-center text-sm text-red-600">{inputError}</p>}

      <div ref={resultsRef} className="scroll-mt-28">
        {url && loading && (
          <div className="mx-auto mt-10 max-w-md rounded-3xl border border-ink-100 bg-white p-6" style={{ boxShadow: 'var(--shadow-card)' }}>
            <p className="text-center font-display font-semibold text-ink-900">Stiamo analizzando {prettyHost(url)}</p>
            <ul className="mt-4 space-y-2">
              {STEPS.map((s) => {
                const st = parts[s.key].state;
                return (
                  <li key={s.key} className="flex items-center gap-3 text-sm">
                    <span className="flex h-6 w-6 items-center justify-center">
                      {st === 'loading' ? <span className="tool-spinner" /> : st === 'done' ? '✅' : st === 'error' ? '⚠️' : '•'}
                    </span>
                    <span className={st === 'done' ? 'text-ink-800' : 'text-ink-500'}>{s.label}</span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 border-t border-ink-100 pt-4">
              <LoadingLines />
            </div>
            <p className="mt-3 text-center text-xs text-ink-500">Di solito ci vogliono 20-40 secondi: Google apre davvero il sito, come farebbe un visitatore.</p>
          </div>
        )}

        {allFailed && (
          <div className="mx-auto mt-10 max-w-xl rounded-3xl bg-red-50 p-6 text-center text-red-700">
            <p className="font-semibold">Non siamo riusciti ad analizzare il sito.</p>
            <p className="mt-1 text-sm">{mobile.error ?? scan.error}</p>
            <p className="mt-3 text-sm">
              Se il sito è davvero irraggiungibile,{' '}
              <a href="/contatti" className="font-semibold underline">
                scrivici
              </a>{' '}
              e lo controlliamo noi.
            </p>
          </div>
        )}

        {allDone && !allFailed && url && <Results url={url} mobile={mobile} desktop={desktop} scan={scan} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Results({ url, mobile, desktop, scan }: { url: string; mobile: Part<PsiResult>; desktop: Part<PsiResult>; scan: Part<ScanResult> }) {
  const m = mobile.data;
  const d = desktop.data;
  const s = scan.data;

  const computed = useMemo(() => {
    const sec = s ? securityChecks(s.security) : [];
    const soc = s ? socialChecks(s.meta) : [];
    const seoX = s ? seoExtraChecks(s.meta) : [];
    const secScore = s ? scoreFromChecks(sec) : undefined;
    const socScore = s ? scoreFromChecks(soc) : undefined;
    const seoExtra = s ? scoreFromChecks(seoX) : undefined;
    const seoScore =
      m?.scores.seo !== undefined && seoExtra !== undefined ? Math.round(m.scores.seo * 0.7 + seoExtra * 0.3) : (m?.scores.seo ?? seoExtra);
    const overall = overallScore([
      { score: m?.scores.performance, weight: 30 },
      { score: seoScore, weight: 15 },
      { score: m?.scores.accessibility, weight: 10 },
      { score: m?.scores['best-practices'], weight: 10 },
      { score: secScore, weight: 20 },
      { score: socScore, weight: 15 },
    ]);
    return { sec, soc, seoX, secScore, socScore, seoScore, overall };
  }, [m, s]);

  const overall = computed.overall ?? 0;
  const animal = siteAnimal(overall, s?.age.estimatedYear ?? null);
  const host = prettyHost(url);

  useEffect(() => {
    track('checkup-completato', { punteggio: overall });
  }, [overall]);

  // Le cose più importanti da sistemare, in ordine di gravità
  const todo: string[] = [];
  if (s && !s.security.https) todo.push('Attivare HTTPS: oggi il browser mostra "Non sicuro".');
  if (s?.security.certificate && s.security.certificate.daysLeft <= 0) todo.push('Rinnovare subito il certificato SSL scaduto.');
  if (s?.meta.noindex) todo.push('Il sito chiede a Google di non essere mostrato nei risultati: va corretto.');
  if (m?.scores.performance !== undefined && m.scores.performance < 50) todo.push(`Velocizzare il sito su smartphone (il contenuto principale appare dopo ${formatSec(m.lcp)}).`);
  if (s && !s.meta.viewport) todo.push('Rendere il sito leggibile sullo smartphone.');
  if (s?.security.https && s.security.httpRedirectsToHttps === false) todo.push('Portare automaticamente chi scrive http:// sulla versione sicura https://.');
  if (s && s.links.broken.length) todo.push(`Correggere ${s.links.broken.length} link rotti.`);
  if (s && !s.meta.og.image) todo.push('Aggiungere un’immagine di anteprima per WhatsApp e Facebook.');
  if (s && !s.meta.description) todo.push('Scrivere la descrizione che compare su Google.');
  if (s?.security.leaksVersion) todo.push('Nascondere le versioni del software dichiarate dal server.');
  if (s && s.age.estimatedYear && s.age.estimatedYear < 2016) todo.push('Aggiornare le tecnologie datate (vedi "Età del sito").');
  if (m?.scores.performance !== undefined && m.scores.performance >= 50 && m.scores.performance < 90) todo.push('Rendere più veloce il caricamento su smartphone.');

  const shareText = `Il mio sito ${host} ha preso ${overall}/100 al check-up di Manvitech ed è ${animal.name} ${animal.emoji}. E il tuo?`;

  return (
    <div className="mt-12 space-y-8">
      {/* Intestazione con il voto complessivo */}
      <Card className="tool-fade-in overflow-hidden">
        <div className="flex flex-col items-center gap-8 md:flex-row md:items-center">
          <ScoreRing score={overall} size={150} stroke={12} />
          <div className="flex-1 text-center md:text-left">
            <p className="text-sm font-semibold uppercase tracking-wide text-ink-500">Il voto di {host}</p>
            <p className="mt-2 font-display text-3xl font-bold text-ink-900 sm:text-4xl">
              Il tuo sito è {animal.name} <span aria-hidden="true">{animal.emoji}</span>
            </p>
            <p className="mt-2 text-ink-600">{animal.line}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3 md:justify-start">
              <ShareButton text={shareText} url="https://manvitech.it/strumenti/check-up" />
              <a href="#sistemare" className="btn-ghost">
                Cosa sistemare
              </a>
            </div>
          </div>
        </div>
      </Card>

      {/* Pagella */}
      <Card title="La pagella" icon="📝">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
          <Grade label="Velocità" score={m?.scores.performance} />
          <Grade label="Google (SEO)" score={computed.seoScore} />
          <Grade label="Sicurezza" score={computed.secScore} />
          <Grade label="Social" score={computed.socScore} />
          <Grade label="Accessibilità" score={m?.scores.accessibility} />
          <Grade label="Buone pratiche" score={m?.scores['best-practices']} />
        </div>
        {(mobile.state === 'error' || scan.state === 'error') && (
          <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Alcune analisi non sono riuscite ({[mobile.error, scan.error].filter(Boolean).join(' ')}): il voto tiene conto solo di quello che abbiamo potuto misurare.
          </p>
        )}
      </Card>

      {/* Velocità e screenshot */}
      {(m || d) && (
        <Card title="Come si vede e quanto è veloce" icon="⚡">
          <div className="grid gap-8 lg:grid-cols-[auto_1fr]">
            <div className="flex items-end justify-center gap-4">
              {m?.screenshot && (
                <figure className="text-center">
                  <div className="tool-phone">
                    <img src={m.screenshot} alt={`Il sito ${host} visto da smartphone`} className="block w-full" />
                  </div>
                  <figcaption className="mt-2 text-xs text-ink-500">Smartphone</figcaption>
                </figure>
              )}
              {d?.screenshot && (
                <figure className="hidden text-center sm:block">
                  <div className="tool-laptop">
                    <img src={d.screenshot} alt={`Il sito ${host} visto da computer`} className="block w-full" />
                  </div>
                  <figcaption className="mt-2 text-xs text-ink-500">Computer</figcaption>
                </figure>
              )}
            </div>
            <div className="grid content-start gap-3 sm:grid-cols-2">
              <Metric label="Velocità su smartphone" value={m?.scores.performance !== undefined ? `${m.scores.performance}/100` : '—'} score={m?.scores.performance} />
              <Metric label="Velocità su computer" value={d?.scores.performance !== undefined ? `${d.scores.performance}/100` : '—'} score={d?.scores.performance} />
              <Metric label="Contenuto principale visibile dopo" value={formatSec(m?.lcp)} hint="Su smartphone con rete 4G. Sotto i 2,5 s è ottimo." score={m?.lcp !== undefined ? (m.lcp <= 2.5 ? 95 : m.lcp <= 4 ? 60 : 20) : undefined} />
              <Metric label="Peso della pagina" value={formatBytes(m?.bytes)} hint="Quanti dati scarica chi apre la home." score={m?.bytes !== undefined ? (m.bytes < 1.5e6 ? 95 : m.bytes < 4e6 ? 60 : 20) : undefined} />
            </div>
          </div>
          {mobile.state === 'error' && <p className="mt-4 text-sm text-amber-700">{mobile.error}</p>}
        </Card>
      )}

      {s && <SocialPreview scan={s} checks={computed.soc} />}

      {s && (
        <div className="grid gap-8 lg:grid-cols-2">
          <Card title="Sicurezza" icon="🔒">
            <ul className="divide-y divide-ink-100">
              {computed.sec.map((c) => (
                <CheckRow key={c.label} {...c} />
              ))}
            </ul>
          </Card>
          <div className="space-y-8">
            <Card title="Link rotti" icon="🎣">
              {s.links.checked === 0 ? (
                <p className="text-sm text-ink-500">Non abbiamo trovato link da controllare nella home.</p>
              ) : s.links.broken.length === 0 ? (
                <p className="text-ink-700">
                  <span className="text-2xl">🎉</span> Nessun link rotto tra i {s.links.checked} che abbiamo controllato.
                </p>
              ) : (
                <>
                  <p className="text-ink-700">
                    <strong className="text-red-600">{s.links.broken.length}</strong> link rotti su {s.links.checked} controllati: i visitatori che ci cliccano trovano una pagina di errore.
                  </p>
                  <ul className="mt-3 space-y-1">
                    {s.links.broken.slice(0, 6).map((l) => (
                      <li key={l.url} className="truncate rounded-lg bg-red-50 px-3 py-1.5 font-mono text-xs text-red-700">
                        {l.status} · {l.url}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {s.links.totalFound > s.links.checked && (
                <p className="mt-3 text-xs text-ink-500">Abbiamo controllato un campione di {s.links.checked} link su {s.links.totalFound} presenti in home.</p>
              )}
            </Card>
            <Card title="Google e smartphone" icon="🔍">
              <ul className="divide-y divide-ink-100">
                {computed.seoX.map((c) => (
                  <CheckRow key={c.label} {...c} />
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {(s || m) && (
        <div className="grid gap-8 lg:grid-cols-2">
          {s && <AgeCard age={s.age} />}
          {m?.bytes !== undefined && <Co2Card bytes={m.bytes} />}
        </div>
      )}

      {/* Cosa sistemare + gratta e scopri */}
      <div id="sistemare" className="scroll-mt-28">
        <Card title={todo.length ? 'Da dove partirei io' : 'Ottimo lavoro!'} icon="🛠️">
          <div className="grid gap-8 lg:grid-cols-2">
            <div>
              {todo.length ? (
                <ol className="space-y-3">
                  {todo.slice(0, 5).map((t, i) => (
                    <li key={t} className="flex gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 font-display text-sm font-bold text-brand-700">{i + 1}</span>
                      <span className="text-ink-700">{t}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-ink-600">Il sito è in ottima forma. Se vuoi farlo crescere ancora (più contatti, più visibilità su Google), parliamone.</p>
              )}
              <p className="mt-6 text-sm text-ink-500">
                Questo è un controllo automatico della sola home page: utile per farsi un’idea, ma non sostituisce un’analisi fatta da una persona.
              </p>
            </div>
            <PrizeBox url={url} overall={overall} todo={todo} />
          </div>
        </Card>
      </div>
    </div>
  );
}

function Grade({ label, score }: { label: string; score?: number }) {
  if (score === undefined) {
    return (
      <div className="flex flex-col items-center gap-2 opacity-50">
        <div className="flex h-[84px] w-[84px] items-center justify-center rounded-full border-8 border-ink-100 text-ink-500">—</div>
        <span className="text-center text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</span>
      </div>
    );
  }
  return (
    <div className="relative">
      <ScoreRing score={score} size={84} label={label} />
      <span className="absolute -right-0 top-0 rounded-full px-2 py-0.5 text-xs font-bold text-white sm:right-2" style={{ background: scoreColor(score) }}>
        {grade(score)}
      </span>
    </div>
  );
}

function Metric({ label, value, hint, score }: { label: string; value: string; hint?: string; score?: number }) {
  return (
    <div className="rounded-2xl bg-ink-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold" style={{ color: score !== undefined ? scoreColor(score) : undefined }}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------

function truncate(s: string | undefined, n: number) {
  if (!s) return '';
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function SocialPreview({ scan, checks }: { scan: ScanResult; checks: ReturnType<typeof socialChecks> }) {
  const m = scan.meta;
  const host = prettyHost(scan.finalUrl);
  const title = m.og.title ?? m.title ?? host;
  const desc = m.og.description ?? m.description;
  const [imgOk, setImgOk] = useState(true);
  const image = m.og.image && imgOk ? m.og.image : undefined;
  const path = (() => {
    try {
      const u = new URL(scan.finalUrl);
      return u.pathname === '/' ? '' : u.pathname.split('/').filter(Boolean).join(' › ');
    } catch {
      return '';
    }
  })();

  return (
    <Card title="Come appare quando lo condividi" icon="💬">
      <div className="grid gap-6 lg:grid-cols-3">
        {/* WhatsApp */}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">WhatsApp</p>
          <div className="rounded-2xl p-4" style={{ background: '#efe7de' }}>
            <div className="ml-auto max-w-[95%] rounded-xl rounded-tr-none p-1.5 shadow-sm" style={{ background: '#d9fdd3' }}>
              <div className="overflow-hidden rounded-lg" style={{ background: '#d1f4cc' }}>
                {image ? (
                  <img src={image} alt="" className="aspect-[1.91/1] w-full object-cover" onError={() => setImgOk(false)} loading="lazy" />
                ) : (
                  <div className="flex aspect-[1.91/1] w-full items-center justify-center text-xs text-ink-500">nessuna immagine 😕</div>
                )}
                <div className="px-2.5 py-2">
                  <p className="line-clamp-2 text-[13px] font-semibold text-ink-900">{title}</p>
                  {desc && <p className="mt-0.5 line-clamp-2 text-xs text-ink-600">{desc}</p>}
                  <p className="mt-1 text-[11px] text-ink-500">{host}</p>
                </div>
              </div>
              <p className="px-1 pt-1.5 text-[13px] text-sky-700 underline">{truncate(scan.finalUrl, 40)}</p>
              <p className="pr-1 text-right text-[10px] text-ink-500">12:34 ✓✓</p>
            </div>
          </div>
        </div>
        {/* Facebook */}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">Facebook</p>
          <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
            {image ? (
              <img src={image} alt="" className="aspect-[1.91/1] w-full object-cover" loading="lazy" onError={() => setImgOk(false)} />
            ) : (
              <div className="flex aspect-[1.91/1] w-full items-center justify-center bg-ink-50 text-xs text-ink-500">nessuna immagine 😕</div>
            )}
            <div className="border-t border-ink-100 bg-[#f0f2f5] px-3 py-2.5">
              <p className="text-[11px] uppercase text-ink-500">{host}</p>
              <p className="line-clamp-2 text-[15px] font-semibold leading-tight text-ink-900">{title}</p>
              {desc && <p className="mt-0.5 line-clamp-1 text-[13px] text-ink-500">{desc}</p>}
            </div>
          </div>
        </div>
        {/* Google */}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">Google</p>
          <div className="rounded-xl border border-ink-100 bg-white p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-ink-100 bg-ink-50">
                {m.icon ? <img src={m.icon} alt="" className="h-4 w-4" loading="lazy" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} /> : null}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm text-ink-800">{m.og.siteName ?? host}</p>
                <p className="truncate text-xs text-ink-500">
                  {scan.finalUrl.split('/').slice(0, 3).join('/')}
                  {path && ` › ${path}`}
                </p>
              </div>
            </div>
            <p className="mt-2 text-lg leading-snug" style={{ color: '#1a0dab' }}>
              {truncate(m.title ?? host, 60)}
            </p>
            <p className="mt-1 text-sm text-ink-600">
              {m.description ? truncate(m.description, 158) : <span className="italic text-ink-500">Nessuna descrizione: Google ne inventa una prendendo un pezzo di testo a caso dalla pagina.</span>}
            </p>
          </div>
        </div>
      </div>
      <ul className="mt-6 grid gap-x-8 sm:grid-cols-2">
        {checks.map((c) => (
          <CheckRow key={c.label} {...c} />
        ))}
      </ul>
    </Card>
  );
}

function AgeCard({ age }: { age: ScanResult['age'] }) {
  const a = ageLine(age.estimatedYear);
  return (
    <Card title="Quanti anni ha il tuo sito?" icon="🎂">
      <p className="font-display text-3xl font-bold text-ink-900">{a.title}</p>
      {age.estimatedYear && <p className="text-sm text-ink-500">Tecnologie tipiche del {age.estimatedYear} circa</p>}
      <p className="mt-3 text-ink-600">{a.line}</p>
      {age.clues.length > 0 && (
        <>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink-500">Gli indizi che abbiamo trovato</p>
          <ul className="mt-2 space-y-1.5">
            {age.clues.map((c) => (
              <li key={c.text} className="flex items-start gap-2 text-sm text-ink-700">
                <span aria-hidden="true">🔎</span>
                {c.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function Co2Card({ bytes }: { bytes: number }) {
  const g = co2PerVisit(bytes);
  const l = co2Line(g);
  const yearlyKg = (g * 1000 * 12) / 1000; // 1.000 visite al mese
  const carKm = (yearlyKg * 1000) / 120; // ~120 g CO₂/km per un'auto media
  return (
    <Card title="Impatto ambientale" icon="🌍">
      <p className="font-display text-3xl font-bold" style={{ color: l.color }}>
        {g.toLocaleString('it-IT', { maximumFractionDigits: 2 })} g di CO₂
      </p>
      <p className="text-sm text-ink-500">per ogni visita alla home · {l.label}</p>
      <p className="mt-4 text-ink-600">
        Con 1.000 visite al mese sono circa <strong>{yearlyKg.toLocaleString('it-IT', { maximumFractionDigits: 1 })} kg</strong> di CO₂ all’anno: come percorrere{' '}
        <strong>{Math.round(carKm).toLocaleString('it-IT')} km</strong> in auto 🚗. {g >= 0.8 && 'Un sito più leggero inquina meno ed è anche più veloce.'}
      </p>
      <p className="mt-4 text-xs text-ink-500">Stima basata sul peso della pagina ({formatBytes(bytes)}) con il modello Sustainable Web Design.</p>
    </Card>
  );
}

function PrizeBox({ url, overall, todo }: { url: string; overall: number; todo: string[] }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="rounded-2xl border border-dashed border-brand-300 p-5">
      <p className="mb-3 text-center font-display font-semibold text-ink-900">🎁 C’è una sorpresa per te</p>
      <ScratchCard
        onReveal={() => {
          setRevealed(true);
          track('checkup-gratta');
        }}
      >
        <p className="text-4xl" aria-hidden="true">
          {PRIZE.emoji}
        </p>
        <p className="mt-2 font-display text-xl font-bold text-ink-900">{PRIZE.title}</p>
        <p className="mt-1 text-sm text-ink-600">{PRIZE.subtitle}</p>
      </ScratchCard>
      {revealed && (
        <div className="tool-fade-in mt-5">
          <LeadForm
            source="check-up"
            url={url}
            extra={{ punteggio: String(overall), premio: PRIZE.title, priorita: todo.slice(0, 5).join(' | ') }}
            title="Dove ti mandiamo il report?"
            subtitle={PRIZE.note}
            cta="Richiedi il tuo regalo"
          />
        </div>
      )}
    </div>
  );
}
