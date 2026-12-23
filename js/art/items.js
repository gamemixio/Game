// Сферы, ворота, щит развилки, барьер, зона опасности.
import * as THREE from 'three';
import { cached, uncache, merge, part, ball, rbox, box, cyl, cone, torus, poly, withDetail, toon, glow, outlineMat, addMesh, freeze, canvasTex, radialTex, shadow, glowSprite } from './util.js';
import { drawIcon } from './icondata.js';
import { WEAPON_META } from './meta.js';
import { lang } from '../i18n/index.js';

const HP = Math.PI / 2, INK = '#241c3d';
export const FONT = "'Nunito', 'Arial Rounded MT Bold', system-ui, sans-serif";

// ---------- сферы: один draw call (обводка склеена в геометрию) ----------
function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.3); s.bezierCurveTo(-0.45, 0, -0.38, 0.34, -0.16, 0.3); s.bezierCurveTo(-0.06, 0.28, 0, 0.2, 0, 0.14);
  s.bezierCurveTo(0, 0.2, 0.06, 0.28, 0.16, 0.3); s.bezierCurveTo(0.38, 0.34, 0.45, 0, 0, -0.3);
  return s;
}
const ex = (shape, d) => new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -d / 2);
function starShape(R, r) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = HP + i * Math.PI / 5, q = i % 2 ? r : R; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return s; }

const ORBS = {
  xp: () => [
    ball(0.27, '#25bfff', [0, 0, 0], undefined, undefined, 12), ball(0.2, '#8ef2ff', [-0.03, 0.06, 0.09], undefined, undefined, 10), ball(0.07, '#ffffff', [-0.11, 0.14, 0.23], undefined, undefined, 8),
    torus(0.38, 0.025, '#b9f7ff', [0, 0, 0], [HP - 0.5, 0.2, 0]),
  ],
  bad: () => [
    ball(0.3, '#b44dff', [0, 0.04, 0], [1.05, 1, 0.9]), rbox(0.3, 0.18, 0.26, 0.06, '#b44dff', [0, -0.23, 0]),
    ...[-1, 1].flatMap(f => [ball(0.095, '#2a0c45', [-0.12, 0.04, 0.25 * f], [1, 1.1, 0.5]), ball(0.095, '#2a0c45', [0.12, 0.04, 0.25 * f], [1, 1.1, 0.5]), ball(0.028, '#ff5ce0', [-0.11, 0.04, 0.3 * f]), ball(0.028, '#ff5ce0', [0.11, 0.04, 0.3 * f]),
      cone(0.045, 0.08, '#2a0c45', [0, -0.09, 0.26 * f], [0, 0, 0], 3), box(0.02, 0.12, 0.02, '#2a0c45', [-0.06, -0.25, 0.135 * f]), box(0.02, 0.12, 0.02, '#2a0c45', [0.06, -0.25, 0.135 * f])]),
    ...[0, 1, 2, 3, 4, 5].map(i => { const a = i / 6 * Math.PI * 2; return cone(0.07, 0.22, '#6b1fb0', [Math.sin(a) * 0.4, Math.cos(a) * 0.4, -0.02], [0, 0, -a], 4); }),
  ],
  coin: () => [
    cyl(0.34, 0.34, 0.09, '#ffb612', [0, 0, 0], [HP, 0, 0], 20), torus(0.33, 0.04, '#ffd84a', [0, 0, 0]),
    part(ex(starShape(0.19, 0.085), 0.11), '#fff3a0'),
  ],
  heart: () => [part(ex(heartShape(), 0.16), '#ff3d63', [0, 0, 0], [0, 0, 0], 1.15), ball(0.055, '#ffd0da', [-0.19, 0.17, 0.16]), ball(0.055, '#ffd0da', [0.19, 0.17, -0.16]), box(0.08, 0.26, 0.34, '#ffffff', [0, 0.02, 0]), box(0.26, 0.08, 0.34, '#ffffff', [0, 0.02, 0])],
};

