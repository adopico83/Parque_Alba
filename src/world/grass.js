// Hierba 3D y florecitas blancas y amarillas (InstancedMesh) que se mecen con el viento.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from '../core/engine.js';
import { addWind } from '../core/materials.js';
import { rand, pick } from './coords.js';

export function createGrass() {
  const blades = [], flowers = [];
  return {
    blade(x, z, s = 1, h = 0.04) { blades.push([x, z, s, h]); },
    flower(x, z, h = 0.04) { flowers.push([x, z, h]); },
    build() {
      // brizna: tira estrecha, curvada, verde oscuro abajo y claro arriba
      const blade = new THREE.PlaneGeometry(0.06, 0.32, 1, 4); blade.translate(0, 0.16, 0);
      const p = blade.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) {
        const t = p.getY(i) / 0.32; p.setX(i, p.getX(i) * (1 - t * 0.9)); p.setZ(i, t * t * 0.07);
        const c = new THREE.Color(0x2c5a22).lerp(new THREE.Color(0x9ccf5e), t); col.push(c.r, c.g, c.b);
      }
      blade.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); blade.computeVertexNormals();
      const gm = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 'grass');
      const im = new THREE.InstancedMesh(blade, gm, blades.length); im.receiveShadow = true;
      const d = new THREE.Object3D();
      blades.forEach(([x, z, s, h], i) => { d.position.set(x, h, z); d.rotation.set(rand(-0.15, 0.15), rand(0, 6.28), rand(-0.2, 0.2)); d.scale.set(s, s * rand(0.7, 1.3), s); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
      im.computeBoundingSphere(); scene.add(im);

      const petals = new THREE.CircleGeometry(0.05, 7); petals.rotateX(-Math.PI / 2); petals.translate(0, 0.2, 0);
      const center = new THREE.SphereGeometry(0.018, 6, 4); center.translate(0, 0.205, 0);
      const stem = new THREE.PlaneGeometry(0.01, 0.2); stem.translate(0, 0.1, 0);
      const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = [], cc = new THREE.Color(c); for (let i = 0; i < n; i++) a.push(cc.r, cc.g, cc.b); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g; };
      const fl = mergeGeometries([paint(petals, 0xffffff), paint(center, 0xffa31a), paint(stem, 0x4f9a3a)]);
      const fm = new THREE.InstancedMesh(fl, addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), 'grass'), flowers.length);
      const fc = [new THREE.Color(0xffffff), new THREE.Color(0xfff07a), new THREE.Color(0xffffff), new THREE.Color(0xffe14d)];
      flowers.forEach(([x, z, h], i) => { d.position.set(x, h, z); d.rotation.set(0, rand(0, 6.28), rand(-0.15, 0.15)); d.scale.setScalar(rand(0.8, 1.3)); d.updateMatrix(); fm.setMatrixAt(i, d.matrix); fm.setColorAt(i, pick(fc)); });
      fm.computeBoundingSphere(); scene.add(fm);
    },
  };
}
