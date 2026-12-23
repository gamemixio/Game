// Темп уровней: не бывает долгой дороги без события, препятствия всегда можно обойти.
const assert = require('assert');
const { PROBE } = require('./gaps.cjs');

const SEEDS = 8;

// Раскладка без игры: все уровни × сиды × любое оружие у развилки × обе стороны.
async function layouts(seeds) {
  const { buildLevel, resolveFork, eventD } = await import('./js/game/level.js');
  const { WEAPONS, LEVELS, OBSTACLE, HERO, weaponsOf } = await import('./js/game/config.js');
  const ob = await import('./js/game/obstacles.js');
  const rng = await import('./js/game/rng.js');
  const bad = [];
  let worst = 0, count = 0, obstacles = 0;
  for (let n = 1; n <= LEVELS.length; n++) {
    for (let seed = 1; seed <= seeds; seed++) {
      for (const weapon of weaponsOf(n).filter((id) => WEAPONS[id].tier >= WEAPONS[LEVELS[n - 1].start].tier)) {
        rng.seed(seed * 7919);
        const L = buildLevel(n);
        const run = { weapon, L, heroLevel: 6, hp: 140, dmgMult: 1, rateMult: 1 };
        const all = L.items.concat(L.forks.flatMap((f) => resolveFork(f, run))).filter((i) => i.kind !== 'fork');
        const where = `L${n} сид ${seed} ${weapon}`;
        for (const side of [-1, 1]) {
          const mine = all.filter((i) => !L.forks.some((f) => f.len && i.d > f.d && i.d < f.d + f.len && i.x * side <= 0));
          const marks = [0, L.stopD, ...mine.map(eventD).filter((d) => d > 0 && d < L.stopD)].sort((a, b) => a - b);
          for (let i = 1; i < marks.length; i++) {
            const gap = (marks[i] - marks[i - 1]) / HERO.speed;
            worst = Math.max(worst, gap);
            if (gap > 4) bad.push(`${where} сторона ${side}: пауза ${gap.toFixed(1)} с на ${Math.round(marks[i - 1])} м`);
          }
        }
        // решатель: где по x может оказаться герой (ребёнок: не быстрее 5 м/с вбок)
        const obs = all.filter((i) => i.kind === 'obstacle');
        obstacles += obs.length;
        count++;
        const cells = Math.round(HERO.maxX * 20) + 1, x = (c) => -HERO.maxX + c * 0.1;
        let reach = new Array(cells).fill(true), acc = 0;
        for (let d = 0; d < L.stopD; d += 0.2) {
          const near = obs.filter((o) => Math.abs(ob.obstacleD(o, d) - d) < OBSTACLE.types[o.type].depth / 2 + 0.2);
          acc += 0.2 / HERO.speed * 5 / 0.1;
          const k = Math.floor(acc); acc -= k;
          const free = reach.map((_, c) => near.every((o) => Math.abs(ob.obstacleX(o, d) - x(c)) >= OBSTACLE.types[o.type].w / 2 - OBSTACLE.slack + OBSTACLE.heroHalf));
          reach = free.map((f, c) => f && reach.slice(Math.max(0, c - k), c + k + 1).some(Boolean));
          if (near.length) {
            let width = 0, run1 = 0;
            for (const f of free) { run1 = f ? run1 + 1 : 0; width = Math.max(width, run1); }
            // свободный коридор не уже 2,4 м вместе с телом героя
            if ((width - 1) * 0.1 + 2 * OBSTACLE.heroHalf < 2.4) bad.push(`${where}: узко на ${Math.round(d)} м (${width} кл.)`);
          }
          if (!reach.some(Boolean)) { bad.push(`${where}: не пройти на ${Math.round(d)} м`); break; }
        }
        for (const z of all.filter((i) => i.kind === 'zombie')) {
          if (obs.some((o) => Math.abs(o.d - z.d) < 1.2 && Math.abs(o.cx - z.x) < OBSTACLE.types[o.type].w / 2)) bad.push(`${where}: зомби внутри препятствия на ${Math.round(z.d)} м`);
        }
      }
    }
  }
  return { bad: [...new Set(bad)].slice(0, 20), worst, count, obstacles };
}

