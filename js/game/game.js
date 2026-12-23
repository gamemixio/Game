// Забег по уровню: состояние и шаг логики (одинаковый для игры и тестов).
import { HERO, RULES, ZOMBIE, WEAPONS, OBSTACLE, LEVELS } from './config.js';
import { buildLevel, resolveFork, gateLabel } from './level.js';
import { levelSeed } from './endless.js';
import { obstacleD, obstacleX, spikesUp, collides, sweep, halfWidth } from './obstacles.js';
import { rand, seed } from './rng.js';
import * as world from './world.js';
import * as audio from './audio.js';
import * as ui from './ui.js';
import { keys } from './input.js';
import { maxHpFor, magnetRadius, collectOrb, collectWeapon, applyGate, hurtHero } from './player.js';
import { addZombie, updateZombies } from './combat.js';
import { fire, updateShots, createBoltState } from './weapons.js';
import { spawnBoss, engageBoss, updateBoss } from './boss.js';
import { isDanger } from './risk.js';
import { data, persist } from './save.js';
import { t, upper } from '../i18n/index.js';

const { Art } = world;
let runSeq = 0;

export function createRun(level, debug = false) {
  world.releaseAll();
  // уровни 7+: повтор после проигрыша - та же раскладка
  if (level > LEVELS.length) seed(levelSeed(data.runSeed, level));
  const L = buildLevel(level, data.runSeed);
  world.setEnvironment(L.def.theme, L.length, L.def.fog);
  world.resetHero();
  const run = {
    id: ++runSeq, level, debug, L, d: 0, x: 0, vx: 0, targetX: 0, phase: 'run', over: null, endT: 0, ended: false,
    hp: maxHpFor(1), maxHp: maxHpFor(1), heroLevel: 1, xp: 0, era: 0, weapon: L.def.start,
    cooldown: 0.4, dmgMult: L.def.charge || 1, rateMult: L.def.charge || 1, x2: 0, coins: 0, kills: 0, t: 0,
    slow: 0, hitstop: 0, shake: 0, warnT: 0, cause: '', miniIdx: 0,
    idx: 0, forkIdx: 0, side: 0, forkHint: -1,
    heat: 0, coolT: 0, beam: null, beamOn: false, bolt: createBoltState(), fx: [],
    zombies: [], orbs: [], gates: [], pickups: [], shots: [], zones: [], scenery: [], obstacles: [], boss: null,
    safeT: 0, warnedTo: -100, toastSeen: ui.toasts.count, toastT: 0,
  };
  prepare(run);
  materialize(run);
  world.warm();
  return run;
}

const gateKey = (it) => `gate:${it.good}|${it.label}|${it.icon}|${it.width}`;
const gateMaker = (it) => () => Art.createGate({ good: it.good, label: it.label, icon: it.icon, width: it.width });
const obstacleKey = (type, theme) => `obstacle:${theme}:${type}`;
const obstacleMaker = (type, theme) => () => Art.createObstacle({ type, theme });
const bossKey = (theme, mini) => `boss:${theme}:${mini ? 1 : 0}`;
const ZONE_RADII = [1.1, 1.2, 1.3, 1.4, 1.45, 1.5, 1.6, 2.4];

