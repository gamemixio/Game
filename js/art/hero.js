// Герой: милая игрушка с крупной головой, 4 эпохи, анимация бега / стрельбы / танца / падения.
import * as THREE from 'three';
import { cached, merge, ball, rbox, box, cyl, cone, cap, torus, rock, toon, glow, outlineMat, addMesh, freeze, shadow } from './util.js';
import { createWeapon } from './weapons.js';

const HP = Math.PI / 2;
const SKIN = '#ffc9a0', EYE = '#241c3d', WHITE = '#ffffff';

const face = (brow) => [
  ball(0.085, WHITE, [-0.15, 0.04, 0.36], [1, 1.2, 0.55]), ball(0.085, WHITE, [0.15, 0.04, 0.36], [1, 1.2, 0.55]),
  ball(0.052, EYE, [-0.14, 0.03, 0.405], [1, 1.2, 0.6]), ball(0.052, EYE, [0.14, 0.03, 0.405], [1, 1.2, 0.6]),
  ball(0.018, WHITE, [-0.125, 0.06, 0.442]), ball(0.018, WHITE, [0.155, 0.06, 0.442]),
  rbox(0.13, 0.035, 0.05, 0.015, brow, [-0.15, 0.17, 0.385], [0, 0, 0.12]), rbox(0.13, 0.035, 0.05, 0.015, brow, [0.15, 0.17, 0.385], [0, 0, -0.12]),
  ball(0.05, '#ffae8a', [0, -0.06, 0.405], [1, 0.8, 0.9]),
  torus(0.075, 0.018, '#8a2f3d', [0, -0.11, 0.38], [0.25, 0, Math.PI], Math.PI),
  ball(0.055, '#ff8f8f', [-0.26, -0.08, 0.3], [1.1, 0.7, 0.45]), ball(0.055, '#ff8f8f', [0.26, -0.08, 0.3], [1.1, 0.7, 0.45]),
];
const head = () => [ball(0.4, SKIN, [0, 0, 0], [1.04, 0.96, 0.96], undefined, 22), ball(0.08, SKIN, [-0.41, -0.02, 0]), ball(0.08, SKIN, [0.41, -0.02, 0])];
const dome = (r, color, p, s, thetaLen = HP, rot) => { // полусфера (волосы, шлем, кепка)
  return cachedPart(`dome${r},${thetaLen}`, () => new THREE.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, thetaLen), color, p, rot, s);
};
import { part } from './util.js';
const cachedPart = (k, fn, color, p, rot, s) => part(cached(k, fn), color, p, rot, s);

