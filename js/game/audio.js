// Процедурный звук на WebAudio: эффекты и зацикленные музыкальные темы.
import { device } from '../net/device.js';

export const log = [];
let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
let musicOn = true, soundOn = true, voices = 0;
const MAX_VOICES = 22;
const last = {};

function note(name) {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  const semi = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
  return 12 * (Number(m[3]) + 1) + semi;
}
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// ---------- Контекст и разблокировка ----------
// iOS (любой браузер там - WebKit): контекст создаётся и возобновляется только внутри настоящей
// активации. Он бывает 'interrupted' (звонок, блокировка, Siri), зависает в resume() или «идёт»
// без звука (время стоит) - тогда следующий жест создаёт новый.
const CHECK = 400, REBUILD = 2000, STUCK = 1500; // мс
let held = false; // свёрнуты: звук молчит
let born = 0, asked = 0, askedAt = 0, stuck = false, seenTime = 0, seenAt = 0, timer = 0, gen = 0;
let el = null; // тихий <audio>: когда audioSession нет, не работает или Web Audio не оживает
let askedBy = '', ran = false, fails = 0, needEl = false, created = 0, lastGesture = '-', lastError = '-';
const fail = (where, e) => { lastError = `${where}: ${e?.name || 'Error'} ${e?.message || ''}`.slice(0, 120); };

