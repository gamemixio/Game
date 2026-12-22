// Общие помощники арта: склейка примитивов с vertex colors, кэш геометрий и материалов.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const geoCache = new Map();
export const cached = (key, fn) => { let v = geoCache.get(key); if (v === undefined) { v = fn(); geoCache.set(key, v); } return v; };
export const uncache = key => { const v = geoCache.get(key); geoCache.delete(key); return v; };

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const _n = new THREE.Matrix3(), colors = new Map();
const rgb = c => { let v = colors.get(c); if (!v) colors.set(c, v = new THREE.Color(c)); return v; };

// Деталь — лёгкое описание (геометрия-образец, цвет, матрица); копии вершин делает только merge().
export function part(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const sc = typeof s === 'number' ? _s.set(s, s, s) : _s.set(s[0], s[1], s[2]);
  return { geo, color, matrix: new THREE.Matrix4().compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), sc) };
}

// Уровень детализации: D=1 — крупные объекты вблизи; D<1 — мелочь и декор вдали (меньше треугольников).
let D = 1;
export function withDetail(d, fn) { const prev = D; D = d; try { return fn(); } finally { D = prev; } }
const byR = (r, a, b, c, d, e) => (r < 0.07 ? a : r < 0.15 ? b : r < 0.35 ? c : r < 0.7 ? d : e);
const lod = (n, min = 4) => Math.max(min, Math.round(n * D));

