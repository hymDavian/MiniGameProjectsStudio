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
const d = await evalJS(`(() => {
  const s = window.__ZHEXIAN__.session; const b = s.battle;
  return { screen: s.screen, phase: b ? b.phase : null, nightIndex: b ? b.nightIndex : null,
    enemies: b ? b.enemies.length : 0, heroes: b ? b.heroes.length : 0,
    projectiles: b ? (b.projectiles||[]).length : 0, fx: b ? (b.fx||[]).length : 0,
    floats: b ? (b.floats||[]).length : 0, deployed: b ? b.deploy.join(',') : window.__ZHEXIAN__.account.deployed.join(','),
    dpr: window.devicePixelRatio, innerW: innerWidth, innerH: innerHeight };
})()`);
console.log(JSON.stringify(d, null, 2));
ws.close();
