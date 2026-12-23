// Экраны аккаунта: ник, профиль, блокировка, удаление. Чужой текст - только textContent.
import * as account from '../net/account.js';
import { check, NICK_MAX } from './nick.js';
import { t, lang } from '../i18n/index.js';
import * as ui from './ui.js';
import * as audio from './audio.js';

const DRAFT = 'levelupper.nick';
const $ = (id) => document.getElementById(id);
let nickError = '', failed = false, busy = false, deleteError = '', copied = false, giftAt = 0;

export const errorKey = (e) => (e.kind === 'rate' ? 'net.limit'
  : e.kind === 'network' ? 'net.offline'
    : e.code === 'NICK_INVALID' ? 'nick.bad' : 'net.server');

function paintNick() {
  const { length } = check($('nick-input').value);
  $('nick-count').textContent = `${length}/${NICK_MAX}`;
  $('nick-count').classList.toggle('over', length > NICK_MAX);
  $('nick-error').textContent = nickError ? t(nickError) : '';
  $('nick-label').textContent = t(busy ? 'net.wait' : failed ? 'net.retry' : 'nick.ok');
  $('nick-submit').disabled = busy;
  $('nick-input').readOnly = busy;
}

// Окошко подарка или сообщения от владельца игры. Его текст - только textContent, без перевода.
function paintGift() {
  const g = account.gifts()[0];
  if (!g) return;
  $('gift-title').textContent = t(!g.coins && !g.item_id ? 'gift.message' : 'gift.title');
  $('gift-coins').classList.toggle('hidden', !g.coins);
  $('gift-amount').textContent = '+' + g.coins;
  $('gift-text').classList.toggle('hidden', !g.message);
  $('gift-body').textContent = g.message || '';
  $('gift-item').classList.toggle('hidden', !g.item_id);
  $('gift-item-id').textContent = g.item_id || '';
}
export function openGift() {
  giftAt = performance.now();
  paintGift();
  $('gift-text').scrollTop = 0;
}

export function paint() {
  const p = account.player();
  for (const e of document.querySelectorAll('.privacy-link')) e.href = `./privacy.html?lang=${lang()}`;
  $('profile-nick').textContent = p?.nick || '';
  $('profile-code').textContent = p?.code || '';
  $('banned-code').textContent = p?.code || '';
  $('ban-mail').href = `mailto:levelupperai@gmail.com?subject=${encodeURIComponent(`LEVEL UPPER: ID ${p?.code || ''}`)}`;
  $('copy-label').textContent = t(copied ? 'set.copied' : 'set.copy');
  $('delete-error').textContent = deleteError ? t(deleteError) : '';
  $('btn-delete-yes').disabled = busy;
  paintNick();
  paintGift();
}

export function init({ onRegistered, onDeleted, onDelete, onSettings, onBack, onHome, onCheck, onGiftRead }) {
  const input = $('nick-input');
  try { input.value = localStorage.getItem(DRAFT) || ''; } catch { /* приватный режим */ }
  input.addEventListener('input', () => {
    nickError = ''; failed = false;
    try { localStorage.setItem(DRAFT, input.value); } catch { /* приватный режим */ }
    paintNick();
  });

  $('nick-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    audio.unlock();
    if (busy) return; // двойное нажатие
    const r = check(input.value);
    if (r.error) {
      nickError = { empty: 'nick.empty', long: 'nick.long', bad: 'nick.bad' }[r.error];
      audio.play('deny'); paintNick(); return;
    }
    busy = true; nickError = ''; paintNick();
    try {
      await account.register(r.nick);
      busy = false; failed = false;
      input.value = '';
      try { localStorage.removeItem(DRAFT); } catch { /* приватный режим */ }
      input.blur();
      onRegistered();
    } catch (err) {
      busy = false; failed = err.code !== 'NICK_INVALID';
      nickError = errorKey(err);
      audio.play('deny'); paint();
    }
  });

  // клавиатура телефона закрывает низ: экран ника занимает только видимую часть и прокручивается
  const vv = window.visualViewport;
  vv?.addEventListener('resize', () => { $('screen-nick').style.height = vv.height < innerHeight ? vv.height + 'px' : ''; });

  const on = (id, fn) => $(id).addEventListener('click', () => { audio.unlock(); audio.play('click'); fn(); });
  on('btn-profile', () => { copied = false; onSettings(); });
  on('btn-settings-back', onHome);
  on('btn-copy', async () => {
    const code = $('profile-code');
    try { await navigator.clipboard.writeText(code.textContent); copied = true; }
    catch { getSelection().selectAllChildren(code); } // скопировать долгим нажатием
    paint();
  });
  const ask = (from) => () => { deleteError = ''; onDelete(from); paint(); };
  on('btn-delete', ask('settings'));
  on('btn-banned-delete', ask('banned'));
  on('btn-delete-no', onBack);
  on('btn-gift-ok', () => {
    // окошко появилось под пальцем (или это двойное нажатие) - не считаем прочитанным
    if (performance.now() - giftAt < 400) return;
    const g = account.gifts()[0];
    if (g) account.readGift(g.id);
    onGiftRead();
  });
  on('btn-banned-check', onCheck);
  on('btn-delete-yes', async () => {
    if (busy) return;
    busy = true; deleteError = ''; paint();
    try {
      await account.remove();
      busy = false;
      onDeleted();
    } catch (err) {
      busy = false;
      deleteError = errorKey(err);
      paint();
    }
  });
  paint();
}
