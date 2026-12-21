const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails) }; return r.result.value; };
await send('Runtime.enable');

// 点章节卡出征
const c1 = await evalJS(`(() => { const b=[...document.querySelectorAll('button.sortie-btn')][0]; if(!b) return 'no-btn'; b.click(); return 'clicked'; })()`);
console.log('sortie:', c1);
await new Promise((r) => setTimeout(r, 800));
let st = await evalJS(`(() => { const s=window.__ZHEXIAN__.session; return { screen:s.screen, battle:s.battle? s.battle.phase:null, heroes:s.battle?s.battle.heroes.length:0 }; })()`);
console.log('after sortie:', JSON.stringify(st));

// 入夜按钮
const c2 = await evalJS(`(() => { const b=[...document.querySelectorAll('button.night-go')][0]; if(!b) return 'no-night-btn'; b.click(); return 'clicked-night'; })()`);
console.log('night:', c2);
await new Promise((r) => setTimeout(r, 1500));
st = await evalJS(`(() => { const s=window.__ZHEXIAN__.session; const b=s.battle; return { screen:s.screen, phase:b?b.phase:null, enemies:b?b.enemies.length:0, heroes:b?b.heroes.length:0 }; })()`);
console.log('after night:', JSON.stringify(st));
ws.close();
