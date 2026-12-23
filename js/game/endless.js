// Бесконечный режим (уровни 7+): def уровня собирается из проверенных кусков.
// Всё зависит только от (runSeed, n): повтор после проигрыша даёт тот же уровень.
import { LEVELS, SIMPLE } from './config.js';

export const MAX_LEVEL = 9999;
// награды дальше 10-го уровня не растут
export const rewardLevel = (n) => Math.min(n, 10);

const THEMES = ['meadow', 'desert', 'snow', 'city', 'lava', 'space'];
// пары особого оружия (слабее, сильнее): сильнейшее - «оружие уровня»
export const KITS = [['boomerang', 'freezer'], ['shotgun', 'lightning'], ['freezer', 'mortar'], ['lightning', 'laser'], ['shotgun', 'mortar']];
const BOSS_PATTERNS = ['sweep', 'gap', 'triple', 'chase', 'meteor', 'halves'];
const MINI_PATTERNS = ['slam', 'sweep', 'triple', 'gap'];
export const MODS = ['coins', 'fog', 'rush', 'tough', 'horde', 'spikes', 'charge'];
const CLASH = [['fog', 'rush'], ['fog', 'spikes'], ['rush', 'tough'], ['tough', 'horde']];
export const clash = (a, b) => CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

// Куски: [категория, с какого уровня, сегменты от параметров уровня]
const gate = (a, b) => [['gates', a, b], ['orbs', 5]];
const crowd = (p, less = 0) => ['crowd', p.C - less, p.F, p.T];
export const PIECES = {
  orbs: ['rest', 7, () => [['orbs', 8]]],
  gXp: ['gate', 7, () => gate('xp:12', 'hp:30')],
  gDmg: ['gate', 7, () => gate('dmg:20', '-xp:10')],
  gRate: ['gate', 7, (p) => gate('rate:20', `-hp:${p.H}`)],
  gX2: ['gate', 10, () => gate('x2', '-dmg:20')],
  gHeal: ['rest', 7, () => [['gates', 'hp:40', 'dmg:15'], ['orbs', 6]]],
  anti: ['skull', 7, () => [['anti', 10]]],
  crowd: ['fight', 7, (p) => [crowd(p)]],
  crowdGate: ['fight', 7, (p) => [crowd(p), ['gates', 'hp:35', 'rate:15']]],
  antiCrowd: ['fight', 12, (p) => [['anti', 8], crowd(p, 2)]],
  spikes: ['obst', 7, (p) => [['spikes', p.R], ['orbs', 4]]],
  barrels: ['obst', 7, (p) => [['barrels', p.R], ['orbs', 4]]],
  walls: ['obst', 9, (p) => [['walls', p.R], ['orbs', 4]]],
  combo: ['obst', 15, () => [['spikes', 2], ['walls', 2]]],
  forkEasy: ['fork', 7, () => [['fork', 0.22, 3]]],
  forkHard: ['fork', 10, () => [['fork', 0.5, 3]]],
};
export const HEAVY = ['fight', 'skull', 'obst'];
const AFTER_FIGHT = 10; // м

function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function levelSeed(runSeed, n) {
  let h = (Math.imul(runSeed | 0, 0x9E3779B1) ^ Math.imul(n | 0, 0x85EBCA6B)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x2545F491);
  return (h ^ (h >>> 13)) >>> 0 || 1;
}

function pickMods(n, rnd) {
  const out = [];
  if (n < 8 || n % 5 === 0) return out;
  const want = n >= 25 ? 2 : 1;
  while (out.length < want) {
    const free = MODS.filter((m) => !out.includes(m) && !out.some((o) => clash(o, m)));
    out.push(free[Math.floor(rnd() * free.length)]);
  }
  return out;
}