export function ball(r, color, p, s, rot, seg = 14) {
  if (D <= 0.6) { // декор: икосаэдр 20 или 80 треугольников, нормали сглажены
    const det = r < 0.15 ? 0 : 1;
    return part(cached(`ib${r},${det}`, () => new THREE.IcosahedronGeometry(r, det)), color, p, rot, s);
  }
  const w = r >= 0.38 && seg >= 20 ? lod(18) : lod(Math.min(seg, byR(r, 6, 8, 11, 13, 16)), 5);
  const h = Math.max(4, Math.round(w * 0.68));
  return part(cached(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h)), color, p, rot, s);
}
export function rbox(w, h, d, rad, color, p, rot, s) {
  if (Math.max(w, h, d) * D < 0.15) return box(w, h, d, color, p, rot, s);
  return part(cached(`rb${w},${h},${d},${rad}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(rad, w / 2.01, h / 2.01, d / 2.01))), color, p, rot, s);
}
export const box = (w, h, d, color, p, rot, s) => part(cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), color, p, rot, s);
export const plane = (w, h, color, p, rot) => part(cached(`pl${w},${h}`, () => new THREE.PlaneGeometry(w, h)), color, p, rot);
const radial = (r, seg, min) => lod(Math.min(seg, byR(r, 6, 8, 10, 14, 18)), min);
export function cyl(rt, rb, h, color, p, rot, seg = 12, s) {
  const n = radial(Math.max(rt, rb), seg, seg < 5 ? seg : 5);
  return part(cached(`c${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n)), color, p, rot, s);
}
export function cone(r, h, color, p, rot, seg = 10, s) {
  const n = radial(r, seg, seg < 5 ? seg : 5);
  return part(cached(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n)), color, p, rot, s);
}
export function cap(r, len, color, p, rot, s, seg = 10) {
  const n = lod(Math.min(seg, byR(r, 6, 8, 10, 10, 12)), 5);
  return part(cached(`cp${r},${len},${n}`, () => new THREE.CapsuleGeometry(r, len, 2, n)), color, p, rot, s);
}
export function torus(R, t, color, p, rot, arc = Math.PI * 2, s, seg = 20) {
  const rs = t < 0.03 || D < 0.8 ? 4 : t < 0.1 ? 5 : 6;
  const ts = Math.max(5, Math.ceil(lod(Math.min(seg, R < 0.15 ? 10 : R < 0.5 ? 16 : 26), 8) * arc / (Math.PI * 2)));
  return part(cached(`t${R},${t},${arc},${rs},${ts}`, () => new THREE.TorusGeometry(R, t, rs, ts, arc)), color, p, rot, s);
}
export const poly = (r, color, p, s, rot, detail = 0) => part(cached(`i${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)), color, p, rot, s);
export const rock = (r, color, p, s, rot) => part(cached(`d${r}`, () => new THREE.DodecahedronGeometry(r, 0)), color, p, rot, s);

// Склеивает детали в одну ИНДЕКСИРОВАННУЮ геометрию (меньше вершинной работы на видеокарте).
// outline=true: geometry.userData.out — те же вершины, но без мелких деталей (для контура).
// rgba: цвет с альфой. Деталь с color=null берёт цвета образца; part.limb → атрибут aLimb.
export function merge(parts, outline = false, rgba = false) {
  let nv = 0, ni = 0, limbs = false;
  for (const p of parts) {
    const n = p.geo.attributes.position.count;
    nv += n; ni += p.geo.index ? p.geo.index.count : n;
    if (p.limb !== undefined) limbs = true;
  }
  const cs = rgba ? 4 : 3, Index = nv > 65535 ? Uint32Array : Uint16Array;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * cs);
  const limb = limbs ? new Float32Array(nv) : null, idx = new Index(ni);
  const big = outline ? [] : null;
  let v = 0, k = 0, bigCount = 0;
  for (const p of parts) {
    const g = p.geo, sp = g.attributes.position.array, sn = g.attributes.normal.array, n = g.attributes.position.count;
    const e = p.matrix.elements, ne = _n.getNormalMatrix(p.matrix).elements;
    const c = p.color === null ? null : rgb(p.color), sc = c ? null : g.attributes.color;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) {
      const x = sp[i * 3], y = sp[i * 3 + 1], z = sp[i * 3 + 2], o = (v + i) * 3;
      const px = e[0] * x + e[4] * y + e[8] * z + e[12], py = e[1] * x + e[5] * y + e[9] * z + e[13], pz = e[2] * x + e[6] * y + e[10] * z + e[14];
      pos[o] = px; pos[o + 1] = py; pos[o + 2] = pz;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
      const a = sn[i * 3], b = sn[i * 3 + 1], d = sn[i * 3 + 2];
      const nx = ne[0] * a + ne[3] * b + ne[6] * d, ny = ne[1] * a + ne[4] * b + ne[7] * d, nz = ne[2] * a + ne[5] * b + ne[8] * d;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nor[o] = nx / l; nor[o + 1] = ny / l; nor[o + 2] = nz / l;
      const q = (v + i) * cs;
      if (c) { col[q] = c.r; col[q + 1] = c.g; col[q + 2] = c.b; if (rgba) col[q + 3] = 1; }
      else for (let j = 0; j < cs; j++) col[q + j] = sc.array[i * cs + j];
      if (limb) limb[v + i] = p.limb || 0;
    }
    const si = g.index ? g.index.array : null, m = si ? g.index.count : n, start = k;
    for (let i = 0; i < m; i++) idx[k++] = v + (si ? si[i] : i);
    if (big) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
      let r2 = 0;
      for (let i = v; i < v + n; i++) { const dx = pos[i * 3] - cx, dy = pos[i * 3 + 1] - cy, dz = pos[i * 3 + 2] - cz; r2 = Math.max(r2, dx * dx + dy * dy + dz * dz); }
      if (r2 > 0.09 * 0.09) { big.push(start, k); bigCount += k - start; }
    }
    v += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, cs));
  if (limb) out.setAttribute('aLimb', new THREE.BufferAttribute(limb, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  if (big && bigCount && bigCount < ni) {
    const oi = new Index(bigCount);
    for (let i = 0, o = 0; i < big.length; i += 2) { oi.set(idx.subarray(big[i], big[i + 1]), o); o += big[i + 1] - big[i]; }
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) g.setAttribute(name, out.attributes[name]);
    g.setIndex(new THREE.BufferAttribute(oi, 1));
    g.boundingSphere = out.boundingSphere;
    out.userData.out = g;
  }
  return out;
}

// Неподвижная деталь внутри модели: матрица считается один раз, а не каждый кадр.
export function freeze(o) { o.updateMatrix(); o.matrixAutoUpdate = false; return o; }

// ---------- материалы ----------
export const gradientMap = () => cached('grad', () => {
  const t = new THREE.DataTexture(new Uint8Array([150, 175, 235, 255, 255]), 5, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
});
export const toon = () => cached('mToon', () => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() }));
export const glow = () => cached('mGlow', () => new THREE.MeshBasicMaterial({ vertexColors: true }));
export const flash = () => cached('mFlash', () => new THREE.MeshBasicMaterial({ color: '#ffffff' }));
// Один шейдер на все толщины контура (толщина — uniform), чтобы не компилировать несколько.
export function outlineMat(t = 0.025) {
  return cached('mOut' + t, () => {
    const m = new THREE.MeshBasicMaterial({ color: '#241c3d', side: THREE.BackSide }), u = { value: t };
    m.onBeforeCompile = sh => {
      sh.uniforms.uOutline = u;
      sh.vertexShader = 'uniform float uOutline;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * uOutline;');
    };
    m.customProgramCacheKey = () => 'outline';
    return m;
  });
}
export const addMesh = (parent, geo, mat = toon()) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
export function outlined(parent, geo, t = 0.025) {
  const m = addMesh(parent, geo);
  freeze(addMesh(m, geo.userData.out || geo, outlineMat(t))).userData.outline = true;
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
