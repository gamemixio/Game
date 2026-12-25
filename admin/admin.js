// Админка Level Upper. Весь чужой текст (ники, сообщения) попадает на страницу только
// как текст: h() создаёт текстовые узлы, innerHTML не используется.
import * as api from './api.js';

const view = document.getElementById('view');
const top = document.getElementById('top');
const dialog = document.getElementById('dialog');
const LANGS = { ru: 'русский', uk: 'украинский', en: 'английский', de: 'немецкий', es: 'испанский', fr: 'французский', it: 'итальянский', pt: 'португальский', pl: 'польский', tr: 'турецкий' };
const SOURCES = { run: 'забег', shop: 'мастерская', admin: 'админ', gift: 'подарок', purchase: 'покупка', ad: 'реклама' };
const ACTIONS = { coins: 'монеты', ban: 'бан', unban: 'разбан', delete: 'удаление', gift: 'подарок', gift_all: 'подарок всем', item_grant: 'выдан предмет', item_revoke: 'забран предмет' };
const SUSPICIOUS = { TOO_FAST: 'слишком быстрые победы', TOO_MANY_COINS: 'слишком много монет за забег', SHORT_RUNS: 'больше 20 забегов короче 10 с за час' };
const UPGRADES = { damage: 'урон', health: 'здоровье', rate: 'темп', magnet: 'магнит' };
const PAGE = 50;
const DEVICES = { ios: 'iOS', android: 'Android', pc: 'ПК' };
// '11-ios' -> версия и тип устройства; у старых записей суффикса нет
function buildInfo(value) {
  const [, version, dev] = /^(.*?)(?:-(ios|android|pc))?$/.exec(value || '');
  return { version: version || '—', device: DEVICES[dev] || 'неизвестно' };
}

let busy = false;
let turn = 0; // номер показа страницы: опоздавшие ответы не рисуются
const list = { query: '', lang: '', sort: 'newest' };
let notice = null; // сообщение о результате действия, переживает перерисовку

function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
const bdi = (text) => h('bdi', {}, text);
const num = (n) => Number(n).toLocaleString('ru-RU');
const date = (s) => (s ? new Date(s).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const signed = (n) => (n > 0 ? '+' : '') + num(n);
const card = (title, ...body) => h('section', { class: 'card' }, title && h('h2', {}, title), ...body);
const note = (kind, ...text) => h('p', { class: 'note ' + kind, role: kind === 'error' ? 'alert' : 'status' }, ...text);

// не получили ответа: выполнил сервер действие или нет - неизвестно
const unknown = (e) => !e.notSent && (e.kind === 'network' || e.kind === 'server');

function message(e) {
  if (e.kind === 'network') return 'Нет связи с сервером. Проверьте интернет.';
  if (e.kind === 'server') return 'Сервер не отвечает. Возможно, проект Supabase на паузе.';
  if (e.kind === 'rate') return 'Слишком много запросов. Подождите немного.';
  const codes = {
    invalid_credentials: 'Неверная почта или пароль.', invalid_grant: 'Неверная почта или пароль.',
    email_not_confirmed: 'Почта не подтверждена (в Supabase отметьте Auto Confirm User).',
    NOT_ADMIN: 'У этой учётной записи нет прав админа.', NOT_FOUND: 'Не найдено: возможно, уже удалено.',
    BAD_INPUT: 'Сервер не принял значения.', INPUT_TOO_LARGE: 'Слишком длинный текст.',
  };
  return codes[e.code] || `Ошибка сервера: ${e.code || e.kind}`;
}

// ---------------------------------------------------------------- вход

function showLogin(error) {
  turn++;
  if (dialog.open) dialog.close();
  top.hidden = true;
  notice = null;
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true });
  const password = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  const button = h('button', { type: 'submit' }, 'Войти');
  const out = h('p', { class: 'error', role: 'alert' }, error || '');
  const form = h('form', {
    async onsubmit(event) {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      out.textContent = '';
      try {
        await api.login(email.value.trim(), password.value);
        password.value = '';
        start();
      } catch (e) {
        password.value = '';
        await api.logout(); // не админ - выходим сразу
        out.textContent = message(e);
        button.disabled = false;
      }
    },
  }, h('label', {}, 'Почта', email), h('label', {}, 'Пароль', password), button, out);
  view.replaceChildren(h('section', { class: 'card login' }, h('h1', {}, 'Level Upper: админка'), form));
}

