// Переводы. Модуль без внешних зависимостей: его импортируют и js/game, и js/art.
import ru from './ru.js';
import uk from './uk.js';
import en from './en.js';
import de from './de.js';
import es from './es.js';
import fr from './fr.js';
import it from './it.js';
import pt from './pt.js';
import pl from './pl.js';
import tr from './tr.js';

const DICTS = { ru, uk, en, de, es, fr, it, pt, pl, tr };

// название каждого языка - на нём самом
export const LANGS = [
  { code: 'ru', name: 'Русский' },
  { code: 'uk', name: 'Українська' },
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'it', name: 'Italiano' },
  { code: 'pt', name: 'Português' },
  { code: 'pl', name: 'Polski' },
  { code: 'tr', name: 'Türkçe' },
];

// первый из языков телефона, который у нас есть (pt-PT -> pt), иначе английский
export function detect(list = globalThis.navigator?.languages || [globalThis.navigator?.language]) {
  for (const tag of list) {
    const code = String(tag || '').toLowerCase().split(/[-_]/)[0];
    if (DICTS[code]) return code;
  }
  return 'en';
}

let current = detect();
const listeners = new Set();

export const lang = () => current;

export function t(key, vars) {
  const s = DICTS[current][key] ?? en[key] ?? key;
  // по-турецки знак процента стоит перед числом: +%20
  if (current === 'tr' && vars?.v && s.includes('{v}%')) return s.replace('{v}%', String(vars.v).replace(/^[+−-]?/, '$&%'));
  return vars ? s.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? vars[name] : m)) : s;
}

// заглавные буквы по правилам языка (турецкая i -> İ)
export const upper = (s) => s.toLocaleUpperCase(current);

export function onLang(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setLang(code) {
  if (!DICTS[code] || code === current) return;
  current = code;
  for (const fn of listeners) fn(code);
}

// Подписи в разметке: data-i18n (текст) и data-i18n-aria (aria-label).
export function applyI18n(root = document) {
  for (const e of root.querySelectorAll('[data-i18n]')) e.textContent = t(e.dataset.i18n);
  for (const e of root.querySelectorAll('[data-i18n-aria]')) e.setAttribute('aria-label', t(e.dataset.i18nAria));
  for (const e of root.querySelectorAll('[data-i18n-ph]')) e.setAttribute('placeholder', t(e.dataset.i18nPh));
  document.documentElement.lang = current;
  document.title = t('ui.title');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('ui.description'));
}
