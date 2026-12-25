// Three.js: сцена, камера, окружение, пулы моделей и отрисовка состояния забега.
import * as THREE from 'three';
import * as Art from '../art/index.js';
import { createQuality } from './quality.js';
import { uncache } from '../art/util.js';
import { WEAPONS } from './config.js';

export { Art };

let renderer, scene, camera, env = null, envKey = '', particles = null, hero = null;
let ownLights = null;
const pools = new Map();
const live = new Set();
const tmp = new THREE.Vector3();
let quality = null, ratio = 1, lastEra = -1, lastWeapon = '';
const warmed = new WeakSet();
const SIGN_LIMIT = 12; // разных щитов развилок в памяти

export function init(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  quality = createQuality(Math.min(2, devicePixelRatio || 1));
  ratio = quality.ratio;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(65, 1, 0.3, 260);
  particles = Art.createParticles(scene);
  hero = Art.createHero();
  scene.add(hero.group);
  resize();
  addEventListener('resize', resize);
  // поворот, панели Safari, клавиатура: следим за настоящим размером холста
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  Art.warmup?.(renderer); // все шейдеры и общие модели - ещё под экраном загрузки
}

export function resize() {
  const el = renderer.domElement;
  const w = el.clientWidth || innerWidth || 390, h = el.clientHeight || innerHeight || 844;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // чтобы вся дорога помещалась и на узком экране
  const tanV = Math.max(Math.tan(THREE.MathUtils.degToRad(27)), 0.31 / camera.aspect);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanV));
  camera.updateProjectionMatrix();
}

// Подстраивает разрешение под скорость устройства. active=false - меню, пауза, старт уровня.
export function watchFps(dt, active) {
  const changed = active ? quality.frame(dt) : quality.reset();
  if (changed) { ratio = quality.ratio; resize(); }
}

const root = (h) => h.group || h;

function create(key, make) {
  const h = make();
  const o = root(h);
  o.userData.poolKey = key;
  o.userData.baseScale = o.scale.clone();
  // ворота без reset() нельзя показать второй раз - после освобождения уничтожаются
  o.userData.once = key.startsWith('gate:') && typeof h.reset !== 'function';
  return h;
}
function listFor(key) {
  let list = pools.get(key);
  if (!list) pools.set(key, list = []);
  return list;
}
export function acquire(key, make) {
  const list = listFor(key);
  if (key.startsWith('sign:')) { pools.delete(key); pools.set(key, list); } // свежие - в конце очереди
  const h = list.pop() || create(key, make);
  const o = root(h);
  o.visible = true;
  o.scale.copy(o.userData.baseScale);
  o.rotation.set(0, 0, 0);
  h.reset?.();
  scene.add(o);
  live.add(h);
  return h;
}
// Заранее держать в пуле не меньше n моделей.
export function reserve(key, make, n) {
  const list = listFor(key);
  while (list.length < n) list.push(create(key, make));
}
export function release(h) {
  if (!h || !live.delete(h)) return;
  const o = root(h);
  scene.remove(o);
  if (o.userData.once) { disposePanels(h); return; }
  pools.get(o.userData.poolKey).push(h);
  if (o.userData.poolKey.startsWith('sign:')) trimSigns();
}
// геометрии общие (из кэша арта) - освобождаем только собственный материал панели ворот
function disposePanels(h) {
  root(h).traverse((c) => { if (c.material?.transparent && c.material.map) c.material.dispose(); });
}
// Смена языка: ворота из пула и их надписи. Ворота на дороге сначала освободить.
export function dropGates() {
  for (const [key, list] of pools) {
    if (!key.startsWith('gate:')) continue;
    list.forEach(disposePanels);
    pools.delete(key);
  }
  Art.dropTexts();
}
// Щиты с разным оружием и числом зомби копятся без конца: давно не нужные уничтожаются.
function trimSigns() {
  const keys = [...pools.keys()].filter((k) => k.startsWith('sign:'));
  if (keys.length <= SIGN_LIMIT) return;
  const busy = new Set([...live].map((h) => root(h).userData.poolKey));
  let extra = keys.length - SIGN_LIMIT;
  for (const key of keys) {
    if (extra <= 0) break;
    if (busy.has(key)) continue;
    for (const h of pools.get(key)) {
      root(h).traverse((c) => {
        const tex = c.material?.map;
        if (!tex) return;
        c.material.dispose();
        tex.dispose();
        tex.image.width = tex.image.height = 1; // память холста - сразу
      });
    }
    // щит и его материал лежат в кэше арта под этими же параметрами
    const [, weapon, zombies, danger] = key.split(':');
    uncache(`fork${weapon}|${zombies}|${danger}`);
    Art.forgetText(`fork${weapon}|${zombies}|${danger}`); // и запись о перерисовке под шрифт
    uncache(`fm${weapon}|${zombies}|${danger}`);
    pools.delete(key);
    extra--;
  }
}
export function releaseAll() { for (const h of [...live]) release(h); }

