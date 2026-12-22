// Замеры плавности и FPS: node tests/perf.cjs [корень игры]  (около минуты).
// Всё считается в headless Chromium на SwiftShader (без видеокарты): абсолютные
// FPS и миллисекунды годятся только для сравнения "до/после" на одной машине.
const fs = require('fs');
const path = require('path');
const { ROOT, serve, open, launch, BOT, FAKE_RAF: INIT } = require('./helpers.cjs');

const SPEED = 8.2; // HERO.speed, м/с

// В любую версию игры добавляется чтение того, что реально нарисовано.
// автокачество отключено, чтобы обе версии рисовали в одном разрешении
const PROBE = '\nwatchFps = () => {};\nwindow.__probe = () => ({ x: hero.group.position.x, z: hero.group.position.z });\n';

async function session(browser, server, root, o = {}) {
  const s = await open(browser, server, { init: INIT, ...o });
  const src = fs.readFileSync(path.join(root, 'js/game/world.js'), 'utf8') + PROBE;
  await s.page.route('**/js/game/world.js', (r) => r.fulfill({ contentType: 'text/javascript', body: src }));
  await s.page.reload();
  await s.page.waitForFunction(() => window.__game?.state().screen === 'home', null, { timeout: 60000 });
  await s.page.evaluate(BOT);
  return s;
}

// Доля кадров, где видимое смещение героя отличается от ожидаемого больше чем на 20%.
function smoothness({ hz, ms, speed }) {
  const g = __game;
  g.seed(3); g.start(1); g.setTargetX(0);
  let t = 1000;
  const at = (i) => (ms ? Math.round(t + i * 1000 / hz) : t + i * 1000 / hz);
  let prev = null, bad = 0, still = 0, n = 0;
  t = performance.now() + 100;
  for (let i = 0; i < 180; i++) {
    __tick(at(i));
    const z = __probe().z;
    if (i >= 30) {
      const d = prev - z, want = speed / hz;
      if (Math.abs(d - want) > 0.2 * want) bad++;
      if (d < want * 0.05) still++;
      n++;
    }
    prev = z;
  }
  return { bad: +(100 * bad / n).toFixed(1), still: +(100 * still / n).toFixed(1) };
}

// Весь уровень кадрами по 1/30 с (по 2 шага логики на кадр), время JS на кадр.
function fullRun({ level }) {
  const g = __game;
  g.seed(5); __bot.reset();
  const t0 = performance.now();
  g.start(level);
  const startMs = performance.now() - t0;
  let now = performance.now() + 100;
  const times = [];
  let calls = 0, base = null;
  for (let i = 0; i < 6000 && g.state().screen === 'game'; i++) {
    if (i % 3 === 0) { const x = __bot.decide({ policy: 'smart', side: 'sign' }); if (x !== null) g.setTargetX(x); }
    now += 1000 / 30;
    const a = performance.now();
    __tick(now);
    const ms = performance.now() - a;
    if (i === 1) base = { ...__gl };
    if (i > 1) times.push(ms);
    if (i % 5 === 0) calls = Math.max(calls, g.renderInfo().calls);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const q = (p) => +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))].toFixed(1);
  return {
    startMs: Math.round(startMs), frames: times.length, screen: g.state().screen, progress: +g.state().progress.toFixed(2),
    avg: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1), p95: q(0.95), p99: q(0.99), max: q(1), calls,
    newPrograms: __gl.programs - base.programs, newTextures: __gl.textures - base.textures, newBuffers: __gl.buffers - base.buffers,
  };
}

// Время одного шага логики без отрисовки.
function logicCost({ level }) {
  const g = __game;
  g.manual(true); g.seed(5); __bot.reset(); g.start(level);
  let ms = 0, n = 0;
  for (let i = 0; i < 1200 && g.state().screen === 'game'; i++) {
    const x = __bot.decide({ policy: 'smart', side: 'big' });
    if (x !== null) g.setTargetX(x);
    const a = performance.now();
    g.step(0.1);
    ms += performance.now() - a; n += 6;
  }
  g.manual(false);
  return +(ms / n).toFixed(3);
}

// Настоящий цикл кадров.
function live({ level, seconds }) {
  return new Promise((done) => {
    const g = __game;
    g.seed(5); __bot.reset(); g.start(level);
    const d = [];
    let prev = 0, first = 0;
    const loop = (t) => {
      if (!first) first = t;
      if (prev) d.push(t - prev);
      prev = t;
      const x = __bot.decide({ policy: 'smart', side: 'sign' });
      if (x !== null) g.setTargetX(x);
      if (t - first < seconds * 1000 && g.state().screen === 'game') requestAnimationFrame(loop);
      else {
        // первые кадры - переход с меню на уровень, отдельно от рывков на бегу
        const run = +Math.max(...d.slice(5)).toFixed(1);
        d.sort((a, b) => a - b);
        done({ canvas: document.getElementById('game').width, maxInRun: run,  fps: +(1000 * d.length / (t - first)).toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), max: +d[d.length - 1].toFixed(1) });
      }
    };
    requestAnimationFrame(loop);
  });
}

(async () => {
  const root = path.resolve(process.argv[2] || ROOT);
  const server = await serve(root), browser = await launch();
  const MAX = { coins: 0, unlocked: 6, stars: [0, 0, 0, 0, 0, 0], upgrades: { damage: 10, health: 10, rate: 8, magnet: 5 } };
  const small = { viewport: { width: 195, height: 422 } };
  const out = { root };

  let s = await session(browser, server, root, { save: MAX, ctx: small });
  await s.page.evaluate(() => { window.__fake = true; });
  await s.page.waitForTimeout(100);
  out.smooth = {};
  for (const [name, o] of [['60 Гц', { hz: 60 }], ['60 Гц, время до 1 мс', { hz: 60, ms: true }],
    ['90 Гц', { hz: 90 }], ['120 Гц', { hz: 120 }], ['120 Гц, время до 1 мс', { hz: 120, ms: true }]]) {
    out.smooth[name] = await s.page.evaluate(smoothness, { ...o, speed: SPEED });
  }
  await s.close();

  for (const level of [4]) {
    s = await session(browser, server, root, { save: MAX, ctx: small });
    await s.page.evaluate(() => { window.__fake = true; });
    await s.page.waitForTimeout(100);
    const cdp = await s.context.newCDPSession(s.page);
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576; };
    const before = await heap();
    out['run' + level] = await s.page.evaluate(fullRun, { level });
    out['run' + level].heapGrowthMB = +((await heap()) - before).toFixed(1);
    if (s.errors.length) out.errors = s.errors;
    await s.close();
  }

  s = await session(browser, server, root, { save: MAX, ctx: small });
  out.logicMsPerStep = await s.page.evaluate(logicCost, { level: 6 });
  out.live = await s.page.evaluate(live, { level: 2, seconds: 6 });
  await s.close();

  console.log(JSON.stringify(out, null, 1));
  await browser.close();
  await server.close();
})();
