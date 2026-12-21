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
const out = await evalJS(`(() => {
  const s = window.__ZHEXIAN__.session; const b = s.battle;
  return {
    busy: s.busy, phase: b.phase,
    heroes: b.heroes.map(h => ({ id: h.id, status: h.status, hp: Math.ceil(h.hp), x: Math.round(h.x), y: Math.round(h.y), cd: Math.round(h.cd*100)/100, hasKit: !!b.kits[h.id], branch: h.branch })),
    kits: Object.keys(b.kits || {}),
    enemies: b.enemies.slice(0,6).map(e => ({ kind: e.kind, hp: Math.ceil(e.hp), y: Math.round(e.y), x: Math.round(e.x) })),
    deploy: b.deploy, levels: b.levels, tech: b.tech,
  };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close();