// Запас моделей на весь уровень: всё тяжёлое строится до старта, а не на бегу.
function prepare(run) {
  const { items, def, forks, minis } = run.L;
  const big = forks.length > 0;
  world.reserve('zombie:normal', () => Art.createZombie('normal'), big ? 40 : 14);
  if (def.tanks || items.some((i) => i.type === 'tank')) world.reserve('zombie:tank', () => Art.createZombie('tank'), big ? 14 : 4);
  if (def.fast || items.some((i) => i.type === 'fast')) world.reserve('zombie:fast', () => Art.createZombie('fast'), 8);
  for (const [type, n] of [['xp', 20], ['coin', 10], ['heart', 3], ['bad', 10]]) {
    world.reserve('orb:' + type, () => Art.createOrb(type), n);
  }
  // оружие с развилок заранее неизвестно: готовим весь набор уровня от начального и его эффекты
  const ids = run.L.weapons.filter((id) => WEAPONS[id].tier >= WEAPONS[def.start].tier);
  for (const id of ids) {
    const w = WEAPONS[id];
    if (id !== def.start) world.reserve('pickup:' + id, () => Art.createWeaponPickup(id), 1);
    // лучу и молнии снаряды не нужны
    if (w.speed) world.reserve('shot:' + id, () => Art.createProjectile(id), id === def.start || w.pellets ? 30 : 6);
  }
  if (ids.includes('lightning')) world.reserve('bolt', () => Art.createBolt(), 1);
  if (ids.includes('laser')) world.reserve('beam', () => Art.createBeam(), 1);
  if (ids.includes('mortar')) {
    const { blast, fireRadius } = WEAPONS.mortar;
    world.reserve('blast:' + blast, () => Art.createBlast(blast), 4);
    world.reserve('fire:' + fireRadius, () => Art.createFire(fireRadius), 6);
  }
  reserveGates(items);
  for (const type of Object.keys(OBSTACLE.types)) {
    const n = items.filter((i) => i.kind === 'obstacle' && i.type === type).length;
    // участок вместо развилки заранее неизвестен: при развилках готовим все виды
    if (n || big) world.reserve(obstacleKey(type, def.theme), obstacleMaker(type, def.theme), Math.max(Math.min(n, 14), big ? 4 : 0));
  }
  if (big) {
    const len = forks[0].len;
    world.reserve('barrier:' + len, () => Art.createBarrier(len), 2);
    for (const danger of [false, true]) {
      const s = { weaponId: 'stone', zombies: 0 };
      world.reserve(signKey(s, danger), signMaker(s, danger), 1);
    }
  }
  for (const r of ZONE_RADII) world.reserve('zone:' + r, () => Art.createDangerZone(r), 4);
  world.reserve(bossKey(def.theme, false), () => Art.createBoss(def.theme, false), 1);
  if (minis.length) world.reserve(bossKey(def.theme, true), () => Art.createBoss(def.theme, true), 1);
}

function reserveGates(items) {
  const gates = new Map();
  for (const it of items) if (it.kind === 'gate') gates.set(gateKey(it), [it, (gates.get(gateKey(it))?.[1] || 0) + 1]);
  for (const [key, [it, n]] of gates) world.reserve(key, gateMaker(it), n);
}

// Смена языка посреди забега или на экране итога: ворота рисуются заново.
export function relabelGates(run) {
  for (const g of run.gates) world.release(g.h);
  world.dropGates();
  for (const it of [...run.L.items, ...run.gates]) if (it.kind === 'gate') it.label = gateLabel(it);
  for (const g of run.gates) {
    g.h = world.acquire(gateKey(g), gateMaker(g));
    g.h.group.position.set(g.x, 0, -g.d);
    if (g.used) { g.h.pop?.(); g.h.update?.(1); } // пройденные остаются разбитыми
  }
  reserveGates(run.L.items.slice(run.idx));
  world.warm();
}

const signKey = (s, danger) => `sign:${s.weaponId}:${s.zombies}:${danger}`;
const signMaker = (s, danger) => () => Art.createForkSign({ weaponId: s.weaponId, zombies: s.zombies, danger, width: 4.2 });

function makeSign(s, d, danger) {
  const sign = world.acquire(signKey(s, danger), signMaker(s, danger));
  sign.group.position.set(s.x, 0, -d);
  // щит не тонет в тумане: развилку видно заранее
  sign.group.traverse((o) => { if (o.material?.map) o.material.fog = false; });
  world.upload(sign);
  return sign;
}

