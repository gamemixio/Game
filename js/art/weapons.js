// Модели оружия (ствол в +Z, хват около начала координат), подбираемые предметы, снаряды и эффекты.
import * as THREE from 'three';
import { cached, merge, ball, rbox, box, cyl, cone, cap, torus, poly, rock, freeze, toon, glow, outlineMat, addMesh, glowSprite, shadow, radialTex } from './util.js';
import { WEAPON_META } from './meta.js';

const HP = Math.PI / 2;
const zc = (rt, rb, h, color, p, seg = 12) => cyl(rt, rb, h, color, p, [HP, 0, 0], seg); // цилиндр вдоль Z (rt спереди)
const WOOD = '#a8662b', WOOD2 = '#c98a45', STEEL = '#cdd8ec', DARK = '#3b3f5c';

const DEFS = {
  stone: () => ({ solid: [rock(0.26, '#a9b4c6', [0, 0.02, 0.1], [1.05, 0.9, 1.1], [0.4, 0.3, 0]), rock(0.1, '#c9d2e2', [0.1, 0.16, 0.14]), rock(0.08, '#818ca4', [-0.15, -0.08, 0.2])] }),
  spear: () => ({ solid: [
    zc(0.04, 0.04, 1.3, WOOD2, [0, 0, 0.15]), cone(0.12, 0.34, STEEL, [0, 0, 0.95], [HP, 0, 0], 4),
    zc(0.07, 0.07, 0.12, '#ff5c5c', [0, 0, 0.74]),
    box(0.02, 0.22, 0.18, '#ffd23f', [0, 0.11, -0.42], [-0.5, 0, 0]), box(0.02, 0.22, 0.18, '#ff8a3d', [0, -0.11, -0.42], [0.5, 0, 0]),
  ] }),
  bow: () => ({ solid: [
    torus(0.46, 0.04, '#c8702e', [0, 0, -0.18], [0, -HP, -Math.PI * 0.38], Math.PI * 0.76),
    box(0.012, 0.85, 0.012, '#fff4d6', [0, 0, 0]), zc(0.022, 0.022, 0.62, '#f2d9a0', [0, 0, 0.29]),
    cone(0.07, 0.18, '#7ccf4a', [0, 0, 0.66], [HP, 0, 0], 4), box(0.015, 0.14, 0.14, '#ff5c7a', [0, 0, 0.0], [0.8, 0, 0]),
    zc(0.06, 0.06, 0.16, '#7ccf4a', [0, 0, 0.27]),
  ] }),
  crossbow: () => ({ solid: [
    rbox(0.14, 0.13, 0.82, 0.04, WOOD, [0, 0, 0.08]), rbox(0.1, 0.2, 0.14, 0.04, WOOD, [0, -0.12, -0.2], [-0.35, 0, 0]),
    torus(0.42, 0.045, '#2fc7b0', [0, 0.04, 0.07], [HP, 0, Math.PI * 0.14], Math.PI * 0.72),
    box(0.76, 0.014, 0.014, '#ffffff', [0, 0.05, 0.24]), zc(0.022, 0.022, 0.6, STEEL, [0, 0.09, 0.3]),
    cone(0.06, 0.16, STEEL, [0, 0.09, 0.66], [HP, 0, 0], 4), rbox(0.18, 0.08, 0.1, 0.02, '#2fc7b0', [0, 0, 0.45]),
  ] }),
  boomerang: () => {
    const solid = [ball(0.13, '#ffb02e', [0, 0, 0.3], [1.1, 0.45, 1.1])];
    for (const k of [1, -1]) { // два плеча под прямым углом, сходятся в локте спереди
      const at = d => [k * d * 0.766, 0, 0.3 - d * 0.643], r = [0, -k * 0.873, 0];
      solid.push(rbox(0.19, 0.11, 0.6, 0.05, '#ffb02e', at(0.29), r), rbox(0.205, 0.122, 0.11, 0.02, '#e2452f', at(0.52), r), rbox(0.205, 0.122, 0.07, 0.02, '#fff4d6', at(0.38), r));
    }
    return { solid };
  },
  shotgun: () => ({ solid: [
    zc(0.09, 0.09, 0.72, '#aab5cc', [0.085, 0.05, 0.38]), zc(0.09, 0.09, 0.72, '#aab5cc', [-0.085, 0.05, 0.38]),
    zc(0.11, 0.11, 0.07, DARK, [0.085, 0.05, 0.74]), zc(0.11, 0.11, 0.07, DARK, [-0.085, 0.05, 0.74]),
    rbox(0.3, 0.17, 0.24, 0.05, '#e2452f', [0, 0.03, -0.04]), rbox(0.24, 0.13, 0.26, 0.05, WOOD2, [0, -0.07, 0.3]),
    rbox(0.18, 0.2, 0.42, 0.07, WOOD, [0, -0.08, -0.34], [-0.28, 0, 0]), box(0.31, 0.06, 0.08, '#ffd23f', [0, 0.03, -0.04]),
  ] }),
  freezer: () => ({ solid: [
    rbox(0.24, 0.24, 0.52, 0.09, '#f4f8ff', [0, 0, -0.05]), rbox(0.1, 0.24, 0.13, 0.04, '#3d6fb5', [0, -0.2, -0.14], [0.3, 0, 0]),
    zc(0.2, 0.09, 0.26, '#6fbcf0', [0, 0, 0.36], 8), torus(0.2, 0.035, '#f4f8ff', [0, 0, 0.49], undefined, undefined, undefined, 8),
    cap(0.14, 0.16, '#8fd8ff', [0, 0.23, -0.1], [HP, 0, 0]), torus(0.145, 0.028, '#3d6fb5', [0, 0.23, -0.1]),
  ], lit: [
    cone(0.075, 0.26, '#e6faff', [0, 0, 0.6], [HP, 0, 0], 6), cone(0.055, 0.2, '#bfe9ff', [0.13, 0.08, 0.55], [HP, 0, -0.5], 5),
    cone(0.055, 0.2, '#bfe9ff', [-0.13, 0.08, 0.55], [HP, 0, 0.5], 5), cone(0.055, 0.2, '#bfe9ff', [0, -0.15, 0.55], [HP + 0.5, 0, 0], 5),
  ] }),
  lightning: () => ({ solid: [
    zc(0.05, 0.05, 0.9, DARK, [0, 0, 0.05]), rbox(0.2, 0.2, 0.26, 0.07, '#8b5cf6', [0, 0, -0.26]), rbox(0.09, 0.22, 0.12, 0.04, DARK, [0, -0.19, -0.26], [0.3, 0, 0]),
    torus(0.2, 0.038, '#ffd23f', [0, 0, 0.14]), torus(0.16, 0.035, '#ffd23f', [0, 0, 0.3]), torus(0.12, 0.032, '#ffd23f', [0, 0, 0.45]),
    cone(0.05, 0.26, '#ffd23f', [0, 0.2, -0.26], [-0.5, 0, 0], 4),
  ], lit: [ball(0.15, '#c9a6ff', [0, 0, 0.66]), ball(0.085, '#ffffff', [0, 0.07, 0.72])] }),
  mortar: () => ({ solid: [
    cyl(0.25, 0.22, 0.68, '#4a6fd8', [0, 0.1, 0.12], [1.05, 0, 0], 14), cyl(0.3, 0.3, 0.12, '#2f4796', [0, 0.27, 0.4], [1.05, 0, 0], 14),
    cyl(0.215, 0.215, 0.03, '#1d1636', [0, 0.305, 0.458], [1.05, 0, 0], 14), ball(0.23, '#2f4796', [0, -0.07, -0.17]),
    rbox(0.1, 0.24, 0.13, 0.04, WOOD, [0, -0.2, 0.02], [0.3, 0, 0]), cyl(0.262, 0.262, 0.09, '#ffd23f', [0, 0.09, 0.1], [1.05, 0, 0], 14),
    ball(0.11, DARK, [0, 0.34, 0.52]),
  ] }),
  laser: () => ({ solid: [
    rbox(0.2, 0.24, 0.68, 0.08, '#f4f6ff', [0, 0.02, -0.04]), rbox(0.1, 0.25, 0.13, 0.04, '#1f7f99', [0, -0.19, -0.16], [0.3, 0, 0]),
    zc(0.055, 0.08, 0.36, '#3d4a80', [0, 0.02, 0.46]), box(0.05, 0.17, 0.3, '#21b8d8', [0, 0.21, -0.14], [-0.3, 0, 0]),
    box(0.3, 0.05, 0.22, '#21b8d8', [0, -0.02, -0.28]),
  ], lit: [
    torus(0.12, 0.024, '#2fe6ff', [0, 0.02, 0.42]), torus(0.095, 0.02, '#2fe6ff', [0, 0.02, 0.55]), poly(0.1, '#d6fbff', [0, 0.02, 0.7], [0.8, 0.8, 1.4]),
    box(0.212, 0.045, 0.46, '#2fe6ff', [0, 0.04, -0.04]),
  ] }),
};

