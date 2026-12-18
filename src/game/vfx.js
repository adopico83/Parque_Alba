// Efectos: chispitas brillantes, corazones, confeti y la estela luminosa del patinete.
import * as THREE from 'three';
import { scene } from '../core/engine.js';
import { U } from '../core/materials.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const canvasTex = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const SPARK = canvasTex((c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 14); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(32, 2); c.quadraticCurveTo(35, 29, 62, 32); c.quadraticCurveTo(35, 35, 32, 62); c.quadraticCurveTo(29, 35, 2, 32); c.quadraticCurveTo(29, 29, 32, 2); c.fill();
});
const HEART = canvasTex((c) => {
  c.fillStyle = '#ff4f8b'; c.strokeStyle = '#fff'; c.lineWidth = 5;
  c.beginPath(); c.moveTo(32, 54); c.bezierCurveTo(4, 34, 6, 10, 22, 10); c.bezierCurveTo(28, 10, 32, 16, 32, 20);
  c.bezierCurveTo(32, 16, 36, 10, 42, 10); c.bezierCurveTo(58, 10, 60, 34, 32, 54); c.closePath(); c.stroke(); c.fill();
  c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(20, 20, 5, 3, -0.6, 0, Math.PI * 2); c.fill();
});

// ---- chispitas (un único sistema de puntos)
const SPK_N = 420;
const spk = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPK_N * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPK_N * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.24, map: SPARK, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts);
  const ps = []; for (let i = 0; i < SPK_N; i++) ps.push({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), life: 0, max: 1, c: new THREE.Color() });
  return { g, ps, i: 0 };
})();
const SPK_COLS = [0xfff3a0, 0xffc2e0, 0xb8f0ff, 0xffffff, 0xd6c2ff].map((c) => new THREE.Color(c));
const tO = new THREE.Vector3(), tR = new THREE.Vector3();
export function sparkle(pos, n, spread = 0.6, up = 2.5, life = 0.9) {
  const o = tO.copy(pos);
  for (let i = 0; i < n; i++) {
    const s = spk.ps[spk.i]; spk.i = (spk.i + 1) % SPK_N;
    s.p.copy(o).add(tR.set(rand(-spread, spread), rand(-0.1, spread), rand(-spread, spread)));
    s.v.set(rand(-1, 1) * up * 0.5, rand(0.3, 1) * up, rand(-1, 1) * up * 0.5); s.life = s.max = life * rand(0.7, 1.2); s.c.copy(pick(SPK_COLS));
  }
}

// ---- corazones
const hearts = [];
for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: HEART, transparent: true, depthWrite: false })); s.visible = false; scene.add(s); hearts.push({ s, life: 0, v: new THREE.Vector3(), w: 0, size: 0.4 }); }
let heartI = 0;
export function heart(pos, size = 0.42) {
  const h = hearts[heartI]; heartI = (heartI + 1) % hearts.length;
  h.s.position.set(pos.x + rand(-0.25, 0.25), pos.y, pos.z + rand(-0.25, 0.25)); h.v.set(rand(-0.3, 0.3), rand(0.8, 1.3), rand(-0.3, 0.3)); h.life = 1.4; h.w = rand(0, 6); h.size = size; h.s.visible = true;
}

// ---- confeti
const CONF = 160;
const confMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.012), new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide }), CONF);
confMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); confMesh.frustumCulled = false; scene.add(confMesh);
const conf = [], confCols = [0xff5fa2, 0xffd60a, 0x3a86ff, 0x8ac926, 0xff8c1a, 0x9b5de5, 0x2ec4b6].map((c) => new THREE.Color(c));
const dummy = new THREE.Object3D();
for (let i = 0; i < CONF; i++) { conf.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, r: new THREE.Euler() }); confMesh.setColorAt(i, pick(confCols)); dummy.scale.setScalar(0); dummy.updateMatrix(); confMesh.setMatrixAt(i, dummy.matrix); }
let confIdx = 0;
export function burst(pos, n = 40) {
  for (let i = 0; i < n; i++) {
    const c = conf[confIdx]; confIdx = (confIdx + 1) % CONF;
    c.p.copy(pos); c.v.set(rand(-2.5, 2.5), rand(2.5, 5.5), rand(-2.5, 2.5)); c.life = rand(1.0, 1.6); c.r.set(rand(0, 6), rand(0, 6), rand(0, 6));
  }
}