// Каждая эпоха: части тела отдельно (локальные координаты суставов)
const ERAS = [
  { // Каменный век
    head: () => ({ solid: [...head(), ...face('#5a3318'),
      dome(0.425, '#7a421f', [0, 0.03, -0.02], [1.05, 1, 1], HP * 1.05, [-0.45, 0, 0]),
      ball(0.3, '#7a421f', [0, -0.06, -0.17], [1.2, 1, 0.95]),
      cone(0.13, 0.32, '#7a421f', [0, 0.48, 0], [0.1, 0, 0.1]), cone(0.1, 0.26, '#8d5027', [-0.15, 0.43, 0.04], [0.2, 0, 0.6]), cone(0.1, 0.26, '#8d5027', [0.16, 0.42, -0.02], [-0.1, 0, -0.7]),
      cap(0.035, 0.34, '#fff4dc', [0.02, 0.43, 0.02], [0, 0, 1.35]), ball(0.055, '#fff4dc', [-0.19, 0.4, 0.02]), ball(0.055, '#fff4dc', [0.22, 0.49, 0.02]),
    ] }),
    torso: () => ({ solid: [
      cap(0.25, 0.14, SKIN, [0, 0.27, 0]),
      cyl(0.235, 0.34, 0.48, '#e59a3c', [0, 0.19, 0], [0, 0, 0], 16),
      cap(0.075, 0.5, '#e59a3c', [0.03, 0.4, 0], [0, 0, 0.75], [1, 1, 3.4]),
      ball(0.06, '#8a4b1d', [0.13, 0.28, -0.265], [1.2, 1, 0.45]), ball(0.075, '#8a4b1d', [-0.12, 0.12, -0.29], [1, 1.2, 0.45]), ball(0.05, '#8a4b1d', [0.16, 0.08, -0.29], [1, 1, 0.45]),
      ball(0.055, '#8a4b1d', [-0.15, 0.3, 0.25], [1, 1, 0.45]), ball(0.06, '#8a4b1d', [0.1, 0.1, 0.3], [1.2, 1, 0.45]),
      ...[...Array(10)].map((_, i) => { const a = i / 10 * Math.PI * 2; return cone(0.085, 0.16, '#e59a3c', [Math.sin(a) * 0.27, -0.1, Math.cos(a) * 0.27], [Math.PI, 0, 0], 6); }),
    ] }),
    arm: () => ({ solid: [cap(0.085, 0.24, SKIN, [0, -0.17, 0]), ball(0.11, SKIN, [0, -0.36, 0]), cyl(0.1, 0.1, 0.07, '#8a4b1d', [0, -0.27, 0])] }),
    leg: () => ({ solid: [cap(0.1, 0.2, SKIN, [0, -0.17, 0]), rbox(0.23, 0.13, 0.32, 0.06, '#8a4b1d', [0, -0.4, 0.05]), cyl(0.115, 0.115, 0.08, '#e59a3c', [0, -0.29, 0])] }),
    back: null,
  },
  { // Рыцарь
    head: () => ({ solid: [...head(), ...face('#8a5a1f'),
      dome(0.445, '#d5def0', [0, 0.04, -0.01], [1.03, 1.02, 1.02], HP * 1.02, [-0.3, 0, 0]),
      cyl(0.425, 0.44, 0.34, '#d5def0', [0, -0.07, -0.13], [0, 0, 0], 18, [1.03, 1, 0.8]),
      torus(0.43, 0.035, '#ffcf3a', [0, 0.17, 0.0], [HP - 0.3, 0, 0]),
      rbox(0.06, 0.2, 0.08, 0.02, '#ffcf3a', [0, 0.36, 0.34], [-0.7, 0, 0]),
      ...[0, 1, 2, 3, 4].map(i => ball(0.13 - i * 0.012, i % 2 ? '#ff4b4b' : '#ff6a5c', [0, 0.55 - i * i * 0.022, -0.02 - i * 0.11], [0.75, 1, 1])),
      cyl(0.05, 0.07, 0.1, '#ffcf3a', [0, 0.47, 0]),
    ] }),
    torso: () => ({ solid: [
      cap(0.29, 0.13, '#c3cfe6', [0, 0.26, 0], undefined, [1, 1, 0.9]),
      cyl(0.27, 0.34, 0.24, '#3f6fe0', [0, 0.04, 0], [0, 0, 0], 16),
      torus(0.285, 0.04, '#8a5a2b', [0, 0.15, 0], [HP, 0, 0]), rbox(0.12, 0.1, 0.06, 0.02, '#ffcf3a', [0, 0.15, 0.3]),
      rbox(0.11, 0.2, 0.05, 0.02, '#ffcf3a', [0, 0.33, 0.255]), rbox(0.2, 0.08, 0.05, 0.02, '#ffcf3a', [0, 0.35, 0.257]),
      ball(0.15, '#d5def0', [-0.31, 0.42, 0], [1, 0.85, 1]), ball(0.15, '#d5def0', [0.31, 0.42, 0], [1, 0.85, 1]),
      ball(0.045, '#ffcf3a', [-0.34, 0.54, 0]), ball(0.045, '#ffcf3a', [0.34, 0.54, 0]),
    ] }),
    arm: () => ({ solid: [cap(0.09, 0.22, '#3f6fe0', [0, -0.15, 0]), cyl(0.12, 0.09, 0.14, '#d5def0', [0, -0.27, 0]), ball(0.11, '#c3cfe6', [0, -0.37, 0])] }),
    leg: () => ({ solid: [cap(0.105, 0.2, '#c3cfe6', [0, -0.17, 0]), ball(0.08, '#ffcf3a', [0, -0.2, 0.07], [1, 1, 0.7]), rbox(0.24, 0.16, 0.33, 0.07, '#8d9ab8', [0, -0.39, 0.05])] }),
    back: () => ({ solid: [ // плащ
      cyl(0.27, 0.46, 0.72, '#e8363f', [0, -0.3, -0.04], [0, 0, 0], 16, [1.05, 1, 0.3]),
      torus(0.45, 0.028, '#ffcf3a', [0, -0.65, -0.04], [HP, 0, 0], Math.PI * 2, [1.05, 0.3, 1]),
      rbox(0.2, 0.26, 0.04, 0.02, '#ffcf3a', [0, -0.24, -0.165], [0.08, 0, Math.PI / 4], [1, 0.75, 1]),
    ] }),
  },
  { // Современный герой
    head: () => ({ solid: [...head(), ...face('#5a3318'),
      ball(0.36, '#8a4a22', [0, -0.02, -0.11], [1.13, 1.02, 1]),
      dome(0.43, '#ff4b4b', [0, 0.08, -0.01], [1.04, 0.92, 1.02], HP * 0.92, [-0.22, 0, 0]),
      rbox(0.4, 0.05, 0.3, 0.025, '#d8303c', [0, 0.06, -0.48], [-0.12, 0, 0]), // козырёк назад
      torus(0.11, 0.022, '#ffffff', [0, 0.14, -0.4], [-0.1, 0, 0], Math.PI), ball(0.055, '#ffffff', [0, 0.47, -0.08], [1, 0.6, 1]),
      cone(0.09, 0.2, '#8a4a22', [-0.12, 0.2, 0.36], [1.2, 0, 1.9]), cone(0.08, 0.18, '#8a4a22', [0.02, 0.22, 0.38], [1.2, 0, 2.2]),
    ] }),
    torso: () => ({ solid: [
      cap(0.27, 0.14, '#ffffff', [0, 0.26, 0], undefined, [1, 1, 0.9]),
      cyl(0.285, 0.3, 0.36, '#5c8f3a', [0, 0.25, 0], [0, 0, 0], 16, [1.03, 1, 0.95]),
      box(0.1, 0.38, 0.02, '#ffffff', [0, 0.28, 0.284]),
      rbox(0.14, 0.13, 0.08, 0.03, '#476f2c', [-0.16, 0.16, 0.25]), rbox(0.14, 0.13, 0.08, 0.03, '#476f2c', [0.16, 0.16, 0.25]),
      cyl(0.3, 0.3, 0.1, '#3a3552', [0, 0.04, 0], [0, 0, 0], 16), rbox(0.1, 0.08, 0.05, 0.015, '#ffcf3a', [0, 0.04, 0.3]),
      cyl(0.29, 0.29, 0.14, '#3a63c8', [0, -0.06, 0], [0, 0, 0], 16),
    ] }),
    arm: () => ({ solid: [cap(0.1, 0.08, '#ffffff', [0, -0.08, 0]), cap(0.08, 0.16, SKIN, [0, -0.23, 0]), ball(0.11, '#3a3552', [0, -0.37, 0]), cyl(0.095, 0.095, 0.07, '#ffcf3a', [0, -0.28, 0])] }),
    leg: () => ({ solid: [cap(0.11, 0.2, '#3a63c8', [0, -0.16, 0]), rbox(0.24, 0.15, 0.34, 0.07, '#ff4b4b', [0, -0.39, 0.05]), rbox(0.25, 0.05, 0.36, 0.02, '#ffffff', [0, -0.445, 0.05])] }),
    back: () => ({ solid: [ // рюкзак
      rbox(0.44, 0.46, 0.22, 0.09, '#ff9f2e', [0, -0.13, -0.09]), rbox(0.3, 0.2, 0.08, 0.04, '#e07c14', [0, -0.22, -0.21]),
      cap(0.09, 0.32, '#3a63c8', [0, 0.14, -0.09], [0, 0, HP]), rbox(0.06, 0.06, 0.02, 0.01, '#ffffff', [0, -0.18, -0.256]),
    ] }),
  },
  { // Кибер-герой
    head: () => ({ solid: [...head(), ...face('#2b3a7a'),
      dome(0.445, '#f2f5ff', [0, 0.04, -0.02], [1.04, 1.02, 1.03], HP * 1.08, [-0.42, 0, 0]),
      ball(0.36, '#3b4274', [0, -0.05, -0.13], [1.14, 1, 1]),
      cyl(0.12, 0.12, 0.12, '#3b4274', [-0.44, -0.01, 0], [0, 0, HP]), cyl(0.12, 0.12, 0.12, '#3b4274', [0.44, -0.01, 0], [0, 0, HP]),
      cyl(0.015, 0.015, 0.3, '#c9d3e6', [0.46, 0.2, -0.03], [-0.3, 0, -0.15]),
    ], lit: [
      box(0.07, 0.05, 0.6, '#39e6ff', [0, 0.483, -0.07]), torus(0.2, 0.026, '#39e6ff', [0, 0.11, -0.455], [-0.1, 0, 0], Math.PI),
      torus(0.085, 0.022, '#39e6ff', [-0.505, -0.01, 0], [0, HP, 0]), torus(0.085, 0.022, '#39e6ff', [0.505, -0.01, 0], [0, HP, 0]),
      ball(0.05, '#ff4fd8', [0.51, 0.35, -0.08]), rbox(0.54, 0.05, 0.05, 0.02, '#39e6ff', [0, 0.23, 0.365]),
    ] }),
    torso: () => ({ solid: [
      cap(0.29, 0.13, '#f2f5ff', [0, 0.26, 0], undefined, [1, 1, 0.9]),
      cyl(0.27, 0.3, 0.24, '#3b4274', [0, 0.04, 0], [0, 0, 0], 16),
      ball(0.15, '#f2f5ff', [-0.32, 0.43, 0], [1.1, 0.75, 1.1]), ball(0.15, '#f2f5ff', [0.32, 0.43, 0], [1.1, 0.75, 1.1]),
    ], lit: [
      torus(0.29, 0.022, '#39e6ff', [0, 0.15, 0], [HP, 0, 0]), ball(0.085, '#39e6ff', [0, 0.32, 0.255], [1, 1, 0.45]),
      torus(0.12, 0.018, '#ff4fd8', [-0.32, 0.47, 0], [HP, 0, 0]), torus(0.12, 0.018, '#ff4fd8', [0.32, 0.47, 0], [HP, 0, 0]),
    ] }),
    arm: () => ({ solid: [cap(0.09, 0.22, '#3b4274', [0, -0.15, 0]), cyl(0.12, 0.1, 0.16, '#f2f5ff', [0, -0.26, 0]), ball(0.11, '#3b4274', [0, -0.38, 0])], lit: [torus(0.115, 0.018, '#39e6ff', [0, -0.25, 0], [HP, 0, 0])] }),
    leg: () => ({ solid: [cap(0.105, 0.2, '#3b4274', [0, -0.16, 0]), rbox(0.25, 0.18, 0.35, 0.08, '#f2f5ff', [0, -0.38, 0.05])], lit: [rbox(0.262, 0.035, 0.362, 0.015, '#39e6ff', [0, -0.43, 0.05]), torus(0.11, 0.016, '#39e6ff', [0, -0.25, 0], [HP, 0, 0])] }),
    back: () => ({ solid: [ // реактивный ранец
      rbox(0.34, 0.36, 0.16, 0.07, '#f2f5ff', [0, -0.11, -0.07]),
      cap(0.1, 0.22, '#3b4274', [-0.15, -0.14, -0.14]), cap(0.1, 0.22, '#3b4274', [0.15, -0.14, -0.14]),
      cyl(0.075, 0.1, 0.1, '#c9d3e6', [-0.15, -0.34, -0.14]), cyl(0.075, 0.1, 0.1, '#c9d3e6', [0.15, -0.34, -0.14]),
    ], lit: [ball(0.055, '#39e6ff', [0, -0.08, -0.155]), box(0.03, 0.16, 0.02, '#ff4fd8', [-0.15, -0.12, -0.244]), box(0.03, 0.16, 0.02, '#ff4fd8', [0.15, -0.12, -0.244]),
      cone(0.08, 0.22, '#39e6ff', [-0.15, -0.49, -0.14], [Math.PI, 0, 0]), cone(0.08, 0.22, '#39e6ff', [0.15, -0.49, -0.14], [Math.PI, 0, 0])] }),
  },
];