// Красный цвет щита зависит от нынешней силы героя.
function updateSigns(run) {
  for (const e of run.scenery) {
    if (!e.side || e.d < run.d + 6) continue;
    const danger = isDanger(run, e.side, data.upgrades);
    if (danger === e.danger) continue;
    e.danger = danger;
    world.release(e.h);
    e.h = makeSign(e.side, e.d, danger);
  }
}

function materialize(run) {
  const { items, forks } = run.L;
  const far = run.d + RULES.farHorizon;
  while (run.forkIdx < forks.length && forks[run.forkIdx].d < far
    // следующая развилка определяется только после оружия с предыдущей
    && (!run.forkIdx || run.d > forks[run.forkIdx - 1].d + 37)) {
    const f = forks[run.forkIdx++];
    const rest = items.splice(run.idx).concat(resolveFork(f, run));
    rest.sort((p, q) => p.d - q.d);
    for (const it of rest) items.push(it);
    if (!f.len) continue;
    const bar = world.acquire('barrier:' + f.len, () => Art.createBarrier(f.len));
    const bo = bar.group || bar;
    bo.position.set(0, 0, -f.d);
    run.scenery.push({ h: bar, d: f.d + f.len });
    for (const s of f.sides) {
      const entry = { d: f.d, side: s, danger: isDanger(run, s, data.upgrades) };
      entry.h = makeSign(s, f.d, entry.danger);
      run.scenery.push(entry);
    }
  }
  const near = run.d + RULES.horizon;
  while (run.idx < items.length && items[run.idx].d < near) {
    const it = items[run.idx++];
    if (it.kind === 'zombie') addZombie(run, it);
    else if (it.kind === 'orb') {
      const h = world.acquire('orb:' + it.type, () => Art.createOrb(it.type));
      run.orbs.push({ type: it.type, x: it.x, d: it.d, pulled: false, h });
    } else if (it.kind === 'gate') {
      const h = world.acquire(gateKey(it), gateMaker(it));
      h.group.position.set(it.x, 0, -it.d);
      run.gates.push({ ...it, done: false, h });
    } else if (it.kind === 'obstacle') {
      const { theme } = run.L.def;
      const h = world.acquire(obstacleKey(it.type, theme), obstacleMaker(it.type, theme));
      const o = { type: it.type, cx: it.cx, d: it.d, amp: it.amp, phase: it.phase, hit: false, h };
      placeObstacle(o, run);
      o.px = o.x; o.pd = o.cur;
      h.group.position.set(o.x, 0, -o.cur);
      run.obstacles.push(o);
    } else if (it.kind === 'weapon') {
      const h = world.acquire('pickup:' + it.id, () => Art.createWeaponPickup(it.id));
      h.group.position.set(it.x, 0, -it.d);
      run.pickups.push({ id: it.id, x: it.x, d: it.d, lane: it.lane, done: false, h });
    }
  }
  if (!run.boss) {
    const mini = run.L.minis[run.miniIdx];
    if (mini && mini.d < near) spawnBoss(run, true, mini.d + RULES.miniGap);
    else if (!mini && run.L.def.boss && run.L.bossD < near + 30) spawnBoss(run, false, run.L.bossD);
  }
}

const SECTION_GAP = 14; // ряды ближе этого - один участок
const WARN_NEAR = 24, WARN_FAR = 48, WARN_CLEAR = 11; // м

// Положение и вид препятствия на этом шаге.
function placeObstacle(o, run) {
  o.cur = obstacleD(o, run.d);
  o.x = obstacleX(o, run.d);
  o.up = o.type === 'spikes' ? spikesUp(o, run.t) : 1;
  o.roll = o.type === 'barrel' ? (o.d - o.cur) / 0.55 : 0; // радиус бочки 0.55
}

