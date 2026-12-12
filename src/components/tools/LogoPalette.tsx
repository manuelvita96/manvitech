import { useEffect, useRef, useState } from 'react';
import { track } from '../../lib/checkup';
import { Card, LeadForm } from './ui';

// Tutto avviene nel browser: il logo non viene caricato su nessun server.

type RGB = [number, number, number];

const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): RGB {
  h /= 360;
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

function luminance([r, g, b]: RGB) {
  const c = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contrast(a: RGB, b: RGB) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function kmeans(pixels: RGB[], k: number): { color: RGB; count: number }[] {
  if (!pixels.length) return [];
  // inizializzazione k-means++ deterministica (prende il pixel più lontano)
  const centers: RGB[] = [pixels[Math.floor(pixels.length / 2)]];
  while (centers.length < k) {
    let best = pixels[0];
    let bestD = -1;
    for (let i = 0; i < pixels.length; i += 3) {
      const d = Math.min(...centers.map((c) => dist(c, pixels[i])));
      if (d > bestD) {
        bestD = d;
        best = pixels[i];
      }
    }
    if (bestD < 12) break;
    centers.push(best);
  }
  let assign = new Array(pixels.length).fill(0);
  for (let it = 0; it < 12; it++) {
    assign = pixels.map((p) => {
      let bi = 0;
      let bd = Infinity;
      centers.forEach((c, i) => {
        const d = dist(c, p);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
      return bi;
    });
    const sums = centers.map(() => [0, 0, 0, 0]);
    pixels.forEach((p, i) => {
      const s = sums[assign[i]];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    });
    sums.forEach((s, i) => {
      if (s[3]) centers[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
  }
  const counts = centers.map(() => 0);
  assign.forEach((a) => counts[a]++);
  return centers.map((color, i) => ({ color, count: counts[i] })).filter((c) => c.count > 0);
}

interface FontPair {
  mood: string;
  heading: string;
  body: string;
  family: string; // per Google Fonts
}

const FONT_PAIRS: Record<string, FontPair> = {
  tech: { mood: 'Moderno e affidabile', heading: 'Space Grotesk', body: 'Inter', family: 'Space+Grotesk:wght@600;700&family=Inter:wght@400;600' },
  natural: { mood: 'Naturale e genuino', heading: 'Lora', body: 'Work Sans', family: 'Lora:wght@600;700&family=Work+Sans:wght@400;600' },
  warm: { mood: 'Caldo e accogliente', heading: 'Baloo 2', body: 'Nunito', family: 'Baloo+2:wght@600;700&family=Nunito:wght@400;600' },
  energy: { mood: 'Energico e deciso', heading: 'Montserrat', body: 'Open Sans', family: 'Montserrat:wght@700;800&family=Open+Sans:wght@400;600' },
  creative: { mood: 'Creativo e originale', heading: 'Poppins', body: 'Karla', family: 'Poppins:wght@600;700&family=Karla:wght@400;600' },
  elegant: { mood: 'Elegante e raffinato', heading: 'Playfair Display', body: 'Lato', family: 'Playfair+Display:wght@600;700&family=Lato:wght@400;700' },
};

function suggestFonts(primary: RGB): string {
  const [h, s, l] = rgbToHsl(primary);
  if (s < 0.15) return l < 0.5 ? 'elegant' : 'tech';
  if (h >= 180 && h < 260) return 'tech';
  if (h >= 75 && h < 180) return 'natural';
  if (h >= 260 && h < 330) return 'creative';
  if (h >= 20 && h < 75) return 'warm';
  return s > 0.55 ? 'energy' : 'elegant';
}

interface Palette {
  roles: { name: string; hint: string; color: RGB }[];
  raw: { color: RGB; share: number }[];
}

function buildPalette(img: HTMLImageElement): Palette {
  const canvas = document.createElement('canvas');
  const max = 140;
  const ratio = Math.min(1, max / Math.max(img.naturalWidth || max, img.naturalHeight || max));
  canvas.width = Math.max(1, Math.round((img.naturalWidth || max) * ratio));
  canvas.height = Math.max(1, Math.round((img.naturalHeight || max) * ratio));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const pixels: RGB[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue; // trasparente
    const p: RGB = [data[i], data[i + 1], data[i + 2]];
    if (p[0] > 242 && p[1] > 242 && p[2] > 242) continue; // sfondo bianco
    pixels.push(p);
  }
  let clusters = kmeans(pixels, 7);
  // unisce i colori quasi identici
  const merged: { color: RGB; count: number }[] = [];
  for (const c of clusters.sort((a, b) => b.count - a.count)) {
    const near = merged.find((m) => dist(m.color, c.color) < 38);
    if (near) near.count += c.count;
    else merged.push({ ...c });
  }
  clusters = merged.filter((c) => c.count / pixels.length > 0.01);
  const total = clusters.reduce((s, c) => s + c.count, 0) || 1;
  const raw = clusters.map((c) => ({ color: c.color, share: c.count / total }));

  const sat = (c: RGB) => rgbToHsl(c)[1];
  const lig = (c: RGB) => rgbToHsl(c)[2];
  const vivid = [...raw].sort((a, b) => b.share * (0.25 + sat(b.color)) - a.share * (0.25 + sat(a.color)));
  const primary: RGB = vivid[0]?.color ?? [237, 125, 49];
  const [ph, ps] = rgbToHsl(primary);
  const secondary: RGB =
    vivid.find((c) => dist(c.color, primary) > 80 && lig(c.color) > 0.15 && lig(c.color) < 0.9)?.color ?? hslToRgb((ph + 30) % 360, Math.max(ps, 0.4), 0.45);
  const accent: RGB =
    vivid.find((c) => dist(c.color, primary) > 80 && dist(c.color, secondary) > 80 && sat(c.color) > 0.35)?.color ?? hslToRgb((ph + 180) % 360, Math.max(ps, 0.55), 0.5);
  const darkFromLogo = raw.find((c) => lig(c.color) < 0.22)?.color;
  const dark: RGB = darkFromLogo ?? hslToRgb(ph, Math.min(ps, 0.25), 0.13);
  const light: RGB = hslToRgb(ph, Math.min(Math.max(ps, 0.3), 0.7), 0.965);

  return {
    raw,
    roles: [
      { name: 'Primario', hint: 'Bottoni e dettagli importanti', color: primary },
      { name: 'Secondario', hint: 'Titoli, icone, sezioni', color: secondary },
      { name: 'Accento', hint: 'Da usare con parsimonia', color: accent },
      { name: 'Testo', hint: 'Testi e titoli', color: dark },
      { name: 'Sfondo', hint: 'Sezioni chiare', color: light },
    ],
  };
}

const loadedFonts = new Set<string>();
function loadFont(pair: FontPair) {
  if (loadedFonts.has(pair.family)) return;
  loadedFonts.add(pair.family);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${pair.family}&display=swap`;
  document.head.appendChild(link);
}

export default function LogoPalette() {
  const [logo, setLogo] = useState<string | null>(null);
  const [palette, setPalette] = useState<Palette | null>(null);
  const [fontKey, setFontKey] = useState('tech');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleFile(file?: File | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Carica un’immagine (PNG, JPG, SVG o WebP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('L’immagine è troppo grande (massimo 8 MB).');
      return;
    }
    setError('');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const p = buildPalette(img);
      if (!p.raw.length) {
        setError('Non troviamo colori in questa immagine: forse è tutta bianca o trasparente?');
        return;
      }
      setLogo(url);
      setPalette(p);
      setFontKey(suggestFonts(p.roles[0].color));
      track('palette-creata');
    };
    img.onerror = () => setError('Non riusciamo a leggere questa immagine.');
    img.src = url;
  }

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
      if (f) handleFile(f);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const pair = FONT_PAIRS[fontKey];
  useEffect(() => {
    if (palette) loadFont(pair);
  }, [palette, pair]);

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {}
  }

  const css = palette
    ? `:root {\n${palette.roles.map((r) => `  --colore-${r.name.toLowerCase()}: ${toHex(r.color)};`).join('\n')}\n  --font-titoli: "${pair.heading}", sans-serif;\n  --font-testo: "${pair.body}", sans-serif;\n}`
    : '';

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`mx-auto flex max-w-2xl flex-col items-center gap-4 rounded-3xl border-2 border-dashed p-8 text-center transition-colors ${
          dragging ? 'border-brand-400 bg-brand-50' : 'border-ink-200 bg-white'
        }`}
      >
        {logo ? <img src={logo} alt="Il tuo logo" className="max-h-24 max-w-[16rem] object-contain" /> : <span className="text-5xl" aria-hidden="true">🖼️</span>}
        <p className="text-ink-600">
          Trascina qui il tuo logo, incollalo con <kbd className="rounded border border-ink-200 px-1.5 text-xs">Ctrl+V</kbd> oppure
        </p>
        <button type="button" onClick={() => fileRef.current?.click()} className="btn-primary">
          {logo ? 'Prova un altro logo' : 'Scegli il file'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
        <p className="text-xs text-ink-400">🔒 Il logo resta sul tuo dispositivo: non viene caricato da nessuna parte.</p>
      </div>
      {error && <p className="mt-3 text-center text-sm text-red-600">{error}</p>}

      {palette && (
        <div className="tool-fade-in mt-12 space-y-8">
          <Card title="La palette del tuo brand" icon="🎨">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {palette.roles.map((r) => {
                const hex = toHex(r.color);
                const onColor: RGB = contrast(r.color, [255, 255, 255]) >= contrast(r.color, [23, 23, 23]) ? [255, 255, 255] : [23, 23, 23];
                const ratio = contrast(r.color, onColor);
                return (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => copy(hex, r.name)}
                    className="group overflow-hidden rounded-2xl border border-ink-100 text-left transition-transform hover:-translate-y-0.5"
                    title="Clicca per copiare"
                  >
                    <div className="flex h-28 items-end p-3" style={{ background: hex, color: toHex(onColor) }}>
                      <span className="text-xs font-semibold opacity-80">{copied === r.name ? 'Copiato ✓' : `Aa · ${ratio.toFixed(1)}:1`}</span>
                    </div>
                    <div className="bg-white p-3">
                      <p className="font-display text-sm font-bold text-ink-900">{r.name}</p>
                      <p className="font-mono text-sm text-ink-600">{hex.toUpperCase()}</p>
                      <p className="mt-1 text-xs text-ink-400">{r.hint}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink-400">Colori trovati nel logo</p>
            <div className="mt-2 flex h-6 overflow-hidden rounded-full">
              {palette.raw.map((c) => (
                <div key={toHex(c.color)} style={{ background: toHex(c.color), flex: c.share }} title={`${toHex(c.color)} · ${Math.round(c.share * 100)}%`} />
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-400">Il numero sotto “Aa” indica quanto è leggibile il testo su quel colore: da 4,5:1 in su va bene per i testi.</p>
          </Card>

          <Card title="I caratteri giusti" icon="🔤">
            <p className="text-ink-600">
              Per i tuoi colori suggeriamo uno stile <strong>{pair.mood.toLowerCase()}</strong>: <strong>{pair.heading}</strong> per i titoli e <strong>{pair.body}</strong> per i testi.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {Object.entries(FONT_PAIRS).map(([k, p]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFontKey(k)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${k === fontKey ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-ink-200 text-ink-600 hover:border-brand-300'}`}
                >
                  {p.mood}
                </button>
              ))}
            </div>
          </Card>

          <Card title="Un’anteprima del tuo sito" icon="👀">
            <Preview palette={palette} pair={pair} logo={logo!} />
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => copy(css, 'css')} className="btn-ghost">
                {copied === 'css' ? 'Copiato ✓' : 'Copia come CSS'}
              </button>
            </div>
          </Card>

          <Card>
            <div className="grid items-center gap-8 lg:grid-cols-2">
              <div>
                <p className="text-4xl" aria-hidden="true">
                  ✨
                </p>
                <p className="mt-3 font-display text-2xl font-bold text-ink-900">Ti piace? Possiamo farlo diventare il tuo sito.</p>
                <p className="mt-2 text-ink-600">Partiamo da questi colori e costruiamo un sito veloce, curato e pensato per portarti clienti.</p>
              </div>
              <LeadForm
                source="palette"
                extra={{ colori: palette.roles.map((r) => `${r.name} ${toHex(r.color)}`).join(', '), font: `${pair.heading} + ${pair.body}` }}
                title="Raccontaci il tuo progetto"
                subtitle="Ti rispondiamo entro 24 ore lavorative, senza impegno."
                cta="Voglio un preventivo"
              />
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function Preview({ palette, pair, logo }: { palette: Palette; pair: FontPair; logo: string }) {
  const [primary, secondary, accent, text, bg] = palette.roles.map((r) => toHex(r.color));
  const onPrimary = contrast(palette.roles[0].color, [255, 255, 255]) >= 3 ? '#ffffff' : text;
  const heading = `"${pair.heading}", sans-serif`;
  const body = `"${pair.body}", sans-serif`;
  return (
    <div className="overflow-hidden rounded-2xl border border-ink-100" style={{ background: bg, color: text, fontFamily: body }}>
      <div className="flex items-center justify-between gap-4 bg-white/70 px-5 py-3">
        <img src={logo} alt="" className="h-8 max-w-[8rem] object-contain" />
        <div className="hidden gap-5 text-sm sm:flex" style={{ color: text }}>
          <span>Chi siamo</span>
          <span>Servizi</span>
          <span style={{ color: primary, fontWeight: 600 }}>Contatti</span>
        </div>
      </div>
      <div className="grid gap-8 px-6 py-10 sm:grid-cols-[1.4fr_1fr] sm:px-10 sm:py-14">
        <div>
          <span className="inline-block rounded-full px-3 py-1 text-xs font-semibold" style={{ background: `${accent}22`, color: accent }}>
            Novità
          </span>
          <p className="mt-4 text-3xl font-bold leading-tight sm:text-4xl" style={{ fontFamily: heading, color: text }}>
            La tua attività, <span style={{ color: primary }}>finalmente online</span> come si deve.
          </p>
          <p className="mt-4 max-w-md text-base leading-relaxed opacity-80">
            Questo è un esempio di come potrebbero stare insieme i tuoi colori e i tuoi caratteri. Titoli con personalità, testi facili da leggere.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <span className="rounded-full px-5 py-2.5 text-sm font-semibold" style={{ background: primary, color: onPrimary }}>
              Richiedi un preventivo
            </span>
            <span className="rounded-full border-2 px-5 py-2 text-sm font-semibold" style={{ borderColor: secondary, color: secondary }}>
              Scopri di più
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[primary, secondary, accent, text].map((c, i) => (
            <div key={i} className="flex aspect-square items-end rounded-2xl p-3" style={{ background: c }}>
              <span className="h-2 w-10 rounded-full bg-white/60" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
