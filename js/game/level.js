// Строит список объектов уровня из сегментов config. d - дистанция от старта (z = -d).
import { LEVELS, RULES, WEAPON_ORDER } from './config.js';
import { sizeCrowd } from './risk.js';
import { rand, range } from './rng.js';

const LANE = 2.3;
export const FORK_LEN = 44;

export function parseGate(spec) {
  const bad = spec[0] === '-';
  const [kind, v] = (bad ? spec.slice(1) : spec).split(':');
  const value = Number(v) || 0;
  const icon = { xp: 'xp', x2: 'xp', hp: 'health', dmg: 'damage', rate: 'rate' }[kind];
  const sign = bad ? '−' : '+';
  const label = kind === 'x2' ? 'x2 ОПЫТ'
    : kind === 'xp' ? `${sign}${value} ОПЫТ`
    : kind === 'hp' ? `${sign}${value}% ♥`
    : kind === 'dmg' ? `${sign}${value}% УРОН`
    : `${sign}${value}% ТЕМП`;
  return { good: !bad, stat: kind, value, icon, label };
}

function crowd(items, n, fast, tank, cx, halfW, d0, depth, lane) {
  const kinds = [];
  for (let i = 0; i < n; i++) kinds.push(i < tank ? 'tank' : i < tank + fast ? 'fast' : 'normal');
  // перемешать
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const cols = Math.max(2, Math.round(halfW));
  const rows = Math.ceil(n / cols);
  kinds.forEach((type, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = cx - halfW + (c + 0.5) * (2 * halfW / cols) + range(-0.3, 0.3);
    const d = d0 + (rows > 1 ? r / (rows - 1) : 0) * depth + range(-0.6, 0.6);
    items.push({ kind: 'zombie', type, x, d, lane });
  });
}

export function buildLevel(n) {
  const def = LEVELS[n - 1];
  const items = [], forks = [], minis = [];
  let d = 16;
  for (const seg of def.segments) {
    const [type, a, b, c] = seg;
    if (type === 'orbs' || type === 'anti') {
      let x = range(-3, 3), dir = rand() < 0.5 ? -1 : 1;
      for (let i = 0; i < a; i++) {
        x += dir * range(0.4, 0.9);
        if (Math.abs(x) > 3.2) { x = 3.2 * Math.sign(x); dir = -dir; }
        const orb = i % 4 === 3 ? 'coin' : 'xp';
        items.push({ kind: 'orb', type: orb, x, d: d + i * 2.6 });
        if (type === 'anti' && i % 2 === 1) {
          const bx = x > 0 ? x - range(2.2, 3.4) : x + range(2.2, 3.4);
          items.push({ kind: 'orb', type: 'bad', x: bx, d: d + i * 2.6 });
        } else if (type === 'orbs' && i % 3 === 1) {
          items.push({ kind: 'orb', type: 'coin', x: -x, d: d + i * 2.6 });
        }
      }
      d += a * 2.6 + 7;
    } else if (type === 'gates') {
      const flip = rand() < 0.5;
      const pair = flip ? [b, a] : [a, b];
      d += 6;
      pair.forEach((spec, i) => {
        if (spec) items.push({ kind: 'gate', x: i ? LANE : -LANE, d, width: 4.2, pair: true, ...parseGate(spec) });
      });
      d += 14;
    } else if (type === 'crowd') {
      d += 8;
      crowd(items, a, b || 0, c || 0, 0, 3.4, d, 7, 0);
      d += 18;
      if (rand() < 0.4) items.push({ kind: 'orb', type: 'heart', x: range(-3, 3), d: d - 5 });
    } else if (type === 'fork') {
      d += 30; // чтобы щиты было видно заранее
      // оружие и число зомби станут известны позже (resolveFork), когда ясно, что в руках у героя
      const fork = { kind: 'fork', d, len: FORK_LEN, big: a, small: b, bigSide: rand() < 0.5 ? -1 : 1, sides: [] };
      forks.push(fork);
      items.push(fork);
      d += FORK_LEN + 6;
    } else if (type === 'mini') {
      d += 14;
      const mini = { kind: 'mini', d };
      minis.push(mini);
      items.push(mini);
      d += 22;
    }
  }
  items.sort((p, q) => p.d - q.d);
  const length = Math.ceil(d + 8);
  return { def, n, items, forks, minis, length, stopD: length + RULES.arenaStop, bossD: length + RULES.arenaBoss };
}

// Малая сторона даёт оружие на ступень лучше нынешнего, большая - на две-три.
// Возвращает новые объекты уровня.
export function resolveFork(fork, run) {
  const items = [];
  const cur = WEAPON_ORDER.indexOf(run.weapon), top = WEAPON_ORDER.length - 1;
  const [cost, step] = fork.big;
  if (cur >= top - 1) {
    // лучше оружия почти нет: вместо развилки пара честных бонусов
    fork.len = 0;
    ['hp:30', 'dmg:20'].forEach((spec, i) => items.push(
      { kind: 'gate', x: i ? LANE : -LANE, d: fork.d + 4, width: 4.2, pair: true, ...parseGate(spec) }));
    return items;
  }
  const d = fork.d;
  const comps = [
    { ...sizeCrowd(run, cost, fork.small + 4), big: true, weapon: cur + step, side: fork.bigSide },
    { zombies: fork.small, tank: 0, fast: 0, big: false, weapon: cur + 1, side: -fork.bigSide },
  ];
  for (const { zombies, tank, fast, big, weapon, side } of comps) {
    const weaponId = WEAPON_ORDER[Math.min(top, weapon)];
    fork.sides.push({ x: side * LANE, side, weaponId, zombies, tank, fast, big });
    crowd(items, zombies, fast, tank, side * 2.55, 1.6, d + 13, big ? 16 : 8, side);
    items.push({ kind: 'weapon', id: weaponId, x: side * LANE, d: d + 36, lane: side });
    items.push({ kind: 'orb', type: 'coin', x: side * LANE, d: d + 40 });
    if (big) items.push({ kind: 'orb', type: 'coin', x: side * LANE, d: d + 42 });
  }
  fork.sides.sort((p, q) => p.side - q.side);
  return items;
}
