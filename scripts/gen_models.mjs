// Genera los modelos 3D (.glb) del mobiliario y los juegos del parque.
// Se modelan aquí (creación propia, CC0) porque las webs de modelos CC0 no son accesibles desde el entorno de trabajo.
// Los materiales solo llevan nombre y color: el juego les pone las texturas PBR compartidas al cargarlos
// (así cada textura se descarga una sola vez aunque la usen muchos modelos).
//   Uso: node scripts/gen_models.mjs
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// el exportador usa FileReader (del navegador): versión mínima para Node
globalThis.FileReader = class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); }
  readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(r).toString('base64'); this.onloadend?.(); }); }
};

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'models');
fs.mkdirSync(OUT, { recursive: true });

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);

// --------------------------------------------------------------- ayudas
const mats = new Map();
function M(name, color, extra = {}) {
  const k = name + color;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ name, color, roughness: 0.6, metalness: name === 'chrome' ? 1 : 0, ...extra }));
  return mats.get(k);
}
// Agrupa piezas por material y las fusiona: pocos objetos por modelo = pocas llamadas de dibujo
function build(name, pieces) {
  const byMat = new Map();
  for (const [geo, mat] of pieces) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(g);
  }
  const root = new THREE.Group(); root.name = name;
  for (const [mat, geos] of byMat) {
    const merged = mergeVertices(mergeGeometries(geos), 1e-5);
    const m = new THREE.Mesh(merged, mat); m.name = mat.name; root.add(m);
  }
  return root;
}
function T(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const g = geo.clone();
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)));
  return g;
}
// UV a escala real (1 unidad de UV = 1 m) para que las texturas no se estiren
function worldUV(g, scale = 1) {
  g = g.index ? g.toNonIndexed() : g;
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// Tubo que se estrecha (ramas, patas curvas)
function taper(points, r0, r1, segs = 16, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const p = g.attributes.position, uv = g.attributes.uv, L = curve.getLength();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r);
      uv.setXY(k, j / radial * 1.2, t * L * 0.8);
    }
  }
  g.computeVertexNormals();
  return g;
}
const cyl = (r0, r1, h, s = 16) => new THREE.CylinderGeometry(r0, r1, h, s);
const rbox = (w, h, d, r = 0.02) => worldUV(new RoundedBoxGeometry(w, h, d, 2, r));
function save(obj) {
  return new Promise((res) => new GLTFExporter().parse(obj, (buf) => {
    const p = path.join(OUT, obj.name + '.glb'); fs.writeFileSync(p, Buffer.from(buf));
    console.log(obj.name + '.glb', (buf.byteLength / 1024).toFixed(0) + ' KB'); res();
  }, (e) => { throw e; }, { binary: true }));
}

