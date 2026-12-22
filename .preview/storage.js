// Some phones block storage inside the page: keep it in memory instead
for (const k of ['localStorage', 'sessionStorage']) {
  try { window[k].getItem('x'); } catch {
    const m = new Map();
    Object.defineProperty(window, k, { configurable: true, value: { getItem: i => m.has(i) ? m.get(i) : null, setItem: (i, v) => { m.set(i, String(v)); }, removeItem: i => { m.delete(i); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } } });
  }
}
