// Ники и подключение к серверу. Сервер здесь - заглушка (fake-server.cjs).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ROOT, open: rawOpen, SERVER } = require('./helpers.cjs');

const V8 = { coins: 900, unlocked: 5, stars: [3, 3, 2, 1, 0, 0], upgrades: { damage: 4, health: 2, rate: 1, magnet: 0 },
  music: false, sound: true, lang: 'de', seen: ['boomerang'], runSeed: 77 };
const MAXUP = { damage: 10, health: 10, rate: 8, magnet: 5 };

const state = (p) => p.evaluate(() => __game.state().screen);
const until = (p, screen) => p.waitForFunction((s) => window.__game?.state().screen === s, screen, { timeout: 60000 });
const idle = (p) => p.evaluate(() => __game.netIdle());
const local = (p, key) => p.evaluate((k) => JSON.parse(localStorage.getItem('levelupper.' + k)), key);
const text = (p, sel) => p.textContent(sel);
// возврат в приложение - один из поводов синхронизироваться
const resume = async (p) => { await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await idle(p); };
const online = async (p) => { await p.evaluate(() => dispatchEvent(new Event('online'))); await idle(p); };
const win = (p, level = 1) => p.evaluate((level) => __bot.run({ level, policy: 'smart', side: 'sign', seed: 3 }), level);
const names = (fake) => fake.calls.map((c) => c.name);
async function typeNick(p, nick) {
  await p.fill('#nick-input', nick);
  await p.click('#nick-submit');
}

