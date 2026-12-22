// Шесть боссов с разными силуэтами. Высота ≈5 (мини ≈3).
import * as THREE from 'three';
import { cached, merge, ball, rbox, box, cyl, cone, cap, torus, poly, rock, toon, glow, flash, outlineMat, addMesh, freeze, shadow } from './util.js';
import { THEMES } from './meta.js';

const HP = Math.PI / 2, W = '#ffffff', EYE = '#241c3d';
const eyes = (y, z, dx, r, iris = EYE) => [
  ball(r, W, [-dx, y, z], [1, 1.1, 0.6]), ball(r, W, [dx, y, z], [1, 1.1, 0.6]),
  ball(r * 0.5, iris, [-dx * 0.9, y - r * 0.1, z + r * 0.55], [1, 1.1, 0.6]), ball(r * 0.5, iris, [dx * 0.9, y - r * 0.1, z + r * 0.55], [1, 1.1, 0.6]),
  ball(r * 0.17, W, [-dx * 0.85, y + r * 0.1, z + r * 0.86]), ball(r * 0.17, W, [dx * 0.95, y + r * 0.1, z + r * 0.86]),
];
const brows = (y, z, dx, color, len = 0.55) => [rbox(len, 0.16, 0.22, 0.07, color, [-dx, y, z], [0, 0, -0.35]), rbox(len, 0.16, 0.22, 0.07, color, [dx, y, z], [0, 0, 0.35])];
const teeth = (y, z, n, w, h = 0.18) => [...Array(n)].map((_, i) => cone(w / n * 0.42, h, W, [-w / 2 + (i + 0.5) * w / n, y, z], [Math.PI, 0, 0], 4));
const crown = (y, z = 0) => [cyl(0.42, 0.36, 0.22, '#ffcf24', [0, y, z], [0, 0, 0], 10), ...[0, 1, 2, 3, 4].flatMap(i => { const a = i / 5 * Math.PI * 2; return [cone(0.11, 0.3, '#ffcf24', [Math.sin(a) * 0.36, y + 0.22, z + Math.cos(a) * 0.36], [0, 0, 0], 6), ball(0.055, '#ff4f6d', [Math.sin(a) * 0.36, y + 0.38, z + Math.cos(a) * 0.36])]; })];

