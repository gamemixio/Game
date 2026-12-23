// Тесты серверной части на настоящем локальном Postgres: node supabase/tests/run.cjs [фильтр]
// Нужен установленный Postgres 15+ (путь к bin можно задать в PG_BIN). Временная база
// создаётся в системной временной папке и удаляется после прогона.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { randomUUID } = require('crypto');

const HERE = __dirname;
const SCHEMA = path.join(HERE, '..', 'schema.sql');
const GAME = path.join(HERE, '..', '..', 'js', 'game');

const BIN = process.env.PG_BIN || (() => {
  try {
    const v = fs.readdirSync('/usr/lib/postgresql').sort((a, b) => b - a)[0];
    return `/usr/lib/postgresql/${v}/bin`;
  } catch { return ''; }
})();
const bin = (name) => (BIN ? path.join(BIN, name) : name);
const asRoot = process.getuid?.() === 0; // сервер Postgres не запускается от root
const pgRun = (name, args) => (asRoot
  ? execFileSync('runuser', ['-u', 'postgres', '--', bin(name), ...args], { stdio: 'pipe' })
  : execFileSync(bin(name), args, { stdio: 'pipe' }));

let dir;
function psql(db, sql, user = 'postgres') {
  return new Promise((ok, no) => {
    const p = spawn(bin('psql'), ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose',
      '-h', dir, '-U', user, '-d', db], { env: { ...process.env, PGCLIENTENCODING: 'UTF8' } });
    let out = '', err = '';
    p.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
    p.stderr.setEncoding('utf8').on('data', (d) => { err += d; });
    p.on('close', (code) => (code ? no(new Error(err.trim())) : ok(out.trim())));
    p.stdin.end(sql);
  });
}

const q = (v) => (v === null || v === undefined ? 'null'
  : typeof v === 'number' || typeof v === 'boolean' ? String(v)
    : typeof v === 'object' ? `${q(JSON.stringify(v))}::jsonb` : `'${v.replace(/'/g, "''")}'`);

// Одна тестовая база и всё, что в ней делают игроки, админ и владелец проекта.
function world(db) {
  const sql = (s) => psql(db, s);
  const one = async (s) => JSON.parse((await sql(`select to_jsonb((${s}));`)) || 'null');
  const call = async (uid, fn, ...args) => {
    const out = await sql(`set role authenticated;\nset request.jwt.claim.sub = ${q(uid || '')};\n`
      + `select public.${fn}(${args.map(q).join(', ')});`);
    return JSON.parse(out);
  };
  const fails = async (promise, code) => {
    await assert.rejects(promise, (e) => {
      assert(e.message.includes(code), `ждали ${code}, получили: ${e.message.split('\n')[0]}`);
      return true;
    });
  };
  const user = async () => {
    const id = randomUUID();
    await sql(`insert into auth.users (id, is_anonymous) values (${q(id)}, true);`);
    return id;
  };
  // preset - что игрок «уже наиграл»: ставится прямо в базе
  const player = async (nick = 'Игрок', preset = {}, lang = 'ru') => {
    const id = await user();
    await call(id, 'register_player', nick, lang, '1.0');
    if (preset.coins) await sql(`select game.add_coins(${q(id)}, ${preset.coins}, 'admin', null);`);
    if (preset.unlocked) await sql(`update game.players set unlocked = ${preset.unlocked} where id = ${q(id)};`);
    if (preset.upgrades) await sql(`update game.players set upgrades = upgrades || ${q(preset.upgrades)} where id = ${q(id)};`);
    return id;
  };
  const admin = async () => {
    const id = await user();
    await sql(`insert into game.admins (user_id) values (${q(id)});`);
    return id;
  };
  // «прошло время»: забеги можно сдавать, будто игрок долго играл офлайн
  const rest = (id) => sql(`update game.players set played_until = now() - interval '72 hours' where id = ${q(id)};`);
  const coins = (id) => one(`select coins from game.players where id = ${q(id)}`);
  return { db, sql, one, call, fails, user, player, admin, rest, coins };
}

const run = (o = {}) => ({ id: randomUUID(), level: 1, result: 'win', coins: 50, progress: 1, duration: 75, stars: 3, ...o });

// держит строку игрока, пока все участники гонки не встанут в очередь
async function race(w, playerId, actions) {
  const blocker = w.sql(`begin; select 1 from game.players where id = ${q(playerId)} for update; select pg_sleep(1.2); commit;`);
  await new Promise((r) => setTimeout(r, 300));
  const results = await Promise.allSettled(actions.map((a) => a()));
  await blocker;
  return results;
}

