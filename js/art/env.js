// Окружения 6 уровней: небо, туман, свет, дорога, арена, декор (инстансинг), дальний план.
import * as THREE from 'three';
import { cached, merge, ball, rbox, box, cyl, cone, cap, torus, poly, rock, part, plane, withDetail, freeze, toon, glow, addMesh, canvasTex, radialTex } from './util.js';

const HP = Math.PI / 2;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const R = (a, b) => a + rnd() * (b - a);

// ---------- декор (каждый тип — одна склеенная геометрия) ----------
const D = {
  tree: () => [cyl(0.22, 0.34, 1.4, '#9a5f34', [0, 0.7, 0], [0, 0, 0], 7), ball(1.15, '#4cc43c', [0, 2.2, 0], undefined, undefined, 10), ball(0.8, '#6fda48', [0.55, 2.75, 0.3], undefined, undefined, 9), ball(0.7, '#3fb338', [-0.7, 2.0, 0.25], undefined, undefined, 9), ball(0.13, '#ff5470', [0.3, 2.3, 1.08], undefined, undefined, 6), ball(0.13, '#ff5470', [-0.6, 2.55, 0.65], undefined, undefined, 6)],
  pine: () => [cyl(0.2, 0.28, 0.8, '#7a4a2c', [0, 0.4, 0], [0, 0, 0], 6), cone(1.25, 1.5, '#2f9a5c', [0, 1.45, 0], [0, 0, 0], 8), cone(1.0, 1.35, '#3aae68', [0, 2.25, 0], [0, 0, 0], 8), cone(0.72, 1.2, '#48c076', [0, 3.0, 0], [0, 0, 0], 8)],
  bush: () => [ball(0.55, '#43b836', [0, 0.35, 0], undefined, undefined, 9), ball(0.4, '#64d044', [0.45, 0.3, 0.1], undefined, undefined, 8), ball(0.35, '#64d044', [-0.42, 0.25, 0.15], undefined, undefined, 8)],
  flowers: () => [[0, 0, '#ff5c8a'], [0.55, 0.35, '#ffffff'], [-0.45, 0.45, '#ffd23f'], [0.2, -0.55, '#b377ff'], [-0.55, -0.3, '#ffffff']].flatMap(([x, z, c]) => [box(0.04, 0.3, 0.04, '#3a9a30', [x, 0.15, z]), ball(0.13, c, [x, 0.33, z], [1, 0.55, 1], undefined, 7), part(cached('flc', () => new THREE.OctahedronGeometry(0.065)), '#ffb400', [x, 0.4, z])]),
  mushroom: () => [cyl(0.18, 0.24, 0.6, '#fff0d6', [0, 0.3, 0], [0, 0, 0], 8), ball(0.55, '#ff4f4f', [0, 0.62, 0], [1, 0.65, 1], undefined, 12), ball(0.11, '#ffffff', [0.25, 0.92, 0.15], [1, 0.5, 1], undefined, 6), ball(0.09, '#ffffff', [-0.28, 0.88, -0.1], [1, 0.5, 1], undefined, 6), ball(0.08, '#ffffff', [-0.05, 0.92, 0.3], [1, 0.5, 1], undefined, 6)],
  fence: () => [...[-1.2, 0, 1.2].map(z => box(0.18, 0.85, 0.18, '#fff1d0', [0, 0.42, z])), box(0.08, 0.13, 3.0, '#f2d9a8', [0, 0.62, 0]), box(0.08, 0.13, 3.0, '#f2d9a8', [0, 0.3, 0])],
  cactus: () => [cap(0.36, 1.8, '#35a857', [0, 1.25, 0]), cap(0.22, 0.45, '#35a857', [0.62, 1.35, 0], [0, 0, HP]), cap(0.22, 0.6, '#35a857', [0.85, 1.75, 0]), cap(0.2, 0.35, '#3dbb62', [-0.55, 1.0, 0], [0, 0, HP]), cap(0.2, 0.45, '#3dbb62', [-0.75, 1.35, 0]), ball(0.16, '#ff5c9a', [0, 2.55, 0], undefined, undefined, 7)],
  rocks: () => [rock(0.7, '#c98a4b', [0, 0.35, 0], [1.2, 0.8, 1]), rock(0.45, '#b4733a', [0.75, 0.2, 0.3]), rock(0.3, '#dca062', [-0.7, 0.15, 0.4])],
  skullrock: () => [cyl(0.55, 0.8, 1.6, '#d98a45', [0, 0.8, 0], [0, 0, 0], 7), cyl(0.75, 0.6, 0.5, '#e8a35c', [0, 1.8, 0], [0, 0.4, 0], 7), cyl(0.5, 0.65, 0.45, '#c97532', [0.05, 2.25, 0], [0, 1, 0], 7)],
  bones: () => [cap(0.09, 0.9, '#fff3d6', [0, 0.1, 0], [HP, 0, 0.5]), ...[-1, 1].flatMap(s => [ball(0.13, '#fff3d6', [s * 0.24 + 0.08 * s * 0, 0.1, s * 0.43], undefined, undefined, 7), ball(0.13, '#fff3d6', [s * 0.24 + 0.16, 0.1, s * 0.4], undefined, undefined, 7)])],
  snowtree: () => [cyl(0.2, 0.28, 0.7, '#6d4a3a', [0, 0.35, 0], [0, 0, 0], 6), cone(1.2, 1.4, '#3d8f8a', [0, 1.3, 0], [0, 0, 0], 8), cone(0.95, 1.25, '#4aa29a', [0, 2.1, 0], [0, 0, 0], 8), cone(0.66, 1.1, '#f4f9ff', [0, 2.85, 0], [0, 0, 0], 8), torus(0.85, 0.13, '#f4f9ff', [0, 0.85, 0], [HP, 0, 0], Math.PI * 2, undefined, 10), torus(0.66, 0.11, '#f4f9ff', [0, 1.7, 0], [HP, 0, 0], Math.PI * 2, undefined, 10)],
  snowman: () => [ball(0.6, '#ffffff', [0, 0.5, 0], undefined, undefined, 12), ball(0.42, '#ffffff', [0, 1.3, 0], undefined, undefined, 12), ball(0.3, '#ffffff', [0, 1.9, 0], undefined, undefined, 10), cone(0.08, 0.38, '#ff8a2b', [0, 1.9, 0.42], [HP, 0, 0], 6), ball(0.045, '#241c3d', [-0.11, 2.0, 0.28], undefined, undefined, 5), ball(0.045, '#241c3d', [0.11, 2.0, 0.28], undefined, undefined, 5), torus(0.3, 0.09, '#ff4757', [0, 1.64, 0], [HP, 0, 0], Math.PI * 2, undefined, 12), cyl(0.24, 0.26, 0.34, '#3a4a9a', [0, 2.3, 0], [0, 0, 0], 10), cyl(0.38, 0.38, 0.06, '#3a4a9a', [0, 2.13, 0], [0, 0, 0], 12)],
  icerock: () => [cone(0.45, 1.7, '#8fdcff', [0, 0.8, 0], [0, 0, 0.1], 5), cone(0.3, 1.1, '#bdeeff', [0.5, 0.5, 0.1], [0, 0, -0.35], 5), cone(0.28, 0.9, '#d9f6ff', [-0.45, 0.4, 0.15], [0.2, 0, 0.4], 5), ball(0.55, '#f4f9ff', [0, 0, 0], [1.4, 0.4, 1.2], undefined, 8)],
  building: (c, c2) => () => {
    const p = [rbox(3, 6, 3, 0.12, c, [0, 3, 0]), box(3.2, 0.25, 3.2, c2, [0, 6.05, 0]), box(1.0, 0.6, 1.0, c2, [0.5, 6.4, 0.3])];
    for (let y = 0; y < 5; y++) for (let i = 0; i < 3; i++) {
      const col = (y * 3 + i) % 4 === 1 ? '#ffe27a' : '#cdeeff', x = -0.85 + i * 0.85, yy = 1.1 + y;
      p.push(plane(0.5, 0.6, col, [x, yy, 1.52]), plane(0.5, 0.6, col, [-1.52, yy, x], [0, -HP, 0]), plane(0.5, 0.6, col, [1.52, yy, x], [0, HP, 0]));
    }
    return p;
  },
  lamp: () => [cyl(0.08, 0.12, 3, '#3b3f5c', [0, 1.5, 0], [0, 0, 0], 6), rbox(0.5, 0.18, 0.3, 0.07, '#3b3f5c', [0, 3.05, 0]), ball(0.17, '#fff2a0', [0, 2.9, 0], undefined, undefined, 8)],
  car: () => [rbox(1.3, 0.55, 2.4, 0.2, '#ff5c5c', [0, 0.55, 0]), rbox(1.15, 0.5, 1.2, 0.2, '#ff8a8a', [0, 1.02, -0.15]), box(1.18, 0.28, 0.9, '#cdeeff', [0, 1.06, -0.15]), ...[-1, 1].flatMap(x => [-1, 1].map(z => cyl(0.3, 0.3, 0.2, '#241c3d', [x * 0.65, 0.3, z * 0.75], [0, 0, HP], 10)))],
  hydrant: () => [cyl(0.22, 0.26, 0.6, '#ffb02e', [0, 0.3, 0], [0, 0, 0], 10), ball(0.23, '#ffcf3a', [0, 0.62, 0], undefined, undefined, 10), cyl(0.09, 0.09, 0.6, '#e08a14', [0, 0.38, 0], [0, 0, HP], 8)],
  volcano_rock: () => [rock(0.9, '#3d2c40', [0, 0.5, 0], [1, 1.1, 1]), rock(0.55, '#52364a', [0.7, 0.3, 0.4]), cone(0.4, 2.0, '#33233a', [-0.45, 1.0, -0.2], [0, 0, 0.15], 5)],
  obsidian: () => [cone(0.55, 2.6, '#4a2d55', [0, 1.3, 0], [0, 0, 0.08], 5), cone(0.35, 1.6, '#6a3b6f', [0.55, 0.8, 0.2], [0, 0, -0.3], 5), cone(0.3, 1.2, '#3a2344', [-0.5, 0.6, 0.2], [0.1, 0, 0.35], 5)],
  torch: () => [cyl(0.13, 0.2, 1.4, '#4a3346', [0, 0.7, 0], [0, 0, 0], 6), cyl(0.3, 0.16, 0.3, '#2e2036', [0, 1.5, 0], [0, 0, 0], 8)],
  flame: () => [cone(0.26, 0.7, '#ff7a1a', [0, 1.95, 0], [0, 0, 0], 7), cone(0.14, 0.45, '#ffe14a', [0, 1.85, 0.1], [0, 0, 0], 6)],
  crystal: () => [poly(0.6, '#7df0ff', [0, 1.4, 0], [0.7, 1.7, 0.7]), poly(0.35, '#ff8ae8', [0.7, 0.8, 0.2], [0.7, 1.5, 0.7], [0, 0, -0.35]), poly(0.3, '#b49bff', [-0.65, 0.7, 0.2], [0.7, 1.5, 0.7], [0, 0, 0.4])],
  asteroid: () => [rock(1.1, '#6d5a9a', [0, 0, 0], [1.2, 0.9, 1]), rock(0.4, '#8a73bd', [0.8, 0.45, 0.6]), rock(0.3, '#554480', [-1.0, -0.3, 0.5])],
  planet: () => [ball(2.2, '#ff8a5c', [0, 0, 0], undefined, undefined, 18), torus(3.3, 0.22, '#ffd27a', [0, 0, 0], [HP - 0.35, 0.2, 0], Math.PI * 2, undefined, 32), ball(0.5, '#e8663f', [1.2, 1.1, 1.3], [1, 1, 0.5], undefined, 9)],
  pylon: () => [cyl(0.2, 0.32, 1.6, '#4a4a86', [0, 0.8, 0], [0, 0, 0], 8), torus(0.36, 0.07, '#48e0ff', [0, 1.4, 0], [HP, 0, 0]), ball(0.26, '#ff6be0', [0, 1.85, 0], undefined, undefined, 10)],
};
const dgeo = (key, fn) => cached('decor' + key, () => withDetail(0.55, () => merge((fn || D[key])())));

