// Мини-боссы и боссы: появление, атаки с красными зонами, ярость.
import { RULES } from './config.js';
import { rewardLevel } from './endless.js';
import { rand, range } from './rng.js';
import * as world from './world.js';
import * as audio from './audio.js';
import * as ui from './ui.js';
import { hurtHero, heal, popText, vibrate } from './player.js';
import { t } from '../i18n/index.js';

const { Art } = world;

export function spawnBoss(run, mini, d) {
  const def = run.L.def;
  const cfg = mini ? def.mini : def.boss;
  const h = world.acquire(`boss:${def.theme}:${mini ? 1 : 0}`, () => Art.createBoss(def.theme, mini));
  run.boss = {
    mini, cfg, h, d, x: 0, hp: cfg.hp, maxHp: cfg.hp, r: mini ? 1.5 : 2.1,
    state: 'wait', anim: 'idle', t: 0, budget: 0, st: 0, cd: 1, chillT: 0, enraged: false, pulse: 0, attackT: 0,
    name: t(mini ? 'boss.mini' : 'boss.' + def.theme),
  };
}

export function engageBoss(run) {
  const b = run.boss;
  b.state = 'intro'; b.st = b.mini ? 1.1 : 1.8; b.anim = 'walk';
  audio.play('boss_appear');
  if (!b.mini) audio.playMusic('boss', run.L.def.theme);
  run.warnT = b.mini ? 0.9 : 1.6;
  ui.show('warning', true);
  ui.text('boss-name', b.name);
}

function zone(run, x, r, delay, warn, aimed = false) {
  run.zones.push({ x: Math.max(-3.9, Math.min(3.9, x)), r, delay, warn, t: 0, aimed, h: null });
}

function attack(run, b) {
  const w = b.cfg.warn, s = rand() < 0.5 ? -1 : 1;
  switch (b.cfg.pattern) {
    case 'sweep':
      [-2.8, 0, 2.8].forEach((x, i) => zone(run, x * s, 1.5, i * 0.5, w));
      break;
    case 'triple':
      for (let i = 0; i < 3; i++) zone(run, 0, 1.45, i * 0.7, w, true);
      break;
    case 'gap': {
      const spots = [-2.75, 0, 2.75];
      const gap = Math.floor(rand() * 3);
      spots.forEach((x, i) => { if (i !== gap) zone(run, x, 1.4, 0, w); });
      if (b.enraged) spots.forEach((x, i) => { if (i !== (gap + 1) % 3) zone(run, x, 1.4, w + 0.3, w); });
      break;
    }
    case 'chase':
      for (let i = 0; i < 4; i++) zone(run, 0, 1.2, i * 0.5, w, true);
      break;
    case 'meteor':
      zone(run, 0, 1.3, 0, w, true);
      for (let i = 0; i < 4; i++) zone(run, range(-3.6, 3.6), 1.1, 0.3 + i * 0.35, w);
      break;
    case 'halves':
      zone(run, 2.4 * s, 2.4, 0, w);
      zone(run, -2.4 * s, 2.4, 1.0, w);
      zone(run, 0, 1.3, 2.0, w, true);
      break;
    default:
      zone(run, run.x, 1.6, 0, w);
  }
}

function furyWave(run) {
  const free = Math.floor(rand() * 3);
  [-2.75, 0, 2.75].forEach((x, i) => { if (i !== free) zone(run, x, 1.45, 0, RULES.furyWarn); });
}

// Время вышло: мини-босс просто убегает, а после побега главного уровень не пройден.
function escapeBoss(run) {
  const b = run.boss;
  clearZones(run);
  if (b.mini) {
    b.state = 'dead'; b.anim = 'walk'; b.st = 0.4;
    ui.toast(t('toast.bossGone'), 'bad');
  } else {
    b.anim = 'idle';
    run.cause = 'fury';
    run.over = 'lose';
    run.endT = 1.6;
    ui.toast(t('toast.bossGone'), 'bad');
  }
}

export function hitBoss(run, dmg, x) {
  const b = run.boss;
  if (!b || b.state !== 'fight' || run.over) return;
  // щит: за секунду нельзя снять больше 1/minFight здоровья
  if (b.budget <= 0) return;
  b.budget -= dmg;
  b.hp -= dmg;
  b.h.hit();
  audio.play('hit');
  if (rand() < 0.35) world.burst(x, 2.2, b.d - 1, 0xfff0a0, 5, 4, 0.2);
  if (b.hp <= 0) killBoss(run);
}

