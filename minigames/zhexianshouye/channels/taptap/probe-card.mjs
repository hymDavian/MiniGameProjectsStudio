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
  const sheet = document.getElementById('sheet');
  const cards = Array.from(document.querySelectorAll('[class*="stage"]')).map(e => ({ tag: e.tagName, cls: e.className, text: (e.textContent||'').trim().slice(0,30) }));
  const btns = Array.from(document.querySelectorAll('button')).map(b => ({ t: (b.textContent||'').trim(), c: b.className }));
  return { tab: window.__ZHEXIAN__.session.tab, stageCards: cards, btns };
})()`);
console.log(JSON.stringify(d, null, 2));
ws.close();
