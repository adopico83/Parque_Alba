// El parque de Alba: arranque, lógica del juego y bucle principal.
import * as THREE from 'three';
import { renderer, scene, camera, sun, params, isTouch, Q, applyQuality, render, watchPerf } from './core/engine.js';
import { loadAll } from './core/assets.js';
import { U } from './core/materials.js';
import { V, rand, pick, clamp, lerpAngle, moveEntity, blockedAt, randomPlazaPoint, nePt, neD } from './world/coords.js';
import { bakeStatic, buildInstances, buildContactShadows } from './world/builder.js';
import { buildGround } from './world/ground.js';
import { buildPlayground, updatePlayground, swingSeats, springRiders } from './world/playground.js';
import { buildFurniture, lamps } from './world/furniture.js';
import { buildSurroundings } from './world/buildings.js';
import { createGrass } from './world/grass.js';
import { tod } from './world/daycycle.js';
import { makeKid, animateKid, setScooter, KIDS } from './kids/kid.js';
import { initAudio, SFX, suspendAudio } from './game/audio.js';
import { sparkle, heart, burst, updateTrail, updateVFX } from './game/vfx.js';
import { readInput, onAction, enableInput, buttons, pad } from './game/input.js';

const loadingBar = document.getElementById('bar');
const tmpV = new THREE.Vector3();
let started = false, ready = false;

async function boot() {
  applyQuality();
  await loadAll((f) => { loadingBar.style.width = Math.round(f * 100) + '%'; });
  buildWorld();
  ready = true;
  document.getElementById('start').classList.add('ready');
  requestAnimationFrame(frame);
}

/* ============================ MUNDO ============================ */
const grass = createGrass();
let kids, alba, friends, F, A, stars, train;
function buildWorld() {
  buildGround(grass);
  buildPlayground();
  buildFurniture(grass);
  buildSurroundings(grass);
  grass.build();
  buildInstances();
  buildContactShadows();
  bakeStatic();
  for (const r of springRiders) r.onBoing = () => SFX.boing();
  tod.init(params.has('t') ? (+params.get('t') % 3) : 0, lamps);
  buttons.time.dataset.t = tod.idx;
  buildStars();
  buildTrain();
  // niños
  kids = KIDS.map((o) => { const k = makeKid(o); scene.add(k.root); return k; });
  alba = kids[0]; friends = kids.slice(1);
  A = { pos: alba.root.position, yaw: -Math.PI / 2, speed: 0, auto: null, stuck: 0, bumpCd: 0, offT: 0 };
  alba.root.position.copy(V(-36, -14)); alba.root.rotation.y = A.yaw; alba.prevYaw = A.yaw;
  camYaw = A.yaw;
  F = friends.map((k, i) => ({ k, i, mode: 'run', target: null, timer: rand(3, 9), speed: 0, greetCd: rand(0, 3), pause: 0, stuck: 0, seat: null, prev: null, pitch: [1.0, 1.15, 0.85, 0.95, 1.25][i], sparkT: 0 }));
  const startSpots = [[-40, -6], [-30, -18], [-20, 5], [-44, -20], [-28, 10]];
  F.forEach((f, i) => { f.k.root.position.copy(V(...startSpots[i])); f.k.root.rotation.y = rand(0, 6.28); f.k.prevYaw = f.k.root.rotation.y; chooseActivity(f, i === 1 ? 'swing' : i === 3 ? 'scooter' : null, true); });
  updateCamera(0, true);
  // solo para pruebas automáticas (no envía nada a ningún sitio)
  window.__parque = { renderer, A, alba, F, swingSeats, stars, start, toggleScooter, toggleSwing, cycleTime, tod, Q, get camYaw() { return camYaw; }, set camYaw(v) { camYaw = v; } };
}

/* ============================ COLUMPIOS ============================ */
const SEAT_Y = -1.94;
function sitOn(k, seat) {
  seat.occupant = k; seat.reserved = null; k.seat = seat;
  if (k.onScooter) setScooter(k, false);
  seat.pivot.add(k.root);
  k.root.position.set(0, SEAT_Y, -0.03); k.root.rotation.set(0, 0, 0);
  seat.amp = Math.max(seat.amp, 0.1);
}
function leaveSeat(k) {
  const seat = k.seat; if (!seat) return;
  seat.occupant = null; k.seat = null;
  scene.add(k.root);
  k.root.position.copy(seat.ground).addScaledVector(seat.fwd, 1.0); k.root.position.y = 0;
  k.root.rotation.set(0, seat.yaw, 0); k.prevYaw = seat.yaw;
  if (blockedAt(k.root.position.x, k.root.position.z, 0.3)) k.root.position.copy(randomPlazaPoint(0.5, k.root.position, 3));
}
const freeSeats = () => swingSeats.filter((s) => !s.occupant && !s.reserved);

