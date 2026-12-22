// Отчёт о балансе (не тест): node tests/sim.cjs [кол-во сидов]
const H = require('./helpers.cjs');
(async () => {
  const srv = await H.serve(), br = await H.launch();
  const N = Number(process.argv[2] || 8);
  const { page, errors } = await H.open(br, srv);
  for (let level = 1; level <= 6; level++) {
    for (const [name, o] of [['big', { policy: 'smart', side: 'big' }], ['small', { policy: 'smart', side: 'small' }], ['sign', { policy: 'smart', side: 'sign' }], ['idle', { policy: 'idle' }], ['worst', { policy: 'worst' }]]) {
      const rs = [];
      for (let i = 1; i <= N; i++) rs.push(await page.evaluate((o) => __bot.run(o), { ...o, level, seed: i * 7919 }));
      const w = rs.filter((r) => r.screen === 'win');
      const avg = (a, f) => (a.length ? Math.round(a.reduce((s, r) => s + f(r), 0) / a.length) : '-');
      console.log(`L${level} ${name.padEnd(5)} win ${w.length}/${N} hp%=${avg(w, (r) => 100 * r.hp / r.maxHp)} t=${avg(rs, (r) => r.t)} boss=${avg(w, (r) => r.bossT)} lvl=${avg(rs, (r) => r.lvl)} weapons=${[...new Set(rs.map((r) => r.weapon))]} stuck=${rs.filter((r) => r.screen === 'game').length}`);
    }
  }
  console.log('errors', errors);
  await br.close(); await srv.close();
})();
