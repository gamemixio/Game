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
  damage: { name: 'Урон',     step: 0.10, max: 10, prices: [50, 80, 120, 170, 230, 300, 380, 470, 570, 700] },
  health: { name: 'Здоровье', step: 14,   max: 10, prices: [40, 70, 100, 140, 190, 250, 320, 400, 500, 620] },
  rate:   { name: 'Темп',     step: 0.07, max: 8,  prices: [60, 100, 150, 210, 280, 360, 450, 560] },
  magnet: { name: 'Магнит',   step: 0.55, max: 5,  prices: [40, 80, 130, 190, 260] },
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
  farHorizon: 115,
  miniGap: 11,
  arenaStop: 12,
  arenaBoss: 24,
  // бой: не короче minFight (щит босса), ярость гарантирует конец до 45 с
  minFight: 11,
  enrageAt: 28,
  furyAt: 37,
  miniEnrageAt: 18,
  miniFuryAt: 30,
  furyEvery: 1.4,
  furyDmg: 0.25,          // доля макс. здоровья за волну
  dangerShare: 0.7,       // щит красный, если толпа отнимет больше этой доли здоровья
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
//  ['fork', [weapon, n, tank, fast], [weapon, n, tank, fast]]  большая и малая стороны
//  ['mini']                    мини-босс
export const LEVELS = [
  {
    theme: 'meadow', start: 'stone', zombieHp: 17, zombieDmg: 7,
    boss: { hp: 620, dmg: 16, pattern: 'slam', cd: 2.4, warn: 1.5 },
    segments: [
      ['orbs', 8], ['gates', 'xp:8', 'hp:20'], ['orbs', 7], ['crowd', 4],
      ['fork', ['bow', 11], ['spear', 4]], ['gates', 'dmg:20', '-xp:5'], ['anti', 8], ['crowd', 6],
      ['gates', 'x2', 'rate:15'], ['orbs', 9], ['fork', ['crossbow', 14], ['bow', 5]], ['gates', 'hp:30', 'xp:12'], ['orbs', 7],
    ],
  },
  {
    theme: 'desert', start: 'stone', zombieHp: 22, zombieDmg: 8,
    mini: { hp: 320, dmg: 14, pattern: 'slam', cd: 2.2, warn: 1.35 },
    boss: { hp: 1350, dmg: 22, pattern: 'sweep', cd: 2.4, warn: 1.3 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', 'xp:10'], ['crowd', 6, 1], ['fork', ['bow', 13], ['spear', 6]],
      ['gates', 'xp:12', '-hp:20'], ['anti', 9], ['mini'], ['orbs', 8], ['gates', 'rate:20', 'hp:30'], ['crowd', 8, 2],
      ['fork', ['blunderbuss', 24, 1], ['crossbow', 7]], ['gates', '-dmg:15', 'x2'], ['orbs', 8], ['gates', 'hp:35', 'dmg:20'],
    ],
  },
  {
    theme: 'snow', start: 'spear', zombieHp: 25, zombieDmg: 9,
    mini: { hp: 700, dmg: 18, pattern: 'triple', cd: 2.3, warn: 1.25 },
    boss: { hp: 4200, dmg: 28, pattern: 'gap', cd: 2.5, warn: 1.4 },
    segments: [
      ['orbs', 8], ['gates', 'xp:10', '-rate:15'], ['crowd', 7, 1], ['fork', ['blunderbuss', 28, 3], ['crossbow', 6]],
      ['gates', 'dmg:20', '-xp:10'], ['anti', 10], ['crowd', 8, 2, 1], ['gates', 'hp:30', 'xp:12'], ['mini'],
      ['orbs', 8], ['fork', ['minigun', 15, 1], ['crossbow', 6]], ['gates', '-hp:25', 'rate:20'], ['anti', 9],
      ['gates', 'hp:35', 'dmg:15'], ['orbs', 8],
    ],
  },
  {
    theme: 'city', start: 'bow', zombieHp: 35, zombieDmg: 10,
    mini: { hp: 1800, dmg: 22, pattern: 'sweep', cd: 2.1, warn: 1.2 },
    boss: { hp: 8500, dmg: 30, pattern: 'chase', cd: 2.4, warn: 1.1 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', '-xp:8'], ['crowd', 8, 2], ['fork', ['blunderbuss', 28, 3], ['crossbow', 6]],
      ['gates', 'xp:14', '-dmg:20'], ['anti', 10], ['crowd', 8, 2, 1], ['mini'], ['gates', 'hp:30', 'rate:15'],
      ['fork', ['rocket', 13, 1, 2], ['crossbow', 7]], ['orbs', 9], ['gates', '-hp:25', 'x2'], ['crowd', 9, 3],
      ['fork', ['laser', 24, 2], ['crossbow', 8, 1]], ['gates', 'hp:40', 'dmg:20'], ['orbs', 8],
    ],
  },
  {
    theme: 'lava', start: 'bow', zombieHp: 42, zombieDmg: 10,
    mini: { hp: 1800, dmg: 25, pattern: 'triple', cd: 2.0, warn: 1.15 },
    boss: { hp: 13500, dmg: 34, pattern: 'meteor', cd: 2.3, warn: 1.15 },
    segments: [
      ['orbs', 8], ['gates', 'xp:12', '-hp:20'], ['crowd', 5, 1], ['fork', ['minigun', 28, 3], ['crossbow', 6]],
      ['gates', 'dmg:20', '-rate:20'], ['anti', 11], ['crowd', 9, 3, 1], ['gates', 'hp:30', '-xp:10'], ['mini'],
      ['orbs', 8], ['fork', ['rocket', 12, 1, 1], ['crossbow', 7]], ['gates', 'rate:20', '-dmg:20'], ['anti', 10],
      ['crowd', 10, 3, 1], ['fork', ['laser', 24, 2, 3], ['blunderbuss', 8, 1]], ['gates', 'hp:40', 'dmg:15'], ['orbs', 8],
    ],
  },
  {
    theme: 'space', start: 'crossbow', zombieHp: 52, zombieDmg: 11,
    mini: { hp: 2800, dmg: 28, pattern: 'gap', cd: 2.2, warn: 1.2 },
    boss: { hp: 17500, dmg: 36, pattern: 'halves', cd: 2.2, warn: 1.15 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', '-xp:10'], ['crowd', 9, 3, 1], ['fork', ['rocket', 30, 4], ['minigun', 7]],
      ['gates', 'xp:14', '-hp:25'], ['anti', 11], ['crowd', 9, 3, 1], ['mini'], ['gates', 'hp:35', '-rate:20'],
      ['fork', ['laser', 13, 1, 1], ['minigun', 8]], ['orbs', 9], ['gates', 'rate:20', '-dmg:20'], ['crowd', 10, 3, 2],
      ['fork', ['plasma', 26, 3, 3], ['minigun', 9, 1]], ['gates', '-hp:30', 'x2'], ['anti', 10], ['gates', 'hp:45', 'dmg:20'], ['orbs', 8],
    ],
  },
];