/* ============================ AMIGOS ============================ */
function chooseActivity(f, forced = null, instant = false) {
  if (f.k.seat) leaveSeat(f.k);
  if (f.seat && f.seat.reserved === f) f.seat.reserved = null;
  f.seat = null;
  const swinging = F.filter((o) => o !== f && (o.mode === 'swing' || o.mode === 'toSwing')).length;
  let opts = ['run', 'run', 'scooter', 'scooter', 'swing'];
  if (swinging >= 2) opts = opts.filter((m) => m !== 'swing');
  if (f.prev) opts = opts.filter((m) => m !== f.prev);
  let mode = forced || pick(opts.length ? opts : ['run']);
  if (mode === 'swing') {
    const free = freeSeats();
    if (!free.length) mode = 'run';
    else {
      const me = f.k.root.position;
      free.sort((a, b) => a.approach.distanceTo(me) - b.approach.distanceTo(me));
      f.seat = free[0]; f.seat.reserved = f;
      if (instant) { sitOn(f.k, f.seat); f.mode = 'swing'; f.timer = rand(10, 18); f.prev = 'swing'; return; }
      mode = 'toSwing';
    }
  }
  f.mode = mode; f.prev = mode === 'toSwing' ? 'swing' : mode;
  setScooter(f.k, mode === 'scooter');
  f.timer = mode === 'toSwing' ? 25 : rand(9, 18);
  f.target = null; f.stuck = 0;
}
function friendTarget(f) {
  const nearAlba = Math.random() < 0.55;
  return randomPlazaPoint(0.6, nearAlba ? A.pos : f.k.root.position, nearAlba ? 16 : 28);
}
function updateFriends(dt) {
  for (const f of F) {
    const k = f.k, p = k.root.position;
    f.timer -= dt; f.greetCd -= dt;
    k.root.getWorldPosition(tmpV);
    const dA = Math.hypot(tmpV.x - A.pos.x, tmpV.z - A.pos.z);
    if (dA < 2.3 && f.greetCd <= 0) {   // saludo al acercarse Alba: mano o saltito + sonido alegre
      f.greetCd = 7; k.happyT = 1.6; alba.happyT = 1.2;
      const r = Math.random();
      if (r < 0.75 || k.seat) k.waveT = 1.3;
      if (r > 0.45 && !k.seat) k.jumpT = 0.55;
      const hp = tmpV.clone().setY(tmpV.y + 1.3);
      heart(hp, 0.5); heart(hp, 0.35); heart(hp, 0.3); sparkle(hp, 22, 0.5, 2.2);
      SFX.greet(f.pitch);
      if (!k.seat) f.pause = 1.2;
    }
    const swingVel = k.seat ? k.seat.amp * Math.cos(k.seat.phase) * 2.45 : 0;
    if (f.mode === 'swing') { if (f.timer <= 0) chooseActivity(f); animateKid(k, dt, 0, swingVel, k.seat?.phase ?? 0); continue; }
    if (f.pause > 0) {
      f.pause -= dt; f.speed = 0;
      k.root.rotation.y = lerpAngle(k.root.rotation.y, Math.atan2(A.pos.x - p.x, A.pos.z - p.z), Math.min(1, dt * 8));
      animateKid(k, dt, 0); continue;
    }
    if (f.timer <= 0 && f.mode !== 'toSwing') chooseActivity(f);
    if (f.mode === 'toSwing') {
      const s = f.seat;
      if (!s || s.occupant || (s.reserved && s.reserved !== f)) { chooseActivity(f, 'run'); continue; }
      f.target = s.approach;
      const d = Math.hypot(s.approach.x - p.x, s.approach.z - p.z);
      if (d < 0.4 || f.stuck > 1.5 || f.timer <= 0) { sitOn(k, s); f.mode = 'swing'; f.timer = rand(10, 18); animateKid(k, dt, 0); continue; }
    }
    if (!f.target) f.target = friendTarget(f);
    const dx = f.target.x - p.x, dz = f.target.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.5 && f.mode !== 'toSwing') { f.target = friendTarget(f); if (f.mode === 'run' && Math.random() < 0.3) k.jumpT = 0.55; }
    const want = f.mode === 'scooter' ? 5.2 : f.mode === 'run' ? rand(3.4, 4.2) : 3.0;
    f.speed += (want - f.speed) * Math.min(1, dt * 4);
    k.root.rotation.y = lerpAngle(k.root.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * (f.mode === 'scooter' ? 4 : 8)));
    const yaw = k.root.rotation.y;
    const r = moveEntity(p, Math.sin(yaw) * f.speed * dt, Math.cos(yaw) * f.speed * dt, 0.3);
    if (!r.moved || r.slid) { f.stuck += dt; if (f.stuck > 0.5 && f.mode !== 'toSwing') { f.target = friendTarget(f); f.stuck = 0; } }
    else if (f.mode !== 'toSwing') f.stuck = 0;
    if (f.mode === 'scooter' && f.speed > 4 && (f.sparkT -= dt) < 0) { f.sparkT = 0.12; sparkle(tmpV.set(p.x - Math.sin(yaw) * 0.3, 0.15, p.z - Math.cos(yaw) * 0.3), 1, 0.08, 0.6, 0.6); }
    animateKid(k, dt, r.moved ? f.speed : 0);
  }
}

