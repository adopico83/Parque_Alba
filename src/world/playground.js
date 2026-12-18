// Juegos del parque infantil: dos columpios (3 + 2 asientos), tobogán y dos muelles.
import * as THREE from 'three';
import { scene } from '../core/engine.js';
import { AX, DIR, V, pgPlan, yawToPlan, addCol, addColWorld, rand } from './coords.js';
import { cloneModel, place, contactShadow, contactShadowWorld, BLOB_GEO, BLOB_MAT } from './builder.js';

export const swingSeats = [];
export const springRiders = [];

function makeSwingSet(u, w, n) {
  const spacing = 1.45, L = n * spacing + 0.6, H = 2.15;
  const set = cloneModel('swingset_' + n);
  const [px, py] = pgPlan(u, w);
  place(set, px, py, 0, AX);
  set.updateMatrixWorld(true);
  const fwd = new THREE.Vector3(Math.sin(AX), 0, Math.cos(AX));
  for (let i = 0; i < n; i++) {
    const sx = (i - (n - 1) / 2) * spacing;
    const world = new THREE.Vector3(sx, H - 0.08, 0).applyMatrix4(set.matrixWorld);
    const pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; pivot.position.copy(world); pivot.rotation.y = AX; scene.add(pivot);
    pivot.add(cloneModel('swing_seat'));
    const ground = new THREE.Vector3(world.x, 0, world.z);
    // sombra de contacto del asiento (se mueve con él)
    const blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT); blob.scale.set(0.8, 1, 0.5); blob.rotation.y = AX; blob.renderOrder = 1; scene.add(blob);
    swingSeats.push({ blob, pivot, ground, yaw: AX, fwd, approach: ground.clone().addScaledVector(fwd, 1.0), occupant: null, reserved: null, amp: 0, phase: rand(0, 6), lastSign: 0 });
    addColWorld(ground, 0.28);
  }
  for (const sx of [-L / 2, L / 2]) for (const sz of [-1, 1]) {
    const f = new THREE.Vector3(sx, 0, sz * 0.97).applyMatrix4(set.matrixWorld);
    addColWorld(f, 0.18); contactShadowWorld(f, 0.6);
  }
  contactShadow(px, py, L + 0.6, 2.4, AX);
}

export function buildPlayground() {
  makeSwingSet(-6, 2.2, 3);
  makeSwingSet(1.2, 3.6, 2);
  // tobogán
  {
    const sl = cloneModel('slide');
    const [sx, sy] = pgPlan(6.8, -2.0);
    const yaw = yawToPlan(-DIR.x, -DIR.y);
    place(sl, sx, sy, 0, yaw);
    sl.updateMatrixWorld(true);
    for (const z of [-1.0, 0, 0.9, 1.7, 2.5]) addColWorld(new THREE.Vector3(0, 0, z).applyMatrix4(sl.matrixWorld), z < 0 ? 0.45 : 0.62);
    const c = new THREE.Vector3(0, 0, 0.9).applyMatrix4(sl.matrixWorld);
    contactShadowWorld(c, 1.6, 4.4, yaw);
  }
  // muelles
  makeSpring(-0.8, -4.0, 'chick');
  makeSpring(3.4, -4.4, 'fish');
}

function makeSpring(u, w, kind) {
  const base = cloneModel('spring_' + kind);
  const top = base.getObjectByName('top');
  const [x, y] = pgPlan(u, w);
  base.position.copy(V(x, y, 0.05)); base.rotation.y = rand(0, 6.28); scene.add(base);
  const sr = { top, wob: 0, t: 0 };
  springRiders.push(sr);
  contactShadow(x, y, 1.0, 1.2, base.rotation.y);
  return addCol(x, y, 0.45, () => { if (sr.wob < 0.3) { sr.wob = 1; sr.onBoing?.(); } });
}

export function updatePlayground(dt, isAlba, sfx) {
  for (const s of swingSeats) {
    const target = s.occupant ? (isAlba(s.occupant) ? 0.62 : 0.5) : 0;
    s.amp += (target - s.amp) * Math.min(1, dt * (s.occupant ? 0.5 : 0.35));
    s.phase += dt * 2.45;
    s.pivot.rotation.x = -s.amp * Math.sin(s.phase);
    const off = Math.sin(s.pivot.rotation.x) * 1.6;
    s.blob.position.set(s.ground.x - s.fwd.x * off, 0.07, s.ground.z - s.fwd.z * off);
    const sign = Math.sign(Math.cos(s.phase));
    if (s.occupant && isAlba(s.occupant) && sign !== s.lastSign && sign > 0) sfx.swingPass();
    s.lastSign = sign;
  }
  for (const r of springRiders) {
    r.t += dt; r.wob = Math.max(0, r.wob - dt * 0.6);
    r.top.rotation.x = Math.sin(r.t * 9) * 0.3 * r.wob; r.top.rotation.z = Math.cos(r.t * 7) * 0.15 * r.wob;
  }
}