// Первый ряд участка: пора ли предупредить. false - ещё ждём подходящего момента.
function warnSection(run, o) {
  const ahead = o.cur - run.d;
  // ближе WARN_NEAR уже поздно: надпись висела бы над самим препятствием, а его и так видно
  if (ahead >= WARN_NEAR) {
    // ждём, пока пройдут сообщения - и те, что вот-вот появятся у ворот и оружия
    const soon = (d) => d - run.d < WARN_CLEAR && d >= run.d;
    // ряды за мини-боссом - только после боя с ним
    const mini = run.L.minis[run.miniIdx];
    if (ahead > WARN_FAR || (mini && o.d > mini.d) || run.toastT > 0
      || run.gates.some((g) => !g.done && soon(g.d)) || run.pickups.some((w) => !w.done && soon(w.d))) return false;
    audio.play('warn');
    if (!run.silent) ui.warnSign(t('toast.obstacle'));
  }
  run.warnedTo = o.d;
  return true;
}

function updateObstacles(run, dt) {
  if (run.safeT > 0) run.safeT -= dt;
  // сколько ещё секунд игры висит всплывающее сообщение
  if (run.toastSeen !== ui.toasts.count) { run.toastSeen = ui.toasts.count; run.toastT = ui.toasts.seconds; }
  else if (run.toastT > 0) run.toastT -= dt;
  let n = 0, pending = false;
  for (const o of run.obstacles) {
    placeObstacle(o, run);
    // предупреждение один раз на участок: соседние ряды - тот же участок
    if (!pending && o.d - run.warnedTo > SECTION_GAP) pending = !warnSection(run, o);
    else if (!pending) run.warnedTo = Math.max(run.warnedTo, o.d);
    if (!o.hit && !run.over && run.safeT <= 0 && collides(o, run.d, run.x, run.t)) {
      o.hit = true;
      run.safeT = OBSTACLE.safe;
      o.h.pop?.();
      audio.play('crash');
      hurtHero(run, run.maxHp * OBSTACLE.damage, 'obstacle');
    }
    if (o.cur < run.d - 6) world.release(o.h);
    else run.obstacles[n++] = o;
  }
  run.obstacles.length = n;
}

function moveHero(run, dt) {
  if (keys.left) run.targetX -= HERO.keySpeed * dt;
  if (keys.right) run.targetX += HERO.keySpeed * dt;
  run.targetX = Math.max(-HERO.maxX, Math.min(HERO.maxX, run.targetX));

  // развилка
  let fork = null;
  for (const f of run.L.forks) {
    if (f.len && run.d > f.d - 9 && run.d < f.d + f.len) { fork = f; break; }
  }
  if (fork) {
    const gap = RULES.barrierGap;
    if (run.d < fork.d - 0.5) {
      // мягко сдвигаем от шва перед барьером
      if (Math.abs(run.targetX) < 1.3) {
        const s = run.targetX > 0.05 ? 1 : run.targetX < -0.05 ? -1 : run.x > 0 ? 1 : run.x < 0 ? -1 : (rand() < 0.5 ? -1 : 1);
        run.targetX += s * Math.min(5 * dt, 1.3 - Math.abs(run.targetX));
        if (run.targetX * s < 0.05) run.targetX = s * 0.1;
      }
    } else {
      if (!run.side) run.side = run.x >= 0 ? 1 : -1;
      run.targetX = run.side * Math.max(gap, run.targetX * run.side);
    }
  } else run.side = 0;

  const prev = run.x;
  const max = HERO.sideSpeed * dt;
  run.x += Math.max(-max, Math.min(max, run.targetX - run.x));
  if (run.side) run.x = run.side * Math.max(RULES.barrierGap, run.x * run.side);
  run.vx = (run.x - prev) / dt;
}