const tests = [
  ['права: таблицы закрыты, функции только вошедшим, админские только админу', async (w) => {
    assert.strictEqual(await w.sql("select rolsuper from pg_roles where rolname = current_user;"), 'f');
    const uid = await w.player();
    const tables = (await w.sql("select tablename from pg_tables where schemaname = 'game' order by 1;")).split('\n');
    assert.strictEqual(tables.length, 10);
    assert.strictEqual(await w.sql("select count(*) from pg_tables where schemaname = 'game' and not rowsecurity;"), '0');
    assert.strictEqual(await w.sql("select count(*) from pg_tables where schemaname = 'public';"), '0');
    for (const role of ['anon', 'authenticated']) {
      for (const t of tables) {
        await w.fails(w.sql(`set role ${role}; select * from game.${t};`), '42501');
        await w.fails(w.sql(`set role ${role}; delete from game.${t};`), '42501');
      }
      await w.fails(w.sql(`set role ${role}; insert into game.admins (user_id) values (${q(uid)});`), '42501');
      await w.fails(w.sql(`set role ${role}; select game.add_coins(${q(uid)}, 100, 'admin', null);`), '42501');
    }
    const fns = JSON.parse(await w.sql(`select jsonb_agg(jsonb_build_object('name', p.proname, 'sig', p.oid::regprocedure::text,
      'definer', p.prosecdef, 'config', p.proconfig::text, 'anon', has_function_privilege('anon', p.oid, 'execute'),
      'auth', has_function_privilege('authenticated', p.oid, 'execute'),
      'args', (select coalesce(string_agg('null::' || format_type(t, null), ', ' order by i), '')
               from unnest(p.proargtypes) with ordinality a(t, i))) order by p.proname)
      from pg_proc p where p.pronamespace = 'public'::regnamespace;`));
    assert.strictEqual(fns.length, 19);
    for (const f of fns) {
      assert(f.definer && f.config.includes('search_path=\\"\\"') && !f.anon && f.auth, JSON.stringify(f));
      await w.fails(w.sql(`set role anon; select public.${f.name}(${f.args});`), '42501');
      await w.fails(w.sql(`set role authenticated; select public.${f.name}(${f.args});`), f.name.startsWith('admin_') ? 'AUTH_REQUIRED' : 'AUTH_REQUIRED');
      if (f.name.startsWith('admin_')) {
        await w.fails(w.sql(`set role authenticated; set request.jwt.claim.sub = ${q(uid)}; select public.${f.name}(${f.args});`), 'NOT_ADMIN');
      }
    }
    return `таблиц ${tables.length}, функций ${fns.length}`;
  }],

  ['ник: эмодзи и любые знаки можно, пустой и невидимый нельзя', async (w) => {
    const family = '👨‍👩‍👧‍👦', toned = '👨🏽‍👩🏽‍👧🏽‍👦🏽';
    const good = ['A', 'Вася Пупкин', '🔥', '❤️', family.repeat(20), toned.repeat(20), '🇩🇪'.repeat(20), '👍🏽'.repeat(20),
      '1️⃣', 'Ñöł ß ğ', "O'Brien \"; drop--", '%_\\', 'я'.repeat(20), 'क्षि'.repeat(20), 'நீ'.repeat(20), 'हिन्दी नाम', '  край  '];
    const register = async (nick) => w.call(await w.user(), 'register_player', nick, 'ru', '1.0');
    for (const nick of good) assert.strictEqual((await register(nick)).nick, nick.trim());
    const bad = ['', '   ', '\u00a0\u3000', '\u200b\u200b', '\u2800', '\u3164\uffa0', '\ufe0f\u200d', '\u{1d173}', '\u0301',
      '\u0301\u0302\u20dd', '\u093f', '\u0e31', '\u0e49', 'a\nb', 'a\tb', 'x'.repeat(21), 'я'.repeat(21), '🔥'.repeat(21), 'क'.repeat(41), 'я'.repeat(301), family.repeat(30)];
    for (const nick of bad) await w.fails(register(nick), 'NICK_INVALID');
    await w.fails(register(null), 'NICK_INVALID');
    await w.fails(w.call(await w.user(), 'register_player', 'ok', 'xx', '1.0'), 'LANG_INVALID');
    await w.fails(w.call(await w.user(), 'register_player', 'ok', 'ru', 'v'.repeat(33)), 'INPUT_TOO_LARGE');
    await w.fails(w.call(randomUUID(), 'register_player', 'ok', 'ru', '1'), 'AUTH_REQUIRED');
    // тёзки разрешены и различаются по ID
    const a = await w.player('тёзка'), b = await w.player('тёзка');
    const codes = await w.sql(`select code from game.players where id in (${q(a)}, ${q(b)});`);
    const [c1, c2] = codes.split('\n');
    assert(c1 !== c2 && /^[2-9A-HJ-NP-Z]{6}$/.test(c1) && !/[IL]/.test(c1 + c2), codes);
  }],

  ['регистрация: все с нуля, сид от сервера, перенести старое сохранение нельзя', async (w) => {
    const id = await w.user();
    const st = await w.call(id, 'register_player', 'новый', 'de', '1.0');
    assert.deepStrictEqual([st.coins, st.unlocked, st.stars, st.upgrades],
      [0, 1, [0, 0, 0, 0, 0, 0], { damage: 0, health: 0, rate: 0, magnet: 0 }]);
    assert(st.run_seed > 0);
    const again = await w.call(id, 'register_player', 'другой', 'ru', '2.0');
    assert.deepStrictEqual([again.nick, again.run_seed], ['новый', st.run_seed]);
    assert.strictEqual(await w.sql("select count(*) from pg_proc where proname = 'register_player';"), '1');
    await w.fails(w.sql(`set role authenticated; set request.jwt.claim.sub = ${q(await w.user())};
      select public.register_player('x', 'ru', '1', '{"coins":1000000}'::jsonb);`), '42883');
  }],

  ['забеги: награды как в игре, открытие уровней, повтор не засчитывается', async (w) => {
    const { RULES } = await import(path.join(GAME, 'config.js'));
    const { rewardLevel } = await import(path.join(GAME, 'endless.js'));
    const id = await w.player();
    await w.rest(id);
    const win = run({ coins: 60, stars: 2 });
    let r = await w.call(id, 'submit_runs', [win]);
    assert.deepStrictEqual(r.results, [{ id: win.id, status: 'ok', coins_added: 60 + RULES.winBonus(1) }]);
    assert.deepStrictEqual([r.player.unlocked, r.player.stars[0], r.player.coins], [2, 2, 120]);
    r = await w.call(id, 'submit_runs', [win]);
    assert.deepStrictEqual([r.results[0].status, r.player.coins], ['duplicate', 120]);
    // проигрыш, выход, повторная победа с меньшими звёздами
    r = await w.call(id, 'submit_runs', [run({ level: 2, result: 'lose', coins: 9, progress: 0.4375, duration: 30 }),
      run({ level: 2, result: 'quit', coins: 6, duration: 5 }), run({ stars: 1 })]);
    assert.deepStrictEqual(r.results.map((x) => x.coins_added), [9 + RULES.loseBonus(2, 0.4375), 6, 50 + 60]);
    assert.deepStrictEqual([r.player.unlocked, r.player.stars[0]], [2, 2]);
    // пачка по порядку: каждая победа открывает следующий, дальше 10-го награда не растёт
    await w.sql(`update game.players set unlocked = 9 where id = ${q(id)};`);
    r = await w.call(id, 'submit_runs', [9, 10, 11, 12].map((level) => run({ level, coins: 0, duration: 100 })));
    assert.deepStrictEqual(r.results.map((x) => x.coins_added), [9, 10, 11, 12].map((n) => RULES.winBonus(rewardLevel(n))));
    assert.strictEqual(r.player.unlocked, 13);
    assert.strictEqual(await w.sql(`select sum(amount) from game.coin_log where player_id = ${q(id)};`), String(r.player.coins));
  }],

  ['повторное прохождение пройденного уровня оплачивается каждый раз, тот же UUID - нет', async (w) => {
    const id = await w.player();
    await w.rest(id);
    const same = run({ coins: 80 });
    const r = await w.call(id, 'submit_runs', [same, run({ coins: 80 }), run({ coins: 80 }), same, run({ coins: 80 })]);
    assert.deepStrictEqual(r.results.map((x) => [x.status, x.coins_added]),
      [['ok', 140], ['ok', 140], ['ok', 140], ['duplicate', 140], ['ok', 140]]);
    assert.strictEqual(r.player.coins, 560);
  }],

  ['забеги: проверки уровня, времени, монет и входных данных', async (w) => {
    const id = await w.player();
    await w.rest(id);
    const bad = [
      [run({ level: 3 }), 'LEVEL_LOCKED'], [run({ duration: 10 }), 'TOO_FAST'], [run({ coins: 151 }), 'TOO_MANY_COINS'],
      [run({ result: 'quit', coins: 120, duration: 4 }), 'TOO_MANY_COINS'], [run({ coins: -1 }), 'BAD_RUN'],
      [run({ coins: 1.5 }), 'BAD_RUN'], [run({ level: 0 }), 'BAD_RUN'], [run({ id: 'abc' }), 'BAD_RUN'],
      [run({ result: 'draw' }), 'BAD_RUN'], [run({ duration: '75' }), 'BAD_RUN'], [run({ duration: 4000 }), 'BAD_RUN'], [5, 'BAD_RUN'],
    ];
    const r = await w.call(id, 'submit_runs', bad.map((b) => b[0]));
    assert.deepStrictEqual(r.results.map((x) => x.reason), bad.map((b) => b[1]));
    assert(r.results.every((x) => x.status === 'rejected' && x.retry === false));
    assert.deepStrictEqual([r.player.coins, r.player.unlocked], [0, 1]);
    assert(await w.one(`select suspicious from game.players where id = ${q(id)}`));
    await w.fails(w.call(id, 'submit_runs', { a: 1 }), 'BAD_INPUT');
    await w.fails(w.call(id, 'submit_runs', null), 'BAD_INPUT');
    await w.fails(w.call(id, 'submit_runs', Array.from({ length: 101 }, () => 1)), 'INPUT_TOO_LARGE');
    await w.fails(w.call(await w.user(), 'submit_runs', []), 'NOT_REGISTERED');
  }],

  ['забеги: нельзя наиграть больше, чем прошло времени', async (w) => {
    const id = await w.player();
    // только что зарегистрировался: запас - 2 минуты
    let r = await w.call(id, 'submit_runs', [run()]);
    assert.strictEqual(r.results[0].status, 'ok');
    const second = run();
    r = await w.call(id, 'submit_runs', [second]);
    assert.deepStrictEqual([r.results[0].reason, r.results[0].retry], ['TIME_LIMIT', true]);
    // победы цепочкой после отказа по времени не теряются: откладывается весь хвост пачки
    r = await w.call(id, 'submit_runs', [second, run({ level: 3 })]);
    assert.deepStrictEqual(r.results.map((x) => [x.reason, x.retry]), [['TIME_LIMIT', true], ['TIME_LIMIT', true]]);
    // неделя офлайн: копится не больше 12 часов игры; тот же забег принимается позже
    await w.sql(`update game.players set played_until = now() - interval '7 days' where id = ${q(id)};`);
    r = await w.call(id, 'submit_runs', [second]);
    assert.strictEqual(r.results[0].status, 'ok');
    // накоплено не больше 12 часов игры
    assert.strictEqual(await w.one(`select played_until between now() - interval '12 hours' and now() - interval '11 hours' from game.players where id = ${q(id)}`), true);
  }],

  ['старт забега: уровень открыт, опоздавший вызов не наказывает', async (w) => {
    const id = await w.player();
    await w.rest(id);
    await w.fails(w.call(id, 'start_run', randomUUID(), 2), 'LEVEL_LOCKED');
    await w.fails(w.call(id, 'start_run', null, 1), 'BAD_INPUT');
    const a = run(), b = run();
    // запрос дошёл уже в конце забега - победа всё равно принимается
    await w.call(id, 'start_run', a.id, 1);
    await w.call(id, 'start_run', a.id, 1);
    let r = await w.call(id, 'submit_runs', [a, a]);
    assert.deepStrictEqual(r.results.map((x) => x.status), ['ok', 'duplicate']);
    await w.call(id, 'start_run', a.id, 1);
    r = await w.call(id, 'submit_runs', [a]);
    assert.strictEqual(r.results[0].status, 'duplicate');
    await w.call(id, 'start_run', b.id, 2);
    r = await w.call(id, 'submit_runs', [b]);
    assert.strictEqual(r.results[0].reason, 'BAD_RUN', 'другой уровень, чем при старте');
    for (let i = 0; i < 24; i++) await w.call(id, 'start_run', randomUUID(), 1);
    assert.strictEqual(await w.sql(`select count(*) from game.runs where player_id = ${q(id)} and finished_at is null;`), '20');
  }],

  ['магазин: цены как в игре, повтор и нехватка монет', async (w) => {
    const { SHOP } = await import(path.join(GAME, 'config.js'));
    assert.deepStrictEqual(await w.one('select game.prices()'), Object.fromEntries(Object.entries(SHOP).map(([k, v]) => [k, v.prices])));
    for (const [k, v] of Object.entries(SHOP)) assert.strictEqual(v.prices.length, v.max, k);
    const id = await w.player('покупатель', { coins: 100 });
    const s = await w.call(id, 'buy_upgrade', 'damage', 0);
    assert.deepStrictEqual([s.coins, s.upgrades.damage], [50, 1]);
    await w.fails(w.call(id, 'buy_upgrade', 'damage', 0), 'STALE');
    await w.fails(w.call(id, 'buy_upgrade', 'damage', 1), 'NOT_ENOUGH_COINS');
    await w.fails(w.call(id, 'buy_upgrade', 'sword', 0), 'BAD_INPUT');
    const max = await w.player('максимум', { coins: 100, upgrades: { magnet: 5 } });
    await w.fails(w.call(max, 'buy_upgrade', 'magnet', 5), 'MAXED');
    assert.strictEqual(await w.coins(id), 50);
  }],

  ['пределы наград не меньше того, что можно собрать в игре', async (w) => {
    const { buildLevel, resolveFork } = await import(path.join(GAME, 'level.js'));
    const { levelSeed, rewardLevel } = await import(path.join(GAME, 'endless.js'));
    const rng = await import(path.join(GAME, 'rng.js'));
    const limits = JSON.parse(await w.sql('select jsonb_agg(to_jsonb(l) order by level_from) from game.limits l;'));
    let tight = 0;
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 17, 20, 22, 27, 33, 42, 100, 999, 9999]) {
      const lim = limits.filter((l) => l.level_from <= n).pop();
      for (let seed = 1; seed <= 40; seed++) {
        rng.seed(n <= 6 ? seed * 104729 : levelSeed(seed * 977, n));
        const L = buildLevel(n, seed * 977);
        const fork = { weapon: L.def.start, L, heroLevel: 6, hp: 140, dmgMult: 1, rateMult: 1 };
        // монеты с обеих сторон развилок и бонус мини-босса; магнит тянет метра за четыре
        const events = L.items.concat(L.forks.flatMap((f) => resolveFork(f, fork))).filter((i) => i.type === 'coin')
          .map((i) => [(i.d - 4) / 8.2, L.def.coinsPer || 3])
          .concat(L.minis.map((m) => [m.d / 8.2, 10 + rewardLevel(n) * 3])).sort((a, b) => a[0] - b[0]);
        let sum = 0;
        for (const [t, v] of events) {
          sum += v;
          const most = lim.curve[Math.min(lim.curve.length, Math.max(1, Math.ceil(t))) - 1];
          assert(sum <= most, `L${n} сид ${seed}: к ${t.toFixed(1)} с собрано ${sum} > ${most}`);
          tight = Math.max(tight, sum / most);
        }
        assert(L.stopD / 8.2 >= lim.reach_seconds, `L${n} сид ${seed}: дорога за ${(L.stopD / 8.2).toFixed(1)} с`);
      }
    }
    return `самое тесное место - ${Math.round(tight * 100)}% предела`;
  }],

  ['честные забеги бота (honest.json): ни один не срезан, награда та же, что в игре', async (w) => {
    const honest = JSON.parse(fs.readFileSync(path.join(HERE, 'honest.json'), 'utf8'));
    const id = await w.player('честный', { unlocked: 100 });
    const bad = [];
    for (let i = 0; i < honest.length; i += 50) {
      await w.rest(id);
      const part = honest.slice(i, i + 50);
      const r = await w.call(id, 'submit_runs', part.map((h) => run(h)));
      r.results.forEach((x, k) => {
        const h = part[k];
        if (x.status !== 'ok' || (h.reward !== undefined && Math.abs(x.coins_added - h.reward) > 1)) bad.push(`${JSON.stringify(h)} -> ${JSON.stringify(x)}`);
      });
    }
    assert.deepStrictEqual(bad.slice(0, 8), [], `срезано ${bad.length}`);
    // сотни коротких выходов в одной пачке могут получить пометку SHORT_RUNS, других быть не должно
    assert(!/TOO_/.test(await w.one(`select suspicious from game.players where id = ${q(id)}`) || ''));
    // новый игрок, сразу после регистрации, играет подряд без накопленного запаса
    const fresh = await w.player('первый раз');
    let clock = 0;
    for (const h of honest.filter((x) => x.level === 1 && x.result === 'win')) {
      const r = await w.call(fresh, 'submit_runs', [run(h)]);
      assert.strictEqual(r.results[0].status, 'ok', JSON.stringify(r.results[0]));
      clock = Math.ceil(h.duration + 3);
      await w.sql(`update game.players set played_until = played_until - interval '${clock} seconds' where id = ${q(fresh)};`);
    }
    return `забегов ${honest.length}`;
  }],

  ['накрутка: любой поддельный поток не больше двух честных темпов', async (w) => {
    // лучший честный доход бота, монет в час (полная прокачка, победы подряд, пауза 3 с)
    const HONEST = { 1: 6680, 6: 7738, 7: 12341, 9: 18076, 10: 13184, 30: 11945 };
    const table = [];
    for (const [level, honest] of Object.entries(HONEST).map(([k, v]) => [Number(k), v])) {
      const lim = JSON.parse(await w.sql(`select to_jsonb(l) from game.limits l where level_from <= ${level} order by level_from desc limit 1;`));
      const most = (t) => (t <= 0 ? 0 : lim.curve[Math.min(lim.curve.length, Math.ceil(t)) - 1]);
      const winAt = level <= 6 || level % 5 === 0 ? lim.win_sec_boss : level % 5 === 2 ? lim.win_sec_mini : lim.win_sec;
      const attacks = [];
      for (const t of [0, 1, 5, 8, 10, 20, 30, 45, 60, winAt, winAt + 30, 120, 600]) {
        for (const result of ['lose', 'quit', ...(t >= winAt ? ['win'] : [])]) attacks.push({ level, result, duration: t, coins: most(t), progress: 1 });
      }
      const id = await w.player('накрутчик', { unlocked: 100 });
      let best = 0, how = '';
      for (const a of attacks) {
        // ровно час запаса: шлём, пока сервер не скажет «слишком рано»
        await w.sql(`update game.players set coins = 0, played_until = now() - interval '1 hour' where id = ${q(id)};
          delete from game.runs where player_id = ${q(id)};`);
        let got = 0;
        for (let i = 0; i < 40; i++) {
          const r = await w.call(id, 'submit_runs', Array.from({ length: 100 }, () => run(a)));
          got = r.player.coins;
          if (r.results.some((x) => x.status !== 'ok') || r.results.every((x) => x.coins_added === 0)) break;
        }
        if (got > best) { best = got; how = `${a.result} ${a.duration} с`; }
      }
      assert(best <= honest * 2, `L${level}: ${best} > 2 x ${honest} (${how})`);
      table.push(`L${level}: честно ${honest}, накрутка ${best} (x${(best / honest).toFixed(2)}, ${how})`);
    }
    return '\n       ' + table.join('\n       ');
  }],

  ['накрутка: мгновенные и ранние проигрыши, 12 часов запаса, частые короткие забеги', async (w) => {
    const id = await w.player();
    await w.rest(id);
    let r = await w.call(id, 'submit_runs', [0, 5, 7.9].map((duration) => run({ result: 'lose', coins: 0, duration, progress: 1 })));
    assert.deepStrictEqual(r.results.map((x) => x.coins_added), [0, 0, 0]);
    // дальше, чем можно добежать за это время, прогресс не засчитывается
    r = await w.call(id, 'submit_runs', [run({ result: 'lose', coins: 0, duration: 15, progress: 1 })]);
    assert.strictEqual(r.results[0].coins_added, Math.round(10 + 8 * 15 / 61.8));
    r = await w.call(id, 'submit_runs', [run({ result: 'lose', coins: 80, duration: 5 }), run({ result: 'quit', coins: 1, duration: 0 })]);
    assert.deepStrictEqual(r.results.map((x) => x.reason), ['TOO_MANY_COINS', 'TOO_MANY_COINS']);
    // пачки из замечания тестера после долгого простоя: не миллионы, а не больше 12 часов игры
    const lazy = await w.player('простой', { unlocked: 15 });
    await w.sql(`update game.players set played_until = now() - interval '30 days' where id = ${q(lazy)};`);
    let got = 0;
    for (let i = 0; i < 80; i++) {
      r = await w.call(lazy, 'submit_runs', Array.from({ length: 100 }, () => run({ level: 11, result: 'win', coins: 420, duration: 90 })));
      got = r.player.coins;
      if (r.results.some((x) => x.status !== 'ok')) break;
    }
    assert(got <= 7.5 * (12 * 3600 + 120), `за один раз ${got}`);
    const short = await w.player('частый');
    await w.rest(short);
    await w.call(short, 'submit_runs', Array.from({ length: 20 }, () => run({ result: 'quit', coins: 10, duration: 4 })));
    assert.strictEqual(await w.one(`select suspicious from game.players where id = ${q(short)}`), null);
    await w.call(short, 'submit_runs', [run({ result: 'quit', coins: 10, duration: 4 })]);
    assert.strictEqual(await w.one(`select suspicious from game.players where id = ${q(short)}`), 'SHORT_RUNS');
    return `за один приход после простоя не больше ${got} монет`;
  }],

  ['подарки: одному сразу, всем при входе, новым не приходит, дважды не начисляется', async (w) => {
    const boss = await w.admin();
    const a = await w.player('a'), b = await w.player('b');
    await w.call(boss, 'admin_send_gift', a, 100, 'тебе', null, false);
    assert.strictEqual(await w.coins(a), 100);
    await w.call(boss, 'admin_send_gift', null, 30, 'всем', null, true);
    await w.call(boss, 'admin_send_gift', null, 0, 'просто письмо', null, true);
    const late = await w.player('поздний');
    let s = await w.call(a, 'sync_player', 'en', '1.1');
    assert.deepStrictEqual([s.coins, s.gifts.map((g) => g.message), s.lang], [130, ['тебе', 'всем', 'просто письмо'], 'en']);
    s = await w.call(a, 'sync_player', 'en', '1.1');
    assert.deepStrictEqual([s.coins, s.gifts.length], [130, 3]);
    await w.call(a, 'read_gift', s.gifts[0].id);
    await w.call(a, 'read_gift', s.gifts[0].id);
    s = await w.call(a, 'sync_player', 'en', '1.1');
    assert.deepStrictEqual([s.coins, s.gifts.length], [130, 2]);
    assert.strictEqual((await w.call(b, 'sync_player', 'ru', '1')).coins, 30);
    const l = await w.call(late, 'sync_player', 'ru', '1');
    assert.deepStrictEqual([l.coins, l.gifts], [0, []]);
    await w.fails(w.call(late, 'read_gift', s.gifts[0].id), 'NOT_FOUND');
    for (const args of [[null, 5, '', null, false], [a, 5, '', null, true], [a, 0, ' ', null, false], [a, -5, '', null, false]]) {
      await w.fails(w.call(boss, 'admin_send_gift', ...args), 'BAD_INPUT');
    }
    await w.fails(w.call(boss, 'admin_send_gift', a, 0, 'x'.repeat(501), null, false), 'INPUT_TOO_LARGE');
    await w.fails(w.call(boss, 'admin_send_gift', randomUUID(), 1, '', null, false), 'NOT_FOUND');
  }],

  ['бан: всё игровое запрещено, аккаунт удалить можно', async (w) => {
    const boss = await w.admin();
    const id = await w.player('нарушитель', { coins: 500 });
    await w.call(boss, 'admin_set_ban', id, true);
    await w.call(boss, 'admin_send_gift', null, 30, 'всем', null, true);
    const s = await w.call(id, 'sync_player', 'ru', '1');
    assert.deepStrictEqual([s.banned, s.coins, s.gifts], [true, 500, []]);
    await w.fails(w.call(id, 'start_run', randomUUID(), 1), 'BANNED');
    await w.fails(w.call(id, 'submit_runs', [run()]), 'BANNED');
    await w.fails(w.call(id, 'buy_upgrade', 'damage', 0), 'BANNED');
    await w.fails(w.call(id, 'read_gift', 1), 'BANNED');
    assert.strictEqual((await w.call(id, 'register_player', 'заново', 'ru', '1')).banned, true);
    await w.call(boss, 'admin_set_ban', id, false);
    assert.strictEqual((await w.call(id, 'sync_player', 'ru', '1')).coins, 530);
    await w.call(boss, 'admin_set_ban', id, true);
    await w.call(id, 'delete_account');
    assert.strictEqual(await w.sql(`select count(*) from auth.users where id = ${q(id)};`), '0');
  }],

  ['удаление: не остаётся ни данных, ни ника (своё и админом)', async (w) => {
    const boss = await w.admin();
    await w.sql("insert into game.items (id) values ('skin_test');");
    for (const how of ['self', 'admin']) {
      const nick = `УДАЛИМЕНЯ_${how}`;
      const id = await w.player(nick, { coins: 100 });
      await w.rest(id);
      await w.sql(`insert into auth.identities (user_id) values (${q(id)});`);
      await w.call(id, 'submit_runs', [run()]);
      await w.call(boss, 'admin_send_gift', id, 5, `привет`, 'skin_test', false);
      await w.call(boss, 'admin_add_coins', id, 5);
      if (how === 'self') await w.call(id, 'delete_account'); else await w.call(boss, 'admin_delete_player', id);
      for (const t of ['auth.users', 'auth.identities', 'game.players', 'game.coin_log', 'game.runs', 'game.inventory', 'game.gifts', 'game.gift_claims']) {
        const col = t === 'auth.users' || t === 'game.players' ? 'id' : t === 'game.gifts' || t.startsWith('game.') || t === 'auth.identities' ? (t === 'auth.identities' ? 'user_id' : 'player_id') : 'id';
        assert.strictEqual(await w.sql(`select count(*) from ${t} where ${col} = ${q(id)};`), '0', `${how}: ${t}`);
      }
      const dump = pgRun('pg_dump', ['-h', dir, '-U', 'supabase_admin', '--data-only', w.db]).toString();
      assert(!dump.includes(nick), 'ник остался в базе');
      // повторная регистрация со старым токеном не создаёт «призрака»
      await w.fails(w.call(id, 'register_player', 'снова', 'ru', '1'), 'AUTH_REQUIRED');
    }
    await w.fails(w.call(boss, 'admin_delete_player', randomUUID()), 'NOT_FOUND');
    // админ, который сам играл, не теряет вход
    await w.call(boss, 'register_player', 'админ-игрок', 'ru', '1');
    await w.call(boss, 'delete_account');
    await w.call(boss, 'admin_check');
  }],

  ['админ: список, поиск, карточка, монеты, предметы, журнал', async (w) => {
    const boss = await w.admin();
    const ids = [];
    for (const [nick, lang] of [['Anna', 'de'], ['100% гений', 'ru'], ['a_b', 'ru'], ['ЯНА', 'uk'], ['axb', 'ru']]) {
      ids.push(await w.player(nick, {}, lang));
    }
    const list = async (...a) => (await w.call(boss, 'admin_players', ...a));
    const nicks = async (...a) => (await list(...a)).players.map((p) => p.nick);
    assert.deepStrictEqual(await nicks('', null, 'oldest', 50, 0), ['Anna', '100% гений', 'a_b', 'ЯНА', 'axb']);
    assert.deepStrictEqual(await nicks('', null, 'newest', 2, 1), ['ЯНА', 'a_b']);
    assert.strictEqual((await list('', null, 'newest', 2, 1)).total, 5);
    assert.deepStrictEqual(await nicks('%', null, 'oldest', 50, 0), ['100% гений']);
    assert.deepStrictEqual(await nicks('a_', null, 'oldest', 50, 0), ['a_b']);
    assert.deepStrictEqual(await nicks('яна', null, 'oldest', 50, 0), ['ЯНА']);
    assert.deepStrictEqual(await nicks('', 'ru', 'oldest', 50, 0), ['100% гений', 'a_b', 'axb']);
    const code = (await list('Anna', '', 'oldest', 50, 0)).players[0].code;
    assert.deepStrictEqual(await nicks('#' + code.toLowerCase(), null, 'oldest', 50, 0), ['Anna']);
    await w.fails(list('x'.repeat(101), null, 'newest', 5, 0), 'INPUT_TOO_LARGE');
    await w.fails(list('', null, 'nick; drop', 5, 0), 'BAD_INPUT');

    const [a] = ids;
    let card = await w.call(boss, 'admin_add_coins', a, 200);
    assert.strictEqual(card.coins, 200);
    card = await w.call(boss, 'admin_add_coins', a, -500);
    assert.strictEqual(card.coins, 0);
    assert.deepStrictEqual(card.coin_log.map((l) => l.amount), [-200, 200]);
    await w.fails(w.call(boss, 'admin_add_coins', a, 0), 'BAD_INPUT');
    await w.fails(w.call(boss, 'admin_add_coins', randomUUID(), 5), 'NOT_FOUND');
    await w.sql("insert into game.items (id, title) values ('skin_gold', '{\"ru\":\"Золото\"}');");
    assert.strictEqual((await w.call(boss, 'admin_items')).length, 1);
    await w.call(boss, 'admin_grant_item', a, 'skin_gold');
    card = await w.call(boss, 'admin_grant_item', a, 'skin_gold');
    assert.deepStrictEqual(card.inventory, ['skin_gold']);
    assert.deepStrictEqual((await w.call(a, 'sync_player', 'de', '1')).inventory, ['skin_gold']);
    card = await w.call(boss, 'admin_revoke_item', a, 'skin_gold');
    assert.deepStrictEqual(card.inventory, []);
    await w.fails(w.call(boss, 'admin_grant_item', a, 'nothing'), 'NOT_FOUND');
    await w.call(boss, 'admin_set_ban', a, true);
    const log = await w.call(boss, 'admin_log_list', 100, 0);
    assert.deepStrictEqual(log.map((l) => [l.action, l.amount]), [['ban', null], ['item_revoke', null], ['item_grant', null], ['coins', -200], ['coins', 200]]);
    assert(log.every((l) => l.player_id === a && l.player_code === code && l.created_at && l.nick === 'Anna'));
  }],

  ['статистика: всего, новые и активные по часовому поясу, языки', async (w) => {
    const boss = await w.admin();
    const ids = [];
    for (const lang of ['ru', 'ru', 'de', 'en']) ids.push(await w.player('s', {}, lang));
    await w.sql(`update game.players set created_at = now() - interval '3 days', last_seen = now() - interval '2 days' where id = ${q(ids[1])};
      update game.players set created_at = now() - interval '30 days', last_seen = now() - interval '30 days' where id = ${q(ids[2])};`);
    const s = await w.call(boss, 'admin_stats', 'Europe/Berlin');
    assert.deepStrictEqual([s.total, s.new_today, s.new_week, s.active_today, s.active_week, s.banned], [4, 2, 3, 2, 3, 0]);
    assert.deepStrictEqual(s.languages, [{ lang: 'ru', count: 2 }, { lang: 'de', count: 1 }, { lang: 'en', count: 1 }]);
    // незнакомый или устаревший пояс: берётся смещение в минутах, а не ошибка
    for (const tz of ['Mars/City', 'Europe/Kiev', 'Asia/Calcutta', '', null]) {
      const f = await w.call(boss, 'admin_stats', tz, 120);
      assert.deepStrictEqual([f.total, f.new_week], [4, 3], String(tz));
    }
    assert.strictEqual((await w.call(boss, 'admin_stats', 'Mars/City', 100000)).total, 4);
    assert.strictEqual(await w.sql("select count(*) from pg_proc where proname = 'admin_stats';"), '1');
  }],

  ['гонки: покупки, сдачи, подарок с покупкой и регистрация не удваивают монеты', async (w) => {
    const boss = await w.admin();
    const ok = (rs) => rs.filter((r) => r.status === 'fulfilled').length;
    const buyer = await w.player('гонщик', { coins: 1000 });
    let rs = await race(w, buyer, [0, 1, 2].map(() => () => w.call(buyer, 'buy_upgrade', 'damage', 0)));
    assert.strictEqual(ok(rs), 1);
    assert.strictEqual(await w.coins(buyer), 950);
    await w.rest(buyer);
    const same = run();
    rs = await race(w, buyer, [0, 1, 2].map(() => () => w.call(buyer, 'submit_runs', [same])));
    assert.deepStrictEqual(rs.map((r) => r.value.results[0].status).sort(), ['duplicate', 'duplicate', 'ok']);
    assert.strictEqual(await w.coins(buyer), 950 + 110);
    await w.call(boss, 'admin_send_gift', null, 40, 'всем', null, true);
    rs = await race(w, buyer, [() => w.call(buyer, 'sync_player', 'ru', '1'), () => w.call(buyer, 'buy_upgrade', 'health', 0),
      () => w.call(buyer, 'sync_player', 'ru', '1'), () => w.call(boss, 'admin_send_gift', buyer, 7, '', null, false)]);
    assert.strictEqual(ok(rs), 4, rs.map((r) => r.reason?.message).join());
    assert.strictEqual(await w.coins(buyer), 950 + 110 + 40 + 7 - 40);
    assert.strictEqual(await w.sql(`select sum(amount) from game.coin_log where player_id = ${q(buyer)};`), String(950 + 110 + 40 + 7 - 40));
    const fresh = await w.user();
    rs = await Promise.allSettled([0, 1, 2, 3].map(() => w.call(fresh, 'register_player', 'двойник', 'ru', '1')));
    assert.strictEqual(ok(rs), 4, rs.map((r) => r.reason?.message).join());
    assert.strictEqual(await w.sql(`select count(*) from game.players where id = ${q(fresh)};`), '1');
  }],

  ['запросы из README выполняются и показывают обещанное', async (w) => {
    const blocks = [...fs.readFileSync(path.join(HERE, '..', 'README.md'), 'utf8').matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
    assert.strictEqual(blocks.length, 2);
    await w.sql("insert into auth.users (email) values ('admin@example.com');");
    assert.strictEqual(await w.sql(blocks[0].replace('ВАША_ПОЧТА', 'admin@example.com')), 'admin@example.com');
    assert.strictEqual(await w.sql(blocks[1]), '10|19|1|f');
  }],

  ['строки не плодятся: забеги без награды, отклонённые, старты, вход, удаление', async (w) => {
    const id = await w.player();
    await w.rest(id);
    const rows = () => w.sql(`select (select count(*) from game.runs) || ':' || (select count(*) from game.coin_log);`);
    const empty = () => Array.from({ length: 100 }, () => run({ result: 'quit', coins: 0, duration: 0 }));
    for (let i = 0; i < 20; i++) {
      const r = await w.call(id, 'submit_runs', empty());
      assert(r.results.every((x) => x.status === 'ok' && x.coins_added === 0));
    }
    await w.call(id, 'submit_runs', Array.from({ length: 100 }, () => run({ level: 50 })));
    await w.call(id, 'submit_runs', Array.from({ length: 100 }, () => run({ coins: 999 })));
    assert.strictEqual(await rows(), '0:0');
    for (let i = 0; i < 30; i++) await w.call(id, 'start_run', randomUUID(), 1);
    for (let i = 0; i < 5; i++) await w.call(id, 'sync_player', 'ru', '1');
    assert.strictEqual(await rows(), '20:0');
    // начатый и брошенный без награды забег убирается сразу
    const a = run({ result: 'quit', coins: 0, duration: 3 });
    await w.call(id, 'start_run', a.id, 1);
    await w.call(id, 'submit_runs', [a]);
    assert.strictEqual(await w.sql(`select count(*) from game.runs where run_id = ${q(a.id)};`), '0');
    await w.call(id, 'delete_account');
    assert.strictEqual(await w.sql("select (select count(*) from game.players) + (select count(*) from game.runs) + (select count(*) from auth.users);"), '0');
  }],

  ['очистка: старое складывается, сумма журнала равна балансу, повтор старого UUID не даёт выгоды', async (w) => {
    const boss = await w.admin();
    const id = await w.player();
    await w.rest(id);
    const old = [run({ coins: 80 }), run({ coins: 80 }), run({ coins: 80 })];
    await w.call(id, 'submit_runs', old);
    await w.call(boss, 'admin_add_coins', id, 500);
    await w.call(boss, 'admin_send_gift', id, 7, 'x', null, false);
    await w.call(id, 'buy_upgrade', 'damage', 0);
    await w.call(id, 'start_run', randomUUID(), 1);
    const age = () => w.sql(`update game.runs set finished_at = finished_at - interval '31 days', started_at = started_at - interval '31 days';
      update game.coin_log set created_at = created_at - interval '31 days';`);
    await age();
    const check = async () => {
      const [sum, balance] = (await w.sql(`select sum(amount) || ':' || (select coins from game.players where id = ${q(id)})
        from game.coin_log where player_id = ${q(id)};`)).split(':');
      assert.strictEqual(sum, balance);
      return w.sql(`select string_agg(source || ':' || amount || ':' || coalesce(ref = 'summary', false), ' ' order by id) from game.coin_log where player_id = ${q(id)};`);
    };
    await w.call(id, 'sync_player', 'ru', '1');
    assert.strictEqual(await check(), 'run:420:true admin:500:false gift:7:false shop:-50:false');
    assert.strictEqual(await w.sql('select count(*) from game.runs;'), '0');
    await w.call(id, 'sync_player', 'ru', '1');
    assert.strictEqual(await check(), 'run:420:true admin:500:false gift:7:false shop:-50:false');
    // следующая порция складывается в ту же одну запись
    await w.call(id, 'submit_runs', [run({ coins: 10 }), run({ coins: 10 })]);
    await w.sql("update game.coin_log set created_at = now() - interval '31 days' where source = 'run';");
    await w.call(id, 'sync_player', 'ru', '1');
    assert.strictEqual(await check(), 'admin:500:false gift:7:false shop:-50:false run:560:true');

    // очень старый UUID после очистки: оплачивается только из бюджета времени, как новый забег
    await w.sql(`update game.players set played_until = now() + interval '119 seconds' where id = ${q(id)};`);
    let r = await w.call(id, 'submit_runs', [old[0]]);
    assert.strictEqual(r.results[0].reason, 'TIME_LIMIT');

    // не больше тысячи забегов и записей на игрока
    await w.sql(`insert into game.runs (player_id, run_id, level, result, coins_added, duration, finished_at)
        select ${q(id)}, gen_random_uuid(), 1, 'win', 1, 80, now() - g * interval '1 second' from generate_series(1, 1500) g;
      insert into game.coin_log (player_id, amount, balance, source) select ${q(id)}, 1, 0, 'run' from generate_series(1, 1500);
      update game.players set coins = coins + 1500 where id = ${q(id)};`);
    await w.call(id, 'sync_player', 'ru', '1');
    await check();
    assert.strictEqual(await w.sql(`select (select count(*) from game.runs) || ':' || (select count(*) from game.coin_log where source = 'run');`), '1000:1001');

    // очистка одновременно со сдачей
    await w.sql("update game.coin_log set created_at = now() - interval '31 days'; update game.runs set finished_at = now() - interval '31 days';");
    await w.rest(id);
    const fresh = [run({ coins: 30 }), run({ coins: 30 })];
    const rs = await race(w, id, [() => w.call(id, 'sync_player', 'ru', '1'), () => w.call(id, 'submit_runs', fresh),
      () => w.call(id, 'sync_player', 'ru', '1'), () => w.call(id, 'submit_runs', fresh)]);
    assert(rs.every((x) => x.status === 'fulfilled'), rs.map((x) => x.reason?.message).join());
    await check();
    assert.strictEqual(await w.sql(`select (select count(*) from game.runs) || ':' || (select count(*) from game.coin_log where source = 'run');`), '2:3');
  }],

  ['размер базы: месяц истории активного игрока', async (w) => {
    // 100 игроков по 20 забегов в день за 30 дней, потом в пересчёте на 1000
    await w.sql(`insert into auth.users (id) select ('00000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 100) g;
      insert into game.players (id, code, nick, lang, run_seed)
        select id, 'Z' || row_number() over (), 'игрок', 'ru', 1 from auth.users;`);
    await w.sql(`create temp table h as select p.id as pid, gen_random_uuid() as rid, g from game.players p, generate_series(1, 600) g order by g;
      insert into game.runs (player_id, run_id, level, result, coins_added, duration, started_at, finished_at)
        select pid, rid, 12, 'win', 350, 92.5, now() - g * interval '1 hour', now() - g * interval '1 hour' from h;
      insert into game.coin_log (player_id, amount, balance, source, ref) select pid, 350, 100000, 'run', rid::text from h;`);
    const bytes = Number(await w.sql("select sum(pg_total_relation_size(c)) from unnest(array['game.runs', 'game.coin_log']::regclass[]) c;"));
    const mb = bytes * 10 / 1048576;
    assert(mb < 300, `${mb} МБ`);
    return `runs + coin_log на 1000 игроков: ${mb.toFixed(0)} МБ`;
  }],

  ['повторный запуск schema.sql: данные целы, права на месте', async (w) => {
    const boss = await w.admin();
    const id = await w.player('постоянный', { coins: 321 });
    await w.call(boss, 'admin_send_gift', id, 1, 'x', null, false);
    const before = await w.call(boss, 'admin_player', id);
    await w.sql(fs.readFileSync(SCHEMA, 'utf8'));
    await w.sql(fs.readFileSync(SCHEMA, 'utf8'));
    assert.deepStrictEqual(await w.call(boss, 'admin_player', id), before);
    await w.fails(w.sql(`set role anon; select public.sync_player('ru', '1');`), '42501');
    await w.fails(w.sql('set role authenticated; select * from game.players;'), '42501');
    assert.strictEqual(await w.sql('select count(*) from game.limits;'), '8');
  }],
];

