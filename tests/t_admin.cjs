// Админка: браузер -> прослойка -> настоящий schema.sql в локальном Postgres.
const assert = require('assert');
const pg = require('../supabase/tests/pg.cjs');
const { Fake, SERVER, PIXEL } = require('./helpers.cjs');

const MAIL = 'owner@example.test', PASSWORD = 'correct horse';
const GAME_AUTH = '{"uid":"game","access":"a","refresh":"r","until":0}';

class Bridge extends Fake {
  constructor(world, admin) { super(); this.world = world; this.admin = admin; this.sql = []; }
  async answer(name, body, uid, token) {
    if (name === 'token' && body.email !== undefined) {
      if (body.password !== PASSWORD) return [400, { code: 400, error_code: 'invalid_credentials' }];
      const id = body.email === MAIL ? this.admin : await this.world.user();
      this.user(id);
      return [200, this.session(id)];
    }
    if (name === 'token') return super.answer(name, body, uid, token);
    if (name === '/auth/v1/logout') return [200, {}];
    if (!uid || this.expired.has(token)) return [401, { message: 'JWT expired' }];
    try {
      const args = Object.entries(body).map(([k, v]) => `${k} => ${pg.q(v)}`).join(', ');
      const out = await this.world.sql(`set role authenticated;\nset request.jwt.claim.sub = ${pg.q(uid)};\nselect public.${name}(${args});`);
      return [200, JSON.parse(out)];
    } catch (e) {
      const code = /P0001: ([A-Z_]+)/.exec(e.message)?.[1];
      if (!code) this.sql.push(e.message);
      return [code ? 400 : 500, { code: 'P0001', message: code || e.message }];
    }
  }
}

// база, админка в телефоне и помощники
async function withAdmin({ browser, server }, fn, { login = true, viewport } = {}) {
  let context;
  try {
    await pg.start();
    await pg.create('adm');
    const world = pg.world('adm');
    const fake = new Bridge(world, await world.admin());
    context = await browser.newContext({ ...PIXEL, ...(viewport ? { viewport } : {}), serviceWorkers: 'block' });
    await context.route(SERVER + '/**', (r) => fake.handle(r).catch(() => {}));
    await context.addInitScript((v) => { if (!localStorage.getItem('levelupper.auth.v1')) localStorage.setItem('levelupper.auth.v1', v); }, GAME_AUTH);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
    await page.goto(server.url + 'admin/');
    const signIn = async (mail = MAIL, password = PASSWORD) => {
      await page.fill('input[type=email]', mail);
      await page.fill('input[type=password]', password);
      await page.click('.login button');
    };
    if (login) { await signIn(); await page.waitForSelector('.tiles'); }
    const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); };
    const note = async (kind) => (await page.waitForSelector('.note.' + kind)).textContent();
    const fits = async (where) => {
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert(wide <= 0, `${where}: шире экрана на ${wide}`);
    };
    await fn({ page, fake, world, signIn, go, note, fits });
    assert.deepStrictEqual(errors, []);
    assert.deepStrictEqual(fake.sql, []);
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('levelupper.auth.v1')), GAME_AUTH, 'вход игрока тронут');
  } finally {
    await context?.close().catch(() => {});
    pg.stop();
  }
}

const one = (world, id, col) => world.one(`select ${col} from game.players where id = ${pg.q(id)}`);
const yes = (page) => page.click('#confirm-yes');

