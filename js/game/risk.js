// Оценка опасности толпы на развилке: урон до контакта против здоровья толпы.
import { WEAPONS, HERO, SHOP, ZOMBIE, RULES } from './config.js';

// Сколько секунд огня оружие "успевает вложить" в набегающую толпу
// (измерено прогонами: у взрыва и пробивания эффект намного выше).
const CROWD_SECONDS = {
  stone: 1.7, spear: 2.4, bow: 1.9, crossbow: 3.1, blunderbuss: 2.4,
  minigun: 2.7, rocket: 7.5, laser: 6, plasma: 4.5,
};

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
