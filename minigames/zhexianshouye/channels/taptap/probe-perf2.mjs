const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails) }; return r.result.value; };
await send('Runtime.enable');

// 1. 注入观察者 + rAF 采样，并强制进入夜战堆怪
const init = await evalJS(`(() => {
  if (window.__perf2) { window.__perf2.reset(); return 'reuse'; }
  const stats = { gap: [], rebuild: { sheet: 0, night: 0, speed: 0, pop: 0 }, frames: 0, reset() { this.gap.length = 0; this.frames = 0; this.rebuild = { sheet: 0, night: 0, speed: 0, pop: 0 }; } };
  window.__perf2 = stats;
  const ids = ['sheet','night','speed','pop'];
  for (const id of ids) {
    const el = document.getElementById(id);
    new MutationObserver((muts) => {
      for (const m of muts) if (m.type === 'childList' && (m.addedNodes.length || m.removedNodes.length)) stats.rebuild[id] += 1;
    }).observe(el, { childList: true });
  }
  let last = performance.now();
  const loop = (now) => { stats.gap.push(now - last); last = now; stats.frames += 1; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);

  const b = window.__ZHEXIAN__.session.battle;
  b.phase = 'night'; b.nightTime = 0; b.time = 0;
  b.queue = [];
  const kinds = ['beast','fast','beast','hound'];
  for (let i = 0; i < 30; i++) b.queue.push({ at: i * 0.22, kind: kinds[i % kinds.length], x: 30 + (i * 137) % 320 });
  return { ok: true, heroes: b.heroes.length, phase: b.phase };
})()`);
console.log('init:', JSON.stringify(init));

await new Promise((r) => setTimeout(r, 4000));

const out = await evalJS(`(() => {
  const s = window.__perf2; const b = window.__ZHEXIAN__.session.battle;
  const g = s.gap.slice().sort((a, z) => a - z);
  const pct = (p) => g.length ? Math.round(g[Math.floor(g.length * p)] * 100) / 100 : 0;
  const avg = g.length ? Math.round(g.reduce((a, z) => a + z, 0) / g.length * 100) / 100 : 0;
  return {
    frames: s.frames,
    gapAvg: avg, gapP50: pct(0.5), gapP95: pct(0.95), gapMax: g.length ? Math.round(g[g.length-1]*100)/100 : 0,
    rebuild: s.rebuild,
    enemies: b.enemies.length, projectiles: (b.projectiles||[]).length, fx: (b.fx||[]).length, floats: (b.floats||[]).length,
    heroes: b.heroes.length, gate: Math.ceil(b.gate), food: b.food, wood: b.wood,
  };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close();
