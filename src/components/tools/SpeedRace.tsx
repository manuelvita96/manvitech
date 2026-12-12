import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ToolError, formatSec, normalizeUrl, prettyHost, runPageSpeed, track, type PsiResult } from '../../lib/checkup';
import { Card, LeadForm, LoadingLines, ShareButton, fireConfetti } from './ui';

type Racer = { url: string; result?: PsiResult; error?: string };

const CAR_COLORS = ['#ed7d31', '#3b82f6'];
const RACE_LINES = [
  'I piloti scaldano i motori… 🔥',
  'Google sta aprendo i due siti su uno smartphone 📱',
  'Controllo gomme e carburante ⛽',
  'Si misurano i tempi al millesimo ⏱️',
  'La bandiera sta per abbassarsi… 🏁',
];

function Car({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 64 28" className="h-7 w-16 drop-shadow" aria-hidden="true">
      <path d="M6 18 L12 10 Q14 7 18 7 L36 7 Q40 7 43 10 L49 15 L58 16 Q62 17 62 20 L62 22 L4 22 L4 20 Q4 18 6 18 Z" fill={color} />
      <path d="M17 10 L24 10 L24 15 L13 15 Z M27 10 L35 10 Q38 10 40 12 L43 15 L27 15 Z" fill="#dff3ff" opacity="0.9" />
      <circle cx="16" cy="22" r="5" fill="#171717" />
      <circle cx="16" cy="22" r="2" fill="#b8b8b8" />
      <circle cx="49" cy="22" r="5" fill="#171717" />
      <circle cx="49" cy="22" r="2" fill="#b8b8b8" />
    </svg>
  );
}