module.exports = [
  ['ник: проверка, счётчик, язык, черновик, двойное нажатие, вывод только текстом', async ({ open }) => {
    const { page, fake } = await open({ account: false });
    for (const [nick, error] of [['', 'nick.empty'], ['    ', 'nick.empty'], ['\u200b\u2800\u3164', 'nick.empty'], ['\u0e49', 'nick.empty'], ['x'.repeat(21), 'nick.long'], ['👨‍👩‍👧‍👦'.repeat(21), 'nick.long']]) {
      await typeNick(page, nick);
      const want = await page.evaluate((k) => import('./js/i18n/index.js').then((m) => m.t(k)), error);
      assert.strictEqual(await text(page, '#nick-error'), want, JSON.stringify(nick));
    }
    assert.strictEqual(fake.calls.length, 0, 'плохой ник ушёл на сервер');
    await page.fill('#nick-input', '👨‍👩‍👧‍👦🇩🇪é1️⃣');
    assert.strictEqual(await text(page, '#nick-count'), '4/20');
    const fallback = await page.evaluate(async () => {
      const { length } = await import('./js/game/nick.js');
      const S = Intl.Segmenter; Intl.Segmenter = undefined;
      const n = ['👨‍👩‍👧‍👦🇩🇪é1️⃣', '👍🏽', 'я'.repeat(20), 'e\u0301'].map(length);
      Intl.Segmenter = S; return n;
    });
    assert.deepStrictEqual(fallback, [4, 1, 20, 1]);
    const css = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('nick-input')); return [parseFloat(s.fontSize), s.userSelect]; });
    assert(css[0] >= 16 && css[1] === 'text', String(css));
    // клавиши в поле печатают, а не управляют игрой
    await page.fill('#nick-input', ''); await page.type('#nick-input', 'a d p');
    assert.strictEqual(await page.inputValue('#nick-input'), 'a d p');
    await page.click('#btn-nick-lang'); await page.click('.lang-item[data-lang=de]'); await page.click('#btn-lang-back');
    assert.strictEqual(await state(page), 'nick');
    assert.strictEqual(await page.inputValue('#nick-input'), 'a d p');
    assert((await page.getAttribute('#screen-nick .privacy-link', 'href')).endsWith('privacy.html?lang=de'));
    await page.reload(); await until(page, 'nick');
    assert.strictEqual(await page.inputValue('#nick-input'), 'a d p', 'черновик пропал');
    fake.delay = 300;
    const nick = '<img src=x onerror=p()>';
    await page.fill('#nick-input', nick.slice(0, 20));
    await page.evaluate(() => { const b = document.getElementById('nick-submit'); b.click(); b.click(); document.getElementById('nick-form').requestSubmit(); });
    await until(page, 'home'); await idle(page);
    assert.strictEqual(fake.players.size, 1); assert.strictEqual(fake.count('signup'), 1); assert.strictEqual(fake.count('register_player'), 1);
    await page.click('#btn-profile');
    assert.strictEqual(await text(page, '#profile-nick'), nick.slice(0, 20));
    assert.strictEqual(await page.locator('#profile-nick img').count(), 0);
    assert.strictEqual(await page.locator('bdi#profile-nick').count(), 1);
    assert.strictEqual(await text(page, '#profile-code'), 'ABC234');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.click('#btn-copy');
    assert.strictEqual(await page.evaluate(() => navigator.clipboard.readText()), 'ABC234');
    assert.strictEqual(fake.players.values().next().value.lang, 'de');
  }],

  ['обновление с v8: прогресс цел до успешной регистрации, сбои не плодят игроков, потом всё с нуля', async ({ open }) => {
    const { page, fake } = await open({ account: false, save: V8, netErrors: true });
    const kept = async (why) => {
      const s = await local(page, 'save.v1');
      assert.deepStrictEqual([s.coins, s.unlocked, s.upgrades.damage], [900, 5, 4], why);
      assert.strictEqual(await state(page), 'nick', why);
      assert.strictEqual(await page.inputValue('#nick-input'), 'Ветеран', why);
    };
    const error = () => text(page, '#nick-error');
    const t = (k) => page.evaluate((k) => import('./js/i18n/index.js').then((m) => m.t(k)), k);
    const attempt = async () => { await page.click('#nick-submit'); await idle(page); };
    await page.fill('#nick-input', 'Ветеран');
    fake.offline = true; await attempt(); await kept('офлайн');
    assert.strictEqual(await error(), await t('net.offline'));
    assert.strictEqual(await text(page, '#nick-label'), await t('net.retry'));
    fake.offline = false;
    fake.faults.push({ name: 'signup', status: 429, body: { error_code: 'over_request_rate_limit' } }); await attempt(); await kept('429');
    assert.strictEqual(await error(), await t('net.limit'));
    fake.faults.push({ name: 'register_player', status: 503 }); await attempt(); await kept('503');
    assert.strictEqual(await error(), await t('net.server'));
    fake.faults.push({ name: 'register_player', drop: true }); await attempt(); await kept('ответ потерян');
    assert.strictEqual(fake.players.size, 1);
    await attempt(); await until(page, 'home'); await idle(page);
    assert.strictEqual(fake.players.size, 1, 'повтор создал второго игрока');
    assert.strictEqual(fake.count('signup'), 2, 'вход заведён заново (1 раз был 429)');
    const s = await local(page, 'save.v1');
    assert.deepStrictEqual([s.coins, s.unlocked, s.stars, s.upgrades, s.seen], [0, 1, [0, 0, 0, 0, 0, 0], { damage: 0, health: 0, rate: 0, magnet: 0 }, []]);
    assert.deepStrictEqual([s.music, s.sound, s.lang, s.runSeed], [false, true, 'de', 1234567]);
  }],

  ['без интернета: игра идёт, забеги копятся, переживают перезапуск и сдаются по порядку', async ({ open }) => {
    const { page, fake, uid } = await open({ netErrors: true, save: { upgrades: MAXUP } });
    fake.offline = true;
    assert.strictEqual((await win(page, 1)).screen, 'win');
    assert.strictEqual((await win(page, 2)).screen, 'win');
    await idle(page);
    const queued = await local(page, 'queue.v1');
    assert.deepStrictEqual(queued.map((r) => [r.level, r.result]), [[1, 'win'], [2, 'win']]);
    const shown = (await local(page, 'save.v1')).coins;
    assert.strictEqual(shown, queued[0].est + queued[1].est);
    await page.reload(); await until(page, 'home'); await idle(page);
    assert.strictEqual(await text(page, '#home-coins'), String(shown));
    assert.strictEqual(await text(page, '#home-level'), 'Уровень 3');
    fake.offline = false;
    await online(page);
    const sent = fake.calls.filter((c) => c.name === 'submit_runs').flatMap((c) => c.body.p_runs);
    assert.deepStrictEqual(sent.map((r) => r.level), [1, 2]);
    for (const r of sent) assert.deepStrictEqual(Object.keys(r).sort(), ['coins', 'duration', 'id', 'level', 'progress', 'result', 'stars']);
    assert.strictEqual(await local(page, 'queue.v1').then((q) => q.length), 0);
    assert.strictEqual(fake.players.get(uid).coins, shown, 'игра и сервер считают награду по-разному');
    assert.strictEqual((await local(page, 'save.v1')).coins, shown);
  }],

  ['обрыв ответа и 5xx: забег не удваивается и не теряется, аккаунт цел; отклонённый - баланс сервера', async ({ open }) => {
    const { page, fake, uid } = await open({ netErrors: true });
    fake.faults.push({ name: 'submit_runs', drop: true });
    await win(page, 1); await idle(page);
    const coins = fake.players.get(uid).coins;
    assert(coins > 0 && (await local(page, 'queue.v1')).length === 1);
    fake.faults.push({ name: 'submit_runs', status: 500 }, { name: 'sync_player', status: 502 });
    await resume(page);
    assert.strictEqual((await local(page, 'queue.v1')).length, 1);
    await resume(page);
    assert.strictEqual((await local(page, 'queue.v1')).length, 0);
    assert.strictEqual(fake.players.get(uid).coins, coins);
    assert.strictEqual((await local(page, 'save.v1')).coins, coins);
    assert(await local(page, 'account.v1') && await local(page, 'auth.v1'));
    // сервер насчитал иначе: уровень там закрыт
    fake.players.get(uid).unlocked = 1;
    await resume(page);
    await win(page, 2); await idle(page);
    const s = await local(page, 'save.v1');
    assert.deepStrictEqual([s.coins, s.unlocked, (await local(page, 'queue.v1')).length], [coins, 1, 0]);
  }],

  ['TIME_LIMIT: забег и все после него ждут, следующие пачки не шлются', async ({ open }) => {
    const { page, fake, uid } = await open({ netErrors: true, save: { upgrades: MAXUP } });
    fake.offline = true;
    await win(page, 1); await win(page, 2); await win(page, 3); await idle(page);
    const total = (await local(page, 'save.v1')).coins;
    fake.offline = false; fake.timeLimit = 1; fake.calls.length = 0;
    await resume(page);
    assert.strictEqual(fake.count('submit_runs'), 1);
    assert.deepStrictEqual((await local(page, 'queue.v1')).map((r) => r.level), [2, 3]);
    const s = await local(page, 'save.v1');
    assert.deepStrictEqual([s.coins, s.unlocked], [total, 4], 'ожидающие забеги видны игроку');
    fake.timeLimit = Infinity;
    await resume(page);
    assert.strictEqual((await local(page, 'queue.v1')).length, 0);
    assert.deepStrictEqual([fake.players.get(uid).coins, fake.players.get(uid).unlocked], [total, 4]);
  }],

  ['выход из забега: собранные монеты уходят; отладочная панель и window-хуки - нет', async ({ open, browser, server }) => {
    const { page, fake, uid } = await open({ save: { unlocked: 3 } });
    await page.evaluate(() => { __game.manual(true); __game.start(1); for (let i = 0; i < 60; i++) { const o = __game.upcoming().find((u) => u.type === 'orb' && u.good); if (o) __game.setTargetX(o.x); __game.step(0.5); if (__game.state().coins > 0) break; } });
    const got = await page.evaluate(() => __game.state().coins);
    assert(got > 0);
    await page.click('#btn-pause'); await page.click('#btn-pause-home'); await idle(page);
    assert.strictEqual(fake.players.get(uid).coins, got);
    // отладочная панель
    fake.calls.length = 0;
    await page.evaluate(() => { for (let i = 0; i < 5; i++) document.getElementById('home-level').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    await page.click('#debug-play');
    await page.evaluate(() => { __game.manual(true); __bot.reset(); for (let i = 0; i < 2000 && __game.state().screen === 'game'; i++) { const x = __bot.decide({ policy: 'smart', side: 'sign' }); if (x !== null) __game.setTargetX(x); __game.step(0.1); } });
    await idle(page);
    assert.strictEqual(fake.count('submit_runs'), 0, 'забег из панели ушёл на сервер');
    // не localhost - как на настоящем сайте
    const prod = await rawOpen(browser, { ...server, url: server.url.replace('localhost', '127.0.0.1') }, { hooks: false });
    try {
      await prod.page.evaluate(() => __bot.run({ level: 1, policy: 'smart', side: 'sign', seed: 3 }));
      await prod.page.evaluate(() => __game.giveCoins(5000));
      await resume(prod.page);
      assert.strictEqual(prod.fake.count('submit_runs'), 0);
      assert.strictEqual(prod.fake.players.get(prod.uid).coins, 0);
      assert.strictEqual(await prod.page.evaluate(() => __game.save().coins), 0);
    } finally { await prod.close(); }
  }],

  ['монеты и прокачка, изменённые админом, появляются без перезапуска', async ({ open }) => {
    const { page, fake, uid } = await open({ save: { coins: 10 } });
    Object.assign(fake.players.get(uid), { coins: 4321 });
    await resume(page);
    assert.strictEqual(await text(page, '#home-coins'), '4321');
    fake.players.get(uid).coins = 100;
    await online(page);
    assert.strictEqual(await text(page, '#home-coins'), '100');
    await page.click('#btn-shop');
    fake.players.get(uid).coins = 7;
    await resume(page);
    assert.strictEqual(await text(page, '#shop-coins'), '7');
  }],

  ['покупка только онлайн; уже купленное не списывается дважды', async ({ open }) => {
    const { page, fake, uid } = await open({ save: { coins: 500 }, netErrors: true });
    const t = (k) => page.evaluate((k) => import('./js/i18n/index.js').then((m) => m.t(k)), k);
    const buy = async () => { await page.click('.shop-item[data-upgrade=damage]'); await idle(page); };
    await page.click('#btn-shop');
    fake.offline = true; await buy();
    assert.strictEqual(await text(page, '#toast'), await t('shop.offline'));
    assert.deepStrictEqual(await page.evaluate(() => [__game.save().coins, __game.save().upgrades.damage]), [500, 0]);
    fake.offline = false;
    fake.faults.push({ name: 'buy_upgrade', drop: true }); await buy();
    await buy(); // игра ещё думает, что не куплено: сервер отвечает STALE
    assert.deepStrictEqual(await page.evaluate(() => [__game.save().coins, __game.save().upgrades.damage]), [450, 1]);
    assert.strictEqual(fake.players.get(uid).coins, 450);
    fake.players.get(uid).coins = 0; await buy();
    assert.strictEqual(await text(page, '#shop-coins'), '0');
  }],

  ['бан: экран блокировки и офлайн, после разбана игра возвращается сама, аккаунт удаляется', async ({ open }) => {
    const { page, fake, uid } = await open({ netErrors: true });
    fake.players.get(uid).banned = true;
    await resume(page);
    assert.strictEqual(await state(page), 'banned');
    await page.evaluate(() => { __game.start(1); });
    assert.strictEqual(await state(page), 'banned');
    await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
    assert.strictEqual(await state(page), 'banned');
    fake.offline = true; await page.reload(); await until(page, 'banned'); await idle(page);
    fake.offline = false; fake.players.get(uid).banned = false;
    await page.click('#btn-banned-check'); await until(page, 'home');
    fake.players.get(uid).banned = true;
    await resume(page);
    await page.click('#btn-banned-delete'); await page.click('#btn-delete-no');
    assert.strictEqual(await state(page), 'banned');
    fake.players.get(uid).banned = false;
    await page.waitForFunction(() => __game.state().screen === 'home', null, { timeout: 40000 }); // сам, по таймеру
    fake.players.get(uid).banned = true; await resume(page);
    await page.click('#btn-banned-delete'); await page.click('#btn-delete-yes');
    await until(page, 'nick');
    assert.strictEqual(fake.players.size, 0);
  }],

  ['удаление: офлайн не стирает, после удаления локального ничего нет, настройки целы', async ({ open }) => {
    const { page, fake } = await open({ save: V8, netErrors: true });
    await page.click('#btn-profile'); await page.click('#btn-delete');
    fake.offline = true; await page.click('#btn-delete-yes'); await idle(page);
    assert.strictEqual(await state(page), 'confirm');
    assert(await text(page, '#delete-error'));
    assert(await local(page, 'account.v1'));
    fake.offline = false;
    fake.faults.push({ name: 'delete_account', drop: true }); await page.click('#btn-delete-yes'); await idle(page);
    assert.strictEqual(await state(page), 'confirm');
    await page.click('#btn-delete-yes'); await until(page, 'nick');
    assert.strictEqual(fake.players.size, 0);
    for (const k of ['account.v1', 'auth.v1', 'queue.v1']) assert.strictEqual(await local(page, k), null, k);
    const s = await local(page, 'save.v1');
    assert.deepStrictEqual([s.coins, s.unlocked, s.music, s.lang], [0, 1, false, 'de']);
  }],

  ['удалён на сервере: экран ника, можно зарегистрироваться заново', async ({ open }) => {
    const { page, fake, uid } = await open({ netErrors: true });
    fake.players.delete(uid);
    await resume(page);
    assert.strictEqual(await state(page), 'nick');
    await typeNick(page, 'Снова'); await until(page, 'home'); await idle(page);
    assert.strictEqual(fake.count('signup'), 0, 'вход жив - новый не нужен');
    // админ удалил вместе с входом, а токен доступа ещё действует
    fake.players.delete(uid); fake.users.delete(uid);
    await resume(page);
    assert.strictEqual(await state(page), 'nick');
    await typeNick(page, 'Третий'); await until(page, 'home'); await idle(page);
    assert.strictEqual(fake.count('signup'), 1);
    assert.strictEqual(fake.players.size, 1);
  }],

  ['токен: обновляется по сроку и по 401; сбой и потерянный ответ не стирают аккаунт', async ({ open }) => {
    const { page, fake, uid } = await open({ netErrors: true });
    const expire = () => page.evaluate(() => { const a = JSON.parse(localStorage.getItem('levelupper.auth.v1')); a.until = 0; localStorage.setItem('levelupper.auth.v1', JSON.stringify(a)); });
    const auth = () => local(page, 'auth.v1');
    fake.expired.add((await auth()).access);
    fake.users.get(uid).gen = 1;
    fake.calls.length = 0;
    await resume(page);
    assert.deepStrictEqual(names(fake), ['sync_player', 'token', 'sync_player']);
    const second = (await auth()).refresh;
    for (const fault of [{ name: 'token', status: 500 }, { name: 'token', status: 400, body: { message: 'Invalid API key' } }, { name: 'token', drop: true }]) {
      await expire(); fake.faults.push(fault);
      await resume(page);
      assert.strictEqual((await auth()).refresh, second, JSON.stringify(fault));
      assert(await local(page, 'account.v1'));
      assert.strictEqual(await state(page), 'home');
    }
    fake.offline = true; await resume(page); fake.offline = false;
    await resume(page); // после потерянного ответа старый токен принимается ещё раз
    assert.notStrictEqual((await auth()).refresh, second);
    assert.strictEqual(await state(page), 'home');
    assert.strictEqual(fake.count('signup'), 0);
    // сервер точно отозвал вход
    fake.users.delete(uid); await expire(); await resume(page);
    assert.strictEqual(await state(page), 'nick');
    assert.strictEqual(await auth(), null);
    assert(await local(page, 'auth.v1.lost'), 'копия потерянного входа');
  }],

  ['две вкладки: токен обновляется один раз, забеги не теряются и не удваиваются', async ({ open }) => {
    const { page, context, fake, uid } = await open({ netErrors: true });
    const other = await context.newPage();
    await other.goto(page.url()); await until(other, 'home'); await idle(other);
    fake.offline = true;
    await win(page, 1); await idle(page);
    await other.waitForFunction(() => __game.save().coins > 0);
    fake.offline = false; fake.delay = 200; fake.calls.length = 0;
    await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('levelupper.auth.v1')); a.until = 0; localStorage.setItem('levelupper.auth.v1', JSON.stringify(a)); });
    await Promise.all([resume(page), resume(other)]);
    assert.strictEqual(fake.count('token'), 1, 'обновили токен дважды');
    assert.strictEqual(fake.count('submit_runs'), 1);
    const coins = fake.players.get(uid).coins;
    assert(coins > 0);
    for (const p of [page, other]) assert.strictEqual(await p.evaluate(() => __game.save().coins), coins);
    await page.bringToFront(); await page.click('#btn-win-home');
    await page.click('#btn-profile'); await page.click('#btn-delete'); await page.click('#btn-delete-yes');
    await until(page, 'nick'); await until(other, 'nick');
  }],

  ['подарок: только на главном, несколько по очереди, монеты не удваиваются, прочитанный не возвращается', async ({ open }) => {
    const { page, fake, uid } = await open({ save: { coins: 100 }, netErrors: true });
    const p = () => fake.players.get(uid);
    const give = (list) => { for (const g of list) { p().gifts.push({ coins: 0, message: '', item_id: null, ...g }); p().coins += g.coins || 0; } };
    const t = (k) => page.evaluate((k) => import('./js/i18n/index.js').then((m) => m.t(k)), k);
    const ok = async () => { await page.waitForTimeout(450); await page.click('#btn-gift-ok'); await idle(page); };
    // во время забега и поверх итога не показывается
    await page.click('#btn-play');
    const long = 'Привет <img src=x onerror=1> <b>!</b>\n' + 'очень длинный текст '.repeat(25);
    give([{ id: 1, coins: 50 }]);
    await resume(page);
    assert.notStrictEqual(await state(page), 'gift');
    assert.strictEqual(await page.isVisible('#screen-gift'), false);
    await win(page, 1); await idle(page);
    assert.strictEqual(await state(page), 'win');
    await resume(page);
    assert.strictEqual(await state(page), 'win');
    give([{ id: 2, message: long }, { id: 3, coins: 5, item_id: 'skin-x', message: 'всем' }]);
    await resume(page);
    await page.click('#btn-win-home'); await idle(page);
    assert.strictEqual(await state(page), 'gift');
    const coins = p().coins;
    assert.strictEqual((await local(page, 'save.v1')).coins, coins);
    assert.strictEqual(await text(page, '#gift-title'), await t('gift.title'));
    assert.strictEqual(await text(page, '#gift-amount'), '+50');
    assert.strictEqual(await page.isVisible('#gift-text'), false);
    // нажатие в первый миг и двойное нажатие ничего не закрывают
    await ok();
    await page.evaluate(() => document.getElementById('btn-gift-ok').click());
    assert.strictEqual(await text(page, '#gift-title'), await t('gift.message'));
    assert.strictEqual(await page.locator('#gift-text img, #gift-text b').count(), 0);
    assert.strictEqual(await page.locator('bdi#gift-body').textContent(), long);
    await page.setViewportSize({ width: 320, height: 568 });
    const box = await page.evaluate(() => { const e = document.getElementById('gift-text'), b = document.getElementById('btn-gift-ok').getBoundingClientRect(); return [e.scrollHeight > e.clientHeight, b.top >= 0 && b.bottom <= innerHeight, document.documentElement.scrollWidth <= innerWidth]; });
    assert.deepStrictEqual(box, [true, true, true]);
    await ok();
    assert.strictEqual(await text(page, '#gift-item-id'), 'skin-x');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(450); await page.keyboard.press('Enter'); await idle(page);
    assert.strictEqual(await state(page), 'home');
    assert.strictEqual(fake.count('read_gift'), 3);
    assert.strictEqual(p().gifts.length, 0);
    assert.strictEqual(await text(page, '#home-coins'), String(coins));
    assert.strictEqual((await local(page, 'save.v1')).coins, coins);
    await page.reload(); await until(page, 'home'); await idle(page);
    assert.strictEqual(await state(page), 'home');
  }],

  ['подарок без интернета: закрыт - не повторяется и после перезапуска, сервер узнаёт позже', async ({ open }) => {
    const { page, fake, uid } = await open({ netErrors: true });
    fake.players.get(uid).gifts.push({ id: 9, coins: 0, message: 'один', item_id: null });
    await resume(page);
    await until(page, 'gift');
    fake.offline = true;
    await page.reload(); await until(page, 'gift'); await idle(page);
    await page.waitForTimeout(450); await page.click('#btn-gift-ok'); await idle(page);
    assert.strictEqual(await state(page), 'home');
    assert.strictEqual(fake.players.get(uid).gifts.length, 1);
    await page.reload(); await until(page, 'home'); await idle(page);
    fake.offline = false;
    fake.faults.push({ name: 'read_gift', status: 500 });
    await resume(page); // сервер всё ещё считает непрочитанным
    assert.strictEqual(await state(page), 'home');
    assert.strictEqual(fake.players.get(uid).gifts.length, 1);
    await online(page);
    assert.strictEqual(fake.players.get(uid).gifts.length, 0);
    assert.strictEqual(await state(page), 'home');
    assert.deepStrictEqual((await local(page, 'gifts.v1')).ids, []);
  }],

  ['тип устройства: только ios, android или pc, уходит вместе с версией', async ({ open }) => {
    const { device } = await import('../js/net/device.js');
    const { VERSION } = await import('../js/version.js');
    const d = (userAgent, platform = '', maxTouchPoints = 0) => device({ userAgent, platform, maxTouchPoints });
    assert.deepStrictEqual([d('(iPhone; CPU iPhone OS)'), d('(Macintosh; Intel)', 'MacIntel', 5), d('(Macintosh; Intel)', 'MacIntel', 0),
      d('(iPhone; CPU iPhone OS) CriOS/131'), d('(iPad; CPU OS) FxiOS/130'), d('(Linux; Android 14)'), d('(Windows NT 10.0)', 'Win32', 10), d('(X11; Linux x86_64)')], ['ios', 'ios', 'pc', 'ios', 'ios', 'android', 'pc', 'pc']);
    for (const [userAgent, want] of [[undefined, 'android'], ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) CriOS/131.0 Mobile Safari', 'ios']]) {
      const { page, fake, uid } = await open(userAgent ? { ctx: { userAgent } } : {});
      await idle(page);
      assert.strictEqual(fake.players.get(uid).version, `${VERSION}-${want}`);
    }
    const { page, fake } = await open({ account: false });
    await typeNick(page, 'Ник'); await until(page, 'home'); await idle(page);
    const sent = fake.calls.filter((c) => c.body.p_version).map((c) => c.body.p_version);
    assert(sent.length && sent.every((v) => v === `${VERSION}-android`), sent.join());
  }],

  ['страницы политики и удаления: 10 языков, только почта для игроков', async ({ open, server }) => {
    const { page } = await open();
    for (const file of ['privacy', 'delete']) {
      await page.goto(`${server.url}${file}.html?lang=ru`);
      const seen = new Set();
      for (const code of ['ru', 'uk', 'en', 'de', 'es', 'fr', 'it', 'pt', 'pl', 'tr']) {
        await page.selectOption('#page-lang', code);
        const body = await page.innerText('#page');
        // единственный адрес на странице - почта для игроков, ссылкой на письмо с темой
        assert.deepStrictEqual([...new Set(body.match(/[\w.+-]+@[\w-]+\.\w+/g))], ['levelupperai@gmail.com'], code);
        assert((await page.getAttribute('#page a[href^="mailto:"]', 'href')).startsWith('mailto:levelupperai@gmail.com?subject=LEVEL%20UPPER'), code);
        assert(!body.includes('github.com/'), code);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'вылезает по ширине ' + code);
        seen.add(await text(page, '#page h1'));
      }
      assert(seen.size >= 9, `${file}: заголовки не переведены`);
    }
  }],

  ['сервис-воркер: версия как в version.js, запросы к серверу не перехватывает', async () => {
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const { VERSION } = await import('../js/version.js');
    assert(sw.includes(`const CACHE = 'levelupper-v${VERSION}';`));
    assert(sw.includes('new URL(req.url).origin !== self.location.origin) return;'));
    assert(!SERVER.includes('localhost') && fs.readFileSync(path.join(ROOT, 'js/net/http.js'), 'utf8').includes(SERVER));
  }],
];
