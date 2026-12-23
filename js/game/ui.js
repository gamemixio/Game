// Работа с DOM: экраны, HUD, тосты, всплывающие числа, магазин, уровни.
import { t, LANGS } from '../i18n/index.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['loading', 'home', 'levels', 'shop', 'lang', 'pause', 'win', 'lose', 'nick', 'settings', 'banned', 'confirm', 'gift'];
const cache = new Map();
// отдельно тексты и картинки: ключи не склеиваются из строк каждый кадр
const texts = new Map(), images = new Map();

export function el(id) { return $(id); }
// после смены языка разметка переписана: записать тексты заново
export function forget() { texts.clear(); }
function set(map, id, value, apply) {
  if (map.get(id) === value) return;
  map.set(id, value);
  const e = $(id);
  if (e) apply(e, value);
}
const setText = (e, x) => { e.textContent = x; };
const setImage = (e, x) => { const img = e.tagName === 'IMG' ? e : e.querySelector('img'); if (img) img.src = x; };
export const text = (id, v) => set(texts, id, v, setText);
export const width = (selector, ratio) => {
  const v = Math.round(Math.max(0, Math.min(1, ratio)) * 200) / 2;
  if (cache.get(selector) === v) return;
  cache.set(selector, v);
  const e = document.querySelector(selector);
  if (e) e.style.width = v + '%';
};
export const show = (id, on) => { const e = $(id); if (e) e.classList.toggle('hidden', !on); };
export const src = (id, v) => set(images, id, v, setImage);

export function screen(name) {
  for (const s of SCREENS) show('screen-' + s, s === name);
  show('hud', name === 'game' || name === 'pause');
  if (name !== 'game' && name !== 'pause') stopWarn();
}

// Предупреждение о препятствиях: своя короткая надпись между HUD и всплывающими
// сообщениями - там на дороге только дальний план.
let warnBox = null;
function stopWarn() { warnBox?.getAnimations().forEach((a) => a.cancel()); }
export function warnSign(msg) {
  if (!warnBox) {
    warnBox = document.createElement('div');
    warnBox.id = 'obstacle-warn';
    warnBox.style.cssText = 'position:absolute;left:8%;right:8%;top:23.5%;text-align:center;white-space:nowrap;'
      + 'font-weight:900;line-height:1.1;color:#ffe14a;paint-order:stroke fill;opacity:0;pointer-events:none;z-index:2';
    $('hud').appendChild(warnBox);
  }
  const e = warnBox;
  e.textContent = msg;
  e.dataset.count = Number(e.dataset.count || 0) + 1;
  let size = Math.min(44, innerWidth * 0.105);
  const notch = document.querySelector('.hud-top').offsetTop - 10; // --sat
  const hudBottom = Math.max(...[...document.querySelectorAll('.hud-top, #hud-xp, #hud-hp, .badge, .stat-icon')]
    .map((h) => h.getBoundingClientRect().bottom));
  const fitSize = () => {
    e.style.fontSize = size + 'px';
    e.style.webkitTextStroke = `${size * 0.22}px var(--ink)`;
    e.style.marginTop = `${-size * 0.55}px`; // top - это середина строки
    // с вырезом HUD опускается: надпись не выше его низа (с обводкой и точками над буквами)
    e.style.top = notch > 0 ? `max(23.5%, ${hudBottom + 8 + size * 0.75}px)` : '23.5%';
  };
  for (fitSize(); e.scrollWidth > e.clientWidth + 1 && size > 16; fitSize()) size *= 0.92;
  stopWarn();
  // видна полностью около 0,9 с
  e.animate([
    { opacity: 0, transform: 'scale(.7)' },
    { opacity: 1, transform: 'scale(1.08)', offset: 0.08 },
    { opacity: 1, transform: 'scale(1)', offset: 0.16 },
    { opacity: 1, transform: 'scale(1)', offset: 0.86 },
    { opacity: 0, transform: 'scale(1)' },
  ], { duration: 1200 });
}

function restart(e, classes, cls) {
  e.classList.remove(...classes);
  void e.offsetWidth;
  e.classList.add(...cls);
}
// сколько раз показаны всплывающие сообщения и как долго висит последнее
export const toasts = { count: 0, seconds: 0 };
const TOAST_SECONDS = 1.4; // как animation у #toast.show в css
export function toast(msg, kind = 'good', { seconds = 0, top = '' } = {}) {
  const e = $('toast');
  if (!e) return;
  e.textContent = msg;
  toasts.count++; toasts.seconds = seconds || TOAST_SECONDS;
  stopWarn(); // сообщение важнее: препятствие и так видно
  e.style.animationDuration = seconds ? seconds + 's' : '';
  e.style.top = top;
  e.classList.remove('hidden');
  restart(e, ['show', 'good', 'bad', 'epic'], ['show', kind]);
  fit(e);
}
// длинная надпись (не на всех языках она короткая) уменьшается: не шире полосы и не выше двух строк
function fit(e) {
  e.style.left = e.style.right = '8%'; // надпись «подпрыгивает» в 1.18 раза и всё равно должна быть в экране
  e.style.fontSize = '';
  const style = getComputedStyle(e);
  let size = parseFloat(style.fontSize);
  const ratio = parseFloat(style.lineHeight) / size || 1.1;
  for (let i = 0; i < 12 && (e.scrollWidth > e.clientWidth + 1 || e.clientHeight > size * ratio * 2.3); i++) {
    size *= 0.92;
    e.style.fontSize = size + 'px';
  }
}
export function hideToast() { const e = $('toast'); if (e) e.classList.remove('show'); }
export function flash(kind) {
  const e = $('flash');
  if (!e) return;
  e.classList.remove('hidden');
  restart(e, ['hurt', 'evolve'], [kind]);
}