export function createOrb(type = 'xp') {
  if (!ORBS[type]) type = 'xp';
  const geo = cached('orb' + type, () => withDetail(0.75, () => merge(ORBS[type]())));
  const group = new THREE.Group();
  const m = addMesh(group, geo, type === 'xp' ? glow() : toon());
  m.position.y = 0.8;
  let t = Math.random() * 6;
  return { group, update(dt) {
    t += dt;
    m.position.y = 0.8 + Math.sin(t * 3.2) * 0.1;
    if (type === 'bad') { m.rotation.y = Math.sin(t * 2) * 0.45; const s = 1.05 + Math.sin(t * 7) * 0.07; m.scale.set(s, s, s); }
    else if (type === 'heart') { m.rotation.y = Math.sin(t * 2) * 0.6; const s = 1 + Math.max(0, Math.sin(t * 6)) * 0.12; m.scale.set(s, s, s); }
    else m.rotation.y = t * (type === 'coin' ? 3 : 1.6);
  } };
}

// ---------- текст на canvas ----------
function outlinedText(g, text, x, y, size, maxW, fill = '#fff') {
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = `900 ${size}px ${FONT}`;
  const w = g.measureText(text).width;
  if (w > maxW) { size *= maxW / w; g.font = `900 ${size}px ${FONT}`; }
  g.strokeStyle = INK; g.lineWidth = size * 0.2; g.strokeText(text, x, y + size * 0.04); g.strokeText(text, x, y);
  g.fillStyle = fill; g.fillText(text, x, y);
}
// Переведённую подпись, которую пришлось бы ужать заметно сильнее русской, рисуем в две строки.
const RU_EM = 5.99; // ширина типовой русской подписи урона в долях кегля (Nunito 900)
function needsTwoLines(g, label, size, maxW) {
  if (!label.includes(' ')) return false;
  g.font = `900 ${size}px ${FONT}`;
  const fit = w => Math.min(1, maxW / w);
  return fit(g.measureText(label.replace('-', '+')).width) < 0.85 * fit(RU_EM * size); // знак не влияет на выбор
}
// Шрифт может загрузиться позже — тогда перерисуем готовые текстуры
const redraw = new Map();
function textTex(key, w, h, draw) {
  return cached(key, () => { const t = canvasTex(w, h, draw); redraw.set(key, () => { const c = t.image, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); draw(g, c.width, c.height); t.needsUpdate = true; }); return t; });
}
if (typeof document !== 'undefined' && document.fonts) {
  // по символу из каждого подмножества: латиница, расширенная латиница, кириллица
  Promise.all([800, 900].map(wt => document.fonts.load(`${wt} 40px 'Nunito'`, 'Ab1×ążğşışœЯжєїґ'))).then(() => redraw.forEach(f => f())).catch(() => {});
}

// вытесненная из кэша надпись: перерисовывать под шрифт больше нечего
export const forgetText = (key) => redraw.delete(key);

const captions = new Set(); // ключи текстур с подписями ворот
// Освободить все нарисованные подписи (звать при смене языка, до создания новых ворот; пулы gate:* очистить).
// Ворота, оставшиеся в пуле или на дороге, не ломаются: three.js загрузит их текстуру заново.
export function dropTexts() {
  let n = 0;
  for (const key of captions) {
    const tex = uncache(key);
    if (tex) { tex.dispose(); n++; }
    redraw.delete(key);
  }
  captions.clear();
  return n;
}

