// Бесконечный режим: генерация, проходимость, сохранение, отладочная панель, память.
const assert = require('assert');

const ZERO = { damage: 0, health: 0, rate: 0, magnet: 0 };
const MAXUP = { damage: 10, health: 10, rate: 8, magnet: 5 };
const HALF = { damage: 5, health: 5, rate: 4, magnet: 2 }; // посильно после 6 уровней
const base = (o = {}) => ({ coins: 0, unlocked: 7, stars: [1, 1, 1, 1, 1, 1], upgrades: ZERO, music: false, sound: false, runSeed: 1234, seen: [], ...o });
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const LEVEL_SET = [...range(7, 60), 100, 500, 9999];
const small = { viewport: { width: 195, height: 422 } };

// нажатия на «Уровень N» подряд
const tap = (page, n = 5) => page.evaluate((k) => {
  for (let i = 0; i < k; i++) document.getElementById('home-level').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
}, n);
// бот доигрывает уже запущенный уровень
const finish = (page) => page.evaluate(() => {
  __game.manual(true); __bot.reset();
  for (let i = 0; i < 4000 && __game.state().screen === 'game'; i++) {
    const x = __bot.decide({ policy: 'smart', side: 'sign' });
    if (x !== null) __game.setTargetX(x);
    __game.step(0.1);
  }
  return __game.state().screen;
});
const wins = (page, level, n) => page.evaluate(async ({ level, n }) => {
  const { data } = await import('./js/game/save.js');
  let win = 0;
  for (let s = 1; s <= n; s++) {
    data.runSeed = s * 1000 + 7; data.unlocked = level;
    __bot.run({ level, policy: 'smart', side: 'sign', seed: s });
    if (__game.state().over === 'win') win++;
  }
  return win;
}, { level, n });

