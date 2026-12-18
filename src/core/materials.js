// Materiales PBR (MeshStandard / MeshPhysical) con las texturas reales y pequeños añadidos de shader
// (viento en la hierba y en las copas, ventanas que se encienden de forma desigual).
import * as THREE from 'three';
import { texSet, TEX } from './assets.js';

export const U = { time: { value: 0 }, windowsOn: { value: 0 } };

const WIND = {
  tree: `float wh = smoothstep(2.5, 7.0, position.y);
    vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
    #ifdef USE_INSTANCING
      wp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
    #endif
    transformed.x += sin(uTime * 1.1 + wp.x * 0.2 + wp.z * 0.13) * 0.12 * wh;
    transformed.z += cos(uTime * 0.9 + wp.z * 0.17 + wp.x * 0.05) * 0.09 * wh;`,
  grass: `vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]); float wh = max(position.y, 0.0);
    transformed.x += sin(uTime * 2.1 + ip.x * 0.9 + ip.y * 0.7) * 0.25 * wh;
    transformed.z += cos(uTime * 1.7 + ip.x * 0.6 - ip.y * 0.3) * 0.12 * wh;`,
};

function addWind(m, kind) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ ' + WIND[kind] + ' }');
  };
  m.customProgramCacheKey = () => 'wind-' + kind;
  return m;
}

const cache = new Map();
/**
 * Material PBR estándar.
 * @param {string|null} set  juego de texturas (plaza, wood, metal...) o null
 * @param {object} o  color, roughness, metalness, uv (metros por unidad de UV), physical, ...
 */
export function pbr(set, o = {}) {
  const key = JSON.stringify([set, o]);
  if (cache.has(key)) return cache.get(key);
  const { color = 0xffffff, uv = 1, uvV, physical = false, wind, ...rest } = o;
  const maps = set ? texSet(set, uv, uvV ?? uv) : {};
  const Cls = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Cls({ color, roughness: 1, metalness: 0, ...maps, ...rest });
  if (maps.normalMap && rest.normalScale === undefined) m.normalScale = new THREE.Vector2(1, 1);
  if (wind) addWind(m, wind);
  cache.set(key, m);
  return m;
}

// Materiales de los modelos .glb según el nombre que llevan dentro (el color viene del propio modelo)
export function modelMaterial(src) {
  const c = src.color.getHexString();
  const color = src.color.clone();
  const key = 'model|' + src.name + '|' + c + '|' + (src.opacity ?? 1);
  if (cache.has(key)) return cache.get(key);
  let m;
  switch (src.name) {
    case 'bark': m = pbr('bark', { color, roughness: 0.95, normalScale: new THREE.Vector2(1.4, 1.4) }); break;
    case 'leaves': m = addWind(new THREE.MeshStandardMaterial({ ...texSet('leaves'), color: 0xffffff, roughness: 0.75, alphaTest: 0.5, side: THREE.DoubleSide }), 'tree'); break;
    case 'wood': m = pbr('wood', { color, roughness: 1 }); break;
    case 'metal': m = pbr('metal', { color, roughness: 1, metalness: 0.25 }); break;
    case 'chrome': m = pbr('metal', { color, roughness: 0.6, metalness: 1 }); break;
    case 'concrete': m = pbr('concrete', { color, roughness: 1 }); break;
    case 'soil': m = pbr('soil', { color: 0xffffff, roughness: 1 }); break;
    case 'plastic': m = pbr(null, { color, roughness: 0.35, physical: true, clearcoat: 0.6, clearcoatRoughness: 0.25 }); break;
    case 'rubber': m = pbr(null, { color, roughness: 0.85 }); break;
    case 'lamp': m = LAMP_GLASS; break;
    case 'carpaint': m = pbr(null, { color, roughness: 0.3, metalness: 0.4, physical: true, clearcoat: 1, clearcoatRoughness: 0.08 }); break;
    case 'carglass': m = pbr(null, { color, roughness: 0.05, metalness: 0.6 }); break;
    case 'net': m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }); break;
    case 'chess': m = new THREE.MeshStandardMaterial({ map: CHESS, roughness: 0.6 }); break;
    default: m = new THREE.MeshStandardMaterial({ color, roughness: src.roughness ?? 0.6, metalness: src.metalness ?? 0 });
  }
  if (!m.userData.kind) m.userData.kind = src.name;
  cache.set(key, m);
  return m;
}

// Cristal de las farolas: se enciende al anochecer (brilla con el bloom)
export const LAMP_GLASS = new THREE.MeshStandardMaterial({ color: 0xfff4dc, roughness: 0.2, emissive: 0xffc98a, emissiveIntensity: 0 });

// Tablero de ajedrez pintado
const CHESS = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#e9e1cf'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) { g.fillStyle = '#4b3a2a'; g.fillRect(16 + i * 28, 16 + j * 28, 28, 28); }
  g.strokeStyle = '#4b3a2a'; g.lineWidth = 4; g.strokeRect(14, 14, 228, 228);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

// Fachada con ventanas que se encienden «al azar» (cada ventana decide según su celda de UV)
export const FACADE_MATS = [];
export function facadeMaterial(set, color) {
  const key = 'facade|' + set + '|' + color;
  if (cache.has(key)) return cache.get(key);
  const s = TEX[set];
  const m = new THREE.MeshStandardMaterial({
    color, map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1, metalness: 0,
    emissive: 0xffb15a, emissiveMap: TEX.window_emissive, emissiveIntensity: 1,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOn = U.windowsOn;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uOn;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 cell = floor(vEmissiveMapUv + 0.001);
          float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          totalEmissiveRadiance *= uOn * step(0.38, h) * (0.7 + 0.6 * fract(h * 7.31)); }`);
  };
  m.customProgramCacheKey = () => 'facade-windows';
  FACADE_MATS.push(m); cache.set(key, m);
  return m;
}

export { addWind };
