// Запросы к Supabase без библиотек. Ключ publishable - публичный, ему место в коде.
export const SERVER = 'https://kutwdwtjxwvemwpbotdu.supabase.co';
const KEY = 'sb_publishable_79X6TEElByb_tgkhojY7KA_Fvz98djH';
const TIMEOUT = 12000;

// kind: network - ответа нет; server - 5xx или непонятный ответ; rate - слишком часто;
// api - сервер отказал (code - причина); lost - вход потерян окончательно
export class NetError extends Error {
  constructor(kind, code = '', status = 0) {
    super(code || kind);
    this.kind = kind; this.code = code; this.status = status;
  }
}

export async function post(path, body, token) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  let res, data;
  try {
    const headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    res = await fetch(SERVER + path, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal, cache: 'no-store' });
    data = await res.json();
  } catch {
    // ответ оборвался или это не JSON (страница провайдера, ошибка шлюза)
    if (res && !res.ok) throw new NetError(res.status === 429 ? 'rate' : 'server', '', res.status);
    throw new NetError('network');
  } finally {
    clearTimeout(timer);
  }
  if (res.ok) return data;
  if (res.status === 429) throw new NetError('rate', '', 429);
  if (res.status >= 500) throw new NetError('server', '', res.status);
  // вход: {error_code} или {error}; функции базы: {message: 'КОД'}
  throw new NetError('api', String(data?.error_code || data?.message || data?.error || ''), res.status);
}
