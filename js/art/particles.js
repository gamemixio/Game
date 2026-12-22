// Частицы: один InstancedMesh с пулом. Живые лежат плотно в начале массива — обходим и грузим
// в видеокарту только их. Без выделения памяти в кадре.
import * as THREE from 'three';

export function createParticles(scene, max = 420) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const P = Array.from({ length: max }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, s: 0, g: 0, flat: false, drag: 0, color: null }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const colors = new Map();
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);
  let next = 0, alive = 0;
  const CONF = ['#ff4f7b', '#ffd23f', '#4fe06a', '#38c8ff', '#a86bff', '#ff8a2b'];

  function spawn(pos, color, speed, size, life, g, flat, drag, up) {
    let i;
    if (alive < max) i = alive++;
    else { i = next; next = (next + 1) % max; }
    const p = P[i];
    const a = Math.random() * Math.PI * 2, el = Math.random() * 1.6 - 0.5, sp = speed * (0.4 + Math.random() * 0.8);
    p.x = pos.x; p.y = pos.y; p.z = pos.z;
    p.vx = Math.cos(a) * Math.cos(el) * sp; p.vz = Math.sin(a) * Math.cos(el) * sp; p.vy = Math.sin(el) * sp + up;
    p.life = p.max = life * (0.7 + Math.random() * 0.6);
    p.s = size * (0.6 + Math.random() * 0.8); p.g = g; p.flat = flat; p.drag = drag;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6;
    let c = colors.get(color);
    if (!c) colors.set(color, c = new THREE.Color(color));
    p.color = c;
  }
  function upload(attr, n) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n); attr.needsUpdate = true; }

  return {
    burst(pos, { color = '#ffd23f', count = 14, speed = 5, size = 0.18 } = {}) {
      for (let i = 0; i < count; i++) spawn(pos, color, speed, size, 0.6, 12, false, 1.5, speed * 0.45);
    },
    confetti(pos, count = 40) {
      for (let i = 0; i < count; i++) spawn(pos, CONF[Math.random() * CONF.length | 0], 5, 0.2, 1.3, 9, true, 2.2, 4);
    },
    update(dt) {
      if (!alive) { if (mesh.visible) { mesh.visible = false; mesh.count = 0; } return; }
      const col = mesh.instanceColor.array;
      for (let i = 0; i < alive; i++) {
        let p = P[i];
        p.life -= dt;
        if (p.life <= 0) { // на место погасшей ставим последнюю живую
          alive--; P[i] = P[alive]; P[alive] = p; i--;
          continue;
        }
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.35; }
        p.rx += dt * 7; p.ry += dt * 5;
        const k = p.s * Math.min(1, p.life / p.max * 2.2);
        sc.set(k, p.flat ? k * 0.18 : k, p.flat ? k * 1.5 : k);
        m.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx, p.ry, 0)), sc);
        mesh.setMatrixAt(i, m);
        col[i * 3] = p.color.r; col[i * 3 + 1] = p.color.g; col[i * 3 + 2] = p.color.b;
      }
      mesh.count = alive;
      mesh.visible = alive > 0;
      if (alive) { upload(mesh.instanceMatrix, alive * 16); upload(mesh.instanceColor, alive * 3); }
    },
  };
}
