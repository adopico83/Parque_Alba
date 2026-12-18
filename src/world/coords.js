// Plano real de Gernika plaza (Errenteria). Coordenadas del plano: x = Este, y = Norte (metros).
// En Three.js: (x, altura, -y). El eje largo de la plaza va de SO a NE (51° desde el Este).
import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const AX = 51 * DEG;
export const DIR = { x: Math.cos(AX), y: Math.sin(AX) };   // eje largo (hacia el NE)
export const NW = { x: -Math.sin(AX), y: Math.cos(AX) };   // eje corto (hacia el NO)
export const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
export const yawToPlan = (dx, dy) => Math.atan2(dx, -dy);
export const toPlan = (c, a, b) => [c.x + a * DIR.x + b * NW.x, c.y + a * DIR.y + b * NW.y];

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angDiff = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
export const lerpAngle = (a, b, t) => a + angDiff(a, b) * t;

// Contorno de la plaza (zona por la que se puede andar)
export const PLAZA_PLAN = [[-69, -15], [-44, 16], [-48, 19], [-41, 28], [-38, 27], [-36, 29], [-14, 55], [-7, 55], [9, 42], [16, 32], [28, 25], [31, 22], [19, 8], [24, 4], [17, -4], [14, -9], [10, -5], [1, -15], [6, -19], [-2, -27], [-10, -23], [-27, -9], [-47, -30], [-53, -32], [-57, -27], [-67, -16]];
const PLAZA = PLAZA_PLAN.map(([x, y]) => [x, -y]);

// Zonas principales
export const PISTA_C = { x: 1.25, y: 7.5 }, PL = 13.5, PW = 7.8;       // pista deportiva 27 x 15,6 m
export const PG = { x: -48, y: -13 }, PGA = 12, PGB = 8;                 // parque infantil (óvalo)
export const pgPlan = (u, w) => toPlan(PG, u, w);
// Paseo del nordeste (árboles y vías del tren)
export const NE1 = { x: -14, y: 55 }, NE2 = { x: 31, y: 22 };
export const neD = (() => { const d = { x: NE2.x - NE1.x, y: NE2.y - NE1.y }, l = Math.hypot(d.x, d.y); return { x: d.x / l, y: d.y / l }; })();
export const neN = { x: -neD.y, y: neD.x };
export const nePt = (t, off) => [NE1.x + neD.x * t + neN.x * off, NE1.y + neD.y * t + neN.y * off];

export function inPoly(px, pz, poly = PLAZA) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// Colisiones: círculos (mobiliario) + el borde de la plaza. Movimiento que «resbala» por los obstáculos.
export const colliders = [];
export function addCol(x, y, r, onHit) { const c = { x, z: -y, r, onHit }; colliders.push(c); return c; }
export function addColWorld(v, r, onHit) { const c = { x: v.x, z: v.z, r, onHit }; colliders.push(c); return c; }
export function blockedAt(x, z, r) {
  if (!inPoly(x, z) || !inPoly(x + r, z) || !inPoly(x - r, z) || !inPoly(x, z + r) || !inPoly(x, z - r)) return { edge: true };
  for (const c of colliders) { const dx = x - c.x, dz = z - c.z, rr = r + c.r; if (dx * dx + dz * dz < rr * rr) return c; }
  return null;
}
export function moveEntity(p, dx, dz, r) {
  const hit = blockedAt(p.x + dx, p.z + dz, r);
  if (!hit) { p.x += dx; p.z += dz; return { moved: true }; }
  if (!blockedAt(p.x + dx, p.z, r)) { p.x += dx; return { moved: true, hit, slid: true }; }
  if (!blockedAt(p.x, p.z + dz, r)) { p.z += dz; return { moved: true, hit, slid: true }; }
  return { moved: false, hit };
}
export function randomPlazaPoint(margin = 0.8, near = null, radius = 20) {
  for (let i = 0; i < 200; i++) {
    let x, z;
    if (near) { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * radius; x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; }
    else { x = rand(-70, 32); z = -rand(-33, 56); }
    if (!blockedAt(x, z, margin)) return new THREE.Vector3(x, 0, z);
  }
  return new THREE.Vector3(-36, 0, 14);
}
