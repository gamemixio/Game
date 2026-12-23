// Оценка опасности толпы на развилке: урон до контакта против здоровья толпы.
import { WEAPONS, HERO, SHOP, ZOMBIE, RULES } from './config.js';

// Сколько секунд огня оружие "успевает вложить" в набегающую толпу
// (измерено прогонами: у взрыва и пробивания эффект намного выше).
const CROWD_SECONDS = {
  stone: 1.7, spear: 3, bow: 1.7, crossbow: 7.2,
  boomerang: 10, shotgun: 3.5, freezer: 5, lightning: 9, mortar: 9, laser: 20,
};

// Урон в секунду по одной цели (дробь долетает не вся, луч с перерывом на остывание).
export function singleDps(id) {
  const w = WEAPONS[id];
  return w.dmg * w.rate * (w.pellets ? w.pellets * 0.7 : 1) * (w.heat ? w.heat / (w.heat + w.cooling) : 1);
}
// Здоровье босса: sec секунд боя сильнейшим оружием набора при множителе урона героя power.
export function bossHp(weapons, sec, power) {
  const best = weapons.reduce((a, b) => (WEAPONS[b].tier > WEAPONS[a].tier ? b : a));
  return Math.round(singleDps(best) * power * sec / 10) * 10;
}

export function crowdLoss(run, side, upgrades) {
  const w = WEAPONS[run.weapon], def = run.L.def;
  const power = w.dmg * w.rate * (w.pellets || 1) * CROWD_SECONDS[run.weapon]
    * (1 + HERO.dmgPerLevel * (run.heroLevel - 1)) * (1 + SHOP.damage.step * upgrades.damage)
    * (1 + SHOP.rate.step * upgrades.rate) * run.dmgMult * run.rateMult;
  const { zombies: n, tank = 0, fast = 0 } = side;
  const normal = n - tank - fast;
  const pool = def.zombieHp * (normal * ZOMBIE.normal.hp + tank * ZOMBIE.tank.hp + fast * ZOMBIE.fast.hp);
  const bite = def.zombieDmg * (normal * ZOMBIE.normal.dmg + tank * ZOMBIE.tank.dmg + fast * ZOMBIE.fast.dmg);
  return bite * Math.max(0, 1 - power / pool);
}

export const isDanger = (run, side, upgrades) => crowdLoss(run, side, upgrades) > run.hp * RULES.dangerShare;

// Сколько зомби поставить на большую сторону, чтобы без прокачки она отнимала
// примерно долю cost здоровья: сначала растёт число, потом часть становится здоровяками.
export function sizeCrowd(run, cost, min) {
  const target = (HERO.hp + HERO.hpPerLevel * (run.heroLevel - 1)) * cost;
  const none = { damage: 0, rate: 0 };
  const tankShare = run.L.def.tanks || 0;
  const make = (n, tank) => ({ zombies: n, tank, fast: run.L.def.fast && n > 9 ? Math.floor(n / 9) : 0 });
  let best = null, miss = Infinity, loss = 0;
  const consider = (c) => {
    loss = crowdLoss(run, c, none);
    if (Math.abs(loss - target) <= miss) { best = c; miss = Math.abs(loss - target); }
  };
  for (let n = min; n <= RULES.crowdMax && loss < target; n++) consider(make(n, Math.floor(n * tankShare)));
  if (loss < target) {
    const n = Math.max(min, RULES.crowdMax);
    for (let tank = Math.floor(n * tankShare) + 1; loss < target && tank <= Math.floor(n * RULES.tankCap); tank++) consider(make(n, tank));
  }
  return best;
}
