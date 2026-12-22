// Векторные иконки (viewBox 128×128). Один источник для SVG-файлов и для canvas-текстур щитов и ворот.
const O = '#241c3d';
const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const rr = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
// s: фигура с контуром; h: блик/деталь без контура; l: линия
const s = (d, fill) => ({ d, fill, stroke: O, sw: 12 });
const h = (d, fill = 'rgba(255,255,255,.55)') => ({ d, fill });
const l = (d, stroke, sw = 6) => ({ d, stroke, sw });
const ol = (d, color, sw) => [l(d, O, sw + 11), l(d, color, sw)];
const star = (cx, cy, R, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * q).toFixed(1) + ' ' + (cy + Math.sin(a) * q).toFixed(1); } return d + 'z'; };
const heart = 'M64 110C20 80 12 60 14 44C17 24 34 18 46 20C55 22 61 28 64 35C67 28 73 22 82 20C94 18 111 24 114 44C116 60 108 80 64 110z';
const bolt = 'M74 8L24 72h30l-8 48 58-68H72l12-44z';

export const ICONDATA = {
  'weapon-stone': { shapes: [
    s('M22 74L34 40L62 22L98 32L112 66L96 100L56 110L28 98z', '#a9b4c6'),
    h('M34 40L62 22L98 32L72 46L44 52z', '#d6dde9'), h('M96 100L56 110L28 98L60 86z', '#7f8aa0'),
    l('M72 46L78 64L96 72', '#6b7590', 6), h(circle(46, 64, 6)),
    l('M6 46H20M4 64H14M8 82H18', O, 7),
  ] },
  'weapon-spear': { rot: -45, shapes: [ // длинное древко, каменный листовидный наконечник, верёвка
    ...ol('M-12 64H90', '#b9752f', 9), l('M-8 61H76', '#dda45c', 3),
    s('M86 64L98 46L114 44L146 64L114 84L98 82z', '#9aa4b8'), h('M92 62L100 50L113 49L136 62z', '#d3dae8'), l('M94 64H138M112 64l-8 14M122 64l-8-12', '#66718c', 4),
    ...[72, 80, 88].flatMap(x => ol(`M${x} 54l6 20`, '#f4dca6', 5)),
  ] },
  'weapon-bow': { rot: -45, shapes: [
    ...ol('M46 8C104 24 104 104 46 120', '#c8702e', 13), l('M46 8L28 64L46 120', O, 9), l('M46 8L28 64L46 120', '#ffffff', 4),
    ...ol('M28 64H104', '#f2d9a0', 7), s('M98 48L124 64L98 80z', '#7ccf4a'), s('M26 64L10 48H30L44 64L30 80H10z', '#ff5c7a'),
    s(rr(82, 48, 16, 32, 7), '#7ccf4a'),
  ] },
  'weapon-crossbow': { rot: -35, shapes: [
    ...ol('M70 12C104 36 104 92 70 116', '#2fc7b0', 13), l('M70 12L46 64L70 116', O, 9), l('M70 12L46 64L70 116', '#ffffff', 4),
    s('M6 52H92a8 8 0 0 1 8 8v8a8 8 0 0 1-8 8H44L30 96H8L18 70H6z', '#b86a2c'), h(rr(16, 56, 72, 7, 3)),
    ...ol('M46 62H112', '#e8eef8', 5), s('M106 50L126 62L106 74z', '#c9d3e6'),
  ] },
  'weapon-blunderbuss': { rot: -20, shapes: [
    s('M4 80L18 56C26 48 36 50 46 52L60 58V78L40 80L22 102C14 108 4 98 4 90z', '#b86a2c'),
    s('M40 48H86C96 46 108 34 120 30V94C108 90 96 80 86 78H40z', '#ffb02e'),
    s(rr(112, 26, 14, 72, 7), '#ffd23f'), s(rr(66, 44, 10, 38, 3), '#8a5a2b'), h(rr(46, 53, 56, 8, 4)),
    ...ol('M46 82C46 100 66 100 66 82', '#ffd23f', 5), s('M46 48L40 34L56 32L60 48z', '#c9d3e6'),
  ] },
  'weapon-minigun': { rot: -18, shapes: [
    s(rr(56, 36, 66, 15, 6), '#c9d3e6'), s(rr(56, 56, 70, 15, 6), '#e8eef8'), s(rr(56, 76, 66, 15, 6), '#aab5cc'),
    s(rr(96, 32, 12, 64, 5), '#6e7894'),
    s(rr(14, 32, 52, 64, 16), '#5b8cff'), h(rr(22, 40, 34, 10, 5)), s(circle(40, 68, 12), '#ffd23f'),
    ...ol('M24 30C24 8 56 8 56 30', '#3e5fc4', 8), s(rr(20, 94, 30, 24, 6), '#ffb02e'),
  ] },
  'weapon-rocket': { rot: -32, shapes: [
    s(rr(14, 42, 78, 44, 12), '#4f9d5d'), s(rr(6, 36, 20, 56, 7), '#35704a'), s(rr(80, 36, 18, 56, 7), '#35704a'),
    s('M98 44C114 46 124 56 126 64C124 72 114 82 98 84z', '#ff5c5c'), h(rr(30, 49, 46, 9, 4)),
    s('M40 86L34 112H52L58 86z', '#8a5a2b'), s(rr(44, 22, 26, 18, 6), '#ffd23f'), h(star(57, 66, 13, 6), '#ffd23f'),
  ] },
  'weapon-laser': { rot: -28, shapes: [
    s('M22 74H52L40 114H16z', '#8d3fb5'),
    s('M10 48C10 40 18 36 28 36H76C88 36 92 46 92 56V70C92 76 86 80 78 80H18C12 80 10 74 10 68z', '#ffffff'),
    s(rr(88, 46, 20, 24, 5), '#ff4fd8'), s(rr(106, 40, 10, 36, 4), '#c33bd0'), s(circle(121, 58, 7), '#ffd1f5'),
    h(rr(24, 52, 54, 12, 6), '#ff4fd8'), h(rr(28, 54, 30, 4, 2), '#ffffff'), s('M34 36L48 18H70L66 36z', '#ff4fd8'),
  ] },
  'weapon-plasma': { rot: -28, shapes: [
    s('M20 78H50L40 112H16z', '#3d4a80'),
    s(rr(4, 42, 62, 46, 18), '#5966a8'), h(rr(14, 50, 40, 9, 4)),
    s('M56 44C70 14 96 16 112 30L100 42C90 34 78 36 74 46z', '#c9d3e6'),
    s('M56 86C70 116 96 114 112 100L100 88C90 96 78 94 74 84z', '#c9d3e6'),
    s(circle(90, 65, 24), '#39e6ff'), h(circle(90, 65, 13), '#c8fbff'), h(circle(83, 57, 6), '#ffffff'),
    l('M112 58l14-8M114 66h13M112 74l14 8', '#39e6ff', 6),
  ] },

  xp: { shapes: [s(circle(64, 64, 50), '#2fd4ff'), h(circle(64, 64, 32), '#8ef0ff'), s(star(64, 66, 34, 15), '#ffffff'), h(circle(40, 36, 9), '#ffffff')] },
  health: { shapes: [s(heart, '#ff4766'), h('M28 42C30 30 40 28 48 31C38 36 34 42 32 52C28 52 27 47 28 42z'), s('M54 46h20v14h14v20H74v14H54V80H40V60h14z', '#ffffff')] },
  damage: { shapes: [
    s(star(64, 64, 60, 34), '#ff8a1f'),
    s('M64 30L84 52H74V74H54V52H44z', '#ffffff'), s(rr(52, 80, 24, 14, 5), '#ffffff'),
  ] },
  rate: { shapes: [s(bolt, '#ffd21f'), h('M70 22L40 62h8L72 30z'), l('M14 40h18M8 58h16M104 86h18M96 104h14', O, 8)] },
  magnet: { shapes: [
    s('M18 20H48V68C48 90 80 90 80 68V20H110V68C110 130 18 130 18 68z', '#ff5c5c'),
    s('M18 20H48V42H18z', '#e8eef8'), s('M80 20H110V42H80z', '#e8eef8'), h(rr(25, 50, 8, 28, 4)),
  ] },
  coin: { shapes: [s(circle(64, 64, 54), '#ffc21f'), h(circle(64, 64, 40), '#ffdc4d'), s(star(64, 67, 30, 13), '#fff2a8'), l('M28 46C34 34 44 26 56 24', '#fffbe0', 8)] },
  skull: { shapes: [
    s('M64 10C30 10 14 34 14 60C14 76 22 86 34 92V108C34 114 38 118 44 118H84C90 118 94 114 94 108V92C106 86 114 76 114 60C114 34 98 10 64 10z', '#f4efff'),
    h(circle(43, 62, 14), O), h(circle(85, 62, 14), O), h('M64 74L56 90H72z', O), l('M52 100v16M64 100v16M76 100v16', O, 5),
  ] },
  star: { shapes: [s(star(64, 68, 60, 28), '#ffcf24'), h(star(64, 68, 36, 17), '#ffe56e'), h(circle(50, 52, 6), '#ffffff')] },
  'star-off': { shapes: [s(star(64, 68, 60, 28), '#6c6890'), h(star(64, 68, 36, 17), '#807ca4')] },
  play: { shapes: [s('M36 20C36 12 44 8 51 12L108 54C115 59 115 69 108 74L51 116C44 120 36 116 36 108z', '#ffffff')] },
  pause: { shapes: [s(rr(28, 18, 26, 92, 10), '#ffffff'), s(rr(74, 18, 26, 92, 10), '#ffffff')] },
  home: { shapes: [s('M64 12L118 58C122 62 120 68 114 68H106V108C106 112 102 116 98 116H30C26 116 22 112 22 108V68H14C8 68 6 62 10 58z', '#ffffff'), h(rr(52, 76, 24, 40, 6), O)] },
  retry: { shapes: [...ol('M100 46C92 30 76 24 62 24C40 24 24 42 24 64C24 86 40 104 64 104C80 104 94 95 100 82', '#ffffff', 17), s('M122 20L118 68L76 52z', '#ffffff')] },
  shop: { shapes: [s('M36 40C36 4 92 4 92 40H82C82 18 46 18 46 40z', '#ffffff'), s('M18 40H110L102 112C101 117 98 118 94 118H34C30 118 27 117 26 112z', '#ffffff'), h(star(64, 80, 26, 12), '#ffb02e')] },
  levels: { shapes: [s(rr(14, 14, 44, 44, 12), '#ffffff'), s(rr(70, 14, 44, 44, 12), '#ffffff'), s(rr(14, 70, 44, 44, 12), '#ffffff'), s(rr(70, 70, 44, 44, 12), '#ffd23f')] },
  music: { shapes: [s('M46 28L110 12V88C110 112 72 114 72 94C72 80 88 76 96 80V42L60 51V100C60 124 22 126 22 106C22 92 38 88 46 92z', '#ffffff')] },
  sound: { shapes: [s('M12 46H34L68 18V110L34 82H12z', '#ffffff'), ...ol('M84 44C94 54 94 74 84 84', '#ffffff', 9), ...ol('M100 28C120 48 120 80 100 100', '#ffffff', 9)] },
  back: { shapes: [s('M60 16L12 64L60 112V84H112V44H60z', '#ffffff')] },
  next: { shapes: [s('M68 16L116 64L68 112V84H16V44H68z', '#ffffff')] },
  lock: { shapes: [...ol('M38 62V42C38 8 90 8 90 42V62', '#c9d3e6', 13), s(rr(22, 56, 84, 62, 14), '#ffc21f'), h(circle(64, 82, 10), O), h(rr(59, 84, 10, 20, 4), O)] },
  zombie: { shapes: [
    s(circle(64, 68, 52), '#7ed957'), s('M40 24L46 4L58 18L68 2L74 20L90 12L86 30z', '#4a7a2c'),
    s(circle(44, 58, 18), '#ffffff'), s(circle(88, 60, 13), '#ffffff'), h(circle(48, 60, 7), O), h(circle(86, 61, 5), O),
    s('M38 90C52 104 76 106 92 88C78 92 54 94 38 90z', '#3d2b52'), h('M56 93h12v10H58z', '#ffffff'),
  ] },
  crown: { shapes: [s('M14 36L40 62L64 18L88 62L114 36L104 108H24z', '#ffc21f'), h(rr(30, 88, 68, 10, 4), '#fff2a8'), s(circle(64, 70, 8), '#ff5c7a')] },
  hand: { shapes: [s('M46 20C46 6 68 6 68 20V58C70 52 86 52 87 62C90 56 104 58 104 68C108 64 120 68 118 80L112 102C108 116 98 122 86 122H70C58 122 52 118 46 110L20 76C14 66 26 56 36 64L46 74z', '#ffffff'), l('M68 58v18M87 62v16M104 68v12', '#b9b3d6', 5)] },
};