function collide(run, dt) {
  const mr = magnetRadius();
  let n = 0;
  for (const o of run.orbs) {
    const dd = o.d - run.d, dx = o.x - run.x;
    let taken = false;
    if (o.type !== 'bad' && !run.over) {
      if (!o.pulled && dd < mr * 1.6 && dd > -0.5 && Math.abs(dx) < mr) o.pulled = true;
      if (o.pulled) {
        const k = Math.min(1, dt * 14);
        o.x -= dx * k; o.d -= dd * k;
      }
    }
    if (!run.over && Math.abs(o.d - run.d) < 0.7 && Math.abs(o.x - run.x) < (o.type === 'bad' ? 0.8 : 0.95)) {
      collectOrb(run, o.type);
      taken = true;
    }
    if (taken || o.d < run.d - 6) world.release(o.h);
    else run.orbs[n++] = o;
  }
  run.orbs.length = n;

  n = 0;
  for (const g of run.gates) {
    if (!g.done && run.d >= g.d) {
      g.done = true;
      // пара ворот делит дорогу пополам: проскочить между ними нельзя
      const mine = g.x < 0 ? run.x <= 0 : run.x > 0;
      if (mine && !run.over) { g.h.pop?.(); applyGate(run, g); g.used = true; }
    }
    if (g.d < run.d - (g.used ? 1.5 : 7)) world.release(g.h);
    else run.gates[n++] = g;
  }
  run.gates.length = n;

  n = 0;
  for (const w of run.pickups) {
    const mine = run.side ? run.side === w.lane : run.x * w.lane > 0;
    if (!w.done && run.d >= w.d && mine && !run.over) { w.done = true; collectWeapon(run, w.id); }
    if (w.done || w.d < run.d - 7) world.release(w.h);
    else run.pickups[n++] = w;
  }
  run.pickups.length = n;

  n = 0;
  for (const s of run.scenery) {
    if (s.d < run.d - 14) world.release(s.h);
    else run.scenery[n++] = s;
  }
  run.scenery.length = n;
}

// Положения до шага: отрисовка плавно ведёт объекты от них к новым.
function remember(run) {
  run.px = run.x; run.pd = run.d;
  for (const z of run.zombies) { z.px = z.x; z.pd = z.d; }
  for (const o of run.orbs) { o.px = o.x; o.pd = o.d; }
  for (const p of run.shots) { p.px = p.x; p.pd = p.d; p.py = p.y; }
  for (const o of run.obstacles) { o.px = o.x; o.pd = o.cur; }
  for (const z of run.zones) { z.px = z.x; z.pt = z.t; }
  if (run.boss) run.boss.px = run.boss.x;
}

// ниже полос здоровья (и с вырезом) и ниже щитов развилки, но выше героя
const FORK_TOP = '44%';
// «Выбирай сторону», а когда на щите впервые оружие этого уровня - крупно его название.
function announceFork(run, fork) {
  audio.play('fork');
  const id = run.L.def.unlock;
  if (!run.debug && !data.seen.includes(id) && fork.sides.some((s) => s.weaponId === id)) {
    data.seen.push(id);
    persist();
    ui.toast(t('toast.newWeapon', { w: upper(t('weapon.' + id)) }), 'epic', { seconds: 1.6, top: FORK_TOP });
  } else ui.toast(t('toast.choose'), 'epic', { seconds: 0.8, top: FORK_TOP });
}

