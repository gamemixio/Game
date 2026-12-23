// Единая точка входа арта (см. docs/SPEC.md, «Контракт арта»).
export * from './meta.js';
export { createHero } from './hero.js';
export { createZombie } from './zombie.js';
export { createBoss } from './boss.js';
export { createWeapon, createWeaponPickup, createProjectile, createBeam, createBolt, createFire, createBlast } from './weapons.js';
export { createOrb, createGate, createForkSign, createBarrier, createDangerZone, createObstacle, dropTexts, forgetText } from './items.js';
export { buildEnvironment } from './env.js';
export { createParticles } from './particles.js';
export { drawIcon, iconSVG } from './icondata.js';

// ---------- прогрев ----------
import * as THREE from 'three';
import { createHero } from './hero.js';
import { createZombie, zombieGeometries } from './zombie.js';
import { createBoss } from './boss.js';
import { createWeaponPickup, createProjectile, createBeam, createBolt, createFire, createBlast } from './weapons.js';
import { createOrb, createGate, createForkSign, createBarrier, createDangerZone, createObstacle } from './items.js';
import { buildEnvironment } from './env.js';
import { createParticles } from './particles.js';
import { flash, addMesh } from './util.js';
import { WEAPON_IDS, THEMES } from './meta.js';

let warm = null; // сцена хранится, чтобы three.js не выбросил скомпилированные шейдеры
// Один раз строит модели, компилирует все шейдеры и загружает буферы в видеокарту, чтобы
// первое появление предмета в забеге не давало рывка. Вызывать под экраном загрузки
// (рисует один кадр на canvas): warmup(renderer).
export function warmup(renderer) {
  if (warm) return;
  const scene = warm = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#888888', 1.5), new THREE.DirectionalLight('#ffffff', 1.5));
  scene.fog = new THREE.Fog('#ffffff', 32, 92);
  const add = h => { scene.add(h.group || h); return h; };
  for (let e = 0; e < 4; e++) add(createHero()).setEra(e);
  zombieGeometries().forEach(g => addMesh(scene, g));
  for (const k of ['normal', 'fast', 'tank']) add(createZombie(k));
  WEAPON_IDS.forEach(id => { add(createWeaponPickup(id)); add(createProjectile(id)); });
  // эффекты оружия: все материалы должны скомпилироваться заранее
  add(createBeam()).set(0, 0, 0, -6, 1);
  add(createBolt()).set(new Float32Array([0, 1, 0, 1, 1, -3, -1, 1, -6]), 3);
  add(createFire(1.5)).update(0, 0.5);
  add(createBlast(2)).update(0, 0.3);
  add(createZombie('normal')).setFrost(1);
  for (const t of ['xp', 'bad', 'coin', 'heart']) add(createOrb(t));
  add(createGate({ good: true, label: '+1', width: 4.3 })); add(createGate({ good: false, label: '-1', width: 4.3 }));
  // щиты развилок игра рисует без тумана — это отдельный шейдер
  add(createForkSign({ weaponId: 'stone', zombies: 0, width: 4.2 })).group.traverse(o => { if (o.material?.map) o.material.fog = false; });
  add(createForkSign({ weaponId: 'stone', zombies: 1, width: 4.2 }));
  add(createBarrier(9)); add(createDangerZone(2));
  for (const theme in THEMES) for (const type of ['spikes', 'barrel', 'wall']) add(createObstacle({ type, theme }));
  for (const t in THEMES) { add(createBoss(t)); add(createBoss(t, true)); }
  addMesh(scene, new THREE.PlaneGeometry(), flash()); // белая вспышка босса
  for (const t of ['snow', 'lava', 'space']) add(buildEnvironment(t, 40));
  const particles = createParticles(scene, 8);
  particles.burst({ x: 0, y: 1, z: 0 }, { count: 8 }); particles.update(0.01);
  scene.traverse(o => { o.frustumCulled = false; });
  const camera = new THREE.PerspectiveCamera(60, 0.5, 0.3, 260);
  camera.position.set(0, 10, 12); camera.lookAt(0, 0, -8);
  renderer.render(scene, camera);
}