function leave(error) {
  api.logout(); // локально забывает сразу; отзыв на сервере не ждём
  location.hash = '';
  showLogin(error);
}

// общая обработка: пропавший вход и отобранные права
function expired(e) {
  if (e.kind === 'gone') { if (!api.session() && !top.hidden) showLogin(); return true; }
  if (e.kind === 'lost') { leave('Вход истёк, войдите снова.'); return true; }
  if (e.code === 'NOT_ADMIN') { leave(message(e)); return true; }
  return false;
}

function failure(e, retry) {
  return h('div', { class: 'card' }, note('error', message(e)), h('button', { type: 'button', onclick: retry }, 'Повторить'));
}

async function start() {
  if (!api.session()) { showLogin(); return; }
  view.replaceChildren(h('p', { class: 'dim' }, 'Проверяю вход…'));
  try {
    await api.rpc('admin_check');
  } catch (e) {
    if (!expired(e)) view.replaceChildren(failure(e, start));
    return;
  }
  top.hidden = false;
  render();
}

// ---------------------------------------------------------------- подтверждение и действия

function confirmBox({ title, lines = [], ok, danger = false, type = '' }) {
  return new Promise((done) => {
    const input = type ? h('input', { id: 'confirm-code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' }) : null;
    const yes = h('button', { type: 'submit', id: 'confirm-yes', class: danger ? 'danger' : '', disabled: !!type }, ok);
    input?.addEventListener('input', () => { yes.disabled = input.value.trim().toUpperCase() !== type; });
    let answer = false;
    const form = h('form', { onsubmit: (e) => { e.preventDefault(); if (yes.disabled) return; answer = true; dialog.close(); } },
      h('h2', {}, title), lines.map((l) => h('p', {}, l)),
      input && h('label', {}, `Введите ID игрока: ${type}`, input),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', id: 'confirm-no', onclick: () => dialog.close() }, 'Отмена'), yes));
    dialog.replaceChildren(form);
    dialog.addEventListener('close', () => done(answer), { once: true });
    dialog.showModal();
  });
}

function setBusy(on) {
  busy = on;
  for (const b of document.querySelectorAll('[data-action]')) b.disabled = on;
}

// последняя запись журнала действий - чтобы отличить новое от старого
const lastLog = async () => (await api.rpc('admin_log_list', { p_limit: 1 }))[0]?.id || 0;

// Действие, меняющее данные. Если ответ потерялся, не повторяем, а смотрим в журнал.
// about - о ком действие: результат может показаться уже на чужой странице
async function act({ about, ask, run, match, done, found: detail }) {
  if (busy) return;
  setBusy(true);
  notice = null;
  for (const old of view.querySelectorAll('.note.result')) old.remove();
  const report = (kind, text) => { notice = { kind, about, text }; };
  const show = turn;
  let before = null;
  try {
    const question = typeof ask === 'function' ? await ask() : ask;
    if (show !== turn || !await confirmBox(question) || show !== turn) return;
    before = await lastLog();
    const result = await run();
    report('ok', await done(result, before));
  } catch (e) {
    if (expired(e)) return;
    if (before === null || !unknown(e)) report('error', message(e));
    else {
      try {
        const found = (await api.rpc('admin_log_list', { p_limit: 20 })).find((l) => l.id > before && match(l));
        if (found) report('ok', `Ответ сервера потерялся, но действие выполнено (журнал, ${date(found.created_at)}). ${detail ? detail(found) : ''}Повторять не нужно.`);
        else report('warn', 'Ответ сервера не получен, в журнале действия пока нет. Подождите минуту и проверьте «Журнал», прежде чем повторять.');
      } catch {
        report('warn', 'Связь пропала: неизвестно, выполнено ли действие. Не повторяйте, пока не проверите «Журнал».');
      }
    }
  } finally {
    setBusy(false);
  }
  // сообщение о результате показываем там, где владелец сейчас, даже если он уже ушёл со страницы
  render();
}

// ---------------------------------------------------------------- главная

async function pageHome(show) {
  const s = await api.rpc('admin_stats', { p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', p_offset_min: -new Date().getTimezoneOffset() });
  if (show !== turn) return;
  const tile = (label, value) => h('div', { class: 'card tile' }, h('b', {}, num(value)), label);
  view.replaceChildren(
    h('h1', {}, 'Главная'), takeNotice() || '',
    h('div', { class: 'tiles' }, tile('всего игроков', s.total), tile('новых сегодня', s.new_today), tile('новых за 7 дней', s.new_week),
      tile('заходили сегодня', s.active_today), tile('заходили за 7 дней', s.active_week), tile('в бане', s.banned)),
    card('Языки', s.languages.length
      ? h('dl', {}, s.languages.map((l) => [h('dt', {}, LANGS[l.lang] || l.lang), h('dd', {}, num(l.count))]))
      : h('p', { class: 'dim' }, 'Игроков пока нет.')),
  );
}

// ---------------------------------------------------------------- список игроков

const tags = (p) => [p.banned && h('span', { class: 'tag bad' }, 'бан'), p.suspicious && h('span', { class: 'tag warn' }, 'подозрительно')];

function pagePlayers() {
  const query = h('input', { type: 'search', id: 'q', value: list.query, maxlength: '100', placeholder: 'Ник или ID', enterkeyhint: 'search' });
  const lang = h('select', { id: 'lang', 'aria-label': 'Язык' }, h('option', { value: '' }, 'все языки'),
    Object.entries(LANGS).map(([code, name]) => h('option', { value: code }, name)));
  const sort = h('select', { id: 'sort', 'aria-label': 'Сортировка' }, h('option', { value: 'newest' }, 'сначала новые'),
    h('option', { value: 'oldest' }, 'сначала старые'), h('option', { value: 'seen' }, 'по последнему входу'));
  lang.value = list.lang;
  sort.value = list.sort;
  const total = h('p', { class: 'dim', id: 'total' });
  const items = h('ul', { class: 'players' });
  const problem = h('div', {});
  const more = h('button', { type: 'button', class: 'ghost', id: 'more', hidden: true }, 'Показать ещё');
  let request = 0, offset = 0;
  const seen = new Set();

  async function load(reset) {
    const mine = ++request, show = turn;
    if (reset) { offset = 0; seen.clear(); items.replaceChildren(); more.hidden = true; total.textContent = 'Загружаю…'; }
    more.disabled = true;
    problem.replaceChildren();
    try {
      const r = await api.rpc('admin_players', { p_query: list.query, p_lang: list.lang, p_sort: list.sort, p_limit: PAGE, p_offset: offset });
      if (mine !== request || show !== turn) return;
      offset += r.players.length;
      // пока листали, могли зарегистрироваться новые - без повторов
      for (const p of r.players) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        items.append(h('li', {}, h('a', { href: '#player/' + p.id },
          h('div', {}, h('b', {}, bdi(p.nick)), ' ', h('span', { class: 'dim' }, '#' + p.code), tags(p)),
          h('div', { class: 'dim' }, `${num(p.coins)} монет · уровень ${p.unlocked} · ${LANGS[p.lang] || p.lang} · с ${date(p.created_at)}`))));
      }
      total.textContent = r.total ? `Найдено: ${num(r.total)}, показано: ${num(seen.size)}` : 'Никого не найдено.';
      more.hidden = !r.players.length || offset >= r.total;
    } catch (e) {
      if (mine !== request || show !== turn || expired(e)) return;
      total.textContent = '';
      problem.replaceChildren(failure(e, () => load(reset)));
    }
    more.disabled = false;
  }
  let timer = 0;
  query.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { list.query = query.value; load(true); }, 350);
  });
  lang.addEventListener('change', () => { list.lang = lang.value; load(true); });
  sort.addEventListener('change', () => { list.sort = sort.value; load(true); });
  more.addEventListener('click', () => load(false));
  view.replaceChildren(h('h1', {}, 'Игроки'), takeNotice() || '', h('div', { class: 'row' }, query, lang, sort), total, problem, items, more);
  load(true);
}

