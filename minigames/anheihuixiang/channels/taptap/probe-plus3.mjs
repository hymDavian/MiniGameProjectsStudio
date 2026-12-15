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

const dump = await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  const own = (o) => o ? Object.getOwnPropertyNames(o).filter((k) => typeof o[k] === 'function') : [];
  return {
    worldOwn: own(g.world.world),
    systemsKeys: g.app.systems ? Object.keys(g.app.systems) : null,
    storeOwn: own(g.app.store),
    uiOwn: own(g.ui),
    storeKeys: g.app.store ? Object.keys(g.app.store) : null,
  };
})()`);
console.log(JSON.stringify(dump, null, 2));

// 直接看 store.get 返回的是不是 live 对象，以及有没有 set
const storeInfo = await evalJS(`(() => {
  const s = window.__DARK_ECHO__.app.store;
  const g = s.get();
  return { hasSet: typeof s.set, hasUpdate: typeof s.update, keys: Object.keys(g).slice(0, 20), profileKeys: Object.keys(g.profile || {}) };
})()`);
console.log('STORE', JSON.stringify(storeInfo, null, 2));

ws.close();