// ----------------------------------------------------------------- árbol
// Tronco y ramas como tubos que se estrechan; copa hecha con «tarjetas» de ramilletes de hojas (textura con transparencia)
function tree(name, s, crown) {
  const bark = M('bark', 0x8b7a6a), leaf = M('leaves', 0xffffff, { side: THREE.DoubleSide, alphaTest: 0.5 });
  const P = [];
  P.push([taper([[0, 0, 0], [0.05, 1.4, 0.02], [0.02, 2.6, -0.04], [-0.03, 3.6 * s, 0]], 0.26 * s, 0.13 * s, 12, 10), bark]);
  P.push([T(cyl(0.34 * s, 0.4 * s, 0.3, 10), 0, 0.12, 0), bark]);       // ensanche de la base
  const tips = [];
  const nB = 6;
  for (let i = 0; i < nB; i++) {
    const a = i / nB * Math.PI * 2 + rr(-0.3, 0.3), y0 = rr(2.4, 3.4) * s, len = rr(2.0, 2.8) * s * crown;
    const end = [Math.cos(a) * len, y0 + rr(1.4, 2.6) * s, Math.sin(a) * len];
    const mid = [end[0] * 0.45, y0 + (end[1] - y0) * 0.6, end[2] * 0.45];
    P.push([taper([[0, y0 - 0.3, 0], mid, end], 0.11 * s, 0.035 * s, 8, 6), bark]);
    tips.push(end, mid);
    const sa = a + rr(-0.9, 0.9), sl = len * 0.5;          // ramita secundaria
    const send = [mid[0] + Math.cos(sa) * sl, mid[1] + rr(0.5, 1.2) * s, mid[2] + Math.sin(sa) * sl];
    P.push([taper([mid, send], 0.05 * s, 0.02 * s, 5, 5), bark]);
    tips.push(send);
  }
  tips.push([0, 4.6 * s, 0], [0, 6.2 * s * crown, 0]);
  // ramilletes: tres planos cruzados por punto, más racimos de relleno alrededor de la copa
  const card = new THREE.PlaneGeometry(1, 1);
  const centers = [];
  for (const t of tips) for (let k = 0; k < 3; k++) centers.push([t[0] + rr(-0.7, 0.7) * s, t[1] + rr(-0.5, 0.6) * s, t[2] + rr(-0.7, 0.7) * s]);
  for (let k = 0; k < 26; k++) {
    const a = rr(0, Math.PI * 2), r = rr(0.3, 2.6) * s * crown, y = rr(3.6, 6.6) * s;
    centers.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  for (const [x, y, z] of centers) {
    const size = rr(1.5, 2.3) * s;
    for (let q = 0; q < 3; q++) P.push([T(card, x, y, z, rr(-0.6, 0.6) + (q === 2 ? Math.PI / 2 : 0), q * Math.PI / 3 + rr(0, 1), rr(-0.4, 0.4), size), leaf]);
  }
  return build(name, P);
}

// ----------------------------------------------------------------- arbusto (jardineras)
function shrub() {
  const leaf = M('leaves', 0xffffff, { side: THREE.DoubleSide, alphaTest: 0.5 });
  const P = [], card = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 18; i++) {
    const a = rr(0, 6.28), r = rr(0, 0.45);
    P.push([T(card, Math.cos(a) * r, rr(0.25, 0.65), Math.sin(a) * r * 0.6, rr(-0.8, 0.8), rr(0, 3.14), rr(-0.5, 0.5), rr(0.55, 0.8)), leaf]);
  }
  return build('shrub', P);
}

// ------------------------------------------------------------------- banco
function bench() {
  const wood = M('wood', 0xc99566), metal = M('metal', 0x3c434d);
  const P = [];
  for (let i = 0; i < 4; i++) P.push([rbox(1.8, 0.045, 0.1, 0.015), wood]), P[P.length - 1][0] = T(P[P.length - 1][0], 0, 0.45, -0.16 + i * 0.11);
  for (let i = 0; i < 3; i++) P.push([T(rbox(1.8, 0.1, 0.035, 0.012), 0, 0.62 + i * 0.12, -0.27 - i * 0.025, -0.15), wood]);
  for (const x of [-0.72, 0.72]) {
    P.push([T(taper([[x, 0, 0.2], [x, 0.2, 0.16], [x, 0.43, 0.12], [x, 0.44, -0.2], [x, 0.43, -0.24]], 0.025, 0.025, 14, 8), 0, 0, 0), metal]);
    P.push([T(taper([[x, 0, -0.24], [x, 0.45, -0.24], [x, 0.66, -0.29], [x, 0.94, -0.34]], 0.025, 0.022, 12, 8)), metal]);
    P.push([T(taper([[x, 0.62, 0.1], [x, 0.66, 0.02], [x, 0.66, -0.22]], 0.02, 0.02, 8, 8)), metal]);   // reposabrazos
    P.push([T(cyl(0.05, 0.05, 0.02, 12), x, 0.01, 0.2), metal]);
    P.push([T(cyl(0.05, 0.05, 0.02, 12), x, 0.01, -0.24), metal]);
  }
  return build('bench', P);
}

// ---------------------------------------------------------------- jardinera
function planter() {
  const conc = M('concrete', 0xc9c4b8), soil = M('soil', 0xffffff);
  const P = [];
  P.push([rbox(1.6, 0.5, 1.0, 0.05), conc]); P[0][0] = T(P[0][0], 0, 0.25, 0);
  P.push([T(worldUV(new THREE.BoxGeometry(1.44, 0.02, 0.84)), 0, 0.49, 0), soil]);
  return build('planter', P);
}

