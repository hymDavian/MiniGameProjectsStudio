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
const res = await evalJS(`(()=>{ try{ const g=window.__DARK_ECHO__; const ui=g.ui; const bag=document.querySelector('[data-panel="inventory"]');
  const out={ state:g.app.store.get().state, hasUp:typeof ui.onUiPointerUp, hasDown:typeof ui.onUiPointerDown, hasRun:typeof ui.runAction, press:ui.uiPress, openPanel:g.app.store.get().ui.openPanel };
  if(bag){ const r=bag.getBoundingClientRect(); const evDown={target:bag, pointerId:9, clientX:r.left+r.width/2, clientY:r.top+r.height/2}; ui.onUiPointerDown(evDown); out.pressAfterDown=ui.uiPress?{id:ui.uiPress.pointerId, action:ui.uiPress.button.dataset.action}:null;
    const evUp={pointerId:9, clientX:r.left+r.width/2, clientY:r.top+r.height/2}; ui.onUiPointerUp(evUp); out.openPanelAfterUp=g.app.store.get().ui.openPanel; }
  return out; }catch(e){ return {err:String(e&&e.message||e), stack:e&&e.stack}; } })()`);
console.log(JSON.stringify(res,null,2));
ws.close();