// Каждый рецепт: список суставов {name, at:[x,y,z], solid, lit, anim}
const BOSSES = {
  meadow() { // Пень-Великан
    const bark = '#8a5530', dk = '#6a3f22', leaf = '#5fcf3c', leaf2 = '#8ae04f';
    const branchArm = s => [cap(0.28, 0.9, bark, [s * 0.45, -0.4, 0], [0, 0, s * 0.75]), cap(0.34, 0.5, bark, [s * 0.95, -1.15, 0.15], [-0.3, 0, s * 0.15]),
      ball(0.48, dk, [s * 1.05, -1.7, 0.25]), cone(0.14, 0.45, dk, [s * 0.85, -2.05, 0.45], [2.7, 0, -s * 0.4]), cone(0.14, 0.45, dk, [s * 1.25, -2.05, 0.4], [2.8, 0, s * 0.4]), ball(0.34, leaf2, [s * 0.55, -0.05, 0]), ball(0.2, leaf, [s * 1.3, -0.95, 0.1])];
    return [
      { name: 'body', at: [0, 0, 0], solid: [
        cyl(1.05, 1.35, 2.7, bark, [0, 2.1, 0], [0, 0, 0], 11), cyl(1.0, 1.0, 0.12, '#e8bd7a', [0, 3.47, 0], [0, 0, 0], 11), torus(0.65, 0.06, '#c08a4a', [0, 3.55, 0], [HP, 0, 0]), torus(1.05, 0.11, dk, [0, 3.45, 0], [HP, 0, 0]),
        ...eyes(2.75, 1.0, 0.42, 0.3), ...brows(3.15, 1.12, 0.45, dk, 0.62),
        ball(0.55, '#3b2014', [0, 1.85, 1.0], [1.15, 0.62, 0.5]), ...teeth(2.07, 1.27, 4, 0.9, 0.24),
        ball(0.2, '#c0703a', [0, 2.35, 1.14], [1, 1.2, 1]),
        cap(0.1, 0.8, dk, [-0.78, 1.5, 0.92], [0.1, 0, 0.15]), cap(0.08, 0.6, dk, [0.82, 2.0, 0.84], [0.1, 0, -0.1]),
        ball(0.35, leaf, [0.95, 1.1, 0.6], [1, 0.6, 1]), ball(0.22, '#ff5c5c', [-1.02, 2.95, 0.55], [1, 0.7, 1]), cyl(0.07, 0.09, 0.25, '#fff0d0', [-1.02, 2.78, 0.55]), ball(0.05, W, [-1.05, 3.1, 0.68]),
      ] },
      { name: 'head', at: [0, 3.45, 0], solid: [
        ball(0.85, leaf, [0, 0.6, -0.2]), ball(0.65, leaf2, [-0.8, 0.45, 0]), ball(0.65, leaf2, [0.8, 0.45, 0]), ball(0.6, leaf, [0.35, 1.1, 0.1]), ball(0.5, leaf2, [-0.45, 1.1, -0.1]),
        ball(0.12, '#ff5470', [-0.95, 0.8, 0.5]), ball(0.12, '#ff5470', [0.7, 0.95, 0.55]), ball(0.12, '#ff5470', [0.05, 1.25, 0.6]),
      ], crownY: 1.7 },
      { name: 'armL', at: [1.0, 2.8, 0], solid: branchArm(1) }, { name: 'armR', at: [-1.0, 2.8, 0], solid: branchArm(-1) },
      { name: 'legL', at: [0.75, 0.9, 0], solid: [cap(0.42, 0.45, dk, [0.1, -0.35, 0]), ...[-0.5, 0.2, 0.9].map((a, i) => cap(0.16, 0.5, dk, [Math.sin(a) * 0.5 + 0.1, -0.7, Math.cos(a) * 0.45], [HP, 0, -a]))] },
      { name: 'legR', at: [-0.75, 0.9, 0], solid: [cap(0.42, 0.45, dk, [-0.1, -0.35, 0]), ...[0.5, -0.2, -0.9].map(a => cap(0.16, 0.5, dk, [Math.sin(a) * 0.5 - 0.1, -0.7, Math.cos(a) * 0.45], [HP, 0, -a]))] },
    ];
  },
  desert() { // Царь Скорпион
    const c = '#f08a2a', d = '#c85f1c', l = '#ffbd55';
    const pincer = s => [cap(0.24, 0.8, d, [s * 0.45, 0, 0.35], [HP * 0.8, 0, -s * 0.8]), ball(0.55, c, [s * 0.95, 0.15, 1.1], [1, 0.75, 1.2]),
      cone(0.3, 1.0, l, [s * 0.68, 0.18, 1.95], [HP, 0, -s * 0.12], 8), cone(0.24, 0.85, l, [s * 1.28, 0.18, 1.85], [HP, 0, s * 0.22], 8), ball(0.16, l, [s * 0.95, 0.6, 1.1])];
    const tail = [];
    const pts = [[0, 0, -0.1, 0.62], [0, 0.55, -0.7, 0.55], [0, 1.3, -1.0, 0.5], [0, 2.1, -0.95, 0.46], [0, 2.8, -0.55, 0.42], [0, 3.2, 0.1, 0.38]];
    pts.forEach(([x, y, z, r], i) => tail.push(ball(r, i % 2 ? d : c, [x, y, z]), torus(r * 0.75, 0.07, l, [x, y, z], [i * 0.45 + 0.3, 0, 0])));
    tail.push(ball(0.42, '#a83adb', [0, 3.15, 0.65]), cone(0.22, 0.85, '#5a2580', [0, 2.75, 1.15], [2.4, 0, 0], 8));
    const legs = s => [0, 1, 2].flatMap(i => [cap(0.14, 0.6, d, [s * 0.4, -0.05, 0.45 - i * 0.55], [0, 0, s * 1.1]), cap(0.11, 0.65, c, [s * 0.88, -0.45, 0.45 - i * 0.55], [0, 0, -s * 0.35])]);
    return [
      { name: 'body', at: [0, 0, 0], solid: [
        ball(1.3, c, [0, 1.25, -0.1], [1.1, 0.68, 1.2]), ball(0.9, d, [0, 1.6, -0.55], [1.1, 0.55, 0.9]), ball(0.65, l, [0, 1.85, -0.3], [1, 0.4, 0.8]),
        ball(0.95, c, [0, 1.85, 0.8], [1.1, 0.95, 0.95]),
        ...eyes(2.15, 1.52, 0.4, 0.29), ...brows(2.52, 1.55, 0.42, d),
        ball(0.36, '#5a1f30', [0, 1.55, 1.62], [1.3, 0.55, 0.45]), ...teeth(1.68, 1.8, 3, 0.55, 0.22),
      ] },
      { name: 'head', at: [0, 2.7, 0.75], solid: [], crownY: 0.12 },
      { name: 'armL', at: [1.05, 1.35, 0.6], solid: pincer(1) }, { name: 'armR', at: [-1.05, 1.35, 0.6], solid: pincer(-1) },
      { name: 'legL', at: [0.95, 1.05, 0], solid: legs(1) }, { name: 'legR', at: [-0.95, 1.05, 0], solid: legs(-1) },
      { name: 'tail', at: [0, 1.5, -1.3], solid: tail },
    ];
  },
  snow() { // Ледяной Йети
    const fur = '#f4f8ff', f2 = '#cfe2ff', skin = '#6fc4f2', ice = '#8fe4ff', horn = '#5a6a9a';
    const arm = s => [ball(0.6, fur, [s * 0.15, -0.1, 0]), cap(0.4, 0.95, fur, [s * 0.45, -0.85, 0.05], [0, 0, s * 0.28]), ball(0.55, skin, [s * 0.72, -1.85, 0.15], [1, 0.85, 1]), ...[-0.25, 0, 0.25].map(o => ball(0.16, f2, [s * 0.72 + o, -1.45, 0.35])), ...[-0.22, 0.02, 0.26].map(o => cone(0.09, 0.22, W, [s * 0.72 + o, -2.15, 0.55], [2.4, 0, 0], 5))];
    return [
      { name: 'body', at: [0, 0, 0], solid: [
        ball(1.35, fur, [0, 2.1, 0], [1.08, 1.1, 0.9]), ball(0.9, f2, [0, 1.8, 0.55], [1, 1.05, 0.75]),
        ...[...Array(12)].map((_, i) => { const a = i / 12 * Math.PI * 2; return cone(0.28, 0.55, fur, [Math.sin(a) * 1.15, 1.25, Math.cos(a) * 0.95], [Math.PI, 0, 0], 6); }),
      ] },
      { name: 'head', at: [0, 3.35, 0.15], solid: [
        ball(0.95, fur, [0, 0.35, 0], [1.08, 1, 0.98]), ball(0.68, skin, [0, 0.18, 0.5], [1.08, 0.95, 0.78]),
        ...eyes(0.4, 0.98, 0.27, 0.2), ...brows(0.68, 1.02, 0.3, fur, 0.5),
        ball(0.15, '#2e6aa8', [0, 0.14, 1.08], [1.3, 0.85, 0.8]), ball(0.3, '#1f2a55', [0, -0.18, 0.92], [1.3, 0.6, 0.5]), ...teeth(-0.04, 1.07, 4, 0.55, 0.18),
        cone(0.24, 0.55, horn, [-0.82, 0.98, 0], [0, 0, 0.65], 8), cone(0.24, 0.55, horn, [0.82, 0.98, 0], [0, 0, -0.65], 8), cone(0.13, 0.4, W, [-1.06, 1.33, 0], [0, 0, 0.35], 8), cone(0.13, 0.4, W, [1.06, 1.33, 0], [0, 0, -0.35], 8),
        cone(0.22, 0.45, fur, [0, 1.35, 0.1], [0.2, 0, 0], 7),
      ], crownY: 1.5 },
      { name: 'armL', at: [1.25, 2.85, 0], solid: arm(1) }, { name: 'armR', at: [-1.25, 2.85, 0], solid: arm(-1) },
      { name: 'legL', at: [0.62, 1.15, 0], solid: [cap(0.45, 0.35, fur, [0, -0.4, 0]), rbox(0.85, 0.4, 1.15, 0.18, skin, [0.05, -0.95, 0.2])] },
      { name: 'legR', at: [-0.62, 1.15, 0], solid: [cap(0.45, 0.35, fur, [0, -0.4, 0]), rbox(0.85, 0.4, 1.15, 0.18, skin, [-0.05, -0.95, 0.2])] },
      { name: 'tail', at: [0, 2.9, -1.0], solid: [cone(0.22, 0.95, ice, [0, 0.15, -0.15], [-0.8, 0, 0], 5), cone(0.17, 0.75, '#bdf0ff', [-0.55, -0.15, -0.1], [-0.9, 0, 0.5], 5), cone(0.17, 0.75, '#bdf0ff', [0.55, -0.15, -0.1], [-0.9, 0, -0.5], 5)] },
    ];
  },
  city() { // Мега-Робот
    const m = '#7d8cc4', d = '#41497a', l = '#c9d4f2', y = '#ffcf24', red = '#ff4757';
    const arm = s => [ball(0.52, y, [s * 0.15, 0, 0]), cyl(0.22, 0.22, 0.8, d, [s * 0.35, -0.6, 0]), rbox(0.8, 1.0, 0.85, 0.24, m, [s * 0.42, -1.4, 0.05]), torus(0.33, 0.09, y, [s * 0.42, -1.9, 0.05], [HP, 0, 0]),
      rbox(0.25, 0.55, 0.3, 0.1, l, [s * 0.18, -2.15, 0.15]), rbox(0.25, 0.55, 0.3, 0.1, l, [s * 0.68, -2.15, 0.15])];
    const leg = s => [cyl(0.26, 0.26, 0.7, d, [0, -0.35, 0]), rbox(0.72, 0.8, 0.75, 0.2, m, [0, -0.9, 0]), rbox(0.85, 0.35, 1.15, 0.15, y, [0, -1.37, 0.18])];
    return [
      { name: 'body', at: [0, 0, 0], solid: [
        rbox(2.3, 1.75, 1.45, 0.4, m, [0, 2.55, 0]), rbox(1.3, 0.5, 1.0, 0.18, d, [0, 1.55, 0]), rbox(1.5, 1.1, 0.12, 0.06, l, [0, 2.55, 0.72]),
        cyl(0.42, 0.42, 0.1, d, [0, 2.65, 0.78], [HP, 0, 0], 18),
        ...[-0.55, 0.55].map(x => ball(0.07, d, [x, 3.0, 0.79])), ...[-0.55, 0.55].map(x => ball(0.07, d, [x, 2.1, 0.79])),
        box(0.3, 0.12, 0.05, red, [-0.3, 2.13, 0.79]), box(0.3, 0.12, 0.05, y, [0.1, 2.13, 0.79]),
      ], lit: [ball(0.3, '#48f0ff', [0, 2.65, 0.8], [1, 1, 0.45]), torus(0.34, 0.045, '#d8fdff', [0, 2.65, 0.84])] },
      { name: 'head', at: [0, 3.55, 0], solid: [
        cyl(0.3, 0.3, 0.3, d, [0, 0.02, 0]), rbox(1.5, 1.0, 1.15, 0.34, l, [0, 0.6, 0]), rbox(1.2, 0.5, 0.15, 0.1, '#1c1e3c', [0, 0.72, 0.54]),
        cyl(0.2, 0.2, 0.25, y, [-0.82, 0.6, 0], [0, 0, HP]), cyl(0.2, 0.2, 0.25, y, [0.82, 0.6, 0], [0, 0, HP]),
        cyl(0.04, 0.04, 0.45, d, [-0.5, 1.3, 0]), ball(0.14, red, [-0.5, 1.58, 0]), rbox(0.7, 0.2, 0.1, 0.05, d, [0, 0.28, 0.57]),
        ...[-0.22, 0, 0.22].map(x => box(0.07, 0.18, 0.05, l, [x, 0.28, 0.61])),
      ], lit: [ball(0.16, red, [-0.3, 0.72, 0.62], [1.2, 0.9, 0.3]), ball(0.16, red, [0.3, 0.72, 0.62], [1.2, 0.9, 0.3]), ball(0.05, W, [-0.26, 0.76, 0.68]), ball(0.05, W, [0.34, 0.76, 0.68])], crownY: 1.3 },
      { name: 'armL', at: [1.35, 3.1, 0], solid: arm(1) }, { name: 'armR', at: [-1.35, 3.1, 0], solid: arm(-1) },
      { name: 'legL', at: [0.6, 1.55, 0], solid: leg(1) }, { name: 'legR', at: [-0.6, 1.55, 0], solid: leg(-1) },
    ];
  },
  lava() { // Лавовый Голем
    const st = '#5a3f55', st2 = '#432d42', hot = '#ff7a1a', hot2 = '#ffd23f';
    const arm = s => ({ solid: [rock(0.55, st, [s * 0.2, 0, 0]), rock(0.42, st2, [s * 0.55, -0.85, 0]), rock(0.82, st, [s * 0.75, -1.9, 0.15], [1, 0.95, 1], [0.4, 0.5, 0]), rock(0.22, st2, [s * 0.9, -2.3, 0.65]), rock(0.22, st2, [s * 0.45, -2.3, 0.65])],
      lit: [ball(0.26, hot, [s * 0.38, -0.45, 0]), ball(0.23, hot, [s * 0.62, -1.3, 0.05]), box(0.08, 0.6, 0.08, hot2, [s * 0.75, -1.85, 0.9], [0, 0, 0.6])] });
    return [
      { name: 'body', at: [0, 0, 0], solid: [
        rock(1.35, st, [0, 2.45, 0], [1.15, 0.95, 0.9], [0.2, 0.3, 0]), rock(0.75, st2, [0, 1.45, 0], [1.1, 0.8, 0.9]), rock(0.55, st2, [-1.0, 3.25, -0.3]), rock(0.45, st2, [1.05, 3.2, -0.4]),
        rock(0.55, st, [0, 3.1, -0.75]), cone(0.3, 0.8, st2, [-0.6, 3.75, -0.5], [-0.3, 0, 0.3], 5), cone(0.35, 1.0, st2, [0.3, 3.8, -0.8], [-0.5, 0, -0.2], 5),
      ], lit: [
        ball(0.42, hot, [0, 2.35, 0.98], [1, 1, 0.55]), ball(0.24, hot2, [0, 2.35, 1.15], [1, 1, 0.55]),
        box(0.12, 0.75, 0.12, hot, [-0.55, 2.7, 1.05], [0, 0, 0.9]), box(0.1, 0.65, 0.1, hot, [0.6, 2.6, 1.05], [0, 0, -0.8]), box(0.1, 0.6, 0.1, hot, [0.35, 1.8, 1.0], [-0.3, 0, 0.5]), box(0.1, 0.55, 0.1, hot, [-0.45, 1.85, 0.95], [-0.3, 0, -0.6]),
      ] },
      { name: 'head', at: [0, 3.55, 0.45], solid: [
        rock(0.72, st, [0, 0.25, 0], [1.15, 0.95, 1], [0, 0.5, 0]), rbox(1.25, 0.25, 0.4, 0.1, st2, [0, 0.55, 0.52], [0.1, 0, 0]),
        cone(0.2, 0.75, '#ffcf9a', [-0.75, 0.75, 0], [0, 0, 0.65], 6), cone(0.2, 0.75, '#ffcf9a', [0.75, 0.75, 0], [0, 0, -0.65], 6),
      ], lit: [
        ball(0.17, hot2, [-0.32, 0.3, 0.68], [1.2, 0.85, 0.5]), ball(0.17, hot2, [0.32, 0.3, 0.68], [1.2, 0.85, 0.5]), ball(0.07, W, [-0.3, 0.32, 0.77]), ball(0.07, W, [0.34, 0.32, 0.77]),
        rbox(0.62, 0.17, 0.1, 0.05, hot, [0, -0.12, 0.69]),
      ], crownY: 1.05 },
      { name: 'armL', at: [1.45, 3.0, 0], ...arm(1) }, { name: 'armR', at: [-1.45, 3.0, 0], ...arm(-1) },
      { name: 'legL', at: [0.65, 1.3, 0], solid: [rock(0.5, st2, [0, -0.4, 0]), rock(0.6, st, [0.05, -0.95, 0.15], [1, 0.7, 1.25])], lit: [ball(0.2, hot, [0, -0.65, 0.15])] },
      { name: 'legR', at: [-0.65, 1.3, 0], solid: [rock(0.5, st2, [0, -0.4, 0]), rock(0.6, st, [-0.05, -0.95, 0.15], [1, 0.7, 1.25])], lit: [ball(0.2, hot, [0, -0.65, 0.15])] },
    ];
  },
  space() { // Космо-Осьминог
    const c = '#a85cf0', d = '#7a37c4', p = '#ff9be8';
    const tent = (a, len) => { const s = [], sa = Math.sin(a), ca = Math.cos(a);
      for (let i = 0; i < 7; i++) { const r = 0.6 + i * 0.27 * len, y = -0.45 * i + (i > 3 ? (i - 3) ** 2 * 0.13 : 0), rad = 0.38 - i * 0.042; s.push(ball(rad, i % 2 ? c : d, [sa * r, y, ca * r], undefined, undefined, 8)); if (i > 0) s.push(ball(rad * 0.42, p, [sa * r, y - rad * 0.8, ca * r], [1, 0.5, 1], undefined, 6)); }
      return s; };
    return [
      { name: 'body', at: [0, 0, 0], solid: [ball(0.95, d, [0, 2.3, 0], [1.2, 0.6, 1.1]), torus(1.35, 0.14, '#48e0ff', [0, 2.35, 0], [HP - 0.12, 0, 0], Math.PI * 2, undefined, 32), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i / 8 * Math.PI * 2; return ball(0.14, '#fff27a', [Math.sin(a) * 1.35, 2.35 - Math.cos(a) * 0.16, Math.cos(a) * 1.34]); })] },
      { name: 'head', at: [0, 2.6, 0], solid: [
        ball(1.35, c, [0, 0.95, 0], [1.05, 1.1, 1], undefined, 24),
        ball(0.55, W, [0, 0.9, 1.12], [1.1, 1.1, 0.55], undefined, 20), ball(0.3, '#35c8ff', [0, 0.86, 1.42], [1, 1, 0.45]), ball(0.16, EYE, [0, 0.86, 1.55], [1, 1, 0.45]), ball(0.07, W, [0.1, 0.97, 1.63]),
        rbox(1.25, 0.2, 0.3, 0.09, d, [0, 1.55, 1.12], [-0.4, 0, -0.1]),
        ball(0.25, '#4a1468', [0, 0.14, 1.18], [1.4, 0.55, 0.5]), ...teeth(0.24, 1.32, 4, 0.6, 0.16),
        ball(0.25, p, [-0.85, 1.55, 0.55], [1, 1, 0.5]), ball(0.17, p, [0.8, 1.85, 0.4], [1, 1, 0.6]), ball(0.13, p, [1.15, 1.2, 0.55]),
        cyl(0.06, 0.08, 0.7, d, [-0.7, 2.3, 0], [0, 0, 0.45]), cyl(0.06, 0.08, 0.7, d, [0.7, 2.3, 0], [0, 0, -0.45]),
      ], lit: [ball(0.2, '#7dffb0', [-0.87, 2.65, 0]), ball(0.2, '#7dffb0', [0.87, 2.65, 0])], crownY: 2.5 },
      { name: 'armL', at: [0.3, 2.2, 0.2], solid: tent(0.75, 1.1) }, { name: 'armR', at: [-0.3, 2.2, 0.2], solid: tent(-0.75, 1.1) },
      { name: 'legL', at: [0.3, 2.15, -0.2], solid: tent(2.15, 0.9) }, { name: 'legR', at: [-0.3, 2.15, -0.2], solid: tent(-2.15, 0.9) },
      { name: 'tail', at: [0, 2.1, -0.3], solid: tent(Math.PI, 0.8) },
    ];
  },
};

