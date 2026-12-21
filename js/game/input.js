// Ведение пальцем/мышью (относительное) и клавиатура.
export const keys = { left: false, right: false };
const WORLD_PER_SCREEN = 11.5;

export function initInput({ onDrag, onPrimary, onPause, onGesture }) {
  let id = null, lastX = 0;
  const unlock = () => onGesture();
  addEventListener('pointerdown', (e) => {
    unlock();
    if (e.target.closest && e.target.closest('button, #screen-levels, #screen-shop')) return;
    id = e.pointerId; lastX = e.clientX;
  }, { passive: true });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    const w = Math.max(280, Math.min(innerWidth, innerHeight * 0.65));
    onDrag(dx / w * WORLD_PER_SCREEN);
  }, { passive: true });
  const up = (e) => { if (e.pointerId === id) id = null; };
  addEventListener('pointerup', up, { passive: true });
  addEventListener('pointercancel', up, { passive: true });
  addEventListener('pointerup', unlock, { passive: true });
  addEventListener('touchend', unlock, { passive: true });
  addEventListener('contextmenu', (e) => e.preventDefault());

  addEventListener('keydown', (e) => {
    unlock();
    const c = e.code;
    if (c === 'ArrowLeft' || c === 'KeyA') { keys.left = true; e.preventDefault(); }
    else if (c === 'ArrowRight' || c === 'KeyD') { keys.right = true; e.preventDefault(); }
    else if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') { e.preventDefault(); if (!e.repeat) onPrimary(); }
    else if (c === 'Escape' || c === 'KeyP') { e.preventDefault(); if (!e.repeat) onPause(); }
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  });
  addEventListener('blur', () => { keys.left = keys.right = false; id = null; });
}
