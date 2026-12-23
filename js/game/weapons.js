// Оружие: у каждого своё поведение. Снаряды, луч, цепь молнии, взрывы и огонь - всё из пулов.
import { WEAPONS } from './config.js';
import * as world from './world.js';
import * as audio from './audio.js';
import { weaponDamage, weaponRate, damageZombie, chillZombie, pushZombie } from './combat.js';
import { hitBoss } from './boss.js';

const { Art } = world;
const MAX_SHOTS = 70;
const HAND = 0.9;      // снаряд появляется перед героем, м
const HAND_Y = 1.15;

// ---------- развилка ----------
// Полоса развилки в точке (±1), вне развилок 0: сквозь барьер ничего не летит и не перескакивает.
export function laneAt(run, x, d) {
  for (const f of run.L.forks) if (f.len && d >= f.d && d <= f.d + f.len) return x >= 0 ? 1 : -1;
  return 0;
}
const walled = (a, b) => a !== 0 && b !== 0 && a !== b;

// ---------- цели ----------
function bossIn(run, range) {
  const b = run.boss;
  return b && b.state === 'fight' && b.d - run.d < range ? b : null;
}
// Ближайший зомби впереди на этой стороне дороги; aside - насколько «дороже» метр вбок.
function nearest(run, range, aside) {
  let best = null, score = Infinity;
  for (const z of run.zombies) {
    const ahead = z.d - run.d;
    if (z.dead || ahead <= 0 || ahead > range || walled(z.lane, run.side)) continue;
    const s = ahead + Math.abs(z.x - run.x) * aside;
    if (s < score) { score = s; best = z; }
  }
  return best;
}
function hasTarget(run, range) {
  if (run.boss && run.boss.state === 'fight') return true;
  for (const z of run.zombies) if (!z.dead && z.d - run.d < range && z.d > run.d && !walled(z.lane, run.side)) return true;
  return false;
}

// ---------- снаряды ----------
const shotPool = [];
function addShot(run, x, vx, dmg) {
  if (run.shots.length >= MAX_SHOTS) return null;
  const w = WEAPONS[run.weapon];
  const p = shotPool.pop() || { hit: [] };
  p.id = run.weapon; p.w = w; p.x = x; p.d = run.d + HAND; p.y = HAND_Y; p.px = p.x; p.pd = p.d; p.py = p.y;
  p.vx = vx; p.speed = w.speed; p.left = w.range; p.dmg = dmg; p.pierce = w.pierce || 0; p.lane = run.side;
  p.t = 0; p.x0 = x; p.d0 = p.d; p.tx = x; p.td = p.d; p.back = false; p.boss = false; p.hit.length = 0;
  p.h = world.acquire('shot:' + run.weapon, () => Art.createProjectile(run.weapon));
  run.shots.push(p);
  return p;
}
function dropShot(run, i) {
  const p = run.shots[i];
  world.release(p.h);
  p.h = null;
  run.shots[i] = run.shots[run.shots.length - 1];
  run.shots.pop();
  shotPool.push(p);
}

// Ближайший из ещё не задетых на отрезке пути снаряда.
function touched(run, p, from, to, pad) {
  let best = null;
  for (const z of run.zombies) {
    if (z.dead || z.d < from - 0.45 || z.d > to + 0.45 || walled(z.lane, p.lane)) continue;
    if (Math.abs(z.x - p.x) > z.r + pad || p.hit.includes(z.id)) continue;
    if (!best || z.d < best.d) best = z;
  }
  return best;
}
function bossTouched(run, p, from, to) {
  const b = run.boss;
  return b && b.state === 'fight' && to >= b.d - 1 && from < b.d + 1 && Math.abs(p.x - b.x) < b.r;
}

// Дробь: вдали слабее.
function falloff(p) {
  const w = p.w;
  if (!w.falloff) return 1;
  const k = Math.max(0, Math.min(1, (w.range - p.left - w.near) / (w.range - w.near)));
  return 1 - (1 - w.falloff) * k;
}

// Летящие прямо: камень, копьё, стрелы, дробь, лёд. true - снаряд отлетал своё.
function flyStraight(run, p, dt) {
  const prev = p.d, move = p.speed * dt;
  p.d += move; p.x += p.vx * dt; p.left -= move;
  const lane = laneAt(run, p.x, p.d);
  if (!p.lane) p.lane = lane;
  else if (lane && lane !== p.lane) return true; // в барьер
  let gone = p.left <= 0;
  while (!gone) {
    const z = touched(run, p, prev, p.d, 0.2);
    if (!z) break;
    p.hit.push(z.id);
    const k = falloff(p);
    damageZombie(run, z, p.dmg * k);
    if (p.w.push) pushZombie(z, p.w.push * k);
    if (p.w.chill) chillZombie(run, z, p.w.chill);
    if (p.pierce > 0) p.pierce--; else gone = true;
  }
  if (!gone && bossTouched(run, p, prev, p.d)) {
    hitBoss(run, p.dmg * falloff(p), p.x);
    if (p.w.chill && run.boss) run.boss.chillT = p.w.bossChill;
    gone = true;
  }
  return gone;
}