const geos = id => cached('wpn' + id, () => {
  const d = (DEFS[id] || DEFS.stone)(), solid = merge(d.solid, true);
  if (id === 'boomerang') solid.rotateX(-1.15).rotateZ(-0.35).translate(0, 0.14, 0.04); // в руке стоит почти вертикально, видна «галочка»
  return { solid, lit: d.lit ? merge(d.lit) : null };
});

export function createWeapon(id, { outline = true } = {}) {
  const g = new THREE.Group(), d = geos(id);
  const m = freeze(addMesh(g, d.solid, toon()));
  if (outline) freeze(addMesh(m, d.solid.userData.out || d.solid, outlineMat(0.018)));
  if (d.lit) freeze(addMesh(g, d.lit, glow()));
  g.userData.tip = { stone: 0.35, spear: 1.1, bow: 0.7, crossbow: 0.72, boomerang: 0.5, shotgun: 0.78, freezer: 0.7, lightning: 0.72, mortar: 0.55, laser: 0.74 }[id] || 0.6;
  return g;
}

export function createWeaponPickup(id) {
  const group = new THREE.Group(), color = WEAPON_META[id]?.color || '#ffd23f';
  group.add(shadow(0.75));
  const ped = cached('ped' + color, () => merge([
    cyl(0.62, 0.72, 0.2, '#514a7a', [0, 0.1, 0], [0, 0, 0], 20), cyl(0.54, 0.56, 0.1, color, [0, 0.24, 0], [0, 0, 0], 20),
    cyl(0.42, 0.42, 0.04, '#ffffff', [0, 0.3, 0], [0, 0, 0], 20),
  ]));
  freeze(addMesh(group, ped));
  const spin = new THREE.Group(); group.add(spin);
  spin.position.y = 1.1;
  const w = createWeapon(id); w.scale.setScalar(1.25); w.rotation.x = -0.35; w.position.z = -0.12; spin.add(w);
  const halo = glowSprite(color, 2.1, 0.75); halo.position.y = 1.1; group.add(halo);
  const ring = addMesh(group, cached('pring' + color, () => merge([torus(0.78, 0.04, color, [0, 0, 0], [HP, 0, 0], Math.PI * 2, undefined, 32)])), glow());
  ring.position.y = 0.3;
  let t = Math.random() * 6;
  return { group, update(dt) {
    t += dt;
    spin.rotation.y = t * 1.8; spin.position.y = 1.12 + Math.sin(t * 3) * 0.12;
    ring.position.y = 0.3 + (t * 0.8 % 1) * 1.4; const k = 1 - (t * 0.8 % 1) * 0.55; ring.scale.set(k, 1, k);
  } };
}

