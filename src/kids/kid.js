// Niños 3D articulados: caderas, rodillas, hombros, codos, columna, cuello y cabeza, con geometría suave.
// Cada articulación es un grupo; dentro, las piezas con el mismo material se fusionan (pocas llamadas de dibujo).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texSet, TEX } from '../core/assets.js';
import { cloneModel, BLOB_GEO, BLOB_MAT } from '../world/builder.js';
import { angDiff, clamp, rand } from '../world/coords.js';

let M = null;   // materiales compartidos (se crean cuando ya están cargadas las texturas)
function materials() {
  if (M) return M;
  const fab = texSet('fabric', 0.125), hair = texSet('hair', 0.1);
  M = {
    skin: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.35, sheenColor: new THREE.Color(0xff8f7a), sheenRoughness: 0.5 }),
    cloth: new THREE.MeshPhysicalMaterial({ vertexColors: true, map: fab.map, normalMap: fab.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.88, sheen: 1, sheenColor: new THREE.Color(0x777777), sheenRoughness: 0.55 }),
    hair: new THREE.MeshPhysicalMaterial({ vertexColors: true, map: hair.map, normalMap: hair.normalMap, roughness: 0.42, sheen: 0.6, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.35 }),
    shoe: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    face: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }),
    blush: new THREE.MeshBasicMaterial({ color: 0xff6f8a, transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    irisTex: (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      const r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
      r.addColorStop(0, '#ffffff'); r.addColorStop(0.55, '#d8d8d8'); r.addColorStop(0.85, '#8a8a8a'); r.addColorStop(1, '#2a2a2a');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2;
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; g.beginPath(); g.moveTo(64 + Math.cos(a) * 26, 64 + Math.sin(a) * 26); g.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); g.stroke(); }
      g.fillStyle = '#0c0910'; g.beginPath(); g.arc(64, 64, 25, 0, Math.PI * 2); g.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })(),
  };
  M.iris = new THREE.MeshPhysicalMaterial({ vertexColors: true, map: M.irisTex, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffffff, emissiveMap: M.irisTex, emissiveIntensity: 0.12 });
  void TEX;
  return M;
}

// ---------- geometría
const G = {
  ball: new THREE.SphereGeometry(1, 22, 16),
  ballLo: new THREE.SphereGeometry(1, 16, 12),
  cap: (a) => new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, a),
  capsule: (r, l) => new THREE.CapsuleGeometry(r, l, 6, 16),
  lathe: (pts, s = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), s),
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function P(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)));
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function part(list, mat, cast = true) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = cast; m.receiveShadow = true; return m; }
function lock(points, r0, r1, segs = 10, radial = 8) {   // mechón de pelo: tubo curvo que se estrecha
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false), p = g.attributes.position;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = curve.getPointAt(t), r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); }
  }
  g.computeVertexNormals(); return g;
}

