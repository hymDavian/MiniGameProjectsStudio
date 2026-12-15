const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
const send = (method, params = {}) => { const id = ++seq; return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); };
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: r.exceptionDetails.text }; return r.result.value; };
await send('Runtime.enable');
const res = await evalJS(`(()=>{ try{ const g=window.__DARK_ECHO__; if(!g) return {nogame:true}; const ui=g.ui; const s=g.app.store.get(); const btns=Array.from(document.querySelectorAll('[data-action="spendSkill"]')).map(b=>({ui:b.dataset.uiId, disabled:b.disabled, hidden:b.hidden, act:b.dataset.action, skill:b.dataset.skillId}));
  const info={ screen:s.screen, hasDown:typeof ui.onUpgradePointerDown, hasUp:typeof ui.onUpgradePointerUp, press:ui.upgradePress, points:s.profile&&s.profile.skillPoints, btns };
  // 直接手动调用 down/up
  const b=Array.from(document.querySelectorAll('[data-action="spendSkill"]')).find(x=>!x.disabled&&!x.hidden);
  if(b){ ui.onUpgradePointerDown({target:b, pointerId:7, pointerType:'touch', clientX:100, clientY:100}); info.afterDown=ui.upgradePress?{id:ui.upgradePress.pointerId, skill:ui.upgradePress.button.dataset.skillId}:null;
    ui.onUpgradePointerUp({pointerId:7, pointerType:'touch', clientX:100, clientY:100}); info.afterUp=ui.upgradePress; info.pointsAfterUp=g.app.store.get().profile.skillPoints; }
  return info; }catch(e){ return {err:String(e&&e.message||e), stack:e&&e.stack}; } })()`);
console.log(JSON.stringify(res,null,2));
ws.close();
