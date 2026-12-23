const assert = require('assert');
const { touch } = require('./helpers.cjs');

const MAX = { coins: 0, unlocked: 6, stars: [0, 0, 0, 0, 0, 0], upgrades: { damage: 10, health: 10, rate: 8, magnet: 5 }, music: true, sound: true };

const win = (level) => [`уровень ${level}: достижима победа (макс. прокачка, выбор по цвету щита)`, async ({ open }) => {
  const { page } = await open({ save: MAX });
  const r = await page.evaluate((level) => __bot.run({ level, policy: 'smart', side: 'sign', seed: 11 }), level);
  assert.strictEqual(r.screen, 'win', JSON.stringify(r));
  assert(r.snd.includes('boss_appear') && r.snd.includes('boss_die') && r.snd.includes('music:boss'), 'звуки босса');
  if (level > 1) assert((await page.evaluate(() => window.__snd.filter((s) => s === 'boss_die').length)) === 2, 'мини-босс и босс');
  return `забег+бой ${r.t} c, бой ${r.bossT} c`;
}];
const lose = (level) => [`уровень ${level}: достижимо поражение (плохие решения)`, async ({ open }) => {
  const { page } = await open({ save: { unlocked: level } }); // награду за закрытый уровень сервер не даёт
  const r = await page.evaluate((level) => __bot.run({ level, policy: 'worst', seed: 11 }), level);
  assert.strictEqual(r.screen, 'lose', JSON.stringify(r));
  assert(await page.locator('#btn-retry').isVisible());
  assert((await page.evaluate(() => __game.save().coins)) >= 10, 'монеты за поражение');
  await page.click('#btn-retry');
  const s = await page.evaluate(() => __game.state());
  assert(s.screen === 'game' && s.hp === s.maxHp && s.z > -1 && s.over === null, 'перезапуск чистый');
}];

module.exports = [
  ...[1, 2, 3, 4, 5, 6].map(win), ...[1, 2, 3, 4, 5, 6].map(lose),
  ['уровень 1 без прокачки проходится даже без управления', async ({ open }) => {
    const { page } = await open();
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = await page.evaluate((seed) => __bot.run({ level: 1, policy: 'idle', seed }), seed);
      assert.strictEqual(r.screen, 'win', 'seed ' + seed);
    }
  }],
  ['полный забег настоящими касаниями (Pixel, CDP touch): пауза, победа, ДАЛЬШЕ', async ({ open }) => {
    const { page } = await open({ seed: 5 });
    const t = await touch(page);
    await page.evaluate(() => __game.manual(true));
    await t.tap('#btn-play');
    assert.strictEqual(await page.evaluate(() => __game.state().screen), 'game');
    assert(await page.locator('#tutorial').isVisible(), 'обучение видно');
    let px = 195, tgt = 0, paused = false;
    await t.start([px, 600]);
    for (let i = 0; i < 1500; i++) {
      const r = await page.evaluate((o) => { __game.step(0.1); const s = __game.state(); return { s, want: __bot.decide(o) }; }, { policy: 'smart', side: 'sign' });
      if (r.s.screen !== 'game') break;
      if (Math.abs(tgt - r.s.x) > 1.6) tgt = r.s.x;
      let dx = (r.want - tgt) / 11.5 * 390;
      if (px + dx < 5 || px + dx > 385) { await t.end(); px = 195; await t.start([px, 600]); }
      dx = Math.max(-190, Math.min(190, dx));
      px += dx; tgt += dx / 390 * 11.5;
      await t.move([px, 600]);
      if (!paused && r.s.progress > 0.4) {
        paused = true;
        await t.end();
        await t.tap('#btn-pause');
        const a = await page.evaluate(() => { const a = __game.state(); __game.step(1); return [a, __game.state()]; });
        assert.strictEqual(a[0].screen, 'pause'); assert.deepStrictEqual(a[0], a[1]);
        await t.tap('#btn-resume');
        await t.start([px, 600]);
      }
    }
    await t.end();
    assert.strictEqual(await page.evaluate(() => __game.state().screen), 'win');
    assert.strictEqual(await page.locator('#tutorial').isVisible(), false);
    await t.tap('#btn-next');
    assert.deepStrictEqual(await page.evaluate(() => [__game.state().screen, __game.state().level]), ['game', 2]);
  }],
  ['живой цикл rAF: сдвиг пальца двигает героя в пределах 3 кадров; мышь и стрелки тоже', async ({ open }) => {
    const { page } = await open();
    const t = await touch(page);
    await page.evaluate(() => __game.start(1));
    await page.waitForTimeout(500);
    await t.start([195, 600]);
    const x0 = await page.evaluate(() => __game.state().x);
    await t.move([270, 600]);
    const x1 = await page.evaluate(() => new Promise((ok) => { let n = 0; const f = () => (++n < 3 ? requestAnimationFrame(f) : ok(__game.state().x)); requestAnimationFrame(f); }));
    await t.end();
    assert(x1 - x0 > 0.2, `x ${x0} -> ${x1}`);
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowLeft');
    assert((await page.evaluate(() => __game.state().x)) < x1 - 1, 'стрелки');
    const x2 = await page.evaluate(() => __game.state().x);
    await page.mouse.move(100, 600); await page.mouse.down(); await page.mouse.move(250, 600, { steps: 3 }); await page.mouse.up();
    await page.waitForTimeout(800);
    assert((await page.evaluate(() => __game.state().x)) > x2 + 1, 'мышь');
  }],
];
