// Языки: файлы переводов, выбор и сохранение, смена на лету, ничего не вылезает.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { ROOT } = require('./helpers.cjs');

const CODES = ['ru', 'uk', 'en', 'de', 'es', 'fr', 'it', 'pt', 'pl', 'tr'];
const LATIN = CODES.filter((c) => c !== 'ru' && c !== 'uk');
const CYR = /[\u0400-\u04FF]/;

async function dicts() {
  const out = {};
  for (const c of CODES) {
    const src = fs.readFileSync(path.join(ROOT, `js/i18n/${c}.js`), 'utf8');
    out[c] = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default;
  }
  return out;
}

// Слова, которые в этом языке и правда пишутся как по-английски.
const SAME_AS_EN = {
  'ui.title': CODES, 'gift.message': ['fr'], 'gift.item': ['pt'],
  'ui.boss': ['de', 'fr', 'it', 'pl', 'tr'], 'ui.bossWarning': ['de', 'it', 'pl', 'tr'], 'boss.default': ['de', 'fr', 'it', 'pl', 'tr'],
  'boss.mini': ['fr', 'it'], 'boss.city': ['it', 'tr'],
  'ui.pause': ['de', 'fr'], 'ui.champion': ['de'], 'ui.oops': ['it'], 'ui.level': ['de'], 'ui.levels': [], 'ui.home': ['it'],
  'toast.level': ['de'], 'toast.levelUp': ['de'], 'toast.xp': LATIN,
  'shop.max': ['de', 'fr', 'it'], 'shop.magnet': ['de'], 'shop.level': ['de'],
  'gate.xp': LATIN, 'gate.x2': LATIN, 'gate.hp': CODES,
  'weapon.laser': ['de', 'fr', 'it', 'pl', 'pt'], 'weapon.boomerang': ['fr', 'it', 'tr'],
};

// тихий режим без анимаций: меряем то, что в итоге увидит игрок
const STILL = `addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(s); });`;

const setLang = (page, code) => page.evaluate((code) => import('./js/i18n/index.js').then((m) => m.setLang(code)), code);

