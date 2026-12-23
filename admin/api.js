// Вход админа и вызовы сервера. Сессия хранится под своим ключом: игра на том же адресе
// держит свою, они друг друга не трогают. Пароль нигде не сохраняется.
import { post, NetError } from '../js/net/http.js';

const KEY = 'levelupper.admin.v1';
let memory = null;

export function session() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s?.access && s.refresh ? s : memory;
  } catch { return memory; }
}
function save(s) {
  memory = null;
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch { memory = s; }
}
function keep(d) {
  if (!d?.access_token || !d.refresh_token) throw new NetError('server');
  save({ access: d.access_token, refresh: d.refresh_token, until: Date.now() + (d.expires_in || 3600) * 1000 });
}

const locked = (fn) => (navigator.locks?.request ? navigator.locks.request('lu-admin', fn) : fn());

async function token(rejected = '') {
  return locked(async () => {
    const s = session();
    if (!s) throw new NetError('lost');
    if (s.access !== rejected && s.until - Date.now() > 60000) return s.access;
    try {
      keep(await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh }));
    } catch (e) {
      if (e.kind === 'api') throw new NetError('lost');
      // вызов с этим токеном не уходил: это не «неизвестный исход»
      e.notSent = true;
      throw e;
    }
    return session().access;
  });
}

export async function rpc(name, args = {}) {
  const url = '/rest/v1/rpc/' + name;
  let t;
  try { t = await token(); } catch (e) { e.notSent = true; throw e; }
  try {
    return await post(url, args, t);
  } catch (e) {
    if (e.status !== 401) throw e;
    // 401 - сервер вызов не выполнял, повторить безопасно
    return post(url, args, await token(t));
  }
}

export async function login(email, password) {
  keep(await post('/auth/v1/token?grant_type=password', { email, password }));
  await rpc('admin_check');
}

export async function logout() {
  const s = session();
  save(null);
  // отзываем вход и на сервере; без сети хватит и того, что здесь он забыт
  if (s) await post('/auth/v1/logout?scope=local', {}, s.access).catch(() => {});
}

export const isSessionKey = (key) => key === KEY;
