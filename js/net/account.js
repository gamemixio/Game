// Аккаунт игрока: состояние с сервера, очередь забегов, синхронизация. Без DOM.
import { post, NetError } from './http.js';
import * as auth from './auth.js';
import { read, write, withLock } from './store.js';
import { VERSION } from '../version.js';

const ACCOUNT = 'levelupper.account.v1';
const QUEUE = 'levelupper.queue.v1';
const READ = 'levelupper.gifts.v1'; // закрытые игроком подарки, о которых сервер ещё не знает
const BATCH = 100;

let langOf = () => 'en';
let changed = () => {};
export function init({ lang, onChange }) { langOf = lang; changed = onChange; }

function account() {
  const a = read(ACCOUNT);
  return a?.player && a.uid === auth.session()?.uid ? a : null;
}
export const registered = () => !!account();
export const player = () => account()?.player || null;
export const banned = () => !!account()?.player.banned;

const queue = () => {
  const list = read(QUEUE);
  const uid = auth.session()?.uid;
  return Array.isArray(list) ? list.filter((e) => e && e.uid === uid) : [];
};
export const pending = () => queue().length;

const readList = () => {
  const r = read(READ);
  return r && r.uid === auth.session()?.uid && Array.isArray(r.ids) ? r.ids : [];
};
export const unacked = () => readList().length;
// подарки и сообщения, которые игрок ещё не видел (монеты из них уже в балансе)
export function gifts() {
  const done = new Set(readList());
  return (player()?.gifts || []).filter((g) => !done.has(g.id));
}

// то, что показывает игра: сервер плюс ещё не сданные забеги
export function view() {
  const p = player();
  if (!p) return null;
  const v = { coins: p.coins, unlocked: p.unlocked, stars: [...p.stars], upgrades: { ...p.upgrades }, runSeed: p.run_seed };
  for (const e of queue()) {
    v.coins += e.est;
    if (e.result !== 'win') continue;
    v.unlocked = Math.max(v.unlocked, e.level + 1);
    if (e.level <= v.stars.length) v.stars[e.level - 1] = Math.max(v.stars[e.level - 1], e.stars);
  }
  return v;
}

function store(p) {
  const uid = auth.session()?.uid;
  if (!p?.id || p.id !== uid) throw new NetError('server');
  write(ACCOUNT, { uid, player: p });
  changed('state');
}

function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
}

// Забег в очередь: на диске раньше, чем что-то уйдёт в сеть. est - сколько монет показано игроку.
export function addRun(run) {
  if (!registered()) return;
  const list = read(QUEUE);
  write(QUEUE, [...(Array.isArray(list) ? list : []), { id: newId(), uid: auth.session().uid, ...run }]);
}

async function rpc(name, args = {}) {
  const url = '/rest/v1/rpc/' + name;
  const t = await auth.token();
  try {
    return await post(url, args, t);
  } catch (e) {
    if (e.status !== 401) throw e;
    return post(url, args, await auth.token(t));
  }
}

// сервер точно сказал, что аккаунта больше нет
function forget(lost) {
  if (lost) auth.signOut(true);
  write(ACCOUNT, null);
  write(QUEUE, null);
  changed('gone');
}
function handle(e) {
  if (e.kind === 'lost') forget(true);
  else if (e.code === 'NOT_REGISTERED') forget(false);
  else if (e.code === 'BANNED' && account()) {
    write(ACCOUNT, { ...account(), player: { ...player(), banned: true } });
    changed('state');
  }
}

// чтобы тесты и интерфейс могли дождаться конца всех обращений
const active = new Set();
function track(promise) {
  active.add(promise);
  promise.catch(() => {}).finally(() => active.delete(promise));
  return promise;
}
export async function idle() {
  while (active.size) await Promise.allSettled([...active]);
}

