const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url));
if (!page) { console.log('no game page'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails) }; return r.result.value; };
await send('Runtime.enable');

const out = await evalJS(`(() => {
  const z = window.__ZHEXIAN__; if (!z) return { boot:false };
  const s = z.session, b = s.battle;
  const cv = document.querySelector('canvas');
  return {
    boot: true, screen: s.screen, sub: s.sub,
    phase: b ? b.phase : null,
    heroes: b ? b.heroes.length : 0,
    enemies: b ? b.enemies.length : 0,
    queue: b ? b.queue.length : 0,
    gate: b ? Math.ceil(b.gate) : null,
    speed: s.battleSpeed,
    bank: z.account.bank, teeth: z.account.teeth, stamina: z.account.stamina,
    view: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, cv: cv ? [cv.width, cv.height] : null },
    tabs: [...document.querySelectorAll('button')].map(x=>x.textContent.trim()).filter(Boolean).slice(0,12)
  };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close();
