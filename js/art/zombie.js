// Смешные зелёные зомби. Каждый = 1 draw call: тело с тенью (анимация в вершинном шейдере).
import * as THREE from 'three';
import { cached, merge, ball, rbox, box, cyl, cone, cap, torus, part, gradientMap, withDetail } from './util.js';

const EYE = '#241c3d', WHITE = '#ffffff';
// limb: 0 тело, 1 нога Л, 2 нога П, 3 рука Л, 4 рука П, 5 голова, 6 тень, 7 ледяная глыба (скрыта, пока не заморожен)
// Тень вшита в геометрию (цвет RGBA), поэтому зомби = 1 draw call.
const limb = (p, id) => { p.limb = id; return p; };

const SHIRTS = { normal: ['#4f8fe8', '#e86a4f', '#9b6fe0'], fast: ['#ff9d2e'], tank: ['#7a5bb5', '#5a6fa8'] };

function build(kind, variant) {
  const skin = { normal: '#86d957', fast: '#b6e84a', tank: '#5cbf6a' }[kind];
  const dark = { normal: '#5aa83a', fast: '#86b52e', tank: '#3d9250' }[kind];
  const shirt = SHIRTS[kind][variant], pants = kind === 'fast' ? '#3a3552' : '#6b5a8f';
  const tank = kind === 'tank', fast = kind === 'fast';
  const w = tank ? 1.45 : fast ? 0.82 : 1;
  const out = [];
  const add = (id, ...gs) => gs.forEach(g => out.push(limb(g, id)));

  for (const [id, s] of [[1, 1], [2, -1]]) add(id,
    cap(0.1 * w, 0.2, pants, [s * 0.15 * w, 0.3, 0], undefined, undefined, 8),
    rbox(0.21 * w, 0.14, 0.3, 0.06, '#54402f', [s * 0.15 * w, 0.07, 0.05]));
  add(0,
    cap(0.24 * w, 0.2, shirt, [0, 0.66, 0], undefined, [1, 1, 0.85], 10),
    cyl(0.235 * w, 0.25 * w, 0.14, pants, [0, 0.49, 0], [0, 0, 0], 10, [1, 1, 0.87]),
    cone(0.07, 0.14, skin, [0.12 * w, 0.58, 0.2 * w], [Math.PI * 0.5, 0, 0.4], 3, [1, 0.3, 1]), // дырка на футболке
    box(0.13, 0.13, 0.03, '#ffd23f', [-0.1 * w, 0.72, 0.205 * w], [0, 0, 0.4]));
  for (const [id, s] of [[3, 1], [4, -1]]) add(id,
    cap(0.085 * w, 0.1, shirt, [s * 0.31 * w, 0.82, 0.06], [-1.25, 0, 0], undefined, 8),
    cap(0.07 * w, 0.2, skin, [s * 0.31 * w, 0.85, 0.3], [-1.55, 0, 0], undefined, 8),
    ball(0.1 * w, skin, [s * 0.31 * w, 0.85, 0.48], [1, 0.8, 1], undefined, 8));
  const hy = tank ? 1.25 : 1.2, hr = tank ? 0.36 : 0.34;
  add(5,
    withDetail(1.05, () => ball(hr, skin, [0, hy, 0.02], [1.08, 0.98, 1], undefined, 16)),
    ball(0.075, dark, [-0.38, hy, 0], [1, 1.3, 0.6], undefined, 8), ball(0.075, dark, [0.38, hy, 0], [1, 1.3, 0.6], undefined, 8),
    ball(0.125, WHITE, [-0.13, hy + 0.06, 0.29], [1, 1, 0.6], undefined, 10), ball(0.09, WHITE, [0.15, hy + 0.04, 0.3], [1, 1, 0.6], undefined, 10),
    ball(0.05, EYE, [-0.11, hy + 0.05, 0.37], undefined, undefined, 8), ball(0.038, EYE, [0.14, hy + 0.04, 0.36], undefined, undefined, 8),
    ball(0.11, '#3d2b52', [0.01, hy - 0.16, 0.28], [1.35, 0.6, 0.55], undefined, 10),
    box(0.055, 0.065, 0.04, WHITE, [-0.04, hy - 0.125, 0.345]),
    ball(0.045, '#ff7d9c', [0.07, hy - 0.195, 0.33], [1.2, 0.7, 0.8], undefined, 8),
    ball(0.05, dark, [0.2, hy + 0.22, 0.2], [1, 0.8, 0.5], undefined, 8));
  if (tank) add(5,
    cyl(0.27, 0.36, 0.28, '#aab7d1', [0.03, hy + 0.36, 0], [0, 0, -0.12], 14), torus(0.36, 0.03, '#7d8aa8', [0.012, hy + 0.23, 0], [Math.PI / 2, -0.12, 0], Math.PI * 2, undefined, 14),
    torus(0.33, 0.015, '#7d8aa8', [0, hy + 0.08, 0.04], [0, Math.PI / 2, 0], Math.PI, undefined, 14));
  else if (fast) add(5,
    torus(hr * 1.01, 0.045, '#ff4b4b', [0, hy + 0.17, 0.0], [Math.PI / 2 - 0.1, 0, 0]),
    cone(0.09, 0.36, '#ff5fb0', [0, hy + 0.42, -0.02], [-0.4, 0, 0]), cone(0.08, 0.28, '#ff5fb0', [0, hy + 0.35, -0.18], [-1, 0, 0]), cone(0.07, 0.24, '#ff5fb0', [0, hy + 0.37, 0.14], [0.2, 0, 0]));
  else if (variant === 2) add(5, // мозг-бантик
    ball(0.14, '#ff9fc0', [-0.07, hy + 0.34, -0.02], undefined, undefined, 10), ball(0.14, '#ff9fc0', [0.09, hy + 0.33, -0.02], undefined, undefined, 10), ball(0.1, '#ff8ab2', [0, hy + 0.39, 0.06], undefined, undefined, 8));
  else add(5,
    cone(0.07, 0.24, '#3f6b2c', [0, hy + 0.4, 0], [0, 0, 0.3], 6), cone(0.065, 0.2, '#3f6b2c', [-0.12, hy + 0.36, 0], [0, 0, 0.8], 6), cone(0.06, 0.18, '#3f6b2c', [0.12, hy + 0.36, 0.02], [0.2, 0, -0.7], 6));
  out.push(limb(part(blob(tank ? 0.68 : fast ? 0.5 : 0.52), null), 6));
  out.push(limb(part(iceBlock(), null, [0, 0, 0.1], [0, 0.3, 0], tank ? [1.35, 1.1, 1.1] : fast ? [0.9, 1.04, 1] : [1, 1, 1]), 7));
  return merge(out, false, true);
}

