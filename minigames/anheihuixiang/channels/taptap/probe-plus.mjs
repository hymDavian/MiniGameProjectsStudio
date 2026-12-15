import fs from 'node:fs';

const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
if (!page) throw new Error('no page');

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

await send('Page.enable');
await send('Runtime.enable');
await sleep(1500);

// 1. 公开句柄结构
const handle = await evalJS(`(() => {
  const g = window.__DARK_ECHO__ || {};
  return {
    ready: window.__DARK_ECHO_READY__,
    keys: Object.keys(g),
    appKeys: g.app ? Object.keys(g.app) : null,
    hasStore: !!(g.app && g.app.store),
    area: g.world && g.world.world && g.world.world.area,
  };
})()`);
console.log('HANDLE', JSON.stringify(handle, null, 2));

// 2. 角色与技能点快照
const snap = await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  const p = g.app.store.get().profile;
  if (!p) return { noProfile: true };
  return {
    level: p.level, skillPoints: p.skillPoints,
    classId: p.classId,
    skills: p.skills,
  };
})()`);
console.log('PROFILE', JSON.stringify(snap, null, 2));

// 3. HUD 加号按钮几何与命中元素
const plus = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  return btns.map((b, i) => {
    const r = b.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return {
      i, cls: b.className, id: b.dataset.uiId,
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      disabled: b.disabled, hidden: b.hidden,
      hit: hit ? hit.tagName + '.' + hit.className : null,
      hitIsSelf: hit === b,
    };
  });
})()`);
console.log('PLUS', JSON.stringify(plus, null, 2));

ws.close();
