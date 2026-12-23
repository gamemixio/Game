// Все числа баланса и описания уровней.

export const WEAPON_ORDER = ['stone', 'spear', 'bow', 'crossbow', 'blunderbuss', 'minigun', 'rocket', 'laser', 'plasma'];

// dmg - урон снаряда, rate - выстрелов в секунду, speed - м/с, range - м.
export const WEAPONS = {
  stone:       { dmg: 11,  rate: 2.2, speed: 26, range: 19 },
  spear:       { dmg: 18,  rate: 1.9, speed: 30, range: 21, pierce: 1 },
  bow:         { dmg: 18,  rate: 2.6, speed: 34, range: 23 },
  crossbow:    { dmg: 34,  rate: 2.0, speed: 40, range: 24, pierce: 1 },
  blunderbuss: { dmg: 16,  rate: 1.4, speed: 32, range: 17, pellets: 5, spread: 0.13 },
  minigun:     { dmg: 12,  rate: 10,  speed: 42, range: 23, spread: 0.03, jitter: true },
  rocket:      { dmg: 95,  rate: 1.6, speed: 26, range: 25, splash: 2.8, splashK: 0.7 },
  laser:       { dmg: 52,  rate: 4.0, speed: 60, range: 27, pierce: 5 },
  plasma:      { dmg: 100, rate: 3.0, speed: 36, range: 26, splash: 2.2, splashK: 0.6, pierce: 1 },
};

export const HERO = {
  speed: 8.2,           // бег вперед, м/с
  sideSpeed: 15,        // максимум вбок, м/с
  keySpeed: 10,         // стрелки, м/с
  maxX: 3.9,
  hp: 100,
  hpPerLevel: 7,
  dmgPerLevel: 0.075,
  maxLevel: 20,
  eraLevels: [1, 4, 8, 12],
  xpNeed: (lvl) => 6 + (lvl - 1) * 2,
  healOnLevel: 0.06,    // доля макс. здоровья при новом уровне
  magnet: 1.0,
  multMin: 0.6,
  multMax: 2.2,
};

export const SHOP = {
  damage: { step: 0.10, max: 10, prices: [50, 80, 120, 170, 230, 300, 380, 470, 570, 700] },
  health: { step: 14,   max: 10, prices: [40, 70, 100, 140, 190, 250, 320, 400, 500, 620] },
  rate:   { step: 0.07, max: 8,  prices: [60, 100, 150, 210, 280, 360, 450, 560] },
  magnet: { step: 0.55, max: 5,  prices: [40, 80, 130, 190, 260] },
};

// Препятствия. Урон - доля макс. здоровья, один раз на препятствие.
export const OBSTACLE = {
  types: { spikes: { w: 2.2, depth: 1.6, edge: 3.4 }, barrel: { w: 1.6, depth: 1.1, edge: 3.65 }, wall: { w: 2.4, depth: 0.5 } },
  damage: 0.10,
  safe: 0.8,          // неуязвимость после удара, с
  slack: 0.1,         // хитбокс чуть уже вида, м
  heroHalf: 0.3,
  row: 9,             // между рядами, м
  lane: 2.6,          // центры боковых коридоров
  roll: 0.3,          // скорость бочки в долях скорости героя
  rollFrom: 20,       // бочка трогается за столько метров
  sway: 0.22,         // качание стенки, рад на метр пути героя
  spikePace: 2.4,
};

export const ZOMBIE = {
  normal: { hp: 1,    speed: 2.0, dmg: 1,   xp: 1, r: 0.55 },
  fast:   { hp: 0.65, speed: 3.8, dmg: 0.8, xp: 1, r: 0.5 },
  tank:   { hp: 3.2,  speed: 1.4, dmg: 1.9, xp: 3, r: 0.8 },
};