// полупрозрачная гранёная глыба льда вокруг зомби
function iceBlock() {
  const side = new THREE.CylinderGeometry(0.44, 0.55, 1.38, 6, 1, true).translate(0, 0.69, 0).toNonIndexed();
  const top = new THREE.ConeGeometry(0.44, 0.36, 6, 1, true).translate(0, 1.56, 0).toNonIndexed();
  const pos = [...side.attributes.position.array, ...top.attributes.position.array], col = [], nor = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tint = new THREE.Color();
  for (let i = 0; i < pos.length; i += 9) {
    a.fromArray(pos, i); b.fromArray(pos, i + 3); c.fromArray(pos, i + 6);
    b.sub(a); c.sub(a); b.cross(c).normalize();
    const light = Math.max(0, b.x * -0.5 + b.y * 0.6 + b.z * 0.6); // светлые и тёмные грани
    tint.set('#4aa8ee').lerp(new THREE.Color('#eafaff'), light);
    for (let j = 0; j < 3; j++) { nor.push(b.x, b.y, b.z); col.push(tint.r, tint.g, tint.b, 0.42 + 0.22 * light); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

// мягкий кружок-тень: центр и два кольца с убывающей прозрачностью
function blob(R) {
  const N = 10, pos = [], col = [], nor = [];
  const rings = [[0, 0.44], [0.6, 0.27], [1, 0]];
  const v = (k, i) => { const [r, a] = rings[k], t = i / N * Math.PI * 2; pos.push(Math.cos(t) * r * R, 0.02, -Math.sin(t) * r * R); col.push(0, 0, 0, a); nor.push(0, 1, 0); };
  for (let i = 0; i < N; i++) {
    v(0, 0); v(1, i); v(1, i + 1);
    v(1, i); v(2, i); v(2, i + 1); v(1, i); v(2, i + 1); v(1, i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

const VERT = `
attribute float aLimb;
uniform float uPhase;
uniform float uWalk;
uniform float uFrost;
vec3 zRot(vec3 p, vec3 c, float a) { p -= c; float s = sin(a), k = cos(a); p = vec3(p.x, p.y * k - p.z * s, p.y * s + p.z * k); return p + c; }
void zPose(inout vec3 p, bool isNormal) {
  vec3 c = vec3(0.0); float a = 0.0;
  float s = sin(uPhase);
  if (aLimb > 5.5) return;
  if (aLimb > 0.5 && aLimb < 2.5) { a = (aLimb < 1.5 ? s : -s) * 0.7 * uWalk; c = vec3(0.0, 0.48, 0.0); }
  else if (aLimb > 2.5 && aLimb < 4.5) { a = (aLimb < 3.5 ? -s : s) * 0.22 + 0.05 * sin(uPhase * 0.7); c = vec3(0.0, 0.85, 0.0); }
  else if (aLimb > 4.5) { a = 0.08 * sin(uPhase * 0.5 + 1.0); c = vec3(0.0, 0.95, 0.0); }
  if (isNormal) c = vec3(0.0);
  p = zRot(p, c, a);
  if (aLimb < 0.5 || aLimb > 2.5) {
    float w = sin(uPhase) * 0.09 * (0.35 + uWalk);
    float ys = sin(w), yc = cos(w);
    vec3 o = isNormal ? vec3(0.0) : vec3(0.0, 0.45, 0.0);
    p -= o; p = vec3(p.x * yc - p.y * ys, p.x * ys + p.y * yc, p.z); p += o;
    if (!isNormal) p.y += abs(cos(uPhase)) * 0.06 * uWalk;
  }
}`;

function material() {
  const u = { uPhase: { value: Math.random() * 6.28 }, uWalk: { value: 0 }, uFlash: { value: 0 }, uFrost: { value: 0 } };
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap(), transparent: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + VERT)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n zPose(objectNormal, true);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n zPose(transformed, false);\n if (aLimb > 6.5) transformed *= step(0.99, uFrost);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlash;\nuniform float uFrost;')
      .replace('#include <opaque_fragment>', 'float solidPx = step(0.99, diffuseColor.a);\n outgoingLight = mix(outgoingLight, vec3(0.25, 0.62, 1.0) * (0.35 + dot(outgoingLight, vec3(0.5))), uFrost * 0.8 * solidPx);\n outgoingLight = mix(outgoingLight, vec3(1.0), uFlash * solidPx);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'zombie';
  return { m, u };
}

// Пул материалов: удалённые из сцены зомби не копят новые программы
const zombieGeo = (kind, variant) => cached(`zombie${kind}${variant}`, () => withDetail(kind === 'tank' ? 0.64 : 0.7, () => build(kind, variant)));
// Заранее построить все варианты (для прогрева)
export const zombieGeometries = () => Object.keys(SHIRTS).flatMap(k => SHIRTS[k].map((_, v) => zombieGeo(k, v)));

export function createZombie(kind = 'normal') {
  if (!SHIRTS[kind]) kind = 'normal';
  const geo = zombieGeo(kind, Math.random() * SHIRTS[kind].length | 0);
  const { m, u } = material();
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geo, m); group.add(mesh);
  const base = kind === 'tank' ? 1.18 : kind === 'fast' ? 0.95 : 1.08;
  mesh.scale.setScalar(base);
  const speed = kind === 'fast' ? 13 : kind === 'tank' ? 5.5 : 8;
  let flash = 0, frost = 0;
  return {
    group,
    update(dt, st) {
      const walk = frost >= 1 ? 0 : st ? st.walk || 0 : 0;
      u.uWalk.value = walk;
      if (frost < 1) u.uPhase.value += dt * (2 + walk * speed) * (1 - frost * 0.7);
      if (flash > 0) {
        flash = Math.max(0, flash - dt);
        u.uFlash.value = flash > 0 ? 0.85 : 0;
        const k = 1 + flash * 1.5; mesh.scale.set(base * k, base * (2 - k), base * k);
      }
    },
    hit() { flash = 0.1; u.uFlash.value = 0.85; },
    // 0 обычный, 0.5 замедленный (голубой), 1 в ледяной глыбе
    setFrost(f) { frost = f < 0 ? 0 : f > 1 ? 1 : f; u.uFrost.value = frost; },
    reset() { flash = 0; frost = 0; u.uFlash.value = 0; u.uFrost.value = 0; u.uWalk.value = 0; mesh.scale.setScalar(base); },
  };
}
