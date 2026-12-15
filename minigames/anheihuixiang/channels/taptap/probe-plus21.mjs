const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
if (!page) { console.log('NO_PAGE'); process.exit(0); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map(); const logs = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.text || JSON.stringify(m.params.exceptionDetails)); };
const send = (method, params = {}) => { const id = ++seq; return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); };
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: r.exceptionDetails.text }; return r.result.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.reload', { ignoreCache: true });
await sleep(6000);
const res = await evalJS(`(()=>{ try{ const g=window.__DARK_ECHO__; if(!g) return {nogame:true}; const ui=g.ui; const s=g.app.store.get(); return { screen:s.screen, hasUpDown: typeof ui.onUpgradePointerDown==='function', hasUpUp: typeof ui.onUpgradePointerUp==='function', hasUpCancel: typeof ui.onUpgradePointerCancel==='function', press: ui.upgradePress, points:s.profile&&s.profile.skillPoints, skills:s.profile&&s.profile.skills }; }catch(e){ return {err:String(e&&e.message||e)}; } })()`);
console.log('SMOKE', JSON.stringify(res, null, 2));
console.log('EXCEPTIONS', JSON.stringify(logs));
ws.close();
