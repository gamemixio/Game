// Паузы без событий и доход за уровень: node tests/gaps.cjs [папка игры «до»]
const H = require('./helpers.cjs');

// Бот проходит уровень, а здесь меряется самая долгая пауза. Событие - то, что рядом:
// собираемое/ворота/оружие/препятствие у героя, зомби под огнём, бой с боссом.
const PROBE = `window.__gaps = (o) => {
  const RANGE = { stone: 19, spear: 21, bow: 23, crossbow: 24, boomerang: 15, shotgun: 15, freezer: 20, lightning: 20, mortar: 24, laser: 27 }; // молния бьёт в тот же миг, как зомби вошёл в дальность: берём с запасом на шаг
  const g = window.__game;
  g.manual(true); g.seed(o.seed); __bot.reset(); g.start(o.level);
  const DT = 1 / 30;
  let t = 0, last = 0, max = 0, at = 0, from = 0;
  while (t < 400) {
    const s = g.state();
    if (s.screen !== 'game' || s.over) break;
    const up = g.upcoming();
    const busy = !!s.boss || up.some((u) => {
      const a = s.z - u.z;
      if (u.type === 'zombie') return a > -1 && a <= (RANGE[s.weapon] || 19); // по нему уже стреляют
      return (u.type === 'orb' || u.type === 'gate' || u.type === 'weapon' || u.type === 'obstacle') && a <= 2; // магнит подбирает метров с двух
    });
    if (busy) { if (t - last > max) { max = t - last; at = from; } last = t; from = -s.z; }
    const x = __bot.decide(o);
    if (x !== null) g.setTargetX(x);
    g.step(DT); t += DT;
  }
  for (let i = 0; i < 100 && g.state().screen === 'game'; i++) g.step(0.1);
  return { gap: max, at: Math.round(at), win: g.state().screen === 'win', coins: g.save().coins };
};`;

async function measure(browser, root, { level, seed, side, up = 3 }) {
  const server = await H.serve(root);
  const save = { coins: 0, unlocked: 6, stars: [0, 0, 0, 0, 0, 0], upgrades: { damage: up, health: up, rate: up, magnet: 0 }, music: false, sound: false };
  const { page, errors, close } = await H.open(browser, server, { save });
  await page.evaluate(PROBE);
  const res = await page.evaluate((o) => __gaps(o), { level, seed, side, policy: 'smart' });
  await close(); await server.close();
  if (errors.length) throw new Error(errors.join('\n'));
  return res;
}

// прокачка ставится прямо в сохранении игры, без перезагрузки страницы
const RUN = async ({ level, seed, side, up }) => {
  const { data } = await import('./js/game/save.js');
  Object.assign(data, { coins: 0, unlocked: 6, music: false, sound: false });
  Object.assign(data.upgrades, { damage: up, health: up, rate: up, magnet: 0 });
  return __gaps({ level, seed, side, policy: 'smart' });
};

// все прогоны одной версии игры на одной странице
async function table(browser, root, seeds, up = 3) {
  const server = await H.serve(root);
  const { page } = await H.open(browser, server);
  await page.evaluate(PROBE);
  const out = [];
  for (let level = 1; level <= 6; level++) {
    const row = { level, gap: 0, at: 0, runs: 0, wins: 0, coins: 0, winCoins: 0 };
    for (let i = 1; i <= seeds; i++) for (const side of ['small', 'big']) {
      const r = await page.evaluate(RUN, { level, seed: i * 7919, side, up });
      row.runs++; row.coins += r.coins;
      if (r.win) { row.wins++; row.winCoins += r.coins; }
      if (r.gap > row.gap) { row.gap = r.gap; row.at = r.at; }
    }
    out.push(row);
  }
  await server.close();
  return out;
}

module.exports = { PROBE, measure, table };

if (require.main === module) (async () => {
  const browser = await H.launch();
  const before = process.argv[2], seeds = Number(process.argv[3] || 6);
  for (const up of [0, 3]) {
    const a = before ? await table(browser, before, seeds, up) : null;
    const b = await table(browser, H.ROOT, seeds, up);
    console.log(`\nпрокачка ${up}/${up}/${up}: ур. | макс. пауза, с (где, м) | побед | монет за забег | монет за победу`);
    const f = (r) => r && `${r.gap.toFixed(1)}@${r.at} | ${r.wins}/${r.runs} | ${Math.round(r.coins / r.runs)} | ${r.wins ? Math.round(r.winCoins / r.wins) : '-'}`;
    b.forEach((r, i) => console.log(`L${r.level}  ${a ? 'до ' + f(a[i]) + '   ->   после ' : ''}${f(r)}`));
  }
  await browser.close();
})();
