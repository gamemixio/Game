// Приложение: экраны, цикл кадров, кнопки, window.__game.
import { LEVELS, SHOP, HERO, RULES } from './config.js';
import { defOf, rewardLevel, MAX_LEVEL } from './endless.js';
import { initDebug } from './debug.js';
import * as save from './save.js';
import * as audio from './audio.js';
import * as ui from './ui.js';
import * as world from './world.js';
import * as rng from './rng.js';
import { initInput } from './input.js';
import { createRun, stepRun, upcoming, relabelGates } from './game.js';
import { initFps, fpsFrame, toggleFps } from './fps.js';
import { t, upper, lang, setLang, onLang, detect, applyI18n } from '../i18n/index.js';
import * as account from '../net/account.js';
import * as profile from './profile.js';

const { Art } = world;
const STEP = 1 / 60;
// Скорость игры не зависит от FPS до 4 кадров/с; более долгая пауза кадров
// (свёрнутое приложение) не проматывается, чтобы не было рывка.
const MAX_FRAME = 0.25, STALL = 0.5;
let screen = 'loading', run = null, level = 1, manual = false, acc = 0, last = 0, wake = null, skip = false;
let tutorialOn = false, dragged = 0, tipKey = '', debugPanel = null;
let confirmFrom = 'settings', buying = false;
// Забеги, которыми управляли через window.__game, на сервер не уходят (кроме разработки на localhost).
let scripted = false;
const script = () => { if (location.hostname !== 'localhost') scripted = true; };

// куда пускает аккаунт: без регистрации - только ник, в бане - только экран блокировки
const gate = () => (!account.registered() ? 'nick' : account.banned() ? 'banned' : null);
const ROOTS = ['home', 'nick', 'banned', 'gift']; // на них «Назад» закрывает игру

function setScreen(name) {
  screen = name;
  ui.screen(name);
  ui.show('boss-bar', false);
  if (name === 'gift') profile.openGift();
  debugPanel?.close();
  if (name !== 'game') { ui.show('tutorial', false); ui.show('warning', false); ui.hideToast(); }
  if (name === 'game') requestWake(); else releaseWake();
  if (name === 'game' && run) {
    // после паузы возвращаем подсказку и полосу «БОСС!»
    ui.show('tutorial', tutorialOn);
    ui.show('warning', run.warnT > 0);
  }
  if (document.activeElement?.blur) document.activeElement.blur();
  syncHistory();
}

// Кнопка «Назад» Android: вне главного экрана в истории лежит одна «страховочная» запись.
let guard = false, dropping = false;
function syncHistory() {
  if (dropping) return;
  if (!ROOTS.includes(screen) && !guard) { history.pushState({ lu: 1 }, ''); guard = true; }
  else if (ROOTS.includes(screen) && guard) { dropping = true; history.back(); }
}
function onBack() {
  guard = false;
  if (dropping) { dropping = false; syncHistory(); return; }
  if (screen === 'game') setPaused(true);
  else if (screen === 'pause') setPaused(false);
  else if (screen === 'confirm') setScreen(confirmFrom);
  else if (!ROOTS.includes(screen)) goHome();
  syncHistory();
}

async function requestWake() {
  try {
    if (!wake && navigator.wakeLock && !document.hidden) {
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
      if (screen !== 'game') releaseWake();
    }
  } catch { wake = null; }
}
function releaseWake() { wake?.release().catch(() => {}); wake = null; }

function soundButtons() {
  for (const [id, on] of [['btn-music', save.data.music], ['btn-pause-music', save.data.music],
    ['btn-sound', save.data.sound], ['btn-pause-sound', save.data.sound]]) {
    ui.el(id)?.classList.toggle('off', !on);
  }
  audio.setMusic(save.data.music);
  audio.setSound(save.data.sound);
}

