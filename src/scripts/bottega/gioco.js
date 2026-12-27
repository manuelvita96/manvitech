// "Manuel costruisce la tua bottega": domande, consigli e invio dei contatti.
// La scena 3D (scena.js) si scarica solo dopo aver premuto Gioca: se non si carica,
// si risponde con i bottoni e il contatto arriva lo stesso.
const $ = (id) => document.getElementById('bt-' + id);
const stage = $('stage'), ans = $('ans');
let S, world = null, busy = false, run = 0;
const fresh = () => ({ step: 0, name: '', d: {} });
const Q = [
  () => ({ k: 'hasSite', t: `Piacere, ${S.name}! Questa è la tua bottega: la sistemo io, tu scegli i pezzi. Hai già un sito o parti da zero?`, a: ['ha-gia-sito', 'Ho già un sito'], b: ['parto-da-zero', 'Parto da zero'] }),
  () => S.d.hasSite === 'ha-gia-sito'
    ? { k: 'siteProblem', t: 'La facciata è tornata a nuovo. Cosa ti frustra di più del tuo sito?', a: ['lento', 'È lento'], b: ['pochi-clienti', 'Non porta clienti'] }
    : { k: 'businessType', t: 'La facciata nuova c’è. Che attività è?', a: ['negozio-locale', 'Negozio locale'], b: ['professionista', 'Professionista o azienda'] },
  () => ({ k: 'targetAudience', t: 'Prende forma! A chi vuoi rivolgerti?', a: ['privati', 'Privati e famiglie'], b: ['aziende', 'Aziende (B2B)'] }),
  () => ({ k: 'timeline', t: 'Manca solo l’apertura. Quando vorresti partire?', a: ['subito', 'Il prima possibile'], b: ['valutando', 'Sto solo valutando'] }),
];
const REACT = { 'ha-gia-sito': 'La vecchia insegna è una buona base: la rimetto a nuovo.', 'parto-da-zero': 'Assi nuove: è il momento migliore per fare le cose per bene.', lento: 'Accendo subito la luce: chi aspetta se ne va.', 'pochi-clienti': 'Metto le lanterne fuori, così chi passa ti trova.', 'negozio-locale': 'Ti riempio gli scaffali!', professionista: 'Metto la targa alla porta: si deve capire subito cosa fai.', privati: 'Tenda e fiori: un posto dove viene voglia di entrare.', aziende: 'Una vetrina elegante, che dà fiducia.', subito: 'Ecco le chiavi: si apre!', valutando: 'I colori li scegliamo con calma. Intanto guarda come verrebbe.' };
// [titolo, testo, link]: il servizio e lo strumento gratuito da cui partire
function advice(d) {
  if (d.siteProblem === 'lento') return ['Partirei dalla velocità', 'Un sito lento fa scappare i clienti prima ancora che leggano. Intanto puoi misurarlo con il ', [['check-up gratuito', '/strumenti/check-up'], ['velocità del sito', '/servizi/velocita-sito-a-pacchetto']]];
  if (d.hasSite === 'ha-gia-sito') return ['Partirei da un check del sito', 'Spesso non serve rifarlo da zero: prima capiamo perché non porta contatti. Intanto puoi provare il ', [['check-up gratuito', '/strumenti/check-up'], ['consulenza sul sito esistente', '/servizi/consulenza-sito-esistente']]];
  if (d.businessType === 'negozio-locale') return ['Sito vetrina e Google Maps', 'Per un’attività locale il primo passo è farsi trovare in zona: scheda Google curata e un sito semplice e veloce. Dai un’occhiata a ', [['Google Business Profile', '/servizi/google-business-profile'], ['siti internet', '/servizi/siti-internet']]];
  return ['Un sito fatto per farti contattare', 'Conta essere chiari su cosa fai e rendere facile chiederti un preventivo. Vedi ', [['siti internet', '/servizi/siti-internet'], ['piattaforme per aziende', '/servizi/piattaforme-web-aziendali']]];
}
function tip() {
  const [t, x, l] = advice(S.d);
  return `<p class="bt-tip"><b>Il mio consiglio: ${t}</b>${x}${l.map(([n, h]) => `<a href="${h}" target="_blank" rel="noopener">${n}</a>`).join(' e ')}.</p>`;
}
const say = (t) => ($('say').textContent = t);
function hud(n) { $('step').textContent = `Passo ${n} di 6`; $('bar').style.width = `${(n / 6) * 100 - 8}%`; }
function pair(q) {
  ans.innerHTML = '<div class="bt-pair"><button id="bt-qa"></button><button id="bt-qb"></button></div>';
  $('qa').textContent = q.a[1]; $('qb').textContent = q.b[1];
  $('qa').onclick = () => choose(0); $('qb').onclick = () => choose(1);
}
function ask() { const q = Q[S.step](); hud(S.step + 2); say(q.t); pair(q); world?.ask(q.a, q.b); }
async function choose(i) {
  if (busy || S.step > 3 || !S.name) return;
  busy = true; const id = run, q = Q[S.step](), v = (i ? q.b : q.a)[0];
  S.d[q.k] = v; if (ans.contains(document.activeElement)) stage.focus({ preventScroll: true });
  ans.innerHTML = ''; say(REACT[v]);
  S.step++;
  if (world) await world.answer(i, q.k, v); else await new Promise((r) => setTimeout(r, 1200));
  if (id !== run) return;
  busy = false; S.step < 4 ? ask() : arrive();
}
function arrive() {
  hud(6); say(`Ecco la tua bottega, ${S.name}: pronta! Il tuo sito possiamo costruirlo allo stesso modo, un pezzo alla volta. Mi lasci un contatto?`);
  ans.innerHTML = tip() +
    '<form class="bt-form" id="bt-f"><input id="bt-email" type="email" required placeholder="La tua email *" aria-label="La tua email" autocomplete="email">' +
    '<input id="bt-tel" type="tel" placeholder="Telefono (facoltativo)" aria-label="Telefono, facoltativo" autocomplete="tel">' +
    (S.d.hasSite === 'ha-gia-sito' ? '<input id="bt-url" type="text" inputmode="url" placeholder="Link del tuo sito (facoltativo)" aria-label="Link del tuo sito, facoltativo">' : '') +
    '<textarea id="bt-note" rows="2" placeholder="Vuoi aggiungere qualcosa? (facoltativo)" aria-label="Note, facoltative"></textarea>' +
    '<label class="bt-ok"><input id="bt-ok" type="checkbox" required><span>Ho letto l’<a href="/privacy-policy" target="_blank" rel="noopener">informativa privacy</a> e acconsento al trattamento dei miei dati per essere ricontattato/a. *</span></label>' +
    '<button class="bt-go" id="bt-send" disabled>Invia a Manuel</button>' +
    '<p class="bt-err" id="bt-err" role="alert" hidden>Ops, qualcosa è andato storto. Riprova, oppure scrivimi a info@manvitech.it</p></form>';
  const check = () => ($('send').disabled = !($('email').value && $('ok').checked)); $('email').oninput = check; $('ok').onchange = check;
  $('f').onsubmit = (e) => { e.preventDefault(); send(); };
}
async function send() {
  const id = run, btn = $('send'), val = (k) => $(k)?.value.trim() ?? '', d = S.d;
  btn.disabled = true; btn.textContent = 'Invio in corso…'; $('err').hidden = true;
  // Netlify Forms: stesso form-name e stessi campi del form nascosto in consiglio.astro
  const data = { 'form-name': 'chiedi-a-bit', 'bot-field': '', name: S.name, hasSite: d.hasSite, siteProblem: d.siteProblem ?? '', siteUrl: val('url'), note: val('note'), businessType: d.businessType ?? '', targetAudience: d.targetAudience, timeline: d.timeline, email: val('email'), phone: val('tel'), privacyConsent: 'true' };
  try {
    const res = await fetch(window.location.pathname, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
    if (!res.ok) throw new Error('invio non riuscito');
  } catch {
    if (id === run) { btn.disabled = false; btn.textContent = 'Invia a Manuel'; $('err').hidden = false; }
    return;
  }
  try { window.umami?.track('chiedi-a-bit'); } catch { /* statistiche non disponibili */ }
  if (id !== run) return;
  $('bar').style.width = '100%'; ans.innerHTML = tip(); say(`Fatto, ${S.name}! Ho ricevuto tutto e ti ricontatto entro 24 ore lavorative.`); world?.thanks();
}
function start() {
  S = fresh(); busy = false; hud(1); say('Ciao, sono Manuel! Costruisco siti e oggi costruisco la tua bottega. Come ti chiami?');
  ans.innerHTML = '<form class="bt-name" id="bt-n"><input id="bt-nome" placeholder="Il tuo nome" aria-label="Il tuo nome" autocomplete="given-name" maxlength="24"><button class="bt-go" id="bt-via" disabled>Entra</button></form>';
  $('nome').oninput = () => ($('via').disabled = !$('nome').value.trim());
  $('n').onsubmit = (e) => { e.preventDefault(); S.name = $('nome').value.trim(); if (!S.name) return; $('play')?.click(); world?.sign(S.name); stage.focus({ preventScroll: true }); ask(); };
}
$('again').onclick = () => { run++; world?.reset(); start(); };
start();
async function load() {
  stage.classList.add('loading');
  try {
    const { createBottega } = await import('./scena.js');
    const w = await createBottega(stage, { choose, progress: (p) => ($('loadbar').style.width = `${p * 100}%`) });
    while (busy) await new Promise((r) => setTimeout(r, 100));
    if (S.name) w.sign(S.name);
    if (S.step > 0) await w.replay(S.d); // risposte date coi bottoni durante il caricamento
    world = w; if (import.meta.env.DEV) window.__borgo = w; stage.classList.add('ready');
    if (S.name && S.step < 4) { const q = Q[S.step](); w.ask(q.a, q.b); }
  } catch (e) { console.warn(e); $('loadtxt').textContent = 'Il 3D non è disponibile qui: puoi rispondere con i bottoni.'; $('loadbar').parentElement.remove(); }
}
$('play').onclick = () => { $('play').remove(); load(); $('nome')?.focus({ preventScroll: true }); };
