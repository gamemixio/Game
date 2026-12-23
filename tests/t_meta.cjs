const assert = require('assert');
const { touch } = require('./helpers.cjs');
const base = (o = {}) => ({ coins: 0, unlocked: 1, stars: [0, 0, 0, 0, 0, 0], upgrades: { damage: 0, health: 0, rate: 0, magnet: 0 }, music: true, sound: true, ...o });
const scr = (p) => p.evaluate(() => __game.state().screen);
const winL = (page, level) => page.evaluate((level) => __bot.run({ level, policy: 'smart', side: 'sign', seed: 3 }), level);
const MAXUP = { damage: 10, health: 10, rate: 8, magnet: 5 };

module.exports = [
  ['звёзды по остатку здоровья, монеты без двойного начисления, открытие уровня, сохранение', async ({ open }) => {
    const { page } = await open();
    await page.evaluate(() => __game.resetSave());
    const r = await winL(page, 1);
    assert.strictEqual(r.screen, 'win');
    const got = Number(await page.textContent('#win-coins'));
    let s = await page.evaluate(() => __game.save());
    const stars = 1 + (r.hp / r.maxHp >= 0.34) + (r.hp / r.maxHp >= 0.67);
    assert.strictEqual(s.coins, got); assert.strictEqual(s.stars[0], stars); assert.strictEqual(s.unlocked, 2);
    await page.waitForTimeout(1700);
    assert.strictEqual(await page.locator('#win-stars .star.on').count(), stars);
    await page.click('#btn-win-home');
    assert.strictEqual((await page.evaluate(() => __game.save())).coins, got);
    assert.strictEqual(await page.textContent('#home-coins'), String(got));
    await page.reload(); await page.waitForFunction(() => window.__game?.state().screen === 'home');
    s = await page.evaluate(() => __game.save());
    assert(s.coins === got && s.unlocked === 2 && s.stars[0] === stars);
  }],
  ['после 6-го уровня: «ЧЕМПИОН», открывается бесконечный режим, ДАЛЬШЕ ведёт на 7-й', async ({ open }) => {
    const { page } = await open({ save: base({ unlocked: 6, upgrades: MAXUP }) });
    assert.strictEqual((await winL(page, 6)).screen, 'win');
    assert.strictEqual(await page.textContent('#win-title'), 'ТЫ ЧЕМПИОН!');
    assert.strictEqual(await page.textContent('#win-note'), 'ОТКРЫТ БЕСКОНЕЧНЫЙ РЕЖИМ!');
    await page.click('#btn-next');
    assert.deepStrictEqual(await page.evaluate(() => [__game.state().screen, __game.state().level, __game.save().unlocked]), ['game', 7, 7]);
  }],
  ['финальная победа: тост не закрывает звёзды', async ({ open }) => {
    const { page } = await open({ save: base({ unlocked: 6, upgrades: MAXUP }) });
    await winL(page, 6);
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const t = document.getElementById('toast'), range = document.createRange();
      range.selectNodeContents(t);
      const a = range.getBoundingClientRect(), b = document.getElementById('win-stars').getBoundingClientRect();
      return { visible: Number(getComputedStyle(t).opacity) > 0.5, overlap: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) };
    });
    assert(!r.visible || r.overlap <= 0, `тост поверх звёзд на ${Math.round(r.overlap)} px`);
  }],
  ['победа не теряется, если нажать паузу и «Домой» во время добивания босса', async ({ open }) => {
    const { page } = await open();
    await page.evaluate(() => __bot.run({ level: 1, policy: 'smart', side: 'sign', seed: 3, until: (s) => s.over === 'win' }));
    assert.strictEqual(await page.evaluate(() => __game.state().over), 'win');
    await page.click('#btn-pause', { force: true });
    if (await scr(page) === 'pause') await page.click('#btn-pause-home');
    else await page.evaluate(() => __game.step(8));
    const s = await page.evaluate(() => __game.save());
    assert(s.unlocked === 2 && s.stars[0] > 0, `босс побеждён, а unlocked=${s.unlocked}, stars=${s.stars[0]}`);
  }],
  ['закрытые уровни не запускаются', async ({ open }) => {
    const { page } = await open();
    await page.click('#btn-levels');
    await page.click('.level-card[data-level="3"]', { force: true });
    assert.strictEqual(await scr(page), 'levels');
    assert((await page.evaluate(() => window.__snd)).includes('deny'));
    await page.click('.level-card[data-level="1"]');
    assert.strictEqual(await scr(page), 'game');
  }],
  ['магазин: без денег не купить, эффект применяется, максимум', async ({ open }) => {
    const { page } = await open();
    await page.click('#btn-shop');
    await page.click('.shop-item[data-upgrade=health]');
    let s = await page.evaluate(() => __game.save());
    assert(s.upgrades.health === 0 && s.coins === 0);
    await page.evaluate(() => __game.giveCoins(40));
    await page.click('.shop-item[data-upgrade=health]');
    await page.evaluate(() => __game.netIdle());
    s = await page.evaluate(() => __game.save());
    assert(s.upgrades.health === 1 && s.coins === 0, JSON.stringify(s));
    await page.click('#btn-shop-back'); await page.click('#btn-play');
    assert.strictEqual(await page.evaluate(() => __game.state().maxHp), 114);
    await page.evaluate(() => { __game.setPaused(true); }); await page.click('#btn-pause-home');
    await page.evaluate(() => __game.giveCoins(1e6)); await page.click('#btn-shop');
    for (const k of ['damage', 'health', 'rate', 'magnet']) for (let i = 0; i < 14; i++) await page.evaluate(async (k) => { document.querySelector(`.shop-item[data-upgrade=${k}]`).click(); await __game.netIdle(); }, k);
    s = await page.evaluate(() => __game.save());
    assert.deepStrictEqual(s.upgrades, MAXUP);
    assert.strictEqual(await page.locator('.shop-item.maxed').count(), 4);
    const coins = s.coins;
    await page.click('.shop-item[data-upgrade=damage]');
    assert.strictEqual((await page.evaluate(() => __game.save())).coins, coins);
    const eff = await page.evaluate(async () => {
      const C = await import('./js/game/combat.js'), P = await import('./js/game/player.js');
      const r = { weapon: 'stone', heroLevel: 1, dmgMult: 1, rateMult: 1 };
      return [C.weaponDamage(r), C.weaponRate(r), P.magnetRadius()];
    });
    assert(eff[0] > 21 && eff[1] > 3.3 && eff[2] > 3.7, String(eff));
  }],
  ['битое сохранение не ломает игру и приводится к допустимым значениям', async ({ open }) => {
    for (const bad of ['{{{', 'null', '[]', '"x"', '42', '{"coins":"много","unlocked":99,"stars":"abc","upgrades":{"damage":999,"health":-3}}', '{"coins":-5,"unlocked":-1,"stars":[9,null,"2"],"upgrades":null}']) {
      const s = await open({ save: bad });
      const d = await s.page.evaluate(() => __game.save());
      assert(d.coins >= 0 && d.unlocked >= 1 && d.unlocked <= 6 && d.stars.length === 6 && d.stars.every((v) => v >= 0 && v <= 3) && d.upgrades.damage <= 10 && d.upgrades.health >= 0, bad);
      await s.page.click('#btn-play');
      assert.strictEqual(await scr(s.page), 'game');
      assert.deepStrictEqual(s.errors, []);
      await s.close();
    }
  }],
  ['localStorage недоступен (исключение при обращении) — игра работает', async ({ open }) => {
    const { page, fake } = await open({ account: false, init: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }) });
    // аккаунт живёт в памяти, пока страница открыта
    await page.fill('#nick-input', 'Приватный'); await page.click('#nick-submit');
    await page.waitForFunction(() => __game.state().screen === 'home');
    await page.evaluate(() => __game.netIdle());
    fake.players.values().next().value.coins = 100;
    await page.evaluate(() => __game.giveCoins(100));
    await page.click('#btn-shop');
    await page.click('.shop-item[data-upgrade=damage]');
    await page.evaluate(() => __game.netIdle());
    assert.strictEqual((await page.evaluate(() => __game.save())).upgrades.damage, 1);
    await page.click('#btn-shop-back'); await page.click('#btn-play');
    assert.strictEqual(await scr(page), 'game');
  }],
  ['сворачивание: автопауза, герой стоит, возврат остаётся на паузе, «Дальше» продолжает', async ({ open }) => {
    const { page } = await open();
    await page.click('#btn-play'); await page.waitForTimeout(800);
    const vis = (h) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await vis(true);
    const z = await page.evaluate(() => __game.state().z);
    await page.waitForTimeout(1200); await vis(false);
    assert.strictEqual(await scr(page), 'pause');
    assert.strictEqual(await page.evaluate(() => __game.state().z), z);
    await page.click('#btn-resume'); await page.waitForTimeout(600);
    const z2 = await page.evaluate(() => __game.state().z);
    assert(z2 < z && z - z2 < 8, `без скачка: ${z} -> ${z2}`);
  }],
  ['после паузы на уровне 1 подсказка «Веди пальцем» возвращается, пока игрок не повёл', async ({ open }) => {
    const { page } = await open();
    await page.evaluate(() => __game.manual(true));
    await page.click('#btn-play');
    assert(await page.locator('#tutorial').isVisible());
    await page.click('#btn-pause'); await page.click('#btn-resume');
    await page.evaluate(() => __game.step(0.5));
    assert(await page.locator('#tutorial').isVisible(), 'подсказка пропала после паузы');
  }],
  ['быстрые двойные нажатия по кнопкам не ломают состояние', async ({ open }) => {
    const { page } = await open();
    const t = await touch(page);
    for (const sel of ['#btn-play', '#btn-pause']) { await t.tap(sel); }
    assert.strictEqual(await scr(page), 'pause');
    await page.evaluate(() => { const b = document.querySelector('#btn-resume'); b.click(); b.click(); });
    assert.strictEqual(await scr(page), 'game');
    await page.evaluate(() => { const b = document.querySelector('#btn-pause'); b.click(); b.click(); });
    await page.evaluate(() => { const b = document.querySelector('#btn-pause-retry'); b.click(); b.click(); });
    assert.strictEqual(await scr(page), 'game');
    await page.evaluate(() => __bot.run({ level: 1, policy: 'smart', side: 'sign', seed: 3 }));
    const nb = await page.locator('#btn-next').boundingBox();
    for (let i = 0; i < 2; i++) { await t.start([nb.x + nb.width / 2, nb.y + nb.height / 2]); await t.end(); }
    assert.deepStrictEqual(await page.evaluate(() => [__game.state().screen, __game.state().level, __game.save().unlocked]), ['game', 2, 2]);
  }],
  ['двойной тап по «Домой» не открывает случайно другой экран', async ({ open }) => {
    const { page } = await open();
    const t = await touch(page);
    const twice = async (sel) => { const b = await page.locator(sel).boundingBox(); for (let i = 0; i < 2; i++) { await t.start([b.x + b.width / 2, b.y + b.height / 2]); await t.end(); await page.waitForTimeout(60); } };
    const bad = [];
    for (const [w, h] of [[390, 844], [320, 568]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.click('#btn-play'); await page.click('#btn-pause');
      await twice('#btn-pause-home');
      if (await scr(page) !== 'home') bad.push(`${w}x${h}: пауза→Домой×2 открыла «${await scr(page)}»`);
      await page.evaluate(() => __game.resetSave());
    }
    assert.deepStrictEqual(bad, []);
  }],
  ['второй палец (ладонь) не отбирает управление у первого', async ({ open }) => {
    const { page } = await open();
    await page.evaluate(() => __game.manual(true));
    await page.click('#btn-play');
    const r = await page.evaluate(() => {
      const c = document.getElementById('game');
      const ev = (type, pointerId, clientX) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, clientX, clientY: 600, pointerType: 'touch' }));
      const x = () => { __game.step(0.5); return __game.state().x; };
      ev('pointerdown', 1, 150); ev('pointermove', 1, 180); const one = x();
      ev('pointerdown', 2, 340); ev('pointermove', 1, 230); const two = x();   // ладонь легла на экран
      ev('pointerup', 2, 340); ev('pointermove', 1, 280); const after = x();   // и убрана
      return { one, two, after };
    });
    assert(r.two > r.one + 0.5 && r.after > r.two + 0.5, 'x после каждого ведения первым пальцем: ' + JSON.stringify(r));
  }],
  ['жест за край экрана и touchcancel: герой не выходит за дорогу, управление восстанавливается', async ({ open }) => {
    const { page } = await open();
    const t = await touch(page);
    await page.evaluate(() => __game.manual(true));
    await page.click('#btn-play');
    await t.start([195, 600]); await t.move([2000, 600]);
    let x = await page.evaluate(() => { __game.step(1); return __game.state().x; });
    assert(Math.abs(x - 3.9) < 0.01, 'x=' + x);
    await t.cancel();
    await t.start([195, 600]); await t.move([100, 600]); await t.move([-500, -500]); await t.end();
    x = await page.evaluate(() => { __game.step(1); return __game.state().x; });
    assert(x >= -3.9 && x < 3, 'x=' + x);
  }],
];