// ---------------------------------------------------------------- подарок

// форма подарка: одному (player) или всем
function giftForm(items, player, send) {
  const coins = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '1000000000', step: '1', class: 'gift-coins', placeholder: '0' });
  const text = h('textarea', { maxlength: '500', class: 'gift-text', dir: 'auto' });
  const item = items.length ? h('select', { class: 'gift-item' }, h('option', { value: '' }, 'без предмета'),
    items.map((i) => h('option', { value: i.id }, i.id))) : null;
  const problem = h('p', { class: 'error', role: 'alert' });
  const button = h('button', { type: 'button', class: 'gift-send', 'data-action': true }, player ? 'Отправить' : 'Отправить всем');
  button.addEventListener('click', () => {
    const n = Number(coins.value || 0), message_ = text.value.trim(), id = item?.value || null;
    problem.textContent = '';
    // «--» или «1e» поле числа отдаёт как пустую строку
    if (coins.validity.badInput || !Number.isInteger(n) || n < 0 || n > 1e9) problem.textContent = 'Монеты: целое число от 0 до миллиарда.';
    else if (!n && !message_ && !id) problem.textContent = 'Подарок пустой: добавьте монеты, сообщение или предмет.';
    else send(n, message_, id);
  });
  return [h('label', {}, 'Монеты', coins), h('label', {}, 'Сообщение', text), item && h('label', {}, 'Предмет', item), problem, h('div', { class: 'row' }, button),
    h('p', { class: 'dim' }, 'Монеты начисляются сами. Игрок увидит окошко на главном экране игры.')];
}
const giftLines = (coins, text, item) => [coins ? `Монеты: ${num(coins)}` : null, text ? h('span', {}, 'Сообщение: ', bdi(text)) : null, item ? `Предмет: ${item}` : null].filter(Boolean);

