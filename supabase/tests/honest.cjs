// Записывает честные забеги бота в honest.json: тесты сервера проверяют, что ни один не срезан.
// Запуск (нужен playwright, как для tests/): node supabase/tests/honest.cjs
const fs = require('fs');
const path = require('path');
const H = require('../../tests/helpers.cjs');

(async () => {
  const server = await H.serve(), browser = await H.launch();
  const save = { coins: 0, unlocked: 6, stars: [1, 1, 1, 1, 1, 1], upgrades: { damage: 10, health: 10, rate: 8, magnet: 5 }, music: false, sound: false };
  const { page, errors } = await H.open(browser, server, { ctx: { viewport: { width: 120, height: 240 } }, save });
  await page.evaluate(async () => {
    const { data } = await import('./js/game/save.js');
    const { generate } = await import('./js/game/endless.js');
    const g = window.__game;
    // сид, на котором у уровня выпадает «монетный дождь» (если он там бывает)
    const coinSeed = (n) => { for (let s = 1; s < 500; s++) if (n > 6 && generate(s, n).mods.includes('coins')) return s; return null; };
    window.__honest = (level, seed, policy, weak, coinsMod) => {
      const rs = coinsMod ? coinSeed(level) : seed * 7919 + 13;
      if (!rs) return [];
      Object.assign(data.upgrades, weak ? { damage: 0, health: 0, rate: 0, magnet: 0 } : { damage: 10, health: 10, rate: 8, magnet: 5 });
      data.runSeed = rs; data.unlocked = level;
      g.manual(true); g.seed(seed); __bot.reset(); g.start(level);
      const before = g.save().coins, out = [];
      let t = 0, state = g.state();
      const quits = [3, 6, 12, 25, 45];
      while (t < 400 && g.state().screen === 'game' && !g.state().over) {
        const x = __bot.decide({ policy, side: seed % 2 ? 'big' : 'sign' });
        if (x !== null) g.setTargetX(x);
        g.step(0.1); t += 0.1; state = g.state();
        // выход из уровня посередине: монеты и время на этот миг
        if (!state.over && quits.length && t >= quits[0]) {
          const q = quits.shift();
          out.push({ level, result: 'quit', coins: state.coins - before, progress: state.progress, duration: q - 0.2 });
        }
      }
      const over = g.state().over;
      if (!over) return out;
      const reward = g.save().coins - before;
      const bonus = over === 'win' ? 40 + Math.min(level, 10) * 20 : Math.round(10 + Math.min(level, 10) * 8 * state.progress);
      // игра не считает время «замираний»: берём на секунду меньше, это строже к серверным пределам
      out.push({ level, result: over, coins: reward - bonus, progress: state.progress, duration: Math.round((t - 1) * 10) / 10, reward });
      return out;
    };
  });
  const runs = [];
  const add = async (...a) => runs.push(...await page.evaluate((x) => __honest(...x), a));
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 17, 20, 27, 30, 33, 50, 100]) {
    for (const s of [1, 2]) await add(n, s, 'smart', false, false);
    await add(n, 3, 'smart', false, true);
    await add(n, 4, 'worst', true, false);
    await add(n, 5, 'idle', true, false);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  fs.writeFileSync(path.join(__dirname, 'honest.json'), '[\n' + runs.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n');
  const n = (f) => runs.filter(f).length;
  console.log(`забегов ${runs.length}: побед ${n((r) => r.result === 'win')}, проигрышей ${n((r) => r.result === 'lose')}, выходов ${n((r) => r.result === 'quit')}, самая ранняя смерть ${Math.min(...runs.filter((r) => r.result === 'lose').map((r) => r.duration))} с`);
  await browser.close(); await server.close();
})();
