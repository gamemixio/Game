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

// Поведение звука iOS в Chromium: свои state и currentTime, resume только из «настоящего» жеста.
const IOS = () => {
  const Real = window.AudioContext;
  const x = window.__ios = { list: [], mode: 'ios', audios: [], notes: 0 };
  window.AudioContext = class extends Real {
    constructor() { super(); this.s = 'suspended'; this.t = null; this.closes = 0; this.audiosBefore = x.audios.length; x.list.push(this); }
    get state() { return this.s; }
    get currentTime() { return this.t ?? performance.now() / 1000; }
    set(s) { if (this.s === s) return; this.s = s; this.onstatechange?.(); }
    resume() {
      if (x.mode === 'first' && this === x.list[0]) return new Promise(() => {});
      if (x.mode === 'reject') return Promise.reject(new Error('NotAllowedError'));
      const active = ['touchend', 'pointerup', 'click', 'keydown'].includes(window.event?.type);
      if (x.mode === 'hang' || (x.mode === 'ios' && !active)) return new Promise(() => {});
      return Promise.resolve().then(() => this.set('running'));
    }
    suspend() { return Promise.resolve().then(() => this.set('suspended')); }
    close() { this.closes++; this.s = 'closed'; return super.close(); }
    createOscillator() { if (this === x.list.at(-1)) x.notes++; return super.createOscillator(); }
  };
  const A = window.Audio;
  window.Audio = function (src) { const a = new A(src); x.audios.push(a); return a; };
};
// WebKit строже: активация - только конец касания, click, клавиша, мышь; иначе контекст пропал навсегда
const WEBKIT = (api) => {
  const Real = window.AudioContext;
  const x = window.__ios = { list: [], audios: [], notes: 0 };
  const active = () => ['touchend', 'click', 'keydown', 'mousedown'].includes(window.event?.type);
  Object.defineProperty(navigator, 'userActivation', { configurable: true, value: api ? { get isActive() { return active(); } } : undefined });
  window.AudioContext = class extends Real {
    constructor() { super(); this.s = 'suspended'; this.doomed = !active(); x.list.push(this); }
    get state() { return this.s; }
    get currentTime() { return this.s === 'running' ? performance.now() / 1000 : 0; }
    resume() {
      if (!active() && this.s !== 'running') this.doomed = true;
      if (this.doomed) return new Promise(() => {});
      return Promise.resolve().then(() => { this.s = 'running'; this.onstatechange?.(); });
    }
    suspend() { return Promise.resolve().then(() => { this.s = 'suspended'; }); }
    close() { this.s = 'closed'; return super.close(); }
    createOscillator() { x.notes++; return super.createOscillator(); }
  };
};
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const SESSION = () => Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { type: 'auto' } });
// WKWebView: свойство есть, но бросает исключение
const BROKEN_SESSION = () => Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { get type() { return 'auto'; }, set type(v) { throw new Error('NotSupportedError'); } } });
const CRIOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const ios = (page) => page.evaluate(() => ({ n: __ios.list.length, state: __ios.list.at(-1)?.state, closed: __ios.list.map((c) => c.closes), notes: __ios.notes }));
// касание пустого места: только touch-события
const toucher = async (page) => {
  const cdp = await page.context().newCDPSession(page);
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ x: 195, y: 300 }] : [] });
  return { start: () => send('touchStart'), end: () => send('touchEnd'), tap: async () => { await send('touchStart'); await send('touchEnd'); await page.waitForTimeout(150); } };
};
const hide = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