// Бумеранг: туда и обратно в руку, бьёт каждого по разу в каждую сторону.
function flyBoomerang(run, p, dt) {
  p.t += dt;
  const u = Math.min(1, p.t / p.w.flight);
  const prev = p.d;
  if (!p.back && u >= 0.5) { p.back = true; p.boss = false; p.hit.length = 0; }
  // за один пролёт - не больше pierce + 1 зомби
  const s = Math.max(0, u * 2 - 1);
  p.x = p.x0 + (run.x - p.x0) * s * s;
  p.d = run.d + HAND + (p.w.range - HAND) * Math.sin(Math.PI * u);
  const from = Math.min(prev, p.d), to = Math.max(prev, p.d);
  for (let z; p.hit.length <= p.w.pierce && (z = touched(run, p, from, to, 0.45));) {
    p.hit.push(z.id);
    damageZombie(run, z, p.dmg);
  }
  if (!p.boss && bossTouched(run, p, from, to)) { p.boss = true; hitBoss(run, p.dmg, p.x); }
  return u >= 1;
}

// Мина мортиры: дуга в точку, там взрыв и огонь.
function flyMortar(run, p, dt) {
  p.t += dt;
  const u = Math.min(1, p.t / p.w.flight);
  p.x = p.x0 + (p.tx - p.x0) * u;
  p.d = p.d0 + (p.td - p.d0) * u;
  p.y = HAND_Y * (1 - u) + p.w.arc * 4 * u * (1 - u);
  if (u < 1) return false;
  explode(run, p);
  return true;
}

const FLIGHT = { boomerang: flyBoomerang, mortar: flyMortar };

// ---------- взрывы и огонь ----------
const fxPool = [];
function addFx(run, type, x, d, radius, life) {
  const f = fxPool.pop() || {};
  f.x = x; f.d = d; f.r = radius; f.t = 0; f.life = life; f.tick = 0; f.dps = 0;
  f.h = world.acquire(`${type}:${radius}`, () => (type === 'fire' ? Art.createFire(radius) : Art.createBlast(radius)));
  run.fx.push(f);
  return f;
}

// Урон по кругу: зомби и босс, не дальше барьера.
function area(run, x, d, radius, dmg) {
  const lane = laneAt(run, x, d);
  for (const z of run.zombies) {
    if (z.dead || walled(z.lane, lane)) continue;
    const dx = z.x - x, dd = z.d - d, r = radius + z.r * 0.5;
    if (dx * dx + dd * dd < r * r) damageZombie(run, z, dmg);
  }
  const b = run.boss;
  if (b && b.state === 'fight' && Math.abs(d - b.d) < radius && Math.abs(x - b.x) < b.r + radius * 0.5) hitBoss(run, dmg, x);
}

function explode(run, p) {
  const w = p.w;
  audio.play('boom');
  world.burst(p.x, 0.8, p.d, 0xffa02e, 18, 7, 0.32);
  addFx(run, 'blast', p.x, p.d, w.blast, 0.45);
  addFx(run, 'fire', p.x, p.d, w.fireRadius, w.fireTime).dps = w.fire * p.dmg / w.dmg;
  area(run, p.x, p.d, w.blast, p.dmg);
}

const FIRE_TICK = 0.25;
function updateFx(run, dt) {
  for (let i = run.fx.length - 1; i >= 0; i--) {
    const f = run.fx[i];
    f.t += dt;
    if (f.dps && (f.tick += dt) >= FIRE_TICK - 1e-6) {
      f.tick -= FIRE_TICK;
      area(run, f.x, f.d, f.r, f.dps * FIRE_TICK);
    }
    if (f.t < f.life - 1e-6) continue;
    world.release(f.h);
    f.h = null;
    run.fx[i] = run.fx[run.fx.length - 1];
    run.fx.pop();
    fxPool.push(f);
  }
}

// ---------- молния ----------
const BOLT_LIFE = 0.18;
const chain = [];
// рука героя и до пяти целей
export const createBoltState = () => ({ h: null, t: 0, life: BOLT_LIFE, count: 0, points: new Float32Array(18) });

function boltPoint(bolt, x, y, d) {
  const i = bolt.count++ * 3;
  bolt.points[i] = x; bolt.points[i + 1] = y; bolt.points[i + 2] = -d;
}

