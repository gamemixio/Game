// Временный локальный Postgres со schema.sql: для тестов сервера и сквозных тестов игры.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { randomUUID } = require('crypto');

const HERE = __dirname;
const SCHEMA = path.join(HERE, '..', 'schema.sql');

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

let dir, up = false;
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

// Поднять сервер и базу-образец tpl; stop() обязательно в finally.
async function start() {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lu-pg-'));
  const data = path.join(dir, 'data');
  if (asRoot) execFileSync('chown', ['postgres', dir]);
  pgRun('initdb', ['-D', data, '-U', 'supabase_admin', '--auth=trust', '-E', 'UTF8', '--locale=C.UTF-8', '--no-sync']);
  pgRun('pg_ctl', ['-D', data, '-l', path.join(dir, 'log'), '-w', 'start', '-o',
    `-k ${dir} -c listen_addresses='' -c fsync=off -c max_connections=100`]);
  up = true;
  await psql('postgres', 'create database tpl;', 'supabase_admin');
  await psql('tpl', fs.readFileSync(path.join(HERE, 'stub.sql'), 'utf8') + 'grant create on database tpl to postgres;', 'supabase_admin');
  await psql('tpl', fs.readFileSync(SCHEMA, 'utf8'));
}
async function create(db) {
  await psql('postgres', `create database ${db} template tpl;`, 'supabase_admin');
  await psql('postgres', `grant create on database ${db} to postgres;`, 'supabase_admin');
}
function stop() {
  if (!dir) return;
  if (up) pgRun('pg_ctl', ['-D', path.join(dir, 'data'), '-m', 'immediate', 'stop']);
  fs.rmSync(dir, { recursive: true, force: true });
  dir = null; up = false;
}

module.exports = { start, create, stop, world, psql, q, SCHEMA, pgRun, socket: () => dir };