export const RULES = {
  activate: 27,         // зомби оживают, когда герой ближе этого
  homing: 3.6,          // скорость смещения зомби к герою по x
  barrierGap: 0.75,
  horizon: 72,
  farHorizon: 90,
  miniGap: 11,
  arenaStop: 12,
  arenaBoss: 24,
  // бой: не короче minFight (щит босса), ярость гарантирует конец до 45 с
  minFight: 11,
  enrageAt: 28,
  furyAt: 37,
  miniEnrageAt: 18,
  miniFuryAt: 30,
  furyWarn: 1.0,          // предупреждение волн ярости, с
  escapeAt: 45,           // босс убегает: уровень не пройден
  miniEscapeAt: 35,       // мини-босс убегает без награды
  dangerShare: 0.3,       // щит зелёный, только если толпа отнимет не больше этой доли здоровья
  tankCap: 0.4,           // предел доли здоровяков: больше делает толпу непредсказуемой
  crowdMax: 30,           // больше зомби на стороне не ставим - дальше растёт число здоровяков
  miniHeal: 0.3,
  coinsPerCoin: 3,
  winBonus: (level) => 40 + level * 20,
  loseBonus: (level, progress) => Math.round(10 + level * 8 * progress),
  stars: [0, 0.34, 0.67],   // доля здоровья для 1/2/3 звезд
};

