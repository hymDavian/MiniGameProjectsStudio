const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};
function send(method, params = {}) {
  const id = (seq += 1);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
const evalJS = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};

await send('Runtime.enable');

const dump = await evalJS(`(() => {
  const btn = document.querySelector('[data-ui-id="hud.skillUpgrade.0"]');
  if (!btn) return { missing: true };
  const r = btn.getBoundingClientRect();
  const pts = [
    ['tl', r.left + 4, r.top + 4],
    ['center', r.left + r.width / 2, r.top + r.height / 2],
    ['br', r.right - 4, r.bottom - 4],
  ];
  const describe = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName, id: el.id, cls: String(el.className),
      action: el.dataset?.action || null,
      pointerEvents: cs.pointerEvents, position: cs.position, zIndex: cs.zIndex,
      rect: (() => { const b = el.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; })(),
    };
  };
  const out = [];
  for (const [name, x, y] of pts) {
    const hit = document.elementFromPoint(x, y);
    const chain = [];
    let cur = hit;
    while (cur && chain.length < 6) { chain.push(describe(cur)); cur = cur.parentElement; }
    out.push({ name, x: Math.round(x), y: Math.round(y), chain });
  }
  const btnCS = getComputedStyle(btn);
  return {
    btn: describe(btn),
    btnPointer: btnCS.pointerEvents,
    hits: out,
  };
})()`);
console.log(JSON.stringify(dump, null, 2));

ws.close();
