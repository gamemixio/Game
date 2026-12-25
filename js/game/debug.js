// Отладочная панель: пять быстрых нажатий на «Уровень N» на главном экране.
// Только цифры и значки; забег отсюда не меняет прогресс, монеты и рекорд.
import { MAX_LEVEL } from './endless.js';
import * as audio from './audio.js';
import { browserName, device } from '../net/device.js';

const line = () => {
  const s = audio.status(), on = (v) => (v ? 'on' : 'off');
  return `${browserName()} ${device()} | ctx ${s.state} | clock ${s.clock ? 'runs' : 'stands'} | ${s.rate} Hz | session ${s.session} | `
    + `created ${s.contexts} | gesture ${s.gesture} | html ${s.html} | music ${on(s.music)} | sound ${on(s.sound)} | error ${s.error}`;
};

export function initDebug(target, { current, toggleFps, play, label }) {
  if (!target) return { close() {} };
  let box = null, num = null, go = null, diag = null, timer = 0, level = 1, taps = 0, last = 0;
  const close = () => { clearInterval(timer); if (box) box.style.display = 'none'; };
  const set = (n) => { level = Math.max(1, Math.min(MAX_LEVEL, n)); num.textContent = level; };

  function button(text, onClick, parent, wide) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.style.cssText = `min-width:48px;height:48px;flex:${wide ? '1 1 100%' : '1'};border:2px solid #241c3d;border-radius:12px;`
      + 'background:#fff;color:#241c3d;font:900 17px var(--font);pointer-events:auto;touch-action:manipulation';
    b.addEventListener('click', onClick);
    parent.appendChild(b);
    return b;
  }
  function build() {
    box = document.createElement('div');
    box.id = 'debug';
    box.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(300px,94%);z-index:8;'
      + 'display:flex;flex-direction:column;gap:8px;padding:10px;background:rgba(36,28,61,.96);border:2px solid #ffd23f;border-radius:18px;pointer-events:auto';
    const row = () => box.appendChild(Object.assign(document.createElement('div'), { style: 'display:flex;gap:6px;align-items:center' }));
    const head = row();
    button('FPS', toggleFps, head).id = 'debug-fps';
    button('✕', close, head).id = 'debug-close';
    const pick = row();
    button('-10', () => set(level - 10), pick);
    button('-1', () => set(level - 1), pick);
    num = pick.appendChild(Object.assign(document.createElement('div'), { id: 'debug-level', style: 'flex:1.3;text-align:center;font:900 22px var(--font);color:#ffe98a' }));
    button('+1', () => set(level + 1), pick);
    button('+10', () => set(level + 10), pick);
    go = button('', () => { close(); play(level); }, row(), true);
    go.id = 'debug-play';
    diag = box.appendChild(Object.assign(document.createElement('div'), { id: 'debug-audio', style: 'font:800 11px/1.35 var(--font);color:#fff;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text' }));
    const beeps = row();
    button('Web', () => audio.beep('web'), beeps).id = 'debug-web';
    button('HTML', () => audio.beep('html'), beeps).id = 'debug-html';
    document.getElementById('screen-home').appendChild(box);
  }
  function open() {
    if (!box) build();
    box.style.display = 'flex';
    go.textContent = '▶ ' + label();
    set(current());
    clearInterval(timer);
    const show = () => { diag.textContent = line(); };
    show();
    timer = setInterval(show, 500);
  }
  target.style.pointerEvents = 'auto';
  target.style.touchAction = 'manipulation';
  target.addEventListener('pointerdown', (e) => {
    taps = e.timeStamp - last < 600 ? taps + 1 : 1;
    last = e.timeStamp;
    if (taps === 5) { taps = 0; open(); }
  });
  return { close };
}
