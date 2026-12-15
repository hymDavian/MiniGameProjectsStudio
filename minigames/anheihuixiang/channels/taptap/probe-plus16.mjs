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
const clickByText = (text) => evalJS(`(() => { const b=Array.from(document.querySelectorAll('button')).find(x=>(x.textContent||'').replace(/\\s+/g,' ').includes(${JSON.stringify(text)})); if(!b) return false; b.click(); return true; })()`);
const waitFor = async (text, ms=30000) => { const t0=Date.now(); while(Date.now()-t0<ms){ if(await evalJS(`document.body.innerText.includes(${JSON.stringify(text)})`)) return true; await sleep(500);} return false; };

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }] });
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

// 给技能点
await evalJS(`(()=>{const g=window.__DARK_ECHO__;const p=g.app.store.get().profile;p.skillPoints=3;g.world.notify();return true})()`);
await sleep(300);

const dump = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const fmt = (el) => { if(!el) return null; const c=getComputedStyle(el); const b=el.getBoundingClientRect();
    return { tag:el.tagName, id:el.id, cls:String(el.className).slice(0,34), ui:el.dataset?.uiId||null, pe:c.pointerEvents, pos:c.position, z:c.zIndex,
      rect:{ x:Math.round(b.left), y:Math.round(b.top), w:Math.round(b.width), h:Math.round(b.height) } }; };
  return btns.map((btn) => {
    const r = btn.getBoundingClientRect();
    const pts=[['center',r.left+r.width/2,r.top+r.height/2],['tl',r.left+3,r.top+3],['br',r.right-3,r.bottom-3]];
    const hits=pts.map(([n,x,y])=>{ const h=document.elementFromPoint(x,y); const chain=[]; let cur=h; while(cur&&chain.length<6){chain.push(fmt(cur));cur=cur.parentElement;} return {n,x:Math.round(x),y:Math.round(y),chain}; });
    return { btn:fmt(btn), disabled:btn.disabled, hidden:btn.hidden, hits };
  });
})()`);
console.log('=== MOBILE DUMP ===');
console.log(JSON.stringify(dump, null, 2));

// 事件探针
await evalJS(`(()=>{ window.__ev=[]; const root=document.getElementById('app')||document.body;
  ['pointerdown','touchstart','mousedown','click','pointerup'].forEach(t=>root.addEventListener(t,e=>{ const q=e.target;
    window.__ev.push({t, target:q?q.tagName+'.'+String(q.className).slice(0,26)+'#'+q.id:'null', action:q?.dataset?.action||null, pt:e.pointerType, button:e.button, pd:e.defaultPrevented}); },true));
  return true; })()`);

const first = dump.find(b=>!b.disabled && !b.hidden);
if (first) {
  const c = first.hits[0];
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1, radiusX: 12, radiusY: 12 }] });
  await sleep(90);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);
}
const ev = await evalJS(`window.__ev`);
const after = await evalJS(`(()=>{const g=window.__DARK_ECHO__;const p=g.app.store.get().profile;return{points:p.skillPoints,skills:p.skills}})()`);
console.log('=== EVENTS ==='); console.log(JSON.stringify(ev,null,2));
console.log('=== AFTER ==='); console.log(JSON.stringify(after,null,2));
ws.close();
