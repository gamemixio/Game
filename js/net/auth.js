// Вход: сейчас анонимный аккаунт Supabase. Чтобы добавить Google или вход игровой площадки,
// достаточно другого signIn(), который сохраняет такую же сессию.
import { post, NetError } from './http.js';
import { read, write, withLock } from './store.js';

const KEY = 'levelupper.auth.v1';
const MARGIN = 60000;
// только эти ответы означают, что токен обновления больше никогда не сработает
const DEAD = ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found',
  'session_expired', 'user_not_found', 'invalid_grant'];

export function session() {
  const s = read(KEY);
  return s && s.uid && s.access && s.refresh ? s : null;
}

// срок считаем по часам телефона от момента получения: они могут расходиться с серверными
function keep(d) {
  if (!d?.access_token || !d.refresh_token || !d.user?.id) throw new NetError('server');
  const s = { uid: d.user.id, access: d.access_token, refresh: d.refresh_token, until: Date.now() + (d.expires_in || 3600) * 1000 };
  write(KEY, s);
  navigator.storage?.persist?.().catch(() => {}); // просим браузер не вычищать данные
  return s;
}

export const signIn = () => withLock('lu-auth', async () => session() || keep(await post('/auth/v1/signup', {})));

// Действующий токен доступа. rejected - токен, который сервер только что не принял.
export async function token(rejected = '') {
  const fresh = (s) => s.access !== rejected && s.until - Date.now() > MARGIN;
  const now = session();
  if (now && fresh(now)) return now.access;
  return withLock('lu-auth', async () => {
    // пока ждали замок, другая вкладка могла уже обновить
    for (let again = true; ; again = false) {
      const s = session();
      if (!s) throw new NetError('lost');
      if (fresh(s)) return s.access;
      try {
        // ответ потерялся - старый токен остаётся, и Supabase примет его ещё раз
        return keep(await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh })).access;
      } catch (e) {
        if (e.kind !== 'api' || !DEAD.includes(e.code)) throw e;
        if (again && session()?.refresh !== s.refresh) continue;
        throw new NetError('lost', e.code, e.status);
      }
    }
  });
}

// lost - сохранить копию на случай разбора, что случилось
export function signOut(lost = false) {
  if (lost && session()) write(KEY + '.lost', session());
  write(KEY, null);
}
