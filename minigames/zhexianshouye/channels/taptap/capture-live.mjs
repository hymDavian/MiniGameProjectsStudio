// 复用已加载完成的 9333 页面直接截图（不 navigate / 不清档）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 9333;
const OUT = path.resolve(__dirname, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url));
if (!page) throw new Error('no 8812 page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(OUT, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`saved ${name}.png ${(fs.statSync(file).size / 1024).toFixed(0)}KB`);
};

const clickTab = (text) => evalJS(`(() => {
  const b = Array.from(document.querySelectorAll('.tabs button')).find((x) => (x.textContent || '').replace(/\\s+/g, '').includes(${JSON.stringify(text)}));
  if (!b) return false; b.click(); return true;
})()`);
const clickCard = () => evalJS(`(() => { const c = document.querySelector('.stage-card'); if (!c) return false; c.click(); return true; })()`);
const waitFor = async (text, ms = 20000) => { const s = Date.now(); while (Date.now() - s < ms) { if (await evalJS(`document.body.innerText.includes(${JSON.stringify(text)})`)) return true; await sleep(500); } return false; };

await send('Runtime.enable');
// 确认 UI 已挂载
const tabs = await evalJS(`document.querySelectorAll('.tabs button').length`);
console.log('tabs', tabs);
await sleep(800);

await shot('01-camp-march');

console.log('hero', await clickTab('英雄'));
await sleep(900);
await shot('02-camp-hero');

console.log('wall', await clickTab('城墙'));
await sleep(900);
await shot('03-camp-wall');

console.log('recruit', await clickTab('招募'));
await sleep(900);
await shot('04-camp-recruit');

console.log('march', await clickTab('出征'));
await waitFor('1-1 关');
await sleep(700);
console.log('sortie', await clickCard());
const inBattle = await waitFor('天黑了', 20000);
console.log('battle', inBattle);
await sleep(1200);
await shot('05-battle-dawn');

console.log('TEXT', await evalJS('document.body.innerText.slice(0, 260)'));
ws.close();