module.exports = [
  ['правила сборки: куски, боссы, развилки, модификаторы (60 сидов, уровни 7-60, 100, 500, 9999)', async () => {
    const E = await import('../js/game/endless.js');
    const bad = [], pairs = new Set();
    for (let seed = 1; seed <= 60; seed++) for (const n of LEVEL_SET) {
      const d = E.generate(seed, n), at = `сид ${seed} L${n}`, p = d.pieces;
      const fail = (m) => bad.push(`${at}: ${m} [${p.join(' ')}] ${d.mods}`);
      assert.deepStrictEqual(E.generate(seed, n), d);
      const cats = p.map((id) => (id === 'mini' ? 'mini' : E.PIECES[id][0]));
      let heavy = 0;
      cats.forEach((c, i) => {
        if (i && c === cats[i - 1]) fail('категория подряд ' + c);
        heavy = E.HEAVY.includes(c) ? heavy + 1 : 0;
        if (heavy > 2) fail('три тяжёлых подряд');
        if (c === 'mini' && (cats[i - 1] === 'fight' || cats[i + 1] === 'fight')) fail('толпа рядом с мини-боссом');
        if (p[i] !== 'mini' && n < E.PIECES[p[i]][1]) fail('кусок раньше времени ' + p[i]);
        if (c !== 'rest' && c !== 'fork' && c !== 'mini' && p.filter((x) => x === p[i]).length > 2) fail('кусок трижды ' + p[i]);
      });
      if (cats.filter((c) => c === 'fork').length !== (n >= 20 ? 3 : 2)) fail('число развилок');
      if (cats.indexOf('fork') < 4) fail('развилка слишком рано');
      if (!!d.boss !== (n % 5 === 0)) fail('босс');
      if (!!d.mini !== (n % 5 === 0 || n % 5 === 2)) fail('мини-босс');
      if (p.includes('mini') !== !!d.mini) fail('кусок мини-босса');
      if (!d.boss && p[p.length - 1] !== 'crowdGate') fail('нет финишной толпы');
      const want = n < 8 || n % 5 === 0 ? 0 : n >= 25 ? 2 : 1;
      if (d.mods.length !== want || new Set(d.mods).size !== want) fail('число модификаторов');
      if (want === 2) { if (E.clash(...d.mods)) fail('несовместимые модификаторы'); pairs.add([...d.mods].sort().join('+')); }
    }
    assert.deepStrictEqual(bad.slice(0, 10), [], `нарушений ${bad.length}`);
    const all = E.MODS.flatMap((a, i) => E.MODS.slice(i + 1).filter((b) => !E.clash(a, b)));
    assert.strictEqual(pairs.size, all.length, 'не все пары модификаторов проверены: ' + [...pairs]);
    return `пар модификаторов ${pairs.size}`;
  }],
  ['проходимость раскладок: паузы не больше 5 с, коридоры, оружие уровня, обе стороны развилок', async () => {
    const { buildLevel, resolveFork, eventD } = await import('../js/game/level.js');
    const { WEAPONS, OBSTACLE, HERO } = await import('../js/game/config.js');
    const { levelSeed } = await import('../js/game/endless.js');
    const ob = await import('../js/game/obstacles.js');
    const rng = await import('../js/game/rng.js');
    const bad = [];
    let worst = 0, count = 0;
    for (let seed = 1; seed <= 20; seed++) for (const n of LEVEL_SET) {
      const weapons = (rng.seed(levelSeed(seed, n)), buildLevel(n, seed)).weapons.filter((id) => WEAPONS[id].tier >= WEAPONS.crossbow.tier);
      for (const weapon of weapons) {
        rng.seed(levelSeed(seed, n));
        const L = buildLevel(n, seed);
        const run = { weapon, L, heroLevel: 6, hp: 140, dmgMult: 1, rateMult: 1 };
        const all = L.items.concat(L.forks.flatMap((f) => resolveFork(f, run))).filter((i) => i.kind !== 'fork');
        const where = `L${n} сид ${seed} ${weapon}`;
        const obs = all.filter((i) => i.kind === 'obstacle');
        count++;
        for (const side of [-1, 1]) {
          const mine = all.filter((i) => !L.forks.some((f) => f.len && i.d > f.d && i.d < f.d + f.len && i.x * side <= 0));
          const marks = [0, L.stopD, ...mine.map(eventD).filter((d) => d > 0 && d < L.stopD)].sort((a, b) => a - b);
          for (let i = 1; i < marks.length; i++) {
            const gap = (marks[i] - marks[i - 1]) / HERO.speed;
            worst = Math.max(worst, gap);
            if (gap > 5) bad.push(`${where} сторона ${side}: пауза ${gap.toFixed(1)} с на ${Math.round(marks[i - 1])} м`);
          }
        }
        // где по x может оказаться герой, если вбок не быстрее 5 м/с
        const cells = Math.round(HERO.maxX * 20) + 1, x = (c) => -HERO.maxX + c * 0.1;
        let reach = new Array(cells).fill(true), acc = 0;
        for (let d = 0; d < L.stopD; d += 0.2) {
          const near = obs.filter((o) => Math.abs(ob.obstacleD(o, d) - d) < OBSTACLE.types[o.type].depth / 2 + 0.2);
          acc += 0.2 / HERO.speed * 5 / 0.1;
          const k = Math.floor(acc); acc -= k;
          const free = reach.map((_, c) => near.every((o) => Math.abs(ob.obstacleX(o, d) - x(c)) >= OBSTACLE.types[o.type].w / 2 - OBSTACLE.slack + OBSTACLE.heroHalf));
          reach = free.map((f, c) => f && reach.slice(Math.max(0, c - k), c + k + 1).some(Boolean));
          if (near.length) {
            let width = 0, len = 0;
            for (const f of free) { len = f ? len + 1 : 0; width = Math.max(width, len); }
            if ((width - 1) * 0.1 + 2 * OBSTACLE.heroHalf < 2.4) bad.push(`${where}: узко на ${Math.round(d)} м`);
          }
          if (!reach.some(Boolean)) { bad.push(`${where}: не пройти на ${Math.round(d)} м`); break; }
        }
        for (const z of all.filter((i) => i.kind === 'zombie')) {
          if (obs.some((o) => Math.abs(o.d - z.d) < 1.2 && Math.abs(o.cx - z.x) < OBSTACLE.types[o.type].w / 2)) bad.push(`${where}: зомби внутри препятствия на ${Math.round(z.d)} м`);
        }
      }
    }
    assert.deepStrictEqual([...new Set(bad)].slice(0, 10), [], `нарушений ${bad.length}`);
    return `раскладок ${count}, самая долгая пауза ${worst.toFixed(1)} с`;
  }],
  ['живой забег: пауза без событий не больше 5 с', async ({ open }) => {
    const { PROBE } = require('./gaps.cjs');
    const { page } = await open({ save: base({ upgrades: HALF }) });
    await page.evaluate(PROBE);
    const r = await page.evaluate(async () => {
      const { data } = await import('./js/game/save.js');
      const out = [];
      for (const level of [7, 8, 9, 10, 12, 20, 27, 33]) for (const side of ['small', 'big']) {
        data.runSeed = level * 31 + 5; data.unlocked = level;
        out.push({ level, side, ...__gaps({ level, seed: level, side, policy: 'smart' }) });
      }
      return out;
    });
    const bad = r.filter((x) => x.gap > 5).map((x) => `L${x.level} ${x.side}: ${x.gap.toFixed(1)} с на ${x.at} м`);
    assert.deepStrictEqual(bad, []);
    return `самая долгая ${Math.max(...r.map((x) => x.gap)).toFixed(1)} с`;
  }],
  ['полная прокачка: уровни 30, 31, 50, 100 бот проходит всегда', async ({ open }) => {
    const { page } = await open({ save: base({ upgrades: MAXUP }) });
    const out = [];
    for (const level of [30, 31, 50, 100]) out.push(await wins(page, level, 10));
    assert.deepStrictEqual(out, [10, 10, 10, 10]);
    return 'побед из 10: ' + out;
  }],
  ['посильная прокачка после 6-го: уровни 7-10 бот проходит не реже 70%', async ({ open }) => {
    const { page } = await open({ save: base({ upgrades: HALF }) });
    const out = [];
    for (const level of [7, 8, 9, 10]) out.push(await wins(page, level, 20));
    assert(out.every((w) => w >= 14), 'побед из 20: ' + out);
    return 'побед из 20: ' + out;
  }],
  ['сохранение: переход на 7-й, порча не роняет игру', async ({ open }) => {
    const cases = [
      [base({ unlocked: 6, runSeed: undefined }), 7],
      [base({ unlocked: 6, stars: [1, 1, 1, 1, 1, 0] }), 6],
      [base({ unlocked: 40 }), 40],
      [base({ unlocked: 40, stars: [0, 0, 0, 0, 0, 0] }), 6],
      [base({ unlocked: 1e12, runSeed: -5 }), 9999],
      [base({ unlocked: 'много', runSeed: 'x', stars: null }), 1],
      ['{{{', 1],
    ];
    for (const [save, unlocked] of cases) {
      const s = await open({ save });
      const d = await s.page.evaluate(() => __game.save());
      assert(d.unlocked === unlocked && d.runSeed >= 1, `${JSON.stringify(save)} -> ${d.unlocked}, ${d.runSeed}`);
      await s.page.reload();
      await s.page.waitForFunction(() => window.__game?.state().screen === 'home');
      assert.strictEqual(await s.page.evaluate(() => __game.save().runSeed), d.runSeed, 'runSeed меняется при перезапуске');
      await s.close();
    }
  }],
  ['прогресс, рекорд и повтор той же раскладки', async ({ open }) => {
    const { page } = await open({ save: base({ upgrades: MAXUP }) });
    assert.strictEqual(await page.textContent('#home-record'), 'Рекорд: 6');
    const layout = (seed) => page.evaluate((s) => { __game.manual(true); __game.seed(s); __game.start(12); return JSON.stringify(__game.upcoming()); }, seed);
    assert.strictEqual(await layout(1), await layout(999));
    await page.evaluate(() => { __game.manual(true); __game.start(7); });
    assert.strictEqual(await finish(page), 'win');
    assert.strictEqual(await page.textContent('#win-note'), 'НОВЫЙ РЕКОРД!');
    const s = await page.evaluate(() => __game.save());
    assert(s.unlocked === 8 && s.coins > 0 && s.stars.length === 6, JSON.stringify(s));
    await page.click('#btn-next');
    assert.strictEqual(await page.evaluate(() => __game.state().level), 8);
    await page.reload();
    await page.waitForFunction(() => window.__game?.state().screen === 'home');
    assert.strictEqual(await page.textContent('#home-level'), 'Уровень 8');
    assert.strictEqual(await page.textContent('#home-record'), 'Рекорд: 7');
    await page.click('#btn-levels');
    assert.strictEqual(await page.textContent('.level-card.endless .level-record'), 'Рекорд: 7');
    await page.click('.level-card.endless');
    assert.strictEqual(await page.evaluate(() => __game.state().level), 8);
  }],
  ['отладочная панель: переход на любой уровень, сохранение не меняется', async ({ open }) => {
    const { page } = await open({ save: base({ unlocked: 2, stars: [1, 0, 0, 0, 0, 0], upgrades: MAXUP, coins: 5 }) });
    // все пять нажатий одним вызовом: под нагрузкой между двумя вызовами проходит больше 600 мс
    const after4 = await page.evaluate(() => {
      const press = (k) => { for (let i = 0; i < k; i++) document.getElementById('home-level').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); };
      press(4);
      const n = document.querySelectorAll('#debug').length;
      press(1);
      return n;
    });
    assert.strictEqual(after4, 0);
    assert(await page.locator('#debug').isVisible());
    for (const b of await page.locator('#debug button').all()) {
      const r = await b.boundingBox();
      assert(r.width >= 44 && r.height >= 44, 'мелкая кнопка');
    }
    await page.click('#debug-fps');
    assert(await page.locator('#fps').isVisible());
    await page.click('#debug-close');
    assert(!(await page.locator('#debug').isVisible()));
    const before = await page.evaluate(() => __game.save());
    for (const target of [33, 9999]) {
      await tap(page);
      await page.evaluate((n) => {
        const press = (t, k) => { const b = [...document.querySelectorAll('#debug button')].find((e) => e.textContent === t); for (let i = 0; i < k; i++) b.click(); };
        press('-10', 1100);
        press('+10', Math.floor((n - 1) / 10)); press('+1', (n - 1) % 10);
      }, target);
      assert.strictEqual(await page.textContent('#debug-level'), String(target));
      await page.click('#debug-play');
      assert.strictEqual(await page.evaluate(() => __game.state().level), target);
      assert.strictEqual(await finish(page), 'win');
      // пока карточка победы «выпрыгивает», клик по месту кнопки может попасть в соседнюю
      await page.evaluate(() => Promise.all(document.querySelector('#screen-win .card').getAnimations().map((a) => a.finished)));
      await page.click('#btn-win-home');
      assert.deepStrictEqual(await page.evaluate(() => __game.save()), before);
    }
    await tap(page);
    await page.click('#debug-play');
    await page.evaluate(() => { __game.manual(true); __game.step(8); });
    await page.click('#btn-pause');
    await page.click('#btn-pause-home');
    assert.deepStrictEqual(await page.evaluate(() => __game.save()), before);
  }],
  ['модификатор в забеге: с главного, после ДАЛЬШЕ, ЕЩЁ РАЗ и из панели, не перебивается', async ({ open }) => {
    const { page } = await open({ save: base({ unlocked: 27, upgrades: MAXUP, runSeed: 5 }) });
    // надписи первых 3,2 с забега и модификаторы этого уровня
    const opening = () => page.evaluate(async () => {
      const { generate } = await import('./js/game/endless.js');
      const { t } = await import('./js/i18n/index.js');
      const { toasts } = await import('./js/game/ui.js');
      const g = __game;
      g.manual(true);
      const want = generate(5, g.state().level).mods.map((m) => t('mod.' + m)).join(' · ');
      const toast = document.getElementById('toast');
      const seen = [[0, toast.textContent]];
      let count = toasts.count;
      for (let i = 1; i <= 64; i++) {
        g.step(0.05);
        if (toasts.count !== count) { count = toasts.count; seen.push([i * 0.05, toast.textContent]); }
      }
      return { want, seen, level: g.state().level };
    });
    const check = async (how) => {
      const r = await opening(), msg = `${how} L${r.level}: ${JSON.stringify(r.seen)}, ждали «${r.want}»`;
      assert(r.want.includes(' · '), msg);
      assert(r.seen.length === 2 && r.seen[1][1] === r.want && r.seen[1][0] >= 1.5 && r.seen[1][0] <= 1.8, msg);
    };
    // без ручного режима, как у игрока
    await page.click('#btn-play');
    await page.waitForFunction(() => document.getElementById('toast').textContent.includes(' · ') && document.getElementById('toast').classList.contains('show'), null, { timeout: 60000 });
    await page.evaluate(() => { __game.manual(true); __game.step(1); });
    await page.click('#btn-pause');
    await page.click('#btn-pause-home');
    await page.click('#btn-play');
    await check('с главного');
    assert.strictEqual(await finish(page), 'win');
    await page.click('#btn-next');
    await check('после ДАЛЬШЕ');
    await page.evaluate(async () => {
      const { data } = await import('./js/game/save.js');
      Object.assign(data.upgrades, { damage: 0, health: 0, rate: 0 });
      for (let i = 0; i < 4000 && __game.state().screen === 'game'; i++) __game.step(0.1);
    });
    assert.strictEqual(await page.evaluate(() => __game.state().screen), 'lose');
    await page.click('#btn-retry');
    await check('после ЕЩЁ РАЗ');
    await page.click('#btn-pause');
    await page.click('#btn-pause-home');
    await tap(page);
    await page.click('#debug-play');
    await check('из панели');
  }],
  ...[[320, 568, 0], [402, 874, 62]].map(([width, height, sat]) => [`надпись модификаторов не закрывает HUD и героя, все пары и языки (${width}×${height})`, async ({ open }) => {
    const { page } = await open({ save: base({ unlocked: 27, runSeed: 5 }), ctx: { viewport: { width, height } } });
    const bad = await page.evaluate(async (sat) => {
      if (sat) document.documentElement.style.setProperty('--sat', sat + 'px');
      const { setLang, LANGS, t } = await import('./js/i18n/index.js');
      const { MODS, clash } = await import('./js/game/endless.js');
      const ui = await import('./js/game/ui.js');
      const world = await import('./js/game/world.js');
      const g = __game;
      g.manual(true); g.start(27); g.step(1.7);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const s = g.state(), pt = {}, hero = { left: 1e9, right: -1e9, top: 1e9, bottom: -1e9 };
      for (const x of [s.x - 0.7, s.x + 0.7]) for (const y of [0, 2.2]) {
        world.project(x, y, -s.z, pt);
        hero.left = Math.min(hero.left, pt.x); hero.right = Math.max(hero.right, pt.x);
        hero.top = Math.min(hero.top, pt.y); hero.bottom = Math.max(hero.bottom, pt.y);
      }
      const cross = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const toast = document.getElementById('toast'), out = [];
      for (const { code } of LANGS) {
        setLang(code);
        MODS.forEach((a, i) => MODS.slice(i + 1).filter((b) => !clash(a, b)).forEach((b) => {
          ui.toast(t('mod.' + a) + ' · ' + t('mod.' + b), 'good', { seconds: 1.6 });
          const anim = toast.getAnimations()[0];
          anim.pause(); anim.currentTime = 800;
          const range = document.createRange();
          range.selectNodeContents(toast);
          const r = range.getBoundingClientRect(), where = `${code} ${a}+${b}`;
          if (r.left < 0 || r.right > innerWidth) out.push(where + ': за краем');
          if (cross(r, hero)) out.push(where + ': герой');
          for (const sel of ['.hud-top', '.badge', '.stat-icon', '#hud-xp', '#hud-hp', '.weapon-card']) {
            if (cross(r, document.querySelector(sel).getBoundingClientRect())) out.push(`${where}: ${sel}`);
          }
        }));
      }
      return out;
    }, sat);
    assert.deepStrictEqual(bad.slice(0, 10), [], `нарушений ${bad.length}`);
  }]),
  ['препятствия сразу после мини-босса: в бою не предупреждают, после боя предупреждают заранее', async ({ open }) => {
    const { generate, PIECES } = await import('../js/game/endless.js');
    // по уровню на каждый вид препятствий сразу за мини-боссом
    const cases = {};
    for (let seed = 1; seed <= 200; seed++) for (const level of [7, 10, 12, 15, 17, 20, 22, 27, 30]) {
      const p = generate(seed, level).pieces, next = p[p.indexOf('mini') + 1];
      if (p.includes('mini') && PIECES[next]?.[0] === 'obst') cases[next] ||= { seed, level };
    }
    assert.deepStrictEqual(Object.keys(cases).sort(), ['barrels', 'combo', 'spikes', 'walls']);
    const { page } = await open({ save: base({ upgrades: MAXUP }) });
    const out = [];
    for (const [kind, c] of Object.entries(cases)) {
      const r = await page.evaluate(async (c) => {
        const { data } = await import('./js/game/save.js');
        const g = __game;
        data.runSeed = c.seed; data.unlocked = c.level;
        g.manual(true); g.seed(3); __bot.reset(); g.start(c.level);
        const count = () => +(document.getElementById('obstacle-warn')?.dataset.count || 0);
        let t = 0, fought = false, end = null, during = 0, warned = null, last = count();
        while (t < 300 && g.state().screen === 'game') {
          const x = __bot.decide({ policy: 'smart', side: 'sign' });
          if (x !== null) g.setTargetX(x);
          g.step(1 / 30); t += 1 / 30;
          const s = g.state(), fight = !!s.boss && s.boss.mini, n = count();
          if (n !== last) { if (fight) during++; else if (end !== null && warned === null) warned = t; last = n; }
          if (fight) fought = true;
          else if (fought && end === null) end = t;
          if (end !== null && g.upcoming().some((u) => u.type === 'obstacle' && s.z - u.z < 0.5)) {
            return { during, warn: warned === null ? null : warned - end, row: t - end, lead: warned === null ? null : t - warned };
          }
        }
        return { during, t, fought, end };
      }, c);
      const msg = `${kind} (сид ${c.seed} L${c.level}): ${JSON.stringify(r)}`;
      assert(r.during === 0 && r.warn !== null && r.row >= 2 && r.lead >= 1.5, msg);
      out.push(`${kind}: ряд через ${r.row.toFixed(1)} с после боя, предупреждение за ${r.lead.toFixed(1)} с`);
    }
    return out.join('; ');
  }],
  ['главный экран и карточка на 320×568: все языки помещаются', async ({ open }) => {
    const { page } = await open({ save: base({ unlocked: 9998 }), ctx: { viewport: { width: 320, height: 568 } } });
    const bad = await page.evaluate(async () => {
      const { LANGS } = await import('./js/i18n/index.js');
      const { generate } = await import('./js/game/endless.js');
      const bad = [];
      const box = (id) => document.querySelector(id).getBoundingClientRect();
      const click = (s) => document.querySelector(s).click();
      for (const { code } of LANGS) {
        click('#btn-lang'); click(`.lang-item[data-lang=${code}]`); click('#btn-lang-back');
        const mod = document.getElementById('home-mod');
        const all = await import('./js/i18n/' + code + '.js').then((m) => m.default);
        // самые длинные названия модификаторов разом
        mod.textContent = Object.keys(all).filter((k) => k.startsWith('mod.')).map((k) => all[k]).sort((a, b) => b.length - a.length).slice(0, 2).join(' · ');
        mod.classList.remove('hidden');
        for (const id of ['#btn-play', '#home-record', '#home-mod', '.home-bottom']) {
          const r = box(id);
          if (!r.width || r.left < -1 || r.right > 321 || r.bottom > 569) bad.push(`${code} ${id} ${Math.round(r.right)}x${Math.round(r.bottom)}`);
        }
        click('#btn-levels');
        const card = document.querySelector('.level-card.endless');
        for (const e of card.querySelectorAll('span')) {
          const r = e.getBoundingClientRect(), c = card.getBoundingClientRect();
          if (r.left < c.left - 1 || r.right > c.right + 1 || r.bottom > c.bottom + 4) bad.push(`${code} карточка ${e.className}`);
        }
        click('#btn-levels-back');
      }
      return bad;
    });
    assert.deepStrictEqual(bad, []);
  }],
  ['30 уровней подряд: геометрии, текстуры и память JS не растут', async ({ open }) => {
    const { page } = await open({ save: base({ upgrades: MAXUP }), ctx: small });
    const cdp = await page.context().newCDPSession(page);
    const play = (level) => page.evaluate(async (n) => {
      const g = __game, frame = () => new Promise((r) => requestAnimationFrame(() => r()));
      g.manual(true); __bot.reset(); g.start(n);
      for (let i = 0; i < 3000 && g.state().screen === 'game'; i++) {
        const x = __bot.decide({ policy: 'smart', side: 'sign' });
        if (x !== null) g.setTargetX(x);
        g.step(0.2);
        if (i % 12 === 0) await frame();
      }
      document.getElementById(g.state().screen === 'win' ? 'btn-win-home' : 'btn-lose-home').click();
      await frame(); await frame();
    }, level);
    const snap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      const i = await page.evaluate(() => __game.renderInfo());
      return { geo: i.geometries, tex: i.textures, mb: usedSize / 1048576, nodes: await page.evaluate(() => document.getElementsByTagName('*').length) };
    };
    const hist = [];
    for (let n = 7; n < 37; n++) { await play(n); hist.push(await snap()); }
    // первые 12 уровней - прогрев: все темы и наборы оружия создают свои модели по разу
    const peak = (from, to, k) => Math.max(...hist.slice(from, to).map((h) => h[k]));
    const txt = [0, 5, 11, 17, 23, 29].map((i) => `${i + 7}: ${hist[i].geo}/${hist[i].tex}/${hist[i].mb.toFixed(0)}МБ`).join(', ');
    assert(peak(20, 30, 'geo') <= peak(0, 20, 'geo') + 10 && peak(20, 30, 'tex') <= peak(0, 20, 'tex') + 4
      && peak(20, 30, 'mb') < peak(0, 20, 'mb') + 8 && peak(20, 30, 'nodes') <= peak(0, 20, 'nodes') + 20, 'рост: ' + txt);
    return txt;
  }],
];
