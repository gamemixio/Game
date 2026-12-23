// Общие помощники тестов: статический сервер (игра из подпапки /Game/), браузер, боты.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { Fake, playerFrom, SERVER } = require('./fake-server.cjs');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

function serve(root = ROOT) {
  const misses = [];
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let file = url.startsWith('/Game/') ? path.join(root, url.slice(6)) : null;
    if (file && url.endsWith('/')) file = path.join(file, 'index.html');
    // папка без косой черты - переход, как на GitHub Pages
    if (file?.startsWith(root) && !url.endsWith('/') && fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      res.writeHead(301, { Location: url + '/' }); res.end(); return;
    }
    if (!file || !file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      misses.push(url); res.writeHead(404); res.end('nope'); return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({
    srv, misses, port: srv.address().port, url: `http://localhost:${srv.address().port}/Game/`,
    close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }),
  })));
}

// последнее правило: даже забытый перехват не пустит тест на настоящий сервер
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--host-resolver-rules=MAP *.supabase.co ~NOTFOUND'] });
const PIXEL = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ru-RU' };

// Открывает игру в новом контексте; собирает ошибки и внешние запросы.
// account: false - без регистрации (экран ника). fake - своя заглушка сервера.
// netErrors: тест сам устраивает сбои, сообщения браузера о них - не ошибки.
async function open(browser, server, { ctx = {}, init, save, sw = false, seed, account = true, fake = new Fake(), netErrors = false, hooks = true } = {}) {
  const context = await browser.newContext({ ...PIXEL, serviceWorkers: sw ? 'allow' : 'block', ...ctx });
  await context.route(SERVER + '/**', (route) => fake.handle(route).catch(() => {}));
  let uid = null;
  if (account) {
    uid = fake.user();
    fake.players.set(uid, playerFrom(save, uid));
    const auth = { uid, access: `at.${uid}.1`, refresh: `rt.${uid}.1`, until: Date.now() + 36e5 };
    await context.addInitScript(([a, p]) => {
      if (sessionStorage.getItem('__account')) return;
      try {
        localStorage.setItem('levelupper.auth.v1', a);
        localStorage.setItem('levelupper.account.v1', p);
        sessionStorage.setItem('__account', '1');
      } catch { /* тест без localStorage */ }
    }, [JSON.stringify(auth), JSON.stringify({ uid, player: fake.players.get(uid) })]);
  }
  if (save !== undefined) await context.addInitScript((s) => {
    if (!sessionStorage.getItem('__seeded')) { localStorage.setItem('levelupper.save.v1', s); sessionStorage.setItem('__seeded', '1'); }
  }, typeof save === 'string' ? save : JSON.stringify(save));
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  // у кнопок бесконечный «пульс» — Playwright не дождётся стабильности
  const click = page.click.bind(page);
  page.click = (s, o) => click(s, { force: true, ...o });
  const errors = [], external = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !(netErrors && m.text().startsWith('Failed to load resource'))) errors.push('console: ' + m.text());
  });
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(server.url.replace('/Game/', '')) && !u.startsWith(SERVER + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u); });
  // под нагрузкой (несколько браузеров с программной графикой) загрузка бывает долгой
  await page.goto(server.url, { timeout: 120000 });
  await page.waitForFunction((want) => window.__game && window.__game.state().screen === want, account ? 'home' : 'nick', { timeout: 120000 });
  await page.evaluate(() => __game.netIdle()); // первая синхронизация не должна прийти посреди теста
  await page.evaluate(BOT);
  if (uid && hooks) await page.evaluate(SERVER_HOOKS, [SERVER, uid]);
  if (seed) await page.evaluate((s) => __game.seed(s), seed);
  return { context, page, errors, external, fake, uid, close: () => context.close() };
}

// giveCoins и resetSave из тестов меняют и «сервер», иначе синхронизация вернула бы старое.
const SERVER_HOOKS = ([url, uid]) => {
  const g = window.__game, give = g.giveCoins, reset = g.resetSave;
  const tell = (path, body) => fetch(url + path, { method: 'POST', body: JSON.stringify({ uid, ...body }) }).then(() => {});
  g.giveCoins = (n) => { give(n); return tell('/__test/give', { n }); };
  g.resetSave = async () => { await g.netIdle(); await tell('/__test/reset', {}); reset(); };
};