// ---------- снаряды (летят в +Z) ----------
const SHOTS = {
  stone: () => [rock(0.17, '#c3ccdd', [0, 0, 0])],
  spear: () => [zc(0.03, 0.03, 0.8, WOOD2, [0, 0, 0]), cone(0.09, 0.24, '#e8eef8', [0, 0, 0.5], [HP, 0, 0], 4)],
  bow: () => [zc(0.025, 0.025, 0.6, '#ffe7a8', [0, 0, 0]), cone(0.08, 0.2, '#9cf060', [0, 0, 0.38], [HP, 0, 0], 4), box(0.012, 0.16, 0.14, '#ff5c7a', [0, 0, -0.28]), box(0.16, 0.012, 0.14, '#ff5c7a', [0, 0, -0.28])],
  crossbow: () => [zc(0.04, 0.04, 0.42, '#aef5e8', [0, 0, 0]), cone(0.1, 0.22, '#2fe0c6', [0, 0, 0.3], [HP, 0, 0], 4), box(0.2, 0.02, 0.1, '#2fc7b0', [0, 0, -0.2])],
  boomerang: () => {
    const out = [ball(0.1, '#ffc94d', [0, 0, 0.16], [1.1, 0.45, 1.1], undefined, 8)];
    for (const k of [1, -1]) {
      const at = d => [k * d * 0.766, 0, 0.16 - d * 0.643], r = [0, -k * 0.873, 0];
      out.push(rbox(0.15, 0.09, 0.48, 0.04, '#ffc94d', at(0.23), r), rbox(0.165, 0.1, 0.1, 0.02, '#e2452f', at(0.42), r));
    }
    return out;
  },
  shotgun: () => [poly(0.14, '#ffd23f', [0, 0, 0]), poly(0.075, '#fff6c4', [0, 0.1, 0.04]), cone(0.11, 0.46, '#ff5c1f', [0, 0, -0.28], [-HP, 0, 0], 5)],
  freezer: () => [poly(0.15, '#e6faff', [0, 0, 0], [0.7, 0.7, 1.7]), box(0.46, 0.05, 0.07, '#8fd8ff', [0, 0, 0]), box(0.07, 0.46, 0.05, '#8fd8ff', [0, 0, 0]), cone(0.09, 0.36, '#6fbcf0', [0, 0, -0.34], [-HP, 0, 0], 5)],
  lightning: () => [poly(0.11, '#ffffff', [0, 0, 0]), cone(0.1, 0.36, '#a06bff', [0, 0, -0.2], [-HP, 0, 0], 5)],
  mortar: () => [ball(0.24, '#2f4796', [0, 0, 0]), torus(0.24, 0.035, '#ffd23f', [0, 0, 0], [HP, 0, 0]), cyl(0.07, 0.08, 0.12, '#aab5cc', [0, 0.25, 0]), ball(0.07, '#fff2a8', [0, 0.35, 0])],
  laser: () => [zc(0.06, 0.06, 1.2, '#2fe6ff', [0, 0, 0], 6), zc(0.085, 0.085, 0.24, '#e6fdff', [0, 0, 0.55], 6)],
};

