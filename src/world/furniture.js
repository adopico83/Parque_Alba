// Mobiliario de la plaza en sus posiciones reales: bancos, jardineras, mástiles de focos, farola, fuente,
// mesas de ajedrez y papeleras. Los repetidos van instanciados.
import * as THREE from 'three';
import { AX, V, PG, PISTA_C, toPlan, yawToPlan, addCol, addColWorld, rand } from './coords.js';
import { instance, cloneModel, place, contactShadow } from './builder.js';

export const lamps = [];   // posiciones de luces (para halos y charcos de luz al anochecer)

function bench(x, y, tx, ty) {
  const yaw = yawToPlan(tx - x, ty - y);
  instance('bench', x, y, yaw);
  contactShadow(x, y, 2.1, 0.9, yaw);
  const ax = Math.cos(yaw), az = -Math.sin(yaw);
  for (const o of [-0.6, 0, 0.6]) addColWorld(new THREE.Vector3(x + ax * o, 0, -y + az * o), 0.36);
}
function planter(x, y, grass) {
  instance('planter', x, y, AX);
  for (const [a, s] of [[-0.4, 1.0], [0.38, 0.85]]) { const [sx, sy] = toPlan({ x, y }, a, rand(-0.08, 0.08)); instance('shrub', sx, sy, rand(0, 6.28), s, 0.48); }
  contactShadow(x, y, 2.0, 1.4, AX);
  for (let i = 0; i < 22; i++) { const [gx, gy] = toPlan({ x, y }, rand(-0.7, 0.7), rand(-0.38, 0.38)); grass.blade(gx, -gy, rand(0.5, 0.9), 0.5); }
  for (let i = 0; i < 4; i++) { const [gx, gy] = toPlan({ x, y }, rand(-0.65, 0.65), rand(-0.35, 0.35)); grass.flower(gx, -gy, 0.5); }
  addCol(x, y, 0.85);
}
function lightMast(x, y) {
  const r = rand(0, 6.28);
  instance('mast', x, y, r);
  contactShadow(x, y, 0.9);
  addCol(x, y, 0.3);
  lamps.push({ pos: V(x, y, 11.45), poolR: 11, halo: 3.4 });
}
function streetLamp(x, y) {
  instance('streetlamp', x, y);
  contactShadow(x, y, 0.7);
  addCol(x, y, 0.22);
  lamps.push({ pos: V(x, y, 4.25), poolR: 5, halo: 1.8 });
}
function bin(x, y) { instance('bin', x, y, rand(0, 6.28)); contactShadow(x, y, 0.7); addCol(x, y, 0.28); }

export function buildFurniture(grass) {
  for (const [x, y] of [[-64, -19], [-61, -22], [-58, -26]]) bench(x, y, PG.x, PG.y);
  for (const [x, y] of [[-63, -21], [-60, -24]]) planter(x, y, grass);
  {
    const f = cloneModel('fountain'); place(f, -56, -35); contactShadow(-56, -35, 0.9); addCol(-56, -35, 0.35);
  }
  lightMast(-63, -24);
  const PC = PISTA_C;
  for (const [x, y] of [[-45, 5], [-42, 3], [-38, -1], [-34, -4]]) bench(x, y, PC.x, PC.y);
  for (const [x, y] of [[-33, 32], [-29, 36], [-26, 40], [-22, 44], [-18, 49], [-15, 53]]) bench(x, y, PC.x, PC.y);
  for (const [x, y] of [[-11, 13], [-8, 18], [-4, 22], [21, 1], [19, -2]]) bench(x, y, PC.x, PC.y);
  for (const [x, y] of [[-47, 7], [-44, 4], [-40, 1], [-36, -2], [-32, -6], [-34, 30], [-31, 34], [-27, 38], [-24, 42], [-20, 46], [-17, 51],
    [-13, 12], [-10, 16], [-6, 20], [-2, 24], [13, 32], [16, 30], [20, 27], [23, 24], [20, 0], [17, -3]]) planter(x, y, grass);
  lightMast(14, -9); lightMast(-24, -15);
  streetLamp(19, -6);
  // papeleras junto a algunos bancos (pequeñas y discretas)
  for (const [x, y] of [[-62.4, -18.2], [-43.6, 6.2], [-31.4, 32.4], [-9.6, 14.6], [21.8, 2.4]]) bin(x, y);
  for (const [x, y] of [[-36.5, 2.5], [-9.5, 22.5]]) {
    const t = cloneModel('chess_table'); place(t, x, y, 0, AX);
    contactShadow(x, y, 1.0); for (const s of [-1, 1]) contactShadow(x + Math.sin(AX) * 0.75 * s, y - Math.cos(AX) * 0.75 * s, 0.6);
    addCol(x, y, 0.55);
    for (const s of [-1, 1]) addColWorld(new THREE.Vector3(x + Math.sin(AX) * 0.75 * s, 0, -y + Math.cos(AX) * 0.75 * s), 0.25);
  }
  // porterías con canasta en los dos fondos de la pista
  for (const s of [-1, 1]) {
    const g = cloneModel('goal');
    const [gx, gy] = toPlan(PC, s * 12.6, 0);
    place(g, gx, gy, 0, AX + (s > 0 ? 0 : Math.PI));
    contactShadow(gx, gy, 2.2, 3.6, AX);
  }
}