async function pageAll(show) {
  const [items, stats] = await Promise.all([api.rpc('admin_items'), api.rpc('admin_stats')]);
  if (show !== turn) return;
  const send = async (coins, text, item) => {
    let total;
    try { total = (await api.rpc('admin_stats')).total; }
    catch (e) { if (!expired(e)) { notice = { kind: 'error', text: message(e) }; render(); } return; }
    if (show !== turn) return;
    act({
      ask: { title: `Отправить всем игрокам: ${num(total)}?`, lines: [...giftLines(coins, text, item), 'Получат все, кто зарегистрирован сейчас, при следующем входе. Отменить отправку нельзя.'], ok: `Да, всем (${num(total)})`, danger: true },
      run: () => api.rpc('admin_send_gift', { p_player: null, p_coins: coins, p_message: text, p_item: item, p_all: true }),
      match: (l) => l.action === 'gift_all' && l.amount === coins,
      done: () => `Подарок всем отправлен.`,
    });
  };
  view.replaceChildren(h('h1', {}, 'Подарок всем'), h('p', { id: 'recipients' }, 'Получателей сейчас: ', h('b', {}, num(stats.total))), takeNotice() || '', card('', giftForm(items, null, send)),
    card('Предметы', items.length ? h('ul', {}, items.map((i) => h('li', {}, bdi(i.id)))) : h('p', { class: 'dim' }, 'Скинов пока нет.')));
}

