import fs from 'node:fs';
import path from 'node:path';

const PORT = 9333;
const OUT = path.resolve('channels/taptap/screenshots');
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
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};
const send = (method, params = {}) => {
  const id = (seq += 1);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
};
const evalJS = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.value;
};
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(OUT, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  console.log('saved', name, (fs.statSync(file).size / 1024).toFixed(0) + 'KB');
};

async function holdKey(key, code, keyCode, ms) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
}
async function tap(key, code, keyCode) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  await sleep(150);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
}

await send('Runtime.enable');
await send('Page.enable');

const kills = async () => {
  const t = await evalJS('document.body.innerText');
  const m = t?.match(/击杀\s*(\d+)/);
  return m ? Number(m[1]) : -1;
};

console.log('start kills', await kills());

const dirs = [
  ['d', 'KeyD', 68],
  ['s', 'KeyS', 83],
  ['d', 'KeyD', 68],
  ['s', 'KeyS', 83],
  ['a', 'KeyA', 65],
  ['w', 'KeyW', 87],
];

let found = false;
for (let round = 0; round < 10 && !found; round += 1) {
  const [k, code, kc] = dirs[round % dirs.length];
  await holdKey(k, code, kc, 2200);
  await sleep(400);
  await tap('f', 'KeyF', 70);
  await sleep(400);
  for (let i = 0; i < 5; i += 1) {
    await tap(' ', 'Space', 32);
    await sleep(250);
  }
  const n = await kills();
  console.log('round', round, 'kills', n);
  if (n > 0) found = true;
}

await sleep(600);
await shot('05-combat');

// 再补一张：开祝福面板，展示 Build 构筑
await tap('v', 'KeyV', 86);
await sleep(900);
await shot('06-build-panel');
ws.close();