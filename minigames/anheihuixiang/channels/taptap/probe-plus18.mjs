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

const data = await evalJS(`(() => {
  const dump = (sel) => Array.from(document.querySelectorAll(sel)).map((el)=>{ const r=el.getBoundingClientRect(); return { ui:el.dataset?.uiId||'', cls:String(el.className).slice(0,28), hidden:el.hidden, disabled:el.disabled, x:Math.round(r.left), y:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height) }; });
  const skills = dump('[data-mobile-skill]');
  const pluses = dump('[data-action="spendSkill"]');
  // 每个加号中心命中
  const hit = Array.from(document.querySelectorAll('[data-action="spendSkill"]')).map((b)=>{ const r=b.getBoundingClientRect(); if(r.width===0) return {ui:b.dataset.uiId, empty:true}; const h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return {ui:b.dataset.uiId, hit: h?h.tagName+'.'+String(h.className).slice(0,24):null}; });
  return { skills, pluses, hit };
})()`);
console.log('=== MOBILE LAYOUT ===');
console.log(JSON.stringify(data, null, 2));

const shot = await send('Page.captureScreenshot', { format: 'png' });
const fs = await import('node:fs');
fs.writeFileSync('G:\\MyProjects\\agent-work\\MiniGameProjects\\minigames\\anheihuixiang\\channels\\taptap\\mobile-plus2.png', Buffer.from(shot.data,'base64'));
ws.close();