// ---------------------------------------------------------------- карточка игрока

function takeNotice() {
  const n = notice;
  notice = null;
  if (!n) return n;
  const e = note(n.kind, n.about ? [n.about(), ': '] : null, n.text);
  e.classList.add('result');
  return e;
}

async function pagePlayer(show, id) {
  let p, items;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    view.replaceChildren(takeNotice() || '', card('', h('p', {}, 'Нет такого игрока.'), h('a', { href: '#players' }, 'К списку игроков')));
    return;
  }
  try {
    [p, items] = await Promise.all([api.rpc('admin_player', { p_id: id }), api.rpc('admin_items')]);
  } catch (e) {
    if (show !== turn || e.code !== 'NOT_FOUND') throw e;
    view.replaceChildren(takeNotice() || '', card('', h('p', {}, 'Такого игрока нет: он удалён.'), h('a', { href: '#players' }, 'К списку игроков')));
    return;
  }
  if (show !== turn) return;
  const who = () => h('span', {}, bdi(p.nick), ` (#${p.code})`);

  const amount = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '1000000000', step: '1', id: 'amount', placeholder: 'сколько', 'aria-label': 'Сколько монет' });
  const coinError = h('p', { class: 'error', role: 'alert' });
  const coins = (sign) => () => {
    const n = Number(amount.value);
    const match = (l) => l.action === 'coins' && l.player_id === id && Math.sign(l.amount) !== -sign;
    coinError.textContent = '';
    if (!Number.isInteger(n) || n < 1 || n > 1e9) { coinError.textContent = 'Введите целое число от 1 до миллиарда.'; return; }
    act({
      about: who,
      // счёт перечитываем: пока карточка открыта, игрок мог заработать
      ask: async () => {
        const now = await api.rpc('admin_player', { p_id: id });
        return { title: `${sign > 0 ? 'Добавить' : 'Убрать'} ${num(n)} монет?`, lines: [who(), `Сейчас на счёте: ${num(now.coins)}`], ok: sign > 0 ? 'Добавить' : 'Убрать', danger: sign < 0 };
      },
      run: () => api.rpc('admin_add_coins', { p_id: id, p_amount: sign * n }),
      match,
      found: (l) => `Изменение: ${signed(l.amount)}. `,
      // сколько применено на самом деле (сервер не уводит счёт ниже нуля) - из журнала
      done: async (r, before) => {
        let entry;
        try { entry = (await api.rpc('admin_log_list', { p_limit: 20 })).find((l) => l.id > before && match(l)); } catch { /* покажем только баланс */ }
        return `${entry ? `Готово: ${signed(entry.amount)}.` : 'Готово.'} Баланс: ${num(r.coins)}.`;
      },
    });
  };

  const ban = () => act({
    about: who,
    ask: { title: p.banned ? 'Разбанить?' : 'Забанить?', lines: [who()], ok: p.banned ? 'Разбанить' : 'Забанить', danger: !p.banned },
    run: () => api.rpc('admin_set_ban', { p_id: id, p_banned: !p.banned }),
    match: (l) => l.player_id === id && l.action === (p.banned ? 'unban' : 'ban'),
    done: (r) => (r.banned ? 'Игрок забанен.' : 'Игрок разбанен.'),
  });
  const remove = () => act({
    about: who,
    ask: { title: 'Удалить игрока?', lines: [who(), 'Ник, монеты, прогресс и история удаляются навсегда.'], ok: 'Удалить навсегда', danger: true, type: p.code },
    run: () => api.rpc('admin_delete_player', { p_id: id }),
    match: (l) => l.player_id === id && l.action === 'delete',
    done: () => 'Игрок удалён.',
  });
  const gift = (n, text, item) => act({
    about: who,
    ask: { title: 'Отправить подарок?', lines: [who(), ...giftLines(n, text, item)], ok: 'Отправить' },
    run: () => api.rpc('admin_send_gift', { p_player: id, p_coins: n, p_message: text, p_item: item, p_all: false }),
    match: (l) => l.action === 'gift' && l.player_id === id && l.amount === n,
    done: () => (p.banned ? 'Отправлено. Забаненный получит после разбана.' : 'Подарок отправлен.'),
  });
  const item = (name, itemId, verb, action, title) => act({
    about: who,
    ask: { title, lines: [who(), bdi(itemId)], ok: verb },
    run: () => api.rpc(name, { p_id: id, p_item: itemId }),
    match: (l) => l.action === action && l.player_id === id && l.item_id === itemId,
    done: () => 'Инвентарь обновлён.',
  });

  const app = buildInfo(p.app_version);
  const facts = [
    ['Короткий ID', '#' + p.code], ['Полный ID', p.id], ['Язык', LANGS[p.lang] || p.lang], ['Монеты', num(p.coins)],
    ['Открыт уровень', p.unlocked], ['Звёзды (1–6)', p.stars.join(' · ')],
    ['Прокачка', Object.entries(UPGRADES).map(([k, name]) => `${name} ${p.upgrades[k] ?? 0}`).join(', ')],
    ['Номер генератора', p.run_seed], ['Регистрация', date(p.created_at)], ['Последний вход', date(p.last_seen)],
    ['Версия игры', app.version], ['Устройство', app.device], ['Бан', p.banned ? 'да' : 'нет'], ['Подозрительно', SUSPICIOUS[p.suspicious] || p.suspicious || 'нет'],
  ];
  const owned = p.inventory;
  const available = items.filter((i) => !owned.includes(i.id));
  const pick = available.length ? h('select', { id: 'grant-item' }, available.map((i) => h('option', { value: i.id }, i.id))) : null;

  view.replaceChildren(
    h('a', { href: '#players' }, '← К списку'),
    h('h1', {}, bdi(p.nick), tags(p)),
    takeNotice() || '',
    card('Сведения', h('dl', {}, facts.map(([k, v]) => [h('dt', {}, k), h('dd', {}, bdi(v))]))),
    card('Монеты', h('div', { class: 'row coins' }, amount,
      h('button', { type: 'button', id: 'add', 'data-action': true, onclick: coins(1) }, 'Добавить'),
      h('button', { type: 'button', id: 'sub', class: 'danger', 'data-action': true, onclick: coins(-1) }, 'Убрать')), coinError),
    card('Подарок или сообщение', giftForm(items, p, gift)),
    card('Инвентарь',
      owned.length ? h('ul', { class: 'log' }, owned.map((i) => h('li', {}, bdi(i), ' ', h('button', { type: 'button', class: 'ghost', 'data-action': true, onclick: () => item('admin_revoke_item', i, 'Забрать', 'item_revoke', 'Забрать предмет?') }, 'Забрать')))) : h('p', { class: 'dim' }, 'Пусто.'),
      pick ? h('div', { class: 'row' }, pick, h('button', { type: 'button', id: 'grant', 'data-action': true, onclick: () => item('admin_grant_item', pick.value, 'Выдать', 'item_grant', 'Выдать предмет?') }, 'Выдать'))
        : !items.length && h('p', { class: 'dim' }, 'Скинов пока нет.')),
    card('История монет (последние 50)', p.coin_log.length
      ? h('ul', { class: 'log', id: 'coin-log' }, p.coin_log.map((l) => h('li', {}, h('b', {}, signed(l.amount)), ` · ${SOURCES[l.source] || l.source}${l.ref === 'summary' ? ' (старые, одной суммой)' : ''} · баланс ${num(l.balance)}`, h('div', { class: 'dim' }, date(l.created_at)))))
      : h('p', { class: 'dim' }, 'Пока пусто.')),
    card('Подарки', p.gifts.length
      ? h('ul', { class: 'log' }, p.gifts.map((g) => h('li', {}, g.coins ? `${num(g.coins)} монет ` : '', g.item_id ? bdi(g.item_id) : '', g.message ? h('div', {}, bdi(g.message)) : '',
        h('div', { class: 'dim' }, `${date(g.created_at)} · ${g.claimed_at ? 'получен' : 'ещё не получен'}`))))
      : h('p', { class: 'dim' }, 'Не было.')),
    h('section', { class: 'card risky' }, h('h2', {}, 'Опасное'), h('div', { class: 'row' },
      h('button', { type: 'button', id: 'ban', class: p.banned ? '' : 'danger', 'data-action': true, onclick: ban }, p.banned ? 'Разбанить' : 'Забанить'),
      h('button', { type: 'button', id: 'delete', class: 'danger', 'data-action': true, onclick: remove }, 'Удалить игрока'))),
  );
}

