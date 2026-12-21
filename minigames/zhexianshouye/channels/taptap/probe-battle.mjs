const PORT = 9333;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && /localhost:3010|127.0.0.1:8812/.test(t.url));
if (!page) { console.log('no game page'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } };
function send(method, params = {}) { const id = (seq += 1); return new Promise((res, rej) => { pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); }); }
const evalJS = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { err: JSON.stringify(r.exceptionDetails) }; return r.result.value; };
await send('Runtime.enable');
await send('Page.navigate', { url: 'http://localhost:3010/' });
await new Promise((r) => setTimeout(r, 3000));

// 注入帧采样钩子
await evalJS(`(() => {
  window.__frames = [];
  window.__peak = { enemies: 0, heroes: 0, projectiles: 0, fx: 0, floats: 0 };
  let last = performance.now();
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = function(cb) {
    return raf.call(window, (t) => {
      const dt = t - last; last = t;
      window.__frames.push(dt);
      const b = window.__ZHEXIAN__ && window.__ZHEXIAN__.session.battle;
      if (b) {
        const p = window.__peak;
        p.enemies = Math.max(p.enemies, b.enemies.length);
        p.heroes = Math.max(p.heroes, b.heroes.length);
        p.projectiles = Math.max(p.projectiles, (b.projectiles || []).length);
        p.fx = Math.max(p.fx, (b.fx || []).length);
        p.floats = Math.max(p.floats, (b.floats || []).length);
      }
      cb(t);
    });
  };
  return true;
})()`);

// 补体力并开战，再入夜
await evalJS(`window.__ZHEXIAN__.give('stamina', 999); window.__ZHEXIAN__.startBattle(); 'ok'`);
await new Promise((r) => setTimeout(r, 1200));
await evalJS(`window.__ZHEXIAN__.startNight(); 'ok'`);
await new Promise((r) => setTimeout(r, 10000));

const report = await evalJS(`(() => {
  const z = window.__ZHEXIAN__, b = z.session.battle;
  const f = window.__frames.slice().sort((a,b)=>a-b);
  const n = f.length;
  const q = (p) => f[Math.min(n-1, Math.floor(n*p))];
  const avg = f.reduce((a,c)=>a+c,0)/n;
  return {
    screen: z.session.screen, phase: b ? b.phase : null,
    frames: n,
    avgMs: +avg.toFixed(2), p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), p99: +q(0.99).toFixed(2), max: +f[n-1].toFixed(2),
    fps: +(1000/avg).toFixed(1),
    peak: window.__peak,
    now: { enemies: b?b.enemies.length:0, heroes: b?b.heroes.length:0, projectiles: b?(b.projectiles||[]).length:0, fx: b?(b.fx||[]).length:0, floats: b?(b.floats||[]).length:0 },
    step: window.__st ? +(window.__st.ms/window.__st.n).toFixed(3) : null,
    sync: window.__sy ? +(window.__sy.ms/window.__sy.n).toFixed(3) : null
  };
})()`);
console.log(JSON.stringify(report, null, 2));
ws.close();