// ----------------------------------------------------------------- papelera
function bin() {
  const metal = M('metal', 0x2f5d50), dark = M('metal', 0x2b2f35);
  const P = [];
  const shell = new THREE.LatheGeometry([[0.2, 0.15], [0.21, 0.16], [0.21, 0.88], [0.2, 0.9], [0.18, 0.9], [0.19, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  P.push([shell, metal]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; P.push([T(new THREE.BoxGeometry(0.03, 0.6, 0.01), Math.cos(a) * 0.212, 0.52, Math.sin(a) * 0.212, 0, -a + Math.PI / 2), dark]); }
  P.push([T(cyl(0.035, 0.04, 0.16, 10), 0, 0.08, 0), dark]);
  P.push([T(cyl(0.14, 0.16, 0.02, 20), 0, 0.01, 0), dark]);
  return build('bin', P);
}

// ------------------------------------------------------------------ farola
function streetlamp() {
  const metal = M('metal', 0x353c45), glass = M('lamp', 0xfff4dc, { roughness: 0.2 });
  const P = [];
  P.push([T(cyl(0.11, 0.14, 0.5, 16), 0, 0.25, 0), metal]);
  P.push([T(cyl(0.05, 0.075, 3.6, 14), 0, 2.2, 0), metal]);
  P.push([T(cyl(0.08, 0.08, 0.08, 14), 0, 4.0, 0), metal]);
  const shade = new THREE.LatheGeometry([[0.02, 4.55], [0.18, 4.5], [0.3, 4.36], [0.27, 4.33], [0.16, 4.42], [0.05, 4.45]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  P.push([shade, metal]);
  P.push([new THREE.LatheGeometry([[0.0, 4.07], [0.15, 4.12], [0.24, 4.33], [0.05, 4.4]].map(([x, y]) => new THREE.Vector2(x, y)), 20), glass]);
  return build('streetlamp', P);
}

// ------------------------------------------------- mástil de focos (12 m)
function mast() {
  const metal = M('metal', 0x9aa1a8), dark = M('metal', 0x5d646c), glass = M('lamp', 0xfff4dc, { roughness: 0.2 });
  const P = [];
  P.push([T(cyl(0.1, 0.19, 12, 16), 0, 6, 0), metal]);
  P.push([T(cyl(0.3, 0.3, 0.05, 16), 0, 0.03, 0), dark]);
  P.push([T(rbox(1.5, 0.1, 0.1, 0.02), 0, 11.85, 0), metal]);
  for (const o of [-0.55, 0, 0.55]) {
    P.push([T(rbox(0.42, 0.3, 0.16, 0.03), o, 11.6, 0.12, 0.45), dark]);
    P.push([T(new THREE.BoxGeometry(0.34, 0.22, 0.02), o, 11.55, 0.2, 0.45), glass]);
  }
  return build('mast', P);
}

// ---------------------------------------------- columpio (estructura en A)
function swingset(n) {
  const spacing = 1.45, L = n * spacing + 0.6, H = 2.15;
  const fm = M('metal', n === 3 ? 0xd8303d : 0x2f6fd8), steel = M('chrome', 0xc8cdd2, { roughness: 0.35 });
  const P = [];
  for (const sx of [-L / 2, L / 2]) {
    for (const sz of [-1, 1]) {
      P.push([taper([[sx, 0.02, sz * 0.97], [sx, H, 0]], 0.065, 0.06, 6, 14), fm]);
      P.push([T(cyl(0.13, 0.15, 0.06, 16), sx, 0.03, sz * 0.97), fm]);
    }
    P.push([T(cyl(0.045, 0.045, 1.2, 12), sx, 0.75, 0, Math.PI / 2), fm]);   // travesaño de refuerzo
    P.push([T(new THREE.SphereGeometry(0.12, 16, 12), sx + Math.sign(sx) * 0.1, H, 0), fm]);
  }
  P.push([T(cyl(0.075, 0.075, L + 0.2, 18), 0, H, 0, 0, 0, Math.PI / 2), fm]);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * spacing;
    for (const cx of [-0.22, 0.22]) P.push([T(new THREE.TorusGeometry(0.035, 0.012, 6, 12), x + cx, H - 0.08, 0, 0, Math.PI / 2), steel]);
  }
  return build('swingset_' + n, P);
}
// asiento suelto con cadenas (se anima en el juego). Origen = eje de giro.
function swingSeat() {
  const steel = M('chrome', 0xc8cdd2, { roughness: 0.35 }), seat = M('rubber', 0x2b2b2e);
  const P = [];
  const link = new THREE.TorusGeometry(0.022, 0.006, 4, 8);
  for (const cx of [-0.22, 0.22]) for (let k = 0; k < 30; k++) P.push([T(link, cx, -0.03 - k * 0.051, 0, 0, k % 2 ? Math.PI / 2 : 0, 0, 1, 1.4, 1), steel]);
  const s = new RoundedBoxGeometry(0.5, 0.04, 0.2, 3, 0.018);
  P.push([T(s, 0, -1.6, 0), seat]);
  return build('swing_seat', P);
}

// ------------------------------------------------------------------ tobogán
function slide() {
  const post = M('metal', 0x2ab3a6), yellow = M('plastic', 0xffc21a), pink = M('plastic', 0xf2549a), wood = M('wood', 0xd0a070);
  const P = [], H = 1.15;
  for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) {
    P.push([T(cyl(0.055, 0.055, H + 0.9, 14), x, (H + 0.9) / 2, z), post]);
    P.push([T(new THREE.SphereGeometry(0.085, 14, 10), x, H + 0.92, z), yellow]);
  }
  P.push([T(rbox(1.0, 0.08, 1.0, 0.02), 0, H, 0), wood]);
  for (const x of [-0.5, 0.5]) P.push([T(rbox(0.04, 0.45, 0.95, 0.015), x, H + 0.3, 0), pink]);
  P.push([T(rbox(0.95, 0.12, 0.04, 0.015), 0, H + 0.62, -0.5), pink]);
  for (const x of [-0.3, 0.3]) P.push([taper([[x, 0, -1.3], [x, H + 0.05, -0.5]], 0.04, 0.04, 4, 10), post]);
  for (let i = 0; i < 4; i++) P.push([T(rbox(0.6, 0.05, 0.12, 0.015), 0, 0.25 + i * 0.27, -1.2 + i * 0.17), wood]);
  // rampa curva con bordes
  const len = 2.3, pts = [];
  const N = 20;
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push([t * len, H * (1 - t) * (1 - t * 0.25) + 0.22 * t * t]); }
  const bed = [], rails = [];
  for (let i = 0; i < N; i++) {
    const [a0, h0] = pts[i], [a1, h1] = pts[i + 1];
    const seg = Math.hypot(a1 - a0, h1 - h0), ang = Math.atan2(h1 - h0, a1 - a0);
    bed.push(T(new THREE.BoxGeometry(0.66, 0.04, seg + 0.01), 0, (h0 + h1) / 2, 0.5 + (a0 + a1) / 2, ang));
  }
  P.push([mergeGeometries(bed), yellow]);
  for (const x of [-0.36, 0.36]) P.push([taper(pts.map(([a, h]) => [x, h + 0.09, 0.5 + a]), 0.055, 0.055, 24, 10), pink]);
  P.push([T(rbox(0.66, 0.05, 0.4, 0.015), 0, 0.22, 0.5 + len + 0.18), yellow]);
  return build('slide', P);
}

// ---------------------------------------------------------- muelles (balancines)
function spring(kind) {
  const metal = M('chrome', 0xb8bfc6, { roughness: 0.3 }), base = M('metal', 0x5b6068);
  const P = [];
  P.push([T(cyl(0.34, 0.38, 0.05, 24), 0, 0.025, 0), base]);
  const coil = [];
  for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * Math.PI * 2 * 6; coil.push([Math.cos(a) * 0.1, 0.06 + t * 0.4, Math.sin(a) * 0.1]); }
  P.push([taper(coil, 0.022, 0.022, 180, 6), metal]);
  const root = build('spring_base_' + kind, P);
  const top = new THREE.Group(); top.name = 'top'; top.position.y = 0.48; root.add(top);
  const Q = [];
  const ball = new THREE.SphereGeometry(1, 28, 20);
  if (kind === 'chick') {
    const c = M('plastic', 0xffd21a), o = M('plastic', 0xff8a1a), k = M('plastic', 0x2b1d16), h = M('plastic', 0xf2549a);
    Q.push([T(ball, 0, 0.2, 0, 0, 0, 0, 0.26, 0.24, 0.37), c], [T(ball, 0, 0.55, 0.3, 0, 0, 0, 0.2), c]);
    Q.push([T(new THREE.ConeGeometry(0.06, 0.14, 12), 0, 0.53, 0.53, Math.PI / 2), o]);
    for (const s of [-1, 1]) { Q.push([T(ball, s * 0.08, 0.6, 0.47, 0, 0, 0, 0.03, 0.035, 0.03), k]); Q.push([T(ball, s * 0.25, 0.22, -0.02, 0, 0, s * 0.5, 0.05, 0.14, 0.22), c]); }
    Q.push([T(cyl(0.02, 0.02, 0.4, 10), 0, 0.5, 0.15, 0, 0, Math.PI / 2), h]);
    Q.push([T(new THREE.ConeGeometry(0.05, 0.12, 8), 0, 0.78, 0.28), o]);
  } else {
    const c = M('plastic', 0x3a86ff), k = M('plastic', 0x2b1d16), y = M('plastic', 0xffb703);
    Q.push([T(ball, 0, 0.2, 0, 0, 0, 0, 0.26, 0.22, 0.42), c]);
    Q.push([T(new THREE.ConeGeometry(0.15, 0.32, 14), 0, 0.3, -0.5, -Math.PI / 2, 0, 0, 1, 1, 0.4), c]);
    for (const s of [-1, 1]) { Q.push([T(ball, s * 0.2, 0.32, 0.28, 0, 0, 0, 0.035, 0.04, 0.035), k]); Q.push([T(new THREE.ConeGeometry(0.08, 0.18, 10), s * 0.24, 0.16, 0.05, 0, 0, s * 1.3, 1, 1, 0.3), y]); }
    Q.push([T(cyl(0.02, 0.02, 0.4, 10), 0, 0.48, 0.25, 0, 0, Math.PI / 2), y], [T(cyl(0.025, 0.025, 0.25, 10), 0, 0.38, 0.25), y]);
  }
  const t = build('top', Q);
  for (const m of [...t.children]) top.add(m);
  root.name = 'spring_' + kind;
  return root;
}

// ----------------------------------------------------------------- patinete
function scooter() {
  const deck = M('deck', 0xffffff), grip = M('grip', 0xffffff, { roughness: 0.9 }), steel = M('chrome', 0xc6ccd4, { roughness: 0.3 }), wheel = M('rubber', 0x2a2a30), hub = M('plastic', 0xf2f2f2);
  const P = [];
  P.push([T(rbox(0.15, 0.03, 0.58, 0.012), 0, 0.08, 0), deck]);
  P.push([T(new THREE.BoxGeometry(0.13, 0.004, 0.5), 0, 0.097, -0.01), M('rubber', 0x222226)]);
  for (const z of [-0.29, 0.3]) {
    P.push([T(new THREE.TorusGeometry(0.045, 0.02, 10, 20), 0, 0.065, z, 0, Math.PI / 2), wheel]);
    P.push([T(cyl(0.03, 0.03, 0.045, 14), 0, 0.065, z, 0, 0, Math.PI / 2), hub]);
  }
  P.push([taper([[0, 0.08, 0.26], [0, 0.1, 0.31], [0, 0.82, 0.25]], 0.017, 0.016, 8, 10), steel]);
  P.push([T(cyl(0.015, 0.015, 0.38, 10), 0, 0.82, 0.25, 0, 0, Math.PI / 2), steel]);
  for (const s of [-1, 1]) P.push([T(cyl(0.024, 0.024, 0.09, 12), s * 0.17, 0.82, 0.25, 0, 0, Math.PI / 2), grip]);
  P.push([T(rbox(0.08, 0.02, 0.1, 0.008), 0, 0.105, -0.31), deck]);   // freno trasero
  return build('scooter', P);
}

// --------------------------------------------------------------------- coche
function car() {
  const body = M('carpaint', 0xffffff, { roughness: 0.3 }), glass = M('carglass', 0x1d2733, { roughness: 0.05 }), tyre = M('rubber', 0x1f1f22), rim = M('chrome', 0xc0c6cc, { roughness: 0.3 }), light = M('plastic', 0xfff3d6);
  const P = [];
  P.push([T(new RoundedBoxGeometry(1.76, 0.62, 4.1, 3, 0.16), 0, 0.6, 0), body]);
  const cab = new RoundedBoxGeometry(1.56, 0.6, 2.2, 3, 0.18);
  const p = cab.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.9); p.setZ(i, p.getZ(i) * 0.8 - 0.1); }
  cab.computeVertexNormals();
  P.push([T(cab, 0, 1.18, -0.25), glass]);
  P.push([T(new RoundedBoxGeometry(1.4, 0.06, 1.6, 2, 0.03), 0, 1.49, -0.35), body]);
  for (const x of [-0.8, 0.8]) for (const z of [-1.3, 1.3]) { P.push([T(cyl(0.32, 0.32, 0.22, 20), x, 0.32, z, 0, 0, Math.PI / 2), tyre]); P.push([T(cyl(0.2, 0.2, 0.23, 14), x, 0.32, z, 0, 0, Math.PI / 2), rim]); }
  for (const x of [-0.6, 0.6]) P.push([T(new THREE.BoxGeometry(0.3, 0.1, 0.04), x, 0.72, 2.05), light]);
  return build('car', P);
}

