// Ведение пальцем/мышью (относительное) и клавиатура.
export const keys = { left: false, right: false };
const WORLD_PER_SCREEN = 11.5;

export function initInput({ onDrag, onPrimary, onPause, onGesture }) {
  // все лежащие на экране пальцы: ведёт первый, остальные ждут своей очереди
  const fingers = new Map();
  let id = null;
  // разблокировка звука: на перехвате, чтобы stopPropagation где-то ниже не помешал
  for (const type of ['pointerdown', 'touchstart', 'touchend', 'pointerup', 'click', 'keydown']) {
    addEventListener(type, onGesture, { capture: true, passive: true });
  }
  guardZoom();
  addEventListener('pointerdown', (e) => {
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
  addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input, #profile-code')) e.preventDefault(); });

  addEventListener('keydown', (e) => {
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

// Safari не слушает user-scalable=no: щипок и двойной тап гасим сами. Прокрутку и поля не трогаем.
function guardZoom() {
  const active = { passive: false };
  for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), active);
  const controls = 'button, a, input, textarea, select, label, [data-upgrade], #profile-code';
  let lastTap = 0, moved = false, x = 0, y = 0;
  document.addEventListener('touchstart', (e) => { moved = false; x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (Math.abs(e.touches[0].clientX - x) + Math.abs(e.touches[0].clientY - y) > 10) moved = true;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (moved) { lastTap = 0; return; }
    const second = e.timeStamp - lastTap < 350;
    lastTap = e.timeStamp;
    if (second && e.cancelable && !e.target.closest?.(controls)) e.preventDefault();
  }, active);
  document.addEventListener('selectstart', (e) => {
    const node = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    if (!node?.closest('input, textarea, #profile-code')) e.preventDefault();
  });
}
