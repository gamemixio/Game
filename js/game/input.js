// Ведение пальцем/мышью (относительное) и клавиатура.
export const keys = { left: false, right: false };
const WORLD_PER_SCREEN = 11.5;

export function initInput({ onDrag, onPrimary, onPause, onGesture }) {
  // все лежащие на экране пальцы: ведёт первый, остальные ждут своей очереди
  const fingers = new Map();
  let id = null;
  const unlock = () => onGesture();
  addEventListener('pointerdown', (e) => {
    unlock();
    if (e.target.closest && e.target.closest('button, a, input, #screen-levels, #screen-shop, #screen-lang, #screen-nick, #screen-settings, #screen-banned, #screen-confirm, #screen-gift')) return;
    if (e.isPrimary) { fingers.clear(); id = null; } // других касаний нет: забыть потерянные
    fingers.set(e.pointerId, e.clientX);
    if (id === null) id = e.pointerId;
  }, { passive: true });
  addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    const dx = e.clientX - fingers.get(e.pointerId);
    fingers.set(e.pointerId, e.clientX);
    if (e.pointerId !== id) return;
    const w = Math.max(280, Math.min(innerWidth, innerHeight * 0.65));
    onDrag(dx / w * WORLD_PER_SCREEN);
  }, { passive: true });
  const up = (e) => {
    fingers.delete(e.pointerId);
    if (e.pointerId === id) id = fingers.size ? fingers.keys().next().value : null;
  };
  addEventListener('pointerup', up, { passive: true });
  addEventListener('pointercancel', up, { passive: true });
  addEventListener('pointerup', unlock, { passive: true });
  addEventListener('touchend', unlock, { passive: true });
  addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input, #profile-code')) e.preventDefault(); });

  addEventListener('keydown', (e) => {
    unlock();
    // в поле ввода клавиши печатают, а не управляют игрой; на ссылке Enter открывает ссылку
    if (e.target.closest?.('input, a')) return;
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
  addEventListener('blur', () => { keys.left = keys.right = false; fingers.clear(); id = null; });
}
