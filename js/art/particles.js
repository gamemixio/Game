// Частицы: один InstancedMesh с пулом. Без выделения памяти в кадре.
import * as THREE from 'three';

export function createParticles(scene, max = 420) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const P = Array.from({ length: max }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, s: 0, g: 0, flat: false, drag: 0 }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < max; i++) { mesh.setMatrixAt(i, zero); mesh.setColorAt(i, col.set('#fff')); }
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);
  let next = 0, alive = 0;
  const CONF = ['#ff4f7b', '#ffd23f', '#4fe06a', '#38c8ff', '#a86bff', '#ff8a2b'];

  function spawn(pos, color, speed, size, life, g, flat, drag, up) {
    const i = next; next = (next + 1) % max;
    const p = P[i];
    if (p.life <= 0) alive++;
    const a = Math.random() * Math.PI * 2, el = Math.random() * 1.6 - 0.5, sp = speed * (0.4 + Math.random() * 0.8);
    p.x = pos.x; p.y = pos.y; p.z = pos.z;
    p.vx = Math.cos(a) * Math.cos(el) * sp; p.vz = Math.sin(a) * Math.cos(el) * sp; p.vy = Math.sin(el) * sp + up;
    p.life = p.max = life * (0.7 + Math.random() * 0.6);
    p.s = size * (0.6 + Math.random() * 0.8); p.g = g; p.flat = flat; p.drag = drag;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6;
    mesh.setColorAt(i, col.set(color));
    if (i >= mesh.count) mesh.count = i + 1; // рисуем только занятую часть пула
    mesh.instanceColor.needsUpdate = true;
    mesh.visible = true;
  }

  return {
    burst(pos, { color = '#ffd23f', count = 14, speed = 5, size = 0.18 } = {}) {
      for (let i = 0; i < count; i++) spawn(pos, color, speed, size, 0.6, 12, false, 1.5, speed * 0.45);
    },
    confetti(pos, count = 40) {
      for (let i = 0; i < count; i++) spawn(pos, CONF[Math.random() * CONF.length | 0], 5, 0.2, 1.3, 9, true, 2.2, 4);
    },
    update(dt) {
      if (!alive) return;
      for (let i = 0; i < max; i++) {
        const p = P[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) { alive--; mesh.setMatrixAt(i, zero); continue; }
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.35; }
        p.rx += dt * 7; p.ry += dt * 5;
        const k = p.s * Math.min(1, p.life / p.max * 2.2);
        sc.set(k, p.flat ? k * 0.18 : k, p.flat ? k * 1.5 : k);
        m.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx, p.ry, 0)), sc);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (!alive) { mesh.visible = false; mesh.count = 0; next = 0; }
    },
  };
}
