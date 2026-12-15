import fs from 'node:fs';
import path from 'node:path';

const PORT = 9333;
const DIR = path.resolve('channels/taptap/video-frames');
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811'));
if (!page) throw new Error('game page not found');

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => {
  ws.onopen = r;
  ws.onerror = j;
});

let seq = 0;
const pending = new Map();
let frameIdx = 0;
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Page.screencastFrame') {
    frameIdx += 1;
    const file = path.join(DIR, `f-${String(frameIdx).padStart(5, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(msg.params.data, 'base64'));
    ws.send(JSON.stringify({ id: (seq += 1), method: 'Page.screencastFrameAck', params: { sessionId: msg.params.sessionId } }));
  }
};
const send = (method, params = {}) => {
  const id = (seq += 1);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
};

async function holdKey(key, code, keyCode, ms) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
}
async function tap(key, code, keyCode) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  await sleep(120);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
}

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1920,
  height: 1080,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(1200);
// 关闭可能残留的弹层（本局构筑等）
for (const k of ['Escape', 'Escape']) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await sleep(400);
}
const probe = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(path.resolve('channels/taptap/video-probe.png'), Buffer.from(probe.data, 'base64'));
const vp = await send('Runtime.evaluate', { expression: 'JSON.stringify([innerWidth, innerHeight])', returnByValue: true });
console.log('viewport', vp.result.value);
await send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 1920, maxHeight: 1080 });

const started = Date.now();
// 28 秒连续操作：走向火盆、交互点亮、反复攻击与位移
const moves = [
  ['d', 'KeyD', 68, 2600],
  ['w', 'KeyW', 87, 1800],
  ['d', 'KeyD', 68, 2200],
];
for (const [k, code, kc, ms] of moves) await holdKey(k, code, kc, ms);
await tap('f', 'KeyF', 70);
await sleep(600);
for (let i = 0; i < 8; i += 1) {
  await holdKey('s', 'KeyS', 83, 700);
  await tap(' ', 'Space', 32);
  await holdKey('a', 'KeyA', 65, 700);
  await tap(' ', 'Space', 32);
}
await holdKey('d', 'KeyD', 68, 2000);
await tap('f', 'KeyF', 70);
await sleep(800);

const elapsed = (Date.now() - started) / 1000;
await send('Page.stopScreencast');
console.log(`frames=${frameIdx} seconds=${elapsed.toFixed(1)} fps=${(frameIdx / elapsed).toFixed(1)}`);
fs.writeFileSync(path.join(DIR, 'meta.json'), JSON.stringify({ frames: frameIdx, seconds: elapsed }));
ws.close();