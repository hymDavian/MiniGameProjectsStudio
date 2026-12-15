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
await send('Page.enable'); await send('Runtime.enable');

// 手机视口 + 粗指针
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }] });
await evalJS('localStorage.clear()');
await send('Page.reload', { ignoreCache: true });
await sleep(3000);

const boot = await evalJS(`(() => ({ ready: !!window.__DARK_ECHO__, text: document.body.innerText.slice(0,120), screen: window.__DARK_ECHO__?.app?.store?.get()?.screen }))()`);
console.log('BOOT', JSON.stringify(boot));

// 若在菜单则走流程
await evalJS(`(() => { const g=window.__DARK_ECHO__; if(!g) return; g.world.enterDungeon(1); })()`);
await sleep(2000);

const dump = await evalJS(`(() => {
  const g = window.__DARK_ECHO__;
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const fmt = (el) => { if(!el) return null; const c=getComputedStyle(el); const b=el.getBoundingClientRect();
    return { tag:el.tagName, id:el.id, cls:String(el.className).slice(0,30), ui:el.dataset?.uiId||null, pe:c.pointerEvents, pos:c.position, z:c.zIndex,
      rect:{ x:Math.round(b.left), y:Math.round(b.top), w:Math.round(b.width), h:Math.round(b.height) } }; };
  return btns.map((btn) => {
    const r = btn.getBoundingClientRect();
    const hits = [['center', r.left+r.width/2, r.top+r.height/2], ['tl', r.left+3, r.top+3]].map(([n,x,y]) => {
      const h = document.elementFromPoint(x,y);
      return { n, x:Math.round(x), y:Math.round(y), hit: h ? fmt(h) : null };
    });
    return { btn: fmt(btn), disabled: btn.disabled, hidden: btn.hidden, hits };
  });
})()`);
console.log('=== MOBILE DUMP ===');
console.log(JSON.stringify(dump, null, 2));
ws.close();
