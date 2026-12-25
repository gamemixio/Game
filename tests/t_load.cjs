const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { ROOT, serve, open: rawOpen } = require('./helpers.cjs');

const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));

module.exports = [
  ['загрузка из /Game/ без ошибок, 404 и внешних запросов', async ({ open, server }) => {
    server.misses.length = 0;
    const { page, external } = await open();
    await page.waitForTimeout(1500);
    assert.deepStrictEqual(external, []);
    assert.deepStrictEqual(server.misses, []);
    assert.strictEqual(await page.locator('#screen-loading').isVisible(), false);
  }],
  ['контракт HTML и window.__game', async ({ open }) => {
    const { page } = await open();
    const miss = await page.evaluate(() => {
      const ids = 'game ui screen-loading screen-home home-coins btn-play home-level btn-levels btn-shop btn-music btn-sound screen-levels levels-grid btn-levels-back screen-shop shop-coins shop-list btn-shop-back hud hud-progress hud-level hud-xp hud-hp hud-hp-text hud-weapon hud-weapon-name hud-coins btn-pause boss-bar boss-name boss-hp toast tutorial warning flash screen-pause btn-resume btn-pause-retry btn-pause-home btn-pause-music btn-pause-sound screen-win win-title win-stars win-coins btn-next btn-win-home screen-lose lose-tip lose-coins btn-retry btn-lose-shop btn-lose-home'.split(' ');
      const miss = ids.filter((i) => !document.getElementById(i));
      for (const f of ['state', 'start', 'setPaused', 'manual', 'step', 'setTargetX', 'upcoming', 'resetSave', 'save', 'giveCoins', 'seed'])
        if (typeof __game[f] !== 'function') miss.push('__game.' + f);
      for (const k of 'screen level hp maxHp heroLevel xp weapon x z progress zombiesAlive boss coins era over'.split(' '))
        if (!(k in __game.state())) miss.push('state.' + k);
      document.querySelector('#btn-levels').click();
      if (document.querySelectorAll('#levels-grid button.level-card[data-level][data-theme] .stars i.star').length !== 18) miss.push('level-card');
      document.querySelector('#btn-levels-back').click();
      document.querySelector('#btn-shop').click();
      if (document.querySelectorAll('#shop-list button.shop-item[data-upgrade] :is(.shop-name,.shop-lvl,.shop-price)').length !== 12) miss.push('shop-item');
      return miss;
    });
    assert.deepStrictEqual(miss, []);
  }],
  ['манифест пригоден для установки (scope, start_url, реальные размеры иконок)', async ({ open, server }) => {
    const { page } = await open();
    const m = await (await fetch(server.url + 'manifest.webmanifest')).json();
    for (const k of ['start_url', 'scope']) assert.strictEqual(new URL(m[k], server.url + 'manifest.webmanifest').pathname, '/Game/', k);
    for (const i of m.icons) {
      const d = fs.readFileSync(path.join(ROOT, i.src));
      assert.strictEqual(`${d.readUInt32BE(16)}x${d.readUInt32BE(20)}`, i.sizes, i.src);
    }
    assert(m.icons.some((i) => i.sizes === '192x192') && m.icons.some((i) => i.purpose === 'maskable'));
    const cdp = await page.context().newCDPSession(page);
    const man = await cdp.send('Page.getAppManifest');
    assert.deepStrictEqual(man.errors, []);
    const inst = await cdp.send('Page.getInstallabilityErrors');
    const real = inst.installabilityErrors.filter((e) => e.errorId !== 'in-incognito');
    assert.deepStrictEqual(real, []);
  }],
  ['список precache в sw.js полный и без лишнего', async () => {
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const listed = [...sw.matchAll(/^\s+'\.\/([^']+)',?$/gm)].map((m) => m[1]);
    assert.deepStrictEqual(listed.filter((f) => !fs.existsSync(path.join(ROOT, f))), []);
    const need = ['assets', 'js', 'vendor', 'css'].flatMap(walk).filter((f) => !/\.txt$|LICENSE$/.test(f));
    assert.deepStrictEqual(need.filter((f) => !listed.includes(f)), []);
  }],
  ['сервис-воркер не кладёт админку в кэш игры', async ({ browser }) => {
    const server = await serve();
    const s = await rawOpen(browser, server, { sw: true });
    try {
      await s.page.evaluate(() => navigator.serviceWorker.ready);
      await s.page.reload();
      await s.page.waitForFunction(() => navigator.serviceWorker.controller && window.__game?.state().screen === 'home', null, { timeout: 60000 });
      const cached = await s.page.evaluate(async () => {
        const files = ['admin/', 'admin/index.html', 'admin/admin.js', 'admin/admin.css', 'README.md'];
        for (const f of files) await fetch('./' + f);
        await new Promise((r) => setTimeout(r, 500));
        const out = [];
        for (const f of files) if (await caches.match('./' + f)) out.push(f);
        return out;
      });
      assert.deepStrictEqual(cached, ['README.md']); // прочее кэшируется как раньше
      assert.deepStrictEqual(s.errors, []);
      // переходы по адресу: админку сервис-воркер не трогает (и без косой черты), похожие адреса - как раньше
      const tab = await s.context.newPage();
      const open = async (path) => { const r = await tab.goto(server.url + path); return [new URL(tab.url()).pathname, r.status(), r.fromServiceWorker()]; };
      assert.deepStrictEqual(await open('admin'), ['/Game/admin/', 200, false]);
      assert.deepStrictEqual(await open('admin?x=1'), ['/Game/admin/', 200, false]);
      assert.deepStrictEqual(await open('administrator'), ['/Game/administrator', 404, true]);
      assert.deepStrictEqual(await open('admin.html'), ['/Game/admin.html', 404, true]);
    } finally { await s.close(); await server.close(); }
  }],
  ['щипок и двойной тап гасятся; холст следует за своим размером; потеря WebGL переживается', async ({ browser }) => {
    const server = await serve();
    const s = await rawOpen(browser, server);
    try {
      await s.page.waitForFunction(() => window.__game?.state().screen === 'home', null, { timeout: 60000 });
      const r = await s.page.evaluate(() => {
        const stopped = (type, target) => { const e = new Event(type, { bubbles: true, cancelable: true }); target.dispatchEvent(e); return e.defaultPrevented; };
        const c = document.querySelector('canvas');
        const nick = document.getElementById('nick-input');
        return [stopped('gesturestart', c), stopped('selectstart', c), stopped('selectstart', nick), (() => { const el = document.getElementById('shop-list'); const e = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [new Touch({ identifier: 2, target: el, clientX: 9, clientY: 99 })] }); el.dispatchEvent(e); return e.defaultPrevented; })()];
      });
      assert.deepStrictEqual(r, [true, true, false, false]);
      const tap = (sel) => s.page.evaluate((sel) => {
        const el = document.querySelector(sel);
        const touch = () => new Touch({ identifier: 1, target: el, clientX: 5, clientY: 5 });
        return [0, 1].map(() => {
          el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch()] }));
          const e = new TouchEvent('touchend', { bubbles: true, cancelable: true, changedTouches: [touch()] });
          el.dispatchEvent(e); return e.defaultPrevented;
        });
      }, sel);
      assert.deepStrictEqual(await tap('canvas'), [false, true]);
      await s.page.waitForTimeout(400);
      assert.deepStrictEqual(await tap('#btn-levels'), [false, false]);
      // холст стал ниже без события resize окна (панели, стили)
      await s.page.addStyleTag({ content: 'canvas { height: 300px !important; }' });
      await s.page.waitForFunction(() => { const c = document.querySelector('canvas'); return Math.abs(c.width / c.height - c.clientWidth / c.clientHeight) < 0.01 && c.clientHeight === 300; });
      const restored = await s.page.evaluate(async () => {
        const c = document.querySelector('canvas'), gl = c.getContext('webgl2'), ext = gl.getExtension('WEBGL_lose_context');
        const wait = () => new Promise((r) => setTimeout(r, 600));
        ext.loseContext(); await wait(); ext.restoreContext(); await wait();
        const before = __game.state().screen;
        return [gl.isContextLost(), before];
      });
      assert.deepStrictEqual(restored, [false, 'home']);
      await s.page.waitForTimeout(500);
      const shot = await s.page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 200 } });
      assert(shot.length > 3000, 'после восстановления чёрный экран ' + shot.length);
      assert.deepStrictEqual(s.errors, []);
    } finally { await s.close(); await server.close(); }
  }],
  ['офлайн после первой загрузки (сервер выключен)', async ({ browser }) => {
    const server = await serve();
    const s = await rawOpen(browser, server, { sw: true });
    try {
      await s.page.evaluate(() => navigator.serviceWorker.ready);
      await s.page.waitForTimeout(1500);
      await server.close();
      s.errors.length = 0;
      await s.page.reload();
      await s.page.waitForFunction(() => window.__game?.state().screen === 'home', null, { timeout: 60000 });
      await s.page.click('#btn-play', { force: true });
      await s.page.waitForTimeout(500);
      assert.strictEqual(await s.page.evaluate(() => __game.state().screen), 'game');
      await s.page.evaluate(() => document.fonts.ready);
      assert(await s.page.evaluate(() => document.fonts.check("900 20px Nunito", 'Я')), 'шрифт офлайн');
      assert.deepStrictEqual(s.errors, []);
    } finally { await s.close(); }
  }],
];
