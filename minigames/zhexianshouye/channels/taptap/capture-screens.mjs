// TapTap 商店截图：直连 CDP（9333），竖屏视口截取营地 / 城墙 / 招募 / 战斗布阵画面。
// 前置：serve-taptap-dist.mjs 起在 8812；独立 Edge 带 --remote-debugging-port=9333 打开该地址。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 9333;
const OUT = path.resolve(__dirname, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getPageTarget() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && /127\.0\.0\.1:8812/.test(t.url));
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
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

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

// 底部营地 tab：在 .tabs 容器内按文案点
const clickTab = (text) =>
  evalJS(`(() => {
    const tabs = document.querySelector('.tabs');
    if (!tabs) return false;
    const btns = Array.from(tabs.querySelectorAll('button'));
    const hit = btns.find((b) => (b.textContent || '').replace(/\\s+/g, '').includes(${JSON.stringify(text)}));
    if (!hit) return false;
    hit.click();
    return true;
  })()`);

// 章节卡片点击即触发出征（卡片空白处绑定 sortie，见 ui.js stage-card）
const clickSortie = () =>
  evalJS(`(() => {
    const card = document.querySelector('.stage-card');
    if (!card) return 'no stage-card';
    card.click();
    return true;
  })()`);

const hasText = (text) => evalJS(`document.body.innerText.includes(${JSON.stringify(text)})`);

async function waitFor(text, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await hasText(text)) return true;
    await sleep(500);
  }
  return false;
}

// 等待底部 tab 挂载（首帧 UI 可能延迟，需轮询）
async function waitForTabs(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const n = await evalJS(`document.querySelectorAll('.tabs button').length`);
    if (n > 0) return true;
    // 主动推一帧，触发 sync 重渲染
    await evalJS(`if (window.__ZHEXIAN__) { window.__ZHEXIAN__.session.rev = (window.__ZHEXIAN__.session.rev || 0) + 1; }`);
    await sleep(500);
  }
  return false;
}

await send('Page.enable');
await send('Runtime.enable');
// 竖屏视口：设计宽 460，高清 2x
await send('Emulation.setDeviceMetricsOverride', { width: 460, height: 920, deviceScaleFactor: 2, mobile: true });
// 清掉旧档，保证初始阵容 / 资源上镜
await evalJS('localStorage.clear()');
await send('Page.navigate', { url: 'http://127.0.0.1:8812/index.html' });
await sleep(2500);

const ready = await waitForTabs(30000);
console.log('tabs mounted', ready);
await sleep(1000);
await shot('01-camp-march');

console.log('hero tab', await clickTab('英雄'));
await sleep(900);
await shot('02-camp-hero');

console.log('wall tab', await clickTab('城墙'));
await sleep(900);
await shot('03-camp-wall');

console.log('recruit tab', await clickTab('招募'));
await sleep(900);
await shot('04-camp-recruit');

// 回出征首页，进入战斗布阵
console.log('back march', await clickTab('出征'));
await waitFor('1-1 关', 10000);
await sleep(700);
console.log('sortie', await clickSortie());
const inBattle = await waitFor('天黑了', 20000);
console.log('battle ready', inBattle);
await sleep(1200);
await shot('05-battle-dawn');

const state = await evalJS('document.body.innerText.slice(0, 300)');
console.log('--- body text ---');
console.log(state);
ws.close();