function zap(run, w, dmg) {
  const boss = bossIn(run, w.range);
  let first = nearest(run, w.range, 0.5);
  if (boss && first && first.d >= boss.d) first = null;
  if (!first && !boss) return false;
  const bolt = run.bolt;
  bolt.count = 0; bolt.t = 0;
  bolt.h ||= world.acquire('bolt', () => Art.createBolt());
  boltPoint(bolt, run.x, HAND_Y, run.d + HAND);
  if (!first) {
    boltPoint(bolt, boss.x, 2.2, boss.d - 1);
    hitBoss(run, dmg, boss.x);
    return true;
  }
  // цепь: каждый следующий - ближайший к предыдущему, без повторов и не через барьер
  chain.length = 0;
  for (let z = first; z && chain.length <= w.jumps;) {
    chain.push(z);
    let next = null, score = w.jump * w.jump;
    for (const o of run.zombies) {
      if (o.dead || o.d <= run.d || walled(o.lane, z.lane) || walled(o.lane, run.side) || chain.includes(o)) continue;
      const dx = o.x - z.x, dd = o.d - z.d, s = dx * dx + dd * dd;
      if (s < score) { score = s; next = o; }
    }
    z = next;
  }
  for (const z of chain) {
    boltPoint(bolt, z.x, 1.2, z.d);
    damageZombie(run, z, dmg);
  }
  return true;
}

// ---------- мортира ----------
function lob(run, w, dmg) {
  const boss = bossIn(run, w.range);
  const z = boss ? null : nearest(run, w.range, 4);
  if (!boss && !z) return false;
  const p = addShot(run, run.x, 0, dmg);
  if (!p) return false;
  if (boss) { p.tx = boss.x; p.td = boss.d; return true; }
  // упреждение: куда зомби дойдёт, пока мина летит
  p.tx = z.x;
  p.td = z.d - (z.awake ? z.speed * w.flight : 0);
  return true;
}

// ---------- лазер ----------
function stopBeam(run) {
  run.beamOn = false;
  if (!run.beam) return;
  world.release(run.beam);
  run.beam = null;
}

function laser(run, w, dt) {
  if (run.coolT > 0) {
    run.coolT = Math.max(0, run.coolT - dt);
    run.heat = run.coolT / w.cooling;
    stopBeam(run);
    return;
  }
  if (!hasTarget(run, w.range)) {
    run.heat = Math.max(0, run.heat - dt / w.cooling);
    run.cooldown = 0;
    stopBeam(run);
    return;
  }
  if (!run.beamOn) audio.play('shot_laser');
  run.beamOn = true;
  run.beam ||= world.acquire('beam', () => Art.createBeam());
  run.cooldown -= dt;
  if (run.cooldown <= 1e-6) {
    run.cooldown = Math.max(0, run.cooldown + 1 / weaponRate(run));
    const dmg = weaponDamage(run);
    for (const z of run.zombies) {
      if (z.dead || z.d <= run.d || z.d - run.d > w.range || walled(z.lane, run.side)) continue;
      if (Math.abs(z.x - run.x) < z.r + w.width) damageZombie(run, z, dmg);
    }
    const b = bossIn(run, w.range);
    if (b && Math.abs(run.x - b.x) < b.r) hitBoss(run, dmg, run.x);
  }
  run.heat += dt / w.heat;
  if (run.heat >= 1 - 1e-6) { run.heat = 1; run.coolT = w.cooling; }
}

// ---------- стрельба ----------
// Возвращают false, если стрелять не в кого: оружие остаётся наготове.
const SHOOT = {
  lightning: zap,
  mortar: lob,
  boomerang(run, w, dmg) { addShot(run, run.x, 0, dmg); return true; },
  shotgun(run, w, dmg) {
    const half = (w.pellets - 1) / 2;
    for (let i = 0; i < w.pellets; i++) addShot(run, run.x, (i - half) / half * w.spread * w.speed, dmg);
    return true;
  },
};
const straight = (run, w, dmg) => { addShot(run, run.x, 0, dmg); return true; };

export function fire(run, dt) {
  if (run.over) { stopBeam(run); return; }
  const w = WEAPONS[run.weapon];
  if (run.weapon === 'laser') { laser(run, w, dt); return; }
  stopBeam(run);
  run.cooldown -= dt;
  if (run.cooldown > 0) return;
  const heard = hasTarget(run, w.range);
  if (!(SHOOT[run.weapon] || straight)(run, w, weaponDamage(run))) { run.cooldown = 0; return; }
  run.cooldown = Math.max(0, run.cooldown + 1 / weaponRate(run));
  if (heard) audio.play('shot_' + run.weapon);
}

export function updateShots(run, dt) {
  for (let i = run.shots.length - 1; i >= 0; i--) {
    const p = run.shots[i];
    if ((FLIGHT[p.id] || flyStraight)(run, p, dt)) dropShot(run, i);
  }
  updateFx(run, dt);
  const bolt = run.bolt;
  if (bolt.h && (bolt.t += dt) >= BOLT_LIFE) { world.release(bolt.h); bolt.h = null; }
}
