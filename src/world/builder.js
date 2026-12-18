// Herramientas para montar el escenario de forma eficiente:
//  - lo estático único se fusiona por material (pocas llamadas de dibujo)
//  - los modelos repetidos (bancos, árboles, jardineras...) se dibujan con InstancedMesh
//  - sombras de contacto suaves bajo cada objeto (para que nada parezca flotar)
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from '../core/engine.js';
import { MODELS } from '../core/assets.js';
import { modelMaterial } from '../core/materials.js';
import { V } from './coords.js';

export const staticRoot = new THREE.Group();
export function mesh(geo, mat, cast = false, recv = false) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m; }
export function place(obj, x, y, h = 0, rotY = 0) { obj.position.copy(V(x, y, h)); obj.rotation.y = rotY; staticRoot.add(obj); return obj; }

export function bakeStatic() {
  scene.add(staticRoot);
  staticRoot.updateMatrixWorld(true);
  const buckets = new Map();
  staticRoot.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'uv1'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups(); g.applyMatrix4(o.matrixWorld);
    const key = o.material.uuid + '|' + ('uv1' in g.attributes) + '|' + (+o.castShadow) + (+o.receiveShadow) + '|' + o.renderOrder;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, ro: o.renderOrder, geos: [] });
    buckets.get(key).geos.push(g);
  });
  scene.remove(staticRoot);
  for (const b of buckets.values()) {
    const m = new THREE.Mesh(mergeGeometries(b.geos, false), b.mat);
    m.castShadow = b.cast; m.receiveShadow = b.recv; m.renderOrder = b.ro;
    m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m);
  }
}

// Una copia «normal» de un modelo (para objetos que se animan o son únicos)
export function cloneModel(name, { cast = true, recv = true } = {}) {
  const root = MODELS[name].clone(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = modelMaterial(o.material);
    const transparent = o.material.transparent;
    o.castShadow = cast && !transparent; o.receiveShadow = recv;
  });
  return root;
}

// Muchas copias de un modelo con InstancedMesh: una llamada de dibujo por material del modelo
const instQueue = new Map();
export function instance(name, x, y, rotY = 0, scale = 1, h = 0) {
  if (!instQueue.has(name)) instQueue.set(name, []);
  const m = new THREE.Matrix4().compose(V(x, y, h), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(scale, scale, scale));
  instQueue.get(name).push(m);
}
export function buildInstances() {
  for (const [name, mats] of instQueue) {
    const src = MODELS[name]; src.updateMatrixWorld(true);
    src.traverse((o) => {
      if (!o.isMesh) return;
      const mat = modelMaterial(o.material);
      const im = new THREE.InstancedMesh(o.geometry, mat, mats.length);
      const tmp = new THREE.Matrix4();
      mats.forEach((m, i) => im.setMatrixAt(i, tmp.multiplyMatrices(m, o.matrixWorld)));
      im.castShadow = !mat.transparent; im.receiveShadow = true;
      im.computeBoundingSphere();
      scene.add(im);
    });
  }
  instQueue.clear();
}

// ---------- Sombras de contacto: manchas suaves y oscuras en el suelo (todas en un InstancedMesh)
export const BLOB_TEX = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
export const BLOB_MAT = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: BLOB_TEX, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
export const BLOB_GEO = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })();
const blobs = [];
/** mancha de sombra en el plano (x,y) de tamaño sx x sz (m), girada rotY */
export function contactShadow(x, y, sx, sz = sx, rotY = 0, strength = 1, h = 0.06) { blobs.push({ x, y, sx, sz, rotY, strength, h }); }
export function contactShadowWorld(v, sx, sz = sx, rotY = 0, strength = 1) { blobs.push({ x: v.x, y: -v.z, sx, sz, rotY, strength, h: (v.y || 0) + 0.06 }); }
export function buildContactShadows() {
  const im = new THREE.InstancedMesh(BLOB_GEO, BLOB_MAT, blobs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  blobs.forEach((b, i) => {
    im.setMatrixAt(i, m.compose(V(b.x, b.y, b.h), q.setFromAxisAngle(up, b.rotY), new THREE.Vector3(b.sx, 1, b.sz)));
    im.setColorAt(i, c.setScalar(0));
  });
  im.material.opacity = 0.42;
  im.renderOrder = 1; im.computeBoundingSphere();
  scene.add(im);
}
