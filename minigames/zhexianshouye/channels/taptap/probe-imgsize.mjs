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
// 直接遍历所有 new Image 缓存不可得；用 performance 资源条目 + 新建 Image 读尺寸
const out = await evalJS(`(async () => {
  const urls = performance.getEntriesByType('resource').filter(e=>/field_night|mood_|town_dawn/.test(e.name)).map(e=>e.name);
  const sizes = [];
  for (const u of urls) {
    const img = new Image(); await new Promise(res=>{img.onload=res;img.onerror=res;img.src=u;});
    sizes.push({ f: u.split('/').pop().slice(0,34), w: img.naturalWidth, h: img.naturalHeight });
  }
  return { count: urls.length, sizes };
})()`);
console.log(JSON.stringify(out, null, 2));
ws.close();
