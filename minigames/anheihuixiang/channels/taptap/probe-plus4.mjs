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

await send('Page.enable');
await send('Runtime.enable');

// 给角色 3 点技能点并刷新 UI
const grant = await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  const p = g.app.store.get().profile;
  p.skillPoints = 3;
  g.world.notify();
  return { skillPoints: p.skillPoints, level: p.level, skills: p.skills };
})()`);
console.log('GRANT', JSON.stringify(grant));
await sleep(600);

// 加号几何 / 命中元素 / 节点是否稳定
const before = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  return btns.map((b) => {
    const r = b.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return {
      id: b.dataset.uiId, disabled: b.disabled, hidden: b.hidden,
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      cx: Math.round(cx), cy: Math.round(cy),
      hitSelf: hit === b,
      hitPath: hit ? (function elPath(x){ const out=[]; while(x && out.length<4){ out.push(x.tagName+'.'+String(x.className).slice(0,24)); x=x.parentElement; } return out.join(' < '); })(hit) : null,
      nodeKey: b.dataset.uiId,
    };
  });
})()`);
console.log('BEFORE', JSON.stringify(before, null, 2));

// 记录节点身份，200ms 后看是否被替换
const nodeIds = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  return btns.map((b) => b.dataset.uiId + '#' + (b.__nodeId || (b.__nodeId = Math.random().toString(36).slice(2,8))));
})()`);
await sleep(250);
const nodeIds2 = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  return btns.map((b) => b.dataset.uiId + '#' + b.__nodeId);
})()`);
console.log('NODE_STABLE', JSON.stringify({ before: nodeIds, after: nodeIds2 }));

// 找第一个可用的加号，派发真实鼠标按下/抬起
const target = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const b = btns.find((x) => !x.disabled && !x.hidden);
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { id: b.dataset.uiId, skillId: b.dataset.skillId, x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) };
})()`);
console.log('TARGET', JSON.stringify(target));

if (target) {
  const rankBefore = await evalJS(`(() => { const p = window.__DARK_ECHO__.app.store.get().profile; return p.skills[${JSON.stringify(target.skillId)}] || 0; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, x: target.x, y: target.y });
  await sleep(60);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, x: target.x, y: target.y });
  await sleep(500);
  const rankAfter = await evalJS(`(() => { const p = window.__DARK_ECHO__.app.store.get().profile; return p.skills[${JSON.stringify(target.skillId)}] || 0; })()`);
  const toast = await evalJS('document.body.innerText.match(/技能点|没有|等级|满级/g)');
  console.log('CLICK_RESULT', JSON.stringify({ rankBefore, rankAfter, upgraded: rankAfter > rankBefore, toast }));
}

ws.close();