// ---------- ворота ----------
export function createGate({ good = true, label = '', icon = 'xp', width = 4 } = {}) {
  const group = new THREE.Group(), inner = new THREE.Group(); group.add(inner);
  const H = 2.5, c = good ? '#1f9bff' : '#ff3b4e', c2 = good ? '#66f08a' : '#ff8a3d';
  const tw = 512, th = Math.max(128, Math.min(512, Math.round(512 * H / width / 16) * 16));
  const russian = lang() === 'ru';
  const key = `gate${good}|${label}|${icon}|${th}`;
  captions.add(key);
  const tex = textTex(key, tw, th, g => {
    const gr = g.createLinearGradient(0, 0, 0, th);
    gr.addColorStop(0, good ? 'rgba(90,240,140,.92)' : 'rgba(255,140,61,.92)');
    gr.addColorStop(0.55, good ? 'rgba(31,155,255,.72)' : 'rgba(255,59,78,.75)');
    gr.addColorStop(1, good ? 'rgba(31,120,255,.5)' : 'rgba(210,20,60,.55)');
    g.fillStyle = gr; g.fillRect(0, 0, tw, th);
    g.fillStyle = 'rgba(255,255,255,.14)';
    for (let x = -th; x < tw; x += 90) { g.beginPath(); g.moveTo(x, th); g.lineTo(x + 40, th); g.lineTo(x + 40 + th * 0.5, 0); g.lineTo(x + th * 0.5, 0); g.fill(); }
    const two = !russian && needsTwoLines(g, label, th * 0.42, tw * 0.9);
    drawIcon(g, { xp: 'xp', health: 'health', damage: 'damage', rate: 'rate' }[icon] || 'xp', tw / 2, th * (two ? 0.16 : 0.27), th * (two ? 0.23 : 0.4));
    if (two) { // число крупно, слово под ним
      const i = label.indexOf(' ');
      outlinedText(g, label.slice(0, i), tw / 2, th * 0.47, th * 0.31, tw * 0.9);
      outlinedText(g, label.slice(i + 1), tw / 2, th * 0.80, th * 0.24, tw * 0.9);
    } else outlinedText(g, label, tw / 2, th * 0.70, th * 0.42, tw * 0.9);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 14; g.strokeRect(7, 7, tw - 14, th - 14);
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.FrontSide });
  const panel = new THREE.Mesh(cached(`gp${width}`, () => new THREE.PlaneGeometry(width - 0.2, H)), mat);
  panel.position.y = 0.3 + H / 2; inner.add(panel);
  const frame = cached(`gf${good}${width}`, () => merge([-1, 1].flatMap(s => [
    cyl(0.13, 0.13, 3.05, c, [s * (width / 2 - 0.08), 1.52, 0], [0, 0, 0], 10), ball(0.2, c2, [s * (width / 2 - 0.08), 3.12, 0]), cyl(0.24, 0.28, 0.2, '#514a7a', [s * (width / 2 - 0.08), 0.1, 0], [0, 0, 0], 12),
  ]).concat([cyl(0.08, 0.08, width - 0.16, c2, [0, 0.3 + H + 0.05, 0], [0, 0, HP], 8)])));
  freeze(addMesh(inner, frame));
  let t = 0, popping = -1;
  return {
    group,
    update(dt) {
      t += dt;
      if (popping >= 0) {
        popping += dt;
        const k = Math.min(1, popping / 0.35);
        inner.scale.set(1 + k * 0.25, 1 + k * 0.35, 1);
        mat.opacity = 1 - k;
        if (k >= 1) group.visible = false;
      } else panel.scale.y = 1 + Math.sin(t * 4) * 0.012;
    },
    pop() { if (popping < 0) popping = 0; },
    // вернуть ворота после pop() — чтобы держать их в пуле
    reset() { t = 0; popping = -1; inner.scale.set(1, 1, 1); panel.scale.y = 1; mat.opacity = 1; group.visible = true; },
  };
}

