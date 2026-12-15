const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = ++seq; return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
await send('Runtime.enable');

const grid = await evalJS(`(() => {
  const btn = document.querySelector('[data-ui-id="hud.skillUpgrade.0"]');
  if (!btn) return { missing: true };
  const r = btn.getBoundingClientRect();
  const rows = [];
  for (let py = 0; py <= 8; py++) {
    let row = '';
    for (let px = 0; px <= 8; px++) {
      const x = r.left + (px / 8) * r.width;
      const y = r.top + (py / 8) * r.height;
      const hit = document.elementFromPoint(x, y);
      row += hit === btn ? '#' : '.';
    }
    rows.push(row);
  }
  // 同时读 span 几何
  const sp = btn.querySelector('span');
  const sb = sp.getBoundingClientRect();
  return { rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
    span: { x: Math.round(sb.left), y: Math.round(sb.top), w: Math.round(sb.width), h: Math.round(sb.height) }, grid: rows };
})()`);
console.log(JSON.stringify(grid, null, 2));
ws.close();
