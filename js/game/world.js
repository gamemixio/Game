// Three.js: сцена, камера, окружение, пулы моделей и отрисовка состояния забега.
import * as THREE from 'three';
import * as Art from '../art/index.js';

export { Art };

let renderer, scene, camera, env = null, envKey = '', particles = null, hero = null;
let ownLights = null;
const pools = new Map();
const live = new Set();
const tmp = new THREE.Vector3();
let maxRatio = 2, ratio = 1, fpsT = 0, fpsN = 0, lastEra = -1, lastWeapon = '';

export function init(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  maxRatio = Math.min(2, devicePixelRatio || 1);
  ratio = maxRatio;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(65, 1, 0.3, 260);
  particles = Art.createParticles(scene);
  hero = Art.createHero();
  scene.add(hero.group);
  resize();
  addEventListener('resize', resize);
}

export function resize() {
  const w = innerWidth || 390, h = innerHeight || 844;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // чтобы вся дорога помещалась и на узком экране
  const tanV = Math.max(Math.tan(THREE.MathUtils.degToRad(27)), 0.31 / camera.aspect);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanV));
  camera.updateProjectionMatrix();
}

// Снижает разрешение, если кадров мало.
export function watchFps(dt) {
  if (dt > 0.5) return;
  fpsT += dt; fpsN++;
  if (fpsT < 2.5) return;
  const fps = fpsN / fpsT;
  fpsT = 0; fpsN = 0;
  if (fps < 45 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.25); resize(); }
}

const root = (h) => h.group || h;

export function acquire(key, make) {
  let list = pools.get(key);
  if (!list) pools.set(key, list = []);
  let h = list.pop();
  if (!h) {
    h = make();
    const o = root(h);
    o.userData.poolKey = key;
    o.userData.baseScale = o.scale.clone();
  }
  const o = root(h);
  o.visible = true;
  o.scale.copy(o.userData.baseScale);
  o.rotation.set(0, 0, 0);
  scene.add(o);
  live.add(h);
  return h;
}
// Модель без пула (ворота, боссы): при освобождении уничтожается.
export function spawnOnce(make) {
  const h = make();
  root(h).userData.once = true;
  scene.add(root(h));
  live.add(h);
  return h;
}
export function release(h) {
  if (!h || !live.delete(h)) return;
  const o = root(h);
  scene.remove(o);
  if (!o.userData.once) { pools.get(o.userData.poolKey).push(h); return; }
  // геометрии, общие с кэшем арта, three.js при повторном использовании загрузит заново
  o.traverse((c) => {
    c.geometry?.dispose();
    if (c.material?.transparent && c.material.map) c.material.dispose();
  });
}
export function releaseAll() { for (const h of [...live]) release(h); }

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

export function setEnvironment(theme, length) {
  const k = theme + ':' + length;
  if (k === envKey) return;
  disposeEnv();
  env = Art.buildEnvironment(theme, length);
  envKey = k;
  scene.add(env.group);
  const sky = env.sky;
  scene.background = sky && (sky.isColor || sky.isTexture) ? sky : new THREE.Color(sky ?? 0x8fd3ff);
  const f = env.fog;
  scene.fog = !f ? null : (f.isFog || f.isFogExp2) ? f : new THREE.Fog(f.color ?? sky, f.near ?? 45, f.far ?? 120);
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
const bossAnim = { state: 'idle' };
let time = 0;

// Перенос состояния забега в объекты сцены (dt - реальное время кадра).
export function render(run, dt, preview) {
  time += dt;
  if (run) {
    const hz = -run.d;
    if (run.era !== lastEra) { lastEra = run.era; hero.setEra(run.era); lastWeapon = ''; }
    if (run.weapon !== lastWeapon) { lastWeapon = run.weapon; hero.setWeapon(run.weapon); }
    hero.group.position.set(run.x, 0, hz);
    hero.group.rotation.y = preview ? Math.PI + Math.sin(time * 0.6) * 0.35 : Math.PI;
    heroAnim.run = preview || run.phase !== 'run' || run.over ? 0 : 1;
    heroAnim.shoot = !preview && !run.over;
    heroAnim.lean = Math.max(-1, Math.min(1, run.vx / 9));
    heroAnim.dance = run.over === 'win';
    heroAnim.dead = run.over === 'lose';
    const adt = dt * (run.slow > 0 ? 0.3 : 1);
    hero.update(adt, heroAnim);

    for (const z of run.zombies) {
      z.h.group.position.set(z.x, 0, -z.d);
      walkAnim.walk = z.awake ? 1 : 0;
      z.h.update(adt, walkAnim);
    }
    for (const o of run.orbs) { o.h.group.position.set(o.x, 0, -o.d); o.h.update(adt); }
    for (const g of run.gates) g.h.update?.(adt);
    for (const w of run.pickups) w.h.update?.(adt);
    for (const p of run.shots) {
      const o = root(p.h);
      o.position.set(p.x, p.y, -p.d);
      o.rotation.y = Math.PI - Math.atan2(p.vx, p.speed);
    }
    for (const zn of run.zones) {
      if (!zn.h) continue;
      zn.h.group.position.set(zn.x, 0.06, hz);
      zn.h.set(Math.min(1, zn.t / zn.warn));
    }
    const b = run.boss;
    if (b) {
      b.h.group.position.set(b.x, 0, -b.d);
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
      camera.position.set(run.x * 0.28 + sx, 10 + sy, hz + 10.5);
      camera.lookAt(run.x * 0.18 + sx, 0.5, hz - 9.5);
    }
  }
  particles.update(dt * (run?.slow > 0 ? 0.3 : 1));
  renderer.render(scene, camera);
}

export const info = () => renderer.info;
