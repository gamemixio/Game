// Скриншоты для просмотра глазами: node tests/screenshots.cjs <папка>
const H = require('./helpers.cjs');
const fs = require('fs');
const OUT = process.argv[2] || require('os').tmpdir() + '/levelupper-shots';
const MAX = { coins: 700, unlocked: 6, stars: [3, 2, 1, 0, 0, 0], upgrades: { damage: 10, health: 10, rate: 8, magnet: 5 } };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await H.serve(), br = await H.launch();
  for (const [name, vp] of [['p', { width: 390, height: 844 }], ['s', { width: 320, height: 568 }], ['t', { width: 800, height: 1180 }]]) {
    const { page, errors } = await H.open(br, srv, { ctx: { viewport: vp }, save: MAX });
    const shot = async (n, wait = 700) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${OUT}/${name}-${n}.png` }); };
    await shot('home', 1200);
    await page.click('#btn-levels'); await shot('levels'); await page.click('#btn-levels-back');
    await page.click('#btn-shop'); await shot('shop'); await page.click('#btn-shop-back');
    await page.evaluate(() => { __game.manual(true); __game.seed(3); __game.start(1); __game.step(1); });
    await shot('tutorial', 500);
    for (let level = 1; level <= 6; level++) {
      const go = (cond) => page.evaluate(([cond]) => {
        const f = new Function('g', 's', 'return ' + cond);
        for (let i = 0; i < 9000 && __game.state().screen === 'game' && !f(__game, __game.state()); i++) {
          const x = __bot.decide({ policy: 'smart', side: 'sign' }); if (x !== null) __game.setTargetX(x); __game.step(1 / 30);
        }
      }, [cond]);
      await page.evaluate((l) => { __game.manual(true); __game.seed(l * 5); __bot.reset(); __game.start(l); }, level);
      await go('s.z < -14'); await shot(`L${level}-run`, 1600);
      await go("g.upcoming().some(u => u.type==='fork' && s.z-u.z < 27 && s.z-u.z > 0)"); await shot(`L${level}-fork`, 300);
      await shot(`L${level}-fork2`, 800);
      if (level === 1 || level === 4) {
        await go("g.upcoming().some(u => u.type==='fork' && s.z-u.z < 8 && s.z-u.z > 0)"); await shot(`L${level}-fork-near`, 1600);
        await go("g.upcoming().some(u => u.type==='gate' && s.z-u.z < 16 && s.z-u.z > 8)"); await shot(`L${level}-gate`, 1600);
        await go('s.boss && !s.boss.mini'); await shot(`L${level}-warning`, 500);
        await go("s.boss && !s.boss.mini && g.upcoming().some(u => u.type==='danger' && u.t > u.warn*0.6)"); await shot(`L${level}-boss`, 1500);
        await page.evaluate(() => __game.setPaused(true)); await shot(`L${level}-pause`); await page.evaluate(() => __game.setPaused(false));
        await go("s.over==='win'"); await shot(`L${level}-kill`, 300);
        await go("s.screen!=='game'"); await shot(`L${level}-win`, 2200);
      } else {
        if (level > 1) { await page.evaluate((l) => { __game.seed(l); __bot.reset(); __game.start(l); }, level); await go('s.boss && s.boss.mini && s.boss.time > 1'); await shot(`L${level}-mini`, 1500); }
        await go('s.boss && !s.boss.mini && s.boss.time > 2'); await shot(`L${level}-boss`, 1500);
      }
    }
    await page.evaluate(() => { __game.manual(false); });
    await page.evaluate(() => __bot.run({ level: 4, policy: 'worst', seed: 2 })); await shot('lose', 1200);
    if (errors.length) console.log(name, errors);
  }
  await br.close(); await srv.close();
  console.log(OUT);
})();
