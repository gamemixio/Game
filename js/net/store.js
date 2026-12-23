// localStorage с запасом в памяти (приватный режим) и замки между вкладками.
const memory = new Map(); // то, что не удалось записать

export function read(key) {
  try {
    if (!memory.has(key)) return JSON.parse(localStorage.getItem(key));
  } catch { /* недоступно или битое */ }
  return memory.get(key) ?? null;
}
export function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    memory.delete(key);
  } catch { memory.set(key, value); }
}

// Один исполнитель за раз во всех вкладках; без Web Locks - только в этой.
const chains = {};
export function withLock(name, fn) {
  if (navigator.locks?.request) return navigator.locks.request(name, fn);
  const next = (chains[name] || Promise.resolve()).then(fn);
  chains[name] = next.catch(() => {});
  return next;
}