// Сдать накопленное по порядку. TIME_LIMIT: этот забег и все после него ждут.
async function flush() {
  for (;;) {
    const batch = queue().slice(0, BATCH);
    if (!batch.length) return;
    const res = await rpc('submit_runs', { p_runs: batch.map(({ uid, est, ...r }) => r) });
    const done = new Set(res.results.filter((r) => r.status !== 'rejected' || !r.retry).map((r) => r.id));
    // очередь перечитываем: пока шёл запрос, в неё могли добавить
    write(QUEUE, (read(QUEUE) || []).filter((e) => !done.has(e.id)));
    store(res.player);
    if (done.size < batch.length) return;
  }
}

export function readGift(id) {
  write(READ, { uid: auth.session()?.uid, ids: [...new Set([...readList(), id])] });
  return sync();
}

// Сообщить серверу о прочитанном. Не вышло - повторим в следующий раз.
async function sendRead() {
  for (const id of readList()) {
    try {
      await rpc('read_gift', { p_gift: id });
    } catch (e) {
      if (e.kind === 'lost' || e.code === 'NOT_REGISTERED') throw e;
      if (e.code !== 'NOT_FOUND') return;
    }
    const a = account();
    if (a) write(ACCOUNT, { ...a, player: { ...a.player, gifts: (a.player.gifts || []).filter((g) => g.id !== id) } });
    write(READ, { uid: auth.session()?.uid, ids: readList().filter((x) => x !== id) });
  }
}

async function exchange() {
  if (!registered()) return true;
  try {
    try { await flush(); } catch (e) { if (e.code !== 'BANNED') throw e; }
    await sendRead();
    store(await rpc('sync_player', { p_lang: langOf(), p_version: VERSION }));
    return true;
  } catch (e) {
    handle(e);
    return false;
  }
}

// Одна синхронизация за раз; просьбы, пришедшие во время неё, дают ещё один проход.
let running = null, again = false;
export let syncedAt = 0;
export const syncing = () => !!running;
export function sync() {
  if (running) { again = true; return running; }
  running = track((async () => {
    let ok;
    do {
      again = false;
      ok = await withLock('lu-sync', exchange).catch(() => false);
      syncedAt = Date.now();
    } while (again && ok);
    return ok;
  })().finally(() => { running = null; }));
  return running;
}

// Повторный вызов после оборванного ответа безопасен: тот же вход - тот же игрок.
let registering = null;
export function register(nick) {
  registering ||= track(withLock('lu-sync', async () => {
    const call = async () => {
      await auth.signIn();
      return rpc('register_player', { p_nick: nick, p_lang: langOf(), p_version: VERSION });
    };
    let p;
    try {
      p = await call();
    } catch (e) {
      // старый вход удалён на сервере - заводим новый
      if (e.kind !== 'lost' && e.code !== 'AUTH_REQUIRED') throw e;
      auth.signOut(true);
      p = await call();
    }
    const uid = auth.session().uid;
    if (!account()) write(QUEUE, null);
    if (p.id !== uid) throw new NetError('server');
    write(ACCOUNT, { uid, player: p });
    return p;
  }).finally(() => { registering = null; }));
  return registering;
}

export function buy(kind) {
  return track(withLock('lu-sync', async () => {
    try {
      await flush();
      store(await rpc('buy_upgrade', { p_kind: kind, p_level: player().upgrades[kind] }));
    } catch (e) {
      // уже куплено или монет на сервере меньше: берём свежее состояние
      if (e.code === 'STALE' || e.code === 'NOT_ENOUGH_COINS') {
        store(await rpc('sync_player', { p_lang: langOf(), p_version: VERSION }));
      } else handle(e);
      throw e;
    }
  }));
}

export function remove() {
  return track(withLock('lu-sync', async () => {
    try {
      await rpc('delete_account');
    } catch (e) {
      if (e.kind !== 'lost') throw e;
    }
    auth.signOut();
    write(ACCOUNT, null);
    write(QUEUE, null);
  }));
}

// другая вкладка изменила аккаунт или очередь
export const isAccountKey = (key) => key === ACCOUNT || key === QUEUE || key === READ || key === 'levelupper.auth.v1';
