// Carga de assets (HDRI, texturas PBR y modelos .glb) desde public/assets/ con rutas relativas.
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { renderer } from './engine.js';

const BASE = import.meta.env.BASE_URL + 'assets/';

export const HDRI_FILES = { day: 'quarry_01_1k.hdr', dusk: 'venice_sunset_1k.hdr', night: 'moonless_golf_1k.hdr' };
// Juegos de texturas: [color, normal, rugosidad] (+ extras). «m» = metros que cubre la textura.
const TEX_SETS = {
  plaza: { m: [8, 8] }, rubber: { m: [1, 1] }, turf: { m: [1, 1] }, soil: { m: [1.5, 1.5] },
  wood: { m: [2, 0.5] }, metal: { m: [1, 1] }, concrete: { m: [2, 2] }, asphalt: { m: [4, 4] },
  roof: { m: [4, 4] }, facade: { m: [1, 1] }, brick: { m: [1, 1] }, bark: { m: [1, 1], noRough: true },
  leaves: { m: [1, 1], noRough: true }, fabric: { m: [1, 1], noRough: true }, hair: { m: [1, 1], noRough: true },
};
const EXTRA = ['window_emissive', 'water_normal'];
export const MODEL_FILES = ['tree_a', 'tree_b', 'shrub', 'bench', 'planter', 'bin', 'streetlamp', 'mast', 'swingset_3', 'swingset_2',
  'swing_seat', 'slide', 'spring_chick', 'spring_fish', 'scooter', 'car', 'goal', 'fountain', 'chess_table'];

export const HDR = {};      // equirectangulares (para el cielo)
export const ENV = {};      // PMREM (para la luz ambiental y los reflejos)
export const TEX = {};      // TEX.plaza.map / normalMap / roughnessMap
export const MODELS = {};   // escenas glTF

export async function loadAll(onProgress) {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, done, total) => onProgress?.(done / total);
  const texLoader = new THREE.TextureLoader(manager);
  const hdrLoader = new RGBELoader(manager);
  const gltfLoader = new GLTFLoader(manager);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const tex = (file, srgb) => new Promise((res, rej) => texLoader.load(BASE + 'textures/' + file, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; res(t);
  }, undefined, rej));

  const jobs = [];
  for (const [k, f] of Object.entries(HDRI_FILES)) {
    jobs.push(new Promise((res, rej) => hdrLoader.load(BASE + 'hdri/' + f, (t) => { t.mapping = THREE.EquirectangularReflectionMapping; HDR[k] = t; res(); }, undefined, rej)));
  }
  for (const [k, s] of Object.entries(TEX_SETS)) {
    TEX[k] = { m: s.m };
    jobs.push(tex(k + '_color.webp', true).then((t) => (TEX[k].map = t)));
    jobs.push(tex(k + '_normal.webp', false).then((t) => (TEX[k].normalMap = t)));
    if (!s.noRough) jobs.push(tex(k + '_rough.webp', false).then((t) => (TEX[k].roughnessMap = t)));
  }
  for (const f of EXTRA) jobs.push(tex(f + '.webp', f.includes('emissive')).then((t) => (TEX[f] = t)));
  for (const m of MODEL_FILES) jobs.push(gltfLoader.loadAsync(BASE + 'models/' + m + '.glb').then((g) => (MODELS[m] = g.scene)));
  await Promise.all(jobs);

  const pmrem = new THREE.PMREMGenerator(renderer);
  for (const k of Object.keys(HDR)) ENV[k] = pmrem.fromEquirectangular(HDR[k]).texture;
  pmrem.dispose();
}

// Copia de un juego de texturas con la repetición adecuada para «metrosU x metrosV» de UV.
// (Las copias comparten la imagen: la GPU la sube una sola vez.)
const repCache = new Map();
export function texSet(name, uvMetersU = 1, uvMetersV = uvMetersU) {
  const s = TEX[name], key = name + '|' + uvMetersU + '|' + uvMetersV;
  if (repCache.has(key)) return repCache.get(key);
  const out = {};
  for (const k of ['map', 'normalMap', 'roughnessMap']) {
    if (!s[k]) continue;
    const t = s[k].clone(); t.repeat.set(uvMetersU / s.m[0], uvMetersV / s.m[1]); t.needsUpdate = true; out[k] = t;
  }
  repCache.set(key, out); return out;
}
