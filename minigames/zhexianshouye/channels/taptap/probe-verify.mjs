const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails) }; return r.result.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.reload', { ignoreCache: true });
await new Promise((r) => setTimeout(r, 2500));
const boot = await evalJS(`!!window.__ZHEXIAN__`);
await evalJS(`[...document.querySelectorAll('button.sortie-btn')][0]?.click()`);
await new Promise((r) => setTimeout(r, 700));
await evalJS(`[...document.querySelectorAll('button.night-go')][0]?.click()`);
await new Promise((r) => setTimeout(r, 1200));
await evalJS(`(() => { const b=window.__ZHEXIAN__.session.battle; if(b){ for(const h of b.heroes){h.hp=h.maxHp;h.status='ready';} b.queue=[]; const k=['beast','fast','beast','hound']; for(let i=0;i<20;i++) b.queue.push({at:i*0.28,kind:k[i%4],x:30+(i*137)%320}); } })()`);
await new Promise((r) => setTimeout(r, 3000));
// 注入重建计数
await evalJS(`(() => { window.__rv={sheet:0,night:0,speed:0,pop:0}; for(const id of ['sheet','night','speed','pop']){ const el=document.getElementById(id); new MutationObserver((ms)=>{for(const m of ms) if(m.type==='childList'&&(m.addedNodes.length||m.removedNodes.length)) window.__rv[id]++;}).observe(el,{childList:true}); } })()`);
await new Promise((r) => setTimeout(r, 3000));
const out = await evalJS(`(() => { const b=window.__ZHEXIAN__.session.battle; return { boot:!!window.__ZHEXIAN__, phase:b.phase, enemies:b.enemies.length, heroes:b.heroes.length, projectiles:(b.projectiles||[]).length, rebuild:window.__rv }; })()`);
console.log(JSON.stringify(out, null, 2));
ws.close();
