const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails) }; return r.result.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.reload', { ignoreCache: true });
await new Promise((r) => setTimeout(r, 2500));
await evalJS(`[...document.querySelectorAll('button.sortie-btn')][0]?.click()`);
await new Promise((r) => setTimeout(r, 700));
await evalJS(`[...document.querySelectorAll('button.night-go')][0]?.click()`);
await new Promise((r) => setTimeout(r, 600));

// 堆怪 + 英雄满血，延长接战
const setup = await evalJS(`(() => {
  const b = window.__ZHEXIAN__.session.battle;
  if (!b || b.phase !== 'night') return { phase: b && b.phase };
  for (const h of b.heroes) { h.hp = h.maxHp; h.status = 'ready'; }
  b.queue = [];
  const kinds = ['beast','fast','beast','hound'];
  for (let i=0;i<24;i++) b.queue.push({ at: i*0.3, kind: kinds[i%4], x: 30+(i*137)%320 });
  return { ok:true, heroes:b.heroes.length };
})()`);
console.log('setup:', JSON.stringify(setup));
await new Promise((r) => setTimeout(r, 4000));

const out = await evalJS(`(() => {
  const pm = window.__pm; const b = window.__ZHEXIAN__.session.battle;
  const n = Math.max(1, pm.n);
  const avg = {}; for (const k in pm.acc) avg[k] = Math.round(pm.acc[k]/n*1000)/1000;
  return { frames: pm.n, avgMs: avg, phase: b.phase, enemies: b.enemies.length,
    projectiles:(b.projectiles||[]).length, fx:(b.fx||[]).length, floats:(b.floats||[]).length, heroes:b.heroes.length };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close();