// ---------- щит развилки ----------
export function createForkSign({ weaponId = 'stone', zombies = 0, danger = false, width = 4.4 } = {}) {
  const group = new THREE.Group();
  const main = danger ? '#ff4757' : '#2fbf5b', dark = danger ? '#b01f3c' : '#147a44';
  const tex = textTex(`fork${weaponId}|${zombies}|${danger}`, 512, 400, g => {
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    rr(6, 6, 500, 388, 56); g.fillStyle = INK; g.fill();
    rr(20, 20, 472, 360, 44); g.fillStyle = main; g.fill();
    rr(36, 36, 440, 208, 32); g.fillStyle = '#fff7e0'; g.fill();
    g.save(); rr(36, 36, 440, 208, 32); g.clip();
    g.translate(256, 140); g.fillStyle = WEAPON_META[weaponId]?.color || '#ffd23f'; g.globalAlpha = 0.28;
    for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(320, -44); g.lineTo(320, 44); g.fill(); }
    g.restore();
    drawIcon(g, 'weapon-' + weaponId, 256, 140, 208);
    drawIcon(g, 'zombie', 134, 313, 116);
    outlinedText(g, '×' + zombies, 320, 318, 108, 260, '#ffffff');
    if (danger) { drawIcon(g, 'skull', 66, 62, 72); drawIcon(g, 'skull', 446, 62, 72); }
  });
  const sw = Math.min(width - 0.7, 3.5), sh = sw * 400 / 512, y = 4.0;
  const board = new THREE.Mesh(cached(`fb${sw}`, () => new THREE.PlaneGeometry(sw, sh)), cached(`fm${weaponId}|${zombies}|${danger}`, () => new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 })));
  board.position.set(0, y, 0.12); group.add(freeze(board));
  const frame = cached(`ff${danger}${width}`, () => {
    const parts = [rbox(sw * 0.96, sh * 0.96, 0.16, 0.08, dark, [0, y, 0])];
    for (const s of [-1, 1]) parts.push(cyl(0.12, 0.15, y, dark, [s * (width / 2 - 0.22), y / 2, 0], [0, 0, 0], 10), cyl(0.24, 0.3, 0.24, '#514a7a', [s * (width / 2 - 0.22), 0.12, 0], [0, 0, 0], 12), ball(0.2, '#ffd23f', [s * (width / 2 - 0.22), y + 0.1, 0]));
    parts.push(cyl(0.09, 0.09, width - 0.44, main, [0, y - sh / 2 - 0.1, 0], [0, 0, HP], 8));
    return merge(parts);
  });
  freeze(addMesh(group, frame));
  return { group };
}

export function createBarrier(length = 20) {
  const g = new THREE.Group();
  const geo = cached('barrier' + length, () => withDetail(0.75, () => {
    const parts = [], n = Math.max(1, Math.round(length / 1.5)), step = length / n;
    for (let i = 0; i < n; i++) {
      const z = -step * (i + 0.5);
      parts.push(rbox(0.34, 0.6, step - 0.06, 0.1, i % 2 ? '#ffffff' : '#ff4757', [0, 0.36, z]));
      parts.push(cyl(0.07, 0.07, 0.4, '#514a7a', [0, 0.82, z], [0, 0, 0], 6), ball(0.13, '#ffd23f', [0, 1.06, z], undefined, undefined, 8));
    }
    parts.push(rbox(0.6, 0.1, length, 0.04, '#514a7a', [0, 0.05, -length / 2]), cone(0.45, 0.9, '#ffb02e', [0, 0.5, 0.5], [HP * 0.35, 0, 0], 4));
    return merge(parts);
  }));
  freeze(addMesh(g, geo));
  return g;
}

// ---------- препятствия ----------
// Красно-белые полосы = опасно. Не больше 3 draw call на штуку, геометрии общие.
const RED = '#ff3347', WHITE = '#ffffff', DARK = '#3b3560';
const OB = { // оттенки по теме: шипы, корпус бочки, «шапка» стенки
  meadow: { spike: '#eef3ff', plate: '#6d6788', body: '#d8913f', seam: '#8a5424', top: '#5fd13b' },
  desert: { spike: '#fff1d0', plate: '#7a5a4a', body: '#c9752c', seam: '#7c431c', top: '#ffb52e' },
  snow:   { spike: '#bfeaff', plate: '#56688f', body: '#8fd8ff', seam: '#3f86c4', top: '#ffffff' },
  city:   { spike: '#eef3ff', plate: '#565d78', body: '#8d99b8', seam: '#4d566f', top: '#8e7bff' },
  lava:   { spike: '#ffd23f', plate: '#3a2a35', body: '#6b4552', seam: '#ff7a1f', top: '#ff6a2b' },
  space:  { spike: '#f0d8ff', plate: '#46337a', body: '#9b6bff', seam: '#43e8ff', top: '#c25bff' },
};

