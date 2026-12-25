// Сервис-воркер: сначала сеть (чтобы доходили обновления), запас из кэша для игры без интернета.
const CACHE = 'levelupper-v11';
const FILES = [
  './',
  './assets/app-icon-192.png',
  './assets/app-icon-512.png',
  './assets/app-icon-maskable-512.png',
  './assets/app-icon.svg',
  './assets/fonts/nunito-cyrillic-800-normal.woff2',
  './assets/fonts/nunito-cyrillic-900-normal.woff2',
  './assets/fonts/nunito-latin-800-normal.woff2',
  './assets/fonts/nunito-latin-ext-800-normal.woff2',
  './assets/fonts/nunito-latin-ext-900-normal.woff2',
  './assets/fonts/nunito-latin-900-normal.woff2',
  './assets/icons/back.svg',
  './assets/icons/coin.svg',
  './assets/icons/globe.svg',
  './assets/icons/crown.svg',
  './assets/icons/damage.svg',
  './assets/icons/hand.svg',
  './assets/icons/health.svg',
  './assets/icons/home.svg',
  './assets/icons/levels.svg',
  './assets/icons/lock.svg',
  './assets/icons/magnet.svg',
  './assets/icons/music.svg',
  './assets/icons/next.svg',
  './assets/icons/pause.svg',
  './assets/icons/play.svg',
  './assets/icons/rate.svg',
  './assets/icons/retry.svg',
  './assets/icons/shop.svg',
  './assets/icons/skull.svg',
  './assets/icons/sound.svg',
  './assets/icons/star-off.svg',
  './assets/icons/star.svg',
  './assets/icons/weapon-bow.svg',
  './assets/icons/weapon-crossbow.svg',
  './assets/icons/weapon-boomerang.svg',
  './assets/icons/weapon-shotgun.svg',
  './assets/icons/weapon-freezer.svg',
  './assets/icons/weapon-lightning.svg',
  './assets/icons/weapon-mortar.svg',
  './assets/icons/weapon-laser.svg',
  './assets/icons/weapon-spear.svg',
  './assets/icons/weapon-stone.svg',
  './assets/icons/xp.svg',
  './assets/icons/zombie.svg',
  './assets/icons/user.svg',
  './css/page.css',
  './css/style.css',
  './delete.html',
  './index.html',
  './js/art/boss.js',
  './js/art/env.js',
  './js/art/hero.js',
  './js/art/icondata.js',
  './js/art/index.js',
  './js/art/items.js',
  './js/art/meta.js',
  './js/art/particles.js',
  './js/art/util.js',
  './js/art/weapons.js',
  './js/art/zombie.js',
  './js/game/audio.js',
  './js/game/boss.js',
  './js/game/combat.js',
  './js/game/endless.js',
  './js/game/debug.js',
  './js/game/weapons.js',
  './js/game/config.js',
  './js/game/fps.js',
  './js/game/game.js',
  './js/game/input.js',
  './js/game/level.js',
  './js/game/main.js',
  './js/game/obstacles.js',
  './js/game/player.js',
  './js/game/quality.js',
  './js/game/risk.js',
  './js/game/rng.js',
  './js/game/save.js',
  './js/game/ui.js',
  './js/game/world.js',
  './js/i18n/de.js',
  './js/i18n/en.js',
  './js/i18n/es.js',
  './js/i18n/fr.js',
  './js/i18n/index.js',
  './js/i18n/it.js',
  './js/i18n/pl.js',
  './js/i18n/pt.js',
  './js/i18n/ru.js',
  './js/i18n/tr.js',
  './js/i18n/uk.js',
  './js/net/device.js',
  './js/net/account.js',
  './js/net/auth.js',
  './js/net/http.js',
  './js/net/store.js',
  './js/game/nick.js',
  './js/game/profile.js',
  './js/pages/legal.js',
  './js/version.js',
  './manifest.webmanifest',
  './privacy.html',
  './vendor/addons/geometries/RoundedBoxGeometry.js',
  './vendor/addons/utils/BufferGeometryUtils.js',
  './vendor/three.module.min.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // по одному: отсутствующий файл не ломает установку
    await Promise.all(FILES.map((url) =>
      fetch(url, { cache: 'reload' })
        .then((res) => (res.ok ? cache.put(url, res) : null))
        .catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('levelupper-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // админка - отдельное приложение: в кэш игры не попадает
  // и без косой черты тоже: сервер отвечает переходом 301, а такой ответ отсюда отдать нельзя
  const path = new URL(req.url).pathname;
  const admin = new URL('./admin', self.location.href).pathname;
  if (path === admin || path.startsWith(admin + '/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    try {
      // no-cache: проверять свежесть у сервера, а не брать из HTTP-кэша
      const res = await fetch(req.url, { cache: 'no-cache', signal: ctrl.signal });
      if (res.ok) cache.put(req, res.clone()).catch(() => {});
      else if (res.status >= 500) return (await cache.match(req, { ignoreSearch: true })) || res;
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true })
        || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
      if (hit) return hit;
      return fetch(req);
    } finally {
      clearTimeout(timer);
    }
  })());
});
