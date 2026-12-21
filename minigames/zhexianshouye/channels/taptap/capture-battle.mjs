import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 9333;
const OUT = path.resolve(__dirname, 'screenshots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
await send('Runtime.enable');

// 等出征按钮挂载
let sortie = false;
for (let i = 0; i < 20; i += 1) {
  sortie = await evalJS(`(() => { const b = document.querySelector('button.sortie-btn'); if (!b) return false; b.click(); return true; })()`);
  if (sortie) break;
  await sleep(500);
}
console.log('sortie clicked', sortie);

const waitFor = async (text, ms = 20000) => { const s = Date.now(); while (Date.now() - s < ms) { if (await evalJS(`document.body.innerText.includes(${JSON.stringify(text)})`)) return true; await sleep(500); } return false; };
const inBattle = await waitFor('天黑了', 20000);
console.log('battle dawn', inBattle);
await sleep(1200);

const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
  console.log('saved', name);
};
await shot('05-battle-dawn');
console.log('TEXT', await evalJS('document.body.innerText.slice(0,260)'));
ws.close();