// Текстуры модели сразу в видеопамять.
export function upload(h) {
  root(h).traverse((o) => { if (o.material?.map) renderer.initTexture(o.material.map); });
}

// Прогрев перед уровнем: один невидимый игроку кадр со всеми новыми моделями,
// чтобы шейдеры, текстуры и геометрии не создавались посреди забега.
// Вызывать до render(): тот же тик перерисует кадр, на экран прогрев не попадает.
export function warm() {
  const added = [], hidden = [], bosses = [];
  for (const list of pools.values()) {
    for (const h of list) {
      if (warmed.has(h)) continue;
      warmed.add(h);
      scene.add(root(h));
      added.push(h);
      if (h.hit && root(h).userData.poolKey.startsWith('boss:')) { h.hit(); h.update(0, {}); bosses.push(h); }
    }
  }
  scene.traverse((o) => {
    const empty = o.isInstancedMesh && o.count === 0;
    if (!o.visible || o.frustumCulled || empty) hidden.push(o, o.visible, o.frustumCulled, empty);
    o.visible = true;
    o.frustumCulled = false;
    if (empty) o.count = 1;
  });
  renderer.render(scene, camera);
  for (let i = 0; i < hidden.length; i += 4) {
    const o = hidden[i];
    o.visible = hidden[i + 1];
    o.frustumCulled = hidden[i + 2];
    if (hidden[i + 3]) o.count = 0;
  }
  for (const h of added) if (!live.has(h)) scene.remove(root(h));
  for (const h of bosses) h.update(1, { state: 'idle' });
}

function disposeEnv() {
  if (!env) return;
  scene.remove(env.group);
  for (const l of env.lights || []) if (l.parent === scene) scene.remove(l);
  if (env.dispose) env.dispose();
  else {
    env.group.traverse((o) => {
      if (o.isInstancedMesh) { o.dispose(); return; }
      o.geometry?.dispose();
      // у дороги, земли и арены свои материалы и копии текстур
      if ((o.isMesh || o.isPoints) && o.material?.map) { o.material.map.dispose(); o.material.dispose(); }
    });
  }
  env = null; envKey = '';
}

// fog - [near, far] для уровня с туманом, иначе обычный туман темы
export function setEnvironment(theme, length, fog) {
  const k = theme + ':' + length + ':' + (fog || '');
  if (k === envKey) return;
  disposeEnv();
  env = Art.buildEnvironment(theme, length);
  envKey = k;
  scene.add(env.group);
  const sky = env.sky;
  scene.background = sky && (sky.isColor || sky.isTexture) ? sky : new THREE.Color(sky ?? 0x8fd3ff);
  const f = env.fog;
  scene.fog = !f ? null : (f.isFog || f.isFogExp2) ? f : new THREE.Fog(f.color ?? sky, f.near ?? 45, f.far ?? 120);
  if (fog && scene.fog) { scene.fog.near = fog[0]; scene.fog.far = fog[1]; }
  let hasLight = false;
  env.group.traverse((o) => { if (o.isLight) hasLight = true; });
  for (const l of env.lights || []) { if (!l.parent) scene.add(l); hasLight = true; }
  if (!hasLight && !ownLights) {
    ownLights = new THREE.Group();
    const dir = new THREE.DirectionalLight(0xffffff, 1.6);
    dir.position.set(4, 10, 6);
    ownLights.add(new THREE.HemisphereLight(0xffffff, 0x667788, 1.6), dir);
    scene.add(ownLights);
  } else if (hasLight && ownLights) { scene.remove(ownLights); ownLights = null; }
}

export function resetHero() { lastEra = -1; lastWeapon = ''; hero.group.visible = true; }

export function burst(x, y, d, color, count = 10, speed = 5, size = 0.22) {
  particles.burst(tmp.set(x, y, -d), { color, count, speed, size });
}
export function confetti(x, y, d, count = 80) { particles.confetti(tmp.set(x, y, -d), count); }

export function project(x, y, d, out) {
  tmp.set(x, y, -d).project(camera);
  out.x = (tmp.x * 0.5 + 0.5) * (innerWidth || 390);
  out.y = (-tmp.y * 0.5 + 0.5) * (innerHeight || 844);
  return out;
}

const heroAnim = { run: 0, shoot: false, lean: 0, dance: false, dead: false };
const walkAnim = { walk: 0 };
const obstacleAnim = { up: 0, roll: 0 };
const bossAnim = { state: 'idle' };
let time = 0;
const shown = { x: 0, z: 0 };
export const view = () => ({ x: shown.x, z: shown.z, cameraZ: camera.position.z });