// Снаряд. Бумеранг и осколок льда крутятся сами; у мортирного тень остаётся на земле,
// когда логика поднимает group.position.y по дуге (наклонять group не нужно).
export function createProjectile(id) {
  const geo = cached('shot' + id, () => merge((SHOTS[id] || SHOTS.stone)()));
  const solid = id === 'stone' || id === 'spear' || id === 'boomerang' || id === 'mortar';
  const g = new THREE.Group();
  const m = freeze(addMesh(g, geo, solid ? toon() : glow()));
  let shade = null, spin = 0, axis = 'y';
  if (id === 'boomerang') { freeze(addMesh(m, geo, outlineMat(0.025))); spin = 0.018; m.scale.setScalar(1.15); }
  if (id === 'freezer') { spin = 0.006; axis = 'z'; }
  if (id === 'mortar') { freeze(addMesh(m, geo, outlineMat(0.025))); shade = shadow(0.45, 0.4); g.add(shade); spin = 0.007; axis = 'x'; }
  if (spin) {
    m.matrixAutoUpdate = true;
    const phase = Math.random() * 6;
    g.updateMatrixWorld = function (force) {
      m.rotation[axis] = performance.now() * spin + phase;
      if (shade) shade.position.y = 0.03 - this.position.y;
      THREE.Group.prototype.updateMatrixWorld.call(this, force);
    };
  }
  return g;
}

