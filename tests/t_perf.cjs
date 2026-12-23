// Плавность: интерполяция, независимость скорости от FPS, прогрев ресурсов, автокачество.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { FAKE_RAF, ROOT } = require('./helpers.cjs');

const MAX = { coins: 0, unlocked: 6, stars: [0, 0, 0, 0, 0, 0], upgrades: { damage: 10, health: 10, rate: 8, magnet: 5 } };
const small = { viewport: { width: 195, height: 422 } };

// кадры по команде теста, как на экране с частотой hz
async function fake(open, o) {
  const s = await open({ init: FAKE_RAF, ctx: small, ...o });
  await s.page.evaluate(() => {
    window.__fake = true;
    let now = performance.now() + 200;
    window.__frames = (n, hz, roundMs) => {
      for (let i = 0; i < n; i++) { now += 1000 / hz; __tick(roundMs ? Math.round(now) : now); }
    };
  });
  await s.page.waitForTimeout(100);
  return s;
}

module.exports = [
  ['плавность: герой и камера сдвигаются равномерно на 60, 90 и 120 Гц', async ({ open }) => {
    const { page } = await fake(open);
    const res = await page.evaluate(() => [[60, false], [60, true], [90, false], [120, false], [120, true]].map(([hz, ms]) => {
      __game.seed(3); __game.start(1);
      __frames(20, hz, ms);
      let bad = 0, prev = __game.view();
      for (let i = 0; i < 200; i++) {
        __frames(1, hz, ms);
        const v = __game.view(), want = 8.2 / hz;
        if (Math.abs(prev.z - v.z - want) > 0.2 * want || Math.abs(prev.cameraZ - v.cameraZ - want) > 0.2 * want) bad++;
        prev = v;
      }
      return bad;
    }));
    assert.deepStrictEqual(res, [0, 0, 0, 0, 0], 'неровных кадров: ' + res);
  }],
  ['плавность: старт уровня и пауза без размазывания и отката назад', async ({ open }) => {
    const { page } = await fake(open);
    const r = await page.evaluate(() => {
      __game.start(1); __frames(100, 120);
      __game.start(1);
      const start = __game.view().z;
      __frames(1, 120);
      const first = __game.view().z;
      __frames(50, 120);
      __game.setPaused(true);
      const paused = __game.view().z;
      __frames(30, 120);
      const still = __game.view().z;
      __game.setPaused(false);
      __frames(1, 120);
      return { start, first, paused, still, resumed: __game.view().z };
    });
    assert(Math.abs(r.start) < 0.01 && Math.abs(r.first) < 0.1, 'старт уровня: ' + JSON.stringify(r));
    assert(Math.abs(r.paused - r.still) < 1e-6, 'на паузе картинка стоит: ' + JSON.stringify(r));
    assert(r.resumed <= r.still + 1e-6 && r.still - r.resumed < 0.2, 'после паузы без отката и рывка: ' + JSON.stringify(r));
  }],
  ['скорость не зависит от FPS: 5, 15, 30, 60, 120 кадров/с', async ({ open }) => {
    const { page } = await fake(open);
    const d = await page.evaluate(() => [5, 15, 30, 60, 120].map((hz) => {
      __game.seed(3); __game.start(1);
      __frames(1, hz); // первый кадр после старта не считается
      const from = __game.state().z;
      __frames(hz * 4, hz);
      return +(from - __game.state().z).toFixed(2);
    }));
    assert(d.every((v) => Math.abs(v - 32.8) < 0.3), 'дистанция за 4 с: ' + d);
    return 'дистанция за 4 с: ' + d;
  }],
  ['долгая остановка кадров (свёрнутое приложение) не даёт рывка', async ({ open }) => {
    const { page } = await fake(open);
    const jump = await page.evaluate(() => {
      __game.start(1); __frames(60, 60);
      const a = __game.state().z;
      __frames(1, 0.2); // 5 секунд без кадров
      return a - __game.state().z;
    });
    assert(jump <= 8.2 / 60 + 0.01, 'скачок ' + jump);
  }],
  ['в забеге не создаются шейдеры и геометрии (только текстуры щитов развилок)', async ({ open }) => {
    const { page } = await fake(open, { save: MAX });
    const out = [];
    for (const level of [2, 4, 6]) {
      const r = await page.evaluate((level) => {
        __game.seed(5); __bot.reset(); __game.start(level);
        __frames(2, 30);
        const base = { ...__gl };
        for (let i = 0; i < 6000 && __game.state().screen === 'game'; i++) {
          if (i % 3 === 0) { const x = __bot.decide({ policy: 'smart', side: 'sign' }); if (x !== null) __game.setTargetX(x); }
          __frames(1, 30);
        }
        return { screen: __game.state().screen, programs: __gl.programs - base.programs, buffers: __gl.buffers - base.buffers, textures: __gl.textures - base.textures };
      }, level);
      out.push(`L${level}: ${r.screen}, программ ${r.programs}, буферов ${r.buffers}, текстур ${r.textures}`);
      assert(r.screen === 'win' && r.programs === 0 && r.buffers === 0 && r.textures <= 8, out.join('; '));
    }
    return out.join('; ');
  }],
  ['автокачество: снижение остаётся, только если кадров стало заметно больше', async () => {
    // quality.js - чистая логика: считается прямо в node, без браузера
    const src = fs.readFileSync(path.join(ROOT, 'js/game/quality.js'), 'utf8');
    const { createQuality } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
    // модель устройства: сколько кадров в секунду при таком разрешении в такой момент
    const run = (fpsAt, seconds, q = createQuality(2)) => {
      const seen = [];
      for (let t = 0; t < seconds;) {
        const dt = 1 / fpsAt(q.ratio, t);
        t += dt;
        if (q.frame(dt)) seen.push(q.ratio);
      }
      return { ratio: q.ratio, seen, q };
    };
    const gpu = (limit, slow) => (ratio) => (ratio <= limit ? 60 : slow);
    const res = {
      saver: run(() => 30, 300),
      cpu: run((ratio, t) => (t % 8 < 4 ? 45 : 47), 300),
      floating: run((ratio, t) => 40 + (t % 10), 300),
      gpu30: run(gpu(1.6, 30), 300),
      heavy30: run(gpu(1, 30), 300),
      gpu40: run(gpu(1.6, 40), 300),
      // 22 -> 27 к/с: далеко от 60, но прирост заметный
      weak: run((ratio) => (ratio <= 1.5 ? 27 : 22), 60),
      relieved: run((ratio, t) => (t < 9 ? (ratio <= 1.6 ? 60 : 40) : 60), 120),
      // проба удалась, потом включили энергосбережение
      saverLater: run((ratio, t) => (t < 100 ? (ratio <= 1.6 ? 60 : 30) : 30), 300),
    };
    // пауза посреди пробы: всё вернуть, пробу не засчитывать
    const q = createQuality(2);
    while (q.ratio === 2) q.frame(1 / 30);
    const during = q.ratio, changed = q.reset(), after = q.ratio, again = q.reset();
    res.paused = { during, changed, after, again, next: run(() => 30, 60, q).seen };
    for (const k in res) delete res[k].q;
    const r = res;
    const why = JSON.stringify(r);
    assert.deepStrictEqual(r.saver.seen, [0.8, 2], 'энергосбережение: ' + why);
    assert.deepStrictEqual(r.cpu.seen, [0.8, 2], 'узкое место не видеокарта: ' + why);
    assert.deepStrictEqual([r.floating.ratio, r.floating.seen.length <= 2], [2, true], 'плавающие кадры: ' + why);
    assert(r.gpu30.ratio === 1.55 && r.gpu30.seen.length <= 8, 'перегрузка, 30: ' + why);
    assert(r.heavy30.ratio === 0.8 && r.heavy30.seen.length <= 4, 'сильная перегрузка: ' + why);
    assert(r.gpu40.ratio === 1.55 && r.gpu40.seen.length <= 8, 'перегрузка, 40: ' + why);
    assert.deepStrictEqual(r.weak.seen, [0.8], 'прирост 23% засчитан: ' + why);
    assert.strictEqual(r.relieved.ratio, 2, 'нагрузка ушла - качество вернулось: ' + why);
    assert.strictEqual(r.saverLater.ratio, 1.55, 'энергосбережение после пробы: ' + why);
    assert.deepStrictEqual(r.paused, { during: 0.8, changed: true, after: 2, again: false, next: [0.8, 2] }, why);
    return why;
  }],
  ['прерванная проба: пауза, «Домой», перезапуск и сворачивание сразу возвращают разрешение', async ({ open }) => {
    const { page } = await fake(open);
    const r = await page.evaluate(() => {
      const width = () => document.getElementById('game').width;
      const hidden = (on) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); };
      const click = (id) => document.getElementById(id).click();
      const out = { full: width() };
      const cases = {
        pause: () => __game.setPaused(true),
        home: () => { __game.setPaused(true); click('btn-pause-home'); },
        retry: () => { __game.setPaused(true); click('btn-pause-retry'); },
        hidden: () => hidden(true),
      };
      for (const name in cases) {
        __game.seed(3); __game.start(1);
        let i = 0;
        while (width() === out.full && i++ < 600) __frames(1, 30);
        const during = width();
        cases[name]();
        if (name !== 'hidden') __frames(1, 30);
        out[name] = [during, width()];
        hidden(false);
      }
      return out;
    });
    const want = [Math.floor(r.full * 0.8), r.full];
    for (const name of ['pause', 'home', 'retry', 'hidden']) assert.deepStrictEqual(r[name], want, name + ' ' + JSON.stringify(r));
    return JSON.stringify(r);
  }],
  ['счётчик FPS не пересекает кнопки, тексты и HUD ни на одном экране', async ({ open }) => {
    const bad = [];
    let checked = 0;
    for (const [w, h] of [[320, 568], [390, 844], [402, 874], [430, 932], [768, 1024]]) {
      const { page } = await open({ init: "localStorage.setItem('levelupper.fps','1')", ctx: { viewport: { width: w, height: h } } });
      for (const [sat, sab] of [[0, 0], [62, 34]]) {
        for (const name of ['home', 'levels', 'shop', 'game', 'pause', 'win', 'lose']) {
          const res = await page.evaluate(async ({ name, sat, sab }) => {
            const root = document.documentElement.style;
            root.setProperty('--sat', sat + 'px'); root.setProperty('--sab', sab + 'px');
            const ui = await import('./js/game/ui.js');
            __game.manual(true);
            const click = (id) => document.getElementById(id).click();
            if (name === 'home') click('btn-levels'), click('btn-levels-back');
            else if (name === 'levels') click('btn-levels');
            else if (name === 'shop') click('btn-shop');
            else {
              __game.start(6);
              ui.screen(name);
              for (const id of ['boss-bar', 'tutorial', 'warning']) ui.show(id, name === 'game');
              if (name === 'win') ui.text('win-title', 'ТЫ ЧЕМПИОН!');
            }
            // самый длинный возможный текст счётчика
            const fps = document.getElementById('fps');
            fps.textContent = '120 fps · p95 999 · max 9999 мс · 999 dc';
            await new Promise((r) => setTimeout(r, 500)); // дать доиграть появлению
            const f = fps.getBoundingClientRect();
            const hit = (r) => r.width && r.height && r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top;
            const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
            const found = [];
            const ui_ = document.getElementById('ui');
            for (const e of ui_.querySelectorAll('button, img, .pill, .bar, .badge, .level-pill, .weapon-card, .ribbon, .card, .reward, .logo, #win-stars, .level-card, .shop-item')) {
              if (shown(e) && hit(e.getBoundingClientRect())) found.push(e.id || e.className.baseVal || e.className || e.tagName);
            }
            const walk = document.createTreeWalker(ui_, NodeFilter.SHOW_TEXT), range = document.createRange();
            for (let n; (n = walk.nextNode());) {
              if (!n.textContent.trim() || !shown(n.parentElement)) continue;
              range.selectNodeContents(n);
              if (hit(range.getBoundingClientRect())) found.push('текст ' + n.textContent.trim());
            }
            return { found, inside: f.left >= 0 && f.right <= innerWidth && f.top >= sat, width: Math.round(f.width) };
          }, { name, sat, sab });
          checked++;
          if (res.found.length || !res.inside) bad.push(`${w}x${h} sat=${sat} ${name}: ${res.found.join(', ')}${res.inside ? '' : ' за краем ' + res.width}`);
        }
      }
    }
    assert.deepStrictEqual(bad, []);
    return 'проверено сочетаний: ' + checked;
  }],
  ['счётчик FPS: пять быстрых нажатий на «Уровень N», состояние сохраняется', async ({ open }) => {
    const { page } = await open();
    const visible = () => page.evaluate(() => { const e = document.getElementById('fps'); return !!e && e.style.display !== 'none'; });
    const taps = async (n) => { for (let i = 0; i < n; i++) await page.click('#home-level'); };
    // пять нажатий открывают отладочную панель, счётчик включается кнопкой на ней
    const toggle = async () => { await taps(5); await page.click('#debug-fps'); await page.click('#debug-close'); };
    await taps(4);
    assert.strictEqual(await visible(), false);
    assert.strictEqual(await page.locator('#debug').count(), 0);
    await page.waitForTimeout(800);
    await toggle();
    assert.strictEqual(await visible(), true);
    await page.waitForFunction(() => /fps.*p95.*max.*dc/.test(document.getElementById('fps').textContent));
    await page.reload();
    await page.waitForFunction(() => window.__game?.state().screen === 'home');
    assert.strictEqual(await visible(), true);
    await toggle();
    assert.strictEqual(await visible(), false);
    assert.strictEqual(await page.evaluate(() => __game.state().screen), 'home');
  }],
];