(async () => {
  const started = Date.now();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lu-pg-'));
  const data = path.join(dir, 'data');
  let failed = 0, up = false;
  try {
    if (asRoot) execFileSync('chown', ['postgres', dir]);
    pgRun('initdb', ['-D', data, '-U', 'supabase_admin', '--auth=trust', '-E', 'UTF8', '--locale=C.UTF-8', '--no-sync']);
    pgRun('pg_ctl', ['-D', data, '-l', path.join(dir, 'log'), '-w', 'start', '-o',
      `-k ${dir} -c listen_addresses='' -c fsync=off -c max_connections=100`]);
    up = true;
    await psql('postgres', 'create database tpl;', 'supabase_admin');
    await psql('tpl', fs.readFileSync(path.join(HERE, 'stub.sql'), 'utf8') + 'grant create on database tpl to postgres;', 'supabase_admin');
    await psql('tpl', fs.readFileSync(SCHEMA, 'utf8'));

    const todo = tests.map((t, i) => [t, `t${i}`]).filter(([[name]]) => name.includes(process.argv[2] || ''));
    for (const [, db] of todo) {
      await psql('postgres', `create database ${db} template tpl;`, 'supabase_admin');
      await psql('postgres', `grant create on database ${db} to postgres;`, 'supabase_admin');
    }
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let item; (item = todo.shift());) {
        const [[name, fn], db] = item, t = Date.now();
        try {
          const note = await fn(world(db));
          console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)${note ? ' — ' + note : ''}`);
        } catch (e) {
          failed++;
          console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 12).join('\n     ')}`);
        }
      }
    }));
    console.log(`\n${failed ? 'Упало: ' + failed : 'Все тесты прошли'} (${((Date.now() - started) / 1000).toFixed(0)} с)`);
  } finally {
    if (up) pgRun('pg_ctl', ['-D', data, '-m', 'immediate', 'stop']);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