// Диагональная полоса: параллелограмм, обрезанный прямоугольником w×h
function stripeShape(x0, step, w, h) {
  let pts = [[x0, -h / 2], [x0 + step, -h / 2], [x0 + step + h, h / 2], [x0 + h, h / 2]];
  for (const side of [-1, 1]) {
    const inside = q => q[0] * side <= w / 2, out = [];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      if (inside(a)) out.push(a);
      if (inside(a) !== inside(b)) { const k = (side * w / 2 - a[0]) / (b[0] - a[0]); out.push([side * w / 2, a[1] + (b[1] - a[1]) * k]); }
    });
    pts = out;
  }
  return pts.length > 2 ? new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1]))) : null;
}

function spikePlate(c) {
  const p = [rbox(2.2, 0.1, 1.6, 0.04, c.plate, [0, 0.03, 0])];
  // полосатый бортик: его видно издалека, даже когда шипы спрятаны
  for (let i = 0; i < 8; i++) for (const z of [-0.72, 0.72]) p.push(box(0.275, 0.17, 0.17, i % 2 ? WHITE : RED, [-0.9625 + i * 0.275, 0.085, z]));
  for (let i = 0; i < 4; i++) for (const x of [-1.02, 1.02]) p.push(box(0.17, 0.17, 0.3175, i % 2 ? RED : WHITE, [x, 0.085, -0.476 + i * 0.3175]));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) p.push(cyl(0.17, 0.17, 0.02, '#1d1833', [-0.66 + i * 0.44, 0.085, -0.4 + j * 0.4], [0, 0, 0], 8));
  return merge(p);
}
function spikeTips(c) {
  const p = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x = -0.66 + i * 0.44, z = -0.4 + j * 0.4;
    p.push(cone(0.16, 0.48, c.spike, [x, 0.3, z], [0, 0, 0], 6), cone(0.072, 0.22, RED, [x, 0.55, z], [0, 0, 0], 6));
  }
  return merge(p, true);
}
function barrel(c) {
  const R = 0.55, turn = [0, 0, HP];
  const band = (w, x, color, r = R) => cyl(r, r, w, color, [x, 0, 0], turn, 14);
  const p = [band(1.5, 0, c.body, R - 0.03)];
  for (const x of [-0.56, 0, 0.56]) p.push(band(0.13, x - 0.065, RED, R), band(0.13, x + 0.065, WHITE, R));
  for (const x of [-0.77, 0.77]) p.push(band(0.1, x, DARK, R + 0.01), cyl(0.3, 0.3, 0.04, c.seam, [x * 1.07, 0, 0], turn, 10), box(0.04, 0.82, 0.12, DARK, [x * 1.08, 0, 0]));
  // рейки вдоль корпуса — по ним видно, что бочка катится
  for (let i = 0; i < 4; i++) { const a = i * HP + 0.5; p.push(box(1.5, 0.07, 0.11, c.seam, [0, Math.cos(a) * (R - 0.01), Math.sin(a) * (R - 0.01)], [a, 0, 0])); }
  return merge(p, true);
}
function wallBlock(c) {
  const w = 2.16, h = 1.2, y = 0.82, p = [rbox(w, h, 0.34, 0.04, WHITE, [0, y, 0])];
  for (let i = 0, x = -w / 2 - h; x < w / 2; i++, x += 0.42) {
    const s = i % 2 === 0 && stripeShape(x, 0.42, w - 0.04, h - 0.04);
    if (s) p.push(part(new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: false }).translate(0, 0, -0.21), RED, [0, y, 0]));
  }
  p.push(rbox(2.4, 0.16, 0.5, 0.06, c.top, [0, 1.5, 0]));
  for (const x of [-1.11, 1.11]) p.push(rbox(0.18, 1.5, 0.48, 0.05, DARK, [x, 0.75, 0]), rbox(0.3, 0.16, 0.7, 0.05, DARK, [x, 0.08, 0]));
  return merge(p, true);
}