// ---- estela del patinete
const TRAIL_N = 28;
const trail = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 6), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 6), 3).setUsage(THREE.DynamicDrawUsage));
  const idx = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  m.frustumCulled = false; m.visible = false; scene.add(m);
  return { g, m, pts: [], acc: 0, power: 0 };
})();
const tc = new THREE.Color();
export function updateTrail(dt, active, pos, yaw) {
  trail.power += ((active ? 1 : 0) - trail.power) * Math.min(1, dt * 4);
  trail.acc += dt;
  if (trail.acc > 0.025) {
    trail.acc = 0;
    trail.pts.unshift({ p: new THREE.Vector3(pos.x - Math.sin(yaw) * 0.32, 0.14, pos.z - Math.cos(yaw) * 0.32), side: new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)) });
    if (trail.pts.length > TRAIL_N) trail.pts.pop();
  }
  const pa = trail.g.attributes.position.array, ca = trail.g.attributes.color.array;
  for (let i = 0; i < TRAIL_N; i++) {
    const q = trail.pts[Math.min(i, trail.pts.length - 1)];
    const f = 1 - i / (TRAIL_N - 1), w = 0.05 + 0.13 * f;
    pa.set([q.p.x + q.side.x * w, q.p.y + 0.06 * f, q.p.z + q.side.z * w, q.p.x - q.side.x * w, q.p.y, q.p.z - q.side.z * w], i * 6);
    tc.setHSL((U.time.value * 0.15 + i / TRAIL_N * 0.6) % 1, 0.9, 0.62).multiplyScalar(f * f * 1.8 * trail.power);
    ca.set([tc.r, tc.g, tc.b, tc.r, tc.g, tc.b], i * 6);
  }
  trail.g.attributes.position.needsUpdate = true; trail.g.attributes.color.needsUpdate = true;
  trail.m.visible = trail.power > 0.01;
}

export function updateVFX(dt) {
  const pa = spk.g.attributes.position.array, ca = spk.g.attributes.color.array;
  for (let i = 0; i < SPK_N; i++) {
    const s = spk.ps[i];
    if (s.life > 0) { s.life -= dt; s.v.y -= 2.5 * dt; s.v.multiplyScalar(1 - dt * 1.5); s.p.addScaledVector(s.v, dt); }
    const a = s.life > 0 ? Math.sin(Math.min(1, s.life / s.max) * Math.PI) * 3 * (0.7 + 0.3 * Math.sin(s.life * 30)) : 0;
    pa[i * 3] = s.p.x; pa[i * 3 + 1] = s.life > 0 ? s.p.y : -50; pa[i * 3 + 2] = s.p.z;
    ca[i * 3] = s.c.r * a; ca[i * 3 + 1] = s.c.g * a; ca[i * 3 + 2] = s.c.b * a;
  }
  spk.g.attributes.position.needsUpdate = true; spk.g.attributes.color.needsUpdate = true;
  for (const h of hearts) {
    if (h.life <= 0) continue;
    h.life -= dt; h.w += dt * 6; h.s.position.addScaledVector(h.v, dt); h.s.position.x += Math.sin(h.w) * dt * 0.4;
    const p = 1 - h.life / 1.4; h.s.scale.setScalar(h.size * Math.min(1, p * 6) * (1 + Math.sin(h.w * 1.5) * 0.08));
    h.s.material.opacity = Math.min(1, h.life * 1.6); if (h.life <= 0) h.s.visible = false;
  }
  for (let i = 0; i < CONF; i++) {
    const c = conf[i];
    if (c.life > 0) {
      c.life -= dt; c.v.y -= 9 * dt; c.v.multiplyScalar(1 - dt * 1.2); c.p.addScaledVector(c.v, dt);
      if (c.p.y < 0.06) { c.p.y = 0.06; c.v.set(0, 0, 0); }
      c.r.x += dt * 8; c.r.y += dt * 6;
      dummy.position.copy(c.p); dummy.rotation.copy(c.r); dummy.scale.setScalar(Math.min(1, c.life * 2) * 1.5);
    } else dummy.scale.setScalar(0);
    dummy.updateMatrix(); confMesh.setMatrixAt(i, dummy.matrix);
  }
  confMesh.instanceMatrix.needsUpdate = true;
}
