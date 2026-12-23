// Урон и зомби. Стрельба и снаряды - в weapons.js.
import { WEAPONS, ZOMBIE, RULES, HERO, SHOP } from './config.js';
import * as world from './world.js';
import * as audio from './audio.js';
import { data } from './save.js';
import { hurtHero, gainXp, popText } from './player.js';

const { Art } = world;

export function weaponDamage(run) {
  return WEAPONS[run.weapon].dmg * (1 + HERO.dmgPerLevel * (run.heroLevel - 1))
    * (1 + SHOP.damage.step * data.upgrades.damage) * run.dmgMult;
}
export function weaponRate(run) {
  return WEAPONS[run.weapon].rate * (1 + SHOP.rate.step * data.upgrades.rate) * run.rateMult;
}

export function damageZombie(run, z, dmg) {
  if (z.dead) return;
  z.hp -= dmg;
  if (z.hp > 0) { z.h.hit(); audio.play('hit'); return; }
  z.dead = true;
  world.burst(z.x, 1, z.d, z.type === 'tank' ? 0xb46bff : 0x7ee35a, z.type === 'tank' ? 22 : 12, 6, 0.24);
  world.burst(z.x, 1.2, z.d, 0xffd23f, 5, 5, 0.18);
  audio.play('pop');
  run.kills++;
  const got = gainXp(run, ZOMBIE[z.type].xp);
  if (z.type === 'tank') popText(run, z.x, 2.4, z.d, `+${got}`, '#8fe8ff');
}

// Отбрасывание: короткий рывок назад, здоровяков двигает слабее.
export function pushZombie(z, v) {
  if (!z.dead) z.push = Math.max(z.push, v * (z.type === 'tank' ? 0.4 : 1));
}

// Заморозка: попадание замедляет, hits-е сковывает на ICE с; потом зомби немного «отогревается»,
// поэтому держать его во льду без конца нельзя (замедление при этом действует).
const CHILL = 2, ICE = 1, THAW = 1;
export function chillZombie(run, z, hits) {
  if (z.dead || z.ice > 0) return;
  z.chillT = CHILL;
  if (z.thaw > 0 || ++z.chill < hits) return;
  z.chill = 0;
  z.ice = ICE;
  audio.play('freeze');
  world.burst(z.x, 1, z.d, 0xbfefff, 8, 4, 0.2);
}

function setFrost(z, v) {
  if (z.frost === v) return;
  z.frost = v;
  z.h.setFrost?.(v);
}

let zid = 0;
export function addZombie(run, it) {
  const t = ZOMBIE[it.type];
  const hp = run.L.def.zombieHp * t.hp;
  const h = world.acquire('zombie:' + it.type, () => Art.createZombie(it.type));
  const speed = t.speed * (run.L.def.zombieSpeed || 1);
  run.zombies.push({
    id: ++zid, type: it.type, x: it.x, d: it.d, lane: it.lane, hp, r: t.r, base: speed, speed,
    awake: false, dead: false, push: 0, chill: 0, chillT: 0, ice: 0, thaw: 0, frost: 0, h,
  });
}

export function updateZombies(run, dt) {
  const list = run.zombies;
  for (let i = 0; i < list.length; i++) {
    const z = list[i];
    if (z.dead) continue;
    const t = ZOMBIE[z.type];
    const ahead = z.d - run.d;
    if (!z.awake && ahead < RULES.activate) z.awake = true;
    if (z.thaw > 0) z.thaw -= dt;
    if (z.ice > 0 && (z.ice -= dt) <= 0) { z.thaw = THAW; z.chillT = THAW; } // оттаявший ещё замедлен
    if (z.chillT > 0 && (z.chillT -= dt) <= 0) z.chill = 0;
    setFrost(z, z.ice > 0 ? 1 : z.chillT > 0 ? 0.5 : 0);
    z.speed = z.ice > 0 ? 0 : z.base * (z.chillT > 0 ? 0.45 : 1);
    if (z.push > 0.2) { z.d += z.push * dt; z.push -= z.push * 8 * dt; } else z.push = 0;
    if (z.awake) {
      z.d -= z.speed * dt;
      if (ahead > 0) {
        const k = ahead < 13 ? 1 : 0.3;
        const dx = run.x - z.x;
        const m = RULES.homing * k * dt * (z.type === 'tank' ? 0.8 : 1) * (z.speed / z.base);
        z.x += Math.max(-m, Math.min(m, dx));
      }
      for (let j = i + 1; j < list.length; j++) {
        const o = list[j];
        const ox = o.x - z.x, od = o.d - z.d;
        const min = (z.r + o.r) * 0.85;
        if (o.dead || ox > min || ox < -min || od > min || od < -min) continue;
        const push = (min - Math.abs(ox)) * 0.12 * (ox >= 0 ? 1 : -1);
        z.x -= push; o.x += push;
        o.d += od >= 0 ? 0.02 : -0.02;
      }
      if (z.lane) z.x = z.lane * Math.max(RULES.barrierGap, z.x * z.lane);
      z.x = Math.max(-4.2, Math.min(4.2, z.x));
    }
    if (Math.abs(z.d - run.d) < 0.75 && Math.abs(z.x - run.x) < z.r + 0.55 && !run.over) {
      z.dead = true;
      world.burst(z.x, 1, z.d, 0x7ee35a, 14, 6, 0.26);
      audio.play('pop');
      hurtHero(run, run.L.def.zombieDmg * t.dmg, 'zombie');
    }
  }
  // убрать погибших и пропущенных
  let n = 0;
  for (const z of list) {
    if (z.dead || z.d < run.d - 5) world.release(z.h);
    else list[n++] = z;
  }
  list.length = n;
}