// ---------- эффекты ----------
// Всё в мировых координатах: group добавляется в сцену в нуле. update() не выделяет память.
const UP_BEAM = 1.1;
const fxMat = (color, opacity, additive = false) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });

// Луч лазера: set(x0, z0, x1, z1, power 0..1), update(dt). power=0 - луч не виден.
export function createBeam() {
  const group = new THREE.Group(), geo = cached('beamGeo', () => new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(HP));
  const outer = addMesh(group, geo, cached('beamOut', () => fxMat('#12c8f0', 0.55)));
  const core = addMesh(group, geo, cached('beamCore', () => new THREE.MeshBasicMaterial({ color: '#eaffff' })));
  const end = glowSprite('#8ff4ff', 1.5, 0.7); group.add(end); // вспышка на конце (3 draw calls на весь луч)
  for (const o of group.children) o.renderOrder = 2;
  let t = 0, power = 0, len = 1;
  function apply() {
    const w = power * (1 + Math.sin(t * 23) * 0.07 + Math.sin(t * 37) * 0.05); // мягкое мерцание толщины
    group.visible = power > 0.02;
    outer.scale.set(0.2 * w + 0.03, 0.2 * w + 0.03, len);
    core.scale.set(0.075 * w + 0.01, 0.075 * w + 0.01, len);
    end.scale.setScalar(0.6 + 1.0 * w);
  }
  group.visible = false;
  return {
    group,
    set(x0, z0, x1, z1, p = 1) {
      const dx = x1 - x0, dz = z1 - z0;
      len = Math.hypot(dx, dz) || 0.01; power = Math.max(0, Math.min(1, p));
      outer.position.set((x0 + x1) / 2, UP_BEAM, (z0 + z1) / 2); core.position.copy(outer.position);
      outer.rotation.y = core.rotation.y = Math.atan2(dx, dz);
      end.position.set(x1, UP_BEAM, z1);
      apply();
    },
    update(dt) { t += dt; apply(); },
    reset() { power = 0; group.visible = false; },
  };
}