const paths = new Map(); // разобранные контуры переиспользуются
const path = d => { let p = paths.get(d); if (!p) paths.set(d, p = new Path2D(d)); return p; };
// Рисует иконку на canvas синхронно (центр cx,cy, размер size)
export function drawIcon(g, name, cx, cy, size) {
  const ic = ICONDATA[name];
  if (!ic) return;
  g.save();
  g.translate(cx, cy);
  if (ic.rot) g.rotate(ic.rot * Math.PI / 180);
  const k = size / 128 * (ic.rot ? 0.86 : 0.93);
  g.scale(k, k); g.translate(-64, -64);
  g.lineCap = g.lineJoin = 'round';
  for (const sh of ic.shapes) {
    const p = path(sh.d);
    if (sh.stroke) { g.strokeStyle = sh.stroke; g.lineWidth = sh.sw; g.stroke(p); }
    if (sh.fill) { g.fillStyle = sh.fill; g.fill(p); }
  }
  g.restore();
}

export function iconSVG(name) {
  const ic = ICONDATA[name], k = ic.rot ? 0.86 : 0.93;
  const body = ic.shapes.map(sh => `<path d="${sh.d}" fill="${sh.fill || 'none'}"${sh.stroke ? ` stroke="${sh.stroke}" stroke-width="${sh.sw}" paint-order="stroke"` : ''}/>`).join('\n  ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" stroke-linecap="round" stroke-linejoin="round">
<g transform="translate(64 64) rotate(${ic.rot || 0}) scale(${k}) translate(-64 -64)">
  ${body}
</g>
</svg>
`;
}