/* ============================ ALBA ============================ */
function toggleScooter() {
  if (alba.seat) leaveSeat(alba);
  A.auto = null;
  setScooter(alba, !alba.onScooter);
  alba.onScooter ? SFX.scooterOn() : SFX.scooterOff();
  burst(tmpV.copy(A.pos).setY(0.3), 12); sparkle(tmpV.copy(A.pos).setY(0.3), 18, 0.4, 2);
}
function toggleSwing() {
  if (alba.seat) { leaveSeat(alba); A.yaw = alba.root.rotation.y; SFX.pop(); return; }
  if (A.auto) { A.auto.reserved = null; A.auto = null; return; }
  if (alba.onScooter) setScooter(alba, false);
  let seats = freeSeats();
  if (!seats.length) {   // todos ocupados: un amigo le deja su columpio a Alba
    const taken = swingSeats.filter((s) => s.occupant && s.occupant !== alba);
    taken.sort((a, b) => a.ground.distanceTo(A.pos) - b.ground.distanceTo(A.pos));
    const f = F.find((o) => o.k === taken[0]?.occupant);
    if (f) { chooseActivity(f, 'run'); f.k.jumpT = 0.55; }
    seats = freeSeats();
  }
  if (!seats.length) { SFX.bump(); return; }
  seats.sort((a, b) => a.approach.distanceTo(A.pos) - b.approach.distanceTo(A.pos));
  const s = seats[0];
  F.forEach((f) => { if (f.seat === s && f.mode === 'toSwing') chooseActivity(f, 'run'); });
  s.reserved = 'alba'; A.auto = s; A.stuck = 0;
  SFX.pop();
}
function cycleTime() {
  const i = tod.cycle(); buttons.time.dataset.t = i; SFX.time(i);
  sparkle(tmpV.copy(A.pos).setY(1.2), 25, 0.8, 2);
}
onAction('scooter', () => started && toggleScooter());
onAction('swing', () => started && toggleSwing());
onAction('time', () => started && cycleTime());
onAction('start', () => start());

function updateAlba(dt) {
  const input = readInput();
  const moving = Math.hypot(input.x, input.y) > 0.1;
  if (alba.seat) {
    if (moving) { A.offT += dt; if (A.offT > 0.45) { leaveSeat(alba); A.yaw = alba.root.rotation.y; A.offT = 0; } } else A.offT = 0;
    A.speed = 0; return;
  }
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  let mx = fx * input.y - fz * input.x, mz = fz * input.y + fx * input.x;
  let autoMove = false;
  if (A.auto && !moving) {
    const s = A.auto, dx = s.approach.x - A.pos.x, dz = s.approach.z - A.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.35 || A.stuck > 1.6) {
      A.auto = null; sitOn(alba, s); SFX.swingOn(); burst(tmpV.copy(s.ground).setY(0.6), 18); sparkle(tmpV.copy(s.ground).setY(0.8), 20, 0.5, 2);
      return;
    }
    mx = dx / d; mz = dz / d; autoMove = true;
  } else if (A.auto && moving) { A.auto.reserved = null; A.auto = null; }
  const want = (moving || autoMove) ? (alba.onScooter ? 6.2 : 3.6) : 0;
  A.speed += (want - A.speed) * Math.min(1, dt * (want > A.speed ? (alba.onScooter ? 2.5 : 5) : 8));
  if (moving || autoMove) {
    A.yaw = lerpAngle(A.yaw, Math.atan2(mx, mz), Math.min(1, dt * (alba.onScooter ? 5 : 10)));
    if (mx * fx + mz * fz > -0.35 && moving) camYaw = lerpAngle(camYaw, A.yaw, Math.min(1, dt * 1.6));
  }
  if (A.speed > 0.05) {
    const r = moveEntity(A.pos, Math.sin(A.yaw) * A.speed * dt, Math.cos(A.yaw) * A.speed * dt, 0.3);
    if (!r.moved) {
      A.speed = 0; A.stuck += dt;
      if (r.hit && r.hit.onHit) r.hit.onHit();
      else if (A.bumpCd <= 0 && !autoMove) { SFX.bump(); A.bumpCd = 1.2; }
    } else if (autoMove) A.stuck = r.slid ? A.stuck + dt * 0.5 : 0;
  }
  A.bumpCd -= dt;
  alba.root.rotation.y = A.yaw;
}

