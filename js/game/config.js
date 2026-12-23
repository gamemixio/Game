// Все числа баланса и описания уровней.

// dmg - урон снаряда, rate - выстрелов в секунду, speed - м/с, range - м.
// tier - сила: оружие меняется только на более сильное. Особое открывает уровень special.
export const WEAPONS = {
  stone:     { tier: 1,  dmg: 11,  rate: 2.2, speed: 26, range: 19 },
  spear:     { tier: 2,  dmg: 18,  rate: 1.9, speed: 30, range: 21, pierce: 1 },
  bow:       { tier: 3,  dmg: 18,  rate: 2.6, speed: 34, range: 23 },
  crossbow:  { tier: 4,  dmg: 34,  rate: 2.0, speed: 40, range: 24, pierce: 1 },
  // летит туда и обратно за flight с, сквозь всех
  boomerang: { tier: 5,  special: 1, dmg: 22, rate: 1.5, speed: 30, range: 15, flight: 0.9, pierce: 4 },
  // веер дроби: дальше near м урон падает до falloff, отбрасывает (push - м/с рывка)
  shotgun:   { tier: 6,  special: 2, dmg: 15, rate: 1.4, speed: 32, range: 15, pellets: 6, spread: 0.15, near: 5, falloff: 0.6, push: 11, pierce: 1 },
  // замедляет, chill-е попадание замораживает; боссу только реже атаковать (bossChill, с)
  freezer:   { tier: 7,  special: 3, dmg: 26, rate: 3.0, speed: 34, range: 20, chill: 3, bossChill: 1.2, pierce: 2 },
  // сама находит цель и перескакивает ещё на jumps зомби не дальше jump м
  lightning: { tier: 8,  special: 4, dmg: 60, rate: 2.0, speed: 0, range: 18, jumps: 4, jump: 4 },
  // мина по дуге: взрыв blast м, огонь fire урона/с
  mortar:    { tier: 9,  special: 5, dmg: 130, rate: 1.2, speed: 22, range: 24, flight: 0.65, arc: 3.2, blast: 3, fire: 45, fireRadius: 2.2, fireTime: 2 },
  // луч: dmg за тик, rate тиков в секунду; heat с работы, cooling с остывания
  laser:     { tier: 10, special: 6, dmg: 28, rate: 10, speed: 0, range: 27, heat: 2.5, cooling: 1, width: 0.35 },
};
export const WEAPON_ORDER = Object.keys(WEAPONS);
export const SIMPLE = WEAPON_ORDER.filter((id) => !WEAPONS[id].special);
export const SPECIAL = WEAPON_ORDER.filter((id) => WEAPONS[id].special); // по уровням
// набор оружия забега: простые и первые count особых
export const weaponsOf = (count) => [...SIMPLE, ...SPECIAL.slice(0, count)];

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
//  ['fork', cost, n]           развилка. Большая сторона: толпа, отнимающая без прокачки долю
//                              cost здоровья, особое оружие. Малая: n зомби, оружие попроще.
//  power: ожидаемый множитель урона героя у босса; sec - длина боя лучшим оружием уровня.
//  tanks: доля здоровяков в большой толпе; fast: добавлять ли бегунов.
//  ['mini']                    мини-босс
//  ['spikes' | 'barrels' | 'walls', n]  n рядов препятствий с монетами в безопасном проходе
export const LEVELS = [
  {
    theme: 'meadow', unlock: 'boomerang', power: 1.4, start: 'stone', zombieHp: 26, zombieDmg: 9,
    boss: { sec: 18, dmg: 17, pattern: 'slam', cd: 2.4, warn: 1.5 },
    segments: [
      ['orbs', 8], ['gates', 'xp:8', 'hp:20'], ['orbs', 7], ['crowd', 4], ['orbs', 6],
      ['fork', 0.18, 4], ['gates', 'dmg:20', '-xp:5'], ['anti', 8], ['crowd', 6],
      ['gates', 'x2', 'rate:15'], ['orbs', 9], ['fork', 0.22, 5], ['gates', 'hp:30', 'xp:12'], ['orbs', 7], ['orbs', 5],
    ],
  },
  {
    theme: 'desert', unlock: 'shotgun', power: 1.4, start: 'stone', zombieHp: 48, zombieDmg: 10,
    mini: { sec: 9, dmg: 14, pattern: 'slam', cd: 2.2, warn: 1.35 },
    boss: { sec: 18, dmg: 22, pattern: 'sweep', cd: 2.4, warn: 1.3 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', 'xp:10'], ['spikes', 2], ['crowd', 6, 1], ['fork', 0.6, 3],
      ['gates', 'xp:12', '-hp:20'], ['anti', 8], ['mini'], ['orbs', 8], ['gates', 'rate:20', 'hp:30'],
      ['spikes', 3], ['orbs', 5], ['crowd', 8, 2],
      ['fork', 0.3, 3], ['gates', '-dmg:15', 'x2'], ['orbs', 6], ['gates', 'hp:35', 'dmg:20'],
    ],
  },
  {
    theme: 'snow', unlock: 'freezer', power: 1.7, start: 'spear', tanks: 0.1, fast: true, zombieHp: 44, zombieDmg: 11,
    mini: { sec: 9, dmg: 18, pattern: 'triple', cd: 2.3, warn: 1.25 },
    boss: { sec: 18, dmg: 28, pattern: 'gap', cd: 2.5, warn: 1.4 },
    segments: [
      ['orbs', 8], ['gates', 'xp:10', '-rate:15'], ['barrels', 1], ['crowd', 5], ['fork', 0.4, 3],
      ['gates', 'dmg:20', '-xp:10'], ['anti', 10], ['crowd', 6, 1], ['gates', 'hp:30', 'xp:12'], ['mini'],
      ['orbs', 6], ['spikes', 1], ['fork', 0.25, 3], ['gates', '-hp:25', 'rate:20'], ['barrels', 2],
      ['gates', 'hp:35', 'dmg:15'], ['orbs', 8],
    ],
  },
  {
    theme: 'city', unlock: 'lightning', power: 1.5, start: 'crossbow', tanks: 0.1, fast: true, zombieHp: 88, zombieDmg: 13,
    mini: { sec: 9, dmg: 22, pattern: 'sweep', cd: 2.1, warn: 1.2 },
    boss: { sec: 18, dmg: 30, pattern: 'chase', cd: 2.4, warn: 1.1 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', '-xp:8'], ['walls', 2], ['crowd', 8, 2], ['fork', 0.55, 3],
      ['gates', 'xp:14', '-dmg:20'], ['anti', 8], ['crowd', 8, 2, 1], ['mini'], ['gates', 'hp:30', 'rate:15'],
      ['barrels', 2], ['fork', 0.25, 3], ['walls', 3], ['gates', '-hp:25', 'x2'], ['crowd', 9, 3],
      ['fork', 0.25, 3], ['spikes', 2], ['gates', 'hp:40', 'dmg:20'], ['orbs', 6],
    ],
  },
  {
    theme: 'lava', unlock: 'mortar', power: 1.4, start: 'bow', tanks: 0.12, fast: true, zombieHp: 85, zombieDmg: 14,
    mini: { sec: 9, dmg: 27, pattern: 'triple', cd: 2.0, warn: 1.15 },
    boss: { sec: 18, dmg: 30, pattern: 'meteor', cd: 2.3, warn: 1.15 },
    segments: [
      ['orbs', 8], ['gates', 'xp:12', '-hp:20'], ['spikes', 2], ['crowd', 5, 1], ['fork', 0.6, 3],
      ['gates', 'dmg:20', '-rate:20'], ['barrels', 2], ['anti', 8], ['crowd', 9, 3, 1], ['gates', 'hp:30', '-xp:10'], ['mini'],
      ['orbs', 6], ['walls', 2], ['fork', 0.14, 3], ['gates', 'rate:20', '-dmg:20'], ['barrels', 3],
      ['crowd', 10, 3, 1], ['fork', 0.17, 3], ['spikes', 2], ['gates', 'hp:40', 'dmg:15'], ['orbs', 8],
    ],
  },
  {
    theme: 'space', unlock: 'laser', power: 1.4, start: 'crossbow', tanks: 0.12, fast: true, zombieHp: 130, zombieDmg: 14,
    mini: { sec: 9, dmg: 28, pattern: 'gap', cd: 2.2, warn: 1.2 },
    boss: { sec: 18, dmg: 46, pattern: 'halves', cd: 2.2, warn: 1.15 },
    segments: [
      ['orbs', 8], ['gates', 'dmg:15', '-xp:10'], ['walls', 2], ['crowd', 5, 1], ['fork', 0.5, 3],
      ['gates', 'xp:14', '-hp:25'], ['spikes', 2], ['anti', 8], ['crowd', 9, 3, 1], ['mini'], ['gates', 'hp:35', '-rate:20'],
      ['fork', 0.25, 3], ['barrels', 3], ['gates', 'rate:20', '-dmg:20'], ['crowd', 10, 3, 2],
      ['fork', 0.25, 3], ['gates', '-hp:30', 'x2'], ['walls', 3], ['gates', 'hp:45', 'dmg:20'], ['spikes', 2], ['orbs', 6],
    ],
  },
];
