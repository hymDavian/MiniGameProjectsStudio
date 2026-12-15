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
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
await send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }] });
await evalJS('localStorage.clear(); true');
await send('Page.reload', { ignoreCache: true });
await sleep(6000);

const bootHidden = await evalJS(`(()=>{ const b=document.querySelector('#de-boot-loading'); if(b){ b.style.display='none'; } return !!b; })()`);
// 直接进地牢
await evalJS(`(()=>{ const g=window.__DARK_ECHO__; if(g&&g.world&&g.world.enterDungeon) g.world.enterDungeon(1); return true; })()`);
await sleep(1500);
const st = await evalJS(`(()=>{ const g=window.__DARK_ECHO__; const s=g.app.store.get(); return {screen:s.screen, state:s.state, points:s.profile&&s.profile.skillPoints, skills:s.profile&&s.profile.skills};})()`);
console.log('STATE', JSON.stringify(st));

const dump = await evalJS(`(()=>{
  const info = (el)=>{ const r=el.getBoundingClientRect(); const cs=getComputedStyle(el); return { ui:el.dataset.uiId||'', action:el.dataset.action||'', cls:String(el.className).slice(0,30), pe:cs.pointerEvents, op:cs.opacity, vis:cs.visibility, disp:cs.display, tr:cs.transform, left:cs.left, top:cs.top, x:Math.round(r.left), y:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height), hidden:el.hidden, disabled:el.disabled }; };
  const pluses = Array.from(document.querySelectorAll('[data-action="spendSkill"]')).map(info);
  const skills = Array.from(document.querySelectorAll('[data-skill-trigger]')).map(info);
  const overlay = Array.from(document.querySelectorAll('.de-mobile-potions, .de-pickup-btn, .de-aim, .de-joystick, .de-attack, .de-xpbar')).map(info);
  const hit = Array.from(document.querySelectorAll('[data-action="spendSkill"]')).map((b)=>{ const r=b.getBoundingClientRect(); if(!r.width) return {ui:b.dataset.uiId, empty:true}; const els=document.elementsFromPoint(r.left+r.width/2,r.top+r.height/2).map(e=>e.tagName+'.'+String(e.className).slice(0,20)); return {ui:b.dataset.uiId, chain:els}; });
  return { pluses, skills, overlay, hit };
})()`);
console.log(JSON.stringify(dump,null,2));
const shot = await send('Page.captureScreenshot', { format:'png' });
const fs = await import('node:fs');
fs.writeFileSync('G:\\MyProjects\\agent-work\\MiniGameProjects\\minigames\\anheihuixiang\\channels\\taptap\\mobile-plus3.png', Buffer.from(shot.data,'base64'));
ws.close();
