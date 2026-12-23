// Препятствия: раскладка рядами и положение в любой момент - чистые функции от пути героя.
import { OBSTACLE, HERO } from './config.js';
import { rand, range } from './rng.js';

// Бочка катится навстречу: n.d - место, где она поравняется с героем.
export const obstacleD = (o, runD) => (o.type === 'barrel' ? o.d + OBSTACLE.roll * Math.min(OBSTACLE.rollFrom, o.d - runD) : o.d);
// Стенка ездит вправо-влево: в момент встречи стоит в cx + amp*sin(phase).
export const obstacleX = (o, runD) => (o.type === 'wall' ? o.cx + o.amp * Math.sin(o.phase + (o.d - runD) * OBSTACLE.sway) : o.cx);
// Насколько выдвинуты шипы, 0..1.
export const spikesUp = (o, time) => Math.max(0, Math.min(1, 0.5 + 1.6 * Math.sin(time * OBSTACLE.spikePace + o.phase)));
export const halfWidth = (type) => OBSTACLE.types[type].w / 2;
// Всё, что препятствие занимает по x за время движения.
export const sweep = (o) => [o.cx - (o.amp || 0) - halfWidth(o.type), o.cx + (o.amp || 0) + halfWidth(o.type)];

export function collides(o, runD, heroX, time) {
  const t = OBSTACLE.types[o.type];
  return Math.abs(obstacleD(o, runD) - runD) < t.depth / 2 + 0.2
    && Math.abs(obstacleX(o, runD) - heroX) < t.w / 2 - OBSTACLE.slack + OBSTACLE.heroHalf
    && (o.type !== 'spikes' || spikesUp(o, time) > 0.6);
}

const make = (type, cx, d, extra) => ({ kind: 'obstacle', type, cx, x: cx, d, amp: 0, phase: range(0, 6.28), ...extra });

// n рядов подряд начиная с d0; возвращает d конца участка.
// В каждом ряду свободен один из трёх коридоров, соседние ряды - в пределах досягаемости.
// Крайние препятствия стоят у самого бордюра: по краю дороги тоже не проскочить всегда.
export function obstacleRows(items, type, n, d0) {
  const side = OBSTACLE.lane;
  let lane = type === 'wall' ? (rand() < 0.5 ? -1 : 1) : Math.floor(rand() * 3) - 1;
  let d = d0 + 6;
  for (let i = 0; i < n; i++, d += OBSTACLE.row) {
    if (i) lane = type === 'wall' ? (rand() < 0.5 ? -lane : lane) : Math.max(-1, Math.min(1, lane + Math.floor(rand() * 3) - 1));
    if (type === 'wall') items.push(make(type, -lane * 1.9, d, { amp: 1.3 }));
    else {
      const edge = OBSTACLE.types[type].edge;
      for (const cx of lane ? [0, -lane * edge] : [-edge, edge]) items.push(make(type, cx, d));
    }
    items.push({ kind: 'orb', type: i % 2 ? 'xp' : 'coin', x: Math.max(-HERO.maxX, Math.min(HERO.maxX, lane * side)), d });
  }
  return d0 + 6 + (n - 1) * OBSTACLE.row + 9;
}
