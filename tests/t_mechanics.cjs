const assert = require('assert');
const MAX = { coins: 0, unlocked: 6, stars: [0, 0, 0, 0, 0, 0], upgrades: { damage: 10, health: 10, rate: 8, magnet: 5 } };
const ORDER = ['stone', 'spear', 'bow', 'crossbow', 'boomerang', 'shotgun', 'freezer', 'lightning', 'mortar', 'laser'];

// Проходит все развилки уровня выбранной стороной, пытаясь перелезть через барьер.
function forkProbe({ level, side }) {
  const g = __game, out = [];
  g.manual(true); g.seed(level * 100 + 3); __bot.reset(); g.start(level);
  let cur = null, done = 0;
  for (let i = 0; i < 20000; i++) {
    const s = g.state();
    if (s.screen !== 'game') break;
    const up = g.upcoming();
    const forks = up.filter((u) => u.type === 'fork' && s.z - u.z > 20 && s.z - u.z < 30);
    if (!cur && forks.length === 2) {
      const big = forks[0].zombies > forks[1].zombies ? forks[0] : forks[1];
      const pick = side === 'big' ? big : forks.find((f) => f !== big);
      const count = (sgn) => up.filter((u) => u.type === 'zombie' && u.x * sgn > 0 && forks[0].z - u.z > 12 && forks[0].z - u.z < 31).length;
      const signs = forks.map((f) => ({ x: f.x, weapon: f.weaponId, zombies: f.zombies, real: count(Math.sign(f.x)) }));
      cur = { z: forks[0].z, entry: null, sgn: Math.sign(pick.x), weapon: pick.weaponId, signs, crossed: 0, got: null };
    }
    let x = __bot.decide({ policy: 'smart', side });
    if (cur) {
      const d = cur.z - s.z;   // насколько герой зашёл за начало барьера
      if (d > -12 && d < 1) x = cur.sgn * 2.3;
      else if (d >= 1 && d < 44) { x = -cur.sgn * 3.9; if (s.x * cur.sgn < 0.7) cur.crossed++; }
      if (d > -5 && cur.entry === null) cur.entry = s.weapon;
      if (d >= 30 && d < 35.5) cur.before = s.weapon;
      if (d > 36.5 && cur.got === null) cur.got = s.weapon;
      if (d >= 44) { out.push(cur); cur = null; done++; }
    }
    if (x !== null) g.setTargetX(x);
    g.step(1 / 30);
  }
  return { out, over: g.state().screen };
}

