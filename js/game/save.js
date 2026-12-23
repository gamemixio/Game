// Сохранение в localStorage, устойчивое к битым данным.
import { SHOP, LEVELS, SPECIAL } from './config.js';
import { MAX_LEVEL } from './endless.js';
import { LANGS } from '../i18n/index.js';

const KEY = 'levelupper.save.v1';

function fresh() {
  return { coins: 0, unlocked: 1, stars: LEVELS.map(() => 0),
    upgrades: { damage: 0, health: 0, rate: 0, magnet: 0 }, music: true, sound: true,
    lang: '', // '' - как на телефоне
    seen: [], // особое оружие, уже объявленное как новое
    runSeed: 1 + Math.floor(Math.random() * 0x7ffffffe) }; // из него собираются уровни 7+
}
const int = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, Math.floor(v))) : d);

function sanitize(raw) {
  const d = fresh();
  if (!raw || typeof raw !== 'object') return d;
  d.coins = int(raw.coins, 0, 1e12, 0);
  if (Array.isArray(raw.stars)) d.stars = d.stars.map((_, i) => int(raw.stars[i], 0, 3, 0));
  d.unlocked = int(raw.unlocked, 1, MAX_LEVEL, 1);
  // дальше 6-го - только после победы на нём; старое сохранение с пройденным 6-м открывает 7-й
  const beaten = d.stars[LEVELS.length - 1] > 0;
  if (!beaten) d.unlocked = Math.min(d.unlocked, LEVELS.length);
  else if (d.unlocked === LEVELS.length) d.unlocked++;
  d.runSeed = int(raw.runSeed, 1, 0x7fffffff, d.runSeed);
  const u = raw.upgrades && typeof raw.upgrades === 'object' ? raw.upgrades : {};
  for (const k in d.upgrades) d.upgrades[k] = int(u[k], 0, SHOP[k].max, 0);
  d.music = raw.music !== false;
  d.sound = raw.sound !== false;
  d.lang = LANGS.some((l) => l.code === raw.lang) ? raw.lang : '';
  if (Array.isArray(raw.seen)) d.seen = SPECIAL.filter((id) => raw.seen.includes(id));
  return d;
}

export let data = fresh();

export function load() {
  try { data = sanitize(JSON.parse(localStorage.getItem(KEY))); }
  catch { data = fresh(); }
  persist(); // чтобы runSeed и переход на 7-й не менялись от запуска к запуску
  return data;
}
export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* приватный режим */ }
}
export function reset() { data = fresh(); persist(); return data; }

// новый аккаунт начинает с нуля; настройки остаются
export function resetProgress() {
  const { music, sound, lang } = data;
  data = { ...fresh(), music, sound, lang };
  persist();
}

// состояние аккаунта (сервер + несданные забеги)
export function applyAccount(v) {
  data.coins = int(v.coins, 0, 1e12, 0);
  data.unlocked = int(v.unlocked, 1, MAX_LEVEL, 1);
  data.stars = data.stars.map((_, i) => int(v.stars?.[i], 0, 3, 0));
  for (const k in data.upgrades) data.upgrades[k] = int(v.upgrades?.[k], 0, SHOP[k].max, 0);
  data.runSeed = int(v.runSeed, 1, 0x7fffffff, data.runSeed);
  persist();
}
export const copy = () => JSON.parse(JSON.stringify(data));
