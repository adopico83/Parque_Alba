// Mediodía / Atardecer / Anochecer.
// El cielo es una cúpula que mezcla los tres HDRI reales; la luz ambiental y los reflejos salen del HDRI
// (scene.environment). El sol (o la luna) da las sombras. Al anochecer: ventanas, farolas y luciérnagas.
import * as THREE from 'three';
import { scene, sun, renderer, Q } from '../core/engine.js';
import { HDR, ENV } from '../core/assets.js';
import { U, LAMP_GLASS, FACADE_MATS } from '../core/materials.js';
import { randomPlazaPoint } from './coords.js';
import { BLOB_GEO } from './builder.js';

const C = (h) => new THREE.Color(h);
const dirFromAz = (x, z, elevDeg) => { const e = elevDeg * Math.PI / 180, l = Math.hypot(x, z); return new THREE.Vector3(x / l * Math.cos(e), Math.sin(e), z / l * Math.cos(e)); };

export const TODS = [
  { // Mediodía: el sol del HDRI está hacia el SE; la luz directa va más alta para dar sombras cortas de mediodía
    name: 'day', w: new THREE.Vector3(1, 0, 0), skyI: 1.0, envI: 0.85, sunDir: dirFromAz(0.8, 0.58, 50), sunCol: C(0xfff1de), sunI: 3.2, shadowI: 1,
    fog: C(0xc8d8e4), exp: 1.0, win: 0, lamp: 0, ff: 0, bloom: 0.12,
  },
  { // Atardecer: hora dorada, sol bajo y cálido
    name: 'dusk', w: new THREE.Vector3(0, 1, 0), skyI: 1.0, envI: 0.55, sunDir: dirFromAz(0.8, 0.58, 12), sunCol: C(0xff9448), sunI: 3.8, shadowI: 0.9,
    fog: C(0xd9a07a), exp: 1.12, win: 0.6, lamp: 0.45, ff: 0.15, bloom: 0.3,
  },
  { // Anochecer: azul suave, luna, ventanas encendidas, farolas y luciérnagas
    name: 'night', w: new THREE.Vector3(0, 0, 1), skyI: 1.1, envI: 0.85, sunDir: dirFromAz(-0.45, -0.7, 55), sunCol: C(0x9db6ff), sunI: 0.45, shadowI: 0.7,
    fog: C(0x141b2c), exp: 1.05, win: 3.0, lamp: 1, ff: 1, bloom: 0.55,
  },
];

const sky = { u: null };
const lampFX = [];
let fireflies = null;

