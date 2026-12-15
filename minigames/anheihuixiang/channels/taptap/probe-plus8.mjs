const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

// 先确认遮罩已藏
await evalJS(`(() => { const s = document.getElementById('de-boot-loading'); if (s) s.style.display = 'none'; })()`);

// 装探针：按钮自身 click、root 捕获阶段 click
const probe = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const b = btns.find((x) => !x.disabled && !x.hidden);
  if (!b) return { noBtn: true };
  window.__probe = { btnClicks: 0, rootClicks: 0, rootTarget: null };
  b.addEventListener('click', () => { window.__probe.btnClicks += 1; });
  document.getElementById('app').addEventListener('click', (e) => { window.__probe.rootClicks += 1; window.__probe.rootTarget = e.target.id || e.target.className || e.target.tagName; }, true);
  return { id: b.dataset.uiId, skillId: b.dataset.skillId, disabled: b.disabled, hidden: b.hidden };
})()`);
console.log('PROBE_BTN', JSON.stringify(probe));

// 1) DOM 合成 click
const r1 = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const b = btns.find((x) => !x.disabled && !x.hidden);
  b.click();
  return window.__probe;
})()`);
console.log('AFTER .click()', JSON.stringify(r1));
const after1 = await evalJS(`(() => { const p = window.__DARK_ECHO__.app.store.get().profile; return { skillPoints: p.skillPoints, skills: p.skills }; })()`);
console.log('STATE', JSON.stringify(after1));

// 2) 再用 CDP 真实鼠标
const t = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const b = btns.find((x) => !x.disabled && !x.hidden);
  const r = b.getBoundingClientRect();
  return { x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) };
})()`);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, x: t.x, y: t.y });
await new Promise((r) => setTimeout(r, 60));
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, x: t.x, y: t.y });
await new Promise((r) => setTimeout(r, 400));
console.log('AFTER CDP', JSON.stringify(await evalJS('window.__probe')));
const after2 = await evalJS(`(() => { const p = window.__DARK_ECHO__.app.store.get().profile; return { skillPoints: p.skillPoints, skills: p.skills }; })()`);
console.log('STATE2', JSON.stringify(after2));
ws.close();
