// 激活 8812 标签到前台，等夜战敌人进场后截 06。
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
await send('Page.enable');
await send('Page.bringToFront');
await send('Emulation.setDeviceMetricsOverride', { width: 460, height: 920, deviceScaleFactor: 3, mobile: false, scale: 1 });

let withEnemy = false;
for (let i = 0; i < 40; i += 1) {
  const n = await evalJS(`window.__ZHEXIAN__.session.battle ? window.__ZHEXIAN__.session.battle.enemies.length : 0`);
  const nt = await evalJS(`window.__ZHEXIAN__.session.battle ? window.__ZHEXIAN__.session.battle.nightTime : 0`);
  if (n > 0) { withEnemy = true; console.log(`enemy=${n} nightTime=${nt.toFixed(2)}`); break; }
  console.log(`wait ${i} enemy=${n} nightTime=${nt.toFixed(2)}`);
  await sleep(500);
}
await sleep(3000);
const { data, metadata } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
fs.writeFileSync(path.join(OUT, '06-battle-night.png'), Buffer.from(data, 'base64'));
console.log(`saved 06-battle-night.png ${metadata?.width}x${metadata?.height} withEnemy=${withEnemy}`);
const st = await evalJS(`(() => { const b = window.__ZHEXIAN__.session.battle; return { phase: b.phase, nightTime: Math.round(b.nightTime*100)/100, enemies: b.enemies.length, gate: Math.ceil(b.gate) }; })()`);
console.log('BATTLE', JSON.stringify(st));
ws.close();
