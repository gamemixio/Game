// Модели оружия (ствол в +Z, хват около начала координат), подбираемые предметы и снаряды.
import * as THREE from 'three';
import { cached, merge, ball, rbox, box, cyl, cone, torus, poly, rock, freeze, toon, glow, outlineMat, addMesh, glowSprite, shadow } from './util.js';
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
  blunderbuss: () => ({ solid: [
    rbox(0.16, 0.18, 0.42, 0.06, WOOD, [0, -0.04, -0.28], [-0.25, 0, 0]), rbox(0.12, 0.22, 0.12, 0.05, WOOD, [0, -0.17, -0.02], [0.3, 0, 0]),
    zc(0.11, 0.11, 0.48, '#ffb02e', [0, 0.02, 0.18]), zc(0.23, 0.11, 0.26, '#ffb02e', [0, 0.02, 0.54], 16),
    torus(0.225, 0.035, '#ffd23f', [0, 0.02, 0.67]), zc(0.19, 0.19, 0.02, '#5a3a1a', [0, 0.02, 0.665]),
    zc(0.135, 0.135, 0.07, '#8a5a2b', [0, 0.02, 0.1]), zc(0.135, 0.135, 0.07, '#8a5a2b', [0, 0.02, 0.33]),
    box(0.05, 0.1, 0.1, STEEL, [0, 0.14, -0.04], [-0.4, 0, 0]), torus(0.07, 0.018, '#ffd23f', [0, -0.11, 0.1], [0, HP, 0]),
  ] }),
  minigun: () => {
    const solid = [
      rbox(0.34, 0.34, 0.42, 0.11, '#5b8cff', [0, 0, -0.15]), rbox(0.28, 0.2, 0.3, 0.07, '#ffb02e', [0, -0.24, -0.15]),
      torus(0.15, 0.035, DARK, [0, 0.17, -0.14], [0, HP, 0], Math.PI), ball(0.09, '#ffd23f', [-0.17, 0, -0.15], [0.4, 1, 1]), ball(0.09, '#ffd23f', [0.17, 0, -0.15], [0.4, 1, 1]),
      zc(0.04, 0.04, 0.7, DARK, [0, 0, 0.35]), zc(0.17, 0.17, 0.08, '#6e7894', [0, 0, 0.32], 16), zc(0.17, 0.17, 0.08, '#6e7894', [0, 0, 0.62], 16),
    ];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; solid.push(zc(0.045, 0.045, 0.68, i % 2 ? STEEL : '#aab5cc', [Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.42], 8)); }
    return { solid };
  },
  rocket: () => ({ solid: [
    zc(0.18, 0.18, 0.82, '#4f9d5d', [0, 0.04, 0]), zc(0.23, 0.23, 0.1, '#35704a', [0, 0.04, 0.4], 16), zc(0.23, 0.2, 0.14, '#35704a', [0, 0.04, -0.42], 16),
    cone(0.16, 0.3, '#ff5c5c', [0, 0.04, 0.6], [HP, 0, 0], 14), zc(0.165, 0.165, 0.05, '#ffffff', [0, 0.04, 0.46]),
    rbox(0.08, 0.2, 0.1, 0.03, WOOD, [0, -0.2, 0.02]), rbox(0.08, 0.2, 0.1, 0.03, WOOD, [0, -0.19, 0.24]),
    rbox(0.09, 0.1, 0.22, 0.03, '#ffd23f', [0, 0.27, 0.06]), zc(0.19, 0.19, 0.08, '#ffd23f', [0, 0.04, -0.1]),
  ] }),
  laser: () => ({ solid: [
    rbox(0.22, 0.26, 0.62, 0.09, '#f4f6ff', [0, 0.02, -0.02]), rbox(0.1, 0.25, 0.13, 0.04, '#8d3fb5', [0, -0.19, -0.14], [0.3, 0, 0]),
    zc(0.07, 0.09, 0.3, '#ff4fd8', [0, 0.02, 0.42]), box(0.05, 0.14, 0.26, '#ff4fd8', [0, 0.2, -0.08], [-0.2, 0, 0]),
  ], lit: [
    torus(0.12, 0.025, '#ff7ae6', [0, 0.02, 0.38]), torus(0.1, 0.022, '#ff7ae6', [0, 0.02, 0.5]), ball(0.085, '#ffe0fa', [0, 0.02, 0.62]),
    box(0.232, 0.04, 0.4, '#ff4fd8', [0, 0.04, -0.02]),
  ] }),
  plasma: () => {
    const solid = [rbox(0.3, 0.3, 0.44, 0.12, '#5966a8', [0, 0, -0.18]), rbox(0.11, 0.24, 0.13, 0.04, DARK, [0, -0.2, -0.22], [0.3, 0, 0]), zc(0.13, 0.17, 0.14, STEEL, [0, 0, 0.08])];
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + HP; const c = Math.cos(a), s = Math.sin(a); solid.push(rbox(0.07, 0.07, 0.36, 0.025, STEEL, [c * 0.2, s * 0.2, 0.26], [s * 0.3, -c * 0.3, 0]), rbox(0.06, 0.06, 0.18, 0.02, '#ffd23f', [c * 0.19, s * 0.19, 0.48], [-s * 0.5, c * 0.5, 0])); }
    return { solid, lit: [ball(0.15, '#39e6ff', [0, 0, 0.36]), ball(0.1, '#d8fdff', [0, 0.06, 0.4]), torus(0.17, 0.014, '#aef6ff', [0, 0, 0.36], [0.6, 0.4, 0]), box(0.31, 0.05, 0.2, '#39e6ff', [0, 0.04, -0.18])] };
  },
};