// ---------- темы ----------
// decor: [ключ, шаг по z, x от, x до, масштаб от, до, y, unlit]
const T = {
  meadow: { sky: ['#2f9bff', '#8fd4ff', '#d9f6ff'], fog: '#d9f6ff', hemi: ['#ffffff', '#8ad070', 1.7], sun: ['#fff1cf', 1.7],
    ground: ['#72d24b', '#66c641', '#84df58'], road: ['#f2d9a0', '#e8c988', '#fff0c4'], curb: ['#ffffff', '#7ac74f'], arena: ['#efd08d', '#d9b06a'],
    decor: [['tree', 6.5, 9, 22, 0.8, 1.4], ['bush', 4.5, 6, 11, 0.7, 1.2], ['flowers', 3, 5.6, 13, 0.8, 1.3], ['mushroom', 17, 6.2, 9, 0.7, 1.4], ['fence', 3.0, 5.25, 5.25, 1, 1], ['tree', 9, 20, 34, 1.4, 2.0]],
    far: { colors: ['#8ed98a', '#a7e3a8'], shape: 'hill' }, clouds: '#ffffff', arenaProp: 'tree' },
  desert: { sky: ['#3fa9f5', '#ffd9a0', '#ffe9bf'], fog: '#ffe4b3', hemi: ['#fff6e0', '#e0a860', 1.6], sun: ['#ffe2a8', 1.9],
    ground: ['#f5c465', '#eab756', '#fbd380'], road: ['#d99a5b', '#cf8d4e', '#eab476'], curb: ['#fff0c8', '#c4733a'], arena: ['#e3a562', '#b97636'],
    decor: [['cactus', 7, 6, 18, 0.7, 1.3], ['rocks', 5, 5.8, 14, 0.6, 1.3], ['skullrock', 16, 9, 20, 1, 2.0], ['bones', 13, 5.6, 9, 0.9, 1.3], ['rocks', 9, 18, 32, 1.5, 3]],
    far: { colors: ['#f0b65e', '#e9a84f'], shape: 'pyramid' }, clouds: '#fff3dc', arenaProp: 'skullrock' },
  snow: { sky: ['#4a7fd6', '#a8d4ff', '#e8f4ff'], fog: '#e4f1ff', hemi: ['#f0f6ff', '#9fb8e8', 1.7], sun: ['#fff4e8', 1.4],
    ground: ['#eef6ff', '#e0edfc', '#ffffff'], road: ['#b9d6f5', '#a8c9ee', '#d6eaff'], curb: ['#ffffff', '#5fa8e8'], arena: ['#c4dff8', '#7fb4e4'],
    decor: [['snowtree', 4.8, 7, 22, 0.8, 1.5], ['icerock', 9, 5.8, 10, 0.7, 1.2], ['snowman', 21, 6.2, 8, 0.9, 1.1], ['fence', 6, 5.25, 5.25, 1, 1], ['snowtree', 8, 20, 34, 1.4, 2.2]],
    far: { colors: ['#9dbbe8', '#b6cdf0'], shape: 'peak' }, snow: true, arenaProp: 'icerock' },
  city: { sky: ['#4b4fb0', '#ff9db0', '#ffd6b8'], fog: '#f6c9c4', hemi: ['#fff0f6', '#8a86c0', 1.6], sun: ['#ffd9b0', 1.7],
    ground: ['#a9a6c4', '#9e9bbb', '#b6b3cf'], road: ['#5a5878', '#53516f', '#6a688a'], curb: ['#ffd23f', '#d8d6ea'], arena: ['#77759a', '#ffd23f'], lanes: true,
    decor: [['b1', 8, 10.5, 12, 0.9, 1.25], ['b2', 11, 11, 13, 0.9, 1.3], ['b3', 9, 16, 24, 1.2, 1.9], ['lamp', 9, 5.6, 5.6, 1, 1], ['car', 13, 7, 7.6, 0.95, 1.1], ['hydrant', 17, 5.8, 6.2, 0.9, 1.1], ['bush', 7, 6, 8.5, 0.7, 1]],
    far: { colors: ['#9a80c0', '#b293c4'], shape: 'tower' }, arenaProp: 'lamp' },
  lava: { sky: ['#2a1030', '#8a2440', '#ff8a3a'], fog: '#b8433a', hemi: ['#ffd0c0', '#ff6030', 1.5], sun: ['#ffc08a', 1.7],
    ground: ['#ff6a1a', '#3a1c2c', '#ffc02a'], road: ['#6a4d66', '#5c415a', '#80607a'], curb: ['#ffb02e', '#3d2740'], arena: ['#6a4d66', '#ff7a1a'], lavaGround: true,
    decor: [['volcano_rock', 6, 6.5, 18, 0.7, 1.5], ['obsidian', 9, 7, 20, 0.8, 1.6], ['torch', 10, 5.3, 5.3, 1, 1], ['flame', 10, 5.3, 5.3, 1, 1, 0, true], ['volcano_rock', 8, 18, 32, 1.6, 3]],
    far: { colors: ['#5a1f3a', '#72284a'], shape: 'volcano' }, embers: true, arenaProp: 'obsidian' },
  space: { sky: ['#0a0630', '#2a1466', '#6a2c9a'], fog: '#3a1c72', hemi: ['#d8d0ff', '#7040c0', 1.8], sun: ['#ffffff', 1.6],
    ground: null, road: ['#38386e', '#303062', '#48488a'], curb: ['#48e0ff', '#ff6be0'], arena: ['#38386e', '#48e0ff'], neon: true,
    decor: [['crystal', 9, 6.5, 12, 0.6, 1.2, -0.5, true], ['asteroid', 6, 8, 24, 0.5, 1.5, -2], ['pylon', 11, 5.4, 5.4, 1, 1], ['planet', 37, 17, 30, 0.6, 1.5, 3]],
    far: { colors: ['#4a2a8a', '#5a35a0'], shape: 'planets' }, stars: true, arenaProp: 'pylon' },
};
D.b1 = D.building('#ff8f7a', '#c4556a'); D.b2 = D.building('#7fb8f0', '#4a6fb0'); D.b3 = D.building('#b39ae8', '#6f579e');