// ---------- montaje de un niño
export function makeKid(o) {
  const mt = materials();
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const J = {};          // articulaciones
  const legCol = o.legs ?? o.skin;
  const hips = new THREE.Group(); hips.position.y = 0.447; body.add(hips); J.hips = hips;
  // pantalón / falda / vestido
  if (o.dress) hips.add(part([P(G.lathe([[0.001, -0.14], [0.19, -0.15], [0.2, -0.13], [0.17, -0.02], [0.13, 0.12], [0.001, 0.12]]), o.shirt)], mt.cloth));
  else if (o.skirt) hips.add(part([P(G.lathe([[0.001, -0.1], [0.17, -0.11], [0.18, -0.09], [0.125, 0.06], [0.001, 0.06]]), o.pants)], mt.cloth));
  else hips.add(part([P(G.lathe([[0.001, -0.075], [0.1, -0.09], [0.125, -0.05], [0.125, 0.05], [0.001, 0.06]]), o.pants, 0, 0, 0, 0, 0, 0, 1, 1, 0.85),
    ...[-1, 1].map((s) => P(new THREE.CylinderGeometry(0.06, 0.062, 0.11, 16), o.pants, s * 0.065, -0.1, 0))], mt.cloth));
  // piernas: muslo → rodilla → espinilla → zapatilla
  const mkLeg = (s) => {
    const hip = new THREE.Group(); hip.position.set(0.068 * s, -0.02, 0); hips.add(hip);
    hip.add(part([P(G.capsule(0.058, 0.1), legCol, 0, -0.09, 0)], o.legs && o.legs !== o.skin ? mt.cloth : mt.skin));
    const knee = new THREE.Group(); knee.position.y = -0.18; hip.add(knee);
    knee.add(part([P(G.capsule(0.05, 0.1), legCol, 0, -0.075, 0), P(new THREE.CylinderGeometry(0.053, 0.05, 0.05, 14), 0xffffff, 0, -0.135, 0)], o.legs && o.legs !== o.skin ? mt.cloth : mt.skin));
    const shoe = [P(G.ball, o.shoes, 0, -0.19, 0.028, 0, 0, 0, 0.06, 0.047, 0.105), P(new THREE.CylinderGeometry(0.054, 0.054, 0.03, 18), o.shoes, 0, -0.16, -0.005, 0, 0, 0, 1, 1, 1),
      P(G.ballLo, 0xffffff, 0, -0.225, 0.03, 0, 0, 0, 0.064, 0.022, 0.112), P(G.ballLo, 0xffffff, 0, -0.18, 0.078, -0.5, 0, 0, 0.032, 0.012, 0.03)];
    knee.add(part(shoe, mt.shoe));
    return { hip, knee };
  };
  const L = mkLeg(1), R = mkLeg(-1); J.hipL = L.hip; J.kneeL = L.knee; J.hipR = R.hip; J.kneeR = R.knee;
  // tronco
  const spine = new THREE.Group(); spine.position.y = 0.035; hips.add(spine); J.spine = spine;
  const torso = [P(G.lathe([[0.001, -0.02], [0.125, -0.02], [0.135, 0.06], [0.132, 0.17], [0.12, 0.25], [0.085, 0.3], [0.04, 0.315], [0.001, 0.316]]), o.shirt, 0, 0, 0, 0, 0, 0, 1, 1, 0.82),
    P(new THREE.TorusGeometry(0.05, 0.014, 8, 20), o.collar ?? 0xffffff, 0, 0.305, 0.004, Math.PI / 2)];
  if (o.stripe) torso.push(P(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 24, 1, true), o.stripe, 0, 0.14, 0, 0, 0, 0, 1, 1, 0.83));
  if (o.pocket) torso.push(P(G.ballLo, o.pocket, 0, 0.12, 0.105, 0, 0, 0, 0.045, 0.035, 0.012));
  spine.add(part(torso, mt.cloth));
  // brazos: hombro → codo → mano
  const mkArm = (s) => {
    const sh = new THREE.Group(); sh.position.set(0.125 * s, 0.255, 0); spine.add(sh);
    sh.add(part([P(new THREE.CylinderGeometry(0.048, 0.052, 0.085, 16), o.shirt, 0, -0.03, 0), P(G.ball, o.shirt, 0, 0.005, 0, 0, 0, 0, 0.05)], mt.cloth));
    sh.add(part([P(G.capsule(0.036, 0.09), o.skin, 0, -0.075, 0)], mt.skin));
    const el = new THREE.Group(); el.position.y = -0.14; sh.add(el);
    el.add(part([P(G.capsule(0.032, 0.09), o.skin, 0, -0.065, 0), P(G.ball, o.skin, 0, -0.145, 0.004, 0, 0, 0, 0.038, 0.044, 0.03), P(G.ballLo, o.skin, s * -0.028, -0.135, 0.016, 0, 0, s * 0.5, 0.014, 0.025, 0.014)], mt.skin));
    return { sh, el };
  };
  const AL = mkArm(1), AR = mkArm(-1); J.shL = AL.sh; J.elL = AL.el; J.shR = AR.sh; J.elR = AR.el;
  // cuello y cabeza
  const neck = new THREE.Group(); neck.position.y = 0.3; spine.add(neck); J.neck = neck;
  neck.add(part([P(new THREE.CylinderGeometry(0.035, 0.04, 0.06, 14), o.skin, 0, 0.02, 0)], mt.skin));
  const head = new THREE.Group(); head.position.y = 0.05; neck.add(head); J.head = head;
  const HY = 0.125;   // centro del cráneo
  head.add(part([
    P(G.ball, o.skin, 0, HY, 0, 0, 0, 0, 0.132, 0.128, 0.126),
    P(G.ball, o.skin, 0, HY - 0.05, 0.035, 0, 0, 0, 0.1, 0.085, 0.09),                       // mofletes y barbilla
    ...[-1, 1].map((s) => P(G.ball, o.skin, s * 0.058, HY - 0.035, 0.07, 0, 0, 0, 0.052, 0.045, 0.045)),
    ...[-1, 1].map((s) => P(G.ballLo, o.skin, s * 0.128, HY - 0.008, -0.005, 0, s * 0.3, 0, 0.018, 0.033, 0.024)),   // orejas
    P(G.ballLo, o.skin, 0, HY - 0.028, 0.124, 0, 0, 0, 0.017, 0.014, 0.015),                  // nariz
  ], mt.skin));
  // mejillas sonrosadas (manchas suaves)
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.024, 20), mt.blush); b.position.set(s * 0.075, HY - 0.04, 0.108); b.rotation.y = s * 0.6; head.add(b); }
  // ojos grandes con brillo
  const eyes = new THREE.Group(); eyes.position.set(0, HY + 0.005, 0); head.add(eyes); J.eyes = eyes;
  const sclera = [], iris = [], spark = [];
  for (const s of [-1, 1]) {
    const ex = s * 0.05, ry = s * 0.22;
    sclera.push(P(G.ball, 0xffffff, ex, 0, 0.098, 0, ry, 0, 0.032, 0.036, 0.022));
    const d = new THREE.CircleGeometry(0.023, 24);
    iris.push(P(d, o.eyes, ex + s * 0.004, -0.002, 0.1205, 0, ry, 0, 1, 1.12, 1));
    spark.push(P(G.ballLo, 0xffffff, ex + 0.008, 0.012, 0.124, 0, 0, 0, 0.007, 0.008, 0.003));
    spark.push(P(G.ballLo, 0xffffff, ex - 0.009, -0.013, 0.123, 0, 0, 0, 0.0035, 0.0035, 0.002));
    // párpado superior (línea oscura) y pestañas en las niñas
    sclera.push(P(new THREE.TorusGeometry(0.031, 0.0035, 6, 18, Math.PI * 0.9), 0x2b1d2e, ex, 0.004, 0.106, -0.25, ry, Math.PI * 0.05, 1, 1.1, 0.6));
    if (o.girl) for (let k = 0; k < 3; k++) sclera.push(P(new THREE.ConeGeometry(0.004, 0.016, 5), 0x2b1d2e, ex + s * (0.018 + k * 0.007), 0.03 - k * 0.006, 0.108, -0.3, 0, -s * (0.6 + k * 0.35)));
  }
  eyes.add(part(sclera, mt.face, false), part(iris, mt.iris, false), part(spark, mt.face, false));
  // cejas y boca
  const brows = [-1, 1].map((s) => P(lock([[s * 0.028, 0, 0], [s * 0.05, 0.006, 0.004], [s * 0.072, 0.0, 0]], 0.0055, 0.0035, 6, 6), o.brow ?? o.hair, 0, HY + 0.058, 0.112, -0.2, s * 0.2, 0));
  head.add(part(brows, mt.face, false));
  const smile = part([P(new THREE.TorusGeometry(0.022, 0.0045, 8, 20, Math.PI), 0x9a3040, 0, HY - 0.055, 0.121, -0.3, 0, Math.PI)], mt.face, false);
  const open = part([P(new THREE.CircleGeometry(0.026, 20, Math.PI, Math.PI), 0x6e1c2c, 0, HY - 0.05, 0.1235, -0.32),
    P(new THREE.CircleGeometry(0.014, 16, Math.PI, Math.PI), 0xff7d8f, 0, HY - 0.066, 0.1245, -0.32, 0, 0, 1, 0.7, 1),
    P(new THREE.PlaneGeometry(0.03, 0.006), 0xffffff, 0, HY - 0.053, 0.1243, -0.32)], mt.face, false);
  open.visible = false; head.add(smile, open); J.smile = smile; J.open = open;
  // pelo con volumen: casquete + mechones de flequillo y laterales
  const hair = [P(G.cap(Math.PI * 0.58), o.hair, 0, HY + 0.004, -0.008, -0.38, 0, 0, 0.143, 0.142, 0.14)];
  if (o.style !== 'cap') {
    const fr = o.fringe ?? [-0.08, -0.045, -0.012, 0.022, 0.055, 0.085];
    for (const x of fr) hair.push(P(lock([[x * 0.6, HY + 0.13, 0.03], [x * 1.05, HY + 0.11, 0.1], [x * 1.15, HY + 0.06, 0.136]], 0.03, 0.005), o.hair));
    if (o.style !== 'messy') for (const s of [-1, 1]) {
      hair.push(P(lock([[s * 0.1, HY + 0.1, 0.0], [s * 0.138, HY + 0.03, 0.04], [s * 0.13, HY - (o.girl ? 0.06 : 0.0), 0.06]], 0.035, 0.008), o.hair));
      hair.push(P(lock([[s * 0.11, HY + 0.08, -0.06], [s * 0.142, HY + 0.0, -0.05], [s * 0.125, HY - (o.girl ? 0.07 : 0.02), -0.04]], 0.04, 0.01), o.hair));
    }
    // nuca
    hair.push(P(G.ball, o.hair, 0, HY - 0.025, -0.07, 0, 0, 0, 0.115, 0.1, 0.075));
  }
  const tails = [];
  const mkChain = (x, y, z, baseX, baseZ, n, rad, len, side) => {
    const anchor = new THREE.Group(); anchor.position.set(x, y, z); head.add(anchor);
    // gomilla y lazo
    const tie = [P(new THREE.TorusGeometry(rad * 0.9, rad * 0.35, 10, 20), o.tie, 0, 0, 0, Math.PI / 2 + baseX)];
    if (o.bow) for (const s of [-1, 1]) {
      tie.push(P(new THREE.TorusGeometry(0.03, 0.011, 8, 18), o.tie, s * 0.034, 0.016, -0.01, 0.2, 0, s * 0.35, 1, 0.75, 0.5));
      tie.push(P(new THREE.ConeGeometry(0.012, 0.05, 8), o.tie, s * 0.014, -0.028, -0.012, 0, 0, s * 0.35 + Math.PI));
    }
    if (o.bow) tie.push(P(G.ballLo, o.tie, 0, 0.012, -0.012, 0, 0, 0, 0.016));
    anchor.add(part(tie, mt.cloth));
    const segs = []; let parent = anchor;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(); if (i) g.position.y = -len; parent.add(g);
      const r0 = rad * (1 - i * 0.16), r1 = rad * (1 - (i + 1) * 0.16) + 0.004;
      const list = [P(lock([[0, 0.005, 0], [0, -len * 0.5, -0.004], [0, -len - 0.004, 0]], r0, Math.max(r1, 0.006), 6, 12), o.hair)];
      if (i === 0) list.push(P(G.ball, o.hair, 0, -len * 0.35, 0, 0, 0, 0, r0 * 1.05, len * 0.55, r0 * 1.05));
      g.add(part(list, mt.hair));
      segs.push({ g, ax: baseX, vx: 0, az: baseZ, vz: 0, bx: i ? 0.12 : baseX, bz: i ? 0 : baseZ });
      parent = g;
    }
    tails.push({ segs, side });
  };
  if (o.style === 'ponytail') mkChain(0, HY + 0.09, -0.125, 0.5, 0, 4, 0.05, 0.075, 0);
  else if (o.style === 'pigtails') { mkChain(0.12, HY + 0.02, -0.06, 0.25, 0.5, 3, 0.042, 0.07, 1); mkChain(-0.12, HY + 0.02, -0.06, 0.25, -0.5, 3, 0.042, 0.07, -1); }
  else if (o.style === 'puffs') for (const s of [-1, 1]) { hair.push(P(G.ball, o.hair, s * 0.095, HY + 0.12, -0.03, 0, 0, 0, 0.075)); hair.push(P(new THREE.TorusGeometry(0.04, 0.012, 8, 18), o.tie, s * 0.07, HY + 0.085, -0.02, 0, 0, s * 0.8)); }
  else if (o.style === 'cap') {
    hair.push(P(G.cap(Math.PI * 0.47), o.capColor, 0, HY + 0.01, 0, -0.1, 0, 0, 0.148, 0.15, 0.148));
    hair.push(P(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 24, 1, false, -Math.PI / 2, Math.PI), o.capColor, 0, HY + 0.055, 0.1, 0.18, 0, 0, 1, 1, 1.05));
    hair.push(P(G.ballLo, 0xffffff, 0, HY + 0.155, 0, 0, 0, 0, 0.016));
    for (const s of [-1, 1]) hair.push(P(lock([[s * 0.12, HY + 0.03, 0.03], [s * 0.135, HY - 0.01, 0.045]], 0.02, 0.008), o.hair));
  } else if (o.style === 'messy') for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    hair.push(P(lock([[Math.cos(a) * 0.05, HY + 0.12, Math.sin(a) * 0.05 - 0.02], [Math.cos(a) * 0.1, HY + 0.17, Math.sin(a) * 0.1 - 0.02], [Math.cos(a) * 0.13, HY + 0.15, Math.sin(a) * 0.13 - 0.03]], 0.035, 0.006), o.hair));
  }
  head.add(part(hair, mt.hair));
  // patinete (modelo .glb) con los colores de cada niño
  const sc = cloneModel('scooter');
  sc.traverse((m) => { if (!m.isMesh) return; const k = m.material.userData.kind; if (k === 'deck' || k === 'grip') { m.material = m.material.clone(); m.material.color.set(k === 'deck' ? o.scooter : o.scooterGrip); if (k === 'deck') { m.material.metalness = 0.3; m.material.roughness = 0.35; } } });
  sc.visible = false; root.add(sc);
  // sombra de contacto bajo los pies
  const blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT); blob.scale.set(0.55, 1, 0.55); blob.position.y = 0.075; blob.renderOrder = 1; root.add(blob);
  return { root, body, J, tails, scooter: sc, blob, t: rand(0, 10), phase: 0, waveT: 0, jumpT: 0, happyT: 0, blinkT: rand(1, 4), onScooter: false, seat: null, scooterPop: 0, prevYaw: 0, turn: 0, bobV: 0, lastBob: 0 };
}