// --------------------------------------------------------- portería + canasta
function goal() {
  const white = M('metal', 0xf4f4f4), blue = M('metal', 0x2a5ca8), net = M('net', 0xffffff, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), board = M('plastic', 0xffffff), red = M('plastic', 0xe63946), orange = M('metal', 0xff6a00);
  const P = [];
  for (const b of [-1.5, 1.5]) { P.push([T(cyl(0.05, 0.05, 2, 12), 0, 1, b), white]); P.push([taper([[0, 2, b], [0.9, 2, b], [0.9, 0, b]], 0.02, 0.02, 6, 6), white]); }
  P.push([T(cyl(0.05, 0.05, 3.1, 12), 0, 2, 0, Math.PI / 2), white]);
  P.push([T(cyl(0.02, 0.02, 3, 8), 0.9, 0.02, 0, Math.PI / 2), white]);
  P.push([T(new THREE.PlaneGeometry(3, 2), 0.9, 1, 0, 0, Math.PI / 2), net]);
  P.push([T(new THREE.PlaneGeometry(0.9, 3), 0.45, 2, 0, -Math.PI / 2), net]);
  P.push([T(cyl(0.08, 0.1, 3.4, 14), 1.5, 1.7, 0), blue]);
  P.push([T(rbox(0.9, 0.1, 0.1, 0.02), 1.1, 3.35, 0), blue]);
  P.push([T(rbox(0.06, 1.0, 1.6, 0.02), 0.65, 3.4, 0), board]);
  P.push([T(new THREE.BoxGeometry(0.02, 0.4, 0.55), 0.615, 3.25, 0), red]);
  P.push([T(new THREE.TorusGeometry(0.23, 0.018, 8, 24), 0.37, 3.05, 0, Math.PI / 2), orange]);
  return build('goal', P);
}

