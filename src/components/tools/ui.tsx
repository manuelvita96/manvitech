// Pezzi di interfaccia condivisi dagli strumenti gratuiti.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { scoreColor, track } from '../../lib/checkup';

export function ScoreRing({ score, size = 96, label, stroke = 8 }: { score: number; size?: number; label?: string; stroke?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 900);
      setShown(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [score]);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = scoreColor(score);
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ececec" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - shown / 100)}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-display font-bold" style={{ color, fontSize: size * 0.3 }}>
          {shown}
        </span>
      </div>
      {label && <span className="text-center text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</span>}
    </div>
  );
}

export function Card({ title, icon, children, className = '' }: { title?: ReactNode; icon?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-ink-100 bg-white p-6 sm:p-8 ${className}`} style={{ boxShadow: 'var(--shadow-card)' }}>
      {title && (
        <h2 className="mb-5 flex items-center gap-2 font-display text-xl font-bold text-ink-900">
          {icon && <span aria-hidden="true">{icon}</span>}
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

export function CheckRow({ ok, label, detail }: { ok: boolean | null; label: string; detail?: string }) {
  return (
    <li className="flex gap-3 py-2">
      <span
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          ok === null ? 'bg-ink-100 text-ink-500' : ok ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
        }`}
        aria-label={ok === null ? 'non verificabile' : ok ? 'ok' : 'da sistemare'}
      >
        {ok === null ? '?' : ok ? '✓' : '✗'}
      </span>
      <div>
        <p className="text-sm font-medium text-ink-800">{label}</p>
        {detail && <p className="mt-0.5 text-sm text-ink-500">{detail}</p>}
      </div>
    </li>
  );
}

const LOADING_LINES = [
  'Bussiamo alla porta del sito… 🚪',
  'Misuriamo quanto ci mette ad aprirsi ⏱️',
  'Lo proviamo su uno smartphone 📱',
  'Controlliamo il lucchetto della sicurezza 🔒',
  'Vediamo come appare su WhatsApp 💬',
  'Contiamo i chili della pagina ⚖️',
  'Cerchiamo le rughe del codice 👴',
  'Peschiamo i link rotti 🎣',
  'Chiediamo un parere a Google 🔍',
  'Quasi fatto, prepariamo la pagella 📝',
];