export function clearZones(run) {
  for (const z of run.zones) world.release(z.h);
  run.zones.length = 0;
}

function killBoss(run) {
  const b = run.boss;
  b.hp = 0; b.state = 'dead'; b.anim = 'dead';
  clearZones(run);
  audio.play('boss_die');
  vibrate([60, 40, 120]);
  run.shake = 0.7;
  run.hitstop = 0.12;
  world.confetti(b.x, 4, b.d, b.mini ? 90 : 160);
  world.burst(b.x, 2.5, b.d, 0xffd23f, 40, 9, 0.4);
  if (b.mini) {
    b.st = 1.3;
    run.slow = 0.6;
    heal(run, RULES.miniHeal);
    run.coins += 10 + rewardLevel(run.level) * 3;
    ui.toast(t('toast.miniWin'), 'epic');
  } else {
    run.slow = 1.6;
    run.over = 'win';
    run.endT = 3.2;
    ui.toast(t('toast.bossDown'), 'epic');
  }
}

export function updateBoss(run, dt) {
  const b = run.boss;
  if (!b) return;
  if (run.warnT > 0 && (run.warnT -= dt) <= 0) ui.show('warning', false);
  if (b.state === 'wait') return;
  if (b.state === 'intro') {
    b.st -= dt;
    if (b.st <= 0) { b.state = 'fight'; b.anim = 'idle'; b.cd = 0.7; }
    return;
  }
  if (b.state === 'dead') {
    if (b.mini && (b.st -= dt) <= 0) {
      world.release(b.h);
      run.boss = null;
      run.phase = 'run';
      run.miniIdx++;
    }
    return;
  }
  if (run.over) { b.anim = 'idle'; clearZones(run); return; }
  b.t += dt;
  const perSec = b.maxHp / RULES.minFight;
  b.budget = Math.min(perSec * 0.25, b.budget + perSec * dt);
  const sway = b.mini ? 1.1 : 1.3;
  b.x = Math.sin(b.t * (b.enraged ? 1.1 : 0.7)) * sway;

  const enrageAt = b.mini ? RULES.miniEnrageAt : RULES.enrageAt;
  const furyAt = b.mini ? RULES.miniFuryAt : RULES.furyAt;
  if (!b.enraged && b.t > enrageAt) {
    b.enraged = true;
    audio.play('enrage');
    ui.toast(t('toast.bossAngry'), 'bad');
  }
  // ярость: частые волны зон, один из трёх проходов всегда свободен
  const escapeAt = b.mini ? RULES.miniEscapeAt : RULES.escapeAt;
  if (b.t > furyAt && !b.fury) {
    b.fury = true;
    b.cd = 0;
    clearZones(run);
    audio.play('enrage');
    ui.toast(t('toast.bossFleeing'), 'bad');
  }
  if (b.t > escapeAt) { escapeBoss(run); return; }

  if (b.attackT > 0 && (b.attackT -= dt) <= 0) b.anim = 'idle';

  for (let i = 0; i < run.zones.length; i++) {
    const z = run.zones[i];
    if (z.delay > 0) { z.delay -= dt; continue; }
    if (!z.h) {
      if (z.aimed) z.x = z.px = run.x; // наведение - прыжок, не размазываем
      z.h = world.acquire('zone:' + z.r, () => Art.createDangerZone(z.r));
      audio.play('warn');
      if (b.attackT <= 0) b.anim = 'windup';
    }
    z.t += dt;
    if (z.t >= z.warn) {
      b.anim = 'attack'; b.attackT = 0.35;
      audio.play('slam');
      run.shake = Math.min(0.6, run.shake + 0.2);
      world.burst(z.x, 0.3, run.d, 0xff6a2b, 22, 7, 0.3);
      if (Math.abs(run.x - z.x) < z.r + 0.1) hurtHero(run, b.cfg.dmg * (b.enraged ? 1.3 : 1), 'boss');
      else popText(run, z.x, 1, run.d, t('toast.miss'), '#9dff8a', 20);
      world.release(z.h);
      run.zones.splice(i--, 1);
    }
  }
  // замороженный босс чуть реже начинает атаки; сами удары и щит не меняются
  if (b.chillT > 0) b.chillT -= dt;
  if (!run.zones.length && (b.cd -= dt * (b.chillT > 0 ? 0.75 : 1)) <= 0) {
    if (b.fury) { b.cd = 0.1; furyWave(run); return; }
    b.cd = b.cfg.cd * (b.enraged ? 0.5 : 1) * 0.6;
    attack(run, b);
  }
}