export function setScooter(k, on) { k.onScooter = on; k.scooter.visible = on; k.scooterPop = on ? 1 : 0; }

// ---------- animación (poses por articulación, suavizadas)
const ease = (obj, key, target, r) => { obj[key] += (target - obj[key]) * r; };
export function animateKid(k, dt, speed, swingVel = 0, swingPhase = 0) {
  k.t += dt; const J = k.J;
  const yaw = k.root.rotation.y, tr = k.seat ? 0 : angDiff(k.prevYaw, yaw) / Math.max(dt, 1e-3); k.prevYaw = yaw;
  k.turn += (clamp(tr, -4, 4) - k.turn) * Math.min(1, dt * 6);
  const p = {
    hipL: 0, hipR: 0, kneeL: 0.05, kneeR: 0.05, shL: 0, shR: 0, shLz: 0.08, shRz: -0.08, elL: -0.15, elR: -0.15,
    spineX: 0, spineY: 0, headX: 0, headY: 0, bob: 0, lift: 0, roll: 0,
  };
  if (k.seat) {
    const pump = Math.sin(swingPhase);
    p.hipL = p.hipR = -1.4 - pump * 0.2; p.kneeL = p.kneeR = 1.35 + pump * 0.35;
    p.shL = p.shR = -2.05; p.shLz = 0.32; p.shRz = -0.32; p.elL = p.elR = -0.55;
    p.spineX = -swingVel * 0.1 - 0.05; p.headX = swingVel * 0.06;
  } else if (k.onScooter) {
    p.lift = 0.1;
    p.hipL = -0.08; p.kneeL = 0.18;
    const push = speed > 0.5 ? Math.sin(k.t * 5) : -1;
    p.hipR = 0.25 + push * 0.4; p.kneeR = 0.35 + Math.max(0, -push) * 0.5;
    p.shL = p.shR = -1.32; p.shLz = -0.12; p.shRz = 0.12; p.elL = p.elR = -0.3;
    p.spineX = 0.08 + Math.min(speed, 7) * 0.012; p.roll = clamp(-k.turn * 0.12, -0.4, 0.4);
    p.bob = Math.abs(Math.sin(k.t * 5)) * 0.012;
  } else if (speed > 0.4) {
    const run = clamp((speed - 1.5) / 2.5, 0, 1);
    k.phase += dt * (6 + speed * 1.7);
    const s = Math.sin(k.phase), c = Math.cos(k.phase);
    const A = 0.5 + run * 0.35, K = 0.6 + run * 0.7;
    p.hipL = -s * A; p.hipR = s * A;
    p.kneeL = 0.12 + K * Math.max(0, c); p.kneeR = 0.12 + K * Math.max(0, -c);
    p.shL = s * (0.5 + run * 0.4); p.shR = -s * (0.5 + run * 0.4);
    p.elL = -0.3 - run * 0.9 - Math.max(0, -s) * 0.3; p.elR = -0.3 - run * 0.9 - Math.max(0, s) * 0.3;
    p.spineX = 0.05 + run * 0.12; p.spineY = s * 0.12;
    p.bob = Math.abs(c) * (0.025 + run * 0.035); p.roll = clamp(-k.turn * 0.05, -0.2, 0.2);
    p.headX = -p.spineX * 0.5;
  } else {
    p.shL = p.shR = 0.03 * Math.sin(k.t * 2); p.bob = 0.004 * Math.sin(k.t * 2.2); p.headY = 0.2 * Math.sin(k.t * 0.6); p.headX = 0.04 * Math.sin(k.t * 0.9);
    p.spineX = 0.01 * Math.sin(k.t * 2.2);
  }
  if (k.waveT > 0) { k.waveT -= dt; p.shR = -2.85; p.shRz = -0.35; p.elR = -0.35 + 0.45 * Math.sin(k.t * 14); p.headY = 0; p.headX = -0.1; }
  if (k.jumpT > 0) {
    k.jumpT -= dt; const q = 1 - k.jumpT / 0.55;
    p.bob += Math.sin(Math.max(0, q) * Math.PI) * 0.3;
    if (!k.seat) { p.hipL = p.hipR = -0.5; p.kneeL = p.kneeR = 0.9; p.shL = p.shR = -2.6; p.shLz = 0.4; p.shRz = -0.4; p.elL = p.elR = -0.2; }
  }
  const r = Math.min(1, dt * 14);
  ease(J.hipL.rotation, 'x', p.hipL, r); ease(J.hipR.rotation, 'x', p.hipR, r);
  ease(J.kneeL.rotation, 'x', p.kneeL, r); ease(J.kneeR.rotation, 'x', p.kneeR, r);
  ease(J.shL.rotation, 'x', p.shL, r); ease(J.shR.rotation, 'x', p.shR, r);
  ease(J.shL.rotation, 'z', p.shLz, r); ease(J.shR.rotation, 'z', p.shRz, r);
  ease(J.elL.rotation, 'x', p.elL, r); ease(J.elR.rotation, 'x', p.elR, r);
  ease(J.spine.rotation, 'x', p.spineX, r); ease(J.spine.rotation, 'y', p.spineY, r);
  ease(J.head.rotation, 'x', p.headX, r); ease(J.head.rotation, 'y', p.headY, r);
  const by = p.lift + p.bob; k.bobV = (by - k.lastBob) / Math.max(dt, 1e-3); k.lastBob = by;
  k.body.position.y = by;
  k.body.rotation.z += (p.roll - k.body.rotation.z) * Math.min(1, dt * 8);
  k.scooter.rotation.z = k.body.rotation.z * 0.7;
  k.blob.visible = !k.seat;
  k.blob.scale.setScalar(0.55 * (1 - Math.min(0.4, by * 1.2)));
  // parpadeo y boca feliz
  k.blinkT -= dt; J.eyes.scale.y = k.blinkT < 0.12 ? 0.1 : 1; if (k.blinkT < 0) k.blinkT = rand(2, 5);
  if (k.happyT > 0) k.happyT -= dt;
  const happy = k.happyT > 0 || !!k.seat || (k.onScooter && speed > 4);
  J.open.visible = happy; J.smile.visible = !happy;
  // coletas con muelle: se mueven al correr, al columpiarse y en el patinete
  for (const ch of k.tails) {
    ch.segs.forEach((s, i) => {
      let tx = s.bx, tz = s.bz;
      if (i === 0) { tx += Math.min(speed, 7) * 0.08 + k.bobV * 0.06 + swingVel * 0.35 + (k.onScooter ? 0.12 : 0); tz += -k.turn * 0.1 + (speed > 0.4 ? Math.sin(k.t * 8 + ch.side) * 0.1 : 0); }
      else { const pv = ch.segs[i - 1]; tx += -pv.vx * 0.04; tz += -pv.vz * 0.04; }
      s.vx += ((tx - s.ax) * 80 - s.vx * 7) * dt; s.ax += s.vx * dt;
      s.vz += ((tz - s.az) * 80 - s.vz * 7) * dt; s.az += s.vz * dt;
      s.ax = clamp(s.ax, -1.2, 1.7); s.az = clamp(s.az, -1.2, 1.2);
      s.g.rotation.set(s.ax, 0, s.az);
    });
  }
  if (k.scooterPop > 0) { k.scooterPop = Math.max(0, k.scooterPop - dt * 4); k.scooter.scale.setScalar(1 + Math.sin(k.scooterPop * Math.PI) * 0.35); }
}

