// Работа с DOM: экраны, HUD, тосты, всплывающие числа, магазин, уровни.
const $ = (id) => document.getElementById(id);
const SCREENS = ['loading', 'home', 'levels', 'shop', 'pause', 'win', 'lose'];
const cache = new Map();
// отдельно тексты и картинки: ключи не склеиваются из строк каждый кадр
const texts = new Map(), images = new Map();

export function el(id) { return $(id); }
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
}

function restart(e, classes, cls) {
  e.classList.remove(...classes);
  void e.offsetWidth;
  e.classList.add(...cls);
}
export function toast(msg, kind = 'good', { seconds = 0, top = '' } = {}) {
  const e = $('toast');
  if (!e) return;
  e.textContent = msg;
  e.style.animationDuration = seconds ? seconds + 's' : '';
  e.style.top = top;
  e.classList.remove('hidden');
  restart(e, ['show', 'good', 'bad', 'epic'], ['show', kind]);
}
export function hideToast() { const e = $('toast'); if (e) e.classList.remove('show'); }
export function flash(kind) {
  const e = $('flash');
  if (!e) return;
  e.classList.remove('hidden');
  restart(e, ['hurt', 'evolve'], [kind]);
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

export function buildLevels(levels, data, themes, onPick) {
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
    b.innerHTML = `<span class="level-num">${n}</span><span class="level-name"></span><span class="stars">${stars}</span>`;
    b.querySelector('.level-name').textContent = themes?.[def.theme]?.name || def.theme;
    b.addEventListener('click', () => onPick(n));
    grid.appendChild(b);
  });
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
    b.querySelector('.shop-name').textContent = s.name;
    b.querySelector('.shop-lvl').textContent = `Ур. ${lvl}/${s.max}`;
    b.querySelector('.shop-price').textContent = maxed ? 'МАКС' : s.prices[lvl];
    b.addEventListener('click', () => onBuy(key));
    list.appendChild(b);
  }
}
