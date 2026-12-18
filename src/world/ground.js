// Suelos: acera alrededor, losas de la plaza, pista de césped artificial y caucho del parque infantil.
import * as THREE from 'three';
import { pbr } from '../core/materials.js';
import { TEX } from '../core/assets.js';
import { renderer } from '../core/engine.js';
import { PLAZA_PLAN, DIR, NW, PISTA_C, PL, PW, PG, PGA, PGB, toPlan, addCol } from './coords.js';
import { staticRoot, mesh, place } from './builder.js';

// UV en metros según los ejes de la plaza (así las losas siguen la orientación real)
function plazaUV(g) {
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, x * DIR.x + y * DIR.y, x * NW.x + y * NW.y); }
}
export function flatPoly(planPts, mat, h) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(planPts.map(([x, y]) => new THREE.Vector2(x, y))));
  plazaUV(g); g.rotateX(-Math.PI / 2); g.translate(0, h, 0);
  const m = mesh(g, mat, false, true); staticRoot.add(m); return m;
}
export function strip(x1, y1, x2, y2, width, mat, h) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L * width / 2, ny = dx / L * width / 2;
  return flatPoly([[x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x2 - nx, y2 - ny], [x2 + nx, y2 + ny]], mat, h);
}

const canvas = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
};

export function buildGround(grass) {
  // acera / calles alrededor (hormigón claro), un poco más baja para no pelearse con la plaza
  {
    const g = new THREE.PlaneGeometry(1400, 1400, 28, 28); g.rotateX(-Math.PI / 2); g.translate(0, -0.06, 0);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    const m = pbr('concrete', { color: 0xd6d2ca, uv: 1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    staticRoot.add(mesh(g, m, false, true));
  }
  // plaza: losas de piedra gris claro con juntas y franjas
  {
    flatPoly(PLAZA_PLAN, pbr('plaza', { color: 0xffffff, uv: 1, normalScale: new THREE.Vector2(1.2, 1.2) }), 0.02);
    const pts = PLAZA_PLAN.concat([PLAZA_PLAN[0]]);
    const curb = pbr('concrete', { color: 0xbab5ab, uv: 1 });
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], L = Math.hypot(x2 - x1, y2 - y1);
      const g = new THREE.BoxGeometry(L, 0.14, 0.28);
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * L);
      place(mesh(g, curb, false, true), (x1 + x2) / 2, (y1 + y2) / 2, 0.05, Math.atan2(y2 - y1, x2 - x1));
    }
  }
  buildPista(grass);
  buildPlaygroundSurface();
}

/* ---------------- Pista deportiva: césped artificial + líneas blancas + porterías con canasta */
function buildPista(grass) {
  const k = 1.3;
  const pts = [[-PL + k, -PW], [PL - k, -PW], [PL, -PW + k], [PL, PW - k], [PL - k, PW], [-PL + k, PW], [-PL, PW - k], [-PL, -PW + k]];
  const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  // UV en metros para el césped
  { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i)); }
  place(mesh(g, pbr('turf', { color: 0xffffff, uv: 1, normalScale: new THREE.Vector2(1.3, 1.3) }), false, true), PISTA_C.x, PISTA_C.y, 0.045, AXr());
  // franjas de segado (dos verdes) y líneas: una capa transparente pintada encima
  const S = 1024 / (2 * PL);
  const lines = canvas(1024, Math.round(2 * PW * S), (c, w, h) => {
    const X = (a) => (a + PL) * S, Y = (b) => (PW - b) * S;
    for (let a = -PL; a < PL; a += 3) if (Math.round((a + PL) / 3) % 2) { c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(X(a), 0, 3 * S, h); }
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.1 * S; c.fillStyle = '#ffffff';
    const L = 12.6, W = 7.0;
    c.strokeRect(X(-L), Y(W), 2 * L * S, 2 * W * S);
    c.beginPath(); c.moveTo(X(0), Y(W)); c.lineTo(X(0), Y(-W)); c.stroke();
    c.beginPath(); c.arc(X(0), Y(0), 3 * S, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(X(0), Y(0), 0.15 * S, 0, Math.PI * 2); c.fill();
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(X(s * L), Y(0.8), 5 * S, s < 0 ? -Math.PI / 2 : Math.PI, s < 0 ? 0 : -Math.PI / 2);
      c.lineTo(X(s * L) - s * 5 * S, Y(-0.8));
      c.arc(X(s * L), Y(-0.8), 5 * S, s < 0 ? 0 : Math.PI, Math.PI / 2, s > 0); c.stroke();
      c.beginPath(); c.arc(X(s * (L - 6)), Y(0), 0.13 * S, 0, Math.PI * 2); c.fill();
      c.strokeRect(s < 0 ? X(-L) : X(L - 4.5), Y(2.5), 4.5 * S, 5 * S);
    }
  });
  const lg = new THREE.ShapeGeometry(shape);
  { const p = lg.attributes.position, uv = lg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + PL) / (2 * PL), (p.getY(i) + PW) / (2 * PW)); }
  lg.rotateX(-Math.PI / 2);
  const lm = mesh(lg, new THREE.MeshStandardMaterial({ map: lines, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), false, true);
  lm.renderOrder = 1;
  place(lm, PISTA_C.x, PISTA_C.y, 0.05, AXr());
  // briznas de hierba en los bordes de la pista
  for (let i = 0; i < 1500; i++) {
    const side = Math.floor(Math.random() * 4), inset = Math.pow(Math.random(), 2) * 0.4;
    let a, b;
    if (side < 2) { a = -PL + k + Math.random() * (2 * PL - 2 * k); b = (side ? 1 : -1) * (PW - inset); } else { b = -PW + k + Math.random() * (2 * PW - 2 * k); a = (side === 2 ? 1 : -1) * (PL - inset); }
    const [x, y] = toPlan(PISTA_C, a, b); grass.blade(x, -y, 0.4 + Math.random() * 0.35);
  }
  // colisiones de porterías y canastas
  for (const s of [-1, 1]) {
    for (const b of [-1.5, 1.5]) { const [px, py] = toPlan(PISTA_C, s * 12.6, b); addCol(px, py, 0.2); }
    const [bx, by] = toPlan(PISTA_C, s * 14.1, 0); addCol(bx, by, 0.25);
    for (const b of [-0.75, 0, 0.75]) { const [px, py] = toPlan(PISTA_C, s * 13.4, b); addCol(px, py, 0.35); }
  }
}
function AXr() { return Math.atan2(DIR.y, DIR.x); }