// Молния: set(points [x,y,z, ...], count <= 6), update(dt, life 0..1 - прошедшая доля жизни).
const BOLT_PTS = 6, BOLT_SUB = 3, BOLT_SEG = (BOLT_PTS - 1) * BOLT_SUB;
export function createBolt() {
  const group = new THREE.Group(), pts = new Float32Array(BOLT_PTS * 3);
  const pos = new Float32Array(BOLT_SEG * 8 * 3), col = new Float32Array(BOLT_SEG * 8 * 3), idx = new Uint16Array(BOLT_SEG * 12);
  const outerC = new THREE.Color('#8b3dff'), coreC = new THREE.Color('#fbf5ff');
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < BOLT_SEG; i++) {
    const v = (layer * BOLT_SEG + i) * 4, c = layer ? coreC : outerC;
    for (let j = 0; j < 4; j++) col.set([c.r, c.g, c.b], (v + j) * 3);
    idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], (layer * BOLT_SEG + i) * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = addMesh(group, geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2;
  const spark = glowSprite('#b985ff', 0.9, 0.75); spark.visible = false; spark.renderOrder = 3; group.add(spark);
  let count = 0, t = 0, life = 0;
  const noise = n => { const v = Math.sin(n * 127.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  const node = new Float32Array(6);
  function point(seg, sub, out, frame) { // точка излома: середины отрезков смещены
    const a = seg * 3, k = sub / BOLT_SUB, mid = sub > 0 && sub < BOLT_SUB ? 1 : 0, n = seg * 7 + sub * 3 + frame * 13;
    node[out] = pts[a] + (pts[a + 3] - pts[a]) * k + noise(n) * 0.28 * mid;
    node[out + 1] = pts[a + 1] + (pts[a + 4] - pts[a + 1]) * k + noise(n + 1) * 0.2 * mid;
    node[out + 2] = pts[a + 2] + (pts[a + 5] - pts[a + 2]) * k + noise(n + 2) * 0.28 * mid;
  }
  function apply() {
    const frame = (t * 10) | 0, fade = 1 - life * life;
    let v = 0;
    for (let layer = 0; layer < 2; layer++) {
      const w = (layer ? 0.045 : 0.14) * (0.4 + 0.6 * fade);
      for (let i = 0; i < BOLT_SEG; i++) {
        const seg = (i / BOLT_SUB) | 0;
        if (seg >= count - 1) { for (let j = 0; j < 12; j++) pos[v++] = 0; continue; }
        point(seg, i % BOLT_SUB, 0, frame); point(seg, i % BOLT_SUB + 1, 3, frame);
        const dx = node[3] - node[0], dz = node[5] - node[2], l = Math.hypot(dx, dz);
        const sx = l > 1e-4 ? -dz / l * w : w, sz = l > 1e-4 ? dx / l * w : 0, up = layer * 0.02;
        for (let e = 0; e < 6; e += 3) for (let side = 1; side >= -1; side -= 2) {
          pos[v++] = node[e] + sx * side; pos[v++] = node[e + 1] + up; pos[v++] = node[e + 2] + sz * side;
        }
      }
    }
    geo.attributes.position.needsUpdate = true;
    mat.opacity = fade;
    spark.visible = count > 1;
    if (spark.visible) { const e = (count - 1) * 3; spark.position.set(pts[e], pts[e + 1], pts[e + 2]); spark.scale.setScalar(0.5 + 0.9 * fade); }
  }
  return {
    group,
    set(points, n) {
      count = Math.max(0, Math.min(BOLT_PTS, n | 0));
      for (let i = 0; i < count * 3; i++) pts[i] = points[i];
      life = 0; apply();
    },
    update(dt, l = 0) { t += dt; life = Math.max(0, Math.min(1, l)); apply(); },
    reset() { count = 0; life = 0; apply(); },
  };
}

// Синий огонь на земле (свой - не путать с красными зонами опасности): update(dt, life 0..1).
const FLAMES = 10;
export function createFire(radius = 1.5) {
  const group = new THREE.Group();
  const V = FLAMES * 2 * 5; // пирамидка: 4 угла основания + вершина, снаружи и внутри
  const pos = new Float32Array(V * 3), col = new Float32Array(V * 4), idx = new Uint16Array(FLAMES * 2 * 12);
  const outerC = new THREE.Color('#3f5bff'), tipC = new THREE.Color('#8f6bff'), inC = new THREE.Color('#7fe8ff'), whiteC = new THREE.Color('#ffffff');
  for (let i = 0; i < FLAMES * 2; i++) {
    const v = i * 5, inner = i & 1;
    for (let j = 0; j < 5; j++) { const c = j < 4 ? (inner ? inC : outerC) : (inner ? whiteC : tipC); col.set([c.r, c.g, c.b, j < 4 ? 0.88 : inner ? 0.9 : 0.35], (v + j) * 4); }
    for (let j = 0; j < 4; j++) idx.set([v + j, v + 4, v + (j + 1) % 4], i * 12 + j * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const flames = addMesh(group, geo, cached('fireMat', () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })));
  flames.frustumCulled = false; flames.renderOrder = 2;
  const ground = addMesh(group, cached('fireGround', () => new THREE.PlaneGeometry(2, 2).rotateX(-HP)),
    cached('fireGroundMat', () => new THREE.MeshBasicMaterial({ map: radialTex(), color: '#3b46e0', transparent: true, opacity: 0.85, depthWrite: false })));
  ground.position.y = 0.05; ground.renderOrder = -1;
  let t = Math.random() * 6;
  function apply(life) {
    const k = Math.min(1, life / 0.12) * Math.min(1, (1 - life) / 0.3);
    group.visible = k > 0.01;
    ground.scale.setScalar(radius * 1.25 * (0.4 + 0.6 * k));
    for (let i = 0; i < FLAMES * 2; i++) {
      const f = i >> 1, inner = i & 1, a = f * 2.39996, r = f ? Math.sqrt(f / (FLAMES - 1)) * radius * 0.82 : 0;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = (inner ? 0.85 : 1.55) * (0.8 + 0.2 * Math.sin(t * 9 + f * 1.7) + 0.12 * Math.sin(t * 15 + f * 4.1)) * k * (f % 3 ? 0.8 : 1.15);
      const w = (inner ? 0.16 : 0.36) * (0.5 + 0.5 * k), sway = Math.sin(t * 6 + f * 2.3) * 0.1;
      let o = i * 15;
      pos[o++] = x + w; pos[o++] = 0.06; pos[o++] = z;
      pos[o++] = x; pos[o++] = 0.06; pos[o++] = z + w;
      pos[o++] = x - w; pos[o++] = 0.06; pos[o++] = z;
      pos[o++] = x; pos[o++] = 0.06; pos[o++] = z - w;
      pos[o++] = x + sway; pos[o++] = 0.06 + h; pos[o] = z;
    }
    geo.attributes.position.needsUpdate = true;
  }
  apply(0);
  return { group, update(dt, life = 0) { t += dt; apply(Math.max(0, Math.min(1, life))); }, reset() { apply(0); } };
}

// Взрыв: update(dt, t 0..1). Мягкий шар, кольцо по земле и разлетающиеся искры, без белой вспышки на экран.
export function createBlast(radius = 2) {
  const group = new THREE.Group(), R = radius;
  const ballMat = fxMat('#3f8cff', 0.7), coreMat = fxMat('#fff6c4', 0.9), ringMat = fxMat('#4a6bff', 0.9), bitMat = fxMat('#ffffff', 1);
  const sph = cached('blastSph', () => new THREE.IcosahedronGeometry(1, 2));
  const outer = addMesh(group, sph, ballMat), core = addMesh(group, sph, coreMat);
  const ring = addMesh(group, cached('blastRing', () => new THREE.RingGeometry(0.82, 1, 28).rotateX(-HP)), ringMat);
  const bits = addMesh(group, cached('blastBits', () => {
    const parts = [];
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; parts.push(poly(0.085, '#ffffff', [Math.cos(a), i % 2 ? 0.7 : 0.35, Math.sin(a)], [1, 1, 1])); }
    return merge(parts);
  }), bitMat);
  ring.position.y = 0.09;
  for (const o of group.children) o.renderOrder = 2;
  function apply(u) {
    group.visible = u < 0.999;
    const e = 1 - (1 - u) * (1 - u) * (1 - u), fade = 1 - u;
    outer.scale.set(R * (0.3 + 0.7 * e), R * (0.3 + 0.65 * e), R * (0.3 + 0.7 * e)); outer.position.y = 0.6 + 0.6 * e;
    core.scale.setScalar(R * (0.3 + 0.35 * e) * Math.max(0, 1 - u * 1.5)); core.position.y = 1.3;
    ring.scale.setScalar(R * (0.3 + 0.75 * e));
    bits.scale.set(R * (0.4 + 0.8 * e), 1 + 1.6 * Math.sin(u * Math.PI), R * (0.4 + 0.8 * e)); bits.position.y = 0.9;
    ballMat.opacity = 0.65 * fade * fade; coreMat.opacity = 0.9 * fade; ringMat.opacity = 0.9 * fade; bitMat.opacity = fade;
  }
  apply(0);
  return { group, update(dt, u = 0) { apply(Math.max(0, Math.min(1, u))); }, reset() { apply(0); } };
}