const geos = id => cached('wpn' + id, () => { const d = (DEFS[id] || DEFS.stone)(); return { solid: merge(d.solid, true), lit: d.lit ? merge(d.lit) : null }; });

export function createWeapon(id, { outline = true } = {}) {
  const g = new THREE.Group(), d = geos(id);
  const m = freeze(addMesh(g, d.solid, toon()));
  if (outline) freeze(addMesh(m, d.solid.userData.out || d.solid, outlineMat(0.018)));
  if (d.lit) freeze(addMesh(g, d.lit, glow()));
  g.userData.tip = { stone: 0.35, spear: 1.1, bow: 0.7, crossbow: 0.72, blunderbuss: 0.7, minigun: 0.8, rocket: 0.76, laser: 0.7, plasma: 0.56 }[id] || 0.6;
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
  blunderbuss: () => [ball(0.11, '#ffc94d', [0, 0, 0], undefined, undefined, 8), cone(0.09, 0.3, '#ff8a2b', [0, 0, -0.18], [-HP, 0, 0], 8)],
  minigun: () => [ball(0.07, '#fff27a', [0, 0, 0], [1, 1, 3.2], undefined, 8)],
  rocket: () => [zc(0.1, 0.1, 0.36, '#f4f6ff', [0, 0, 0]), cone(0.1, 0.2, '#ff4747', [0, 0, 0.28], [HP, 0, 0]), box(0.34, 0.03, 0.14, '#ff4747', [0, 0, -0.16]), box(0.03, 0.34, 0.14, '#ff4747', [0, 0, -0.16]), cone(0.1, 0.4, '#ffc21f', [0, 0, -0.4], [-HP, 0, 0])],
  laser: () => [zc(0.055, 0.055, 1.5, '#ff7ae6', [0, 0, 0], 8), zc(0.085, 0.085, 0.3, '#ffd6f7', [0, 0, 0.65], 8)],
  plasma: () => [ball(0.2, '#39e6ff', [0, 0, 0]), ball(0.13, '#e8feff', [0, 0.07, 0.05]), cone(0.15, 0.55, '#2ab6ff', [0, 0, -0.34], [-HP, 0, 0], 10)],
};

export function createProjectile(id) {
  const geo = cached('shot' + id, () => merge((SHOTS[id] || SHOTS.stone)()));
  const solid = id === 'stone' || id === 'spear';
  const g = new THREE.Group();
  freeze(addMesh(g, geo, solid ? toon() : glow()));
  if (id === 'plasma') g.add(glowSprite('#39e6ff', 0.9, 0.7));
  return g;
}
