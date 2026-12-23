const assert = require('assert');
// Ответвляем всё, что идёт в динамик, в записывающий узел.
const TAP = () => {
  const orig = AudioNode.prototype.connect;
  window.__a = { peak: 0, sum: 0, n: 0, clip: 0, ctx: null, freqs: [] };
  AudioNode.prototype.connect = function (dst, ...r) {
    if (dst === this.context.destination && !(this.context instanceof OfflineAudioContext)) {
      const sp = this.context.createScriptProcessor(2048, 1, 1);
      sp.onaudioprocess = (e) => { const a = window.__a; for (const v of e.inputBuffer.getChannelData(0)) { const m = Math.abs(v); if (m > a.peak) a.peak = m; if (m >= 0.999) a.clip++; a.sum += v * v; a.n++; } };
      orig.call(this, sp); orig.call(sp, dst); window.__a.ctx = this.context;
    }
    return orig.call(this, dst, ...r);
  };
  const co = BaseAudioContext.prototype.createOscillator;
  BaseAudioContext.prototype.createOscillator = function () {
    const o = co.call(this), set = o.frequency.setValueAtTime.bind(o.frequency);
    o.frequency.setValueAtTime = (v, t) => { window.__a.freqs.push(o.type + ':' + Math.round(v)); return set(v, t); };
    return o;
  };
};
const measure = (page, ms) => page.evaluate(async (ms) => {
  const a = window.__a; a.peak = 0; a.sum = 0; a.n = 0; a.clip = 0;
  await new Promise((r) => setTimeout(r, ms));
  return { peak: a.peak, rms: Math.sqrt(a.sum / (a.n || 1)), clip: a.clip, n: a.n, state: a.ctx?.state };
}, ms);
const SFX = 'shot_stone shot_spear shot_bow shot_crossbow shot_boomerang shot_shotgun shot_freezer shot_lightning shot_mortar shot_laser freeze boom hit pop orb coin heart bad_orb gate_good gate_bad weapon levelup era hurt fork boss_appear warn slam enrage boss_die star buy deny click'.split(' ');

// Тот же audio.js (свежая копия на каждый замер), но часы и звуковая карта - поддельные.
async function renderOffline(all) {
  const Real = window.AudioContext, interval = window.setInterval, random = Math.random;
  let seed = 1, serial = 0;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const render = async (names, music) => {
    const ctx = new OfflineAudioContext(1, 44100 * 13, 44100);
    let now = 10, schedule = null;
    Object.defineProperty(ctx, 'state', { get: () => 'running' });
    Object.defineProperty(ctx, 'currentTime', { get: () => now });
    window.AudioContext = function () { return ctx; };
    window.setInterval = (fn) => { schedule = fn; return 0; };
    const A = await import('./js/game/audio.js?offline=' + ++serial);
    A.unlock();
    names.forEach((n) => A.play(n));
    if (music) { A.playMusic('boss'); for (; now < 11.5; now += 0.03) schedule(); }
    const data = (await ctx.startRendering()).getChannelData(0);
    let peak = 0, clip = 0;
    for (const v of data) { const m = Math.abs(v); if (m > peak) peak = m; if (m >= 0.999) clip++; }
    return { peak, clip };
  };
  try {
    const res = {};
    for (const n of all) res[n] = (await render([n])).peak;
    return { res, worst: await render(all, true) };
  } finally {
    window.AudioContext = Real; window.setInterval = interval; Math.random = random;
  }
}

