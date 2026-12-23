// Особое оружие: поведение каждого по отдельности, правила развилок, пауза, ресурсы.
const assert = require('assert');
const { FAKE_RAF } = require('./helpers.cjs');

// Полигон в странице: герой стоит, зомби не ходят сами по себе - всё расставляет тест.
const ARENA = `window.__arena = async (weapon, { hp = 100000, fork = false } = {}) => {
  const G = await import('./js/game/game.js');
  const Cb = await import('./js/game/combat.js');
  const { WEAPONS } = await import('./js/game/config.js');
  __game.manual(true); __game.seed(5);
  const run = G.createRun(6);
  run.L.items.length = 0; run.L.minis = []; run.L.bossD = 1e9; run.L.stopD = 1e9;
  run.L.forks = fork ? [{ d: -5, len: 60, sides: [] }] : [];
  run.forkIdx = run.L.forks.length;
  run.L.def = { ...run.L.def, zombieHp: hp, zombieDmg: 1 };
  run.weapon = weapon; run.silent = true; run.phase = 'test'; run.cooldown = 0;
  const w = WEAPONS[weapon];
  const add = (x, d, type = 'normal') => {
    Cb.addZombie(run, { type, x, d, lane: fork ? Math.sign(x) : 0 });
    const z = run.zombies[run.zombies.length - 1];
    z.hp0 = z.hp;
    return z;
  };
  const step = (sec, each) => {
    for (let i = 0; i < Math.round(sec * 60); i++) { G.stepRun(run, 1 / 60, () => {}, () => {}); each?.(); }
  };
  // ровно один выстрел
  const once = () => { run.cooldown = 0; step(1 / 60); run.cooldown = 1e9; };
  // стоящие на месте цели: шаг не двигает их сам
  const hold = (z, x, d) => () => { z.x = x; z.d = d; };
  const lost = (z) => z.hp0 - z.hp;
  return { run, w, add, step, once, hold, lost, G };
};`;

const arena = async (open, o) => {
  const s = await open(o);
  await s.page.evaluate(ARENA);
  return s.page;
};

