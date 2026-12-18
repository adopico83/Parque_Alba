// Edificios de alrededor (Lekuona, bloques de viviendas, torres de Olibet) y el entorno:
// paseo arbolado y vías del tren al NE, avenida y río al S/SO, aparcamiento al NO, montes al fondo.
import * as THREE from 'three';
import { pbr, facadeMaterial } from '../core/materials.js';
import { TEX } from '../core/assets.js';
import { AX, DIR, NW, DEG, toPlan, nePt, neD, rand, pick } from './coords.js';
import { mesh, place, staticRoot, instance, contactShadow, cloneModel } from './builder.js';
import { strip, flatPoly } from './ground.js';

const roofUV = (g) => {
  g = g.toNonIndexed(); g.computeVertexNormals();
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const side = Math.abs(n.x) > Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k);
      uv[(i + k) * 2] = side ? z : x; uv[(i + k) * 2 + 1] = side ? x - y * Math.sign(n.x) * 1.2 : z - y * Math.sign(n.z) * 1.2;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};

export function building(cx, cy, w, d, floors, color, { roof = 'hip', angle = AX, set = 'facade', bay = 3.2 } = {}) {
  const h = floors * 3;
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    if (f === 2 || f === 3) { uv.setXY(i, 0.02, 0.02); continue; }
    const faceW = f < 2 ? d : w;
    uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(faceW / bay)), uv.getY(i) * floors);
  }
  const grp = new THREE.Group();
  const body = mesh(g, facadeMaterial(set, color), true, true); body.position.y = h / 2; grp.add(body);
  const trim = pbr('concrete', { color: 0xd8d2c6, uv: 1 });
  if (roof === 'hip') {
    let r = new THREE.ConeGeometry(1, 1, 4, 1, true); r.rotateY(Math.PI / 4);
    const sx = (w / 2 + 0.6) * Math.SQRT2, sy = Math.min(w, d) * 0.26, sz = (d / 2 + 0.6) * Math.SQRT2;
    r.scale(sx, sy, sz); r = roofUV(r);
    const rm = mesh(r, pbr('roof', { color: 0xffffff, uv: 1, normalScale: new THREE.Vector2(1.3, 1.3) }), true, true);
    rm.position.y = h + sy / 2 + 0.15; grp.add(rm);
    const eave = mesh(new THREE.BoxGeometry(w + 1.2, 0.22, d + 1.2), pbr('concrete', { color: 0xf2ede4, uv: 1 }), true); eave.position.y = h + 0.1; grp.add(eave);
  } else {
    const top = mesh(new THREE.BoxGeometry(w + 0.3, 0.6, d + 0.3), trim, true); top.position.y = h + 0.3; grp.add(top);
    const gravel = mesh(new THREE.BoxGeometry(w - 0.4, 0.05, d - 0.4), pbr('asphalt', { color: 0x9a958c, uv: 1 })); gravel.position.y = h + 0.52; grp.add(gravel);
  }
  // cornisas entre plantas y zócalo
  for (let f = 1; f < floors; f += Math.max(1, floors >> 1)) { const c = mesh(new THREE.BoxGeometry(w + 0.12, 0.12, d + 0.12), trim, false, true); c.position.y = f * 3; grp.add(c); }
  const plinth = mesh(new THREE.BoxGeometry(w + 0.08, 0.9, d + 0.08), pbr('concrete', { color: 0x9e988d, uv: 1 }), false, true); plinth.position.y = 0.45; grp.add(plinth);
  place(grp, cx, cy, 0, angle);
  return grp;
}

