// Сквозные тесты: игра в браузере -> прослойка -> настоящий schema.sql в локальном Postgres.
const assert = require('assert');
const pg = require('../supabase/tests/pg.cjs');
const { Fake } = require('./fake-server.cjs');

// те же входы, что у заглушки, но функции выполняет база
class Bridge extends Fake {
  constructor(world) { super(); this.world = world; this.errors = []; }
  async answer(name, body, uid, token) {
    if (name === 'token') return super.answer(name, body, uid, token);
    if (name === 'signup') {
      const id = this.user();
      await this.world.sql(`insert into auth.users (id, is_anonymous) values (${pg.q(id)}, true);`);
      return [200, this.session(id)];
    }
    try {
      const args = Object.entries(body).map(([k, v]) => `${k} => ${pg.q(v)}`).join(', ');
      const out = await this.world.sql(`set role authenticated;\nset request.jwt.claim.sub = ${pg.q(uid)};\nselect public.${name}(${args});`);
      return [200, JSON.parse(out)];
    } catch (e) {
      const code = /P0001: ([A-Z_]+)/.exec(e.message)?.[1];
      if (!code) this.errors.push(e.message);
      return [code ? 400 : 500, { code: 'P0001', message: code || e.message }];
    }
  }
}

async function withBase(fn) {
  try {
    await pg.start();
    await pg.create('e2e');
    return await fn(pg.world('e2e'));
  } finally { pg.stop(); }
}

const idle = (p) => p.evaluate(() => __game.netIdle());
const resume = async (p) => { await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await idle(p); };
const until = (p, screen) => p.waitForFunction((s) => __game.state().screen === s, screen, { timeout: 60000 });

module.exports = [
  ['настоящий schema.sql: регистрация, забеги, покупка, админ, бан, удаление', async ({ open }) => withBase(async (world) => {
    const fake = new Bridge(world);
    const { page } = await open({ account: false, fake, netErrors: true });
    const nick = 'Бегун 🏃‍♀️';
    await page.fill('#nick-input', nick); await page.click('#nick-submit');
    await until(page, 'home'); await idle(page);
    const row = () => world.one('select jsonb_build_object(\'id\', id, \'nick\', nick, \'coins\', coins, \'unlocked\', unlocked, \'upgrades\', upgrades, \'suspicious\', suspicious) from game.players');
    const local = () => page.evaluate(() => __game.save());
    let p = await row();
    assert.strictEqual(p.nick, nick);
    assert.strictEqual((await local()).runSeed, await world.one('select run_seed from game.players'));
    // честная победа бота принимается с той же наградой, что показала игра
    const r = await page.evaluate(() => __bot.run({ level: 1, policy: 'smart', side: 'sign', seed: 3 }));
    assert.strictEqual(r.screen, 'win');
    const shown = (await local()).coins;
    await idle(page);
    p = await row();
    assert.deepStrictEqual([p.coins, p.unlocked, p.suspicious, (await local()).coins], [shown, 2, null, shown]);
    await page.click('#btn-win-home');
    // админ добавил монеты
    const boss = await world.admin();
    await world.call(boss, 'admin_add_coins', p.id, 1000);
    await resume(page);
    assert.strictEqual(await page.textContent('#home-coins'), String(shown + 1000));
    await page.click('#btn-shop'); await page.click('.shop-item[data-upgrade=damage]'); await idle(page);
    p = await row();
    assert.deepStrictEqual([p.coins, p.upgrades.damage, (await local()).upgrades.damage], [shown + 950, 1, 1]);
    await page.click('#btn-shop-back');
    await world.call(boss, 'admin_set_ban', p.id, true);
    await resume(page); await until(page, 'banned');
    await world.call(boss, 'admin_set_ban', p.id, false);
    await page.click('#btn-banned-check'); await until(page, 'home');
    // подарок одному и всем через настоящие функции базы
    const before = (await row()).coins;
    await world.call(boss, 'admin_send_gift', p.id, 25, 'лично', null, false);
    await world.sql("update game.players set created_at = now() - interval '1 minute';");
    await world.call(boss, 'admin_send_gift', null, 0, 'всем', null, true);
    await resume(page); await until(page, 'gift');
    assert.strictEqual((await local()).coins, before + 25);
    for (const want of ['лично', 'всем']) {
      assert.strictEqual(await page.textContent('#gift-body'), want);
      await page.waitForTimeout(450); await page.click('#btn-gift-ok'); await idle(page);
    }
    assert.strictEqual(await world.sql('select count(*) from game.gift_claims where read_at is null;'), '0');
    await resume(page);
    assert.deepStrictEqual([(await local()).coins, await page.evaluate(() => __game.state().screen)], [before + 25, 'home']);
    await page.click('#btn-profile'); await page.click('#btn-delete'); await page.click('#btn-delete-yes');
    await until(page, 'nick');
    assert.strictEqual(await world.sql('select count(*) from game.players;'), '0');
    // удаление админом вместе со входом
    await page.fill('#nick-input', 'Второй'); await page.click('#nick-submit'); await until(page, 'home'); await idle(page);
    p = await row();
    await world.call(boss, 'admin_delete_player', p.id);
    await resume(page); await until(page, 'nick');
    await page.fill('#nick-input', 'Третий'); await page.click('#nick-submit'); await until(page, 'home'); await idle(page);
    assert.strictEqual((await row()).nick, 'Третий');
    assert.deepStrictEqual(fake.errors, []);
  })],
];