function goHome() {
  level = save.data.unlocked;
  run = createRun(level);
  ui.text('home-coins', save.data.coins);
  homeInfo();
  setScreen(gate() || (account.gifts().length ? 'gift' : 'home'));
  profile.paint();
  audio.playMusic('menu');
  if (!account.syncing() && Date.now() - account.syncedAt > 30000) account.sync();
}

// Пришли новости от сервера или из другой вкладки: монеты, прокачка, бан, удаление.
function accountChanged(kind) {
  if (screen === 'loading') return;
  if (kind === 'gone' || !account.registered()) {
    if (screen !== 'nick' && screen !== 'lang') goHome();
    return;
  }
  const s = save.data, before = s.unlocked + ':' + s.runSeed;
  save.applyAccount(account.view());
  profile.paint();
  const free = !['banned', 'settings', 'confirm', 'lang'].includes(screen);
  if (account.banned()) { if (free) setScreen('banned'); return; }
  // зарегистрировали в другой вкладке или разбанили
  if (screen === 'banned' || screen === 'nick') { goHome(); return; }
  if (screen === 'gift' && !account.gifts().length) { goHome(); return; }
  if (screen === 'home' || screen === 'gift') {
    // другой уровень на главном - другая картинка за кнопками
    if (before !== s.unlocked + ':' + s.runSeed) goHome();
    else {
      ui.text('home-coins', s.coins); homeInfo();
      // подарок - только с главного: не посреди забега и не поверх итога
      if (screen === 'home' && account.gifts().length) setScreen('gift');
    }
  } else if (screen === 'shop') refreshShop();
  else if (screen === 'levels') buildLevelList();
}

// Забег - в очередь на сервер.
function report(result, collected, reward) {
  if (run.debug || scripted || !account.registered()) return;
  account.addRun({
    level, result, coins: collected, duration: Math.round(run.t * 1000) / 1000,
    progress: Math.max(0, Math.min(1, run.d / run.L.stopD)), stars: run.stars || 1, est: reward,
  });
  account.sync();
}

// рекорд - сколько уровней пройдено; показывается, когда открыт бесконечный режим
const recordText = () => t('ui.record', { n: save.data.unlocked - 1 });
const modText = (def) => (def.mods || []).map((m) => t('mod.' + m)).join(' · ');
function homeInfo() {
  const endless = save.data.unlocked > LEVELS.length;
  const mods = endless ? modText(defOf(save.data.unlocked, save.data.runSeed)) : '';
  ui.text('home-level', t('ui.level', { n: level }));
  ui.text('home-record', endless ? recordText() : '');
  ui.text('home-mod', mods);
  ui.show('home-record', endless);
  ui.show('home-mod', !!mods);
}

// debug - забег из отладочной панели: ничего не сохраняет
function startLevel(n, debug = false) {
  if (gate()) { goHome(); return; }
  level = Math.max(1, Math.min(MAX_LEVEL, n | 0 || 1));
  run = createRun(level, debug);
  acc = 0;
  tutorialOn = level === 1;
  dragged = 0;
  setScreen('game');
  ui.show('tutorial', tutorialOn);
  ui.show('warning', false);
  const { theme } = run.L.def;
  audio.playMusic('run', theme);
  ui.toast(t('toast.level', { n: level, name: upper(t('theme.' + theme)) }), 'epic');
  updateHud();
  world.render(run, 0, false, 1);
  skip = true; // долгий кадр подготовки уровня не считается игровым временем
}

// ключи подсказок по причине проигрыша
const TIPS = {
  zombie: ['tip.zombie1', 'tip.zombie2'],
  boss: ['tip.boss1', 'tip.boss2'],
  fury: ['tip.fury'],
  gate: ['tip.gate'],
  skull: ['tip.skull'],
  obstacle: ['tip.obstacle'],
};

