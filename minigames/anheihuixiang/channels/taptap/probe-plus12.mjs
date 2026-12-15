const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = ++seq; return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
await send('Runtime.enable');

// 直接进入地牢并给点
await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  g.world.enterDungeon(1);
  const p = g.app.store.get().profile;
  p.skillPoints = 3;
  g.world.notify();
  return true;
})()`);
await sleep(2500);

const dump = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const describe = (el) => {
    if (!el) return null;
    const c = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    return { tag: el.tagName, id: el.id, cls: String(el.className), action: el.dataset?.action || null, ui: el.dataset?.uiId || null,
      pe: c.pointerEvents, pos: c.position, z: c.zIndex, rect: { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) } };
  };
  return btns.map((btn) => {
    const r = btn.getBoundingClientRect();
    const pts = [['center', r.left + r.width / 2, r.top + r.height / 2], ['tl', r.left + 4, r.top + 4], ['br', r.right - 4, r.bottom - 4]];
    const hits = pts.map(([name, x, y]) => {
      const hit = document.elementFromPoint(x, y);
      const chain = []; let cur = hit;
      while (cur && chain.length < 7) { chain.push(describe(cur)); cur = cur.parentElement; }
      return { name, x: Math.round(x), y: Math.round(y), chain };
    });
    return { btn: describe(btn), disabled: btn.disabled, hidden: btn.hidden, hits };
  });
})()`);
console.log('=== DUMP ===');
console.log(JSON.stringify(dump, null, 2));

// 捕获探针
await evalJS(`(() => {
  window.__evLog = [];
  const root = document.getElementById('app') || document.body;
  ['pointerdown', 'mousedown', 'click', 'pointerup'].forEach((type) => {
    root.addEventListener(type, (e) => {
      const t = e.target;
      window.__evLog.push({ type, target: t ? t.tagName + '.' + String(t.className).slice(0,28) + '#' + t.id : 'null', action: t?.dataset?.action || null, pointerType: e.pointerType, button: e.button, defaultPrevented: e.defaultPrevented });
    }, true);
  });
  return true;
})()`);

const first = dump[0];
if (first) {
  const c = first.hits[0];
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y });
  await sleep(80);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c.x, y: c.y, button: 'left', clickCount: 1 });
  await sleep(80);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c.x, y: c.y, button: 'left', clickCount: 1 });
  await sleep(300);
}

const evLog = await evalJS(`window.__evLog`);
const after = await evalJS(`(() => { const g = window.__DARK_ECHO__; const p = g.app.store.get().profile; return { skillPoints: p.skillPoints, skills: p.skills }; })()`);
console.log('=== EVENTS ===');
console.log(JSON.stringify(evLog, null, 2));
console.log('=== AFTER ===');
console.log(JSON.stringify(after, null, 2));
ws.close();