// ---------------------------------------------------------------- журнал

async function pageLog(show) {
  const items = h('ul', { class: 'log', id: 'admin-log' });
  const more = h('button', { type: 'button', class: 'ghost', hidden: true }, 'Показать ещё');
  let offset = 0;
  async function load() {
    more.disabled = true;
    const rows = await api.rpc('admin_log_list', { p_limit: 100, p_offset: offset });
    if (show !== turn) return;
    offset += rows.length;
    items.append(...rows.map((l) => h('li', {},
      h('b', {}, ACTIONS[l.action] || l.action),
      l.action === 'coins' ? ` ${signed(l.amount)}` : l.amount ? ` ${num(l.amount)} монет` : '',
      l.item_id ? [' ', bdi(l.item_id)] : '',
      l.player_id ? [' · ', l.nick === null ? 'удалённый игрок' : h('a', { href: '#player/' + l.player_id }, bdi(l.nick)), l.player_code ? ` #${l.player_code}` : ''] : '',
      h('div', { class: 'dim' }, date(l.created_at)))));
    more.hidden = rows.length < 100;
    more.disabled = false;
  }
  more.addEventListener('click', () => load().catch((e) => { if (!expired(e)) { notice = { kind: 'error', text: message(e) }; render(); } }));
  await load();
  if (show !== turn) return;
  view.replaceChildren(h('h1', {}, 'Журнал действий'), takeNotice() || '',
    offset ? h('div', { class: 'card' }, items) : h('p', { class: 'dim' }, 'Действий пока не было.'), more);
}