// ------------------------------------------------------- fuente y mesa de ajedrez
function fountain() {
  const m = M('metal', 0x56626d), steel = M('chrome', 0xc0c6cc, { roughness: 0.3 });
  const P = [];
  P.push([new THREE.LatheGeometry([[0.26, 0], [0.24, 0.05], [0.17, 0.12], [0.15, 0.85], [0.28, 0.9], [0.3, 1.0], [0.24, 1.0], [0.0, 0.94]].map(([x, y]) => new THREE.Vector2(x, y)), 28), m]);
  P.push([taper([[0, 0.98, -0.02], [0, 1.12, 0.02], [0, 1.1, 0.12]], 0.02, 0.016, 8, 8), steel]);
  return build('fountain', P);
}
function chessTable() {
  const c = M('concrete', 0xb8b2a6), board = M('chess', 0xffffff);
  const P = [];
  P.push([new THREE.LatheGeometry([[0.24, 0], [0.13, 0.12], [0.11, 0.6], [0.2, 0.68], [0, 0.69]].map(([x, y]) => new THREE.Vector2(x, y)), 24), c]);
  P.push([T(rbox(0.82, 0.07, 0.82, 0.02), 0, 0.72, 0), c]);
  const b = new THREE.PlaneGeometry(0.6, 0.6); b.rotateX(-Math.PI / 2);
  P.push([T(b, 0, 0.757, 0), board]);
  for (const s of [-1, 1]) P.push([T(new THREE.LatheGeometry([[0.18, 0], [0.13, 0.08], [0.13, 0.36], [0.2, 0.42], [0, 0.43]].map(([x, y]) => new THREE.Vector2(x, y)), 20), 0, 0, s * 0.75), c]);
  return build('chess_table', P);
}

const models = [tree('tree_a', 1.0, 1.0), tree('tree_b', 0.9, 1.15), shrub(), bench(), planter(), bin(), streetlamp(), mast(), swingset(3), swingset(2), swingSeat(), slide(), spring('chick'), spring('fish'), scooter(), car(), goal(), fountain(), chessTable()];
for (const m of models) await save(m);
