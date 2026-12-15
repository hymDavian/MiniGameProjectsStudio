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

const shot = await send('Page.captureScreenshot', { format: 'png' });
const fs = await import('node:fs');
const out = 'G:\\MyProjects\\agent-work\\MiniGameProjects\\minigames\\anheihuixiang\\channels\\taptap\\mobile-plus.png';
fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
const geo = await evalJS(`(()=>{const g=window.__DARK_ECHO__;const btns=Array.from(document.querySelectorAll('[data-action="spendSkill"]'));return {screen:g.app.store.get().screen, buttons:btns.map(b=>{const r=b.getBoundingClientRect();return{ui:b.dataset.uiId, hidden:b.hidden, disabled:b.disabled, x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)}})}})()`);
console.log(JSON.stringify(geo,null,2));
ws.close();
