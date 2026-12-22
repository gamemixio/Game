// Стрельба, снаряды, зомби.
import { WEAPONS, ZOMBIE, RULES, HERO, SHOP } from './config.js';
import { rand } from './rng.js';
import * as world from './world.js';
import * as audio from './audio.js';
import { data } from './save.js';
import { hurtHero, gainXp, popText } from './player.js';
import { hitBoss } from './boss.js';

const { Art } = world;

export function weaponDamage(run) {
  return WEAPONS[run.weapon].dmg * (1 + HERO.dmgPerLevel * (run.heroLevel - 1))
    * (1 + SHOP.damage.step * data.upgrades.damage) * run.dmgMult;
}
export function weaponRate(run) {
  return WEAPONS[run.weapon].rate * (1 + SHOP.rate.step * data.upgrades.rate) * run.rateMult;
}

const shotPool = [];
function addShot(run, w, x, vx, dmg) {
  if (run.shots.length >= 70) return;
  const p = shotPool.pop() || { hit: [] };
  p.x = x; p.d = run.d + 0.9; p.px = p.x; p.pd = p.d; p.y = 1.15; p.vx = vx; p.speed = w.speed; p.left = w.range;
  p.dmg = dmg; p.pierce = w.pierce || 0; p.w = w; p.hit.length = 0;
  p.h = world.acquire('shot:' + run.weapon, () => Art.createProjectile(run.weapon));
  run.shots.push(p);
}
function dropShot(run, i) {
  const p = run.shots[i];
  world.release(p.h);
  p.h = null;
  run.shots[i] = run.shots[run.shots.length - 1];
  run.shots.pop();
  shotPool.push(p);
}

function hasTarget(run, range) {
  if (run.boss && run.boss.state === 'fight') return true;
  for (const z of run.zombies) if (z.d - run.d < range && z.d > run.d) return true;
  return false;
}

export function shoot(run, dt) {
  run.cooldown -= dt;
  if (run.cooldown > 0) return;
  const w = WEAPONS[run.weapon];
  run.cooldown = Math.max(0, run.cooldown + 1 / weaponRate(run));
  const dmg = weaponDamage(run);
  if (w.pellets) {
    for (let i = 0; i < w.pellets; i++) {
      const a = (i - (w.pellets - 1) / 2) / ((w.pellets - 1) / 2) * w.spread;
      addShot(run, w, run.x, a * w.speed, dmg);
    }
  } else if (w.jitter) {
    addShot(run, w, run.x + (rand() - 0.5) * 0.5, (rand() - 0.5) * 2 * w.spread * w.speed, dmg);
  } else addShot(run, w, run.x, 0, dmg);
  if (hasTarget(run, w.range)) audio.play('shot_' + run.weapon);
}

function damageZombie(run, z, dmg) {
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

function explode(run, p, at) {
  const w = p.w;
  audio.play('boom');
  world.burst(p.x, 1, p.d, 0xffa02e, 18, 7, 0.32);
  for (const z of run.zombies) {
    if (z === at || z.dead) continue;
    const dx = z.x - p.x, dd = z.d - p.d;
    if (dx * dx + dd * dd < w.splash * w.splash) damageZombie(run, z, p.dmg * w.splashK);
  }
}

export function updateShots(run, dt) {
  for (let i = run.shots.length - 1; i >= 0; i--) {
    const p = run.shots[i];
    const prev = p.d, move = p.speed * dt;
    p.d += move; p.x += p.vx * dt; p.left -= move;
    let gone = p.left <= 0;
    while (!gone) {
      let best = null;
      for (const z of run.zombies) {
        if (z.dead || z.d < prev - 0.45 || z.d > p.d + 0.45) continue;
        if (Math.abs(z.x - p.x) > z.r + 0.2 || p.hit.includes(z.id)) continue;
        if (!best || z.d < best.d) best = z;
      }
      if (!best) break;
      p.hit.push(best.id);
      damageZombie(run, best, p.dmg);
      if (p.w.splash) explode(run, p, best);
      if (p.pierce > 0) p.pierce--; else gone = true;
    }
    const b = run.boss;
    if (!gone && b && b.state === 'fight' && p.d >= b.d - 1 && prev < b.d + 1 && Math.abs(p.x - b.x) < b.r) {
      if (p.w.splash) audio.play('boom');
      hitBoss(run, p.dmg, p.x);
      gone = true;
    }
    if (gone) dropShot(run, i);
  }
}

let zid = 0;
export function addZombie(run, it) {
  const t = ZOMBIE[it.type];
  const hp = run.L.def.zombieHp * t.hp;
  run.zombies.push({
    id: ++zid, type: it.type, x: it.x, d: it.d, lane: it.lane, hp, r: t.r,
    awake: false, dead: false,
    h: world.acquire('zombie:' + it.type, () => Art.createZombie(it.type)),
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
    if (z.awake) {
      z.d -= t.speed * dt;
      if (ahead > 0) {
        const k = ahead < 13 ? 1 : 0.3;
        const dx = run.x - z.x;
        const m = RULES.homing * k * dt * (z.type === 'tank' ? 0.8 : 1);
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