// Показывает экран и возвращает всё, что на нём вылезло или наехало.
async function layout({ name, code }) {
  const ui = await import('./js/game/ui.js');
  const i18n = await import('./js/i18n/index.js');
  const click = (id) => document.getElementById(id).click();
  __game.setPaused(false);
  __game.manual(true);
  if (name === 'home') { click('btn-levels'); click('btn-levels-back'); }
  else if (name === 'levels') click('btn-levels');
  else if (name === 'shop') { __game.giveCoins(99999); click('btn-shop'); }
  else if (name === 'lang') click('btn-lang');
  else {
    __game.start(6);
    ui.screen(name);
    for (const id of ['boss-bar', 'tutorial', 'warning']) ui.show(id, name === 'game');
    ui.hideToast();
    if (name === 'win') ui.text('win-title', i18n.t('ui.champion'));
    // самые длинные надписи аккаунта и самый широкий ник
    const longest = (keys) => keys.map((k) => i18n.t(k)).sort((a, b) => b.length - a.length)[0];
    const put = (id, v) => { document.getElementById(id).textContent = v; };
    if (name === 'nick') { put('nick-error', longest(['nick.bad', 'net.offline', 'net.limit', 'net.server', 'nick.empty'])); put('nick-label', longest(['nick.ok', 'net.retry', 'net.wait'])); put('nick-count', '20/20'); }
    if (name === 'settings') { put('profile-nick', 'W'.repeat(20)); put('profile-code', 'WWWWWW'); put('copy-label', longest(['set.copy', 'set.copied'])); }
    if (name === 'banned') put('banned-code', 'WWWWWW');
    if (name === 'confirm') put('delete-error', i18n.t('net.offline'));
    if (name === 'gift') {
      for (const id of ['gift-coins', 'gift-text', 'gift-item']) document.getElementById(id).classList.remove('hidden');
      put('gift-title', longest(['gift.title', 'gift.message'])); put('gift-amount', '+1000000000');
      put('gift-body', 'W'.repeat(120)); put('gift-item-id', 'W'.repeat(30));
    }
    if (name === 'lose') {
      const tips = ['zombie1', 'zombie2', 'boss1', 'boss2', 'fury', 'gate', 'skull', 'shop', 'obstacle'].map((k) => i18n.t('tip.' + k));
      ui.text('lose-tip', tips.sort((a, b) => b.length - a.length)[0]);
    }
    if (name === 'game') {
      ui.text('boss-name', ['meadow', 'desert', 'snow', 'city', 'lava', 'space'].map((k) => i18n.t('boss.' + k)).sort((a, b) => b.length - a.length)[0]);
      ui.text('hud-weapon-name', i18n.t('weapon.shotgun'));
    }
  }
  await document.fonts.ready;
  await new Promise((r) => requestAnimationFrame(r));
  const bad = [];
  const root = document.getElementById('ui');
  const shown = (e) => e.checkVisibility({ visibilityProperty: true });
  const scroller = (e) => e.closest('#levels-grid, #shop-list, #lang-list, .screen.dim, #screen-home, #screen-lang, #screen-nick, #screen-settings, #screen-banned, #screen-confirm, #gift-text');
  const range = document.createRange();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.textContent.trim() || !shown(e) || e.closest('#toast, #fps')) continue;
    if (!e.closest('.screen, #hud, #tutorial, #warning')) continue;
    if (CYRILLIC_BANNED && /[\u0400-\u04FF]/.test(n.textContent) && !e.closest('.lang-item')) bad.push('кириллица: ' + n.textContent);
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()];
    const r = range.getBoundingClientRect();
    // рамка букв выше самих букв: при проверке наездов поджимаем её сверху и снизу
    const cut = r.height * 0.18;
    texts.push({ e, r: { left: r.left, right: r.right, top: r.top + cut, bottom: r.bottom - cut }, s: n.textContent.trim() });
    const sc = scroller(e);
    if (r.left < -1 || r.right > innerWidth + 1) bad.push('за экраном по ширине: ' + n.textContent);
    if (!sc && (r.top < -2 || r.bottom > innerHeight + 2)) bad.push('за экраном по высоте: ' + n.textContent);
    const box = e.closest('button, .pill, .ribbon, .level-pill, .card');
    if (box) {
      const b = box.getBoundingClientRect();
      for (const q of rects) if (q.left < b.left - 1 || q.right > b.right + 1 || q.top < b.top - 4 || q.bottom > b.bottom + 4) { bad.push('вылезает из ' + (box.id || box.className) + ': ' + n.textContent); break; }
    }
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push('обрезано: ' + n.textContent);
  }
  // тексты и картинки внутри одной кнопки не наезжают друг на друга
  const cross = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4;
  for (const box of root.querySelectorAll('button, .pill')) {
    if (!shown(box)) continue;
    const parts = [...texts.filter((t) => box.contains(t.e)), ...[...box.querySelectorAll('img')].filter(shown).map((i) => ({ r: i.getBoundingClientRect(), s: 'картинка' }))];
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) if (cross(parts[i].r, parts[j].r)) bad.push(`наезжают: ${parts[i].s} / ${parts[j].s}`);
  }
  return bad;
}

// Всплывающие надписи в забеге: не шире экрана и не длиннее двух строк.
async function toasts() {
  const ui = await import('./js/game/ui.js');
  const { t, upper } = await import('./js/i18n/index.js');
  __game.start(1);
  const list = [];
  for (const k of ['obstacle', 'choose', 'bossDown', 'miniWin', 'bossAngry', 'bossFleeing', 'bossGone']) list.push(t('toast.' + k));
  for (const th of ['meadow', 'desert', 'snow', 'city', 'lava', 'space']) list.push(t('toast.level', { n: 6, name: upper(t('theme.' + th)) }));
  for (let i = 0; i < 4; i++) list.push(t('era.' + i));
  for (const w of ['stone', 'spear', 'bow', 'crossbow', 'boomerang', 'shotgun', 'freezer', 'lightning', 'mortar', 'laser']) list.push(upper(t('weapon.' + w)) + '!');
      for (const w of ['boomerang', 'shotgun', 'freezer', 'lightning', 'mortar', 'laser']) list.push(t('toast.newWeapon', { w: upper(t('weapon.' + w)) }));
  list.push(t('gate.x2'), t('gate.xp', { v: '+20' }), t('gate.hp', { v: '−25' }), t('gate.dmg', { v: '+20' }), t('gate.rate', { v: '−15' }));
  const bad = [];
  const el = document.getElementById('toast');
  for (const s of list) {
    ui.toast(s, 'epic');
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    const lines = new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size;
    if (r.left < 0 || r.right > innerWidth || el.scrollWidth > el.clientWidth + 1 || lines > 2) bad.push(`тост (${lines} стр.): ${s}`);
  }
  return bad;
}