// Награды и прогресс - в момент гибели босса или героя.
function onResult(result) {
  const s = save.data, collected = run.coins;
  if (result === 'win') {
    const ratio = run.hp / run.maxHp;
    run.stars = 1 + (ratio >= RULES.stars[1]) + (ratio >= RULES.stars[2]);
    run.reward = run.coins + RULES.winBonus(rewardLevel(level));
  } else {
    run.reward = run.coins + RULES.loseBonus(rewardLevel(level), Math.min(1, run.d / run.L.stopD));
  }
  run.coins = 0;
  if (run.debug) return;
  if (result === 'win') {
    // звёзды - только у шести уровней кампании
    if (level <= LEVELS.length) s.stars[level - 1] = Math.max(s.stars[level - 1], run.stars);
    run.newRecord = level > LEVELS.length && level >= s.unlocked;
    s.unlocked = Math.min(MAX_LEVEL, Math.max(s.unlocked, level + 1));
  }
  s.coins += run.reward;
  save.persist();
  report(result, collected, run.reward);
}

function winTitle() {
  const champion = level === LEVELS.length;
  ui.text('win-title', t(champion ? 'ui.champion' : 'ui.victory'));
  ui.text('win-note', champion ? t('toast.endlessOpen') : run.newRecord ? t('ui.newRecord') : '');
  ui.show('win-note', champion || !!run.newRecord);
}
function loseRecord() {
  const on = level > LEVELS.length;
  ui.text('lose-record', on ? recordText() : '');
  ui.show('lose-record', on);
}

// Экран итога - после финальной анимации.
function onEnd(result) {
  const s = save.data;
  if (result === 'win') {
    winTitle();
    ui.text('win-coins', run.reward);
    setScreen('win');
    audio.playMusic('win');
    const els = document.querySelectorAll('#win-stars .star');
    els.forEach((e) => e.classList.remove('on'));
    const shown = run.id, stars = run.stars;
    els.forEach((e, i) => {
      if (i < stars) setTimeout(() => {
        if (run.id === shown && screen === 'win') { e.classList.add('on'); audio.play('star'); }
      }, 350 + i * 380);
    });
  } else {
    const tips = TIPS[run.cause] || TIPS.zombie;
    tipKey = tips[Math.floor(Math.random() * tips.length)];
    const canBuy = Object.keys(SHOP).some((k) => s.upgrades[k] < SHOP[k].max && s.coins >= SHOP[k].prices[s.upgrades[k]]);
    if (canBuy) tipKey = 'tip.shop';
    ui.text('lose-tip', t(tipKey));
    ui.text('lose-coins', run.reward);
    loseRecord();
    setScreen('lose');
    audio.playMusic('lose');
  }
}

function setPaused(on) {
  // во время финала пауза отключена: бой уже решён
  if (on && screen === 'game' && !run.over) setScreen('pause');
  else if (!on && screen === 'pause') { setScreen('game'); audio.resume(); }
}

function quitRun() {
  // монеты, собранные в забеге, не пропадают
  if (run && run.coins && !run.debug) {
    const coins = run.coins;
    save.data.coins += coins; run.coins = 0; save.persist();
    report('quit', coins, coins);
  }
}

function openShop() {
  setScreen('shop');
  refreshShop();
}
function refreshShop() {
  ui.text('shop-coins', save.data.coins);
  ui.buildShop(SHOP, save.data, Art.ICONS, buy);
}
// Покупка только через сервер: монеты списывает он.
async function buy(key) {
  const s = save.data, item = SHOP[key], lvl = s.upgrades[key];
  if (buying) return;
  if (lvl >= item.max || s.coins < item.prices[lvl]) { audio.play('deny'); return; }
  buying = true;
  try {
    await account.buy(key);
    audio.play('buy');
  } catch (e) {
    audio.play('deny');
    if (screen === 'shop') {
      ui.toast(t(e.kind === 'network' ? 'shop.offline' : e.code === 'NOT_ENOUGH_COINS' ? 'shop.pending'
        : e.code === 'STALE' ? 'shop.changed' : 'net.server'), 'bad', { seconds: 2.4 });
    }
  }
  buying = false;
  accountChanged('state');
}
function openLevels() {
  setScreen('levels');
  buildLevelList();
}
function buildLevelList() {
  ui.buildLevels(LEVELS, save.data, (n) => {
    if (n > save.data.unlocked) { audio.play('deny'); return; }
    audio.play('click');
    startLevel(n);
  }, Art.WEAPON_META);
}

