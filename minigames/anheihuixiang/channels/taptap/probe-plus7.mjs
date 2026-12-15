const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

// 手动藏掉卡住的启动遮罩，只测按钮本身
await evalJS(`(() => { const s = document.getElementById('de-boot-loading'); if (s) s.style.display = 'none'; })()`);
await new Promise((r) => setTimeout(r, 300));

const target = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const b = btns.find((x) => !x.disabled && !x.hidden);
  if (!b) return null;
  const r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
  return { id: b.dataset.uiId, skillId: b.dataset.skillId, x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2), hitSelf: hit === b, hitTag: hit ? hit.tagName + '.' + String(hit.className).slice(0,30) : null };
})()`);
console.log('TARGET', JSON.stringify(target));

if (target) {
  const rankBefore = await evalJS(`(() => { const p = window.__DARK_ECHO__.app.store.get().profile; return p.skills[${JSON.stringify(target.skillId)}] || 0; })()`);
  const pointsBefore = await evalJS(`window.__DARK_ECHO__.app.store.get().profile.skillPoints`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, x: target.x, y: target.y });
  await new Promise((r) => setTimeout(r, 60));
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, x: target.x, y: target.y });
  await new Promise((r) => setTimeout(r, 500));
  const rankAfter = await evalJS(`(() => { const p = window.__DARK_ECHO__.app.store.get().profile; return p.skills[${JSON.stringify(target.skillId)}] || 0; })()`);
  const pointsAfter = await evalJS(`window.__DARK_ECHO__.app.store.get().profile.skillPoints`);
  const toast = await evalJS('document.body.innerText.match(/技能点已分配|没有可用技能点|需要等级|满级/g)');
  console.log('RESULT', JSON.stringify({ rankBefore, rankAfter, upgraded: rankAfter > rankBefore, pointsBefore, pointsAfter, toast }));
}
ws.close();