export const KIDS = [
  { girl: true, skin: 0xffdcc8, hair: 0xf3cf68, brow: 0xcf9f45, eyes: 0x3d7fd6, style: 'ponytail', tie: 0xff4f9a, bow: true, shirt: 0xff86b8, collar: 0xffffff, pants: 0x86c8f0, shoes: 0xff5a82, scooter: 0xff5fa2, scooterGrip: 0x9b5de5, fringe: [-0.075, -0.04, -0.005, 0.03, 0.065] },   // ALBA
  { girl: true, skin: 0xf0c4a2, hair: 0x6b3d1c, eyes: 0x6b4426, style: 'pigtails', tie: 0x3ec1d3, shirt: 0xffd447, collar: 0xffffff, dress: true, legs: 0xffffff, shoes: 0x7b5cff, scooter: 0x3ec1d3, scooterGrip: 0xffd23f },
  { girl: true, skin: 0x9a6443, hair: 0x241614, eyes: 0x3b2418, style: 'puffs', tie: 0xff9f1c, shirt: 0x2ec4b6, collar: 0xfff3b0, skirt: true, pants: 0xa66ef0, shoes: 0xffffff, scooter: 0x9b5de5, scooterGrip: 0x2ec4b6, fringe: [-0.06, -0.02, 0.02, 0.06] },
  { skin: 0xf9d4b8, hair: 0xc0602f, eyes: 0x3f8f4f, style: 'short', shirt: 0x4a8dff, collar: 0xffd447, pants: 0xe94b55, shoes: 0x3a3a44, scooter: 0xe63946, scooterGrip: 0x222222, fringe: [-0.06, -0.025, 0.01, 0.045] },
  { skin: 0xd09a6e, hair: 0x1c1616, eyes: 0x3b2418, style: 'cap', capColor: 0xe63946, shirt: 0xff9a2e, collar: 0xffffff, pants: 0x34375a, shoes: 0x06d6a0, scooter: 0x06d6a0, scooterGrip: 0x222222, pocket: 0xffd447 },
  { skin: 0xfbd9c0, hair: 0x93602f, eyes: 0x8a5a2b, style: 'messy', shirt: 0x8ed13a, stripe: 0xffffff, collar: 0x1d4e89, pants: 0x2160a8, shoes: 0xff595e, scooter: 0xffb703, scooterGrip: 0x1d4e89, fringe: [-0.05, -0.015, 0.02, 0.055] },
];
