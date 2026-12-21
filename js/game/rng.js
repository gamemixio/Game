// Детерминированный генератор (mulberry32) для логики игры.
let s = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
export function seed(n) { s = (n >>> 0) || 1; }
export function rand() {
  s = (s + 0x6D2B79F5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (a, b) => a + rand() * (b - a);
