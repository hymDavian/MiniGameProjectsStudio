// 全自动录屏：CDP 驱动营地→出征→入夜，页面内 MediaRecorder 录 canvas 战斗画面。
// 产物：material/gameplay.webm（随后 ffmpeg 转 mp4）。
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const PORT = 9333;
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'material', 'gameplay.webm');
const REC_SECONDS = Number(process.env.REC_SECONDS || 24);

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url));
if (!page) { console.error('no game page on 8812'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails) }; return r.result.value; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Runtime.enable');

// 高清竖屏虚拟视口
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 2, mobile: true, fitWindow: false });
await sleep(500);

const status = async () => evalJS(`(() => {
  const z = window.__ZHEXIAN__; if (!z) return { boot:false };
  const b = z.session.battle;
  return { screen: z.session.screen, phase: b?b.phase:null, heroes: b?b.heroes.length:0, enemies: b?b.enemies.length:0, gate: b?Math.ceil(b.gate):null };
})()`);

// 1. 若在结算页，回营地
let st = await status();
console.log('start:', JSON.stringify(st));
if (st.screen === 'result') {
  await evalJS(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/回营地/.test(x.textContent)); if(b) b.click(); })()`);
  await sleep(800);
  st = await status();
  console.log('after home:', JSON.stringify(st));
}

// 2. 出征（第一章）
await evalJS(`(() => { const b=document.querySelector('button.sortie-btn'); if(b) b.click(); })()`);
await sleep(1000);
st = await status();
console.log('after sortie:', JSON.stringify(st));

// 3. 启动录制（布阵阶段开始，前几秒展示布阵/入夜）
const recStart = await evalJS(`(() => {
  const cv = document.querySelector('canvas');
  if (!cv) return 'no-canvas';
  const stream = cv.captureStream(30);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = () => { const blob = new Blob(chunks, { type: 'video/webm' }); const fr = new FileReader(); fr.onload = () => { window.__trailer = { url: fr.result, size: blob.size, type: blob.type }; }; fr.readAsDataURL(blob); };
  window.__rec = rec; window.__trailer = null;
  rec.start(250);
  return 'started ' + cv.width + 'x' + cv.height + ' ' + mime;
})()`);
console.log('recorder:', recStart);
await sleep(600);

// 4. 入夜
await evalJS(`(() => { const b=document.querySelector('button.night-go'); if(b) b.click(); })()`);
await sleep(1200);
st = await status();
console.log('after night:', JSON.stringify(st));

// 5. 自然夜战录制；怪少时补入队列，把接战拉长到 ≥15 秒
const replenish = async () => evalJS(`(() => {
  const b = window.__ZHEXIAN__.session.battle;
  if (!b || b.phase !== 'night') return 'not-night';
  if (b.enemies.length <= 3) {
    const kinds = ['beast', 'beast', 'fast'];
    for (let i = 0; i < 2; i++) b.queue.push({ at: b.nightTime + 1.2 + i * 0.8, kind: kinds[i % kinds.length] });
    b.queue.sort((a, z) => a.at - z.at);
  }
  return 'q' + b.queue.length + '/e' + b.enemies.length + '/gate' + Math.ceil(b.gate);
})()`);
for (let i = 0; i < REC_SECONDS; i += 3) {
  await sleep(3000);
  const rp = await replenish();
  st = await status();
  console.log(`t+${i+3}s:`, JSON.stringify(st), '|', rp);
}

// 6. 停止录制并取回 blob
await evalJS(`(() => { if (window.__rec && window.__rec.state !== 'inactive') window.__rec.stop(); })()`);
let trailer = null;
for (let i = 0; i < 20; i++) {
  trailer = await evalJS(`(() => window.__trailer ? { url: window.__trailer.url, size: window.__trailer.size, type: window.__trailer.type } : null)()`);
  if (trailer && trailer.url) break;
  await sleep(300);
}
if (!trailer || !trailer.url) { console.error('recorder blob empty'); process.exit(2); }

const b64 = trailer.url.split(',')[1];
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.from(b64, 'base64'));
console.log('saved:', OUT, (trailer.size / 1024).toFixed(1) + 'KB', trailer.type);

await send('Emulation.clearDeviceMetricsOverride');
ws.close();
