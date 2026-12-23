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
  'weapon-boomerang': { rot: 45, shapes: [ // прямой угол, после поворота - «галочка» вверх
    s('M14 36C14 20 22 14 38 14H108C118 14 124 22 124 31C124 40 118 48 108 48H56C50 48 48 50 48 56V108C48 118 40 124 31 124C22 124 14 118 14 108z', '#ffb02e'),
    h('M24 34C24 26 28 22 38 22H106C112 22 114 26 114 28C92 32 60 26 42 32C32 38 34 60 26 102z', '#ffd978'),
    l('M88 17V45M101 17V45M17 88H45M17 101H45', '#e2452f', 8),
  ] },
  'weapon-shotgun': { rot: -30, shapes: [ // два толстых ствола и приклад
    s('M2 84L14 56C22 48 34 50 46 52V80L32 82L16 104C8 108 0 100 2 92z', '#b86a2c'),
    s(rr(44, 40, 80, 18, 7), '#c9d3e6'), s(rr(44, 62, 80, 18, 7), '#c9d3e6'),
    s(rr(36, 38, 30, 46, 8), '#ff5c3d'), s(rr(72, 76, 30, 15, 6), '#c98a45'), h(rr(42, 46, 18, 8, 4), '#ffd23f'),
    h(rr(70, 44, 48, 5, 2)), h(rr(116, 40, 8, 18, 3), '#3b3f5c'), h(rr(116, 62, 8, 18, 3), '#3b3f5c'),
  ] },
  'weapon-freezer': { shapes: [ // большая снежинка
    ...ol('M64 10V118M17 37L111 91M111 37L17 91', '#a6e4ff', 11),
    ...ol('M50 14L64 28L78 14M50 114L64 100L78 114M13 57L32 52L27 33M115 71L96 76L101 95M27 95L32 76L13 71M101 33L96 52L115 57', '#a6e4ff', 7),
    s('M64 42L83 53V75L64 86L45 75V53z', '#4aa8ee'), h('M64 49L76 57L64 64L52 57z', '#e6faff'),
  ] },
  'weapon-lightning': { shapes: [ // молния из жезла с шаром
    ...ol('M14 116L48 82', '#3b3f5c', 15), ...ol('M28 90L40 102M38 80L50 92', '#ffd23f', 7),
    s('M84 4L40 62h26L52 96L112 38H82L108 4z', '#9d5cff'), h('M86 12L56 54h20L70 72L96 46H70L96 12z', '#e9d8ff'),
    s(circle(48, 82, 13), '#c9a6ff'), h(circle(44, 78, 5), '#ffffff'),
  ] },
  'weapon-mortar': { shapes: [ // толстая труба на сошках и бомба
    ...ol('M60 80L86 118M60 80L42 118', '#aab5cc', 9),
    s('M10 80L58 30L92 62L46 108C34 116 8 96 10 80z', '#4a6fd8'), s('M48 24L60 12L108 58L96 72z', '#2f4796'), l('M30 62L66 96', '#ffd23f', 10),
    h('M22 76L56 40L64 47L30 84z'), s(circle(104, 24, 16), '#2f4796'), h(circle(99, 19, 5), '#ffffff'), l('M84 44L92 36', O, 7),
  ] },
  'weapon-laser': { rot: -30, shapes: [ // белый бластер и сплошной луч
    s('M14 74H40L30 112H8z', '#1f7f99'),
    s(rr(2, 40, 66, 38, 13), '#ffffff'), s('M18 40L28 22H50L48 40z', '#21b8d8'), h(rr(12, 54, 46, 10, 5), '#2fe6ff'),
    s(rr(66, 46, 14, 26, 5), '#3d4a80'), ...ol('M84 59H122', '#2fe6ff', 13), l('M84 59H122', '#ffffff', 4),
    s(star(112, 59, 20, 7), '#eaffff'),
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
