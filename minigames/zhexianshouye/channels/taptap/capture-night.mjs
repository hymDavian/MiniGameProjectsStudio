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

const phase = () => evalJS(`window.__ZHEXIAN__.session.battle ? window.__ZHEXIAN__.session.battle.phase : null`);
console.log('phase before', await phase());

// 点「天黑了」
const go = await evalJS(`(() => { const b = document.querySelector('button.night-go'); if (!b) return false; b.click(); return true; })()`);
console.log('night-go', go);

// 等进入 night
let night = false;
for (let i = 0; i < 20; i += 1) {
  if (await phase() === 'night') { night = true; break; }
  await sleep(500);
}
console.log('night', night);
await sleep(4000); // 等怪物与英雄交火展开

const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
  console.log('saved', name);
};
await shot('06-battle-night');
console.log('phase after', await phase());
console.log('TEXT', await evalJS('document.body.innerText.slice(0,200)'));
ws.close();
