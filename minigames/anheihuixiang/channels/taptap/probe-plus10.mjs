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
await clickByText('选择此槽位'); await sleep(500);
await clickByText('狂战士'); await waitFor('选择一份回响祝福', 20000); await sleep(1000);
await clickByText('熔火之心'); await sleep(400);
await clickByText('进入地牢'); await sleep(9000);
await waitFor('暮林湖岸', 30000); await sleep(1500);
await clickByText('跳过'); await sleep(1000);

// 兜底给技能点
await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  const p = g.app.store.get().profile;
  p.skillPoints = 3;
  g.world.notify();
  return true;
})()`);

// 几何 + 命中链 + 样式
const dump = await evalJS(`(() => {
  const btn = document.querySelector('[data-ui-id="hud.skillUpgrade.0"]');
  if (!btn) return { missing: true };
  const r = btn.getBoundingClientRect();
  const cs = getComputedStyle(btn);
  const describe = (el) => {
    if (!el) return null;
    const c = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    return {
      tag: el.tagName, id: el.id, cls: String(el.className),
      action: el.dataset?.action || null,
      pe: c.pointerEvents, pos: c.position, z: c.zIndex,
      rect: { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) },
    };
  };
  const pts = [
    ['center', r.left + r.width / 2, r.top + r.height / 2],
    ['ring-top', r.left + r.width / 2, r.top + 6],
    ['ring-left', r.left + 6, r.top + r.height / 2],
  ];
  const hits = pts.map(([name, x, y]) => {
    const hit = document.elementFromPoint(x, y);
    const chain = [];
    let cur = hit;
    while (cur && chain.length < 7) { chain.push(describe(cur)); cur = cur.parentElement; }
    return { name, x: Math.round(x), y: Math.round(y), chain };
  });
  return {
    btn: describe(btn),
    btnDisplay: cs.display, btnVisibility: cs.visibility, btnOpacity: cs.opacity,
    disabled: btn.disabled, hidden: btn.hidden,
    btnRect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
    hits,
  };
})()`);
console.log('=== DUMP ===');
console.log(JSON.stringify(dump, null, 2));

// 捕获期事件探针
await evalJS(`(() => {
  window.__evLog = [];
  const root = document.getElementById('app') || document.body;
  ['pointerdown', 'mousedown', 'click', 'pointerup'].forEach((type) => {
    root.addEventListener(type, (e) => {
      const t = e.target;
      window.__evLog.push({ type, target: t ? (t.tagName + '.' + String(t.className).slice(0,30) + '#' + t.id) : 'null', action: t?.dataset?.action || null, pointerType: e.pointerType, button: e.button, defaultPrevented: e.defaultPrevented });
    }, true);
  });
  return true;
})()`);

if (!dump.missing) {
  const c = dump.hits[0];
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y });
  await sleep(60);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c.x, y: c.y, button: 'left', clickCount: 1 });
  await sleep(60);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c.x, y: c.y, button: 'left', clickCount: 1 });
  await sleep(300);
}

const evLog = await evalJS(`window.__evLog`);
const after = await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  const p = g.app.store.get().profile;
  const btn = document.querySelector('[data-ui-id="hud.skillUpgrade.0"]');
  return { skillPoints: p.skillPoints, skill: p.skills?.frenzy, btnTitle: btn?.title };
})()`);
console.log('=== EVENTS ===');
console.log(JSON.stringify(evLog, null, 2));
console.log('=== AFTER ===');
console.log(JSON.stringify(after, null, 2));

ws.close();