function openLangs() {
  setScreen('lang');
  buildLangList();
}
function buildLangList() {
  ui.buildLangs(lang(), (code) => {
    audio.play('click');
    save.data.lang = code;
    save.persist();
    setLang(code);
    account.sync();
  });
}

// Смена языка на лету: разметка и всё, что уже нарисовано кодом.
function relabel() {
  applyI18n();
  ui.forget();
  profile.paint();
  // надписи ворот на старом языке освобождаются, ворота на дороге - уже с новыми
  if (screen === 'game' || screen === 'pause' || screen === 'win' || screen === 'lose') relabelGates(run);
  else if (run) {
    world.releaseAll();
    world.dropGates();
    run = createRun(level);
    homeInfo();
  }
  if (screen === 'lang') buildLangList();
  if (screen === 'shop') refreshShop();
  if (screen === 'levels') buildLevelList();
  if (screen === 'win') winTitle();
  if (screen === 'lose') { ui.text('lose-tip', t(tipKey)); loseRecord(); }
  if (screen === 'game' || screen === 'pause') {
    homeInfo();
    if (run.boss) { run.boss.name = t(run.boss.mini ? 'boss.mini' : 'boss.' + run.L.def.theme); ui.text('boss-name', run.boss.name); }
  }
  updateHud();
}
const applyLang = () => setLang(save.data.lang || detect());

function toggle(key) {
  save.data[key] = !save.data[key];
  save.persist();
  soundButtons();
}
// после 6-го - бесконечный режим
const nextLevel = () => (level < MAX_LEVEL ? startLevel(level + 1, run.debug) : openLevels());

function bindButtons() {
  const on = (id, fn) => ui.el(id)?.addEventListener('click', () => { audio.unlock(); audio.play('click'); fn(); });
  on('btn-play', () => startLevel(save.data.unlocked));
  on('btn-levels', openLevels);
  on('btn-shop', openShop);
  on('btn-lang', openLangs);
  on('btn-nick-lang', openLangs);
  on('btn-lang-back', goHome);
  on('btn-levels-back', goHome);
  on('btn-shop-back', goHome);
  on('btn-pause', () => setPaused(true));
  on('btn-resume', () => setPaused(false));
  on('btn-pause-retry', () => { quitRun(); startLevel(level, run.debug); });
  on('btn-pause-home', () => { quitRun(); goHome(); });
  on('btn-next', nextLevel);
  on('btn-win-home', goHome);
  on('btn-retry', () => startLevel(level, run.debug));
  on('btn-lose-shop', openShop);
  on('btn-lose-home', goHome);
  profile.init({
    onHome: goHome,
    onSettings: () => { setScreen('settings'); profile.paint(); account.sync(); },
    onDelete: (from) => { confirmFrom = from; setScreen('confirm'); },
    onBack: () => setScreen(confirmFrom),
    onCheck: () => account.sync(),
    onGiftRead: () => setScreen(account.gifts().length ? 'gift' : 'home'),
    onRegistered: () => {
      // начинаем с нуля: стираем только теперь, когда сервер подтвердил регистрацию
      save.resetProgress();
      save.applyAccount(account.view());
      goHome();
      account.sync();
    },
    onDeleted: () => { save.resetProgress(); goHome(); },
  });
  for (const id of ['btn-music', 'btn-pause-music']) on(id, () => toggle('music'));
  for (const id of ['btn-sound', 'btn-pause-sound']) on(id, () => toggle('sound'));
}