module.exports = [
  ['развилки: барьер не перейти, оружие = щит, зомби на щите = зомби в полосе', async ({ open }) => {
    const { page } = await open({ save: MAX });
    const bad = []; let n = 0;
    for (let level = 1; level <= 6; level++) for (const side of ['big', 'small']) {
      const r = await page.evaluate(forkProbe, { level, side });
      for (const f of r.out) {
        n++;
        const id = `L${level} ${side}`;
        for (const s of f.signs) if (s.real !== s.zombies) bad.push(`${id}: на щите ${s.zombies}, в полосе ${s.real}`);
        if (f.crossed) bad.push(`${id}: перешёл барьер`);
        const want = ORDER.indexOf(f.weapon) > ORDER.indexOf(f.before) ? f.weapon : f.before;
        if (f.got !== want) bad.push(`${id}: щит ${f.weapon}, было ${f.before}, стало ${f.got}`);
      }
    }
    assert.deepStrictEqual(bad, []);
    assert(n >= 20, 'проверено развилок: ' + n);
    return 'развилок: ' + n;
  }],
  ['щит большой стороны всегда лучше нынешнего оружия, малой - не хуже', async ({ open }) => {
    const { page } = await open({ save: MAX });
    const bad = [];
    for (let level = 1; level <= 6; level++) {
      const r = await page.evaluate(forkProbe, { level, side: 'big' });
      r.out.forEach((f, i) => f.signs.forEach((s) => {
        const diff = ORDER.indexOf(s.weapon) - ORDER.indexOf(f.entry);
        if (diff < 0 || (Math.sign(s.x) === f.sgn && !diff)) bad.push(`L${level} №${i + 1}: щит ${s.weapon}, в руках уже ${f.entry}`);
      }));
    }
    assert.deepStrictEqual(bad, []);
  }],
  ['первая развилка: большая толпа не является гарантированной смертью (без прокачки)', async ({ open }) => {
    const { page } = await open();
    const dead = [];
    for (let level = 1; level <= 6; level++) {
      let d = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const r = await page.evaluate((o) => __bot.run(o), { level, seed, policy: 'smart', side: 'big' });
        if (r.screen === 'lose' && r.progress < 0.3) d++;
      }
      if (d === 4) dead.push('L' + level);
    }
    assert.deepStrictEqual(dead, [], 'всегда гибель на первой развилке: ' + dead);
  }],
  ['без прокачки осторожный игрок (меньшая толпа) может пройти уровни 4 и 5', async ({ open }) => {
    const { page } = await open();
    const res = {};
    for (const level of [4, 5]) {
      res[level] = 0;
      for (let seed = 1; seed <= 8; seed++) {
        const r = await page.evaluate((o) => __bot.run(o), { level, seed: seed * 7919, policy: 'smart', side: 'sign' });
        if (r.screen === 'win') res[level]++;
      }
    }
    assert(res[4] && res[5], 'побед из 8: ' + JSON.stringify(res));
  }],
  ['каждый тип ворот меняет именно ту характеристику (плюс и минус)', async ({ open }) => {
    const { page } = await open();
    const bad = await page.evaluate(async () => {
      const P = await import('./js/game/player.js');
      const L = await import('./js/game/level.js');
      const C = await import('./js/game/combat.js');
      const bad = [];
      const mk = () => ({ heroLevel: 3, xp: 2, hp: 60, maxHp: P.maxHpFor(3), dmgMult: 1, rateMult: 1, x2: 0, era: 0, weapon: 'bow', x: 0, d: 0, silent: true, shake: 0, over: null, coins: 0, slow: 0 });
      const snap = (r) => ({ xp: r.heroLevel * 1000 + r.xp, hp: r.hp, dmg: C.weaponDamage(r), rate: C.weaponRate(r), x2: r.x2 });
      for (const spec of ['xp:8', '-xp:5', 'hp:20', '-hp:20', 'dmg:20', '-dmg:20', 'rate:15', '-rate:15', 'x2']) {
        const g = L.parseGate(spec), r = mk(), a = snap(r);
        P.applyGate(r, g);
        const b = snap(r), key = g.stat === 'x2' ? 'x2' : g.stat;
        if (g.good ? !(b[key] > a[key]) : !(b[key] < a[key])) bad.push(spec + ' не изменил ' + key);
        for (const k in a) if (k !== key && !(k === 'hp' && key === 'xp') && a[k] !== b[k] && !(key === 'xp' && (k === 'dmg'))) bad.push(spec + ' задел ' + k);
        if (document.getElementById('toast').textContent !== g.label) bad.push(spec + ' тост');
      }
      return bad;
    });
    assert.deepStrictEqual(bad, []);
  }],
  ['ворота в забеге: срабатывает ровно та панель, на чьей половине герой', async ({ open }) => {
    const { page } = await open({ save: MAX });
    const r = await page.evaluate(() => {
      const g = __game, bad = [], text = { xp: 'ОПЫТ', hp: '♥', dmg: 'УРОН', rate: 'ТЕМП', x2: 'x2' };
      let n = 0;
      for (let level = 1; level <= 6; level++) {
        g.manual(true); g.seed(level + 40); __bot.reset(); g.start(level);
        let pend = null;
        for (let i = 0; i < 30000 && g.state().screen === 'game'; i++) {
          const s = g.state();
          const gates = g.upcoming().filter((u) => u.type === 'gate' && s.z - u.z < 10);
          let x = __bot.decide({ policy: 'smart', side: 'sign' });
          if (gates.length) {
            const pick = gates.filter((u) => u.z === gates[0].z).sort((a, b) => a.x - b.x)[n % 2] || gates[0];
            x = pick.x; pend = pick;
          }
          if (x !== null) g.setTargetX(x);
          document.getElementById('toast').textContent = '';
          g.step(1 / 60);
          if (pend && !g.upcoming().some((u) => u.type === 'gate' && u.z === pend.z)) {
            const t = document.getElementById('toast').textContent;
            const sign = pend.gate === 'x2' ? 'x2' : (pend.good ? '+' : '−') + pend.value;
            if (!t.includes(sign) || !t.includes(text[pend.gate])) bad.push(`L${level}: ждали ${sign} ${pend.gate}, тост «${t}»`);
            n++; pend = null;
          }
        }
      }
      return { n, bad };
    });
    assert.deepStrictEqual(r.bad, []);
    assert(r.n > 20);
    return 'ворот: ' + r.n;
  }],
  ['анти-бонусы: череп отнимает здоровье и опыт, красные ворота могут довести до проигрыша', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const P = await import('./js/game/player.js');
      const run = { heroLevel: 4, xp: 1, hp: 100, maxHp: 121, era: 1, x: 0, d: 0, silent: true, shake: 0, over: null };
      P.collectOrb(run, 'bad');
      const a = { lvl: run.heroLevel, era: run.era, hp: run.hp };
      run.hp = 5; P.applyGate(run, { good: false, stat: 'hp', value: 20, label: 'x' });
      return { a, over: run.over, hp: run.hp };
    });
    assert(r.a.lvl === 3 && r.a.era === 0 && r.a.hp < 100 && r.over === 'lose' && r.hp === 0, JSON.stringify(r));
  }],
  ['эпохи меняются на уровнях героя 4, 8, 12 со звуком и вспышкой', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const P = await import('./js/game/player.js');
      const run = { heroLevel: 1, xp: 0, hp: 100, maxHp: 100, era: 0, x: 0, d: 0, x2: 0, silent: true };
      const seen = [];
      for (let i = 0; i < 600; i++) { const e = run.era; P.gainXp(run, 1); if (run.era !== e) seen.push([run.heroLevel, run.era]); }
      return { seen, snd: window.__snd.filter((s) => s === 'era').length, cls: document.getElementById('flash').className };
    });
    assert.deepStrictEqual(r.seen, [[4, 1], [8, 2], [12, 3]]);
    assert(r.snd === 3 && r.cls.includes('evolve'));
  }],
  ['атаки босса всегда с красной зоной ≥0.9 с (урона «из ниоткуда» нет)', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(() => {
      const g = __game, unfair = []; let minWarn = 9;
      for (const level of [2, 3]) for (let seed = 1; seed <= 6; seed++) {
        g.manual(true); g.seed(seed * 7919); __bot.reset(); g.start(level);
        for (let i = 0; i < 20000 && g.state().screen === 'game'; i++) {
          const x = __bot.decide({ policy: 'smart', side: 'small' });
          if (x !== null) g.setTargetX(x);
          const a = g.state(), zones = g.upcoming().filter((u) => u.type === 'danger');
          zones.forEach((z) => { minWarn = Math.min(minWarn, z.warn); });
          g.step(1 / 30);
          const b = g.state();
          if (a.boss && a.boss.time > 1 && !zones.length && !a.zombiesAlive && b.hp < a.hp - 1) unfair.push(`L${level} бой ${a.boss.time.toFixed(1)} c: -${Math.round(a.hp - b.hp)} hp без зоны`);
        }
        if (unfair.length) return { unfair: unfair.slice(0, 3), minWarn };
      }
      return { unfair, minWarn };
    });
    assert(r.minWarn >= 0.9);
    assert.deepStrictEqual(r.unfair, []);
  }],
];