export const tod = {
  idx: 0, from: null, blend: 1, cur: {},
  init(startIdx, lamps) {
    this.idx = startIdx;
    for (const k in TODS[startIdx]) { const v = TODS[startIdx][k]; this.cur[k] = v.clone ? v.clone() : v; }
    // cúpula del cielo
    sky.u = {
      tDay: { value: HDR.day }, tDusk: { value: HDR.dusk }, tNight: { value: HDR.night },
      w: { value: this.cur.w.clone() }, skyI: { value: 1 }, horizon: { value: new THREE.Color() },
    };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({
      uniforms: sky.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `#include <common>
        uniform sampler2D tDay; uniform sampler2D tDusk; uniform sampler2D tNight; uniform vec3 w; uniform float skyI; uniform vec3 horizon;
        varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          vec2 uv = equirectUv(vec3(d.x, max(d.y, 0.02), d.z));
          vec3 c = vec3(0.0);
          if (w.x > 0.001) c += texture2D(tDay, uv).rgb * w.x;
          if (w.y > 0.001) c += texture2D(tDusk, uv).rgb * w.y;
          if (w.z > 0.001) c += texture2D(tNight, uv).rgb * w.z;
          c = min(c * skyI, vec3(40.0));
          c = mix(horizon, c, smoothstep(-0.01, 0.1, d.y));   // el horizonte se funde con la niebla
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    dome.renderOrder = -10; dome.frustumCulled = false;
    this.dome = dome; scene.add(dome);
    scene.environment = ENV[TODS[startIdx].name];
    // halos de las farolas y charcos de luz en el suelo
    const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    this.glowTex = glow;
    for (const l of lamps) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(3, 1.9, 1.0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      halo.position.copy(l.pos); halo.scale.setScalar(l.halo); scene.add(halo);
      const pool = new THREE.Mesh(BLOB_GEO, new THREE.MeshBasicMaterial({ map: glow, color: 0xffb466, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      pool.scale.set(l.poolR * 2, 1, l.poolR * 2); pool.position.set(l.pos.x, 0.09, l.pos.z); pool.renderOrder = 2; scene.add(pool);
      lampFX.push({ halo, pool });
    }
    // luciérnagas
    const N = 90, g = new THREE.BufferGeometry(), data = [];
    for (let i = 0; i < N; i++) data.push({ o: randomPlazaPoint(0.2), h: 0.4 + Math.random() * 2.2, a: Math.random() * 6, s: 0.3 + Math.random() * 0.5, f: 2 + Math.random() * 3 });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.PointsMaterial({ size: 0.3, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    fireflies = { pts: new THREE.Points(g, m), g, m, data }; fireflies.pts.frustumCulled = false; scene.add(fireflies.pts);
    this.apply();
  },
  cycle() {
    this.from = {}; for (const k in this.cur) this.from[k] = this.cur[k].clone ? this.cur[k].clone() : this.cur[k];
    this.idx = (this.idx + 1) % 3; this.blend = 0;
    return this.idx;
  },
  update(dt) {
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 2.2);
      const e = this.blend * this.blend * (3 - 2 * this.blend), tgt = TODS[this.idx];
      for (const k in tgt) {
        if (typeof tgt[k] === 'number') this.cur[k] = this.from[k] + (tgt[k] - this.from[k]) * e;
        else if (tgt[k].clone) this.cur[k].copy(this.from[k]).lerp(tgt[k], e);
      }
      this.cur.sunDir.normalize();
      // la luz ambiental (HDRI) cambia a mitad de la transición
      const want = this.blend > 0.5 ? TODS[this.idx].name : this.from.name;
      if (scene.environment !== ENV[want]) scene.environment = ENV[want];
      this.apply();
    }
    U.windowsOn.value = this.cur.win;
    if (fireflies.m.opacity > 0.01) updateFireflies(U.time.value);
    fireflies.pts.visible = fireflies.m.opacity > 0.01;
  },
  apply() {
    const c = this.cur;
    sun.color.copy(c.sunCol); sun.intensity = c.sunI; sun.shadow.intensity = c.shadowI;
    scene.environmentIntensity = c.envI;
    scene.fog.color.copy(c.fog);
    sky.u.w.value.copy(c.w); sky.u.skyI.value = c.skyI; sky.u.horizon.value.copy(c.fog);
    renderer.toneMappingExposure = c.exp;
    U.windowsOn.value = c.win;
    for (const m of FACADE_MATS) m.emissiveIntensity = 1;
    LAMP_GLASS.emissiveIntensity = c.lamp * 6;
    for (const l of lampFX) { l.halo.material.opacity = c.lamp; l.pool.material.opacity = c.lamp * 0.5; l.halo.visible = l.pool.visible = c.lamp > 0.01; }
    fireflies.m.opacity = c.ff;
    if (Q.bloom) Q.bloom.strength = c.bloom;
  },
  follow(cam) { this.dome.position.copy(cam.position); },
};

function updateFireflies(t) {
  const pa = fireflies.g.attributes.position.array, ca = fireflies.g.attributes.color.array;
  fireflies.data.forEach((d, i) => {
    pa[i * 3] = d.o.x + Math.sin(t * d.s + d.a) * 2.2; pa[i * 3 + 1] = d.h + Math.sin(t * d.s * 1.7 + d.a) * 0.4; pa[i * 3 + 2] = d.o.z + Math.cos(t * d.s * 0.8 + d.a * 2) * 2.2;
    const b = Math.max(0, Math.sin(t * d.f + d.a)) * 3 + 0.2; ca[i * 3] = 0.85 * b; ca[i * 3 + 1] = 1.0 * b; ca[i * 3 + 2] = 0.35 * b;
  });
  fireflies.g.attributes.position.needsUpdate = true; fireflies.g.attributes.color.needsUpdate = true;
}