// Порядок кусков по правилам: категория не повторяется подряд, после двух тяжёлых - отдых
// или ворота, рядом с мини-боссом нет толпы, один кусок не чаще двух раз.
function arrange(n, p, rnd, { mini, finish, forks, extraObst }) {
  const K = p.K + (extraObst ? 1 : 0), half = Math.floor(K / 2);
  const slots = new Set();
  while (slots.size < forks) {
    const free = [];
    for (let i = 2; i < K; i++) if (!slots.has(i) && !slots.has(i - 1) && !slots.has(i + 1)) free.push(i);
    if (!free.length) { slots.clear(); continue; }
    slots.add(free[Math.floor(rnd() * free.length)]);
  }
  // начало и финиш тоже идут в счёт повторов
  const ids = ['orbs', 'gXp'], used = { gXp: 1, crowdGate: finish ? 1 : 0 };
  let prev = 'gate', heavy = 0, fork = 0, wantObst = extraObst;
  for (let i = 0; i < K; i++) {
    if (mini && i === half) { ids.push('mini'); prev = 'mini'; heavy = 0; }
    let id;
    if (slots.has(i)) id = fork++ && n >= 10 ? 'forkHard' : 'forkEasy';
    else {
      const last = i === K - 1 && finish;
      const nearMini = mini && (i === half - 1 || i === half);
      const ok = Object.keys(PIECES).filter((key) => {
        const [cat, from] = PIECES[key];
        if (cat === 'fork' || n < from || cat === prev) return false;
        if (cat !== 'rest' && (used[key] || 0) >= 2) return false;
        const hard = HEAVY.includes(cat);
        if (hard && heavy >= 2) return false;
        // дальше развилка или финишная толпа - третьего тяжёлого перед ними не бывает
        if (hard && heavy === 1 && (slots.has(i + 1) || last)) return false;
        return !(cat === 'fight' && (nearMini || last));
      });
      const obst = ok.filter((key) => PIECES[key][0] === 'obst');
      const list = wantObst && obst.length ? obst : ok;
      id = list.length ? list[Math.floor(rnd() * list.length)] : 'orbs';
      if (PIECES[id][0] === 'obst') wantObst = false;
    }
    const cat = PIECES[id][0];
    used[id] = (used[id] || 0) + 1;
    heavy = HEAVY.includes(cat) ? heavy + 1 : 0;
    prev = cat;
    ids.push(id);
  }
  if (finish) ids.push('crowdGate');
  return ids;
}

export function generate(runSeed, n) {
  const rnd = mulberry(levelSeed(runSeed, n));
  const k = Math.min(1, (n - 7) / 23); // сложность: потолок на 30-м уровне
  const mods = pickMods(n, rnd), has = (m) => mods.includes(m);
  const p = {
    C: 6 + Math.round(4 * k), F: k >= 0.5 ? 2 : 1, T: k >= 1 ? 3 : k >= 0.34 ? 2 : 1,
    R: k >= 0.5 ? 3 : 2, H: 20 + Math.round(10 * k), K: 8 + Math.round(2 * k),
  };
  let zombieHp = 110 + 60 * k;
  if (has('tough')) zombieHp *= 1.25;
  if (has('horde')) { p.C = Math.min(13, Math.round(p.C * 1.3)); zombieHp *= 0.8; }

  const big = n % 5 === 0, mini = big || n % 5 === 2;
  // первые уровни с большим боссом мягче, к 25-му - полная сила
  const ease = big ? 1 - 0.2 * Math.max(0, Math.min(1, (25 - n) / 15)) : 1;
  const dmg = (28 + 16 * k) * ease, warn = 1.3 - 0.25 * k, cd = 2.4 - 0.4 * k;
  const pieces = arrange(n, p, rnd, { mini, finish: !big, forks: n >= 20 ? 3 : 2, extraObst: has('spikes') });
  const kit = KITS[(n - 7) % KITS.length];
  return {
    theme: THEMES[(n - 7) % THEMES.length], unlock: kit[1], weapons: [...SIMPLE, ...kit], start: 'crossbow',
    tanks: 0.12, fast: true, zombieHp: Math.round(zombieHp), zombieDmg: 13 + 3 * k, power: (1.4 + 1.2 * k) * ease,
    boss: big ? { sec: 18, dmg, warn, cd, pattern: BOSS_PATTERNS[(n / 5) % BOSS_PATTERNS.length] } : undefined,
    mini: mini ? { sec: 9, dmg: 0.75 * dmg, warn: warn + 0.1, cd: cd - 0.2, pattern: MINI_PATTERNS[Math.floor(n / 5) % MINI_PATTERNS.length] } : undefined,
    pieces,
    segments: pieces.flatMap((id, i) => {
      if (id !== 'mini') return PIECES[id][2](p);
      // сразу за боем препятствия: ряды дальше, чтобы после боя успело появиться предупреждение
      return [PIECES[pieces[i + 1]]?.[0] === 'obst' ? ['mini', AFTER_FIGHT] : ['mini']];
    }),
    mods,
    coinsPer: (has('coins') ? 6 : 3) + (has('tough') ? 1 : 0) + (has('spikes') ? 1 : 0),
    zombieSpeed: has('rush') ? 1.25 : 1,
    fog: has('fog') ? [27, 60] : null,
    charge: has('charge') ? 1.2 : 1,
  };
}

export const defOf = (n, runSeed) => (n <= LEVELS.length ? LEVELS[n - 1] : generate(runSeed, n));
