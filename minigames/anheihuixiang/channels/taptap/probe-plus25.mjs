const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
const send = (method, params = {}) => { const id = ++seq; return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); };
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exceptionDetails || r.exceptionDetails.text)); return r.result.value; };
const clickByText = (text) => evalJS(`(() => { const b=Array.from(document.querySelectorAll('button')).find(x=>(x.textContent||'').replace(/\\s+/g,' ').includes(${JSON.stringify(text)})); if(!b) return false; b.click(); return true; })()`);
const waitFor = async (text, ms=30000) => { const t0=Date.now(); while(Date.now()-t0<ms){ if(await evalJS(`document.body.innerText.includes(${JSON.stringify(text)})`)) return true; await sleep(500);} return false; };

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }] });
await evalJS('localStorage.clear()');
await send('Page.reload', { ignoreCache: true });
await waitFor('新建角色', 45000); await sleep(1000);
await clickByText('选择此槽位'); await sleep(500);
await clickByText('狂战士'); await waitFor('选择一份回响祝福', 20000); await sleep(1000);
await clickByText('熔火之心'); await sleep(400);
await clickByText('进入地牢'); await sleep(9000);
await waitFor('暮林湖岸', 30000); await sleep(1500);
await clickByText('跳过'); await sleep(1000);

const geo = await evalJS(`(()=>{ const bag=document.querySelector('[data-panel="inventory"]'); const r=bag?bag.getBoundingClientRect():null; const pad=document.querySelector('#de-move-pad'); const pr=pad?pad.getBoundingClientRect():null; return { bag:r?{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),w:Math.round(r.width),h:Math.round(r.height)}:null, pad:pr?{x:Math.round(pr.left+pr.width/2),y:Math.round(pr.top+pr.height/2),w:Math.round(pr.width),h:Math.round(pr.height)}:null }; })()`);
console.log('GEO', JSON.stringify(geo));

// 挂探针：在背包按钮及其祖先上记录各事件目标
await evalJS(`(()=>{ window.__ev=[]; const bag=document.querySelector('[data-panel="inventory"]');
  ['pointerdown','pointerup','touchstart','touchend','click'].forEach(t=>{ bag.addEventListener(t,e=>{ window.__ev.push({t, target:e.target.tagName+'.'+String(e.target.className).slice(0,18), pid:e.pointerId, pt:e.pointerType, defaultPrevented:e.defaultPrevented}); },true); });
  return true; })()`);

// 双指：第一指按摇杆，第二指点背包
if (geo.pad && geo.bag) {
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: geo.pad.x, y: geo.pad.y, radiusX: 12, radiusY: 12 }] });
  await sleep(120);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: geo.pad.x, y: geo.pad.y }, { id: 2, x: geo.bag.x, y: geo.bag.y, radiusX: 12, radiusY: 12 }] });
  await sleep(120);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id: 1, x: geo.pad.x, y: geo.pad.y }] });
  await sleep(120);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);
}
const ev = await evalJS(`window.__ev`);
const after = await evalJS(`(()=>{const g=window.__DARK_ECHO__;return{openPanel:g.app.store.get().ui.openPanel}})()`);
console.log('EVENTS', JSON.stringify(ev,null,2));
console.log('AFTER', JSON.stringify(after));
ws.close();
