const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
if (!page) { console.log('NO PAGE'); process.exit(0); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
const send = (method, params = {}) => new Promise((res, rej) => { const id=++seq; pending.set(id,{resolve:res,reject:rej}); ws.send(JSON.stringify({id,method,params})); });
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: r.exceptionDetails.text }; return r.result.value; };
await send('Runtime.enable');
const state = await evalJS(`(()=>{ try{ const g=window.__DARK_ECHO__; if(!g) return {nogame:true}; const store=g.app&&g.app.store; const s=store&&store.get(); return {screen:s&&s.screen, state:s&&s.state, body:document.body.innerText.slice(0,120)};}catch(e){ return {err:String(e&&e.message||e)}; } })()`);
console.log(JSON.stringify(state,null,2));
ws.close();
