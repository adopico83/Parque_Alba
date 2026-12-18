// Motor de render: renderer, escena, cámara, sol con sombras, postprocesado y calidad automática.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export const params = new URLSearchParams(location.search);
export const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfdde8, 120, 620);
export const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1500);

// Sol (o luna): sombras de 2048 px en un recuadro pequeño que sigue a Alba → sombras nítidas cerca del jugador
export const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 220 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun, sun.target);

// Calidad: 2 alta (bloom completo, píxeles nítidos), 1 media, 0 baja (sin postprocesado)
export const Q = {
  level: params.has('q') ? clampQ(+params.get('q')) : (isTouch ? 1 : 2),
  auto: !params.has('q'),
  composer: null, bloom: null, bloomScale: 1,
};
function clampQ(v) { return Math.max(0, Math.min(2, v | 0)); }

export function applyQuality() {
  const dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(Math.min(dpr, [1, 1.5, 2][Q.level]));
  const sm = Q.level === 0 ? 1024 : 2048;
  if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  Q.bloomScale = Q.level === 2 ? 0.75 : 0.4;
  if (Q.level > 0 && !Q.composer) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: isTouch ? 2 : 4 });
    Q.composer = new EffectComposer(renderer, rt);
    Q.composer.addPass(new RenderPass(scene, camera));
    Q.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.2, 0.45, 1.0);
    const setSize = Q.bloom.setSize.bind(Q.bloom);
    Q.bloom.setSize = (w, h) => setSize(Math.max(2, Math.round(w * Q.bloomScale)), Math.max(2, Math.round(h * Q.bloomScale)));
    Q.composer.addPass(Q.bloom);
    Q.composer.addPass(new OutputPass());
  }
  if (Q.level === 0 && Q.composer) { Q.composer.dispose(); Q.composer = null; Q.bloom = null; }
  if (Q.composer) { Q.composer.setPixelRatio(renderer.getPixelRatio()); Q.composer.setSize(innerWidth, innerHeight); }
}

export function render() {
  if (Q.composer) Q.composer.render(); else renderer.render(scene, camera);
}

// Medidor de fluidez: si baja de 45 fps durante un rato, se baja un nivel de calidad
const perf = { t: 0, n: 0, warm: 4 };
export function watchPerf(dt, onChange) {
  if (!Q.auto || Q.level === 0) return;
  if (perf.warm > 0) { perf.warm -= dt; return; }
  perf.t += dt; perf.n++;
  if (perf.t > 2.5) {
    const fps = perf.n / perf.t; perf.t = 0; perf.n = 0;
    if (fps < 45) { Q.level--; applyQuality(); onChange?.(); perf.warm = 2.5; }
  }
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); Q.composer?.setSize(innerWidth, innerHeight);
});