export function LoadingLines({ lines = LOADING_LINES }: { lines?: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % lines.length), 2600);
    return () => clearInterval(id);
  }, [lines.length]);
  return (
    <p key={i} className="tool-fade-in text-center text-ink-500" aria-live="polite">
      {lines[i]}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Coriandoli (canvas leggero, nessuna libreria)
// ---------------------------------------------------------------------------

export function fireConfetti() {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9998';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const colors = ['#ed7d31', '#f0396a', '#ffc79a', '#16a34a', '#3b82f6', '#facc15'];
  const parts = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200,
    y: innerHeight * 0.4,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 14 - 4,
    r: Math.random() * 6 + 4,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  const frame = (t: number) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.35;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (t - start < 3200) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Gratta e scopri
// ---------------------------------------------------------------------------

export function ScratchCard({ children, onReveal }: { children: ReactNode; onReveal: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [revealed, setRevealed] = useState(false);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const moves = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const g = ctx.createLinearGradient(0, 0, rect.width, rect.height);
    g.addColorStop(0, '#b8b8b8');
    g.addColorStop(0.5, '#e6e6e6');
    g.addColorStop(1, '#a5a5a5');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, rect.width, rect.height);
    // un po' di "brillantini"
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`;
      ctx.fillRect(Math.random() * rect.width, Math.random() * rect.height, 2, 2);
    }
    ctx.fillStyle = '#4c4c4c';
    ctx.font = '600 18px "Space Grotesk Variable", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ Gratta qui con il dito o il mouse ✨', rect.width / 2, rect.height / 2 + 6);
  }, []);

  function reveal() {
    if (revealed) return;
    setRevealed(true);
    fireConfetti();
    onReveal();
  }

  function clearedRatio(): number {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let clear = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 4 * 40) {
      total++;
      if (data[i] === 0) clear++;
    }
    return clear / total;
  }

  function scratch(x: number, y: number) {
    const canvas = canvasRef.current;
    if (!canvas || revealed) return;
    const ctx = canvas.getContext('2d')!;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = 42;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const from = last.current ?? { x, y };
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    last.current = { x, y };
    if (++moves.current % 12 === 0 && clearedRatio() > 0.45) reveal();
  }

  function pos(e: React.PointerEvent) {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  return (
    <div className="relative overflow-hidden rounded-2xl">
      <div className="flex min-h-40 flex-col items-center justify-center bg-gradient-to-br from-brand-50 to-white p-6 text-center">{children}</div>
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full touch-none transition-opacity duration-700 ${revealed ? 'pointer-events-none opacity-0' : 'cursor-grab'}`}
        onPointerDown={(e) => {
          drawing.current = true;
          last.current = null;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          const p = pos(e);
          scratch(p.x, p.y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const p = pos(e);
          scratch(p.x, p.y);
        }}
        onPointerUp={() => {
          drawing.current = false;
          last.current = null;
        }}
        aria-hidden="true"
      />
      {!revealed && (
        <button type="button" onClick={reveal} className="absolute bottom-2 right-2 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-ink-600 shadow">
          Scopri subito
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form contatti (Netlify Forms, stesso meccanismo del resto del sito)
// ---------------------------------------------------------------------------

export const LEAD_FORM_NAME = 'strumenti-gratuiti';

export function LeadForm({
  source,
  url,
  extra,
  title,
  subtitle,
  cta = 'Voglio il check-up gratuito',
}: {
  source: string;
  url?: string;
  extra?: Record<string, string>;
  title: string;
  subtitle?: string;
  cta?: string;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email || !consent) return;
    setStatus('sending');
    try {
      const payload: Record<string, string> = {
        'form-name': LEAD_FORM_NAME,
        name,
        email,
        phone,
        url: url ?? '',
        source,
        summary: extra ? Object.entries(extra).map(([k, v]) => `${k}: ${v}`).join('\n') : '',
        privacyConsent: 'true',
      };
      const res = await fetch(window.location.pathname, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(payload).toString(),
      });
      if (!res.ok) throw new Error();
      setStatus('ok');
      track('strumenti-contatto', { source });
    } catch {
      setStatus('error');
    }
  }

  if (status === 'ok') {
    return (
      <div className="rounded-2xl border border-brand-200 bg-brand-50 p-6 text-center">
        <p className="text-3xl" aria-hidden="true">🙌</p>
        <p className="mt-2 font-display text-lg font-semibold text-ink-900">Ricevuto, grazie!</p>
        <p className="mt-1 text-sm text-ink-600">Ti scriviamo entro 24 ore lavorative.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-left" name={LEAD_FORM_NAME}>
      <div>
        <p className="font-display text-lg font-semibold text-ink-900">{title}</p>
        {subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" autoComplete="name" className="tool-input" />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Telefono (facoltativo)" type="tel" autoComplete="tel" className="tool-input" />
      </div>
      <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="La tua email *" type="email" required autoComplete="email" className="tool-input w-full" />
      <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-600">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#ed7d31]" />
        <span>
          Ho letto l'
          <a href="/privacy-policy" target="_blank" className="font-medium text-brand-600 hover:underline">
            informativa privacy
          </a>{' '}
          e acconsento al trattamento dei miei dati per essere ricontattato/a. *
        </span>
      </label>
      <button type="submit" disabled={status === 'sending' || !consent} className="btn-primary w-full disabled:opacity-60">
        {status === 'sending' ? 'Un attimo…' : cta}
      </button>
      {status === 'error' && <p className="text-sm text-red-600">Qualcosa è andato storto, riprova o scrivici a info@manvitech.it.</p>}
    </form>
  );
}

export function ShareButton({ text, url }: { text: string; url: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    track('strumenti-condividi');
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch {
        /* annullato */
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  }
  return (
    <button type="button" onClick={share} className="btn-ghost">
      {copied ? 'Copiato! ✓' : 'Condividi il risultato'}
    </button>
  );
}