function create() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const c = new AC();
  try { build(c); } catch (e) { quiet(c.close?.(), 'close'); throw e; }
  ctx = c;
  created++;
  c.onstatechange = () => {
    if (ctx !== c) return;
    if (c.state === 'running') { ran = true; if (held) quiet(c.suspend(), 'suspend'); }
    else if (c.state !== 'closed' && !held && !document.hidden) quiet(c.resume(), 'resume');
  };
  born = performance.now();
  ran = false;
  timer = setInterval(() => { watch(); schedule(); }, 30);
}
function build(c) {
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 24; comp.ratio.value = 6;
  comp.attack.value = 0.004; comp.release.value = 0.2;
  master = c.createGain(); master.gain.value = 0.8;
  master.connect(comp); comp.connect(c.destination);
  musicBus = c.createGain(); musicBus.gain.value = musicOn ? 0.42 : 0; musicBus.connect(master);
  sfxBus = c.createGain(); sfxBus.gain.value = soundOn ? 0.7 : 0; sfxBus.connect(master);
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function destroy() {
  const old = ctx;
  clearInterval(timer);
  old.onstatechange = null;
  ctx = null; hum = null; humming = false; voices = 0; gen++;
  asked = 0; stuck = false; seenAt = 0; nextT = 0;
  for (const k of Object.keys(last)) delete last[k]; // времена старых часов
  if (old.state !== 'closed') quiet(old.close?.(), 'close');
}
const quiet = (p, where) => p?.catch?.((e) => fail(where, e));

// идут ли часы: у «running» без звука currentTime стоит
function watch() {
  if (ctx.state !== 'running' || document.hidden) { seenAt = 0; return; }
  const now = performance.now();
  ran = true;
  if (asked && ctx.currentTime !== askedAt) { asked = 0; fails = 0; } // ожил
  if (!seenAt || ctx.currentTime !== seenTime) { seenAt = now; seenTime = ctx.currentTime; stuck = false; }
  else if (now - seenAt > STUCK) stuck = true;
}

// беззвучный режим iPhone глушит WebAudio, пока тип сессии не 'playback'.
// false - в этом браузере так не получается (нет или бросает исключение).
function session() {
  try {
    const s = navigator.audioSession;
    if (!s) return false;
    const type = musicOn || soundOn ? 'playback' : 'ambient';
    if (s.type !== type) s.type = type;
    return s.type === type;
  } catch (e) { fail('session', e); return false; }
}
// одна секунда или полсекунды 8 кГц: тишина (freq 0) или гудок для проверки
function wav(freq) {
  const n = 4000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n, true); text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  text(36, 'data'); v.setUint32(40, n, true);
  if (freq) for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(100 * Math.sin(i * freq * Math.PI / 4000));
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
function keepAlive() {
  const managed = session();
  // играющий <audio> переводит iOS в тот же режим, что и audioSession
  if (device() !== 'ios' || (managed && !needEl)) return;
  if (!(musicOn || soundOn) || held || document.hidden) { el?.pause(); return; }
  if (!el) { el = new Audio(wav(0)); el.loop = true; el.setAttribute('playsinline', ''); }
  if (el.paused) quiet(el.play(), 'audio');
}

// даёт ли событие право включать звук: касанием - только его окончание
function activates(e) {
  const mouse = e.pointerType === 'mouse';
  const active = navigator.userActivation?.isActive;
  // pointerup от пальца - только если браузер сам говорит, что это активация
  const kind = e.type === 'touchend' || e.type === 'click' || e.type === 'keydown'
    || (e.type === 'pointerup' && !mouse && active === true) || ((e.type === 'pointerdown' || e.type === 'mousedown') && mouse);
  return kind && active !== false;
}
// Зовётся на каждом жесте; когда звук уже идёт, почти ничего не делает.
// Без e - вызов из обработчика нажатия.
export function unlock(e) {
  try {
    lastGesture = e ? e.type + (e.pointerType ? ':' + e.pointerType : '') : 'call';
    if (e && !activates(e)) return;
    if (document.hidden) return;
    held = false;
    const now = performance.now();
    // новый контекст не пошёл к концу того же касания - в click заменяем сразу
    const late = !ran && e?.type === 'click' && (askedBy === 'pointerup' || askedBy === 'touchend') && asked && ctx?.state !== 'running';
    if (ctx && (late || ctx.state === 'closed' || (stuck && now - born > REBUILD)
      || (asked && now - asked > CHECK && (ctx.state !== 'running' || ctx.currentTime === askedAt)))) {
      destroy();
      if (++fails >= 2) needEl = true;
    }
    keepAlive(); // до создания контекста
    const fresh = !ctx;
    if (fresh) create();
    if (!ctx || (!fresh && ctx.state === 'running')) return;
    if (!asked) { asked = now; askedAt = ctx.currentTime; askedBy = e?.type || 'call'; }
    quiet(ctx.resume(), 'resume');
    // тихий буфер в том же обработчике - так iOS «открывает» выход
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    src.connect(master); src.start(0);
  } catch (err) { fail('unlock', err); }
}
export function suspend() {
  held = true; asked = 0; seenAt = 0;
  el?.pause();
  const c = ctx;
  if (!c || c.state === 'closed') return;
  // пока шло усыпление, могли уже вернуться
  quiet(c.suspend()?.then(() => { if (!held && ctx === c) return c.resume(); }), 'suspend');
}
export function resume() {
  held = false; seenAt = 0;
  if (document.hidden) return;
  const c = ctx;
  if (!c || c.state === 'closed') return;
  keepAlive();
  quiet(c.resume()?.then(() => { if (held && ctx === c) return c.suspend(); }), 'resume');
}
export function setMusic(on) { musicOn = on; if (ctx) { musicBus.gain.value = on ? 0.42 : 0; keepAlive(); } }
export function setSound(on) { soundOn = on; if (ctx) { sfxBus.gain.value = on ? 0.7 : 0; keepAlive(); } }

// ---------- Диагностика (отладочная панель): только на экран ----------
export function status() {
  let type = 'none';
  try { type = navigator.audioSession?.type || 'none'; } catch { type = 'throws'; }
  return {
    state: ctx?.state || 'none',
    clock: !!ctx && ctx.state === 'running' && seenAt > 0 && performance.now() - seenAt < 300,
    rate: ctx?.sampleRate || 0, session: type, contexts: created, gesture: lastGesture, error: lastError,
    html: !el ? 'none' : el.paused ? 'paused' : 'playing', music: musicOn, sound: soundOn,
  };
}
// гудки мимо выключателей: что из двух способов слышно на этом телефоне
export function beep(kind) {
  try {
    if (kind === 'html') { quiet(new Audio(wav(660)).play(), 'beep html'); return; }
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.frequency.value = 880; g.gain.value = 0.3;
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.5);
  } catch (e) { fail('beep ' + kind, e); }
}