module.exports = [
  ['во всех файлах одни и те же ключи и подстановки, нет пустых и непереведённых строк', async () => {
    const d = await dicts();
    const keys = Object.keys(d.en).sort();
    const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
    const bad = [];
    for (const c of CODES) {
      assert.deepStrictEqual(Object.keys(d[c]).sort(), keys, 'набор ключей ' + c);
      for (const k of keys) {
        const s = d[c][k];
        if (!s.trim()) bad.push(`${c} ${k}: пусто`);
        if (holes(s) !== holes(d.en[k])) bad.push(`${c} ${k}: подстановки`);
        if (c !== 'en' && s === d.en[k] && !SAME_AS_EN[k]?.includes(c)) bad.push(`${c} ${k}: как в английском «${s}»`);
        if (LATIN.includes(c) && CYR.test(s)) bad.push(`${c} ${k}: кириллица`);
      }
    }
    assert.deepStrictEqual(bad, []);
    return `ключей ${keys.length}`;
  }],
  ['все ключи из кода и разметки есть в переводах; в js/game и js/art нет зашитого русского', async () => {
    const d = await dicts();
    const bad = [];
    const check = (k, where) => { if (!(k in d.en)) bad.push(`${where}: нет ключа ${k}`); };
    for (const dir of ['js/game', 'js/art']) {
      for (const f of fs.readdirSync(path.join(ROOT, dir))) {
        // комментарии не в счёт
        const code = fs.readFileSync(path.join(ROOT, dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"])\/\/.*$/gm, '$1');
        for (const m of code.matchAll(/\bt\('([\w.]+)'[,)]/g)) check(m[1], f);
        for (const m of code.matchAll(/(['"`])(?:(?!\1)[^\\\n]|\\.)*\1/g)) if (CYR.test(m[0]) && !m[0].startsWith("'Ab1")) /* проба загрузки шрифта */ bad.push(`${f}: ${m[0]}`);
      }
    }
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    for (const m of html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)) check(m[1], 'index.html');
    // весь русский текст разметки помечен для перевода
    const body = html.slice(html.indexOf('<div id="ui">')).replace(/<!--[\s\S]*?-->/g, '');
    for (const m of body.matchAll(/<(\w+)([^>]*)>([^<]*[\u0400-\u04FF][^<]*)</g)) if (!/data-i18n=|id="(home-level|hud-weapon-name|boss-name|win-title|lose-tip)"/.test(m[2])) bad.push('index.html без data-i18n: ' + m[3].trim());
    for (const m of body.matchAll(/<\w+[^>]*aria-label="[^"]*[\u0400-\u04FF][^"]*"[^>]*>/g)) if (!m[0].includes('data-i18n-aria')) bad.push('index.html без data-i18n-aria: ' + m[0]);
    assert.deepStrictEqual(bad, []);
  }],
  ['подстановки заполняются на каждом языке, по-турецки % перед числом', async ({ open }) => {
    const { page } = await open();
    const bad = await page.evaluate(async () => {
      const i = await import('./js/i18n/index.js');
      const en = (await import('./js/i18n/en.js')).default;
      const bad = [];
      for (const { code } of i.LANGS) {
        i.setLang(code);
        for (const [key, src] of Object.entries(en)) {
          const vars = Object.fromEntries((src.match(/\w+(?=\})/g) || []).map((n) => [n, '+7']));
          const s = i.t(key, vars);
          if (/[{}]/.test(s)) bad.push(`${code} ${key}: ${s}`);
        }
      }
      i.setLang('tr');
      return { bad, xp: i.t('gate.xp', { v: '+8' }), dmg: i.t('gate.dmg', { v: '+20' }) };
    });
    assert.deepStrictEqual(bad, { bad: [], xp: '+8 XP', dmg: '+%20 HASAR' });
  }],
  ['язык по умолчанию — язык телефона, незнакомый — английский', async ({ open }) => {
    const out = {};
    for (const [locale, want] of [['ru-RU', 'ru'], ['uk-UA', 'uk'], ['pt-PT', 'pt'], ['de-AT', 'de'], ['tr-TR', 'tr'], ['ja-JP', 'en']]) {
      const { page, close } = await open({ ctx: { locale } });
      out[locale] = await page.evaluate(() => document.documentElement.lang);
      await close(); // открытые страницы продолжают рисовать и тормозят следующие
      assert.strictEqual(out[locale], want, locale);
    }
    const { page } = await open();
    assert.strictEqual(await page.evaluate(() => import('./js/i18n/index.js').then((m) => m.detect(['ja', 'pl-PL', 'de']))), 'pl');
  }],
  ['выбор языка: кнопка на главном, сохраняется после перезагрузки, старые сохранения целы', async ({ open }) => {
    const old = { coins: 77, unlocked: 3, stars: [3, 2, 0, 0, 0, 0], upgrades: { damage: 1, health: 0, rate: 0, magnet: 0 }, music: false, sound: true };
    const { page } = await open({ save: old, ctx: { locale: 'de-DE' } });
    const kept = await page.evaluate(() => __game.save());
    assert(kept.runSeed > 0);
    assert.deepStrictEqual({ ...kept, lang: undefined, runSeed: undefined }, { ...old, lang: undefined, seen: [], runSeed: undefined });
    assert.strictEqual(kept.lang, '');
    await page.click('#btn-lang');
    assert.strictEqual(await page.locator('#lang-list button.lang-item').count(), 10);
    assert.strictEqual(await page.locator('.lang-item.current').getAttribute('data-lang'), 'de');
    await page.click('.lang-item[data-lang=fr]');
    assert.strictEqual(await page.locator('.lang-item.current').getAttribute('data-lang'), 'fr');
    await page.click('#btn-lang-back');
    assert.strictEqual(await page.evaluate(() => __game.state().screen), 'home');
    assert.strictEqual(await page.textContent('#home-level'), 'Niveau 3');
    await page.reload();
    await page.waitForFunction(() => window.__game?.state().screen === 'home');
    assert.strictEqual(await page.textContent('#home-level'), 'Niveau 3');
    assert.strictEqual(await page.evaluate(() => __game.save().lang), 'fr');
    const junk = await open({ save: { ...old, lang: 'xx' }, ctx: { locale: 'es-ES' } });
    assert.strictEqual(await junk.page.evaluate(() => document.documentElement.lang), 'es');
  }],
  ['смена языка на лету: разметка, магазин, уровни, щит героя и надписи ворот', async ({ open }) => {
    const { page } = await open();
    const d = await dicts();
    const read = () => page.evaluate(async () => {
      const click = (id) => document.getElementById(id).click();
      const text = (s) => document.querySelector(s).textContent.trim();
      const { buildLevel } = await import('./js/game/level.js');
      const out = { level: text('#home-level'), play: text('#btn-play'), aria: document.getElementById('btn-pause').getAttribute('aria-label') };
      click('btn-shop'); out.shop = text('.shop-item .shop-name'); click('btn-shop-back');
      click('btn-levels'); out.theme = text('.level-card .level-name'); click('btn-levels-back');
      __game.start(1); out.weapon = text('#hud-weapon-name');
      out.gate = buildLevel(1).items.filter((i) => i.kind === 'gate').map((i) => i.label).find((l) => /[^\d+%x♥ −-]/.test(l));
      __game.setPaused(true); click('btn-pause-home');
      return out;
    });
    for (const c of ['ru', 'tr', 'en', 'ru']) {
      await setLang(page, c);
      const r = await read();
      const x = d[c];
      assert.deepStrictEqual([r.level, r.play, r.aria, r.shop, r.theme, r.weapon],
        [x['ui.level'].replace('{n}', 1), x['ui.play'], x['ui.pause'], x['shop.damage'], x['theme.meadow'], x['weapon.stone']], c + ' ' + JSON.stringify(r));
      const word = (s) => s.replace(/\{v\}%?|x2/g, '').trim();
      assert(['gate.xp', 'gate.dmg', 'gate.rate', 'gate.x2'].some((k) => r.gate.includes(word(x[k]))), c + ' ворота ' + r.gate);
    }
  }],
  ['смена языков не копит текстуры (10 языков × 6 уровней), щиты развилок ограничены', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const { setLang, LANGS } = await import('./js/i18n/index.js');
      const world = await import('./js/game/world.js');
      const frame = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const home = () => { __game.setPaused(true); document.getElementById('btn-pause-home').click(); };
      const pass = async (code) => {
        setLang(code);
        for (let n = 1; n <= 6; n++) { __game.start(n); await frame(); home(); }
        __game.start(1); await frame(); home(); await frame();
        return __game.renderInfo().textures;
      };
      const base = await pass('ru');
      const after = [];
      for (const { code } of LANGS) after.push(await pass(code));
      const back = await pass('ru');
      // щиты: много разных подряд, потом снова самый первый
      const sign = (i) => world.acquire(`sign:bow:${i}:false`, () => world.Art.createForkSign({ weaponId: 'bow', zombies: i, width: 4.2 }));
      const before = __game.renderInfo().textures;
      for (let i = 100; i < 160; i++) { const h = sign(i); world.upload(h); world.release(h); }
      const signs = __game.renderInfo().textures - before;
      const again = sign(100);
      let size = 0;
      again.group.traverse((o) => { if (o.material?.map) size = o.material.map.image.width; });
      world.release(again);
      return { base, after, back, signs, size };
    });
    assert(r.back <= r.base + 3 && Math.max(...r.after) <= r.base + 3, JSON.stringify(r));
    assert(r.signs <= 12, 'щитов в памяти ' + r.signs);
    assert.strictEqual(r.size, 512);
    return `текстур ${r.base} -> ${r.back}, максимум ${Math.max(...r.after)}, щитов +${r.signs}`;
  }],
  ['смена языка на паузе и после забега: ворота на дороге перерисованы, игра идёт дальше', async ({ open }) => {
    const { page } = await open();
    const r = await page.evaluate(async () => {
      const { setLang } = await import('./js/i18n/index.js');
      const { buildLevel } = await import('./js/game/level.js');
      const frame = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      __game.manual(true);
      __game.start(1);
      const first = buildLevel(1).items.find((i) => i.kind === 'gate').d;
      for (let i = 0; i < 60 * (first - 8) / 8.2; i++) __game.step(1 / 60);
      await frame();
      const count = [__game.renderInfo().textures];
      __game.setPaused(true);
      for (const c of ['de', 'tr', 'pl', 'ru']) { setLang(c); await frame(); count.push(__game.renderInfo().textures); }
      __game.setPaused(false);
      for (let i = 0; i < 240; i++) __game.step(1 / 60);
      setLang('en'); await frame();
      return { count, screen: __game.state().screen };
    });
    assert(Math.max(...r.count) <= r.count[0] + 3, JSON.stringify(r));
    assert.strictEqual(r.screen, 'game');
  }],
  ...[[320, 568], [402, 874]].map(([width, height]) => [`на всех экранах всех языков ничего не вылезает и не наезжает (${width}×${height})`, async ({ open }) => {
    const { page } = await open({ init: STILL, ctx: { viewport: { width, height } } });
    const bad = [];
    for (const code of CODES) {
      await setLang(page, code);
      const src = `(${layout.toString().replace('CYRILLIC_BANNED', String(LATIN.includes(code)))})`;
      for (const name of ['home', 'levels', 'shop', 'lang', 'game', 'pause', 'win', 'lose', 'nick', 'settings', 'banned', 'confirm', 'gift']) {
        const res = await page.evaluate(`${src}(${JSON.stringify({ name, code })})`);
        for (const b of res) bad.push(`${code} ${name}: ${b}`);
      }
      for (const b of await page.evaluate(toasts)) bad.push(`${code} ${b}`);
      await page.evaluate(() => { __game.setPaused(true); document.getElementById('btn-pause-home').click(); });
    }
    assert.deepStrictEqual(bad, []);
  }]),
];