// Ворота: 'xp:12' 'hp:30' 'dmg:20' 'rate:15' 'x2' и те же с минусом.
// Сегменты:
//  ['orbs', n]                 дорожка сфер и монет
//  ['anti', n]                 сферы вперемешку с фиолетовыми черепами
//  ['gates', left, right]      пара ворот (null - пусто); стороны перемешиваются
//  ['crowd', n, fast, tank]    толпа на всей дороге
//  ['fork', [cost, step], n]   развилка. Большая сторона: толпа, отнимающая без прокачки долю
//                              cost здоровья, оружие на step ступеней лучше. Малая: n зомби, +1 ступень.
//  tanks: доля здоровяков в большой толпе; fast: добавлять ли бегунов.
//  ['mini']                    мини-босс
//  ['spikes' | 'barrels' | 'walls', n]  n рядов препятствий с монетами в безопасном проходе
export const LEVELS = [
  {
    theme: 'meadow', start: 'stone', zombieHp: 17, zombieDmg: 7,
    boss: { hp: 620, dmg: 17, pattern: 'slam', cd: 2.4, warn: 1.5 },
    segments: [
      ['orbs', 8], ['gates', 'xp:8', 'hp:20'], ['orbs', 7], ['crowd', 4], ['orbs', 6],
      ['fork', [0.18, 2], 4], ['gates', 'dmg:20', '-xp:5'], ['anti', 8], ['crowd', 6],
      ['gates', 'x2', 'rate:15'], ['orbs', 9], ['fork', [0.22, 2], 5], ['gates', 'hp:30', 'xp:12'], ['orbs', 7], ['orbs', 5],
    ],
  },
  {
    theme: 'desert', start: 'stone', zombieHp: 22, zombieDmg: 8,
    mini: { hp: 320, dmg: 14, pattern: 'slam', cd: 2.2, warn: 1.35 },
    boss: { hp: 1350, dmg: 22, pattern: 'sweep', cd: 2.4, warn: 1.3 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', 'xp:10'], ['spikes', 2], ['crowd', 6, 1], ['fork', [0.6, 2], 3],
      ['gates', 'xp:12', '-hp:20'], ['anti', 8], ['mini'], ['orbs', 8], ['gates', 'rate:20', 'hp:30'],
      ['spikes', 3], ['orbs', 5], ['crowd', 8, 2],
      ['fork', [0.3, 3], 3], ['gates', '-dmg:15', 'x2'], ['orbs', 6], ['gates', 'hp:35', 'dmg:20'],
    ],
  },
  {
    theme: 'snow', start: 'spear', tanks: 0.1, fast: true, zombieHp: 25, zombieDmg: 9,
    mini: { hp: 700, dmg: 18, pattern: 'triple', cd: 2.3, warn: 1.25 },
    boss: { hp: 4200, dmg: 28, pattern: 'gap', cd: 2.5, warn: 1.4 },
    segments: [
      ['orbs', 8], ['gates', 'xp:10', '-rate:15'], ['barrels', 2], ['crowd', 7, 1], ['fork', [0.65, 2], 3],
      ['gates', 'dmg:20', '-xp:10'], ['anti', 10], ['crowd', 8, 2, 1], ['gates', 'hp:30', 'xp:12'], ['mini'],
      ['orbs', 6], ['spikes', 2], ['fork', [0.28, 3], 3], ['gates', '-hp:25', 'rate:20'], ['barrels', 3],
      ['gates', 'hp:35', 'dmg:15'], ['orbs', 8],
    ],
  },
  {
    theme: 'city', start: 'bow', tanks: 0.1, fast: true, zombieHp: 35, zombieDmg: 10,
    mini: { hp: 1800, dmg: 22, pattern: 'sweep', cd: 2.1, warn: 1.2 },
    boss: { hp: 13500, dmg: 30, pattern: 'chase', cd: 2.4, warn: 1.1 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', '-xp:8'], ['walls', 2], ['crowd', 8, 2], ['fork', [0.55, 2], 3],
      ['gates', 'xp:14', '-dmg:20'], ['anti', 8], ['crowd', 8, 2, 1], ['mini'], ['gates', 'hp:30', 'rate:15'],
      ['barrels', 2], ['fork', [0.25, 3], 3], ['walls', 3], ['gates', '-hp:25', 'x2'], ['crowd', 9, 3],
      ['fork', [0.25, 3], 3], ['spikes', 2], ['gates', 'hp:40', 'dmg:20'], ['orbs', 6],
    ],
  },
  {
    theme: 'lava', start: 'bow', tanks: 0.12, fast: true, zombieHp: 42, zombieDmg: 10,
    mini: { hp: 1800, dmg: 27, pattern: 'triple', cd: 2.0, warn: 1.15 },
    boss: { hp: 9000, dmg: 30, pattern: 'meteor', cd: 2.3, warn: 1.15 },
    segments: [
      ['orbs', 8], ['gates', 'xp:12', '-hp:20'], ['spikes', 2], ['crowd', 5, 1], ['fork', [0.6, 2], 3],
      ['gates', 'dmg:20', '-rate:20'], ['barrels', 2], ['anti', 8], ['crowd', 9, 3, 1], ['gates', 'hp:30', '-xp:10'], ['mini'],
      ['orbs', 6], ['walls', 2], ['fork', [0.14, 3], 3], ['gates', 'rate:20', '-dmg:20'], ['barrels', 3],
      ['crowd', 10, 3, 1], ['fork', [0.17, 3], 3], ['spikes', 2], ['gates', 'hp:40', 'dmg:15'], ['orbs', 8],
    ],
  },
  {
    theme: 'space', start: 'bow', tanks: 0.12, fast: true, zombieHp: 42, zombieDmg: 10,
    mini: { hp: 2800, dmg: 28, pattern: 'gap', cd: 2.2, warn: 1.2 },
    boss: { hp: 27000, dmg: 46, pattern: 'halves', cd: 2.2, warn: 1.15 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', '-xp:10'], ['walls', 2], ['crowd', 5, 1], ['fork', [0.5, 2], 3],
      ['gates', 'xp:14', '-hp:25'], ['spikes', 2], ['anti', 8], ['crowd', 9, 3, 1], ['mini'], ['gates', 'hp:35', '-rate:20'],
      ['fork', [0.25, 3], 3], ['barrels', 3], ['gates', 'rate:20', '-dmg:20'], ['crowd', 10, 3, 2],
      ['fork', [0.25, 3], 3], ['gates', '-hp:30', 'x2'], ['walls', 3], ['gates', 'hp:45', 'dmg:20'], ['spikes', 2], ['orbs', 6],
    ],
  },
];