const PRIMARY = { home: 'btn-play', pause: 'btn-resume', win: 'btn-next', lose: 'btn-retry', shop: 'btn-shop-back', lang: 'btn-lang-back', settings: 'btn-settings-back', gift: 'btn-gift-ok' };
function onPrimary() {
  if (screen === 'levels') { startLevel(save.data.unlocked); return; }
  ui.el(PRIMARY[screen])?.click();
}
function onPauseKey() {
  if (screen === 'game') setPaused(true);
  else if (screen === 'pause') setPaused(false);
  else if (screen === 'shop' || screen === 'levels' || screen === 'lang' || screen === 'settings') goHome();
  else if (screen === 'confirm') setScreen(confirmFrom);
}

function onDrag(dx) {
  if (screen !== 'game' || !run || run.over) return;
  run.targetX = Math.max(-HERO.maxX, Math.min(HERO.maxX, run.targetX + dx));
  dragged += Math.abs(dx);
}

function updateHud() {
  if (!run) return;
  ui.width('#hud-progress > .fill', run.d / run.L.stopD);
  ui.text('hud-level', run.heroLevel);
  ui.width('#hud-xp > .fill', run.xp / HERO.xpNeed(run.heroLevel));
  ui.width('#hud-hp > .fill', run.hp / run.maxHp);
  ui.text('hud-hp-text', Math.ceil(run.hp));
  const meta = Art.WEAPON_META[run.weapon];
  ui.src('hud-weapon', meta?.icon || '');
  ui.text('hud-weapon-name', t('weapon.' + run.weapon));
  ui.cool(run.heat, run.coolT > 0);
  ui.text('hud-coins', save.data.coins + run.coins);
  const b = run.boss;
  const fighting = !!b && (b.state === 'intro' || b.state === 'fight' || b.state === 'dead');
  ui.show('boss-bar', fighting);
  if (fighting) ui.width('#boss-hp > .fill', b.hp / b.maxHp);
}

// Один кусок логики (вызывается и из цикла, и из тестов).
function step(dt) {
  if (screen !== 'game' || !run) return;
  stepRun(run, dt, onResult, onEnd);
  // модификатор уровня - после названия уровня
  if (run.L.def.mods?.length && !run.modSaid && run.t >= 1.6 && !run.over) { run.modSaid = true; ui.toast(modText(run.L.def), 'good', { seconds: 1.6 }); }
  if (tutorialOn && (dragged > 2 || Math.abs(run.x) > 1.2 || run.t > 9)) { tutorialOn = false; ui.show('tutorial', false); }
}

function frame(now) {
  requestAnimationFrame(frame);
  const gap = now - last;
  let dt = gap > 0 ? gap / 1000 : 0;
  last = now;
  fpsFrame(now, gap);
  if (dt > STALL) dt = STEP;
  if (skip) { skip = false; dt = 0; }
  world.watchFps(dt, screen === 'game' && !manual && run.t > 2);
  if (screen === 'game' && !manual) {
    acc += Math.min(MAX_FRAME, dt);
    let n = 0;
    while (acc >= STEP - 1e-6 && n < 16) { step(STEP); acc -= STEP; n++; }
    acc = n === 16 ? 0 : Math.max(0, acc);
  }
  if (screen === 'game') updateHud();
  // гул луча только пока он бьёт: пауза, смерть и выход его глушат
  audio.beam(screen === 'game' && !!run && run.beamOn && !run.over);
  const frozen = screen === 'pause';
  const preview = !frozen && screen !== 'game' && screen !== 'win' && screen !== 'lose';
  world.render(run, frozen ? 0 : Math.min(0.1, dt), preview, manual ? 1 : Math.min(1, acc / STEP));
}