export function buildSurroundings(grass) {
  // OESTE: edificio Lekuona (antigua fábrica de ladrillo, hoy centro cultural)
  {
    const L = 51, Dd = 24, P0 = { x: -88, y: -10 };
    const cx = P0.x + DIR.x * L / 2 + NW.x * Dd / 2, cy = P0.y + DIR.y * L / 2 + NW.y * Dd / 2;
    building(cx, cy, L, Dd, 4, 0xffffff, { set: 'brick', bay: 4.2 });
    strip(P0.x - NW.x * 3, P0.y - NW.y * 3, P0.x + DIR.x * L - NW.x * 3, P0.y + DIR.y * L - NW.y * 3, 4, pbr('concrete', { color: 0xc4beb1, uv: 1 }), 0.015);
  }
  // NOROESTE: aparcamiento, edificio público y torres de Olibet
  {
    const pc = { x: -55, y: 50 };
    flatPoly([[-14, -9], [14, -9], [14, 9], [-14, 9]].map(([a, b]) => toPlan(pc, a, b)), pbr('asphalt', { color: 0x8a8c90, uv: 1 }), 0.015);
    const lineM = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7 });
    for (let i = -6; i <= 6; i++) for (const side of [-1, 1]) { const [x, y] = toPlan(pc, i * 2.4, side * 5.5); place(mesh(new THREE.BoxGeometry(0.1, 0.01, 5), lineM), x, y, 0.025, AX); }
    const carCols = [0xc62828, 0xf1f1ee, 0x1d3557, 0x9aa5b1, 0x2a9d8f, 0xe9c46a, 0x3d3d48, 0xffffff];
    for (const side of [-1, 1]) for (const i of [-5, -4, -2, -1, 1, 3, 4]) {
      if (Math.random() < 0.25) continue;
      const car = cloneModel('car');
      const col = new THREE.Color(pick(carCols));
      car.traverse((o) => { if (o.isMesh && o.material.userData.kind === 'carpaint') { o.material = o.material.clone(); o.material.color.copy(col); } });
      const [x, y] = toPlan(pc, i * 2.4 + 1.2, side * 5.5);
      place(car, x, y, 0, AX + (side > 0 ? 0 : Math.PI));
      contactShadow(x, y, 2.3, 4.6, AX);
    }
    building(-35, 54, 22, 13, 2, 0xf6e7c8, { bay: 3.4 });
    building(-82, 74, 17, 17, 15, 0xf0e6d6, { roof: 'flat', bay: 3.0 });
    building(-106, 92, 17, 17, 14, 0xf3ddc8, { roof: 'flat', bay: 3.0 });
    building(-72, 102, 17, 17, 15, 0xe9e3d6, { roof: 'flat', bay: 3.0 });
  }
  // NORDESTE: paseo con árboles grandes y, detrás, las vías del tren
  {
    const concrete = pbr('concrete', { color: 0xdcd5c6, uv: 1 }), soil = pbr('soil', { color: 0xc8d8b0, uv: 1 });
    const [a1, b1] = nePt(-60, 4), [a2, b2] = nePt(120, 4); strip(a1, b1, a2, b2, 6, concrete, 0.015);
    const [c1, d1] = nePt(-60, 10.5), [c2, d2] = nePt(120, 10.5); strip(c1, d1, c2, d2, 6, soil, 0.012);
    for (let t = -40; t <= 100; t += 7.5) { const [x, y] = nePt(t + rand(-1, 1), 6.2 + rand(-0.4, 0.4)); tree(x, y, rand(1.0, 1.2)); }
    for (let i = 0; i < 2600; i++) { const [x, y] = nePt(rand(-35, 95), rand(7.6, 13.3)); grass.blade(x, -y, rand(0.7, 1.2)); }
    for (let i = 0; i < 240; i++) { const [x, y] = nePt(rand(-35, 95), rand(7.8, 13.2)); grass.flower(x, -y); }
    const [e1, f1] = nePt(-200, 17.5), [e2, f2] = nePt(260, 17.5); strip(e1, f1, e2, f2, 9, pbr('asphalt', { color: 0x9a8f80, uv: 1 }), 0.02);
    const steel = pbr('metal', { color: 0x7a7a80, metalness: 0.9, roughness: 0.6 });
    const ang = Math.atan2(neD.y, neD.x);
    for (const off of [15.2, 16.7, 18.3, 19.8]) {
      const [x1, y1] = nePt(-200, off), [x2, y2] = nePt(260, off);
      place(mesh(new THREE.BoxGeometry(Math.hypot(x2 - x1, y2 - y1), 0.13, 0.08), steel, false, true), (x1 + x2) / 2, (y1 + y2) / 2, 0.09, ang);
    }
    const sleeper = new THREE.BoxGeometry(0.25, 0.07, 2.3), sm = pbr('concrete', { color: 0x8a8278, uv: 1 });
    for (let t = -120; t <= 200; t += 1.2) for (const off of [15.95, 19.05]) { const [x, y] = nePt(t, off); place(mesh(sleeper, sm, false, true), x, y, 0.035, ang); }
    const postG = new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), pm = pbr('metal', { color: 0x55605a, metalness: 0.5 });
    for (let t = -120; t <= 200; t += 3) { const [x, y] = nePt(t, 13.6); place(mesh(postG, pm), x, y, 0.6); }
    const [g1, h1] = nePt(-120, 13.6), [g2, h2] = nePt(200, 13.6);
    for (const hh of [0.5, 1.15]) place(mesh(new THREE.BoxGeometry(Math.hypot(g2 - g1, h2 - h1), 0.04, 0.04), pm), (g1 + g2) / 2, (h1 + h2) / 2, hh, Math.atan2(h2 - h1, g2 - g1));
  }
  // ESTE y SUR: bloques de viviendas de 3 a 8 plantas
  building(40, 5, 22, 12, 6, 0xf7e6cf);
  building(25, -15, 18, 12, 5, 0xf6dcae);
  building(8, -34, 18, 12, 8, 0xf8f3ea);
  building(-15, -36, 16, 12, 4, 0xf3cfc2);
  building(-33, -47, 18, 12, 3, 0xefd6a6);
  building(60, -10, 20, 12, 7, 0xeedfca);
  building(45, -32, 20, 12, 4, 0xf6ead9);
  building(24, -52, 22, 12, 6, 0xf1d8bc);
  building(-2, -60, 18, 12, 3, 0xf5e4d6);
  building(-22, -70, 18, 12, 5, 0xede2d0);
  building(66, 14, 18, 12, 6, 0xf4e6d2, { angle: AX + 0.05 });
  // SUROESTE: Ugarritza etorbidea; SUR: río Oiartzun con la pasarela
  {
    const ad = { x: Math.cos(-49 * DEG), y: Math.sin(-49 * DEG) };
    const A0 = { x: -70, y: -41 };
    const ap = (t, off) => [A0.x + ad.x * t - ad.y * off, A0.y + ad.y * t + ad.x * off];
    const [p1, q1] = ap(-80, 0), [p2, q2] = ap(76, 0); strip(p1, q1, p2, q2, 11, pbr('asphalt', { color: 0x8a8a8e, uv: 1 }), 0.016);
    const [r1, s1] = ap(-80, -1.5), [r2, s2] = ap(76, -1.5); strip(r1, s1, r2, s2, 2.6, pbr('asphalt', { color: 0xd46a5e, uv: 1 }), 0.022);
    const dash = new THREE.BoxGeometry(1.2, 0.01, 0.1), white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    for (let t = -70; t <= 72; t += 4) { const [x, y] = ap(t, -1.5); place(mesh(dash, white), x, y, 0.03, Math.atan2(ad.y, ad.x)); }
    const soil = pbr('soil', { color: 0xc8d8b0, uv: 1 });
    const [u1, v1] = ap(-80, -8), [u2, v2] = ap(70, -8); strip(u1, v1, u2, v2, 5, soil, 0.012);
    for (let i = 0; i < 1300; i++) { const [x, y] = ap(rand(-60, 65), rand(-10.2, -5.8)); grass.blade(x, -y, rand(0.7, 1.15)); }
    for (let i = 0; i < 120; i++) { const [x, y] = ap(rand(-60, 65), rand(-10, -6)); grass.flower(x, -y); }
    for (let t = -60; t <= 66; t += 8) for (const off of [4.8, -6.5]) { const [x, y] = ap(t + rand(-1, 1), off); tree(x, y, rand(0.8, 1.0)); }
    strip(-300, -112, 300, -112, 48, pbr('turf', { color: 0x9ccf7a, uv: 2 }), 0.011);
    const water = new THREE.MeshPhysicalMaterial({ color: 0x3f7f96, roughness: 0.08, metalness: 0.1, normalMap: WATER_N(), normalScale: new THREE.Vector2(0.5, 0.5), clearcoat: 1 });
    strip(-300, -112, 300, -112, 26, water, 0.03);
    const bridge = new THREE.Group();
    const deck = mesh(new THREE.BoxGeometry(3, 0.3, 32), pbr('concrete', { color: 0xd9d4c7, uv: 1 }), true, true); deck.position.y = 1.0; bridge.add(deck);
    const rail = pbr('metal', { color: 0x3d6f9e, metalness: 0.4 });
    for (const s of [-1, 1]) {
      const rl = mesh(new THREE.CylinderGeometry(0.04, 0.04, 32, 8), rail); rl.rotation.x = Math.PI / 2; rl.position.set(s * 1.45, 2.0, 0); bridge.add(rl);
      for (let z = -15; z <= 15; z += 2.5) { const p = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6), rail); p.position.set(s * 1.45, 1.5, z); bridge.add(p); }
    }
    place(bridge, -21, -112, 0, 0);
    building(-70, -70, 18, 12, 4, 0xf6e4c8);
    building(-95, -45, 18, 12, 5, 0xf3ead9);
  }
  // Montes verdes de Gipuzkoa en el horizonte
  {
    const hm = [pbr('turf', { color: 0x6f9e5a, uv: 0.02, roughness: 1 }), pbr('soil', { color: 0x8fbf76, uv: 0.02 }), pbr('turf', { color: 0x5f8f55, uv: 0.02 })];
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2 + rand(-0.08, 0.08), r = rand(340, 440);
      const h = mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), hm[i % 3]);
      h.scale.set(rand(70, 120), rand(38, 80), rand(60, 100));
      h.position.set(Math.cos(a) * r, -2, Math.sin(a) * r); staticRoot.add(h);
    }
  }
}

let waterN = null;
function WATER_N() { if (!waterN) { waterN = TEX.water_normal.clone(); waterN.repeat.set(0.15, 0.15); waterN.needsUpdate = true; } return waterN; }

export const trees = [];
export function tree(x, y, s = 1) {
  const name = Math.random() < 0.5 ? 'tree_a' : 'tree_b';
  instance(name, x, y, rand(0, 6.28), s);
  contactShadow(x, y, 3.2 * s);
  trees.push([x, y, s]);
}