export default function SpeedRace() {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [error, setError] = useState('');
  const [racers, setRacers] = useState<Racer[] | null>(null);
  const [phase, setPhase] = useState<'idle' | 'measuring' | 'racing' | 'finished'>('idle');
  const [progress, setProgress] = useState<number[]>([0, 0]);
  const [clock, setClock] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const ua = normalizeUrl(a);
    const ub = normalizeUrl(b);
    if (!ua || !ub) {
      setError('Scrivi gli indirizzi di entrambi i siti, per esempio www.ilmiosito.it');
      return;
    }
    if (prettyHost(ua) === prettyHost(ub)) {
      setError('Serve un avversario: inserisci due siti diversi 😉');
      return;
    }
    setError('');
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const list: Racer[] = [{ url: ua }, { url: ub }];
    setRacers(list);
    setProgress([0, 0]);
    setClock(0);
    setPhase('measuring');
    track('gara-avviata');

    const results = await Promise.all(
      list.map((r) =>
        runPageSpeed(r.url, 'mobile', ['performance'], ac.signal)
          .then((result) => ({ ...r, result }))
          .catch((err) => ({ ...r, error: err instanceof ToolError ? err.message : 'Non è stato possibile misurarlo.' })),
      ),
    );
    if (ac.signal.aborted) return;
    setRacers(results);
    if (results.every((r) => r.error)) {
      setPhase('idle');
      setError(results[0].error ?? 'Non siamo riusciti a misurare i siti.');
      return;
    }
    race(results);
  }

  function race(list: Racer[]) {
    setPhase('racing');
    // Tempo "di gara" = momento in cui il contenuto principale appare (LCP) su smartphone.
    const times = list.map((r) => r.result?.lcp ?? r.result?.speedIndex ?? Infinity);
    const finite = times.filter(Number.isFinite);
    const slowest = Math.max(...finite);
    // La gara dura al massimo ~7 secondi reali, mantenendo le proporzioni tra i due siti.
    const scale = Math.min(1, 7 / slowest) * 1000;
    const start = performance.now();
    const raceEnd = slowest * scale + 400;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = (t: number) => {
      const elapsed = reduce ? raceEnd : t - start;
      setClock(Math.min(elapsed / scale, slowest));
      setProgress(
        times.map((time) => {
          if (!Number.isFinite(time)) return Math.min(0.35, elapsed / 4000); // in panne a metà strada
          return Math.min(1, elapsed / (time * scale));
        }),
      );
      if (elapsed < raceEnd) requestAnimationFrame(frame);
      else {
        setPhase('finished');
        fireConfetti();
        track('gara-completata');
      }
    };
    requestAnimationFrame(frame);
  }

  const done = phase === 'finished' && racers;
  const times = racers?.map((r) => r.result?.lcp ?? r.result?.speedIndex ?? Infinity) ?? [];
  const winnerIdx = done ? (times[0] <= times[1] ? 0 : 1) : -1;
  const loserIdx = winnerIdx === 0 ? 1 : 0;
  const gap = done && Number.isFinite(times[loserIdx]) ? times[loserIdx] - times[winnerIdx] : null;

  return (
    <div>
      <form onSubmit={onSubmit} className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <div>
          <label htmlFor="race-a" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-400">
            Il tuo sito
          </label>
          <input id="race-a" value={a} onChange={(e) => setA(e.target.value)} placeholder="www.ilmiosito.it" inputMode="url" className="tool-input w-full" />
        </div>
        <span className="self-end pb-3.5 text-center font-display text-xl font-bold text-ink-300">VS</span>
        <div>
          <label htmlFor="race-b" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-400">
            Il concorrente
          </label>
          <input id="race-b" value={b} onChange={(e) => setB(e.target.value)} placeholder="www.concorrente.it" inputMode="url" className="tool-input w-full" />
        </div>
        <button type="submit" disabled={phase === 'measuring' || phase === 'racing'} className="btn-primary sm:col-span-3 disabled:opacity-60">
          {phase === 'measuring' ? 'Misuriamo i tempi…' : phase === 'racing' ? 'Gara in corso!' : '🏁 Via alla gara'}
        </button>
      </form>
      {error && <p className="mt-3 text-center text-sm text-red-600">{error}</p>}

      {racers && phase !== 'idle' && (
        <div className="mt-10">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <p className="font-display text-sm font-semibold uppercase tracking-wide text-ink-400">Gara su smartphone · rete 4G</p>
              <p className="font-mono text-lg font-bold text-ink-900" aria-live="off">
                {phase === 'measuring' ? '0,0 s' : formatSec(clock)}
              </p>
            </div>
            <div className="race-track relative space-y-3 rounded-2xl bg-ink-800 p-3 pr-8">
              <div className="race-finish absolute bottom-0 right-3 top-0 w-4" aria-hidden="true" />
              {racers.map((r, i) => (
                <div key={r.url} className="relative h-14 rounded-xl border-y-2 border-dashed border-white/15">
                  <div
                    className={`absolute top-1/2 -translate-y-1/2 ${phase === 'measuring' ? 'race-rev' : ''}`}
                    style={{ left: `calc(${progress[i] * 100}% - ${progress[i] * 64}px)` }}
                  >
                    <Car color={CAR_COLORS[i]} />
                    {r.error && phase !== 'measuring' && (progress[i] ?? 0) >= 0.35 && <span className="absolute -top-4 left-6 text-xl">💥</span>}
                  </div>
                  <span className="absolute left-2 top-0.5 max-w-[60%] truncate text-[11px] font-semibold text-white/70">{prettyHost(r.url)}</span>
                </div>
              ))}
            </div>
            {phase === 'measuring' && (
              <div className="mt-6">
                <LoadingLines lines={RACE_LINES} />
                <p className="mt-2 text-center text-xs text-ink-400">Google apre davvero i due siti: servono 20-40 secondi.</p>
              </div>
            )}
          </Card>

          {done && (
            <div className="tool-fade-in mt-8 grid gap-8 lg:grid-cols-2">
              <Card>
                <p className="text-5xl" aria-hidden="true">
                  🏆
                </p>
                <p className="mt-3 font-display text-2xl font-bold text-ink-900">Vince {prettyHost(racers[winnerIdx].url)}!</p>
                <p className="mt-2 text-ink-600">
                  {gap !== null
                    ? gap < 0.3
                      ? 'Arrivo al fotofinish: praticamente un pareggio.'
                      : `Arriva ${gap.toLocaleString('it-IT', { maximumFractionDigits: 1 })} secondi prima. Su smartphone ogni secondo in più fa perdere visitatori.`
                    : `L’altro sito non è nemmeno arrivato al traguardo: ${racers[loserIdx].error}`}
                </p>
                <ul className="mt-5 space-y-2">
                  {racers.map((r, i) => (
                    <li key={r.url} className="flex items-center justify-between gap-4 rounded-xl bg-ink-50 px-4 py-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: CAR_COLORS[i] }} />
                        <span className="truncate text-sm font-medium text-ink-800">{prettyHost(r.url)}</span>
                      </span>
                      <span className="shrink-0 text-sm text-ink-600">
                        {r.result ? (
                          <>
                            <strong className="font-mono">{formatSec(times[i])}</strong> · voto {r.result.scores.performance ?? '—'}/100
                          </>
                        ) : (
                          'non misurabile'
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-ink-400">Tempo = quando il contenuto principale della home diventa visibile (LCP), misurato da Google PageSpeed.</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <ShareButton
                    text={`Gara di velocità: ${prettyHost(racers[winnerIdx].url)} batte ${prettyHost(racers[loserIdx].url)}! 🏁 Sfida anche tu un concorrente:`}
                    url="https://manvitech.it/strumenti/gara"
                  />
                  <a href={`/strumenti/check-up?url=${encodeURIComponent(racers[0].url)}`} className="btn-ghost">
                    Check-up completo del mio sito
                  </a>
                </div>
              </Card>
              <Card>
                <LeadForm
                  source="gara"
                  url={racers[0].url}
                  extra={{
                    avversario: racers[1].url,
                    tempi: racers.map((r, i) => `${prettyHost(r.url)} ${Number.isFinite(times[i]) ? formatSec(times[i]) : 'n/d'}`).join(' vs '),
                  }}
                  title={winnerIdx === 0 ? 'Hai vinto! Vuoi staccare ancora di più gli avversari?' : 'Vuoi vincere la prossima gara?'}
                  subtitle="Ti diciamo gratis cosa rallenta il tuo sito e quanto costa renderlo veloce."
                  cta="Rendiamolo più veloce"
                />
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