module.exports = [
  ['в логе есть звук на каждое событие игры', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(() => {
      const all = new Set();
      const add = () => window.__snd.forEach((s) => all.add(s));
      for (let level = 1; level <= 6; level++) for (const policy of ['smart', 'worst']) { __bot.run({ level, policy, side: 'sign', seed: 5 + level }); add(); }
      return [...all];
    });
    await page.evaluate(() => { window.__snd.length = 0; return __game.resetSave(); });
    await page.click('#btn-shop'); await page.click('.shop-item[data-upgrade=damage]');
    await page.evaluate(() => __game.giveCoins(100)); await page.click('.shop-item[data-upgrade=damage]');
    const ui = await page.evaluate(() => { document.querySelector('#btn-shop-back').click(); return [...window.__snd]; });
    await page.evaluate(() => { __bot.run({ level: 1, policy: 'smart', side: 'sign', seed: 3 }); });
    await page.waitForTimeout(1700);
    const extra = await page.evaluate(() => window.__snd);
    const got = new Set([...r, ...ui, ...extra]);
    // оружейные выстрелы зависят от подобранного оружия
    const want = SFX.filter((s) => !s.startsWith('shot_') && s !== 'freeze').concat(['music:menu', 'music:run', 'music:boss', 'music:win', 'music:lose']);
    assert.deepStrictEqual(want.filter((s) => !got.has(s)), []);
  }],
  ['звук реально слышен: музыка и каждый эффект ненулевые, без клиппинга', async ({ open }) => {
    const { page } = await open({ init: TAP });
    await page.click('#btn-levels'); await page.click('#btn-levels-back');
    const m = await measure(page, 2500);
    assert.strictEqual(m.state, 'running');
    assert(m.n > 20000 && m.rms > 0.005 && m.peak < 0.99 && !m.clip, 'музыка ' + JSON.stringify(m));
    await page.evaluate(() => { __game.setPaused(false); document.querySelector('#btn-music').click(); });
    await page.waitForTimeout(1500);
    const quiet = await measure(page, 500);
    assert(quiet.peak < 0.005, 'после выключения музыки тихо ' + quiet.peak);
    // эффекты считаются в OfflineAudioContext: результат не зависит от нагрузки машины
    const { res, worst } = await page.evaluate(renderOffline, SFX);
    const silent = Object.entries(res).filter(([, p]) => p < 0.01).map(([n]) => n);
    const loud = Object.entries(res).filter(([, p]) => p >= 0.99).map(([n]) => n);
    assert.deepStrictEqual([silent, loud], [[], []]);
    assert(!worst.clip && worst.peak < 0.999 && worst.peak > 0.01, 'всё сразу ' + JSON.stringify(worst));
    return `музыка rms=${m.rms.toFixed(3)} peak=${m.peak.toFixed(2)}; всё сразу peak=${worst.peak.toFixed(2)}`;
  }],
  ['раздельные выключатели: музыка и звуки, состояние сохраняется', async ({ open }) => {
    const { page } = await open({ init: TAP });
    await page.click('#btn-music');
    assert(await page.locator('#btn-music.off').count());
    await page.waitForTimeout(1200);
    assert((await measure(page, 800)).peak < 0.005, 'музыка выключена');
    await page.evaluate(() => import('./js/game/audio.js').then((A) => A.play('coin')));
    assert((await measure(page, 500)).peak > 0.01, 'звуки при этом есть');
    await page.click('#btn-music'); await page.click('#btn-sound');
    await page.waitForTimeout(1500);
    assert((await measure(page, 1500)).peak > 0.01, 'музыка без звуков есть');
    await page.click('#btn-music'); await page.waitForTimeout(1500);
    await page.evaluate(() => import('./js/game/audio.js').then((A) => { window.__snd.length = 0; A.play('coin'); }));
    assert((await measure(page, 500)).peak < 0.005, 'всё выключено');
    assert.deepStrictEqual(await page.evaluate(() => window.__snd), ['coin'], 'лог заполняется при выключенном звуке');
    await page.reload(); await page.waitForFunction(() => window.__game?.state().screen === 'home');
    assert.strictEqual(await page.locator('#btn-music.off, #btn-sound.off').count(), 2);
  }],
  ['музыка меняется на бой с боссом; при сворачивании звук замолкает', async ({ open }) => {
    const { page } = await open({ init: TAP });
    const sample = async () => { await page.evaluate(() => { window.__a.freqs.length = 0; }); await page.waitForTimeout(3000); return page.evaluate(() => [...new Set(window.__a.freqs)].sort()); };
    await page.click('#btn-play');
    await page.evaluate(() => __game.manual(true));
    const runNotes = await sample();
    await page.evaluate(() => __bot.run({ level: 1, policy: 'smart', side: 'sign', seed: 3, until: (s) => !!s.boss }));
    await page.waitForTimeout(300);
    const bossNotes = await sample();
    assert(runNotes.length > 5 && bossNotes.length > 5);
    assert(bossNotes.filter((n) => !runNotes.includes(n)).length >= 3, 'ноты боя отличаются');
    assert(bossNotes.some((n) => n === 'triangle:82'), 'тема босса: бас E2');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(300);
    assert.strictEqual(await page.evaluate(() => window.__a.ctx.state), 'suspended');
  }],
  ['первое касание на телефоне включает звук (без клика мышью)', async ({ open }) => {
    const { page } = await open({ init: TAP });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 300 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(1500);
    assert.strictEqual(await page.evaluate(() => window.__a.ctx?.state), 'running');
  }],
];