const STILL = {};
export function createObstacle({ type = 'spikes', theme = 'meadow' } = {}) {
  const c = OB[theme] || OB.meadow, id = theme in OB ? theme : 'meadow';
  const group = new THREE.Group(), inner = new THREE.Group(); group.add(inner);
  const solid = geo => { const m = freeze(addMesh(inner, geo)); freeze(addMesh(m, geo.userData.out || geo, outlineMat(0.045))); return m; };
  let tips = null, drum = null;
  if (type === 'barrel') {
    const sh = shadow(0.9, 0.34); sh.scale.set(1.1, 1, 0.7); group.add(freeze(sh));
    drum = solid(cached('obBarrel' + id, () => barrel(c)));
    drum.matrixAutoUpdate = true; drum.position.y = 0.56;
  } else if (type === 'wall') {
    const sh = shadow(1.45, 0.34); sh.scale.z = 0.4; group.add(freeze(sh));
    solid(cached('obWall' + id, () => wallBlock(c)));
  } else {
    type = 'spikes';
    freeze(addMesh(inner, cached('obPlate' + id, () => spikePlate(c))));
    tips = solid(cached('obTips' + id, () => spikeTips(c)));
    tips.matrixAutoUpdate = true;
  }
  const HIDDEN = -0.53; // спрятанные шипы: из решётки торчат только красные кончики
  let popping = -1;
  function reset() {
    popping = -1; group.visible = true; inner.scale.set(1, 1, 1); inner.position.y = 0;
    if (tips) tips.position.y = HIDDEN;
    if (drum) drum.rotation.x = 0;
  }
  reset();
  return {
    group,
    update(dt, st = STILL) {
      if (tips) tips.position.y = HIDDEN * (1 - Math.max(0, Math.min(1, st.up || 0)));
      if (drum && st.roll !== undefined) drum.rotation.x = st.roll;
      if (popping >= 0) { // подпрыгнуть, сплющиться и пропасть
        popping += dt;
        const k = Math.min(1, popping / 0.3), s = 1 - k * k;
        inner.scale.set((1 + k * 0.6) * s, s * s, (1 + k * 0.6) * s);
        inner.position.y = Math.sin(k * Math.PI) * 0.5;
        if (k >= 1) group.visible = false;
      }
    },
    pop() { if (popping < 0) popping = 0; },
    reset,
  };
}

// ---------- красная зона атаки ----------
const zoneTex = () => cached('zoneTex', () => canvasTex(256, 256, g => {
  const r = g.createRadialGradient(128, 128, 20, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,40,70,.22)'); r.addColorStop(1, 'rgba(255,40,70,.62)');
  g.fillStyle = r; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 121, 0, 7); g.stroke();
  g.strokeStyle = '#ff2446'; g.lineWidth = 6; g.setLineDash([26, 14]); g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke();
  g.setLineDash([]); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.roundRect(114, 66, 28, 84, 14); g.fill(); g.beginPath(); g.arc(128, 178, 16, 0, 7); g.fill();
}));
const ZONE_RED = new THREE.Color('#ff1540'), ZONE_HOT = new THREE.Color('#ffd23f');
export function createDangerZone(radius = 2) {
  const group = new THREE.Group();
  const geo = cached('zoneGeo', () => new THREE.CircleGeometry(1, 40).rotateX(-HP));
  const base = new THREE.Mesh(geo, cached('zoneBase', () => new THREE.MeshBasicMaterial({ map: zoneTex(), transparent: true, depthWrite: false })));
  const fillMat = new THREE.MeshBasicMaterial({ color: '#ff1540', transparent: true, opacity: 0.4, depthWrite: false });
  const fill = new THREE.Mesh(geo, fillMat);
  base.scale.setScalar(radius); base.position.y = 0.06; fill.position.y = 0.08; base.renderOrder = 1; fill.renderOrder = 2;
  group.add(base, fill);
  function set(t) {
    t = Math.max(0, Math.min(1, t));
    fill.scale.setScalar(Math.max(0.001, radius * t));
    fillMat.opacity = t > 0.82 ? 0.75 : 0.42;
    fillMat.color.copy(t > 0.93 ? ZONE_HOT : ZONE_RED);
  }
  set(0);
  return { group, set };
}