const eraGeo = (e, name) => cached(`hero${e}${name}`, () => {
  const fn = ERAS[e][name];
  if (!fn) return null;
  const d = fn();
  return { solid: merge(d.solid, true), lit: d.lit ? merge(d.lit) : null };
});

export function createHero() {
  const group = new THREE.Group();
  const shade = shadow(0.55, 0.4); group.add(shade);
  const root = new THREE.Group(); group.add(root);       // крен и падение
  const body = new THREE.Group(); root.add(body);        // подпрыгивание
  const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const torso = pivot(body, 0, 0.55, 0);
  const headP = pivot(body, 0, 1.4, 0.02);
  const armR = pivot(body, -0.34, 0.95, 0), armL = pivot(body, 0.34, 0.95, 0);
  const legR = pivot(root, -0.15, 0.47, 0), legL = pivot(root, 0.15, 0.47, 0);
  const back = pivot(body, 0, 0.98, -0.24);
  const hold = pivot(body, -0.44, 0.72, 0.3); // оружие в правой руке
  const muzzle = new THREE.Object3D(); hold.add(muzzle);

  const slots = { torso, head: headP, armR, armL, legR, legL, back };
  const meshes = {};
  for (const k in slots) {
    const m = new THREE.Mesh(undefined, toon()), o = new THREE.Mesh(undefined, outlineMat(0.022)), l = new THREE.Mesh(undefined, glow());
    slots[k].add(freeze(m), freeze(o), freeze(l)); meshes[k] = { m, o, l };
  }

  let era = -1, weapon = null, weaponId = '', t = 0, kick = 0, pop = 0, deadT = 0;
  function setEra(e) {
    e = Math.max(0, Math.min(3, e | 0));
    if (e === era) return;
    if (era >= 0) pop = 1;
    era = e;
    const names = { torso: 'torso', head: 'head', armR: 'arm', armL: 'arm', legR: 'leg', legL: 'leg', back: 'back' };
    for (const k in names) {
      const g = eraGeo(e, names[k]), s = meshes[k];
      s.m.visible = s.o.visible = !!g; s.l.visible = !!(g && g.lit);
      if (g) { s.m.geometry = g.solid; s.o.geometry = g.solid.userData.out || g.solid; if (g.lit) s.l.geometry = g.lit; }
    }
  }
  function setWeapon(id) {
    if (id === weaponId) return;
    weaponId = id;
    if (weapon) hold.remove(weapon);
    weapon = createWeapon(id); weapon.scale.setScalar(1.12); hold.add(weapon);
    muzzle.position.set(0, 0.03, weapon.userData.tip * 1.12);
  }
  setEra(0); setWeapon('stone');

  function update(dt, st = {}) {
    const run = st.run || 0, lean = st.lean || 0;
    t += dt * (st.dance ? 9 : 4 + run * 9);
    const sw = Math.sin(t) * run;
    kick = st.shoot && kick <= 0 ? 1 : Math.max(0, kick - dt * 8);
    pop = Math.max(0, pop - dt * 2.5);
    deadT = st.dead ? Math.min(1, deadT + dt * 2.2) : 0;

    legL.rotation.set(sw * 0.95, 0, 0); legR.rotation.set(-sw * 0.95, 0, 0);
    legL.position.y = 0.47 + Math.max(0, Math.cos(t)) * 0.07 * run; legR.position.y = 0.47 + Math.max(0, -Math.cos(t)) * 0.07 * run;
    armL.rotation.set(-sw * 0.9 - 0.1, 0, 0.22);
    armR.rotation.set(-0.95 + kick * 0.18 + sw * 0.08, 0, -0.14);
    hold.position.set(-0.44, 0.72 + sw * 0.015, 0.34 - kick * 0.09);
    hold.rotation.set(-kick * 0.14, 0, 0);
    body.position.y = Math.abs(Math.cos(t)) * 0.09 * run + (run ? 0 : Math.sin(t * 0.6) * 0.012);
    body.rotation.set(0.1 * run, sw * 0.08, 0);
    headP.rotation.set(-0.08 * run, -sw * 0.06, Math.sin(t * 0.5) * 0.04);
    back.rotation.x = 0.12 + run * 0.28 + Math.sin(t * 2) * 0.07 * run;
    root.rotation.set(0, 0, -lean * 0.22 * (1 - deadT)); // наклон в сторону движения
    root.position.y = 0;
    hold.visible = true;

    if (st.dance) {
      const j = Math.abs(Math.sin(t * 0.55));
      root.position.y = j * 0.45; root.rotation.y = Math.sin(t * 0.27) * 0.5;
      armL.rotation.set(0, 0, 2.5 + Math.sin(t) * 0.3); armR.rotation.set(0, 0, -2.5 + Math.sin(t) * 0.3);
      legL.rotation.z = j * 0.25; legR.rotation.z = -j * 0.25;
      hold.visible = false;
    }
    if (deadT > 0) {
      const k = deadT * deadT;
      root.rotation.x = -HP * k; root.position.y = Math.sin(deadT * Math.PI) * 0.6 + k * 0.3;
      armL.rotation.set(-0.3, 0, 1.6); armR.rotation.set(-0.3, 0, -1.6);
      hold.visible = false;
    }
    const s = 1 + Math.sin(pop * Math.PI) * 0.35;
    body.scale.set(s, s, s);
    shade.visible = true;
  }
  update(0, {});
  return { group, muzzle, setEra, setWeapon, update };
}