function speckle(g, w, h, colors, n, rmin, rmax) {
  g.fillStyle = colors[0]; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const x = R(0, w), y = R(0, h), r = R(rmin, rmax);
    g.fillStyle = colors[1 + (i & 1)];
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 0.7, 0, 0, 7); g.fill(); }
  }
}
const repeatTex = (t, rx, ry) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };

const roadCanvas = (theme, c) => canvasTex(256, 256, (g, w, h) => {
  speckle(g, w, h, c.road, 40, 3, 9);
  if (theme === 'city') { g.fillStyle = '#fff'; g.fillRect(122, 40, 12, 110); g.fillStyle = '#ffd23f'; g.fillRect(8, 0, 7, h); g.fillRect(241, 0, 7, h); }
  else if (c.neon) {
    g.strokeStyle = 'rgba(90,220,255,.55)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.strokeRect(i * 64, 0, 0.1, h); } g.strokeRect(0, 1, w, 0.1); g.strokeRect(0, 128, w, 0.1);
    g.fillStyle = '#ff6be0'; g.beginPath(); g.moveTo(128, 50); g.lineTo(158, 90); g.lineTo(140, 90); g.lineTo(128, 74); g.lineTo(116, 90); g.lineTo(98, 90); g.fill();
  } else if (theme === 'lava' || theme === 'snow') {
    g.strokeStyle = theme === 'lava' ? '#3d2840' : 'rgba(255,255,255,.8)'; g.lineWidth = 4;
    for (let y = 0; y < 4; y++) { g.beginPath(); g.moveTo(0, y * 64 + 2); g.lineTo(w, y * 64 + 2); g.stroke(); for (let x = (y % 2) * 42; x < w; x += 85) { g.beginPath(); g.moveTo(x, y * 64); g.lineTo(x, y * 64 + 64); g.stroke(); } }
  } else { g.fillStyle = c.road[2]; g.fillRect(12, 0, 6, h); g.fillRect(238, 0, 6, h); }
  g.fillStyle = 'rgba(40,20,60,.07)'; g.fillRect(0, 0, w, 128); // чередование полос — чувство скорости
});

