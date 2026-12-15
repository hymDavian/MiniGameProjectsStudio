const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

await send('Page.enable');
await evalJS(`(() => { const s = document.getElementById('de-boot-loading'); if (s) s.style.display = 'none'; })()`);
await new Promise((r) => setTimeout(r, 300));

// 记录 pointerdown 目标与类型
const attach = await evalJS(`(() => {
  const root = document.getElementById('app');
  window.__pd = [];
  root.addEventListener('pointerdown', (e) => { window.__pd.push({ type: e.pointerType, target: e.target.id || e.target.className || e.target.tagName, x: e.clientX, y: e.clientY, defaultPrevented: e.defaultPrevented }); }, true);
  return true;
})()`);

const t = await evalJS(`(() => {
  const btns = Array.from(document.querySelectorAll('[data-action="spendSkill"]'));
  const b = btns.find((x) => !x.disabled && !x.hidden);
  const r = b.getBoundingClientRect();
  return { id: b.dataset.uiId, x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2), w: Math.round(r.width), h: Math.round(r.height), innerW: window.innerWidth, innerH: window.innerHeight };
})()`);
console.log('TARGET', JSON.stringify(t));

await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: t.x, y: t.y, pointerType: 'mouse' });
await new Promise((r) => setTimeout(r, 80));
await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, x: t.x, y: t.y, pointerType: 'mouse' });
await new Promise((r) => setTimeout(r, 80));
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, x: t.x, y: t.y, pointerType: 'mouse' });
await new Promise((r) => setTimeout(r, 400));

console.log('POINTERDOWN', JSON.stringify(await evalJS('window.__pd')));

const { data } = await send('Page.captureScreenshot', { format: 'png' });
import fs from 'node:fs';
fs.writeFileSync('G:/MyProjects/agent-work/MiniGameProjects/minigames/anheihuixiang/channels/taptap/plus-screen.png', Buffer.from(data, 'base64'));
console.log('shot saved');
ws.close();