/* ============================ ESTRELLAS ============================ */
function buildStars() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.15 : 0.34, a = i / 10 * Math.PI * 2 + Math.PI / 2; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3 }); g.center();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffc928, metalness: 0.85, roughness: 0.22, clearcoat: 1, emissive: 0xff9a00, emissiveIntensity: 0.6 });
  stars = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(g, mat); m.castShadow = true; scene.add(m);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tod.glowTex, color: 0xffd36a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
    glow.scale.setScalar(1.2); scene.add(glow);
    stars.push({ m, glow, t: rand(0, 6), respawn: 0 });
    m.position.copy(randomPlazaPoint(1.2));
  }
}
const starN = document.getElementById('starN'), starBox = document.getElementById('stars');
let starCount = 0;
function updateStars(dt) {
  for (const s of stars) {
    s.t += dt;
    if (s.respawn > 0) { s.respawn -= dt; if (s.respawn <= 0) { s.m.position.copy(randomPlazaPoint(1.2)); s.m.visible = s.glow.visible = true; s.m.scale.setScalar(0.01); } continue; }
    if (s.m.scale.x < 1) s.m.scale.setScalar(Math.min(1, s.m.scale.x + dt * 2));
    s.m.position.y = 0.75 + Math.sin(s.t * 2.2) * 0.12;
    s.m.rotation.y += dt * 1.8;
    s.glow.position.copy(s.m.position); s.glow.scale.setScalar(1.1 + Math.sin(s.t * 3) * 0.15);
    if (!alba.seat && Math.hypot(s.m.position.x - A.pos.x, s.m.position.z - A.pos.z) < 0.85) {
      s.m.visible = s.glow.visible = false; s.respawn = rand(6, 12);
      burst(s.m.position, 45); sparkle(s.m.position, 40, 0.3, 3.2, 1.1); heart(s.m.position, 0.45); heart(s.m.position, 0.35);
      SFX.star(); alba.jumpT = 0.55; alba.happyT = 1.4;
      starCount++; starN.textContent = starCount; starBox.classList.remove('pop'); void starBox.offsetWidth; starBox.classList.add('pop');
    }
  }
}

/* ============================ TREN ============================ */
const trainS = { s: 0, dir: 1, run: false, t: 25 };
let trainWin;
function buildTrain() {
  train = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: 0xf2f4f5, roughness: 0.3, metalness: 0.3, clearcoat: 0.8 });
  const band = new THREE.MeshStandardMaterial({ color: 0x1f5fa8, roughness: 0.4 });
  trainWin = new THREE.MeshStandardMaterial({ color: 0x1b2633, roughness: 0.05, metalness: 0.5, emissive: 0xffd08a, emissiveIntensity: 0 });
  const roofM = new THREE.MeshStandardMaterial({ color: 0xa9adb2, roughness: 0.6, metalness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const car = new THREE.Group(); car.position.x = i * 16.5;
    const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; car.add(m); };
    add(new THREE.BoxGeometry(16, 2.9, 2.8), body, 2.0);
    add(new THREE.BoxGeometry(16.05, 0.7, 2.85), band, 1.1);
    add(new THREE.BoxGeometry(14.5, 0.8, 2.86), trainWin, 2.5);
    add(new THREE.BoxGeometry(15.6, 0.3, 2.4), roofM, 3.55);
    train.add(car);
  }
  train.visible = false; scene.add(train);
}
function updateTrain(dt) {
  trainS.t -= dt;
  if (!trainS.run && trainS.t <= 0) { trainS.run = true; trainS.dir = Math.random() < 0.5 ? 1 : -1; trainS.s = trainS.dir > 0 ? -230 : 290; train.visible = true; SFX.train(); }
  if (trainS.run) {
    trainS.s += trainS.dir * 13 * dt;
    const [x, y] = nePt(trainS.s, trainS.dir > 0 ? 19.05 : 15.95); train.position.copy(V(x, y, 0.12)); train.rotation.y = Math.atan2(neD.y, neD.x) + (trainS.dir > 0 ? 0 : Math.PI);
    if (trainS.s > 300 || trainS.s < -240) { trainS.run = false; train.visible = false; trainS.t = rand(35, 70); }
  }
  trainWin.emissiveIntensity = tod.cur.win * 0.8;
}

