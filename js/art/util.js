// Общие помощники арта: склейка примитивов с vertex colors, кэш геометрий и материалов.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const geoCache = new Map();
export const cached = (key, fn) => { let v = geoCache.get(key); if (v === undefined) { v = fn(); geoCache.set(key, v); } return v; };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

// Деталь: геометрия + цвет + положение / поворот / масштаб
export function part(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  _m.compose(_v.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...(typeof s === 'number' ? [s, s, s] : s)));
  g.applyMatrix4(_m);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

export const ball = (r, color, p, s, rot, seg = 14) => part(cached(`s${r},${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0))), color, p, rot, s);
export const rbox = (w, h, d, rad, color, p, rot, s) => part(cached(`rb${w},${h},${d},${rad}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(rad, w / 2.01, h / 2.01, d / 2.01))), color, p, rot, s);
export const box = (w, h, d, color, p, rot, s) => part(cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), color, p, rot, s);
export const cyl = (rt, rb, h, color, p, rot, seg = 12, s) => part(cached(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), color, p, rot, s);
export const cone = (r, h, color, p, rot, seg = 10, s) => part(cached(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)), color, p, rot, s);
export const cap = (r, len, color, p, rot, s, seg = 10) => part(cached(`cp${r},${len},${seg}`, () => new THREE.CapsuleGeometry(r, len, 4, seg)), color, p, rot, s);
export const torus = (R, t, color, p, rot, arc = Math.PI * 2, s, seg = 20) => part(cached(`t${R},${t},${arc},${seg}`, () => new THREE.TorusGeometry(R, t, 8, seg, arc)), color, p, rot, s);
export const poly = (r, color, p, s, rot, detail = 0) => part(cached(`i${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)), color, p, rot, s);
export const rock = (r, color, p, s, rot) => part(cached(`d${r}`, () => new THREE.DodecahedronGeometry(r, 0)), color, p, rot, s);

export function merge(parts) {
  const g = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  g.computeBoundingSphere();
  return g;
}

// ---------- материалы ----------
export const gradientMap = () => cached('grad', () => {
  const t = new THREE.DataTexture(new Uint8Array([150, 175, 235, 255, 255]), 5, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
});
export const toon = () => cached('mToon', () => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() }));
export const glow = () => cached('mGlow', () => new THREE.MeshBasicMaterial({ vertexColors: true }));
export const flash = () => cached('mFlash', () => new THREE.MeshBasicMaterial({ color: '#ffffff' }));
export function outlineMat(t = 0.025) {
  return cached('mOut' + t, () => {
    const m = new THREE.MeshBasicMaterial({ color: '#241c3d', side: THREE.BackSide });
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(normal) * ${t.toFixed(4)};`); };
    m.customProgramCacheKey = () => 'outline' + t;
    return m;
  });
}
export const addMesh = (parent, geo, mat = toon()) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
export function outlined(parent, geo, t = 0.025) {
  const m = addMesh(parent, geo);
  addMesh(m, geo, outlineMat(t)).userData.outline = true;
  return m;
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export const radialTex = () => cached('radial', () => canvasTex(64, 64, g => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
}));

export function shadow(radius, opacity = 0.32) {
  const m = new THREE.Mesh(
    cached('shGeo', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)),
    cached('shMat' + opacity, () => new THREE.MeshBasicMaterial({ map: radialTex(), color: '#000000', transparent: true, opacity: opacity * 1.6, depthWrite: false })),
  );
  m.scale.set(radius * 1.25, 1, radius * 1.25); m.position.y = 0.02; m.renderOrder = -1;
  return m;
}

export function glowSprite(color, size, opacity = 0.8) {
  const s = new THREE.Sprite(cached(`spr${color}${opacity}`, () => new THREE.SpriteMaterial({ map: radialTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })));
  s.scale.set(size, size, 1);
  return s;
}