const arenaCanvas = (c) => canvasTex(512, 512, g => {
  const [a, b] = c.arena;
  const circ = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(256, 256, r, 0, 7); g.fill(); };
  circ(256, b); circ(238, a);
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6;
  for (const r of [200, 130, 62]) { g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 16; i++) { const an = i / 16 * Math.PI * 2; g.fillStyle = 'rgba(40,20,60,.14)'; g.beginPath(); g.moveTo(256, 256); g.arc(256, 256, 200, an, an + Math.PI / 16); g.fill(); }
  for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2; g.fillStyle = '#fff'; g.beginPath(); g.arc(256 + Math.cos(an) * 220, 256 + Math.sin(an) * 220, 7, 0, 7); g.fill(); }
  circ(46, b); circ(30, '#ffffff');
});

const themeRes = (theme) => cached('env' + theme, () => {
  const c = T[theme]; seed = 99;
  const sky = canvasTex(16, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, c.sky[0]); gr.addColorStop(0.16, c.sky[1]); gr.addColorStop(0.3, c.sky[2]); gr.addColorStop(1, c.sky[2]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const road = roadCanvas(theme, c);
  const ground = c.ground && canvasTex(256, 256, (g, w, h) => c.lavaGround
    ? (speckle(g, w, h, [c.ground[0], c.ground[2], '#ff8a1a'], 30, 8, 26), g.fillStyle = c.ground[1], (() => { for (let i = 0; i < 26; i++) { const x = R(20, 236), y = R(20, 236), r = R(10, 24); g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + Math.cos(k) * r * R(0.7, 1.3), y + Math.sin(k) * r * R(0.7, 1.3)); g.fill(); } })())
    : speckle(g, w, h, c.ground, 70, 5, 20));
  return { sky, road, ground, arena: arenaCanvas(c), fog: c.fog };
});

