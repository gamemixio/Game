const assert = require('assert');
// Прогон с отрисовкой: каждые 0.5 игровых секунды даём браузеру нарисовать кадр.
async function rendered(o) {
  const g = __game, frame = () => new Promise((r) => requestAnimationFrame(r));
  g.manual(true); g.seed(o.seed); __bot.reset(); g.start(o.level);
  let calls = 0;
  for (let i = 0; i < 1500 && g.state().screen === 'game'; i++) {
    const x = __bot.decide({ policy: 'smart', side: o.side });
    if (x !== null) g.setTargetX(x);
    g.step(0.1);
    if (i % o.every === 0) { await frame(); calls = Math.max(calls, g.renderInfo().calls); }
  }
  return { calls, screen: g.state().screen };
}
const MAX = { coins: 0, unlocked: 6, stars: [0, 0, 0, 0, 0, 0], upgrades: { damage: 10, health: 10, rate: 8, magnet: 5 } };
const small = { viewport: { width: 195, height: 422 } };

module.exports = [
  ['не более 200 draw calls на всех 6 уровнях (развилки с большой толпой)', async ({ open }) => {
    const { page } = await open({ save: MAX, ctx: small });
    const out = [];
    for (let level = 1; level <= 6; level++) out.push((await page.evaluate(rendered, { level, seed: 4, side: 'big', every: 5 })).calls);
    assert(out.every((c) => c <= 200), 'максимум по уровням: ' + out);
    return 'максимум по уровням: ' + out;
  }],
  ['10 забегов подряд: геометрии, текстуры и память JS не растут', async ({ open }) => {
    const { page } = await open({ save: MAX, ctx: small });
    const cdp = await page.context().newCDPSession(page);
    const snap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      const i = await page.evaluate(() => { document.querySelector('#btn-win-home').click(); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(__game.renderInfo())))); });
      return { geo: i.geometries, tex: i.textures, mb: usedSize / 1048576, nodes: await page.evaluate(() => document.getElementsByTagName('*').length) };
    };
    const hist = [];
    for (let i = 0; i < 10; i++) {
      await page.evaluate(rendered, { level: 2 + (i % 2), seed: 9 + (i % 2), side: 'sign', every: 10 });
      hist.push(await snap());
    }
    const a = hist[3], b = hist[9];
    const txt = hist.map((h) => `${h.geo}/${h.tex}/${h.mb.toFixed(0)}МБ`).join(' ');
    assert(b.geo <= a.geo + 15 && b.tex <= a.tex + 5 && b.mb < a.mb + 8 && b.nodes <= a.nodes + 20, 'рост: ' + txt);
    return txt;
  }],
];
