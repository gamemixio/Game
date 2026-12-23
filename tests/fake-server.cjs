// Заглушка Supabase для тестов в браузере: перехватывает все запросы к серверу.
// Настоящий сервер тесты не трогают никогда (см. ещё правило адресов в helpers.cjs).
const crypto = require('crypto');

const SERVER = 'https://kutwdwtjxwvemwpbotdu.supabase.co';
const PRICES = { damage: [50, 80, 120, 170, 230, 300, 380, 470, 570, 700], health: [40, 70, 100, 140, 190, 250, 320, 400, 500, 620],
  rate: [60, 100, 150, 210, 280, 360, 450, 560], magnet: [40, 80, 130, 190, 260] };
const int = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, Math.floor(v))) : d);

// состояние игрока из сохранения теста (те же правила, что чистит игра)
function playerFrom(save, id, nick = 'Тестер') {
  let raw = save;
  if (typeof save === 'string') { try { raw = JSON.parse(save); } catch { raw = null; } }
  if (!raw || typeof raw !== 'object') raw = {};
  const stars = [0, 1, 2, 3, 4, 5].map((i) => int(Array.isArray(raw.stars) ? raw.stars[i] : 0, 0, 3, 0));
  let unlocked = int(raw.unlocked, 1, 9999, 1);
  if (!stars[5]) unlocked = Math.min(unlocked, 6); else if (unlocked === 6) unlocked = 7;
  const upgrades = {};
  for (const k in PRICES) upgrades[k] = int(raw.upgrades?.[k], 0, PRICES[k].length, 0);
  return { id, code: 'ABC234', nick, lang: 'ru', coins: int(raw.coins, 0, 1e12, 0), unlocked, stars, upgrades,
    run_seed: int(raw.runSeed, 1, 0x7fffffff, 1234567), banned: false, inventory: [], gifts: [] };
}

class Fake {
  constructor() {
    this.users = new Map(); // uid -> { refresh: действующий, parent: предыдущий, gen }
    this.players = new Map();
    this.done = new Set(); // сданные забеги
    this.calls = []; // {name, body, uid}
    this.offline = false;
    // сбои на следующие вызовы: { name: 'submit_runs', status: 500 } | { name, drop: true } (сделано, но ответ потерян)
    this.faults = [];
    this.delay = 0;
    this.timeLimit = Infinity; // сколько забегов ещё принять до TIME_LIMIT
    this.expired = new Set();
  }

  user(uid = crypto.randomUUID()) {
    this.users.set(uid, { refresh: `rt.${uid}.1`, parent: '', gen: 1 });
    return uid;
  }
  session(uid) {
    const u = this.users.get(uid);
    return { access_token: `at.${uid}.${u.gen}`, refresh_token: u.refresh, expires_in: 3600, user: { id: uid, is_anonymous: true } };
  }
  count(name) { return this.calls.filter((c) => c.name === name).length; }

  async handle(route) {
    const req = route.request(), url = new URL(req.url());
    const reply = (status, body) => route.fulfill({ status, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return reply(200, {});
    const body = req.postDataJSON() || {};
    // служебные вызовы самих тестов
    if (url.pathname === '/__test/give') { const p = this.players.get(body.uid); if (p) p.coins = Math.max(0, p.coins + body.n); return reply(200, {}); }
    if (url.pathname === '/__test/reset') {
      const old = this.players.get(body.uid);
      if (old) this.players.set(body.uid, { ...playerFrom({ runSeed: body.runSeed }, body.uid, old.nick) });
      return reply(200, {});
    }
    if (this.offline) return route.abort('internetdisconnected');
    if (this.delay) await new Promise((r) => setTimeout(r, this.delay));
    const name = url.pathname.startsWith('/rest/v1/rpc/') ? url.pathname.slice(13)
      : url.pathname === '/auth/v1/signup' ? 'signup' : url.pathname === '/auth/v1/token' ? 'token' : url.pathname;
    const token = (req.headers().authorization || '').replace('Bearer ', '');
    const uid = token.split('.')[1];
    this.calls.push({ name, body, uid });
    const i = this.faults.findIndex((f) => f.name === name);
    const fault = i >= 0 ? this.faults.splice(i, 1)[0] : null;
    if (fault?.status) return reply(fault.status, fault.body ?? { message: 'boom' });
    const [status, answer] = await this.answer(name, body, uid, token);
    if (fault?.drop) return route.abort('connectionreset');
    return reply(status, answer);
  }

  async answer(name, body, uid, token) {
    const no = (code, status = 400) => [status, { code: 'P0001', message: code }];
    if (name === 'signup') return [200, this.session(this.user())];
    if (name === 'token') {
      for (const [id, u] of this.users) {
        if (body.refresh_token === u.refresh) {
          u.parent = u.refresh; u.refresh = `rt.${id}.${++u.gen}`;
          return [200, this.session(id)];
        }
        // как в Supabase: предыдущий токен принимается ещё раз (ответ мог потеряться)
        if (body.refresh_token === u.parent) return [200, this.session(id)];
      }
      return [400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }];
    }
    if (!uid || this.expired.has(token)) return [401, { message: 'JWT expired' }];
    const p = this.players.get(uid);
    if (name === 'register_player') {
      if (p) return [200, p];
      if (!this.users.has(uid)) return no('AUTH_REQUIRED');
      const nick = String(body.p_nick).trim();
      const made = { ...playerFrom({}, uid, nick), lang: body.p_lang };
      this.players.set(uid, made);
      return [200, made];
    }
    if (name === 'delete_account') { this.players.delete(uid); this.users.delete(uid); return [200, { ok: true }]; }
    if (!p) return no('NOT_REGISTERED');
    if (name === 'sync_player') { p.lang = body.p_lang; p.version = body.p_version; return [200, p]; }
    if (p.banned) return no('BANNED');
    if (name === 'submit_runs') return [200, { results: body.p_runs.map((r) => this.run(p, r)), player: p }];
    if (name === 'read_gift') { p.gifts = p.gifts.filter((g) => g.id !== body.p_gift); return [200, { ok: true }]; }
    if (name === 'buy_upgrade') {
      const list = PRICES[body.p_kind], cur = p.upgrades[body.p_kind];
      if (cur !== body.p_level) return no('STALE');
      if (cur >= list.length) return no('MAXED');
      if (p.coins < list[cur]) return no('NOT_ENOUGH_COINS');
      p.coins -= list[cur]; p.upgrades[body.p_kind]++;
      return [200, p];
    }
    return [404, { message: 'no such function' }];
  }

  run(p, r) {
    if (this.done.has(r.id)) return { id: r.id, status: 'duplicate' };
    const reject = (reason, retry = false) => ({ id: r.id, status: 'rejected', reason, retry });
    if (this.timeLimit <= 0) return reject('TIME_LIMIT', true);
    if (r.level > p.unlocked) return reject('LEVEL_LOCKED');
    this.timeLimit--;
    const lv = Math.min(r.level, 10);
    let add = r.coins;
    if (r.result === 'win') {
      add += 40 + lv * 20;
      p.unlocked = Math.max(p.unlocked, r.level + 1);
      if (r.level <= 6) p.stars[r.level - 1] = Math.max(p.stars[r.level - 1], r.stars);
    } else if (r.result === 'lose' && r.duration >= 8) add += Math.round(10 + lv * 8 * r.progress);
    p.coins += add;
    this.done.add(r.id);
    return { id: r.id, status: 'ok', coins_added: add };
  }
}

module.exports = { Fake, playerFrom, SERVER };
