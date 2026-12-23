// Герой: здоровье, опыт, уровни, эпохи, оружие, бонусы.
import { HERO, SHOP, WEAPONS, RULES } from './config.js';
import * as world from './world.js';
import * as audio from './audio.js';
import * as ui from './ui.js';
import { data } from './save.js';
import { t, upper } from '../i18n/index.js';

const pt = { x: 0, y: 0 };

export const eraOf = (lvl) => HERO.eraLevels.filter((l) => lvl >= l).length - 1;
export const maxHpFor = (lvl) => HERO.hp + HERO.hpPerLevel * (lvl - 1) + SHOP.health.step * data.upgrades.health;
export const magnetRadius = () => HERO.magnet + SHOP.magnet.step * data.upgrades.magnet;

export function vibrate(ms) {
  if (data.sound && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(ms);
}
export function popText(run, x, y, d, msg, color, size) {
  if (run.silent) return;
  world.project(x, y, d, pt);
  ui.floatText(pt.x, pt.y, msg, color, size);
}

function setLevel(run, lvl) {
  const up = lvl > run.heroLevel;
  run.heroLevel = lvl;
  const max = maxHpFor(lvl);
  if (up) run.hp = Math.min(max, run.hp + (max - run.maxHp) + max * HERO.healOnLevel);
  run.maxHp = max;
  run.hp = Math.min(run.hp, max);
  const era = eraOf(lvl);
  if (up) {
    audio.play('levelup');
    popText(run, run.x, 2.8, run.d, t('toast.levelUp', { n: lvl }), '#ffe14d', 24);
    world.burst(run.x, 1.4, run.d, 0xffe14d, 16, 5, 0.22);
  }
  if (era !== run.era) {
    const evolve = era > run.era;
    run.era = era;
    if (evolve) {
      audio.play('era');
      ui.flash('evolve');
      ui.toast(t('era.' + era), 'epic');
      world.confetti(run.x, 2.5, run.d, 60);
      vibrate(80);
    }
  }
}

export function gainXp(run, n) {
  const got = run.x2 > 0 ? n * 2 : n;
  run.xp += got;
  let lvl = run.heroLevel;
  while (lvl < HERO.maxLevel && run.xp >= HERO.xpNeed(lvl)) { run.xp -= HERO.xpNeed(lvl); lvl++; }
  if (lvl >= HERO.maxLevel) run.xp = Math.min(run.xp, HERO.xpNeed(lvl));
  if (lvl !== run.heroLevel) setLevel(run, lvl);
  return got;
}
export function loseXp(run, n) {
  run.xp -= n;
  let lvl = run.heroLevel;
  while (run.xp < 0 && lvl > 1) { lvl--; run.xp += HERO.xpNeed(lvl); }
  run.xp = Math.max(0, run.xp);
  if (lvl !== run.heroLevel) setLevel(run, lvl);
}

export function heal(run, frac) {
  run.hp = Math.min(run.maxHp, run.hp + run.maxHp * frac);
}

export function hurtHero(run, amount, cause) {
  if (run.over) return;
  run.hp -= amount;
  run.cause = cause;
  run.shake = Math.min(0.6, run.shake + 0.3);
  audio.play('hurt');
  ui.flash('hurt');
  vibrate(35);
  popText(run, run.x, 2.2, run.d, '−' + Math.round(amount), '#ff5a5a', 24);
  if (run.hp <= 0) { run.hp = 0; run.over = 'lose'; run.endT = 1.6; }
}

export function collectWeapon(run, id) {
  if (WEAPONS[id].tier > WEAPONS[run.weapon].tier) {
    run.weapon = id;
    run.cooldown = 0.1;
    run.heat = 0;
    run.coolT = 0;
    audio.play('weapon');
    ui.toast(upper(t('weapon.' + id)) + '!', 'epic');
    world.confetti(run.x, 2, run.d, 40);
    vibrate(50);
    run.hitstop = 0.08;
  } else {
    const got = gainXp(run, 8);
    audio.play('orb');
    popText(run, run.x, 2.5, run.d, t('toast.xp', { n: got }), '#8fe8ff');
  }
}

export function applyGate(run, g) {
  const sign = g.good ? 1 : -1;
  if (g.stat === 'xp') { if (g.good) gainXp(run, g.value); else loseXp(run, g.value); }
  else if (g.stat === 'x2') { if (g.good) run.x2 = 12; }
  else if (g.stat === 'hp') {
    if (g.good) heal(run, g.value / 100);
    else hurtHero(run, run.maxHp * g.value / 100, 'gate');
  } else {
    const key = g.stat === 'dmg' ? 'dmgMult' : 'rateMult';
    run[key] = Math.min(HERO.multMax, Math.max(HERO.multMin, run[key] + sign * g.value / 100));
  }
  audio.play(g.good ? 'gate_good' : 'gate_bad');
  ui.toast(g.label, g.good ? 'good' : 'bad');
  world.burst(run.x, 1.5, run.d, g.good ? 0x4de1ff : 0xff4d5e, 20, 6, 0.24);
}

export function collectOrb(run, type) {
  if (type === 'xp') {
    gainXp(run, 1);
    audio.play('orb');
    world.burst(run.x, 1, run.d, 0x55d8ff, 5, 3, 0.16);
  } else if (type === 'coin') {
    run.coins += run.L.def.coinsPer || RULES.coinsPerCoin;
    audio.play('coin');
    world.burst(run.x, 1, run.d, 0xffcf30, 6, 3, 0.16);
  } else if (type === 'heart') {
    heal(run, 0.25);
    audio.play('heart');
    popText(run, run.x, 2.4, run.d, '+♥', '#ff7aa8', 30);
    world.burst(run.x, 1.2, run.d, 0xff6f9c, 14, 4, 0.2);
  } else {
    loseXp(run, 4);
    audio.play('bad_orb');
    world.burst(run.x, 1, run.d, 0xb04dff, 14, 5, 0.22);
    hurtHero(run, run.maxHp * 0.05, 'skull');
  }
}