function env(g, t, vol, attack, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
function track(src, bus) {
  if (bus !== sfxBus) return;
  const g = gen;
  voices++; src.onended = () => { if (g === gen) voices--; };
}
function tone(freq, t, dur, { type = 'square', vol = 0.2, to = 0, attack = 0.005, bus = sfxBus } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(g, t, vol, attack, dur);
  o.connect(g); g.connect(bus);
  track(o, bus);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(t, dur, { vol = 0.2, type = 'lowpass', freq = 1200, to = 0, bus = sfxBus } = {}) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  f.type = type; f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(g, t, vol, 0.004, dur);
  s.connect(f); f.connect(g); g.connect(bus);
  track(s, bus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
const arp = (t, notes, step, dur, opts) => notes.forEach((n, i) => tone(hz(note(n)), t + i * step, dur, opts));

// [минимальный интервал (с), функция]
const SFX = {
  shot_stone: [0.09, (t) => { tone(220, t, 0.08, { type: 'sine', vol: 0.16, to: 90 }); noise(t, 0.05, { vol: 0.05 }); }],
  shot_spear: [0.09, (t) => noise(t, 0.16, { vol: 0.14, type: 'bandpass', freq: 700, to: 2200 })],
  shot_bow: [0.08, (t) => { tone(520, t, 0.1, { type: 'triangle', vol: 0.14, to: 240 }); noise(t, 0.05, { vol: 0.04, type: 'highpass', freq: 3000 }); }],
  shot_crossbow: [0.08, (t) => { tone(340, t, 0.09, { type: 'square', vol: 0.08, to: 120 }); noise(t, 0.04, { vol: 0.1, freq: 2500 }); }],
  shot_boomerang: [0.12, (t) => { noise(t, 0.3, { vol: 0.13, type: 'bandpass', freq: 500, to: 1500 }); tone(300, t, 0.28, { type: 'triangle', vol: 0.09, to: 520 }); }],
  shot_shotgun: [0.12, (t) => { noise(t, 0.22, { vol: 0.26, freq: 1800, to: 200 }); tone(130, t, 0.14, { type: 'sine', vol: 0.2, to: 50 }); }],
  shot_freezer: [0.1, (t) => { tone(1900, t, 0.12, { type: 'sine', vol: 0.09, to: 900 }); noise(t, 0.1, { vol: 0.07, type: 'highpass', freq: 4500 }); }],
  shot_lightning: [0.12, (t) => { noise(t, 0.16, { vol: 0.17, type: 'highpass', freq: 2200, to: 5000 }); tone(900, t, 0.1, { type: 'sawtooth', vol: 0.09, to: 120 }); }],
  shot_mortar: [0.12, (t) => { tone(190, t, 0.2, { type: 'sine', vol: 0.3, to: 55 }); noise(t, 0.12, { vol: 0.12, freq: 700, to: 200 }); }],
  shot_laser: [0.11, (t) => tone(500, t, 0.14, { type: 'sawtooth', vol: 0.09, to: 1500 })],
  freeze: [0.12, (t) => arp(t, ['E6', 'B6', 'G#6'], 0.04, 0.16, { type: 'sine', vol: 0.13 })],
  boom: [0.12, (t) => { noise(t, 0.4, { vol: 0.28, freq: 900, to: 90 }); tone(90, t, 0.3, { type: 'sine', vol: 0.25, to: 40 }); }],
  hit: [0.06, (t) => tone(300, t, 0.05, { type: 'triangle', vol: 0.09, to: 170 })],
  pop: [0.05, (t) => { tone(260 + Math.random() * 160, t, 0.11, { type: 'sine', vol: 0.22, to: 900 }); noise(t, 0.06, { vol: 0.08, type: 'highpass', freq: 1800 }); }],
  orb: [0.05, (t) => tone(880 + Math.random() * 80, t, 0.13, { type: 'sine', vol: 0.17, to: 1320 })],
  coin: [0.06, (t) => { tone(hz(note('B5')), t, 0.07, { vol: 0.07 }); tone(hz(note('E6')), t + 0.06, 0.2, { vol: 0.08 }); }],
  heart: [0.2, (t) => arp(t, ['C5', 'E5', 'A5'], 0.07, 0.2, { type: 'sine', vol: 0.2 })],
  bad_orb: [0.12, (t) => tone(230, t, 0.28, { type: 'sawtooth', vol: 0.11, to: 90 })],
  gate_good: [0.15, (t) => arp(t, ['C5', 'E5', 'G5', 'C6'], 0.055, 0.2, { type: 'triangle', vol: 0.22 })],
  gate_bad: [0.15, (t) => arp(t, ['E4', 'C#4', 'A#3'], 0.11, 0.22, { type: 'sawtooth', vol: 0.11 })],
  weapon: [0.3, (t) => { arp(t, ['G4', 'C5', 'E5'], 0.09, 0.16, { vol: 0.11 }); arp(t + 0.27, ['G5', 'E5', 'G5', 'C6'], 0.09, 0.3, { vol: 0.1 }); tone(hz(note('C4')), t + 0.27, 0.6, { type: 'triangle', vol: 0.22 }); }],
  levelup: [0.3, (t) => arp(t, ['C5', 'D5', 'E5', 'G5', 'C6'], 0.05, 0.16, { vol: 0.09 })],
  era: [0.5, (t) => { noise(t, 0.8, { vol: 0.15, type: 'bandpass', freq: 300, to: 5000 }); arp(t + 0.1, ['C4', 'G4', 'C5', 'E5', 'G5', 'C6'], 0.08, 0.5, { type: 'triangle', vol: 0.22 }); }],
  hurt: [0.15, (t) => { tone(200, t, 0.2, { type: 'square', vol: 0.13, to: 70 }); noise(t, 0.1, { vol: 0.12, freq: 600 }); }],
  crash: [0.15, (t) => { noise(t, 0.25, { vol: 0.26, freq: 900, to: 120 }); tone(150, t, 0.18, { type: 'square', vol: 0.16, to: 45 }); }],
  fork: [0.5, (t) => arp(t, ['A4', 'E5'], 0.14, 0.24, { type: 'triangle', vol: 0.2 })],
  boss_appear: [1, (t) => { arp(t, ['C3', 'C3', 'G#2'], 0.28, 0.4, { type: 'sawtooth', vol: 0.17 }); noise(t, 1.0, { vol: 0.12, freq: 200, to: 900 }); }],
  warn: [0.25, (t) => { tone(740, t, 0.1, { vol: 0.08 }); tone(740, t + 0.16, 0.1, { vol: 0.08 }); }],
  slam: [0.1, (t) => { tone(120, t, 0.3, { type: 'sine', vol: 0.3, to: 35 }); noise(t, 0.3, { vol: 0.22, freq: 500, to: 80 }); }],
  enrage: [1, (t) => tone(110, t, 0.8, { type: 'sawtooth', vol: 0.18, to: 330 })],
  boss_die: [1, (t) => { noise(t, 1.2, { vol: 0.3, freq: 2000, to: 80 }); tone(400, t, 0.9, { type: 'sawtooth', vol: 0.12, to: 40 }); arp(t + 0.8, ['C5', 'E5', 'G5', 'C6', 'E6'], 0.09, 0.4, { vol: 0.1 }); }],
  star: [0.1, (t) => arp(t, ['E6', 'A6'], 0.06, 0.25, { type: 'triangle', vol: 0.2 })],
  buy: [0.1, (t) => arp(t, ['C5', 'G5', 'C6', 'E6'], 0.06, 0.18, { vol: 0.09 })],
  deny: [0.15, (t) => tone(160, t, 0.18, { type: 'square', vol: 0.09 })],
  click: [0.05, (t) => tone(620, t, 0.07, { type: 'triangle', vol: 0.25, to: 930 })],
};

export function play(name) {
  log.push(name);
  if (log.length > 50) log.shift();
  const s = SFX[name];
  if (!s || !ctx || !soundOn || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  if (t - (last[name] || 0) < s[0] || voices >= MAX_VOICES) return;
  last[name] = t;
  s[1](t + 0.005);
}

// Непрерывный гул луча. Запускается и глушится по состоянию игры, повторный вызов ничего не делает.
let hum = null, humming = false;
export function beam(on) {
  on = on && soundOn && !!ctx && ctx.state === 'running';
  if (on === humming) return;
  humming = on;
  log.push(on ? 'beam_on' : 'beam_off');
  if (log.length > 50) log.shift();
  const t = ctx.currentTime;
  if (!on) {
    const { gain, sources } = hum;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(0, t, 0.03);
    for (const o of sources) o.stop(t + 0.2);
    hum = null;
    return;
  }
  const gain = ctx.createGain(), filter = ctx.createBiquadFilter();
  gain.gain.setValueAtTime(0, t);
  gain.gain.setTargetAtTime(0.055, t, 0.03);
  filter.type = 'lowpass'; filter.frequency.value = 2400;
  const sources = [110, 221, 663].map((freq) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = freq;
    o.connect(filter); o.start(t);
    return o;
  });
  filter.connect(gain); gain.connect(sfxBus);
  hum = { gain, sources };
}

// ---------- Музыка ----------
// Такт = 8 восьмых. '.' пауза, '-' тянуть ноту. bass - корни аккордов по тактам.
const P = (s) => s.trim().split(/\s+/);
const TUNES = {
  menu: { bpm: 104, lead: 'triangle', drums: 'soft', bass: P('C3 A2 F2 G2 C3 A2 F2 G2'), mel: P(`
    E5 - G5 - C6 - G5 . A5 - G5 E5 C5 - . . F5 - A5 - C6 A5 F5 . G5 - F5 D5 G5 - . .
    E5 G5 C6 - B5 G5 E5 . A5 - E5 - C5 E5 A5 . F5 G5 A5 F5 C6 - A5 . B5 - A5 G5 C6 - . .`) },
  runA: { bpm: 132, lead: 'square', drums: 'run', bass: P('C3 C3 F2 G2 C3 A2 F2 G2'), mel: P(`
    C5 E5 G5 E5 C5 . G4 . C5 E5 G5 A5 G5 - . . A5 . A5 G5 F5 . C5 . D5 F5 G5 F5 D5 - . .
    E5 E5 . E5 G5 - C6 . A5 . C6 A5 E5 - . . F5 A5 C6 A5 F5 . A5 . G5 . D5 . G5 B5 D6 .`) },
  runB: { bpm: 128, lead: 'square', drums: 'run', bass: P('A2 F2 C3 G2 A2 F2 D3 E3'), mel: P(`
    A4 . C5 E5 A5 - E5 . F5 . E5 C5 A4 - . . G5 . E5 C5 E5 G5 . . D5 - B4 D5 G5 - . .
    A5 A5 G5 E5 C5 - E5 . F5 F5 E5 C5 A4 - C5 . D5 . F5 . A5 . F5 . G#5 - E5 B4 E5 - . .`) },
  runC: { bpm: 140, lead: 'sawtooth', drums: 'run', bass: P('D3 D3 A#2 C3 D3 F3 A#2 A2'), mel: P(`
    D5 . D5 F5 A5 . F5 . D5 . D5 F5 G5 F5 D5 . A#4 . D5 F5 A#5 - F5 . C5 . E5 G5 C6 - G5 .
    A5 - F5 D5 A5 - F5 D5 C6 . A5 F5 C5 . F5 . D5 F5 A#5 A5 G5 F5 E5 D5 C#5 - E5 - A5 - . .`) },
  boss: { bpm: 152, lead: 'square', drums: 'boss', bass: P('E2 E2 C3 B2 E2 G2 A2 B2'), mel: P(`
    E5 . E5 . G5 F#5 E5 . B4 . E5 . G5 - F#5 . C5 . E5 . G5 . E5 . B4 D#5 F#5 B5 A5 - F#5 .
    E5 E5 B5 . E5 E5 A5 . G5 G5 D6 . B5 - G5 . A5 . E5 . C6 . A5 . B5 A5 G5 F#5 D#5 - B4 .`) },
  win: { bpm: 120, lead: 'triangle', drums: 'soft', bass: P('C3 F2 G2 C3'), mel: P(`
    C5 E5 G5 C6 - G5 C6 - A5 - F5 A5 C6 - A5 . B5 - G5 B5 D6 - B5 . C6 - G5 E5 C6 - - .`) },
  lose: { bpm: 76, lead: 'triangle', drums: null, bass: P('A2 F2 D3 E3'), mel: P(`
    E5 - - C5 A4 - - . C5 - - A4 F4 - - . D5 - F5 - A5 - F5 . E5 - - - B4 - - .`) },
};
const RUN_BY_THEME = {
  meadow: ['runA', 0, 0], desert: ['runB', -2, -4], snow: ['runA', 3, -8],
  city: ['runB', 2, 6], lava: ['runC', -2, 0], space: ['runC', 3, 4],
};

let music = null, key = '', step = 0, nextT = 0;

export function playMusic(kind, theme) {
  let name = kind, tr = 0, dbpm = 0;
  if (kind === 'run') [name, tr, dbpm] = RUN_BY_THEME[theme] || RUN_BY_THEME.meadow;
  const k = name + ':' + tr + ':' + dbpm;
  if (k === key) return;
  key = k;
  log.push('music:' + kind);
  if (log.length > 50) log.shift();
  music = { ...TUNES[name], tr, bpm: TUNES[name].bpm + dbpm };
  step = 0;
  nextT = ctx ? ctx.currentTime + 0.08 : 0;
}

function schedule() {
  if (!ctx || !music || !musicOn || ctx.state !== 'running') return;
  const dur = 60 / music.bpm / 2;
  if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
  while (nextT < ctx.currentTime + 0.16) {
    playStep(step, nextT, dur);
    nextT += dur; step++;
  }
}
function playStep(i, t, dur) {
  const m = music, n = m.mel[i % m.mel.length];
  if (n !== '.' && n !== '-') {
    let len = 1;
    while (m.mel[(i + len) % m.mel.length] === '-' && len < 6) len++;
    const loud = m.lead === 'triangle' ? 0.2 : m.lead === 'sawtooth' ? 0.06 : 0.075;
    tone(hz(note(n) + m.tr), t, dur * len * 0.95, { type: m.lead, vol: loud, attack: 0.012, bus: musicBus });
  }
  const beat = i % 8, root = note(m.bass[Math.floor(i / 8) % m.bass.length]) + m.tr;
  if (beat % 2 === 0) {
    const off = (beat === 2 || beat === 6) ? 7 : (beat === 4 ? 12 : 0);
    tone(hz(root + off), t, dur * 1.6, { type: 'triangle', vol: 0.22, attack: 0.01, bus: musicBus });
  }
  if (!m.drums) return;
  const soft = m.drums === 'soft' ? 0.5 : 1;
  if (beat === 0 || beat === 4 || (m.drums === 'boss' && (beat === 3 || beat === 6))) {
    tone(140, t, 0.14, { type: 'sine', vol: 0.3 * soft, to: 45, bus: musicBus });
  }
  if (beat === 2 || beat === 6) noise(t, 0.11, { vol: 0.13 * soft, type: 'bandpass', freq: 1900, bus: musicBus });
  if (m.drums !== 'soft' || beat % 2) noise(t, 0.035, { vol: 0.05, type: 'highpass', freq: 7000, bus: musicBus });
}
