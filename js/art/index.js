// Единая точка входа арта (см. docs/SPEC.md, «Контракт арта»).
export * from './meta.js';
export { createHero } from './hero.js';
export { createZombie } from './zombie.js';
export { createBoss } from './boss.js';
export { createWeapon, createWeaponPickup, createProjectile } from './weapons.js';
export { createOrb, createGate, createForkSign, createBarrier, createDangerZone } from './items.js';
export { buildEnvironment } from './env.js';
export { createParticles } from './particles.js';
export { drawIcon, iconSVG } from './icondata.js';
