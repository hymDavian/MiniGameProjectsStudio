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
await waitFor('新建角色', 45000); await sleep(1000);
await clickByText('选择此槽位'); await sleep(500);
await clickByText('狂战士'); await waitFor('选择一份回响祝福', 20000); await sleep(1000);
await clickByText('熔火之心'); await sleep(400);
await clickByText('进入地牢'); await sleep(9000);
await waitFor('暮林湖岸', 30000); await sleep(1500);
await clickByText('跳过'); await sleep(1000);

await evalJS(`(()=>{const g=window.__DARK_ECHO__;const p=g.app.store.get().profile;p.skillPoints=3;g.world.notify();return true})()`);
await sleep(300);

const before = await evalJS(`(()=>{const g=window.__DARK_ECHO__;const p=g.app.store.get().profile;const b=Array.from(document.querySelectorAll('[data-action="spendSkill"]')).find(x=>!x.disabled&&!x.hidden);return{points:p.skillPoints, rank:p.skills[b.dataset.skillId]||0, skillId:b.dataset.skillId, ui:b.dataset.uiId, press:g.ui.upgradePress};})()`);
console.log('BEFORE', JSON.stringify(before));

// 直接在真实按钮上派发 pointerdown + pointerup，走委托监听；不依赖 CDP 命中测试。
const up = await evalJS(`(()=>{const g=window.__DARK_ECHO__;const b=Array.from(document.querySelectorAll('[data-action="spendSkill"]')).find(x=>!x.disabled&&!x.hidden);const r=b.getBoundingClientRect();const cx=r.left+r.width/2, cy=r.top+r.height/2;
  b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:1,pointerType:'touch',bubbles:true,clientX:cx,clientY:cy}));
  b.dispatchEvent(new PointerEvent('pointerup',{pointerId:1,pointerType:'touch',bubbles:true,clientX:cx,clientY:cy}));
  return {pressAfter:g.ui.upgradePress, lastTouch:b.dataset.lastTouchAt, skillId:b.dataset.skillId};})()`);
await sleep(300);
const afterUp = await evalJS(`(()=>{const g=window.__DARK_ECHO__;const p=g.app.store.get().profile;return{points:p.skillPoints, rank:p.skills[${JSON.stringify(up.skillId)}]||0};})()`);

// 再补一个合成 click，验证 400ms 内不重复扣点。
await evalJS(`(()=>{const g=window.__DARK_ECHO__;const b=Array.from(document.querySelectorAll('[data-action="spendSkill"]')).find(x=>!x.disabled);b.click();return true;})()`);
await sleep(300);
const afterClick = await evalJS(`(()=>{const g=window.__DARK_ECHO__;const p=g.app.store.get().profile;return{points:p.skillPoints, skills:p.skills};})()`);

console.log('POINTERUP', JSON.stringify(up));
console.log('AFTER_UP', JSON.stringify(afterUp));
console.log('AFTER_CLICK', JSON.stringify(afterClick));
ws.close();
