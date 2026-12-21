// 补截布阵(05)与夜战(06)高清图；复用当前已加载页面，不重载。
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
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 460, height: 920, deviceScaleFactor: 3, mobile: false, scale: 1 });

const shot = async (name) => {
  const { data, metadata } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
  console.log(`saved ${name}.png ${metadata?.width}x${metadata?.height}`);
};
const waitText = async (t, ms = 20000) => { const s = Date.now(); while (Date.now() - s < ms) { if (await evalJS(`document.body.innerText.includes(${JSON.stringify(t)})`)) return true; await sleep(500); } return false; };

// 确保在出征页
const tabOk = await evalJS(`(() => { const b = Array.from(document.querySelectorAll('.tabs button')).find(x => (x.textContent||'').includes('出征')); if(!b) return false; b.click(); return true; })()`);
console.log('tab march', tabOk);
await waitText('1-1 关'); await sleep(700);

let sortie = false;
for (let i = 0; i < 10; i += 1) {
  sortie = await evalJS(`(() => { const b = document.querySelector('button.sortie-btn'); if(!b) return false; b.click(); return true; })()`);
  if (sortie) break; await sleep(500);
}
console.log('sortie', sortie);
await waitText('天黑了', 20000);
await sleep(1200);
await shot('05-battle-dawn');

const goNight = await evalJS(`(() => { const b = document.querySelector('button.night-go'); if(!b) return false; b.click(); return true; })()`);
console.log('night-go', goNight);
let withEnemy = false;
for (let i = 0; i < 30; i += 1) {
  const n = await evalJS(`window.__ZHEXIAN__.session.battle ? window.__ZHEXIAN__.session.battle.enemies.length : 0`);
  if (n > 0) { withEnemy = true; break; }
  await sleep(500);
}
console.log('with enemy', withEnemy);
await sleep(3000);
await shot('06-battle-night');

const st = await evalJS(`(() => { const b = window.__ZHEXIAN__.session.battle; return b ? { phase: b.phase, nightTime: Math.round(b.nightTime*100)/100, enemies: b.enemies.length, gate: Math.ceil(b.gate) } : null; })()`);
console.log('BATTLE', JSON.stringify(st));
ws.close();