// Бот живёт в странице. Политики: smart (side: big|small|sign), idle, worst.
const BOT = `(() => {
  const g = window.__game;
  const log = g.audio.log;
  window.__snd = [];
  log.push = function (n) { window.__snd.push(n); return Array.prototype.push.call(this, n); };
  const mem = { fork: null };
  // обойти ближайшие препятствия: свободный x, ближайший к желаемому
  function avoid(x) {
    const s = g.state(), up = g.upcoming();
    const near = up.filter((u) => u.type === 'obstacle' && s.z - u.z > -1.3 && s.z - u.z < 8);
    if (!near.length) return x;
    const first = Math.min(...near.map((u) => s.z - u.z));
    const row = near.filter((u) => s.z - u.z < first + 4);
    const free = (v) => row.every((u) => v < u.from - 0.35 || v > u.to + 0.35);
    const want = x === null ? s.x : x;
    const nearest = (to, ok) => {
      for (let off = 0; off <= 7.8; off += 0.1) {
        for (const v of [to - off, to + off]) if (Math.abs(v) <= 3.9 && ok(v)) return v;
      }
      return null;
    };
    // вплотную к ряду - только внутри своего прохода, не лезть сквозь препятствие в соседний
    const mine = first < 4 ? nearest(s.x, free) : null;
    const same = (v) => { for (let p = Math.min(v, mine); p <= Math.max(v, mine); p += 0.1) if (!free(p)) return false; return free(v); };
    const v = nearest(want, mine === null ? free : same);
    if (v !== null) return v;
    return x;
  }
  function decide(o) {
    const x = pick(o);
    return o.policy === 'idle' || o.policy === 'worst' ? x : avoid(x);
  }
  function pick(o) {
    const s = g.state(), up = g.upcoming(), hz = s.z;
    const ahead = (u) => hz - u.z;
    const zones = up.filter((u) => u.type === 'danger');
    const worst = o.policy === 'worst';
    if (zones.length) {
      let best = s.x, bc = 1e9;
      for (let x = -3.9; x <= 3.91; x += 0.2) {
        let c = Math.abs(x - s.x) * 0.1;
        for (const z of zones) {
          const hit = Math.abs(x - z.x) < z.radius + 0.35;
          if (hit) c += worst ? -10 : 5 + 20 * Math.min(1, z.t / z.warn);
        }
        if (c < bc) { bc = c; best = x; }
      }
      return best;
    }
    if (o.policy === 'idle') return null;
    if (s.boss && !worst) return 0; // как игрок: целится в босса
    const forks = up.filter((u) => u.type === 'fork' && ahead(u) < 30);
    if (forks.length === 2) {
      const d = hz - ahead(forks[0]);
      if (!mem.fork || Math.abs(mem.fork.z - forks[0].z) > 1) {
        const big = forks[0].zombies > forks[1].zombies ? forks[0] : forks[1];
        const small = big === forks[0] ? forks[1] : forks[0];
        let pick = o.side === 'small' ? small : o.side === 'sign' ? (big.danger ? small : big) : big;
        if (worst) pick = big;
        mem.fork = { z: forks[0].z, x: pick.x, end: forks[0].z - 44 };
      }
    }
    if (mem.fork && hz > mem.fork.end && hz - mem.fork.z < 12) return mem.fork.x;
    const gates = up.filter((u) => u.type === 'gate' && ahead(u) < 14 && ahead(u) > 0);
    if (gates.length) {
      const z = gates[0].z, pair = gates.filter((u) => u.z === z);
      const pick = pair.find((u) => u.good !== worst) || pair[0];
      return pick.x;
    }
    const orbs = up.filter((u) => u.type === 'orb' && ahead(u) > 0.2 && ahead(u) < 12);
    const want = orbs.find((u) => (worst ? !u.good : u.good));
    let x = want ? want.x : s.x;
    if (!worst) for (const b of orbs.filter((u) => !u.good && ahead(u) < 6)) if (Math.abs(x - b.x) < 1.2) x = b.x + (b.x > 0 ? -1.6 : 1.6);
    return x;
  }
  window.__bot = {
    decide,
    reset() { mem.fork = null; },
    // прогон уровня только логикой
    run(o) {
      g.manual(true); if (o.seed) g.seed(o.seed); mem.fork = null; window.__snd.length = 0;
      g.start(o.level);
      let t = 0, maxZ = 0, bossT = 0, fury = false;
      const first = window.__snd.length;
      while (t < 400) {
        const s = g.state();
        if (s.screen !== 'game') break;
        const x = decide(o);
        if (x !== null) g.setTargetX(x);
        g.step(0.1); t += 0.1;
        const b = g.state().boss;
        if (b && !b.mini) bossT = Math.max(bossT, b.time);
        maxZ = Math.max(maxZ, g.state().zombiesAlive);
        if (o.until && o.until(g.state())) break;
      }
      const s = g.state();
      return { screen: s.screen, t: Math.round(t), hp: Math.round(s.hp), maxHp: s.maxHp, lvl: s.heroLevel, weapon: s.weapon,
        progress: s.progress, bossT: Math.round(bossT), maxZ, coins: s.coins, snd: [...new Set(window.__snd)] };
    },
  };
})()`;

// Настоящие касания через CDP.
async function touch(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p[0], y: p[1], id: p[2] ?? 1 })) });
  return {
    cdp,
    start: (...pts) => send('touchStart', pts),
    move: (...pts) => send('touchMove', pts),
    end: (...pts) => send('touchEnd', pts),
    cancel: () => send('touchCancel', []),
    async tap(sel) {
      const b = await page.locator(sel).boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await send('touchStart', [[x, y]]); await send('touchEnd', []);
    },
  };
}

// Управляемые кадры и счётчики ресурсов видеокарты.
const FAKE_RAF = `(() => {
  const native = window.requestAnimationFrame.bind(window);
  const q = [];
  window.__fake = false;
  window.requestAnimationFrame = (cb) => (window.__fake ? q.push(cb) : native(cb));
  window.__tick = (now) => { for (const cb of q.splice(0)) cb(now); };
  window.__gl = { programs: 0, textures: 0, buffers: 0 };
  const P = WebGL2RenderingContext.prototype;
  for (const [fn, key] of [['createProgram', 'programs'], ['createTexture', 'textures'], ['createBuffer', 'buffers']]) {
    const orig = P[fn];
    P[fn] = function (...a) { window.__gl[key]++; return orig.apply(this, a); };
  }
})()`;

module.exports = { serve, launch, open, touch, BOT, FAKE_RAF, PIXEL, ROOT, Fake, playerFrom, SERVER };