// Нагрев лазера на плашке оружия: --cool 0 (холодный) .. 1 (перегрет).
let coolShown = '';
export function cool(value, cooling) {
  const v = (Math.round(value * 50) / 50).toString();
  const key = v + cooling;
  if (key === coolShown) return;
  coolShown = key;
  const e = $('hud-weapon');
  e.style.setProperty('--cool', v);
  e.classList.toggle('cooling', cooling);
}

// Всплывающие числа (пул DOM-элементов).
const floats = [];
let fi = 0;
export function initFloats() {
  const host = $('ui') || document.body;
  const layer = document.createElement('div');
  layer.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1';
  host.appendChild(layer);
  for (let i = 0; i < 14; i++) {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;opacity:0;font-weight:900;white-space:nowrap;'
      + 'text-shadow:0 2px 0 #1b2140,0 0 6px #1b2140;will-change:transform,opacity;pointer-events:none';
    layer.appendChild(d);
    floats.push(d);
  }
}
export function floatText(x, y, msg, color = '#fff', size = 22) {
  const d = floats[fi = (fi + 1) % floats.length];
  if (!d) return;
  d.textContent = msg;
  d.style.color = color;
  d.style.fontSize = size + 'px';
  if (d.animate) {
    d.animate([
      { transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.6)`, opacity: 1 },
      { transform: `translate(${x}px,${y - 30}px) translate(-50%,-50%) scale(1.15)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${x}px,${y - 70}px) translate(-50%,-50%) scale(1)`, opacity: 0 },
    ], { duration: 800, easing: 'ease-out' });
  }
}

export function buildLevels(levels, data, onPick, weapons) {
  const grid = $('levels-grid');
  if (!grid) return;
  grid.textContent = '';
  levels.forEach((def, i) => {
    const n = i + 1;
    const b = document.createElement('button');
    b.className = 'level-card';
    b.type = 'button';
    b.dataset.level = n;
    b.dataset.theme = def.theme;
    if (n > data.unlocked) b.classList.add('locked');
    if (n === data.unlocked) b.classList.add('current');
    const stars = [0, 1, 2].map((s) => `<i class="star${s < data.stars[i] ? ' on' : ''}"></i>`).join('');
    b.innerHTML = `<span class="level-num">${n}</span><span class="level-name"></span><img class="level-weapon" src="${weapons[def.unlock].icon}" alt=""><span class="stars">${stars}</span>`;
    b.querySelector('.level-name').textContent = t('theme.' + def.theme);
    b.addEventListener('click', () => onPick(n));
    grid.appendChild(b);
  });
  // бесконечный режим: широкая карточка после шести
  const open = data.unlocked > levels.length;
  const b = document.createElement('button');
  b.className = 'level-card endless ' + (open ? 'current' : 'locked');
  b.type = 'button';
  b.innerHTML = '<span class="endless-sign">∞</span><span class="level-name"></span><span class="level-record"></span>';
  b.querySelector('.level-name').textContent = t('ui.endless');
  b.querySelector('.level-record').textContent = open ? t('ui.record', { n: data.unlocked - 1 }) : '';
  b.addEventListener('click', () => onPick(Math.max(levels.length + 1, data.unlocked)));
  grid.appendChild(b);
}

export function buildShop(shop, data, icons, onBuy) {
  const list = $('shop-list');
  if (!list) return;
  list.textContent = '';
  for (const key in shop) {
    const s = shop[key], lvl = data.upgrades[key];
    const maxed = lvl >= s.max;
    const b = document.createElement('button');
    b.className = 'shop-item';
    b.type = 'button';
    b.dataset.upgrade = key;
    if (maxed) b.classList.add('maxed');
    else if (data.coins < s.prices[lvl]) b.classList.add('disabled');
    b.innerHTML = '<img alt=""><span class="shop-name"></span><span class="shop-lvl"></span><span class="shop-price"></span>';
    b.querySelector('img').src = icons?.[key] || '';
    b.querySelector('.shop-name').textContent = t('shop.' + key);
    b.querySelector('.shop-lvl').textContent = t('shop.level', { lvl, max: s.max });
    b.querySelector('.shop-price').textContent = maxed ? t('shop.max') : s.prices[lvl];
    b.addEventListener('click', () => onBuy(key));
    list.appendChild(b);
  }
}

export function buildLangs(current, onPick) {
  const list = $('lang-list');
  if (!list) return;
  list.textContent = '';
  for (const { code, name } of LANGS) {
    const b = document.createElement('button');
    b.className = 'lang-item';
    b.type = 'button';
    b.dataset.lang = code;
    b.lang = code;
    b.textContent = name;
    if (code === current) b.classList.add('current');
    b.addEventListener('click', () => onPick(code));
    list.appendChild(b);
  }
}
