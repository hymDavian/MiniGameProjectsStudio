import fs from 'node:fs';

const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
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
const clickByText = (text) =>
  evalJS(`(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const hit = btns.find((b) => (b.textContent || '').replace(/\\s+/g, ' ').includes(${JSON.stringify(text)}));
    if (!hit) return false;
    hit.click();
    return true;
  })()`);
const waitFor = async (text, timeoutMs = 30000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evalJS(`document.body.innerText.includes(${JSON.stringify(text)})`)) return true;
    await sleep(500);
  }
  return false;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await evalJS('localStorage.clear()');
await send('Page.reload', { ignoreCache: true });
await waitFor('新建角色', 45000);
await sleep(1000);
console.log('slot', await clickByText('选择此槽位'));
await sleep(500);
console.log('class', await clickByText('狂战士'));
await waitFor('选择一份回响祝福', 20000);
await sleep(1000);
console.log('blessing', await clickByText('熔火之心'));
await sleep(400);
console.log('enter', await clickByText('进入地牢'));
await sleep(9000);
await waitFor('暮林湖岸', 30000);
await sleep(1500);
console.log('skip', await clickByText('跳过'));
await sleep(1000);

// 世界公开方法清单
const worldFns = await evalJS(`(() => {
  const w = window.__DARK_ECHO__.world.world;
  return Object.getOwnPropertyNames(Object.getPrototypeOf(w)).filter((k) => typeof w[k] === 'function');
})()`);
console.log('WORLD_FNS', JSON.stringify(worldFns));

const snap = await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  const p = g.app.store.get().profile;
  if (!p) return { noProfile: true };
  return { level: p.level, skillPoints: p.skillPoints, classId: p.classId, skills: p.skills, area: g.world.world.area };
})()`);
console.log('PROFILE', JSON.stringify(snap, null, 2));

const plus = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  return btns.map((b, i) => {
    const r = b.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return {
      i, id: b.dataset.uiId,
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      disabled: b.disabled, hidden: b.hidden,
      hitSelf: hit === b, hitTag: hit ? hit.tagName + '.' + String(hit.className).slice(0, 40) : null,
    };
  });
})()`);
console.log('PLUS', JSON.stringify(plus, null, 2));

ws.close();