module.exports = [
  ['раскладка: пауза без событий не больше 4 с, препятствия проходимы (все уровни, сиды, оружие, стороны)', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(layouts, SEEDS);
    assert.deepStrictEqual(r.bad, []);
    assert(r.obstacles > 0, 'на уровнях нет препятствий');
    return `раскладок ${r.count}, самая долгая пауза ${r.worst.toFixed(1)} с`;
  }],
  ['живой забег бота: пауза без событий не больше 4 с (начальное и лучшее оружие)', async ({ open }) => {
    const { page } = await open();
    await page.evaluate(PROBE);
    const r = await page.evaluate(async (seeds) => {
      const { data } = await import('./js/game/save.js');
      const { LEVELS, weaponsOf } = await import('./js/game/config.js');
      Object.assign(data.upgrades, { damage: 3, health: 3, rate: 3 });
      data.unlocked = LEVELS.length;
      const bad = [];
      let worst = 0, note0 = '';
      const play = (level, seed, side, note) => {
        const run = __gaps({ level, seed, side, policy: 'smart' });
        worst = Math.max(worst, run.gap);
        if (run.gap >= worst) note0 = `L${level}@${run.at} ${note}`;
        if (run.gap > 4) bad.push(`L${level} сид ${seed} ${side} ${note}: ${run.gap.toFixed(1)} с на ${run.at} м`);
      };
      for (let level = 1; level <= LEVELS.length; level++) {
        for (let i = 1; i <= seeds; i++) for (const side of ['small', 'big']) play(level, i * 7919, side, '');
        const start = LEVELS[level - 1].start;
        LEVELS[level - 1].start = weaponsOf(level).pop(); // лучшее оружие: развилки превращаются в обычные участки
        for (let i = 1; i <= 3; i++) play(level, i * 104729, 'big', 'лучшее оружие');
        LEVELS[level - 1].start = start;
      }
      return { bad, worst, note0 };
    }, SEEDS);
    assert.deepStrictEqual(r.bad, []);
    return `самая долгая пауза ${r.worst.toFixed(1)} с (${r.note0})`;
  }],
  ['удар о препятствие: урон 10%, звук, неуязвимость, не убивает разом; бот умеет обходить', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const { data } = await import('./js/game/save.js');
      const { LEVELS, OBSTACLE } = await import('./js/game/config.js');
      data.unlocked = LEVELS.length;
      const play = (ram) => {
        const g = __game;
        g.manual(true); g.seed(11); __bot.reset(); window.__snd.length = 0; g.start(2);
        const hits = [];
        let t = 0, seen = 0, crashes = 0;
        while (t < 200) {
          const s = g.state();
          if (s.screen !== 'game' || s.over) break;
          const near = g.upcoming().filter((u) => u.type === 'obstacle' && s.z - u.z < 8 && s.z - u.z > -1);
          seen += near.length;
          const x = ram && near.length ? near[0].x : __bot.decide({ policy: 'smart', side: 'small' });
          if (x !== null) g.setTargetX(x);
          g.step(1 / 30); t += 1 / 30;
          const n = window.__snd.filter((v) => v === 'crash').length;
          if (n > crashes) { hits.push({ t, lost: (s.hp - g.state().hp) / s.maxHp, from: s.x, to: g.state().x, d: -g.state().z, goal: x, near: near.map((u) => [u.kind, +(s.z - u.z).toFixed(1), u.from, u.to]) }); crashes = n; }
        }
        return { hits, seen };
      };
      return { ram: play(true), dodge: play(false), damage: OBSTACLE.damage, safe: OBSTACLE.safe };
    });
    assert(r.ram.hits.length > 0, 'ни одного удара');
    for (const h of r.ram.hits) assert(h.lost >= r.damage - 0.02 && h.lost < 0.25, 'урон ' + h.lost);
    for (let i = 1; i < r.ram.hits.length; i++) assert(r.ram.hits[i].t - r.ram.hits[i - 1].t >= r.safe - 0.05, 'нет неуязвимости');
    assert(r.dodge.seen > 0 && r.dodge.hits.length === 0, `бот задел ${JSON.stringify(r.dodge.hits)}`);
  }],
  ['хитбоксы препятствий не больше того, что нарисовано', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const THREE = await import('three');
      const Art = await import('./js/art/index.js');
      const { OBSTACLE } = await import('./js/game/config.js');
      return Object.entries(OBSTACLE.types).map(([type, t]) => {
        const o = Art.createObstacle({ type });
        o.update(0.016, { up: 1, roll: 0 });
        o.group.updateMatrixWorld(true);
        const box = new THREE.Box3();
        o.group.traverse((m) => { if (m.isMesh && !m.material.transparent && m.material.side !== THREE.BackSide) box.expandByObject(m); });
        return { type, w: t.w, depth: t.depth, drawnW: box.max.x - box.min.x, drawnD: box.max.z - box.min.z, slack: OBSTACLE.slack, hero: OBSTACLE.heroHalf };
      });
    });
    for (const o of r) {
      // тело героя на экране шире 0,45 м в каждую сторону, в расчёт берётся 0,3
      assert(o.w / 2 - o.slack + o.hero < o.drawnW / 2 + 0.45, o.type + ' по ширине');
      assert(o.depth / 2 + 0.2 < o.drawnD / 2 + 0.45, o.type + ' по глубине');
    }
  }],
  ['края дороги не безопасны: не меньше трети рядов достают до x=±3,9, модель не вылезает за бордюр', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const { buildLevel } = await import('./js/game/level.js');
      const { OBSTACLE, HERO, LEVELS } = await import('./js/game/config.js');
      const ob = await import('./js/game/obstacles.js');
      const rng = await import('./js/game/rng.js');
      const rows = {};
      let far = 0;
      for (let n = 1; n <= LEVELS.length; n++) for (let seed = 1; seed <= 40; seed++) {
        rng.seed(seed * 7919);
        for (const o of buildLevel(n).items.filter((i) => i.kind === 'obstacle')) {
          const row = (rows[`${o.type} ${n} ${seed} ${o.d}`] ||= { type: o.type, left: false, right: false });
          const reach = OBSTACLE.types[o.type].w / 2 - OBSTACLE.slack + OBSTACLE.heroHalf;
          const x = ob.obstacleX(o, o.d);
          if (Math.abs(x + HERO.maxX) < reach) row.left = true;
          if (Math.abs(x - HERO.maxX) < reach) row.right = true;
          const [a, b] = ob.sweep(o);
          far = Math.max(far, -a, b);
        }
      }
      const share = {};
      for (const row of Object.values(rows)) {
        const s = (share[row.type] ||= { rows: 0, left: 0, right: 0 });
        s.rows++; s.left += row.left; s.right += row.right;
      }
      return { share, far };
    });
    let all = 0, left = 0, right = 0;
    for (const s of Object.values(r.share)) { all += s.rows; left += s.left; right += s.right; }
    const msg = JSON.stringify(r);
    assert(left / all >= 1 / 3 && right / all >= 1 / 3, msg);
    for (const s of Object.values(r.share)) assert(s.left > 0 && s.right > 0, msg);
    // полотно дороги - 4,6 м в каждую сторону; 0,06 - запас модели сверх хитбокса
    assert(r.far + 0.07 <= 4.6, msg);
    return `слева ${Math.round(100 * left / all)}%, справа ${Math.round(100 * right / all)}% рядов`;
  }],
  // Каждый кадр показа рисуется по-настоящему, и всё проецируется той же камерой.
  // третье число - высота выреза (--sat); с вырезом - самые высокие буквы: турецкие и французские
  ...[[320, 568, 0], [402, 874, 0], [402, 874, 62], [393, 852, 59]].map(([width, height, sat]) => [`предупреждение не закрывает героя, ближние ряды и ворота, HUD и тосты (${width}×${height}${sat ? `, вырез ${sat}` : ''})`, async ({ open }) => {
    const { page } = await open({ ctx: { viewport: { width, height } } });
    const r = await page.evaluate(async (sat) => {
      if (sat) document.documentElement.style.setProperty('--sat', sat + 'px');
      const { setLang, LANGS } = await import('./js/i18n/index.js');
      const { LEVELS } = await import('./js/game/config.js');
      const { buildLevel } = await import('./js/game/level.js');
      const rng = await import('./js/game/rng.js');
      const world = await import('./js/game/world.js');
      const ui = await import('./js/game/ui.js');
      const { data } = await import('./js/game/save.js');
      Object.assign(data.upgrades, { damage: 5, health: 8, rate: 5 });
      data.unlocked = LEVELS.length;
      const g = __game;
      g.manual(true);
      const frame = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const pt = { x: 0, y: 0 };
      // прямоугольник на экране вокруг параллелепипеда в мире
      const rect = (x0, x1, y0, y1, d0, d1) => {
        const r = { left: 1e9, right: -1e9, top: 1e9, bottom: -1e9 };
        for (const x of [x0, x1]) for (const y of [y0, y1]) for (const d of [d0, d1]) {
          world.project(x, y, d, pt);
          r.left = Math.min(r.left, pt.x); r.right = Math.max(r.right, pt.x);
          r.top = Math.min(r.top, pt.y); r.bottom = Math.max(r.bottom, pt.y);
        }
        return r;
      };
      const cross = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const textRect = (e) => { const range = document.createRange(); range.selectNodeContents(e); return range.getBoundingClientRect(); };
      const height = { spikes: 0.7, barrel: 1.1, wall: 1.6 };
      const bad = [];
      let shown = 0, sections = 0, frames = 0, short = 0;
      for (let level = 2; level <= LEVELS.length; level++) {
        for (let seed = 1; seed <= 3; seed++) {
          setLang(sat ? ['tr', 'fr'][seed % 2] : LANGS[(level * 3 + seed) % LANGS.length].code);
          rng.seed(seed * 7919);
          const ds = buildLevel(level).items.filter((i) => i.kind === 'obstacle').map((i) => i.d);
          sections += ds.filter((d, i) => !i || d - ds[i - 1] > 14).length;
          g.seed(seed * 7919); __bot.reset(); g.start(level);
          const box = () => document.getElementById('obstacle-warn');
          let count = +(box()?.dataset.count || 0), since = null, toastN = ui.toasts.count, toastAt = -9, t = 0;
          for (let i = 0; i < 9000; i++) {
            const s = g.state();
            if (s.screen !== 'game' || s.over) break;
            const x = __bot.decide({ policy: 'smart', side: 'small' });
            if (x !== null) g.setTargetX(x);
            g.step(1 / 30); t += 1 / 30;
            if (ui.toasts.count !== toastN) { toastN = ui.toasts.count; toastAt = t; }
            if (+(box()?.dataset.count || 0) !== count) { count = +box().dataset.count; since = 0; shown++; }
            else if (since !== null) since += 1 / 30;
            if (since === null) continue;
            const anim = box().getAnimations()[0];
            if (!anim || since > 1.2) { if (since < 1) short++; since = null; continue; }
            if (Math.round(since * 30) % 3) continue; // проверяем каждые 0,1 с
            anim.pause(); anim.currentTime = since * 1000;
            await frame();
            if (+getComputedStyle(box()).opacity < 0.15) continue;
            frames++;
            const me = textRect(box()), pad = parseFloat(box().style.fontSize) * 0.11;
            const warn = { left: me.left - pad, right: me.right + pad, top: me.top + pad, bottom: me.bottom - pad };
            const q = g.state(), hz = -q.z, where = `L${level} сид ${seed}, ${since.toFixed(1)} с`;
            if (cross(warn, rect(q.x - 0.7, q.x + 0.7, 0, 2.2, hz - 0.5, hz + 0.5))) bad.push(where + ': герой');
            for (const u of g.upcoming()) {
              const a = q.z - u.z;
              if (a < -1 || a >= 22) continue;
              if (u.type === 'obstacle' && cross(warn, rect(u.x - u.radius, u.x + u.radius, 0, height[u.kind], hz + a - 0.8, hz + a + 0.8))) bad.push(`${where}: ряд в ${a.toFixed(0)} м`);
              if (u.type === 'gate' && cross(warn, rect(u.x - 1.9, u.x + 1.9, 0.5, 1.9, hz + a, hz + a))) bad.push(`${where}: ворота в ${a.toFixed(0)} м`);
            }
            for (const sel of ['.hud-top', '.badge', '.stat-icon', '#hud-xp', '#hud-hp', '.weapon-card']) {
              if (cross(warn, document.querySelector(sel).getBoundingClientRect())) bad.push(`${where}: ${sel}`);
            }
            const toast = document.getElementById('toast');
            const age = t - toastAt, ta = toast.getAnimations()[0];
            if (ta && age < ui.toasts.seconds) {
              ta.pause(); ta.currentTime = age * 1000;
              if (+getComputedStyle(toast).opacity > 0.1 && cross(warn, textRect(toast))) bad.push(where + ': тост');
              bad.push(where + ': показано поверх сообщения');
            }
          }
        }
      }
      return { bad: bad.slice(0, 20), total: bad.length, shown, sections, frames, short };
    }, sat);
    const msg = `участков ${r.sections}, показов ${r.shown}, кадров ${r.frames}, оборвано ${r.short}`;
    assert.deepStrictEqual(r.bad, [], msg);
    assert(r.shown <= r.sections && r.shown >= r.sections * 0.6, msg);
    assert(r.short <= r.shown * 0.1, msg);
    return msg;
  }]),
  ['предупреждение: видно около 0,9 с и помещается на всех 10 языках, с вырезом не задевает HUD', async ({ open }) => {
    const { page } = await open({ ctx: { viewport: { width: 320, height: 568 } } });
    const bad = await page.evaluate(async () => {
      const { setLang, LANGS, t } = await import('./js/i18n/index.js');
      const ui = await import('./js/game/ui.js');
      __game.manual(true);
      __game.start(2);
      const bad = [];
      for (const [sat, width] of [[0, 320], [59, 320], [62, 320]]) for (const { code } of LANGS) {
        document.documentElement.style.setProperty('--sat', sat + 'px');
        setLang(code);
        ui.warnSign(t('toast.obstacle'));
        const e = document.getElementById('obstacle-warn'), anim = e.getAnimations()[0];
        anim.pause();
        let held = 0;
        for (let ms = 0; ms <= 1200; ms += 20) { anim.currentTime = ms; if (+getComputedStyle(e).opacity > 0.9) held += 20; }
        anim.currentTime = 100;
        const range = document.createRange();
        range.selectNodeContents(e);
        const r = range.getBoundingClientRect();
        anim.currentTime = 96; // самый крупный миг
        const top = range.getBoundingClientRect().top - parseFloat(e.style.fontSize) * 0.11;
        const hud = Math.max(...[...document.querySelectorAll('.hud-top, .badge, .stat-icon, #hud-xp, #hud-hp')].map((h) => h.getBoundingClientRect().bottom));
        if (top < hud) bad.push(`${code}, вырез ${sat}: задевает HUD на ${Math.ceil(hud - top)} px`);
        // без выреза надпись стоит там же, где и раньше
        if (!sat && e.style.top !== '23.5%') bad.push(code + ': сместилась без выреза');
        if (held < 850 || held > 1100) bad.push(`${code}: видна ${held} мс`);
        if (r.left < 4 || r.right > innerWidth - 4 || e.scrollWidth > e.clientWidth + 1) bad.push(code + ': не помещается');
      }
      return bad;
    });
    assert.deepStrictEqual(bad, []);
  }],
];