const recipe = (theme, mini) => cached(`boss${theme}${mini}`, () => (BOSSES[theme] || BOSSES.meadow)().map(j => {
  const solid = j.solid.slice();
  if (!mini && j.crownY !== undefined) solid.push(...crown(j.crownY));
  return { name: j.name, at: j.at, solid: solid.length ? merge(solid, true) : null, lit: j.lit ? merge(j.lit) : null };
}));

const IDLE = { state: 'idle' };
export function createBoss(theme, mini = false) {
  if (!BOSSES[theme]) theme = 'meadow';
  const group = new THREE.Group();
  const scale = mini ? 0.6 : 1;
  const shade = shadow((theme === 'space' ? 2.0 : 2.3) * scale, 0.35); group.add(shade);
  const rig = new THREE.Group(); rig.scale.setScalar(scale); group.add(rig);
  const inner = new THREE.Group(); rig.add(inner);
  const J = {}, flashers = [];
  for (const j of recipe(theme, mini)) {
    const g = new THREE.Group(); g.position.set(...j.at); inner.add(g); J[j.name] = g;
    if (j.solid) { const m = freeze(addMesh(g, j.solid, toon())); freeze(addMesh(g, j.solid.userData.out || j.solid, outlineMat(0.045))); flashers.push(m); }
    if (j.lit) freeze(addMesh(g, j.lit, glow()));
  }
  const octo = theme === 'space', scorp = theme === 'desert';
  let t = 0, st = 'idle', stT = 0, hitT = 0, hitCd = 0;

  // волна щупалец (вне update, чтобы не создавать функцию каждый кадр)
  const wave = (k, p, arm) => { const j = J[k]; if (j) j.rotation.set(Math.sin(t * 3 + p) * 0.14 + (k[0] === 'a' ? arm : 0), 0, Math.cos(t * 2.3 + p) * 0.1); };

  function update(dt, s = IDLE) {
    const state = s.state || 'idle';
    if (state !== st) { st = state; stT = 0; }
    stT += dt; t += dt;
    hitCd -= dt;
    if (hitT > 0) { hitT -= dt; if (hitT <= 0) for (let i = 0; i < flashers.length; i++) flashers[i].material = toon(); }

    const walk = state === 'walk', sp = walk ? 7 : 2.2, a = Math.sin(t * sp);
    const br = Math.sin(t * 2.4);
    let armX = 0, armZ = 0, lean = 0, y = 0, headX = 0, scaleY = 1 + br * 0.015, tailX = 0;
    if (walk) { armX = a * 0.5; y = Math.abs(Math.cos(t * sp)) * 0.18; }
    else { armZ = br * 0.07; }
    if (state === 'windup') { // замах: руки вверх, дрожь
      const k = Math.min(1, stT / 0.45);
      armZ = (scorp ? 0.45 : 2.3) * k; armX = scorp ? -0.6 * k : -0.25 * k; lean = -0.22 * k; scaleY = 1 + 0.08 * k + Math.sin(t * 40) * 0.012; headX = -0.15 * k; tailX = -0.55 * k;
    } else if (state === 'attack') { // удар вниз
      const k = Math.min(1, stT / 0.18);
      armZ = (scorp ? 0.45 : 2.3) * (1 - k) + 0.15 * k; armX = -1.5 * k; lean = 0.3 * k; scaleY = 1 - 0.1 * Math.sin(Math.min(1, stT / 0.35) * Math.PI); tailX = 0.75 * k; headX = 0.15 * k;
    }
    if (J.armL) { J.armL.rotation.set(armX, 0, armZ); J.armR.rotation.set(walk ? -armX : armX, 0, -armZ); }
    if (J.legL) { J.legL.rotation.x = walk ? a * 0.45 : 0; J.legR.rotation.x = walk ? -a * 0.45 : 0; }
    if (J.tail) J.tail.rotation.set(tailX + Math.sin(t * 2) * 0.07, Math.sin(t * 1.3) * 0.1, 0);
    if (J.head) J.head.rotation.set(headX + br * 0.03, Math.sin(t * 1.1) * 0.07, 0);
    if (octo) { // щупальца волной, парение
      y = 0.35 + Math.sin(t * 2) * 0.22;
      const arm = (state === 'attack' ? 0.5 : 0) - (state === 'windup' ? 0.6 : 0);
      wave('armL', 0, arm); wave('armR', 1.5, arm); wave('legL', 3, arm); wave('legR', 4.5, arm); wave('tail', 2, arm);
    }
    inner.position.y = y; inner.position.x = 0;
    inner.rotation.set(lean, 0, walk ? Math.sin(t * sp) * 0.06 : 0);
    let k = 1;
    if (state === 'dead') { // падает назад и сдувается
      const d = Math.min(1, stT / 1.1);
      inner.rotation.x = -1.35 * d * d; inner.rotation.z = Math.sin(stT * 25) * 0.08 * (1 - d); inner.position.y = d * 0.9;
      k = 1 - Math.max(0, stT - 1.1) * 0.9;
    }
    k = Math.max(0.001, k);
    const punch = hitT > 0 ? 1.04 : 1;
    inner.scale.set(k * punch / Math.sqrt(scaleY), k * scaleY * punch, k * punch / Math.sqrt(scaleY));
  }
  update(0, {});
  return {
    group, name: THEMES[theme].bossName, update,
    hit() { if (hitCd > 0) return; hitCd = 0.22; hitT = 0.07; for (const m of flashers) m.material = flash(); }, // не чаще ~4 раз/с, чтобы не мигал сплошняком
  };
}
