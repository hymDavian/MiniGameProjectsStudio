import fs from 'node:fs';
import path from 'node:path';

const PORT = 9333;
const OUT = path.resolve('channels/taptap/screenshots');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getPageTarget() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  throw new Error('devtools target not found');
}

const page = await getPageTarget();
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

function send(method, params = {}) {
  const id = (seq += 1);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const evalJS = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};

const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(OUT, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  const size = fs.statSync(file).size;
  console.log(`saved ${name}.png ${(size / 1024).toFixed(0)}KB`);
  return file;
};

const clickByText = (text) =>
  evalJS(`(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const hit = btns.find((b) => (b.textContent || '').replace(/\\s+/g, ' ').includes(${JSON.stringify(text)}));
    if (!hit) return false;
    hit.click();
    return true;
  })()`);

const hasText = (text) =>
  evalJS(`document.body.innerText.includes(${JSON.stringify(text)})`);

async function waitFor(text, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await hasText(text)) return true;
    await sleep(500);
  }
  return false;
}

async function holdKey(key, code, keyCode, ms) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:8811/index.html' });
await sleep(2500);
// 清掉上次跑出来的存档，保证从「新建角色」开始
await evalJS('localStorage.clear()');
await send('Page.reload', { ignoreCache: true });

const ok = await waitFor('新建角色', 45000);
console.log('menu ready', ok);
await sleep(1200);
await shot('01-class-select');

console.log('pick slot', await clickByText('选择此槽位'));
await sleep(600);
console.log('pick class', await clickByText('狂战士'));
console.log('blessing', await waitFor('选择一份回响祝福', 20000));
await sleep(1200);
await shot('02-blessing');

// 必须先选一份祝福，「进入地牢」才可用
console.log('pick blessing', await clickByText('熔火之心'));
await sleep(500);
console.log('enter', await clickByText('进入地牢'));
await sleep(10000);
console.log('dungeon', await waitFor('暮林湖岸', 30000));
await sleep(2000);
console.log('skip tutorial', await clickByText('跳过'));
await sleep(1200);

// 探索：向右下移动，露出更多地形与怪物
await holdKey('d', 'KeyD', 68, 2600);
await sleep(300);
await holdKey('s', 'KeyS', 83, 1600);
await sleep(300);
await holdKey('d', 'KeyD', 68, 2200);
await sleep(1200);
await shot('03-dungeon-explore');

// 打一波：靠近目标并攻击
for (let i = 0; i < 8; i += 1) {
  await holdKey('d', 'KeyD', 68, 600);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
  await sleep(400);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
  await sleep(250);
}
await sleep(800);
await shot('04-dungeon-fight');

const state = await evalJS('document.body.innerText.slice(0, 400)');
console.log(state);
ws.close();