/* ---------------- Parque infantil: caucho granulado en tres tonos pastel con bordes limpios */
function buildPlaygroundSurface() {
  const zones = canvas(1536, 1024, (c, w, h) => {
    const X = (u) => (u + PGA) / (2 * PGA) * w, Y = (v) => (PGB - v) / (2 * PGB) * h;
    const blueP = new Path2D(); blueP.moveTo(0, 0); blueP.lineTo(X(0.5), 0); blueP.bezierCurveTo(X(-1.8), Y(4), X(1.2), Y(-3), X(-0.8), h); blueP.lineTo(0, h); blueP.closePath();
    const greenP = new Path2D(); greenP.moveTo(X(4.5), 0); greenP.bezierCurveTo(X(5.8), Y(3), X(6.5), Y(-0.5), X(8.5), Y(-1.8)); greenP.lineTo(w, Y(-1.2)); greenP.lineTo(w, 0); greenP.closePath();
    const zone = (path, base, grains) => {
      c.save(); if (path) c.clip(path);
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 70000; i++) { c.fillStyle = grains[(Math.random() * grains.length) | 0]; c.globalAlpha = 0.35 + Math.random() * 0.45; const r = 0.8 + Math.random() * 1.4; c.fillRect(Math.random() * w, Math.random() * h, r, r); }
      c.globalAlpha = 1; c.restore();
    };
    zone(null, '#eea08e', ['#f6b4a4', '#e08a78', '#ffcdbf', '#d27a69']);     // rosa salmón
    zone(blueP, '#98cdea', ['#b4dcf3', '#7fbcde', '#d2ecfa', '#6faed3']);    // azul claro
    zone(greenP, '#a3c59a', ['#b8d5af', '#8bb282', '#cfe3c8', '#7ba474']);   // verde salvia
    c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = 7;
    for (const p of [blueP, greenP]) c.stroke(p);
  });
  const s = new THREE.Shape(); s.absellipse(0, 0, PGA, PGB, 0, Math.PI * 2, false, 0);
  const g = new THREE.ShapeGeometry(s, 64);
  const uv = g.attributes.uv, pos = g.attributes.position, uv1 = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv.setXY(i, (pos.getX(i) + PGA) / (2 * PGA), (pos.getY(i) + PGB) / (2 * PGB)); uv1[i * 2] = pos.getX(i); uv1[i * 2 + 1] = pos.getY(i); }
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  g.rotateX(-Math.PI / 2);
  // color de las zonas en UV 0 (sin repetir) y relieve/rugosidad del granulado en UV 1 (repetido cada metro)
  const nm = TEX.rubber.normalMap.clone(); nm.channel = 1; nm.needsUpdate = true;
  const rm = TEX.rubber.roughnessMap.clone(); rm.channel = 1; rm.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ map: zones, normalMap: nm, roughnessMap: rm, roughness: 1, normalScale: new THREE.Vector2(1.3, 1.3) });
  place(mesh(g, mat, false, true), PG.x, PG.y, 0.05, AXr());
  const ring = new THREE.Shape(); ring.absellipse(0, 0, PGA + 0.25, PGB + 0.25, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path(); hole.absellipse(0, 0, PGA, PGB, 0, Math.PI * 2, true, 0); ring.holes.push(hole);
  const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 64 });
  rg.rotateX(-Math.PI / 2);
  { const p = rg.attributes.position, u = rg.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) + p.getY(i), p.getZ(i)); }
  place(mesh(rg, pbr('concrete', { color: 0xeeeae2, uv: 1 }), false, true), PG.x, PG.y, 0, AXr());
}