module.exports = [
  ['вход: не админ, неверный пароль, перезагрузка, выход; пароль и вход игрока не трогаются', (env) => withAdmin(env, async ({ page, fake, signIn, fits }) => {
    const error = () => page.textContent('.login .error');
    const failed = async (text) => { await page.waitForFunction((t) => document.querySelector('.login .error')?.textContent.includes(t), text); };
    assert(await page.isHidden('#top'));
    await signIn(MAIL, 'wrong'); await failed('Неверная почта или пароль');
    await signIn('player@example.test'); await failed('нет прав админа');
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('levelupper.admin.v1')), null);
    fake.offline = true; await signIn(); await failed('Нет связи'); fake.offline = false;
    assert(await error());
    await signIn(); await page.waitForSelector('.tiles'); await fits('главная');
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    assert(!stored.includes(PASSWORD), 'пароль сохранён');
    await page.reload(); await page.waitForSelector('.tiles');
    // истёкший токен обновляется сам
    fake.expired.add(JSON.parse(await page.evaluate(() => localStorage.getItem('levelupper.admin.v1'))).access);
    fake.users.get(fake.admin).gen = 1;
    await page.reload(); await page.waitForSelector('.tiles');
    await page.click('#logout'); await page.waitForSelector('.login');
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('levelupper.admin.v1')), null);
    await page.reload(); await page.waitForSelector('.login');
    assert.strictEqual(await page.getAttribute('meta[name=robots]', 'content'), 'noindex, nofollow');
  }, { login: false })],

  ['список и статистика: поиск по нику и ID, язык, порядок, страницы, отметки, чужой HTML - текстом', (env) => withAdmin(env, async ({ page, world, go, fits }) => {
    for (let i = 0; i < 55; i++) await world.player('Бегун ' + i, {}, i < 3 ? 'de' : 'ru');
    const evil = await world.player('<img onerror=1>');
    const bad = await world.player('Жулик');
    await world.sql(`update game.players set banned = true, suspicious = 'TOO_FAST' where id = ${pg.q(bad)};`);
    await go('home'); await page.reload(); await page.waitForSelector('.tiles');
    assert((await page.textContent('.tiles')).includes('57всего игроков'));
    assert((await page.textContent('main dl')).includes('русский54'), await page.textContent('main dl'));
    await go('players');
    const rows = () => page.locator('.players li');
    const total = (t) => page.waitForFunction((t) => document.getElementById('total')?.textContent === t, t);
    await total('Найдено: 57, показано: 50');
    assert((await rows().first().textContent()).includes('Жулик'));
    assert.strictEqual(await rows().first().locator('.tag').count(), 2);
    assert.strictEqual(await page.locator('.players img').count(), 0);
    await fits('список');
    await page.click('#more'); await total('Найдено: 57, показано: 57');
    assert(await page.isHidden('#more'));
    await page.selectOption('#sort', 'oldest'); await total('Найдено: 57, показано: 50');
    assert((await rows().first().textContent()).includes('Бегун 0'));
    await page.selectOption('#lang', 'de'); await total('Найдено: 3, показано: 3');
    await page.selectOption('#lang', '');
    await page.fill('#q', 'onerror'); await total('Найдено: 1, показано: 1');
    assert((await rows().first().textContent()).includes('<img onerror=1>'));
    const code = await one(world, evil, 'code');
    await page.fill('#q', '#' + code.toLowerCase()); await total('Найдено: 1, показано: 1');
    await page.fill('#q', 'нет такого'); await total('Никого не найдено.');
    await page.fill('#q', code); await total('Найдено: 1, показано: 1');
    await rows().first().locator('a').click();
    await page.waitForSelector('#amount'); await fits('карточка');
    const card = await page.innerText('main');
    assert(card.includes('Короткий ID') && card.includes('#' + code) && !card.includes('[object'), 'сведения в карточке');
    assert.strictEqual(await page.locator('main img').count(), 0);
    await go('all'); await page.waitForSelector('.gift-send'); await fits('всем');
    assert((await page.textContent('main')).includes('Скинов пока нет'));
    await go('log'); await page.waitForSelector('h1:has-text("Журнал")');
  }, { viewport: { width: 320, height: 568 } })],

  ['монеты: подтверждение, двойное нажатие и потерянный ответ не выдают дважды', (env) => withAdmin(env, async ({ page, fake, world, go, note }) => {
    const id = await world.player('Тёзка', { coins: 100 });
    await go('player/' + id); await page.waitForSelector('#amount');
    const coins = () => one(world, id, 'coins');
    await page.fill('#amount', '1.5'); await page.click('#add');
    assert(await page.locator('dialog[open]').count() === 0);
    await page.fill('#amount', '50'); await page.click('#add');
    await page.click('#confirm-no');
    assert.strictEqual(await coins(), 100);
    fake.delay = 200;
    await page.evaluate(() => { const b = document.getElementById('add'); b.click(); b.click(); });
    await page.waitForSelector('dialog[open]');
    await page.evaluate(() => { const b = document.getElementById('confirm-yes'); b.click(); b.click(); });
    assert((await note('ok')).includes('+50'));
    assert.strictEqual(await coins(), 150);
    assert.strictEqual(fake.count('admin_add_coins'), 1);
    fake.delay = 0;
    // убрать больше, чем есть: до нуля
    await page.fill('#amount', '1000'); await page.click('#sub'); await yes(page);
    await page.waitForFunction(() => document.querySelector('.note.ok')?.textContent.includes('Баланс: 0'));
    // сервер выполнил, ответ потерялся
    fake.faults.push({ name: 'admin_add_coins', drop: true });
    await page.fill('#amount', '30'); await page.click('#add'); await yes(page);
    await page.waitForFunction(() => document.querySelector('.note.ok')?.textContent.includes('выполнено'));
    assert.strictEqual(await coins(), 30);
    // не выполнил
    fake.faults.push({ name: 'admin_add_coins', status: 500 });
    await page.fill('#amount', '30'); await page.click('#add'); await yes(page);
    assert((await note('warn')).includes('в журнале действия пока нет'));
    assert.strictEqual(await coins(), 30);
    // не смогли даже прочитать журнал перед действием - ничего не отправлено
    const sent = fake.count('admin_add_coins');
    await page.fill('#amount', '30'); await page.click('#add'); await page.waitForSelector('dialog[open]');
    fake.offline = true; await yes(page);
    await page.waitForSelector('main .error');
    assert.strictEqual(fake.count('admin_add_coins'), sent);
    fake.offline = false;
    assert.strictEqual(await coins(), 30);
  })],

  ['монеты, пока игрок зарабатывает: в окне свежий счёт, в итоге - применённая сумма', (env) => withAdmin(env, async ({ page, world, go, note }) => {
    const id = await world.player('Бегун', { coins: 100 });
    const set = (n) => world.sql(`update game.players set coins = ${n} where id = ${pg.q(id)};`);
    await go('player/' + id); await page.waitForSelector('#amount');
    const result = async () => { const t = await note('ok'); await page.waitForSelector('#amount'); return t.replace(/\s/g, ' '); };
    await set(500);
    await page.fill('#amount', '100'); await page.click('#sub');
    await page.waitForSelector('dialog[open]');
    assert((await page.textContent('dialog')).includes('Сейчас на счёте: 500'));
    await set(900); // заработал, пока окно открыто
    await yes(page);
    assert((await result()).includes('Готово: -100. Баланс: 800.'), await page.textContent('.note'));
    // срез до нуля
    await page.fill('#amount', '1000'); await page.click('#sub'); await page.waitForSelector('dialog[open]');
    await set(30); await yes(page);
    await page.waitForFunction(() => document.querySelector('.note.ok')?.textContent.includes('Баланс: 0.'));
    assert((await page.textContent('.note.ok')).includes('Готово: -30.'));
  })],

  ['уведомление называет своего игрока и убирается при новом действии', (env) => withAdmin(env, async ({ page, fake, world, go, note }) => {
    const a = await world.player('Алиса'), b = await world.player('Боря');
    const codeA = await one(world, a, 'code');
    await go('player/' + a); await page.waitForSelector('#ban');
    await page.click('#ban'); await page.waitForSelector('dialog[open]');
    fake.delay = 500;
    await yes(page);
    await page.waitForTimeout(100); // ушли, пока действие выполняется
    await go('player/' + b);
    const text = await note('ok');
    assert(text.includes('Алиса') && text.includes('#' + codeA) && text.includes('забанен'), text);
    fake.delay = 0;
    await page.waitForSelector('#ban');
    await page.click('#ban'); await page.waitForSelector('dialog[open]');
    assert.strictEqual(await page.locator('.note.result').count(), 0);
  })],

  ['выход с истёкшим токеном отзывает вход; без сети всё равно выходит', (env) => withAdmin(env, async ({ page, fake, signIn }) => {
    const revoked = [];
    const answer = fake.answer.bind(fake);
    fake.answer = async (name, body, uid, token) => {
      if (name !== '/auth/v1/logout') return answer(name, body, uid, token);
      if (fake.expired.has(token)) return [403, { code: 403, error_code: 'bad_jwt' }];
      revoked.push(token); return [200, {}];
    };
    const access = () => page.evaluate(() => JSON.parse(localStorage.getItem('levelupper.admin.v1')).access);
    const out = async () => { await page.click('#logout'); await page.waitForSelector('.login'); assert.strictEqual(await page.evaluate(() => localStorage.getItem('levelupper.admin.v1')), null); };
    const revocations = async (n) => { for (let i = 0; i < 50 && revoked.length < n; i++) await page.waitForTimeout(100); assert.strictEqual(revoked.length, n); };
    const stale = async () => { const t = await access(); fake.expired.add(t); return t; };
    // сервер считает токен истёкшим, а часы телефона - ещё нет
    let old = await stale();
    await out();
    await revocations(1); assert.notStrictEqual(revoked[0], old);
    fake.expired.clear(); await signIn(); await page.waitForSelector('.tiles');
    // истёк по часам
    old = await stale();
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('levelupper.admin.v1')); s.until = 0; localStorage.setItem('levelupper.admin.v1', JSON.stringify(s)); });
    const before = fake.count('/auth/v1/logout');
    await out();
    await revocations(2); assert.notStrictEqual(revoked[1], old);
    assert.strictEqual(fake.count('/auth/v1/logout'), before + 1);
    fake.expired.clear(); await signIn(); await page.waitForSelector('.tiles');
    fake.offline = true;
    await out();
    assert.strictEqual(revoked.length, 2);
  })],

  ['обновление токена, опоздавшее после выхода или нового входа, не сохраняется и отзывается', (env) => withAdmin(env, async ({ page, fake, signIn, go }) => {
    const answer = fake.answer.bind(fake);
    const revoked = [], issued = [];
    let slow = 0;
    fake.answer = async (name, body, uid, token) => {
      if (name === '/auth/v1/logout') revoked.push(token);
      if (name !== 'token' || body.email !== undefined || !slow) return answer(name, body, uid, token);
      await new Promise((r) => setTimeout(r, slow));
      const out = await answer(name, body, uid, token);
      issued.push(out[1].access_token);
      return out;
    };
    const KEY = 'levelupper.admin.v1';
    const stored = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    const expire = () => page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); s.until = 0; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
    const race = async (during) => {
      const n = issued.length;
      await expire(); slow = 1500;
      await go('home'); await go('players'); await page.waitForTimeout(400);
      await during();
      while (issued.length === n) await page.waitForTimeout(100);
      slow = 0; await page.waitForTimeout(2500);
    };
    // выход: мгновенный, и сессия не возвращается
    await race(async () => {
      await page.click('#logout');
      await page.waitForSelector('.login', { timeout: 1000 });
      assert.strictEqual(await stored(), null);
    });
    assert.strictEqual(await stored(), null);
    assert(revoked.includes(issued.at(-1)), 'новый токен не отозван');
    assert.strictEqual(await page.textContent('.login .error'), '');
    await page.reload(); await page.waitForSelector('.login');
    // обычные вход и обновление после этого работают
    await signIn(); await page.waitForSelector('.tiles');
    await expire(); const old = (await stored()).access;
    await go('players'); await page.waitForSelector('.players, #total');
    await page.waitForFunction(([k, a]) => JSON.parse(localStorage.getItem(k)).access !== a, [KEY, old]);
    // пока обновляли, вошли заново (другая вкладка): новый вход не затирается и не выбрасывается
    const other = { access: `at.${fake.admin}.77`, refresh: 'rt.other', until: Date.now() + 36e5 };
    await race(() => page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(other)]));
    assert.deepStrictEqual(await stored(), other);
    assert(revoked.includes(issued.at(-1)));
    assert(await page.isVisible('#top'));
  })],

  ['устройство в карточке: iOS, Android, ПК; у старых записей неизвестно', (env) => withAdmin(env, async ({ page, world, go }) => {
    const id = await world.player('Петя');
    for (const [stored, version, dev] of [['11-ios', '11', 'iOS'], ['11-android', '11', 'Android'], ['11-pc', '11', 'ПК'], ['9', '9', 'неизвестно'], ['', '—', 'неизвестно']]) {
      await world.sql(`update game.players set app_version = ${pg.q(stored)} where id = ${pg.q(id)};`);
      await go('home'); await page.waitForSelector('.tiles'); await go('player/' + id); await page.waitForSelector('#amount');
      const facts = Object.fromEntries(await page.$$eval('main dl dt', (all) => all.map((dt) => [dt.textContent, dt.nextElementSibling.textContent])));
      assert.deepStrictEqual([facts['Версия игры'], facts['Устройство']], [version, dev], stored);
    }
  })],

  ['нечисловые монеты в подарке и кривая ссылка на игрока', (env) => withAdmin(env, async ({ page, fake, world, go }) => {
    const id = await world.player('Петя');
    await go('player/' + id); await page.waitForSelector('.gift-send');
    for (const junk of ['--', '1e']) {
      await page.fill('.gift-coins', '');
      await page.locator('.gift-coins').pressSequentially(junk);
      await page.fill('.gift-text', 'текст'); await page.click('.gift-send');
      assert.strictEqual(await page.locator('dialog[open]').count(), 0, junk);
      assert((await page.textContent('main')).includes('Монеты: целое число'), junk);
    }
    const calls = fake.count('admin_player');
    await go('player/abc'); await page.waitForSelector('text=Нет такого игрока.');
    assert.strictEqual(fake.count('admin_player'), calls);
  })],

  ['бан, подарки одному и всем, журнал, предметы, удаление по короткому ID', (env) => withAdmin(env, async ({ page, fake, world, go, note }) => {
    const id = await world.player('<b>Вася</b>');
    const other = await world.player('Петя');
    await go('player/' + id); await page.waitForSelector('#ban');
    assert((await page.textContent('main')).includes('Скинов пока нет'));
    await page.click('#ban'); await yes(page); await note('ok');
    assert.strictEqual(await one(world, id, 'banned'), true);
    await page.click('#ban'); await yes(page); await page.waitForFunction(() => document.querySelector('.note.ok')?.textContent.includes('разбанен'));
    // пустой подарок не отправляется
    await page.click('.gift-send');
    assert.strictEqual(await page.locator('dialog[open]').count(), 0);
    await page.fill('.gift-coins', '25'); await page.fill('.gift-text', 'Привет <i>!'); await page.click('.gift-send'); await yes(page);
    await page.waitForFunction(() => document.querySelector('.note.ok')?.textContent.includes('Подарок отправлен'));
    assert.strictEqual(await one(world, id, 'coins'), 25);
    assert((await page.textContent('main')).includes('Привет <i>!'));
    await go('all'); await page.waitForSelector('.gift-send');
    assert.strictEqual(await page.textContent('#recipients'), 'Получателей сейчас: 2');
    await page.fill('.gift-coins', '7'); await page.click('.gift-send');
    await page.waitForSelector('dialog[open]');
    assert((await page.textContent('dialog')).includes('Отправить всем игрокам: 2?'));
    fake.faults.push({ name: 'admin_send_gift', drop: true });
    await yes(page);
    await page.waitForFunction(() => document.querySelector('.note.ok')?.textContent.includes('выполнено'));
    assert.strictEqual(await world.one('select count(*) from game.gifts where player_id is null'), 1);
    await world.call(other, 'sync_player', 'ru', '9');
    assert.strictEqual(await one(world, other, 'coins'), 7);
    // предмет
    await world.sql("insert into game.items (id) values ('skin-test');");
    await go('player/' + id); await page.waitForSelector('#grant');
    await page.click('#grant'); await yes(page); await note('ok');
    assert.strictEqual(await world.one('select count(*) from game.inventory'), 1);
    await page.click('button:has-text("Забрать")'); await yes(page);
    await page.waitForSelector('#grant');
    assert.strictEqual(await world.one('select count(*) from game.inventory'), 0);
    await go('log'); await page.waitForSelector('#admin-log li');
    const log = await page.textContent('#admin-log');
    for (const word of ['бан', 'разбан', 'подарок всем', 'выдан предмет', 'забран предмет', '<b>Вася</b>']) assert(log.includes(word), word);
    assert.strictEqual(await page.locator('#admin-log b i, #admin-log bdi b').count(), 0);
    // удаление: только с верным коротким ID
    const code = await one(world, id, 'code');
    await go('player/' + id); await page.waitForSelector('#delete');
    await page.click('#delete');
    assert(await page.isDisabled('#confirm-yes'));
    await page.fill('#confirm-code', 'AAAAAA'); await page.press('#confirm-code', 'Enter');
    assert.strictEqual(await world.one('select count(*) from game.players'), 2);
    await page.fill('#confirm-code', code.toLowerCase()); await yes(page);
    assert((await note('ok')).includes('удалён'));
    assert.strictEqual(await world.one('select count(*) from game.players'), 1);
    await go('log'); await page.waitForFunction(() => document.getElementById('admin-log')?.textContent.includes('удалённый игрок'));
    // права отобрали: сразу выход
    await world.sql('delete from game.admins;');
    await go('home'); await page.waitForSelector('.login');
    assert((await page.textContent('.login .error')).includes('нет прав'));
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('levelupper.admin.v1')), null);
  })],
];
