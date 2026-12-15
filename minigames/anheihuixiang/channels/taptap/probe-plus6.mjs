const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8811')) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

const out = await evalJS(`(() => {
  const s = document.getElementById('de-boot-loading');
  if (!s) return { missing: true };
  const cs = getComputedStyle(s);
  const app = document.getElementById('app');
  const p = window.__DARK_ECHO__.app.store.get().profile;
  return {
    display: cs.display, visibility: cs.visibility, opacity: cs.opacity,
    pointerEvents: cs.pointerEvents, zIndex: cs.zIndex,
    dataStage: s.dataset.bootStage, dataActive: s.dataset.loadingActive,
    innerText: s.innerText.slice(0, 120),
    appLoadingState: app?.getAttribute('data-loading-state'),
    overlayRect: (() => { const b = s.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })(),
    overlayParent: s.parentElement?.id,
    profile: p ? { level: p.level, skillPoints: p.skillPoints } : null,
    loadingSnapshot: window.__DE_LOADING__ ? window.__DE_LOADING__.snapshot() : null,
  };
})()`);
console.log(JSON.stringify(out, null, 2));

// 对照：技能槽/药水按钮位置命中的是不是 overlay
const hits = await evalJS(`(() => {
  const pick = (sel) => { const b = document.querySelector(sel); if (!b) return null; const r = b.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return { sel, hit: h ? h.id || h.className || h.tagName : null, isOverlay: h?.id === 'de-boot-loading' }; };
  return [pick('#de-skillbar'), pick('#de-mobile-potions'), pick('#de-orbs'), pick('#de-aim-zone')];
})()`);
console.log('HITS', JSON.stringify(hits, null, 2));
ws.close();
