// asks the background painters for a sprite; paints here only if workers are missing
const ART = (() => {
  const wait = new Map(); let n = 0, W = []; try { for (let i = 0; i < 2; i++) { const w = new Worker('draw.js'); w.onmessage = e => got(e.data); w.onerror = () => { W = []; for (const [, q] of wait) if (!q.cb) here(q); wait.clear(); }; W.push(w); } } catch (e) { W = []; }
  const put = (c, a) => c.g.putImageData(new ImageData(new Uint8ClampedArray(a), c.width, c.height), 0, 0), got = d => { const q = wait.get(d.id); if (!q) return; wait.delete(d.id); if (q.cb) { q.cb(new Uint8Array(d.a), d.r, d.bb); return; } put(q.c, d.a); if (d.e) put(q.c.em || (q.c.em = PX.cv(q.c.width, q.c.height)), d.e); q.c.any = !!d.e; fin(q); }, fin = q => { q.c.v = (q.c.v || 0) + 1; q.c.ok = 1; q.c.busy = 0; }, here = q => { MODEL.D[q.m](q.p); PX.render(q.c, q.ox, q.oy, q.y, q.o); fin(q); };
  // lane 0: hero and herd, lane 1: bosses
  const ask = (lane, c, m, p, y, ox, oy, o) => { if (c.busy) return false; c.busy = 1; c.ox = ox; c.oy = oy; const q = { c, m, p, y, ox, oy, o }; if (!W.length) { here(q); return true; } const id = ++n; wait.set(id, q); W[lane].postMessage({ id, m, p, y, ox, oy, o, w: c.width, h: c.height }); return true; };
  const raw = (lane, m, p, y, w, h, ox, oy, o, old, cb) => { if (!W.length) { const c = raw.c || (raw.c = PX.cv(w, h)); c.any = 0; MODEL.D[m](p); PX.render(c, ox, oy, y, o); const r = PX.cut(c, old); cb(r.a, r.r, r.bb); return; } const id = ++n; wait.set(id, { cb }); W[lane].postMessage({ id, m, p, y, w, h, ox, oy, o, old, raw: 1 }); };
  return { raw, ask, idle: () => wait.size === 0, get workers() { return W.length; } };
})();
