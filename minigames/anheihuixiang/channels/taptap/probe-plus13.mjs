const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = ++seq; return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
await send('Runtime.enable');

const out = await evalJS(`(() => {
  const btn = document.querySelector('[data-ui-id="hud.skillUpgrade.0"]');
  if (!btn) return { missing: true };
  const r = btn.getBoundingClientRect();
  const cs = getComputedStyle(btn);
  const pts = [
    ['center', r.left + r.width / 2, r.top + r.height / 2],
    ['tl', r.left + 3, r.top + 3],
    ['top-mid', r.left + r.width / 2, r.top + 3],
    ['br', r.right - 3, r.bottom - 3],
  ];
  const fmt = (el) => {
    if (!el) return null;
    const c = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    return { tag: el.tagName, id: el.id, cls: String(el.className).slice(0, 40), pe: c.pointerEvents, pos: c.position, z: c.zIndex,
      rect: { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) } };
  };
  const hits = pts.map(([name, x, y]) => ({
    name, x: Math.round(x), y: Math.round(y),
    chain: document.elementsFromPoint(x, y).slice(0, 6).map(fmt),
  }));
  const kids = Array.from(btn.children).map((k) => ({ tag: k.tagName, cls: String(k.className), pe: getComputedStyle(k).pointerEvents, rect: (() => { const b = k.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; })() }));
  return {
    btn: fmt(btn),
    borderRadius: cs.borderRadius, overflow: cs.overflow, clipPath: cs.clipPath, transform: cs.transform,
    outline: cs.outlineWidth, background: cs.backgroundImage.slice(0, 60),
    children: kids, hits,
  };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close();