// между прошлым и текущим шагом логики; у только что появившихся прошлого нет
const mix = (prev, cur, k) => (prev === undefined ? cur : prev + (cur - prev) * k);

// Перенос состояния забега в объекты сцены. dt - реальное время кадра,
// k - доля пути от прошлого шага логики к текущему (0..1).
export function render(run, dt, preview, k = 1) {
  time += dt;
  if (run) {
    const rx = mix(run.px, run.x, k), hz = -mix(run.pd, run.d, k);
    shown.x = rx; shown.z = hz;
    if (run.era !== lastEra) { lastEra = run.era; hero.setEra(run.era); lastWeapon = ''; }
    if (run.weapon !== lastWeapon) { lastWeapon = run.weapon; hero.setWeapon(run.weapon); }
    hero.group.position.set(rx, 0, hz);
    hero.group.rotation.y = preview ? Math.PI + Math.sin(time * 0.6) * 0.35 : Math.PI;
    heroAnim.run = preview || run.phase !== 'run' || run.over ? 0 : 1;
    heroAnim.shoot = !preview && !run.over;
    heroAnim.lean = Math.max(-1, Math.min(1, run.vx / 9));
    heroAnim.dance = run.over === 'win';
    heroAnim.dead = run.over === 'lose';
    const adt = dt * (run.slow > 0 ? 0.3 : 1);
    hero.update(adt, heroAnim);

    for (const z of run.zombies) {
      z.h.group.position.set(mix(z.px, z.x, k), 0, -mix(z.pd, z.d, k));
      walkAnim.walk = z.awake ? 1 : 0;
      z.h.update(adt, walkAnim);
    }
    for (const o of run.orbs) { o.h.group.position.set(mix(o.px, o.x, k), 0, -mix(o.pd, o.d, k)); o.h.update(adt); }
    for (const o of run.obstacles) {
      o.h.group.position.set(mix(o.px, o.x, k), 0, -mix(o.pd, o.cur, k));
      obstacleAnim.up = o.up; obstacleAnim.roll = o.roll;
      o.h.update(adt, obstacleAnim);
    }
    for (const g of run.gates) g.h.update?.(adt);
    for (const w of run.pickups) w.h.update?.(adt);
    for (const p of run.shots) {
      const o = root(p.h);
      o.position.set(mix(p.px, p.x, k), mix(p.py, p.y, k), -mix(p.pd, p.d, k));
      // мина и бумеранг крутятся сами - их не разворачиваем
      if (p.id !== 'mortar' && p.id !== 'boomerang') o.rotation.y = Math.PI - Math.atan2(p.vx, p.speed);
    }
    for (const f of run.fx) {
      f.h.group.position.set(f.x, 0, -f.d);
      f.h.update(adt, Math.min(1, f.t / f.life));
    }
    if (run.beam) {
      // луч всегда выходит из героя, даже между шагами логики
      run.beam.set(rx, hz - 0.9, rx, hz - WEAPONS.laser.range, 1);
      run.beam.update(adt);
    }
    const bolt = run.bolt;
    if (bolt.h) {
      bolt.points[0] = rx; bolt.points[2] = hz - 0.9;
      bolt.h.set(bolt.points, bolt.count);
      bolt.h.update(adt, Math.min(1, bolt.t / bolt.life));
    }
    for (const zn of run.zones) {
      if (!zn.h) continue;
      zn.h.group.position.set(mix(zn.px, zn.x, k), 0.06, hz);
      zn.h.set(Math.min(1, mix(zn.pt, zn.t, k) / zn.warn));
    }
    const b = run.boss;
    if (b) {
      b.h.group.position.set(mix(b.px, b.x, k), 0, -b.d);
      bossAnim.state = b.anim;
      b.h.update(adt, bossAnim);
    }
    env?.update?.(adt, hz);

    const s = run.shake;
    const sx = s > 0 ? (Math.random() - 0.5) * s : 0, sy = s > 0 ? (Math.random() - 0.5) * s : 0;
    if (preview) {
      camera.position.set(Math.sin(time * 0.25) * 1.2, 2.7, hz - 7.5);
      camera.lookAt(0, 1.25, hz);
    } else {
      camera.position.set(rx * 0.28 + sx, 10 + sy, hz + 10.5);
      camera.lookAt(rx * 0.18 + sx, 0.5, hz - 9.5);
    }
  }
  particles.update(dt * (run?.slow > 0 ? 0.3 : 1));
  renderer.render(scene, camera);
}

export const info = () => renderer.info;
