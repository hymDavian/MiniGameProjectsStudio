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

const out = await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  const boot = document.getElementById('de-boot-loading');
  const btns = Array.from(document.querySelectorAll('[data-action]')).map((b) => ({
    ui: b.dataset.uiId, action: b.dataset.action, cls: String(b.className).slice(0, 40),
    disabled: b.disabled, hidden: b.hidden,
  }));
  const store = g ? g.app.store.get() : null;
  return {
    ready: window.__DARK_ECHO_READY__,
    bodyText: document.body.innerText.slice(0, 200),
    boot: boot ? { display: getComputedStyle(boot).display, visibility: getComputedStyle(boot).visibility, opacity: getComputedStyle(boot).opacity } : null,
    screen: store?.screen, state: store?.state, area: g?.world?.area,
    btns,
  };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close();
