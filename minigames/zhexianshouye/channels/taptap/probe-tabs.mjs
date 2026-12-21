const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /8812/.test(t.url)) || list.find((t) => t.type === 'page');
if (!page) throw new Error('no page');

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};
function send(method, params = {}) {
  const id = (seq += 1);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
const evalJS = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails) };
  return r.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
const errors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push('EXC: ' + JSON.stringify(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
  if (m.method === 'Log.entryAdded') errors.push('LOG: ' + m.params.entry.text);
});
await evalJS('localStorage.clear()');
await send('Page.navigate', { url: 'http://127.0.0.1:8812/index.html' });
await sleep(6000);

const dump = async (tag) => {
  const info = await evalJS(`(() => {
    const tabs = Array.from(document.querySelectorAll('.tabs button')).map(b => ({ t: (b.textContent||'').trim(), on: b.classList.contains('on'), c: b.className }));
    const cards = document.querySelectorAll('.stage-card').length;
    const app = document.getElementById('app');
    const fallback = document.getElementById('boot-fallback');
    return {
      url: location.href,
      bodyText: document.body.innerText.slice(0, 160),
      appChildren: app ? app.childElementCount : -1,
      appHtml: app ? app.innerHTML.slice(0, 300) : null,
      fallback: fallback ? fallback.textContent : null,
      tabs, cards,
    };
  })()`);
  console.log(`--- ${tag} ---`);
  console.log(JSON.stringify(info, null, 2));
  const zx = await evalJS(`(() => {
    const z = window.__ZHEXIAN__;
    if (!z) return { zx: false };
    return { zx: true, tab: z.session.tab, screen: z.session.screen, owned: z.account.owned, bank: z.account.bank, stamina: z.account.stamina };
  })()`);
  console.log('ZX', JSON.stringify(zx));
};
console.log('ERRORS', JSON.stringify(errors.slice(0, 10), null, 2));

await dump('initial march');
const shot0 = await send('Page.captureScreenshot', { format: 'png' });
const fs = await import('node:fs');
fs.writeFileSync(new URL('./screenshots/probe-check.png', import.meta.url), Buffer.from(shot0.data, 'base64'));
console.log('probe-check.png saved');
// 切到招募
await evalJS(`(() => { const t=Array.from(document.querySelectorAll('.tabs button')).find(b=>(b.textContent||'').includes('招募')); t && t.click(); })()`);
await sleep(800);
await dump('after recruit');
// 切回出征
await evalJS(`(() => { const t=Array.from(document.querySelectorAll('.tabs button')).find(b=>(b.textContent||'').trim()==='出征'); t && t.click(); })()`);
await sleep(800);
await dump('back march');

ws.close();
