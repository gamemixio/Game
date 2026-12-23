// Строит список объектов уровня из сегментов config. d - дистанция от старта (z = -d).
import { RULES, WEAPONS, ZOMBIE, HERO, weaponsOf } from './config.js';
import { defOf } from './endless.js';
import { obstacleRows } from './obstacles.js';
import { sizeCrowd, bossHp } from './risk.js';
import { t } from '../i18n/index.js';
import { rand, range } from './rng.js';

const LANE = 2.3;
export const FORK_LEN = 44;

export const gateLabel = (g) => (g.stat === 'x2' ? t('gate.x2')
  : t('gate.' + g.stat, { v: (g.good ? '+' : '−') + g.value }));

export function parseGate(spec) {
  const bad = spec[0] === '-';
  const [kind, v] = (bad ? spec.slice(1) : spec).split(':');
  const value = Number(v) || 0;
  const icon = { xp: 'xp', x2: 'xp', hp: 'health', dmg: 'damage', rate: 'rate' }[kind];
  const gate = { good: !bad, stat: kind, value, icon };
  gate.label = gateLabel(gate);
  return gate;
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

// ---------- паузы без событий ----------
// самая длинная допустимая пауза, м (≈3 с бега)
export const GAP_MAX = 22;
// по зомби стреляют издалека, сильное оружие убивает их задолго до встречи:
// для пауз считается, что толпа «происходит» на этих расстояниях до места появления
const ZOMBIE_MARKS = [24, 14];
const OBSTACLE_SEGMENTS = { spikes: 'spikes', barrels: 'barrel', walls: 'wall' };

// Где герой встречает объект: зомби идут навстречу, поэтому раньше места появления.
export function eventD(it) {
  if (it.kind === 'fork') return null;
  if (it.kind !== 'zombie') return it.d;
  const v = ZOMBIE[it.type].speed;
  return it.d - RULES.activate * v / (HERO.speed + v);
}

// Чистая функция: что добавить между from и to, чтобы пауз длиннее max не было.
// x - полоса для добавки (null - змейкой по всей дороге).
export function fillGaps(items, from, to, { max = GAP_MAX, x = null, random = rand } = {}) {
  const marks = [from, to];
  for (const it of items) {
    const at = it.kind === 'zombie' ? ZOMBIE_MARKS.map((m) => it.d - m) : [eventD(it)];
    for (const d of at) if (d !== null && d > from && d < to) marks.push(d);
  }
  marks.sort((p, q) => p - q);
  const out = [];
  let coins = 0;
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1], gap = marks[i] - a;
    const n = Math.ceil(gap / max) - 1;
    for (let k = 1; k <= n; k++) {
      const c = a + gap * k / (n + 1);
      const side = random() < 0.5 ? -1 : 1, base = x ?? side * (0.8 + random() * 1.6);
      // монета только в каждой третьей добавке, чтобы доход почти не рос
      const coin = coins++ % 3 === 1;
      for (let j = -1; j <= 1; j++) {
        out.push({ kind: 'orb', type: j || !coin ? 'xp' : 'coin', x: x === null ? base + j * 0.6 : base, d: c + j * 2.4 });
      }
    }
  }
  return out;
}

// Здоровье боссов - из набора оружия и сложности: столько секунд боя лучшим оружием набора.
function withBosses(def, weapons) {
  const foe = (cfg) => cfg && { ...cfg, hp: bossHp(weapons, cfg.sec, def.power) };
  return { ...def, boss: foe(def.boss), mini: foe(def.mini) };
}

export function buildLevel(n, runSeed = 1) {
  const base = defOf(n, runSeed);
  const weapons = base.weapons || weaponsOf(n);
  const def = withBosses(base, weapons);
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
    } else if (OBSTACLE_SEGMENTS[type]) {
      d = obstacleRows(items, OBSTACLE_SEGMENTS[type], a, d);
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
      d += 22 + (a || 0); // a - добавочный отступ после боя
    }
  }
  const length = Math.ceil(d + 8);
  // содержимое развилок появится позже (resolveFork) - здесь только отметки, где оно будет
  const later = forks.flatMap((f) => [8, 22, 36].map((k) => ({ kind: 'later', d: f.d + k })));
  items.push(...fillGaps(items.concat(later), 0, length + RULES.arenaStop));
  items.sort((p, q) => p.d - q.d);
  return { def, n, weapons, items, forks, minis, length, stopD: length + RULES.arenaStop, bossD: length + RULES.arenaBoss };
}

// Что лежит на развилке. Большая сторона: особое, малая: следующее по силе простое (простые
// кончились - слабейшее особое слабее большого; если и такого нет - нынешнее, оно даст опыт).
// Сильнейшее из набора предлагается не позже второй развилки, на первой - предыдущее особое.
// null - лучше нынешнего в наборе нет.
export function forkWeapons(fork, run) {
  const { tier } = WEAPONS[run.weapon];
  const better = (id) => WEAPONS[id].tier > tier;
  const simple = run.L.weapons.filter((id) => !WEAPONS[id].special);
  const special = run.L.weapons.filter((id) => WEAPONS[id].special);
  const newest = special[special.length - 1], previous = special[special.length - 2];
  if (!newest || !better(newest)) return null;
  const big = previous && run.L.forks.indexOf(fork) === 0 && better(previous) ? previous : newest;
  const below = (id) => better(id) && WEAPONS[id].tier < WEAPONS[big].tier;
  return { small: simple.find(below) || special.find(below) || run.weapon, big };
}

// Возвращает новые объекты уровня.
export function resolveFork(fork, run) {
  const items = [];
  const offer = forkWeapons(fork, run);
  if (!offer) {
    // лучшего оружия нет: вместо развилки полноценный участок той же длины
    fork.len = 0;
    const d = fork.d;
    obstacleRows(items, ['spikes', 'barrel', 'wall'][Math.floor(rand() * 3)], 2, d - 3);
    crowd(items, fork.small + 2, 0, 0, 0, 3.4, d + 31, 6, 0);
    ['hp:30', 'dmg:20'].forEach((spec, i) => items.push(
      { kind: 'gate', x: i ? LANE : -LANE, d: d + 41, width: 4.2, pair: true, ...parseGate(spec) }));
    items.push(...fillGaps(items, d, d + FORK_LEN + 6));
    return items;
  }
  const d = fork.d;
  const comps = [
    { ...sizeCrowd(run, fork.big, fork.small + 4), big: true, weaponId: offer.big, side: fork.bigSide },
    { zombies: fork.small, tank: 0, fast: 0, big: false, weaponId: offer.small, side: -fork.bigSide },
  ];
  for (const { zombies, tank, fast, big, weaponId, side } of comps) {
    fork.sides.push({ x: side * LANE, side, weaponId, zombies, tank, fast, big });
    crowd(items, zombies, fast, tank, side * 2.55, 1.6, d + 13, big ? 16 : 8, side);
    items.push({ kind: 'weapon', id: weaponId, x: side * LANE, d: d + 36, lane: side });
    items.push({ kind: 'orb', type: 'coin', x: side * LANE, d: d + 40 });
    if (big) items.push({ kind: 'orb', type: 'coin', x: side * LANE, d: d + 42 });
  }
  fork.sides.sort((p, q) => p.side - q.side);
  // на каждой стороне свои паузы
  for (const side of [-1, 1]) {
    items.push(...fillGaps(items.filter((it) => it.x * side > 0), d, d + FORK_LEN + 6, { x: side * LANE }));
  }
  return items;
}