function expose() {
  window.__game = {
    state() {
      const r = run;
      return {
        screen, level, hp: r?.hp ?? 0, maxHp: r?.maxHp ?? 0, heroLevel: r?.heroLevel ?? 1, xp: r?.xp ?? 0,
        weapon: r?.weapon ?? 'stone', x: r?.x ?? 0, z: r ? -r.d : 0,
        progress: r ? Math.min(1, r.d / r.L.stopD) : 0,
        zombiesAlive: r ? r.zombies.length : 0,
        boss: r?.boss && r.boss.state !== 'wait' ? { hp: r.boss.hp, maxHp: r.boss.maxHp, time: r.boss.t, mini: r.boss.mini } : null,
        coins: save.data.coins + (r?.coins ?? 0), era: r?.era ?? 0, over: r?.over ?? null,
        heat: r?.heat ?? 0, cooling: (r?.coolT ?? 0) > 0, beam: !!r?.beamOn,
      };
    },
    start: (n) => { script(); startLevel(n); },
    setPaused,
    manual(on) { script(); manual = !!on; acc = 0; },
    step(dt = STEP) {
      script();
      let left = Math.min(10, Math.max(0, dt));
      while (left > 1e-6) { const h = Math.min(STEP, left); step(h); left -= h; }
      if (screen === 'game') updateHud();
    },
    setTargetX(x) { script(); if (run && Number.isFinite(x)) run.targetX = Math.max(-HERO.maxX, Math.min(HERO.maxX, x)); },
    upcoming: () => (run ? upcoming(run) : []),
    resetSave() { script(); save.reset(); applyLang(); soundButtons(); goHome(); },
    netIdle: () => account.idle(),
    save: () => save.copy(),
    giveCoins(n) {
      script(); // только на этом телефоне: сервер вернёт свой баланс
      save.data.coins = Math.max(0, save.data.coins + (n | 0));
      save.persist();
      ui.text('home-coins', save.data.coins);
      if (screen === 'shop') refreshShop();
    },
    seed: (n) => rng.seed(n),
    audio: { log: audio.log },
    renderInfo: () => ({ ...world.info().render, ...world.info().memory, programs: world.info().programs.length }),
    view: () => world.view(),
  };
}

function boot() {
  save.load();
  account.init({ lang, onChange: accountChanged });
  applyLang();
  applyI18n(); // и экран загрузки уже на нужном языке
  onLang(relabel);
  // даём браузеру показать экран загрузки, прежде чем строить модели
  setTimeout(load, 30);
}

function load() {
  world.init(document.getElementById('game'));
  const canvas = document.getElementById('game');
  canvas.style.touchAction = 'none';
  ui.initFloats();
  initFps(world.info);
  debugPanel = initDebug(ui.el('home-level'), {
    current: () => level, toggleFps, label: () => t('ui.play'),
    play: (n) => { audio.unlock(); startLevel(n, true); },
  });
  bindButtons();
  soundButtons();
  initInput({ onDrag, onPrimary, onPause: onPauseKey, onGesture: (e) => audio.unlock(e) });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { setPaused(true); audio.suspend(); world.watchFps(0, false); }
    else { audio.resume(); if (screen === 'game') requestWake(); account.sync(); }
    last = performance.now();
  });
  // возврат из кэша страницы или из другого приложения без visibilitychange
  for (const type of ['pageshow', 'focus']) addEventListener(type, () => { if (!document.hidden) audio.resume(); });
  addEventListener('popstate', onBack);
  addEventListener('online', () => account.sync());
  addEventListener('storage', (e) => { if (account.isAccountKey(e.key)) accountChanged('state'); });
  // повторы: несданные забеги, ожидание разбана; на главном - раз в минуту
  setInterval(() => {
    if (document.hidden) return;
    const age = Date.now() - account.syncedAt;
    if (account.banned() || account.pending() || account.unacked() ? age > 15000 : screen === 'home' && age > 60000) account.sync();
  }, 5000);
  expose();
  if (account.registered()) save.applyAccount(account.view());
  goHome(); // он же начинает синхронизацию
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();