// Плоскости (дорога, земля, арена) освещены одинаково в каждой точке, поэтому свет «запечён» в цвет
// дешёвого MeshBasic: картинка та же, что у Lambert, а пиксели (почти весь экран) считаются быстрее.
const SUN = [4, 10, 7];
function litFlat(c) {
  const ndl = SUN[1] / Math.hypot(...SUN);
  return new THREE.Color(c.hemi[0]).multiplyScalar(c.hemi[2]).add(new THREE.Color(c.sun[0]).multiplyScalar(c.sun[1] * ndl)).multiplyScalar(1 / Math.PI);
}
// Снег и искры движутся в вершинном шейдере — без пересылки массива в видеокарту каждый кадр.
function drift(mat, vel, time) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time; sh.uniforms.uVel = { value: vel };
    sh.vertexShader = 'uniform float uTime;\nuniform float uVel;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float k = float(gl_VertexID) * 3.0;
    transformed.x += 0.267 * (cos(k) - cos(uTime * 1.5 + k));
    transformed.y = mod(transformed.y + uTime * uVel, 14.0);`);
  };
  mat.customProgramCacheKey = () => 'drift';
}

export function buildEnvironment(theme, length = 400) {
  if (!T[theme]) theme = 'meadow';
  const c = T[theme], res = themeRes(theme);
  const group = new THREE.Group();
  const zA = 20, zB = -length - 60, L = zA - zB, zMid = (zA + zB) / 2;
  const arenaZ = -length - 18;

  // дорога
  const roadTex = repeatTex(res.road.clone(), 1, L / 9);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(9.2, L).rotateX(-HP), new THREE.MeshBasicMaterial({ map: roadTex, color: litFlat(c) }));
  road.position.set(0, 0, zMid); group.add(freeze(road));
  // бортики
  const curbGeo = merge([-1, 1].flatMap(s => {
    const p = [box(0.45, 0.26, L, c.curb[1], [s * 4.82, 0.02, zMid])];
    for (let z = zA; z > zB; z -= 4) p.push(box(0.47, 0.28, 2, c.curb[0], [s * 4.82, 0.025, z - 1]));
    if (c.neon || !c.ground) p.push(box(0.6, 1.0, L, '#24244e', [s * 4.7, -0.62, zMid]));
    return p;
  }));
  const curbs = addMesh(group, curbGeo, c.neon ? glow() : toon());
  freeze(curbs);

  // земля
  if (res.ground) {
    const gt = repeatTex(res.ground.clone(), 140 / 16, (L + 60) / 16);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, L + 60).rotateX(-HP), new THREE.MeshBasicMaterial({ map: gt, color: c.lavaGround ? new THREE.Color(1, 1, 1) : litFlat(c) }));
    ground.position.set(0, -0.08, zMid - 30); group.add(freeze(ground));
    ground.userData.tex = gt;
  }

  // арена
  const arena = new THREE.Mesh(new THREE.CircleGeometry(12.4, 56).rotateX(-HP), new THREE.MeshBasicMaterial({ map: res.arena, color: litFlat(c) }));
  arena.position.set(0, 0.025, arenaZ); group.add(freeze(arena));

  // декор: чанки по 60 м, чтобы работало отсечение по камере
  seed = 1234 + theme.length * 77;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const CH = 30, chunks = [];
  const lists = new Map();
  const put = (key, unlit, x, y, z, ry, sc) => {
    const k = `${key}|${unlit ? 1 : 0}|${Math.floor((zA - z) / CH)}`;
    if (!lists.has(k)) lists.set(k, []);
    lists.get(k).push(new THREE.Matrix4().compose(v.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), s.set(sc, sc, sc)));
  };
  c.decor.forEach(([key, step, x0, x1, s0, s1, y = 0, unlit], di) => {
    for (const side of [-1, 1]) {
      seed = 500 + di * 31 + side * 7 + (key === 'flame' || key === 'torch' ? -di * 31 : 0) + 100;
      for (let z = zA - (side > 0 ? step * 0.5 : 0); z > zB - 20; z -= step) {
        const aligned = x0 === x1;
        const x = side * R(x0, x1), zz = aligned ? z : z + R(-step * 0.3, step * 0.3), sc = R(s0, s1);
        const ry = key === 'car' || key === 'fence' ? 0 : key.startsWith('b') && key.length === 2 ? 0 : R(0, 6.28);
        if (Math.hypot(x, zz - arenaZ) < 14.5 + (x0 === x1 ? 0 : sc * 1.5)) continue;
        put(key, unlit, x, y, zz, ry, sc);
      }
    }
  });
  // кольцо вокруг арены
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2 + 0.17;
    const x = Math.sin(a) * 13.6, z = arenaZ + Math.cos(a) * 13.6;
    if (Math.abs(x) < 6) continue;
    const key = c.arenaProp, sc = key === 'tree' ? 0.9 : key === 'skullrock' ? 1 : 1.1;
    put(key, false, x, 0, z, a, sc);
    if (theme === 'lava' && i % 2) { put('torch', false, x * 0.93, 0, arenaZ + Math.cos(a) * 12.6, 0, 1); put('flame', true, x * 0.93, 0, arenaZ + Math.cos(a) * 12.6, 0, 1); }
  }
  for (const [k, list] of lists) {
    const [key, unlit] = k.split('|');
    const im = new THREE.InstancedMesh(dgeo(key), unlit === '1' ? glow() : toon(), list.length);
    list.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.computeBoundingSphere();
    group.add(freeze(im));
    const i = +k.split('|')[2];
    chunks.push({ im, z1: zA - i * CH + 3, z0: zA - (i + 1) * CH - 3 });
  }

  // дальний план — едет вместе с игроком
  const far = new THREE.Group(); group.add(far);
  const fogC = new THREE.Color(c.fog);
  const farGeo = cached('far' + theme, () => withDetail(0.7, () => {
    seed = 4321;
    const parts = [], col = i => '#' + new THREE.Color(c.far.colors[i % 2]).lerp(fogC, i % 2 ? 0.35 : 0.12).getHexString();
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1, x = side * (13 + (i >> 1) * 6.5 + R(-2, 2)), z = -R(68, 84), k = col(i);
      const sh = c.far.shape;
      if (sh === 'hill') parts.push(ball(R(8, 13), k, [x, -2, z], [1, R(0.55, 0.85), 0.6], undefined, 14));
      else if (sh === 'pyramid') { const h = R(8, 15); if (i < 8) parts.push(cone(h * 0.9, h, k, [x, h / 2 - 1, z], [0, Math.PI / 4, 0], 4)); else parts.push(ball(R(8, 12), k, [x, -4, z], [1.4, 0.7, 0.6], undefined, 12)); }
      else if (sh === 'peak' || sh === 'volcano') {
        const h = R(11, 20), r = h * 0.7;
        if (sh === 'peak') parts.push(cone(r, h, k, [x, h / 2 - 1, z], [0, R(0, 3), 0], 6), cone(r * 0.36, h * 0.36, '#f4f8ff', [x, h * 0.82 - 0.9, z + 0.3], [0, 0, 0], 6));
        else parts.push(cyl(r * 0.25, r, h, k, [x, h / 2 - 1, z], [0, R(0, 3), 0], 8), cyl(r * 0.2, r * 0.25, 0.8, '#ffb02e', [x, h - 0.9, z], [0, 0, 0], 8), cone(r * 0.09, h * 0.4, '#ff7a1a', [x + 0.5, h - h * 0.18 - 1, z + r * 0.45], [Math.PI, 0, 0], 4));
      } else if (sh === 'tower') {
        const h = R(9, 24), w = R(3.5, 6);
        parts.push(box(w, h, 3, k, [x, h / 2 - 1, z]), box(w * 0.5, 2, 2, k, [x, h, z]));
        for (let y = 2; y < h - 2; y += 2.2) parts.push(box(w * 0.7, 0.7, 0.1, '#ffe3b8', [x, y, z + 1.55]));
      } else if (i < 9) parts.push(rock(R(1.5, 3), k, [x, side < 0 ? R(-10, 0) : R(-6, 12), z - 6]));
    }
    if (c.far.shape === 'planets') parts.push(ball(7, '#ff7ac8', [-16, 9, -80], undefined, undefined, 24), torus(10.5, 0.55, '#ffd27a', [-16, 9, -80], [HP - 0.4, 0.3, 0], Math.PI * 2, undefined, 40), ball(3, '#5ad8ff', [17, 16, -82], undefined, undefined, 18));
    if (c.clouds) withDetail(0.7, () => [[-22, 17], [14, 21], [-2, 26], [30, 14], [-36, 12]].forEach(([x, y], i) => parts.push(ball(2.4, c.clouds, [x, y, -78 + i], [1.3, 0.7, 0.4], undefined, 12), ball(1.8, c.clouds, [x + 2.8, y - 0.4, -78 + i], [1.2, 0.7, 0.4], undefined, 10), ball(1.6, c.clouds, [x - 2.8, y - 0.5, -78 + i], [1.2, 0.65, 0.4], undefined, 10))));
    return merge(parts);
  }));
  const farMesh = addMesh(far, farGeo, cached('farMat', () => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  freeze(farMesh).frustumCulled = false;
  // снег / искры / звёзды
  let pts = null;
  const time = { value: 0 };
  if (c.snow || c.embers || c.stars) {
    const n = c.stars ? 600 : c.snow ? 320 : 130, a = new Float32Array(n * 3);
    seed = 77;
    for (let i = 0; i < n; i++) {
      a[i * 3] = R(-30, 30); a[i * 3 + 2] = R(-60, 12);
      a[i * 3 + 1] = c.stars ? (Math.abs(a[i * 3]) < 7 || i % 2 ? R(-30, -3) : R(0, 30)) : R(0, 14);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: radialTex(), size: c.stars ? 0.45 : 0.22, color: c.embers ? '#ffb23a' : '#ffffff', transparent: true, depthWrite: false, fog: !c.stars, blending: c.embers ? THREE.AdditiveBlending : THREE.NormalBlending }));
    pts.frustumCulled = false; group.add(pts);
    if (!c.stars) drift(pts.material, c.snow ? -1.8 : 1.3, time);
  }

  const hemi = new THREE.HemisphereLight(c.hemi[0], c.hemi[1], c.hemi[2]);
  const sun = new THREE.DirectionalLight(c.sun[0], c.sun[1]); sun.position.set(4, 10, 7);
  let t = 0;
  const groundTex = group.children.find(o => o.userData.tex)?.userData.tex;
  function update(dt, playerZ = 0) {
    t += dt;
    far.position.z = Math.max(playerZ, -length - 8);
    // куски декора позади камеры и за туманом не рисуем
    for (let i = 0; i < chunks.length; i++) { const c = chunks[i]; c.im.visible = c.z0 < playerZ + 22 && c.z1 > playerZ - 84; }
    if (c.lavaGround && groundTex) { groundTex.offset.x = Math.sin(t * 0.25) * 0.08; groundTex.offset.y = (t * 0.02) % 1; }
    time.value = t;
    if (pts) pts.position.z = playerZ;
  }
  update(0, 0);
  return { group, update, sky: res.sky, fog: new THREE.Fog(c.fog, 32, 92), lights: [hemi, sun] };
}
