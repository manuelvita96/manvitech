// La bottega: scena fissa con luce precalcolata in Blender (quattro strati: tramonto,
// interno, lanterne, fili di lampadine) e pezzi che si montano a ogni risposta.
// Personaggi: Microsoft Rocketbox (licenza MIT, vedi public/bottega/LICENZA-personaggi.txt), adattati.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { lerp, clamp } = THREE.MathUtils, ease = (k) => k * k * (3 - 2 * k), back = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
const rnd = (s) => { const v = Math.sin(s * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };
const TABLE = V(0, 0, -17.35), TOP = 0.86, HOME = V(0, 0, -18.25), FACE = -22;
const SPOT = [V(-0.62, TOP, -17.42), V(0.62, TOP, -17.42)];

export async function createBottega(stage, ev, base = '/bottega/') {
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const R = new THREE.WebGLRenderer({ antialias: true });
  let pr = Math.min(devicePixelRatio || 1, 1.75); R.setPixelRatio(pr); R.toneMapping = THREE.ACESFilmicToneMapping;
  const cv = R.domElement; cv.setAttribute('aria-hidden', 'true'); stage.prepend(cv);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(46, 1, 0.1, 80);
  scene.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;

  /* ---------- caricamento ---------- */
  const names = ['paving', 'plaster', 'stone', 'wood', 'shutter', 'trim']; let n = 0; const total = names.length * 2 + 5, tick = (x) => (ev.progress(++n / total), x);
  const TL = new THREE.TextureLoader(), GL = new GLTFLoader();
  GL.register((p) => ((p.textureLoader = new THREE.TextureLoader(p.options.manager)), { name: 'immagini' })); // niente fetch(blob:)
  const get = (f) => fetch(base + f).then((r) => { if (!r.ok) throw Error(f + ' ' + r.status); return r; });
  const tex = (f, srgb, rep = true) => TL.loadAsync(base + f + '.webp').then((t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.flipY = rep; return tick(t); });
  const [meta, bin, lmA, lmB, gA, ...rest] = await Promise.all([get('scena.json').then((r) => r.json()).then(tick), get('scena.bin').then((r) => r.arrayBuffer()).then(tick), tex('luce', false, false), tex('luci', false, false), GL.loadAsync(base + 'manuel.glb').then(tick), ...names.map((x) => tex(x, true)), ...names.map((x) => tex(x + '_n', false))]);
  const T = {}; names.forEach((x, i) => (T[x] = [rest[i], rest[i + names.length]])); T.floor = T.wood;

  /* ---------- scena fissa ---------- */
  const U = { day: { value: 1 }, art: { value: V() }, tint: { value: new THREE.Color(1, 1, 1) } };
  const px = (c, srgb) => { const t = new THREE.DataTexture(new Uint8Array([...c, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const white = px([255, 255, 255], true), flat = px([128, 128, 255]);
  const mat = (g) => new THREE.ShaderMaterial({
    side: g.k === 'detail' ? THREE.DoubleSide : THREE.FrontSide, defines: { ...(g.k === 'static' ? { LM: 1 } : {}), ...(g.m === 'paving' ? { GLOSS: 1 } : {}) },
    uniforms: { ...U, map: { value: T[g.m]?.[0] ?? white }, nmap: { value: T[g.m]?.[1] ?? flat }, a: { value: lmA }, b: { value: lmB }, base: { value: new THREE.Color({ glass: '#2a3038', metal: '#17171a' }[g.m] ?? '#fff') }, uvs: { value: g.uvs }, rel: { value: g.m === 'plaster' ? 0.7 : 1.05 } },
    vertexShader: `attribute vec3 tint,cOff,cArt; attribute vec2 uv2; uniform float uvs; varying vec2 vU,vL; varying vec3 vT,vO,vA,vW;
      void main(){ vU=uv*uvs; vL=vec2(uv2.x,1.-uv2.y); vT=tint*tint*2.; vO=cOff*cOff*4.; vA=cArt*cArt*4.; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D map,nmap,a,b; uniform float day,rel; uniform vec3 base,tint,art; varying vec2 vU,vL; varying vec3 vT,vO,vA,vW;
      void main(){ vec3 al=texture2D(map,vU).rgb*vT*base, n=texture2D(nmap,vU).xyz*2.-1.;
      #ifdef LM
        vec3 o=texture2D(a,vL).rgb,r=texture2D(b,vL).rgb; o=o*o*4.; r=r*r*4.;
      #else
        vec3 o=vO,r=vA;
      #endif
        o=o*1.75/(1.+.42*o)+.05; vec3 W=r.x*art.x*vec3(1.,.70,.40)+r.y*art.y*vec3(1.,.62,.30)+r.z*art.z*vec3(1.,.60,.28);
        vec3 L=o*day*tint+W, c=al*L*max(.35,1.+rel*(n.x*-.4+n.y*.5));
      #ifdef GLOSS
        vec3 v=normalize(cameraPosition-vW), N=normalize(vec3(n.x*.25,1.,n.y*.25)); float f=pow(1.-max(dot(v,N),0.),4.)*.16; c+=f*(vec3(.27,.21,.34)*day+W*1.6+L*.6);
      #endif
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const glow = { lamp: new THREE.MeshBasicMaterial(), bulb: new THREE.MeshBasicMaterial() };
  for (const g of meta.groups) {
    const G = new THREE.BufferGeometry(), at = (k, C, o, s) => o != null && G.setAttribute(k, new THREE.BufferAttribute(new C(bin, o, g.nv * s), s, true));
    at('position', Uint16Array, g.pos, 3); at('uv', Uint16Array, g.uv, 2); at('uv2', Uint16Array, g.uv2, 2); at('tint', Uint8Array, g.tint, 3); at('cOff', Uint8Array, g.off, 3); at('cArt', Uint8Array, g.art, 3);
    G.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, g.idx, g.ni), 1)); const m = new THREE.Mesh(G, glow[g.m] ?? mat(g)); m.scale.setScalar(meta.ps); m.position.set(...meta.p0); m.frustumCulled = false; scene.add(m);
  }
  const radial = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 32); stops.forEach(([p, s]) => g.addColorStop(p, s)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
  const haloT = radial([[0, 'rgba(255,214,150,1)'], [0.18, 'rgba(255,180,95,.5)'], [1, 'rgba(255,150,60,0)']]);
  const halo = (list, size) => { const m = new THREE.PointsMaterial({ map: haloT, size, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }); scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(list.map((p) => V(p[0], p[2], -p[1]))), m)); return m; };
  const hStr = halo(meta.bulbs, 0.6), hExt = halo(meta.lamps, 1.6);
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; uniform float day; void main(){ float y=max(normalize(d).y,0.); gl_FragColor=vec4(mix(mix(vec3(.32,.17,.2),vec3(.03,.05,.14),y*1.6),mix(vec3(1.,.6,.38),vec3(.3,.38,.6),y*1.6),smoothstep(.2,1.,day)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(60, 16, 10), skyM));

  /* ---------- luci per ciò che si muove ---------- */
  const hemi = new THREE.HemisphereLight('#c9b8d8', '#8a6a55', 1), sun = new THREE.DirectionalLight('#ffc18a', 1), key = new THREE.PointLight('#ffc890', 0, 16, 1.5), inn = [-2.1, 2.1].map((x) => { const l = new THREE.PointLight('#ffb870', 0, 9, 1.6); l.position.set(x, 2.5, -23.3); scene.add(l); return l; });
  sun.position.set(-6, 7, 9); key.position.set(0, 4.4, -18.4); scene.add(hemi, sun, key);

  /* ---------- attrezzi per costruire i pezzi ---------- */
  const std = (c, r = 0.7, m = 0, o) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
  const woodM = (c, r = 0.65) => { const m = std(c, r, 0, { map: T.wood[0], normalMap: T.wood[1] }); m.color.r /= 0.115; m.color.g /= 0.046; m.color.b /= 0.02; return m; }; // la venatura resta, il colore medio diventa c
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (a, b, h, k = 16) => new THREE.CylinderGeometry(a, b, h, k), S = (r) => new THREE.SphereGeometry(r, 14, 10);
  const lathe = (p) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 16);
  // venatura lungo il lato più lungo e in scala reale, altrimenti le assi sembrano stirate
  let seed = 0; const grain = (g, m) => { if (m.map !== T.wood[0] || g.type !== 'BoxGeometry') return; const { width: a, height: b, depth: c } = g.parameters, d = [a, b, c], L = d.indexOf(Math.max(...d)), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, off = rnd(++seed); for (let i = 0; i < p.count; i++) { const P = [p.getX(i), p.getY(i), p.getZ(i)], N = [n.getX(i), n.getY(i), n.getZ(i)], q = [0, 1, 2].filter((k) => Math.abs(N[k]) < 0.5), v = q.includes(L) ? L : q[1], u = q.find((k) => k !== v); uv.setXY(i, P[u] / 0.95 + off, P[v] / 1.3 + off * 3); } };
  const M = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { grain(g, m); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
  const G = (...k) => { const g = new THREE.Group(); g.add(...k); return g; };
  const many = (g, m, list) => { grain(g, m); const i = new THREE.InstancedMesh(g, m, list.length), o = new THREE.Object3D(); list.forEach(([x, y, z, s = 1, ry = 0, sy = 1], k) => { o.position.set(x, y, z); o.scale.set(s, s * sy, s); o.rotation.y = ry; o.updateMatrix(); i.setMatrixAt(k, o.matrix); }); i.frustumCulled = false; return i; };
  const canvas = (w, h, res, draw) => { const c = document.createElement('canvas'); c.width = res; c.height = Math.round((res * h) / w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const set = (...a) => { const x = c.getContext('2d'); x.shadowColor = 'transparent'; x.clearRect(0, 0, c.width, c.height); x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x, c.width, c.height, ...a); t.needsUpdate = true; }; return { t, set }; };
  const fit = (x, s, font, size, max) => { do x.font = font.replace('$', size--); while (x.measureText(s).width > max && size > 12); };
  const shadeM = new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(0,0,0,.72)'], [0.45, 'rgba(0,0,0,.34)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false });
  const shade = (w, d = w) => { const m = M(new THREE.PlaneGeometry(w, d), shadeM, 0, 0.012, 0, -Math.PI / 2); m.renderOrder = 1; return m; };
  const leaves = (n, r, cols, y0 = 0) => { const g = new THREE.PlaneGeometry(0.13, 0.07), i = new THREE.InstancedMesh(g, leafM, n), o = new THREE.Object3D(), c = new THREE.Color(); for (let k = 0; k < n; k++) { const a = rnd(k) * 6.28, q = Math.acos(rnd(k + 99) * 1.5 - 0.5), rr = r * (0.5 + rnd(k + 7) * 0.5); o.position.set(Math.cos(a) * Math.sin(q) * rr, y0 + Math.cos(q) * rr, Math.sin(a) * Math.sin(q) * rr); o.rotation.set(rnd(k + 1) * 6, rnd(k + 2) * 6, rnd(k + 3) * 6); o.updateMatrix(); i.setMatrixAt(k, o.matrix); i.setColorAt(k, c.set(cols[k % cols.length]).multiplyScalar(0.7 + rnd(k + 5) * 0.6)); } i.frustumCulled = false; return i; };
  const leafM = std('#fff', 0.8, 0, { side: THREE.DoubleSide }), GREEN = ['#3f6b2a', '#5a8a35', '#31551f'], GER = [...GREEN, '#c8202f', '#e0405a'];
  const terra = std('#b5623c', 0.9), brass = std('#c9a24a', 0.3, 0.85), dark = std('#1d1d20', 0.5, 0.5), steel = std('#8c8f94', 0.35, 0.9);

  /* ---------- la bottega, pezzo per pezzo ---------- */
  const P = {}; const piece = (k, o) => { P[k] = o; o.visible = false; scene.add(o); return o; };
  // assi inchiodate dell'inizio
  const old = woodM('#8a7d6e', 0.95); scene.add(M(B(7.7, 0.18, 0.12), woodM('#6e4d33', 0.9), 0, 2.93, FACE + 0.04)); piece('boards', G(...[-2.15, 2.15].flatMap((x, i) => [M(B(2.9, 0.24, 0.05), old, x, 1.25, FACE + 0.08, 0, 0, 0.1 - i * 0.16), M(B(2.95, 0.22, 0.05), old, x, 1.95, FACE + 0.1, 0, 0, -0.13 + i * 0.2), M(B(2.8, 0.22, 0.05), old, x, 2.5, FACE + 0.08, 0, 0, 0.04)]), M(B(1.5, 0.22, 0.05), old, 0, 1.1, FACE + 0.08, 0, 0, 0.2), M(B(1.5, 0.22, 0.05), old, 0, 1.9, FACE + 0.1, 0, 0, -0.16)));
  // fronte in legno: stessi pezzi, due stili
  const front = (k, w, panel, bandM) => { const g = [], a = (x0, x1, y0, y1, d = 0.1, z = -0.06, m = w) => g.push(M(B(x1 - x0, y1 - y0, d), m, (x0 + x1) / 2, (y0 + y1) / 2, FACE + z));
    for (const s of [-3.45, 0.85]) { a(s, s + 0.1, 0.55, 2.85); a(s + 2.5, s + 2.6, 0.55, 2.85); a(s, s + 2.6, 0.55, 0.68); a(s, s + 2.6, 2.74, 2.85); if (k === 'A') { a(s + 1.26, s + 1.34, 0.55, 2.85); a(s, s + 2.6, 2.2, 2.26); } a(s - 0.12, s + 2.72, 0.06, 0.55, 0.12, 0.05, panel); }
    a(-0.6, -0.52, 0, 2.85); a(0.52, 0.6, 0, 2.85); a(-0.6, 0.6, 2.74, 2.85); a(-3.75, 3.75, 3.02, 3.84, 0.14, 0.07, bandM); a(-3.85, 3.85, 3.84, 3.94, 0.26, 0.11); return piece('front' + k, G(...g)); };
  front('A', woodM('#3d6b58'), woodM('#3d6b58'), woodM('#2f5747')); front('B', woodM('#c99a63', 0.55), woodM('#bd8c56', 0.55), std('#2b2b2d', 0.6));
  const door = (k, m) => { const h = new THREE.Group(); h.position.set(-0.52, 0, FACE - 0.1); h.add(M(B(1.04, 0.85, 0.07), m, 0.52, 0.45, 0), M(B(0.09, 2.7, 0.07), m, 0.045, 1.38, 0), M(B(0.09, 2.7, 0.07), m, 0.995, 1.38, 0), M(B(1.04, 0.1, 0.07), m, 0.52, 2.68, 0), M(new THREE.PlaneGeometry(0.88, 1.8), glassM, 0.52, 1.75, 0), M(B(0.03, 0.3, 0.06), brass, 0.92, 1.05, 0.06)); return piece('door' + k, h); };
  const glassM = std('#cfe0ea', 0.04, 0, { transparent: true, opacity: 0.12, envMapIntensity: 2.4, depthWrite: false, side: THREE.DoubleSide });
  door('A', woodM('#3d6b58')); door('B', woodM('#c99a63', 0.55)); piece('glass', G(M(new THREE.PlaneGeometry(2.44, 2.12), glassM, -2.15, 1.71, FACE - 0.1), M(new THREE.PlaneGeometry(2.44, 2.12), glassM, 2.15, 1.71, FACE - 0.1)));
  const signC = canvas(6.6, 0.72, 1100, (x, w, h, s) => { x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 7; x.shadowOffsetY = 3; x.fillStyle = '#f7e6c4'; fit(x, s, '700 $px "Space Grotesk Variable", sans-serif', 92, w - 60); x.fillText(s, w / 2, h / 2 + 4); });
  const signM = new THREE.MeshBasicMaterial({ map: signC.t, transparent: true }); piece('sign', G(M(new THREE.PlaneGeometry(6.6, 0.72), signM, 0, 3.43, FACE + 0.15)));
  piece('spots', G(...[-2.6, -1, 1, 2.6].flatMap((x) => [M(C(0.018, 0.018, 0.5, 6), dark, x, 4.12, FACE + 0.32, 1.1), M(new THREE.ConeGeometry(0.12, 0.18, 14, 1, true), std('#1d1d20', 0.5, 0.5, { side: THREE.DoubleSide }), x, 4.16, FACE + 0.6, 0.6)])));
  // interni
  const bottle = lathe([[0, 0], [0.045, 0], [0.048, 0.02], [0.048, 0.2], [0.018, 0.27], [0.016, 0.34], [0, 0.34]]), jar = lathe([[0, 0], [0.065, 0], [0.07, 0.02], [0.07, 0.15], [0.055, 0.17], [0.06, 0.17], [0.06, 0.2], [0, 0.2]]);
  { const L = { b0: [], b1: [], j0: [], j1: [], x: [] }; [0.545, 1.095, 1.645, 2.195].forEach((y, r) => { for (const x0 of [-3.4, 0.9]) for (let k = 0; k < 13; k++) { const x = x0 + 0.1 + k * 0.2, t = (r + (k > 6) + (x0 > 0)) % 3; if (t === 0) L['b' + ((k + r) % 2)].push([x, y, -25.4]); else if (t === 1) L['j' + (k % 2)].push([x, y, -25.4]); else if (k % 2) L.x.push([x, y + 0.08, -25.4]); } });
    const fr = (s) => Array.from({ length: 28 }, (_, k) => [s * 2.05 + ((k % 7) - 3) * 0.08, 0.79 + (k > 20 ? 0.05 : 0), -22.6 + (Math.floor(k / 7) - 1.5) * 0.09]); for (const s of [-1, 1]) for (let k = 0; k < 5; k++) L['b' + (k % 2)].push([s * (2.62 + k * 0.14), 0.56, -22.62 + (k % 2) * 0.14]);
    piece('goods', G(many(bottle, std('#24361f', 0.12), L.b0), many(bottle, std('#6a2a1c', 0.12), L.b1), many(jar, std('#b5452a', 0.25), L.j0), many(jar, std('#c98a2b', 0.25), L.j1), many(B(0.2, 0.16, 0.16), std('#e3cfae', 0.8), L.x), many(C(0.17, 0.17, 0.1, 24), std('#d9a441', 0.6), [-1, 1].flatMap((s) => [0, 1, 2].map((k) => [s * 1.25, 0.61 + k * 0.105, -22.62]))), many(B(0.6, 0.2, 0.4), woodM('#b98a5a'), [[-2.05, 0.67, -22.6], [2.05, 0.67, -22.6]]), many(S(0.052), std('#e8871e', 0.5), fr(-1)), many(S(0.052), std('#e6c02a', 0.5), fr(1)))); }
  { const cols = ['#7c2f2a', '#28465a', '#d8c9a8', '#3f5a45'], L = cols.map(() => []); [0.545, 1.095, 1.645, 2.195].forEach((y, r) => { for (const x0 of [-3.4, 0.9]) for (let k = 0; k < 34; k++) { if (rnd(k + r * 40 + x0) < 0.22) continue; const h = 0.75 + rnd(k * 3 + r) * 0.5; L[(k * 7 + r) % 4].push([x0 + 0.1 + k * 0.075, y + 0.15 * h, -25.4, 1, 0, h]); } });
    const art = canvas(1, 1, 256, (x, w, h) => { x.fillStyle = '#f4efe6'; x.fillRect(0, 0, w, h); x.fillStyle = '#ed7d31'; x.beginPath(); x.arc(w * 0.42, h * 0.45, w * 0.2, 0, 7); x.fill(); x.fillStyle = '#28465a'; x.fillRect(w * 0.48, h * 0.35, w * 0.28, h * 0.36); x.fillStyle = '#f0396a'; x.fillRect(w * 0.2, h * 0.76, w * 0.56, h * 0.035); }); art.set(); const pic = std('#fff', 0.7, 0, { map: art.t });
    const easel = (x) => G(M(B(0.86, 0.86, 0.04), dark, x, 1.12, -22.62, -0.12), M(new THREE.PlaneGeometry(0.76, 0.76), pic, x, 1.12, -22.595, -0.12)); const lamp = (x) => G(M(C(0.09, 0.1, 0.03), brass, x, 0.58, -22.6), M(C(0.012, 0.012, 0.42, 6), brass, x, 0.78, -22.6), M(C(0.08, 0.14, 0.16, 18), std('#f3dfb8', 0.9, 0, { emissive: '#ffb45a', emissiveIntensity: 1.1 }), x, 1.04, -22.6));
    piece('studio', G(...L.map((l, i) => many(B(0.055, 0.3, 0.2), std(cols[i], 0.8), l)), easel(-1.75), easel(1.75), lamp(-2.85), lamp(2.85), M(B(0.62, 0.38, 0.03), dark, 0.1, 1.24, -24.05), M(B(0.05, 0.12, 0.05), steel, 0.1, 1.03, -24.05), M(new THREE.PlaneGeometry(0.58, 0.34), new THREE.MeshBasicMaterial({ color: '#9fc7dc' }), 0.1, 1.24, -24.03))); }
  // ingresso: due modi di presentarsi
  { const c = canvas(7.3, 0.12, 512, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#f3e8d6' : '#a8402c'; x.fillRect((i * w) / 16, 0, w / 16, h); } }); c.set(); const m = std('#b5aca2', 0.95, 0, { map: c.t, side: THREE.DoubleSide, envMapIntensity: 0.6 }), top = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 1.3).translate(0, -0.65, 0), m), v = new THREE.PlaneGeometry(7.3, 0.24, 64, 1).translate(0, -0.12, 0), p = v.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.1) p.setY(i, -0.17 - 0.07 * Math.abs(Math.sin(((i % 65) / 64) * Math.PI * 16))); const fr = new THREE.Mesh(v, m); fr.position.y = -1.3; fr.rotation.x = 1.12; top.add(fr); top.rotation.x = -1.12; const aw = G(top); aw.position.set(0, 3.02, FACE + 0.16); piece('awning', aw);
    const pot = (x, s) => { const g = G(M(C(0.25, 0.17, 0.42), terra, 0, 0.21, 0), M(C(0.28, 0.28, 0.07), terra, 0, 0.43, 0), leaves(90, 0.36, GER, 0.74), shade(1)); g.position.set(x, 0, FACE + 0.62); g.scale.setScalar(s); return g; }; const bench = G(M(B(1.5, 0.05, 0.36), woodM('#e0b98a'), 0, 0.44, 0), M(B(0.06, 0.42, 0.32), dark, -0.62, 0.21, 0), M(B(0.06, 0.42, 0.32), dark, 0.62, 0.21, 0), shade(1.9, 0.8)); bench.position.set(2.2, 0, FACE + 0.55);
    piece('home', G(pot(-0.98, 1.05), pot(0.98, 1.05), pot(-3.3, 1.2), pot(3.35, 1.1), bench)); }
  { const cn = G(M(B(7.3, 0.12, 0.95), dark, 0, 2.98, FACE + 0.6), M(B(7.34, 0.03, 0.97), brass, 0, 2.93, FACE + 0.6)); piece('canopy', cn);
    const top = (x) => { const g = G(M(B(0.5, 0.5, 0.5), std('#232326', 0.6), 0, 0.25, 0), M(C(0.03, 0.035, 0.5, 8), woodM('#a07850'), 0, 0.7, 0), leaves(150, 0.3, GREEN, 1.1), leaves(80, 0.2, GREEN, 1.52), shade(1.1)); g.position.set(x, 0, FACE + 0.65); return g; }; const pl = canvas(0.5, 0.36, 256, (x, w, h, s) => { x.fillStyle = '#c9a24a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#6a4f17'; x.lineWidth = 5; x.strokeRect(10, 10, w - 20, h - 20); x.fillStyle = '#4a360e'; fit(x, 'Studio', '700 $px "Space Grotesk Variable"', 58, w - 50); x.fillText('Studio', w / 2, h / 2); }); pl.set(); P.plateT = pl;
    piece('smart', G(top(-1), top(1), M(B(0.03, 0.02, 2.1), std('#7a2430', 0.95), 0, 0.02, FACE + 1.2))); P.smart.children[2].scale.x = 36; piece('plaque', G(M(B(0.5, 0.36, 0.03), std('#fff', 0.35, 0.6, { map: pl.t }), 0.73, 1.75, FACE + 0.09))); }
  const banner = canvas(1.0, 0.5, 384, (x, w, h, a, b) => { x.fillStyle = b ? '#1f6b46' : '#9c2f22'; x.fillRect(0, 0, w, h); x.strokeStyle = '#f7ecd8'; x.lineWidth = 7; x.strokeRect(13, 13, w - 26, h - 26); x.fillStyle = x.strokeStyle; const L = a.split('|'); L.forEach((s, i) => { fit(x, s, '700 $px "Space Grotesk Variable", sans-serif', 74, w - 60); x.fillText(s, w / 2, h / 2 + (i - (L.length - 1) / 2) * 76 + 4); }); });
  piece('open', G(M(B(0.78, 0.39, 0.03), std('#fff', 0.7, 0, { map: banner.t }), 0, 1.72, FACE + 0.02), M(C(0.006, 0.006, 0.3, 4), dark, -0.2, 2.02, FACE + 0.02, 0, 0, -0.7), M(C(0.006, 0.006, 0.3, 4), dark, 0.2, 2.02, FACE + 0.02, 0, 0, 0.7)));
  piece('swatch', G(...['#d98a4a', '#5f9a80', '#b5402c', '#e6c98a'].map((c, i) => M(new THREE.PlaneGeometry(0.3, 0.3), std(c, 0.95, 0, { normalMap: T.plaster[1] }), 3.73, 1.15 + i * 0.36, FACE + 0.02))));

  /* ---------- banco e oggetti ---------- */
  const slate = [0, 1].map((i) => { const b = canvas(0.94, 0.42, 420, (x, w, h, s) => { x.fillStyle = '#23292a'; x.fillRect(0, 0, w, h); x.fillStyle = '#f7f1e4'; const L = []; s.split(' ').forEach((q) => (L.length && (L.at(-1) + ' ' + q).length < 14 ? (L[L.length - 1] += ' ' + q) : L.push(q))); const sz = L.length > 1 ? 74 : 86; L.forEach((l, k) => { fit(x, l, '600 $px Caveat, cursive', sz, w - 36); x.fillText(l, w / 2, h * 0.46 + (k - (L.length - 1) / 2) * 70); }); if (s) x.fillStyle = i ? '#f0396a' : '#ed7d31'; else x.fillStyle = '#23292a'; x.fillRect(w * 0.3, h * 0.88, w * 0.4, 7); }); const m = M(new THREE.PlaneGeometry(0.94, 0.42), std('#fff', 0.9, 0, { map: b.t }), i ? 0.53 : -0.53, 0.55, 0.42); m.userData.pick = i; return { m, set: b.set }; });
  const tw_ = woodM('#9a6a42'), table = G(M(B(2.3, 0.07, 0.8), tw_, 0, TOP - 0.035, 0), ...[[-1.05, -0.32], [1.05, -0.32], [-1.05, 0.32], [1.05, 0.32]].map(([x, z]) => M(B(0.09, TOP - 0.07, 0.09), tw_, x, (TOP - 0.07) / 2, z)), M(B(2.1, 0.5, 0.03), tw_, 0, 0.56, 0.39), shade(3, 1.6), ...slate.map((s) => s.m)); table.position.copy(TABLE); scene.add(table);
  const lab = canvas(0.5, 0.16, 256, (x, w, h) => { x.fillStyle = '#6d7f73'; x.fillRect(0, 0, w, h); x.fillStyle = '#d9cfb4'; x.font = '700 56px "Space Grotesk Variable"'; x.fillText('Bottega', w / 2, h / 2 + 3); for (let k = 0; k < 50; k++) { x.fillStyle = `rgba(80,62,48,${rnd(k) * 0.8})`; x.fillRect(rnd(k + 9) * w, rnd(k + 19) * h, 4 + rnd(k) * 22, 2 + rnd(k + 4) * 6); } }); lab.set();
  const ITEM = {
    'ha-gia-sito': () => G(M(B(0.62, 0.2, 0.035), [old, old, old, old, std('#fff', 0.9, 0, { map: lab.t }), old], 0, 0.13, 0, -0.35)),
    'parto-da-zero': () => G(...[0, 1, 2].map((i) => M(B(0.62, 0.035, 0.11), woodM('#d6a86e', 0.6), 0, 0.02 + i * 0.037, (i - 1) * 0.03, 0, (i - 1) * 0.09)), M(C(0.012, 0.012, 0.26, 8), woodM('#b5402c'), 0.05, 0.14, 0, 0, 0.5, 1.57), M(B(0.05, 0.05, 0.12), steel, 0.17, 0.14, -0.06, 0, 0.5)),
    lento: () => G(M(S(0.1), std('#fff3d0', 0.1, 0, { emissive: '#ffb040', emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }), 0, 0.23, 0), M(C(0.045, 0.045, 0.1), brass, 0, 0.1, 0), M(C(0.09, 0.1, 0.05), tw_, 0, 0.025, 0)),
    'pochi-clienti': () => G(M(B(0.2, 0.03, 0.2), dark, 0, 0.015, 0), M(B(0.15, 0.24, 0.15), std('#ffdf9a', 0.4, 0, { emissive: '#ff9a30', emissiveIntensity: 1.3 }), 0, 0.15, 0), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => M(B(0.02, 0.26, 0.02), dark, a * 0.085, 0.15, b * 0.085)), M(new THREE.ConeGeometry(0.16, 0.1, 4), dark, 0, 0.33, 0, 0, 0.785), M(new THREE.TorusGeometry(0.05, 0.01, 6, 16), dark, 0, 0.42, 0)),
    'negozio-locale': () => G(M(B(0.46, 0.16, 0.3), woodM('#b98a5a'), 0, 0.08, 0), many(S(0.052), std('#e8871e', 0.5), Array.from({ length: 15 }, (_, k) => [((k % 5) - 2) * 0.083, 0.17 + rnd(k) * 0.02, (Math.floor(k / 5) - 1) * 0.085])), M(bottle, std('#24361f', 0.12), 0.3, 0, 0.02)),
    professionista: () => G(M(B(0.42, 0.3, 0.025), std('#fff', 0.35, 0.6, { map: P.plateT.t }), 0, 0.17, 0, -0.3), M(B(0.3, 0.03, 0.12), dark, 0, 0.015, 0.02)),
    privati: () => { const l = leaves(60, 0.17, GER, 0.32); l.scale.setScalar(1); return G(M(C(0.12, 0.085, 0.19), terra, 0, 0.095, 0), l, M(C(0.045, 0.045, 0.36), std('#a8402c', 0.9), 0.25, 0.045, 0.05, 0, 0.3, 1.57)); },
    aziende: () => G(M(B(0.2, 0.2, 0.2), std('#232326', 0.6), 0, 0.1, 0), leaves(80, 0.16, GREEN, 0.36), M(B(0.3, 0.02, 0.2), brass, 0.27, 0.01, 0), M(B(0.26, 0.1, 0.16), dark, 0.27, 0.07, 0)),
    subito: () => G(M(new THREE.TorusGeometry(0.09, 0.012, 8, 24), brass, 0, 0.02, 0, 1.57), ...[0.3, -0.5].flatMap((a, i) => { const g = G(M(C(0.016, 0.016, 0.26, 8), i ? steel : brass, 0.2, 0, 0, 0, 0, 1.57), M(new THREE.TorusGeometry(0.04, 0.013, 8, 16), i ? steel : brass, 0.07, 0, 0, 1.57), M(B(0.05, 0.016, 0.07), i ? steel : brass, 0.29, 0, 0.035)); g.position.y = 0.025 + i * 0.02; g.rotation.y = a; return [g]; })),
    valutando: () => G(...['#d98a4a', '#5f9a80', '#b5402c', '#e6c98a', '#28465a'].map((c, i) => { const g = G(M(B(0.12, 0.012, 0.36), std(c, 0.7), 0, 0, -0.14)); g.position.set(0, 0.012 + i * 0.013, 0.12); g.rotation.y = (i - 2) * -0.33; return g; })),
  };
  let items = [null, null];

  /* ---------- personaggi ---------- */
  function person(g) { const o = g.scene, mix = new THREE.AnimationMixer(o), act = {}, root = G(o, shade(0.9)); scene.add(root); const bone = {}; o.traverse((m) => { if (m.isBone || /Bip01/.test(m.name)) bone[m.name.replace(/[^a-zA-Z0-9]/g, '')] = m; if (m.isMesh) { m.frustumCulled = false; if (m.material.transparent) Object.assign(m.material, { alphaTest: 0.35, transparent: false, side: THREE.DoubleSide }); } }); g.animations.forEach((c) => (act[c.name] = mix.clipAction(c))); let cur = null; return { root, mix, bone, dir: 0, route: null, play(n, f = 0.3, once = false, sp = 1) { const a = act[n]; a.timeScale = sp; if (cur === a && !once) return; a.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.play(); if (cur && cur !== a) a.crossFadeFrom(cur, f); cur = a; } }; }
  const manuel = person(gA);
  // le dita si chiudono attorno all'oggetto
  const fingers = Object.entries(manuel.bone).filter(([k]) => /^Bip01[LR]Finger\d+$/.test(k)).map(([k, b]) => ({ b, q: b.quaternion.clone(), thumb: /Finger0/.test(k), s: k[5] === 'L' ? 1 : -1 })); let grip = 0;
  // braccia: raggiungono un punto preciso (cinematica inversa a due ossa)
  const arms = ['L', 'R'].map((s) => ({ s: s === 'L' ? 1 : -1, u: manuel.bone[`Bip01${s}UpperArm`], f: manuel.bone[`Bip01${s}Forearm`], h: manuel.bone[`Bip01${s}Hand`], k: 0, t: V() }));
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), wp = (b) => b.getWorldPosition(V());
  const aim = (b, from, to) => { q1.setFromUnitVectors(from.normalize(), to.normalize()); b.getWorldQuaternion(q2); q2.premultiply(q1); b.parent.getWorldQuaternion(q1).invert(); b.quaternion.copy(q1.multiply(q2)); b.updateWorldMatrix(false, true); };
  function reach(a) { if (a.k < 0.002) return; const s = wp(a.u), e = wp(a.f), h = wp(a.h), l1 = s.distanceTo(e), l2 = e.distanceTo(h), t = h.clone().lerp(a.t, ease(a.k)), d = t.clone().sub(s), L = clamp(d.length(), 0.12, (l1 + l2) * 0.995); d.normalize(); const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), y = manuel.root.rotation.y, pole = V(Math.cos(y) * a.s * 0.55, -1, -Math.sin(y) * a.s * 0.55).add(V(-Math.sin(y) * 0.35, 0, -Math.cos(y) * 0.35)); pole.addScaledVector(d, -pole.dot(d)).normalize(); const el = s.clone().addScaledVector(d, l1 * c).addScaledVector(pole, l1 * Math.sqrt(1 - c * c)); aim(a.u, e.clone().sub(s), el.clone().sub(s)); aim(a.f, wp(a.h).sub(wp(a.f)), s.clone().addScaledVector(d, L).sub(wp(a.f))); }
  const local = (x, y, z) => V(x, y, z).applyAxisAngle(V(0, 1, 0), manuel.root.rotation.y).add(manuel.root.position); // davanti = +z

  /* ---------- tempo ---------- */
  let tw = [], time = 0, gen = 0, asking = false, hover = -1, held = null, lean = 0;
  const tween = (d, f, delay = 0) => new Promise((ok) => { if (reduce) { f(1); return ok(); } tw.push({ t: -delay, d, f, ok }); });
  const wait = (s) => tween(s, () => {});
  const DAY = 0.6, L = { int: 0, ext: 0, str: 0, day: 1, fly: 0 };
  function light() { const { int, ext, str, day } = L; U.day.value = day; U.art.value.set(int * 1.5, ext * 1.5, str * 1.7); U.tint.value.setRGB(lerp(0.62, 1, day), lerp(0.7, 1, day), lerp(1.05, 1, day)); inn.forEach((l) => (l.intensity = int * 13)); key.intensity = (ext * 0.35 + str * 0.65) * 26 + (1 - day) * 8; sun.intensity = 2.6 * day * day; hemi.intensity = lerp(0.55, 1.7, day); scene.environmentIntensity = lerp(0.22, 0.42, day); const g = (m, f) => m.color.setRGB(lerp(0.3, 2.8, f), lerp(0.26, 1.8, f), lerp(0.22, 0.9, f)); g(glow.lamp, ext); g(glow.bulb, str); hStr.opacity = str * 0.95; hExt.opacity = ext * 0.8; const s = lerp(0.62, 1.25, Math.max(ext, int * 0.5)); signM.color.setRGB(s, s * 0.94, s * 0.82); R.toneMappingExposure = lerp(1.3, 1.15, day); }
  const to = (k, v, d, delay) => { const a = L[k]; return tween(d, (q) => { L[k] = lerp(a, v, q); light(); }, delay); };
  // montaggio: ogni parte arriva dall'alto, una dopo l'altra
  function build(k, d = 0.45, gap = 0.05) { const p = P[k]; p.visible = true; return Promise.all(p.children.map((c, i) => { c.userData.o ??= { y: c.position.y, s: c.scale.clone() }; const { y, s } = c.userData.o; return tween(d, (q) => { c.visible = q > 0; c.position.y = y + (1 - q) * 0.7; c.scale.copy(s).multiplyScalar(Math.max(0.001, back(q))); }, i * gap); })); }
  function drop(k) { const p = P[k]; return Promise.all(p.children.map((c, i) => { const y = c.position.y, z = c.position.z, r = c.rotation.z; return tween(0.6, (q) => { const u = q * q; c.position.y = lerp(y, 0.05, u); c.position.z = z + q * 0.7; c.rotation.x = u * 1.5; c.rotation.z = r + u * (i % 2 ? 0.5 : -0.5); c.scale.setScalar(q > 0.8 ? Math.max(0.001, (1 - q) / 0.2) : 1); }, i * 0.045); })).then(() => { p.visible = false; }); }
  const unroll = () => { P.awning.visible = true; const t = P.awning.children[0]; return tween(0.9, (k) => { t.scale.y = Math.max(0.02, k); t.children[0].scale.y = 1 / Math.max(0.3, k); }); };

  const AXIS = V(0, 0, 1), GRIP = 1;
  let S0 = {}; // risposte date
  const inside = () => S0.businessType ? (S0.businessType === 'negozio-locale' ? 'goods' : 'studio') : S0.targetAudience === 'privati' ? 'goods' : 'studio';
  const APPLY = {
    'ha-gia-sito': () => { drop('boards'); return Promise.all([build('frontA'), wait(0.5).then(() => { build('glass'); build('doorA'); return build('sign'); })]); },
    'parto-da-zero': () => { drop('boards'); return Promise.all([build('frontB'), wait(0.5).then(() => { build('glass'); build('doorB'); return build('sign'); })]); },
    lento: async () => { for (const [v, d] of [[0.6, 0.07], [0.08, 0.1], [0.8, 0.06], [0.2, 0.13], [1, 0.4]]) await to('int', v, d); },
    'pochi-clienti': async () => { build('spots'); for (const [v, d] of [[0.5, 0.08], [0.1, 0.1], [1, 0.45]]) await to('ext', v, d, 0.02); },
    'negozio-locale': () => { to('int', 1, 0.6); return build('goods', 0.5, 0.09); },
    professionista: () => { to('int', 1, 0.6); build('plaque'); return build('studio', 0.5, 0.08); },
    privati: () => { if (!S0.businessType) build('goods', 0.5, 0.06); build('home', 0.5, 0.1); return unroll(); },
    aziende: () => { if (!S0.businessType) build('studio', 0.5, 0.06); build('smart', 0.5, 0.12); return build('canopy', 0.6, 0.1); },
    subito: () => { banner.set('Aperto', true); build('open'); const d = P[S0.hasSite === 'ha-gia-sito' ? 'doorA' : 'doorB']; tween(0.9, (k) => (d.rotation.y = 1.25 * k), 0.2); to('int', 1, 1.2); to('ext', 1, 1.2, 0.2); to('str', 1, 1.4, 0.4); return to('day', 0.2, 1.8); },
    valutando: () => { banner.set('Prossima|apertura', false); build('open'); build('swatch'); to('int', 0.75, 1.2); to('ext', 1, 1.2, 0.2); return to('day', 0.26, 1.8); },
  };
  function clear() { items.forEach((o) => o && scene.remove(o)); items = [null, null]; if (held) { scene.remove(held); held = null; } }
  function reset() { gen++; tw = []; clear(); asking = false; hover = -1; S0 = {}; for (const [k, p] of Object.entries(P)) { if (!p.isObject3D) continue; p.visible = k === 'boards'; p.rotation.set(0, 0, 0); p.children.forEach((c) => { c.userData.r ??= [c.position.clone(), c.rotation.clone(), c.scale.clone()]; const [a, b, s] = c.userData.r; c.position.copy(a); c.rotation.copy(b); c.scale.copy(s); }); } Object.assign(L, { int: 0, ext: 0, str: 0, day: DAY }); light(); arms.forEach((a) => (a.k = 0)); lean = grip = 0; manuel.route = null; manuel.root.position.copy(HOME); manuel.dir = manuel.root.rotation.y = 0; manuel.play('idle', 0);  signC.set('La tua bottega'); slate.forEach((s) => s.set('')); yaw = yawD = 0; snap = true; }
  const walk = (p, pts, v, basev) => new Promise((ok) => { if (reduce) { p.root.position.copy(pts.at(-1)); return ok(); } const c = new THREE.CatmullRomCurve3([p.root.position.clone(), ...pts], false, 'centripetal'); p.route = { c, L: c.getLength(), s: 0, v, ok }; p.play('walk', 0.18, false, v / basev); });

  /* ---------- comandi e camera ---------- */
  let yaw = 0, yawD = 0, down = null, snap = true; const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  const pick = (e) => { if (!asking) return -1; const r = cv.getBoundingClientRect(); nd.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); ray.setFromCamera(nd, cam); const h = ray.intersectObjects([...slate.map((s) => s.m), ...hits], true)[0]; return h ? h.object.userData.pick : -1; };
  const hits = SPOT.map((p, i) => { const m = M(B(0.95, 0.6, 0.7), new THREE.MeshBasicMaterial({ visible: false }), p.x, p.y + 0.25, p.z); m.userData.pick = i; scene.add(m); return m; });
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: yawD, m: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (down) { const d = e.clientX - down.x; if (Math.abs(d) > 7) down.m = true; if (down.m) yawD = clamp(down.y - d * 0.0022, -0.36, 0.36); } else if (e.pointerType === 'mouse') { hover = pick(e); cv.style.cursor = hover >= 0 ? 'pointer' : 'grab'; } });
  cv.addEventListener('pointercancel', () => (down = null)); cv.addEventListener('pointerleave', () => (hover = -1));
  cv.addEventListener('pointerup', (e) => { const t = down && !down.m; down = null; if (t) { const i = pick(e); if (i >= 0) ev.choose(i); } });
  stage.addEventListener('keydown', (e) => { if (e.target !== stage || !asking) return; if (e.key === 'ArrowLeft') ev.choose(0); else if (e.key === 'ArrowRight') ev.choose(1); else return; e.preventDefault(); });
  const look = V();
  function camera(dt) { yaw += (yawD - yaw) * (snap ? 1 : 1 - Math.exp(-dt * 7)); snap = false; const po = cam.aspect < 1, w = po ? 9.6 : 9.2, z = -21.9; cam.position.set(Math.sin(yaw) * w, (po ? 2.9 : 2.65), z + Math.cos(yaw) * w); look.set(0, po ? 1.95 : 1.62, z + 0.6); cam.lookAt(look); }

  function update(dt) {
    time += dt;
    for (const t of tw.slice()) { if (!tw.includes(t)) continue; t.t += dt; if (t.t < 0) { t.f0 ??= (t.f(0), 1); continue; } const k = Math.min(1, t.t / t.d); t.f(ease(k)); if (k === 1) { tw.splice(tw.indexOf(t), 1); t.ok(); } }
    { const p = manuel; const r = p.route; if (r) { r.s = Math.min(r.L, r.s + r.v * clamp((r.L - r.s) / 0.5, 0.5, 1) * dt); const k = r.s / r.L; r.c.getPointAt(k, p.root.position); const t = r.c.getTangentAt(Math.min(k, 0.999)); p.dir = Math.atan2(t.x, t.z); if (r.s >= r.L) { p.route = null; p.play('idle', 0.3); r.ok(); } } const d = p.dir - p.root.rotation.y; p.root.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 11)); p.mix.update(dt); }
    if (lean > 0.002 && manuel.bone.Bip01Spine1) { const b = manuel.bone.Bip01Spine1; b.getWorldQuaternion(q2); const ax = V(Math.cos(manuel.root.rotation.y), 0, -Math.sin(manuel.root.rotation.y)); q2.premultiply(q1.setFromAxisAngle(ax, lean * 0.36)); b.parent.getWorldQuaternion(q1).invert(); b.quaternion.copy(q1.multiply(q2)); }
    manuel.root.updateWorldMatrix(true, true); arms.forEach(reach);
    fingers.forEach((f) => f.b.quaternion.copy(f.q).multiply(q1.setFromAxisAngle(AXIS, (f.thumb ? 0.25 : 0.62) * grip * GRIP)));
    items.forEach((o, i) => { if (!o || o === held || !asking) return; o.position.y = lerp(o.position.y, TOP + (hover === i ? 0.09 : reduce ? 0 : 0.012 + Math.sin(time * 2.4 + i * 2) * 0.012), 1 - Math.exp(-dt * 10)); });
    camera(dt);
  }
  let on = false, vis = true, paused = false, raf = 0, prev = 0, fr = 0, slow = 0;
  const frame = (now) => { raf = requestAnimationFrame(frame); const d = Math.max(0, now - prev) / 1000; prev = now; update(Math.min(d, 0.05)); R.render(scene, cam); if (d < 0.5) { fr++; if (d > 0.03) slow++; } if (fr > 80) { if (slow > 45 && pr > 0.8) { pr = Math.max(0.8, pr - 0.3); R.setPixelRatio(pr); resize(); } fr = slow = 0; } };
  const toggle = () => { const s = vis && !document.hidden && !paused; if (s === on) return; on = s; if (on) { prev = performance.now(); raf = requestAnimationFrame(frame); } else cancelAnimationFrame(raf); };
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? clamp(56 + (0.62 - w / h) * 26, 50, 66) : 44; cam.updateProjectionMatrix(); if (!on) R.render(scene, cam); }
  new ResizeObserver(resize).observe(stage); new IntersectionObserver((e) => { vis = e.at(-1).isIntersecting; toggle(); }).observe(stage); document.addEventListener('visibilitychange', toggle);
  await Promise.race([Promise.all(['600 40px Caveat', '700 40px "Space Grotesk Variable"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2000))]).catch(() => {});
  lab.set(); P.plateT.set(); reset(); resize(); for (const p of Object.values(P)) if (p.isObject3D) { p.userData.v = p.visible; p.visible = true; } update(0.01); R.compile(scene, cam); for (const p of Object.values(P)) if (p.isObject3D) p.visible = p.userData.v; toggle();

  return {
    sign: (n) => signC.set(`Bottega di ${n}`), reset,
    ask(a, b) { clear(); [a, b].forEach(([v, t], i) => { slate[i].set(t); const o = ITEM[v](); o.position.copy(SPOT[i]); scene.add(o); items[i] = o; tween(0.4, (k) => o.scale.setScalar(Math.max(0.001, 1.15 * back(k))), 0.1 + i * 0.12); }); asking = true; manuel.dir = 0; },
    /** Prende l'oggetto, lo porta alla bottega e il pezzo si monta. */
    async answer(i, key, v) {
      slate[1 - i].set('');
      const g = gen; asking = false; hover = -1; S0[key] = v; const o = items[i], other = items[1 - i], s = i ? 1 : -1, stop = () => g !== gen;
      tween(0.3, (k) => other.scale.setScalar(Math.max(0.001, 1.15 * (1 - k)))); manuel.route = null;
      await walk(manuel, [V(s * 0.42, 0, HOME.z)], 1.5, 1.495); if (stop()) return; manuel.dir = 0;
      arms.forEach((a) => a.t.set(SPOT[i].x + a.s * 0.17, TOP + 0.1, SPOT[i].z - 0.02)); await tween(0.36, (k) => { arms.forEach((a) => (a.k = k)); lean = k; }); if (stop()) return;
      held = o; const from = o.position.clone(), rot = o.rotation.y; let carry = 0, on = true;
      const hold = () => { if (!on || held !== o) return; const c = local(0, 1.06, 0.4); o.position.copy(from).lerp(c.clone().add(V(0, -0.08, 0)), carry); o.rotation.y = rot + manuel.root.rotation.y * carry; arms.forEach((a) => a.t.copy(o.position).add(V(a.s * 0.17, 0.08, 0).applyAxisAngle(V(0, 1, 0), manuel.root.rotation.y * carry))); };
      const follow = { t: 0, d: 1e9, f: hold, ok() {} }; if (!reduce) tw.push(follow);
      await tween(0.32, (k) => { carry = k; lean = 1 - k; grip = k; }); if (stop()) return;
      const go = walk(manuel, [V(s * 1.35, 0, -18.9), V(s * 0.9, 0, -20.5)], 2.7, 1.495); await go; if (stop()) return; manuel.dir = Math.PI;
      on = false; if (tw.includes(follow)) tw.splice(tw.indexOf(follow), 1); const p0 = o.position.clone(), end = V(s * 0.6, 2.7, FACE + 0.3); arms.forEach((a) => a.t.set(manuel.root.position.x + a.s * -0.2, 1.75, manuel.root.position.z - 0.42));
      tween(0.42, (k) => { o.position.lerpVectors(p0, end, k); o.scale.setScalar(Math.max(0.001, 1.15 * (1 - k * k))); o.rotation.y += 0.12; }).then(() => { scene.remove(o); if (held === o) held = null; }); await wait(0.28); if (stop()) return;
      const done = APPLY[v](); tween(0.4, (k) => { arms.forEach((a) => (a.k = 1 - k)); grip = 1 - k; }, 0.25); const last = key === 'timeline';
      const home = wait(0.55).then(() => !stop() && walk(manuel, [V(s * 1.35, 0, -19.2), HOME.clone()], 2.5, 1.495)).then(() => { if (!stop()) manuel.dir = 0; });
      await Promise.all([done, wait(1.5)]); if (stop()) return;
      if (last) slate.forEach((x) => x.set(''));
      if (last) { await home; if (stop()) return; manuel.play('wave', 0.25, true); wait(2.8).then(() => !stop() && manuel.play('talk', 0.4)); }
    },
    async replay(d) { for (const [k, v] of Object.entries(d)) { S0[k] = v; await APPLY[v](); } },
    thanks() { const g = gen; manuel.play('wave', 0.3, true); wait(2.8).then(() => { if (g === gen) manuel.play('talk', 0.4); }); },
    pause() { paused = true; toggle(); }, step(s, dt = 1 / 30) { for (let t = 0; t < s; t += dt) update(dt); }, draw() { R.render(scene, cam); return { calls: R.info.render.calls, tri: R.info.render.triangles }; },
  };
}
