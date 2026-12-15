const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
if (!page) { console.log('NO_PAGE'); process.exit(0); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
const send = (method, params = {}) => { const id = ++seq; return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); };
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: r.exceptionDetails.text }; return r.result.value; };
await send('Runtime.enable');
const res = await evalJS(`(()=>{ try{ const g=window.__DARK_ECHO__; if(!g) return {nogame:true}; const s=g.app.store.get(); const pick=(sel)=>{const el=document.querySelector(sel); if(!el) return null; const r=el.getBoundingClientRect(); return {x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)};};
  const bag=document.querySelector('[data-panel="inventory"]'); const br=bag?bag.getBoundingClientRect():null;
  return { screen:s.screen, state:s.state, openPanel:s.ui.openPanel, movePad:pick('#de-move-pad'), stick:pick('#de-move-zone'), bag:br?{x:Math.round(br.left),y:Math.round(br.top),w:Math.round(br.width),h:Math.round(br.height)}:null,
    bagHit:br?document.elementFromPoint(br.left+br.width/2,br.top+br.height/2)?.tagName+'.'+String(document.elementFromPoint(br.left+br.width/2,br.top+br.height/2).className).slice(0,24):null }; }catch(e){ return {err:String(e&&e.message||e)}; } })()`);
console.log(JSON.stringify(res,null,2));
ws.close();