module.exports = [
  ['iOS: начало касания не включает звук, конец включает; прерывание, пересоздание, pageshow', async ({ open }) => {
    const { page, errors } = await open({ init: IOS, ctx: { userAgent: IPHONE } });
    const t = await toucher(page);
    await t.start(); await page.waitForTimeout(700);
    assert.strictEqual((await ios(page)).n, 0, 'в начале касания контекст не создаётся');
    await t.end(); await page.waitForTimeout(200);
    assert.deepStrictEqual([(await ios(page)).n, (await ios(page)).state], [1, 'running']);
    // звонок: interrupted, жест оживляет тот же контекст
    const set = (s) => page.evaluate((s) => __ios.list.at(-1).set(s), s);
    await set('interrupted'); await t.tap();
    assert.deepStrictEqual([(await ios(page)).n, (await ios(page)).state], [1, 'running']);
    // resume отклонён, потом завис: без ошибок; следующий жест пробует снова и пересоздаёт
    for (const mode of ['reject', 'hang']) {
      await page.waitForTimeout(300);
      const before = (await ios(page)).n;
      await page.evaluate((m) => { __ios.mode = m; }, mode);
      await set('interrupted'); await t.tap();
      assert.strictEqual((await ios(page)).state, 'interrupted');
      await page.evaluate(() => { __ios.mode = 'ios'; });
      await page.waitForTimeout(600); await t.tap();
      const r = await ios(page);
      assert.deepStrictEqual([r.n, r.state], [before + 1, 'running'], mode);
      assert.deepStrictEqual(r.closed, r.closed.map((_, i) => (i < r.n - 1 ? 1 : 0)), 'старые закрыты');
    }
    // «идёт», а время стоит
    await page.waitForTimeout(600);
    await page.evaluate(() => { const c = __ios.list.at(-1); c.t = c.currentTime; });
    const stuck = (await ios(page)).n;
    await t.tap(); assert.strictEqual((await ios(page)).n, stuck, 'сразу не пересоздаём');
    await page.waitForTimeout(2300); await t.tap();
    let r = await ios(page);
    assert.deepStrictEqual([r.n, r.state], [stuck + 1, 'running']);
    await page.waitForTimeout(800);
    assert((await ios(page)).notes > r.notes, 'музыка продолжается');
    await page.waitForTimeout(2500); await t.tap();
    assert.strictEqual((await ios(page)).n, stuck + 1, 'исправный не трогаем');
    // возврат без жеста, где это разрешено
    await page.evaluate(() => { __ios.mode = 'ok'; });
    for (const type of ['pageshow', 'focus']) {
      await page.evaluate(() => { const c = __ios.list.at(-1); c.s = 'interrupted'; });
      await page.evaluate((type) => dispatchEvent(type === 'pageshow' ? new PageTransitionEvent(type, { persisted: true }) : new Event(type)), type);
      await page.waitForTimeout(100);
      assert.strictEqual((await ios(page)).state, 'running', type);
    }
    // сворачивание: тишина; быстрый возврат не перегоняется усыплением
    await hide(page, true); await page.waitForTimeout(200);
    assert.strictEqual((await ios(page)).state, 'suspended');
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    assert.strictEqual((await ios(page)).state, 'suspended');
    await hide(page, false); await page.waitForTimeout(100);
    await page.evaluate(() => import('./js/game/audio.js').then((A) => { A.suspend(); A.resume(); }));
    await page.waitForTimeout(100);
    assert.strictEqual((await ios(page)).state, 'running');
    assert.deepStrictEqual(errors, []);
  }],
  ['WebKit: контекст, начатый вне активации, молчит навсегда - игра звучит с первого касания', async ({ open }) => {
    // pointerup здесь не активация; с userActivation и без него
    for (const api of [true, false]) {
      const { page, errors } = await open({ init: `(${WEBKIT})(${api});`, ctx: { userAgent: CRIOS } });
      const t = await toucher(page);
      // проверка самой подделки: созданный вне жеста не оживает и в жесте
      assert.strictEqual(await page.evaluate(() => { const c = new AudioContext(); __ios.list.pop(); return c.doomed; }), true);
      await t.tap(); await page.waitForTimeout(500);
      const r = await ios(page);
      assert.deepStrictEqual([r.n, r.state], [1, 'running'], 'userActivation ' + api);
      assert(r.notes > 0, 'музыка идёт');
      assert.deepStrictEqual(errors, []);
    }
  }],
  ['контекст не пошёл к click того же касания - заменяется сразу', async ({ open }) => {
    const { page } = await open({ init: IOS, ctx: { userAgent: CRIOS } });
    await page.evaluate(() => { __ios.mode = 'first'; });
    const t = await toucher(page);
    await t.tap(); // одно касание: touchend создал, click заменил
    const r = await ios(page);
    assert.deepStrictEqual([r.n, r.state, r.closed], [2, 'running', [1, 0]]);
  }],
  ['iOS без audioSession: тихий <audio> по жесту, пауза при сворачивании и выключенном звуке', async ({ open }) => {
    const { page, errors } = await open({ init: IOS, ctx: { userAgent: IPHONE } });
    assert.strictEqual(await page.evaluate(() => __ios.audios.length), 0, 'до жеста ничего');
    const t = await toucher(page);
    await t.tap(); await page.waitForTimeout(400);
    const el = () => page.evaluate(() => __ios.audios.map((a) => [a.paused, a.loop, a.duration, a.src.startsWith('blob:')]));
    assert.deepStrictEqual(await el(), [[false, true, 0.5, true]]);
    const paused = async (want, why) => { await page.waitForTimeout(200); assert.strictEqual((await el())[0][0], want, why); };
    await page.click('#btn-music'); await paused(false, 'звуки ещё включены');
    await page.click('#btn-sound'); await paused(true, 'всё выключено');
    await t.tap(); await paused(true, 'жест не включает');
    await page.click('#btn-music'); await paused(false, 'музыка включена');
    await hide(page, true); await paused(true, 'свёрнуто');
    await hide(page, false); await paused(false, 'вернулись');
    assert.strictEqual((await el()).length, 1);
    assert.deepStrictEqual(errors, []);
  }],
  ['audioSession: playback при включённом звуке, ambient при выключенном; лишних <audio> нет', async ({ open }) => {
    const { page } = await open({ init: `(${IOS})(); (${SESSION})();`.replace(/^/, ''), ctx: { userAgent: IPHONE } });
    const type = () => page.evaluate(() => navigator.audioSession.type);
    await page.click('#btn-music'); assert.strictEqual(await type(), 'playback');
    await page.click('#btn-sound'); assert.strictEqual(await type(), 'ambient');
    await page.click('#btn-music'); assert.strictEqual(await type(), 'playback');
    assert.strictEqual(await page.evaluate(() => __ios.audios.length), 0);
  }],
  ['iOS Chrome: не оживает после двух пересозданий - тихий <audio> до нового контекста', async ({ open }) => {
    const { page, errors } = await open({ init: `(${IOS})(); (${SESSION})();`, ctx: { userAgent: CRIOS } });
    const t = await toucher(page);
    await page.evaluate(() => { __ios.mode = 'hang'; });
    for (let i = 0; i < 3; i++) { await t.tap(); await page.waitForTimeout(500); }
    const before = await page.evaluate(() => __ios.list.map((c) => c.audiosBefore));
    assert.deepStrictEqual(before.slice(0, 2), [0, 0]);
    assert(before.length > 2 && before.slice(2).every((n) => n === 1), before.join());
    assert.strictEqual(await page.evaluate(() => __ios.audios[0].paused), false);
    await page.evaluate(() => { __ios.mode = 'ios'; });
    await t.tap(); await page.waitForTimeout(300);
    assert.strictEqual((await ios(page)).state, 'running');
    assert.deepStrictEqual(errors, []);
  }],
  ['iOS Chrome: audioSession бросает исключение - запасной <audio>; диагностика в отладочной панели', async ({ open }) => {
    const { page, errors, fake } = await open({ init: `(${IOS})(); (${BROKEN_SESSION})();`, ctx: { userAgent: CRIOS } });
    const t = await toucher(page);
    await t.tap(); await page.waitForTimeout(400);
    assert.deepStrictEqual([(await ios(page)).state, await page.evaluate(() => __ios.audios.map((a) => a.paused))], ['running', [false]]);
    await page.setViewportSize({ width: 320, height: 568 });
    for (let i = 0; i < 5; i++) await page.locator('#home-level').dispatchEvent('pointerdown');
    await page.mouse.click(1, 1); // обычный жест
    await page.waitForTimeout(700);
    const text = await page.textContent('#debug-audio');
    for (const part of ['Chrome ios', 'ctx running', 'clock runs', ' Hz', 'created 1', 'html playing', 'music on', 'sound on', 'error session: Error NotSupportedError']) assert(text.includes(part), part + ' <- ' + text);
    const calls = fake.calls.length;
    await page.click('#debug-web'); await page.click('#debug-html'); await page.waitForTimeout(700);
    assert.strictEqual(await page.evaluate(() => __ios.audios.length), 2);
    assert.strictEqual(fake.calls.length, calls, 'диагностика никуда не уходит');
    const fits = await page.$$eval('#debug button', (all) => all.every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
    assert(fits, 'панель не помещается на 320x568');
    assert.deepStrictEqual(errors, []);
  }],
  ['Android и ПК: новых <audio> нет', async ({ open }) => {
    for (const userAgent of [undefined, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130']) {
      const { page, errors } = await open({ init: IOS, ctx: userAgent ? { userAgent } : {} });
      await page.click('#btn-levels'); await page.click('#btn-levels-back'); await page.keyboard.press('KeyA');
      assert.deepStrictEqual(await page.evaluate(() => [__ios.audios.length, document.querySelectorAll('audio').length, __ios.list.at(-1).state]), [0, 0, 'running']);
      assert.deepStrictEqual(errors, []);
    }
  }],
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