export function stepRun(run, dt, onResult, onEnd) {
  remember(run);
  if (run.ended) return;
  if (run.hitstop > 0) { run.hitstop -= dt; return; }
  if (run.over) {
    run.endT -= dt;
    if (run.endT <= 0) { run.ended = true; onEnd(run.over); return; }
  }
  if (run.slow > 0) { run.slow -= dt; dt *= 0.3; }
  run.t += dt;
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt * 1.6);
  if (run.x2 > 0) run.x2 -= dt;

  if (!run.over) moveHero(run, dt);
  else run.vx = 0;

  if (run.phase === 'run' && !run.over) {
    run.d += HERO.speed * dt;
    const mini = run.L.minis[run.miniIdx];
    if (mini && run.d >= mini.d) {
      run.d = mini.d; run.phase = 'mini';
      if (!run.boss) spawnBoss(run, true, mini.d + RULES.miniGap);
      engageBoss(run);
    } else if (!mini && run.d >= run.L.stopD && !run.L.def.boss) {
      // уровень без босса: финиш
      run.d = run.L.stopD;
      run.over = 'win';
      run.endT = 2;
      audio.play('boss_die');
      world.confetti(run.x, 3, run.d, 120);
      ui.toast(t('toast.finish'), 'epic');
    } else if (!mini && run.d >= run.L.stopD) {
      run.d = run.L.stopD; run.phase = 'arena';
      if (!run.boss) spawnBoss(run, false, run.L.bossD);
      engageBoss(run);
    }
    let f = 0;
    while (f < run.L.forks.length && run.L.forks[f].d <= run.d) f++;
    if (f < run.L.forks.length && f !== run.forkHint && run.L.forks[f].sides.length && run.L.forks[f].d - run.d < 38) {
      run.forkHint = f;
      announceFork(run, run.L.forks[f]);
    }
  }
  materialize(run);
  updateSigns(run);
  fire(run, dt);
  updateShots(run, dt);
  updateZombies(run, dt);
  collide(run, dt);
  updateObstacles(run, dt);
  updateBoss(run, dt);
  // итог сохраняется в тот же шаг, а не после финальной анимации
  if (run.over && !run.recorded) { run.recorded = true; onResult(run.over); }
}

// Ближайшие объекты впереди (для тестов и ботов).
export function upcoming(run) {
  const out = [];
  const max = run.d + 90;
  const add = (type, x, d, extra) => {
    if (d >= run.d - 0.3 && d < max) out.push({ type, x, z: -d, good: null, weaponId: null, zombies: null, radius: null, ...extra });
  };
  for (const g of run.gates) if (!g.done) add('gate', g.x, g.d, { good: g.good, gate: g.stat, value: g.value });
  for (const o of run.orbs) add('orb', o.x, o.d, { good: o.type !== 'bad', orb: o.type });
  for (const w of run.pickups) add('weapon', w.x, w.d, { weaponId: w.id });
  // препятствие опасно и чуть позади героя - из списка оно уходит позже остального
  const addObstacle = (o, x, d) => {
    const [from, to] = sweep(o);
    if (d >= run.d - 1.3 && d < max) out.push({ type: 'obstacle', x, z: -d, good: false, weaponId: null, zombies: null, kind: o.type, radius: halfWidth(o.type), from, to });
  };
  for (const o of run.obstacles) addObstacle(o, o.x, o.cur);
  for (const z of run.zombies) add('zombie', z.x, z.d, { radius: ZOMBIE[z.type].r, kind: z.type });
  for (let i = run.idx; i < run.L.items.length; i++) {
    const it = run.L.items[i];
    if (it.d >= max) break;
    if (it.kind === 'gate') add('gate', it.x, it.d, { good: it.good, gate: it.stat, value: it.value });
    else if (it.kind === 'orb') add('orb', it.x, it.d, { good: it.type !== 'bad', orb: it.type });
    else if (it.kind === 'weapon') add('weapon', it.x, it.d, { weaponId: it.id });
    else if (it.kind === 'obstacle') addObstacle(it, obstacleX(it, run.d), obstacleD(it, run.d));
    else if (it.kind === 'zombie') add('zombie', it.x, it.d, { radius: ZOMBIE[it.type].r, kind: it.type });
  }
  for (const f of run.L.forks) {
    for (const s of f.sides) add('fork', s.x, f.d, { weaponId: s.weaponId, zombies: s.zombies, danger: isDanger(run, s, data.upgrades) });
  }
  for (const z of run.zones) {
    if (z.h) out.push({ type: 'danger', x: z.x, z: -run.d, radius: z.r, good: false, weaponId: null, zombies: null, t: z.t, warn: z.warn });
  }
  out.sort((a, b) => b.z - a.z);
  return out.slice(0, 60);
}