module.exports = [
  ['бумеранг: сквозь врагов туда и обратно (по два удара), возвращается в руку', async ({ open }) => {
    const page = await arena(open);
    const r = await page.evaluate(async () => {
      const a = await __arena('boomerang');
      const z = [a.add(0, 6), a.add(0, 9), a.add(0, 12), a.add(3, 9)];
      const pin = z.map((o) => a.hold(o, o.x, o.d));
      a.once();
      const flying = a.run.shots.length;
      let far = 0;
      a.step(a.w.flight + 0.1, () => { pin.forEach((f) => f()); for (const p of a.run.shots) far = Math.max(far, p.d); });
      return { flying, left: a.run.shots.length, far, hits: z.map((o) => Math.round(a.lost(o) / (a.lost(z[0]) / 2))), dmg: a.lost(z[0]) };
    });
    assert.strictEqual(r.flying, 1);
    assert.deepStrictEqual(r.hits, [2, 2, 2, 0]);
    assert(r.far > 14 && r.far <= 15.01, 'дальность ' + r.far);
    assert.strictEqual(r.left, 0);
  }],
  ['дробовик: 6 дробин веером, вблизи сильнее, отбрасывает (здоровяка слабее)', async ({ open }) => {
    const page = await arena(open);
    const r = await page.evaluate(async () => {
      const shot = async (d, type = 'normal') => {
        const a = await __arena('shotgun');
        const z = a.add(0, d, type);
        a.once();
        const n = a.run.shots.length, spread = new Set(a.run.shots.map((p) => Math.sign(p.vx))).size;
        let pushed = 0;
        a.step(0.7, () => { if (z.d > pushed) pushed = z.d; });
        return { n, spread, lost: a.lost(z), back: pushed - d };
      };
      return { near: await shot(4), far: await shot(13), tank: await shot(4, 'tank'), gone: await shot(19) };
    });
    assert.strictEqual(r.near.n, 6);
    assert.strictEqual(r.near.spread, 2, 'веер в обе стороны');
    assert(r.near.lost > r.far.lost * 1.5, `вблизи ${r.near.lost}, вдали ${r.far.lost}`);
    assert(r.near.back > 0.4, 'отброс ' + r.near.back);
    assert(r.tank.back > 0 && r.tank.back < r.near.back * 0.7, 'здоровяк ' + r.tank.back);
    assert.strictEqual(r.gone.lost, 0, 'дальше дальности не бьёт');
  }],
  ['заморозка: замедляет, третье попадание - лёд на 1 с, держать во льду без конца нельзя', async ({ open }) => {
    const page = await arena(open);
    const r = await page.evaluate(async () => {
      const a = await __arena('freezer');
      const z = a.add(0, 14);
      const stages = [];
      for (let i = 0; i < 3; i++) { a.once(); a.step(0.45); stages.push([z.frost, z.ice > 0]); }
      const at = z.d;
      a.step(0.4);
      const still = at - z.d;
      a.step(1);
      // непрерывный огонь: доля времени во льду
      let ice = 0, n = 0;
      a.run.cooldown = 0;
      a.step(8, () => { z.d = 14; n++; if (z.ice > 0) ice++; });
      // сразу после льда и весь «отогрев» замедление действует - и под попаданиями, и без них
      const thaw = async (fire) => {
        const b = await __arena('freezer');
        const o = b.add(0, 14);
        for (let i = 0; i < 3; i++) { b.once(); b.step(0.45); }
        while (o.ice > 0) b.step(1 / 60);
        if (fire) b.run.cooldown = 0;
        let fastest = 0, iced = false, prev = o.d;
        b.step(0.95, () => { fastest = Math.max(fastest, (prev - o.d) * 60); prev = o.d; if (o.ice > 0) iced = true; });
        return { fastest: +fastest.toFixed(2), iced };
      };
      const thawed = [await thaw(true), await thaw(false)];
      // замедление проходит само
      a.run.cooldown = 1e9; a.run.shots.length = 0; a.step(3.5);
      return { thawed, stages, still, share: ice / n, frost: z.frost, speed: z.speed };
    });
    assert.deepStrictEqual(r.stages, [[0.5, false], [0.5, false], [1, true]]);
    assert.strictEqual(r.still, 0, 'во льду не идёт');
    assert.deepStrictEqual(r.thawed, [{ fastest: 0.9, iced: false }, { fastest: 0.9, iced: false }], 'после льда: замедлен, но не замерзает');
    assert(r.share > 0.15 && r.share < 0.55, 'доля во льду ' + r.share);
    assert.strictEqual(r.frost, 0);
    assert.strictEqual(r.speed, 2);
  }],
  ['заморозка на боссе: только реже атакует, щит и удары не меняются', async ({ open }) => {
    const page = await arena(open);
    const r = await page.evaluate(async () => {
      const B = await import('./js/game/boss.js');
      const fight = async (weapon) => {
        const a = await __arena(weapon);
        B.spawnBoss(a.run, false, 12);
        Object.assign(a.run.boss, { state: 'fight', cd: 1, hp: 300, maxHp: 300 });
        a.run.hp = a.run.maxHp = 1e6;
        let zones = 0, seen = new Set(), t = 0, warns = new Set();
        while (a.run.boss.state === 'fight' && t < 45) {
          a.run.x = a.run.targetX = a.run.boss.x; a.run.hp = a.run.maxHp; a.run.over = null;
          a.step(1 / 60); t += 1 / 60;
          for (const z of a.run.zones) { if (!seen.has(z)) { seen.add(z); zones++; warns.add(z.warn); } }
        }
        return { t, zones, rate: zones / t, warns: [...warns], frost: a.run.boss.chillT > 0 };
      };
      return { ice: await fight('freezer'), bow: await fight('bow') };
    });
    assert(r.ice.t >= 10.5 && r.ice.t < 30 && r.bow.t >= 10.5, 'щит минимального боя: ' + r.ice.t);
    assert(r.bow.warns.includes(r.ice.warns[0]) || r.ice.warns[0] > 1, 'время предупреждения то же');
    assert(r.ice.rate > 0, 'замороженный босс всё равно атакует');
    return `бой заморозкой ${r.ice.t.toFixed(1)} с, атак/с ${r.ice.rate.toFixed(2)}; луком ${r.bow.t.toFixed(1)} с, ${r.bow.rate.toFixed(2)}`;
  }],
  ['молния: сама находит цель, цепь ещё на 4 без повторов, не через барьер', async ({ open }) => {
    const page = await arena(open);
    const r = await page.evaluate(async () => {
      const a = await __arena('lightning');
      const z = [];
      for (let i = 0; i < 8; i++) z.push(a.add(-3 + i * 0.3, 8 + i * 1.5));
      const far = a.add(3, 30);
      a.once();
      const hit = z.filter((o) => a.lost(o) > 0).length, dmg = new Set(z.map((o) => a.lost(o)).filter(Boolean)).size;
      const points = a.run.bolt.count;
      a.step(0.3);
      const boltGone = !a.run.bolt.h;
      // барьер: соседняя сторона в метре, но недосягаема
      const b = await __arena('lightning', { fork: true });
      const mine = [b.add(0.9, 8), b.add(0.9, 9.5)], other = [b.add(-0.9, 8), b.add(-0.9, 9)];
      b.run.x = b.run.targetX = 2;
      b.once();
      // без цели не стреляет и остаётся наготове
      const c = await __arena('lightning');
      c.step(1);
      return { hit, dmg, points, far: a.lost(far), boltGone, mine: mine.filter((o) => b.lost(o) > 0).length,
        other: other.filter((o) => b.lost(o) > 0).length, idle: [c.run.cooldown, !!c.run.bolt.h] };
    });
    assert.deepStrictEqual([r.hit, r.dmg, r.points, r.far], [5, 1, 6, 0]);
    assert(r.boltGone, 'разряд гаснет');
    assert.deepStrictEqual([r.mine, r.other], [2, 0]);
    assert.deepStrictEqual(r.idle, [0, false]);
  }],
  ['мортира: дуга, взрыв 3 м, огонь на земле 2 с, не через барьер', async ({ open }) => {
    const page = await arena(open);
    const r = await page.evaluate(async () => {
      const a = await __arena('mortar');
      const t = a.add(0, 14), near = a.add(2.5, 14), out = a.add(0, 19.5);
      const pin = [a.hold(t, 0, 14), a.hold(near, 2.5, 14), a.hold(out, 0, 19.5)];
      a.once();
      let top = 0, boomAt = 0, time = 0;
      a.step(1, () => { pin.forEach((f) => f()); time += 1 / 60; for (const p of a.run.shots) top = Math.max(top, p.y); if (!boomAt && a.run.fx.length) boomAt = time; });
      const first = [a.lost(t), a.lost(near), a.lost(out)];
      const burning = a.run.fx.length;
      a.step(1.9, () => pin.forEach((f) => f()));
      const afterFire = [a.lost(t), a.run.fx.length];
      a.step(1, () => pin.forEach((f) => f()));
      const b = await __arena('mortar', { fork: true });
      const mine = b.add(0.9, 12), other = b.add(-0.9, 12);
      b.run.x = b.run.targetX = 1.5;
      b.once();
      b.step(2.5, () => { mine.x = 0.9; mine.d = 12; other.x = -0.9; other.d = 12; });
      return { top, boomAt, first, burning, afterFire, stop: a.lost(t), mine: b.lost(mine), other: b.lost(other), dmg: a.w.dmg };
    });
    assert(r.top > 2.5, 'летит дугой: ' + r.top);
    assert(Math.abs(r.boomAt - 0.65) < 0.1, 'время полёта ' + r.boomAt);
    assert(r.first[0] >= r.dmg && r.first[1] >= r.dmg && r.first[2] === 0, 'взрыв ' + r.first);
    assert(r.burning >= 1 && r.afterFire[0] > r.first[0], 'огонь жжёт');
    assert.strictEqual(r.afterFire[1], 0, 'через 2 с огонь гаснет');
    assert.strictEqual(r.stop, r.afterFire[0]);
    assert(r.mine > 0 && r.other === 0, `барьер: ${r.mine} / ${r.other}`);
  }],
  ['лазер: луч сквозь всех, 2,5 с работы, 1 с остывания, нагрев виден на плашке', async ({ open }) => {
    const page = await arena(open);
    const r = await page.evaluate(async () => {
      const a = await __arena('laser');
      const z = [a.add(0, 8), a.add(0, 15), a.add(0, 24), a.add(2.5, 10)];
      const pin = z.map((o) => a.hold(o, o.x, o.d));
      let on = 0, off = 0, first = 0, t = 0, sawCooling = false;
      a.step(7, () => {
        pin.forEach((f) => f()); t += 1 / 60;
        if (a.run.beamOn) { on++; } else { off++; if (!first) first = t; }
        if (a.run.coolT > 0) sawCooling = true;
      });
      const lost = z.map((o) => a.lost(o));
      // без целей луча нет и он остывает
      a.run.zombies.forEach((o) => { o.dead = true; });
      a.step(2);
      return { lost, on: on / 60, off: off / 60, first, sawCooling, idle: [a.run.beamOn, a.run.heat] };
    });
    assert(r.lost[0] > 0 && r.lost[0] === r.lost[1] && r.lost[1] === r.lost[2], 'сквозь всех ' + r.lost);
    assert.strictEqual(r.lost[3], 0);
    assert(Math.abs(r.first - 2.5) < 0.1, 'перегрев через ' + r.first);
    assert(Math.abs(r.off - 2) < 0.2 && r.sawCooling, `в остывании ${r.off} с из 7`);
    assert.deepStrictEqual(r.idle, [false, 0]);
    // в настоящей игре: переменная на плашке, гул выключается на паузе
    await page.evaluate(async () => {
      const { LEVELS } = await import('./js/game/config.js');
      const A = await import('./js/game/audio.js');
      A.unlock();
      LEVELS[5].start = 'laser';
      __game.start(6); __game.step(6);
      for (let i = 0; i < 200 && !__game.state().beam; i++) __game.step(0.1);
      __game.step(0.5);
    });
    await page.waitForTimeout(300);
    const live = await page.evaluate(() => ({ beam: __game.state().beam, heat: __game.state().heat,
      css: document.querySelector('#hud-weapon').style.getPropertyValue('--cool'), log: window.__snd.includes('beam_on') }));
    assert(live.beam && live.heat > 0 && Number(live.css) > 0 && live.log, JSON.stringify(live));
    await page.evaluate(() => { window.__snd.length = 0; __game.setPaused(true); });
    await page.waitForTimeout(500);
    const paused = await page.evaluate(async () => { const h = __game.state().heat; __game.step(2); return { off: window.__snd.includes('beam_off'), same: h === __game.state().heat }; });
    assert.deepStrictEqual(paused, { off: true, same: true });
  }],
  ['дробь и прочие снаряды не пролетают через барьер развилки', async ({ open }) => {
    const page = await arena(open);
    const r = await page.evaluate(async () => {
      const out = {};
      for (const id of ['shotgun', 'freezer', 'boomerang', 'laser', 'crossbow']) {
        const a = await __arena(id, { fork: true });
        const other = [a.add(-0.8, 6), a.add(-1.2, 10), a.add(-0.8, 13)];
        const pin = other.map((o) => a.hold(o, o.x, o.d));
        a.add(2.5, 9);
        a.run.x = a.run.targetX = 0.75;
        a.step(2, () => pin.forEach((f) => f()));
        out[id] = other.reduce((s, o) => s + a.lost(o), 0);
      }
      return out;
    });
    assert.deepStrictEqual(r, { shotgun: 0, freezer: 0, boomerang: 0, laser: 0, crossbow: 0 });
  }],
  ['развилки: только оружие уровня, новое - не позже второй, без понижения', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const { buildLevel, forkWeapons } = await import('./js/game/level.js');
      const { LEVELS, WEAPONS, weaponsOf } = await import('./js/game/config.js');
      const rng = await import('./js/game/rng.js');
      const bad = [];
      for (let n = 1; n <= LEVELS.length; n++) {
        rng.seed(n);
        const L = buildLevel(n), unlock = LEVELS[n - 1].unlock;
        if (weaponsOf(n).filter((id) => WEAPONS[id].special).pop() !== unlock) bad.push(`L${n}: открывает не ${unlock}`);
        // все варианты выбора сторон
        for (let mask = 0; mask < 1 << L.forks.length; mask++) {
          const run = { L, weapon: LEVELS[n - 1].start };
          let offered = -1;
          L.forks.forEach((f, i) => {
            const o = forkWeapons(f, run);
            if (!o) return;
            for (const id of [o.small, o.big]) {
              if (!L.weapons.includes(id)) bad.push(`L${n}: чужое ${id}`);
              if (WEAPONS[id].tier < WEAPONS[run.weapon].tier) bad.push(`L${n}: понижение ${run.weapon} -> ${id}`);
            }
            if (WEAPONS[o.big].tier <= WEAPONS[o.small].tier) bad.push(`L${n}: большая не лучше малой ${o.big}/${o.small}`);
            if (offered < 0 && o.big === unlock) offered = i;
            run.weapon = mask & (1 << i) ? o.big : o.small;
          });
          if (offered < 0 || offered > 1) bad.push(`L${n} выбор ${mask}: ${unlock} на развилке ${offered + 1}`);
        }
      }
      return [...new Set(bad)];
    });
    assert.deepStrictEqual(r, []);
  }],
  ['«НОВОЕ ОРУЖИЕ» один раз и на выбранном языке; старое сохранение цело; карточки уровней с иконками', async ({ open }) => {
    const save = { coins: 77, unlocked: 3, stars: [3, 2, 0, 0, 0, 0], upgrades: { damage: 2, health: 1, rate: 0, magnet: 0 }, music: false, sound: false, lang: 'ru' };
    const { page } = await open({ save });
    const cards = await page.evaluate(() => {
      document.querySelector('#btn-levels').click();
      return [...document.querySelectorAll('.level-card[data-level]')].map((c) => [c.querySelector('.level-weapon').getAttribute('src').match(/weapon-(\w+)/)[1], c.classList.contains('locked')]);
    });
    assert.deepStrictEqual(cards.map((c) => c[0]), ['boomerang', 'shotgun', 'freezer', 'lightning', 'mortar', 'laser']);
    assert.deepStrictEqual(cards.map((c) => c[1]), [false, false, false, true, true, true]);
    const play = () => page.evaluate(() => {
      const seen = new Set();
      __game.manual(true); __game.seed(3); __bot.reset(); __game.start(3);
      for (let i = 0; i < 2000 && __game.state().screen === 'game'; i++) {
        const x = __bot.decide({ policy: 'smart', side: 'small' });
        if (x !== null) __game.setTargetX(x);
        __game.step(0.1);
        const e = document.querySelector('#toast');
        if (e.classList.contains('show')) seen.add(e.textContent);
      }
      const s = __game.save();
      return { seen: [...seen].filter((m) => m.startsWith('НОВОЕ')), s: [s.unlocked >= 3, s.upgrades.damage, s.seen] };
    });
    const a = await play(), b = await play();
    assert.deepStrictEqual(a.seen, ['НОВОЕ ОРУЖИЕ: ЗАМОРОЗКА']);
    assert.deepStrictEqual(b.seen, []);
    assert.deepStrictEqual(a.s, [true, 2, ['freezer']]);
  }],
  ['особое оружие не создаёт ресурсов видеокарты посреди забега', async ({ open }) => {
    const { page } = await open({ init: FAKE_RAF });
    const r = await page.evaluate(async () => {
      const { LEVELS } = await import('./js/game/config.js');
      const { data } = await import('./js/game/save.js');
      Object.assign(data.upgrades, { damage: 10, health: 10, rate: 8 });
      data.unlocked = 6;
      window.__fake = true;
      await new Promise((ok) => setTimeout(ok, 100));
      let now = performance.now();
      const out = {};
      for (const id of ['boomerang', 'shotgun', 'freezer', 'lightning', 'mortar', 'laser']) {
        LEVELS[5].start = id;
        __game.manual(true); __game.seed(9); __bot.reset(); __game.start(6);
        window.__tick(now += 16);
        const before = { ...window.__gl };
        let peak = 0;
        for (let i = 0; i < 1500 && __game.state().screen === 'game' && !__game.state().over; i++) {
          const x = __bot.decide({ policy: 'smart', side: 'big' });
          if (x !== null) __game.setTargetX(x);
          __game.step(1 / 15);
          if (i % 2 === 0) window.__tick(now += 33);
          peak = i;
        }
        out[id] = Object.keys(before).map((k) => window.__gl[k] - before[k]).join(',');
      }
      return out;
    });
    for (const [id, grown] of Object.entries(r)) {
      const [programs, textures, buffers] = grown.split(',').map(Number);
      // новые текстуры - только щиты развилок, как и в замерах производительности
      assert(programs === 0 && buffers === 0 && textures <= 8, `${id}: шейдеры,текстуры,буферы +${grown}`);
    }
    return JSON.stringify(r);
  }],
];