/* ============================ CÁMARA ============================ */
let camYaw = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const cam = { dist: 5.0, fov: 55, h: 2.5 };
function updateCamera(dt, snap = false) {
  let look, wantDist = 5.0, wantFov = 55, wantH = 2.5;
  if (alba.seat) {
    const s = alba.seat;
    camYaw = lerpAngle(camYaw, s.yaw + Math.PI - 0.7, Math.min(1, dt * 1.5));
    look = tmpV.copy(s.ground).setY(1.0);
    wantDist = 4.4 - Math.abs(Math.sin(s.phase)) * s.amp * 0.6; wantFov = 48; wantH = 2.1;     // zoom suave al columpiarse
  } else {
    look = tmpV.copy(A.pos).setY(0.95);
    if (alba.onScooter) { const f = clamp((A.speed - 2) / 4, 0, 1); wantDist = 5.4 + f * 1.1; wantFov = 55 + f * 9; }   // se aleja y abre al acelerar
  }
  const k = snap ? 1 : Math.min(1, dt * 2.5);
  cam.dist += (wantDist - cam.dist) * k; cam.fov += (wantFov - cam.fov) * k; cam.h += (wantH - cam.h) * k;
  const desired = new THREE.Vector3(look.x - Math.sin(camYaw) * cam.dist, cam.h, look.z - Math.cos(camYaw) * cam.dist);
  camPos.lerp(desired, snap ? 1 : Math.min(1, dt * 4.5)); camLook.lerp(look, snap ? 1 : Math.min(1, dt * 7));
  if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (window.__camOverride) { const o = window.__camOverride; camera.position.set(...o.p); camera.lookAt(...o.l); }
  // la sombra se centra en Alba (nítida cerca del jugador); el cielo va con la cámara
  const c = alba.seat ? alba.seat.ground : A.pos;
  sun.target.position.set(c.x, 0, c.z);
  sun.position.copy(sun.target.position).addScaledVector(tod.cur.sunDir, 100);
  tod.follow(camera);
}

/* ============================ BUCLE ============================ */
const clock = new THREE.Clock();
let birdT = 5;
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  U.time.value += dt;
  if (started) {
    updateAlba(dt);
    animateKid(alba, dt, alba.seat ? 0 : A.speed, alba.seat ? alba.seat.amp * Math.cos(alba.seat.phase) * 2.45 : 0, alba.seat?.phase ?? 0);
    updateTrain(dt);
    buttons.scooter.classList.toggle('on', alba.onScooter);
    buttons.swing.classList.toggle('on', !!alba.seat || !!A.auto);
    const fast = alba.onScooter && A.speed > 3.2;
    updateTrail(dt, fast, A.pos, A.yaw);
    if (fast && Math.random() < dt * 30) sparkle(tmpV.set(A.pos.x - Math.sin(A.yaw) * 0.35, 0.15, A.pos.z - Math.cos(A.yaw) * 0.35), 1, 0.12, 0.8, 0.7);
    birdT -= dt; if (birdT <= 0) { tod.idx === 2 ? SFX.cricket() : SFX.bird(); birdT = rand(6, 15); }
  } else animateKid(alba, dt, 0);
  updateFriends(dt);
  updatePlayground(dt, (k) => k === alba, SFX);
  updateStars(dt);
  updateVFX(dt);
  tod.update(dt);
  updateCamera(dt);
  render();
  if (started) watchPerf(dt, () => tod.apply());
  requestAnimationFrame(frame);
}

function start() {
  if (started || !ready) return;
  initAudio();
  started = true; enableInput();
  document.getElementById('start').style.display = 'none';
  document.getElementById('ui').classList.add('on');
  if (!isTouch) pad.style.display = 'none';
  if (isTouch) {
    const el = document.documentElement;
    try { (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch (e) { /* sin pantalla completa */ }
  }
  SFX.greet(1.1);
}
document.getElementById('play').addEventListener('pointerup', start);
document.getElementById('rotate').addEventListener('pointerup', (e) => e.currentTarget.classList.remove('need'));
document.addEventListener('visibilitychange', () => suspendAudio(document.hidden));

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('err'); el.style.display = 'flex';
  el.textContent = 'No se ha podido cargar el parque 😢 Recarga la página.';
});
void Q;
