// Счётчик FPS: включается пятью быстрыми нажатиями на «Уровень N» на главном экране.
const KEY = 'levelupper.fps';
const SIZE = 240;
const gaps = new Float32Array(SIZE), stamps = new Float64Array(SIZE), sorted = new Float32Array(SIZE);
let box = null, info = null, on = false, head = 0, count = 0, shown = 0;

const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

function set(value) {
  on = value;
  try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* без сохранения */ }
  if (on && !box) {
    box = document.createElement('div');
    box.id = 'fps';
    // узкая строка у самого верха (под вырезом экрана): все экраны начинаются на 8-12px ниже
    box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:env(safe-area-inset-top,0px);'
      + 'top:var(--sat,0px);z-index:9;pointer-events:none;white-space:nowrap;height:8px;overflow:hidden;'
      + 'font:700 8px/8px ui-monospace,monospace;color:#fff;background:rgba(0,0,0,.6);padding:0 3px;border-radius:0 0 3px 3px';
    document.body.appendChild(box);
  }
  if (box) box.style.display = on ? '' : 'none';
  head = count = 0;
}

export function initFps(rendererInfo, target) {
  info = rendererInfo;
  let taps = 0, last = 0;
  if (target) {
    target.style.pointerEvents = 'auto';
    target.style.touchAction = 'manipulation';
    target.addEventListener('pointerdown', (e) => {
      taps = e.timeStamp - last < 600 ? taps + 1 : 1;
      last = e.timeStamp;
      if (taps === 5) { taps = 0; set(!on); }
    });
  }
  if (read()) set(true);
}

// gap - время между кадрами, мс. Текст обновляется дважды в секунду.
export function fpsFrame(now, gap) {
  if (!on || !(gap > 0)) return;
  gaps[head] = gap; stamps[head] = now;
  head = (head + 1) % SIZE;
  if (count < SIZE) count++;
  if (now - shown < 500) return;
  shown = now;
  let n = 0, sum = 0, worst = 0;
  for (let i = 0; i < count; i++) {
    if (now - stamps[i] > 3000) continue;
    const g = gaps[i];
    sorted[n++] = g; sum += g;
    if (g > worst) worst = g;
  }
  if (!n) return;
  const view = sorted.subarray(0, n).sort();
  box.textContent = `${Math.round(1000 * n / sum)} fps · p95 ${view[Math.floor(n * 0.95)].toFixed(0)} · max ${worst.toFixed(0)} мс · ${info().render.calls} dc`;
}