// ---------------------------------------------------------------- переходы

async function render() {
  if (top.hidden) return;
  const show = ++turn;
  if (dialog.open) dialog.close();
  const [page = 'home', id] = location.hash.slice(1).split('/');
  const name = ['home', 'players', 'player', 'all', 'log'].includes(page) && (page !== 'player' || id) ? page : 'home';
  for (const a of top.querySelectorAll('a')) a.toggleAttribute('aria-current', a.dataset.tab === (name === 'player' ? 'players' : name));
  if (name === 'players') { pagePlayers(); return; }
  view.replaceChildren(h('p', { class: 'dim' }, 'Загружаю…'));
  try {
    await { home: pageHome, player: pagePlayer, all: pageAll, log: pageLog }[name](show, id);
    if (busy && show === turn) setBusy(true);
  } catch (e) {
    if (show === turn && !expired(e)) view.replaceChildren(takeNotice() || '', failure(e, render));
  }
}

document.getElementById('logout').addEventListener('click', () => leave());
addEventListener('hashchange', () => { notice = null; render(); });
// вышли в другой вкладке
addEventListener('storage', (e) => { if (api.isSessionKey(e.key) && !api.session() && !top.hidden) showLogin(); });

// в чужой рамке не работаем (CSP из meta это запретить не умеет)
if (self === window.top) start();
