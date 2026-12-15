/**
 * 小游戏可视化测试台 · 本地后端
 *
 * 纯 Node 内置模块实现，无第三方依赖。
 *  - 读取 registry.json（显式登记的运行入口）+ pipeline.json + minigames/ 目录扫描
 *  - vite  子游戏：拉起本地 Vite 开发服务器
 *  - static 子游戏：内置静态文件服务器直跑
 *  - maker 子游戏：通过 npx 拉起 TapTap Maker 本地预览
 *
 * 双击根目录「启动测试台.bat」即可打开本测试台。
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..');
const gamesRoot = path.join(root, 'minigames');
const registryPath = path.join(__dirname, 'registry.json');
const pipelinePath = path.join(root, 'pipeline.json');
const publicDir = path.join(__dirname, 'public');

const LAUNCHER_PORT = 4399;

// ---------- 基础工具 ----------

function readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pipeOutput(session, proc, onLine) {
  const chunks = [];
  const handle = (buffer) => {
    chunks.push(buffer);
    let text = Buffer.concat(chunks).toString('utf8');
    let idx;
    while ((idx = text.indexOf('\n')) >= 0) {
      const line = text.slice(0, idx);
      chunks.length = 0;
      text = text.slice(idx + 1);
      if (line.trim()) {
        pushLog(session, line);
        if (onLine) onLine(line);
      }
    }
    if (chunks.length) chunks.length = 0;
  };
  proc.stdout?.on('data', handle);
  proc.stderr?.on('data', handle);
}

// ---------- 注册表 / 项目扫描 ----------

function detectType(dir, pipelineEntry) {
  if (pipelineEntry?.engine === 'maker') return 'maker';
  const pkgPath = path.join(dir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const scripts = pkg.scripts || {};
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (scripts.dev && /vite/.test(scripts.dev)) return 'vite';
      if (deps.vite) return 'vite';
    } catch {
      /* 忽略损坏的 package.json */
    }
  }
  if (fs.existsSync(path.join(dir, 'index.html'))) return 'static';
  return 'unknown';
}

function loadDescriptors() {
  const pipeline = readJsonSafe(pipelinePath) || { games: [] };
  const registry = readJsonSafe(registryPath) || { games: [] };
  const regMap = new Map((registry.games || []).map((g) => [g.id, g]));
  const descriptors = new Map();

  const add = (id, title, dir, pipelineEntry) => {
    const reg = regMap.get(id);
    const type = reg?.type || detectType(dir, pipelineEntry);
    descriptors.set(id, {
      id,
      title: reg?.title || title || id,
      dir,
      type,
      preferredPort: Number(reg?.preferredPort || pipelineEntry?.port || 0),
      note: reg?.note || '',
      registered: Boolean(reg),
      engine: pipelineEntry?.engine || '',
      platforms: pipelineEntry?.platforms || [],
      exists: fs.existsSync(dir),
    });
  };

  for (const pg of pipeline.games || []) {
    add(pg.id, pg.title, path.join(root, pg.path), pg);
  }
  if (fs.existsSync(gamesRoot)) {
    for (const entry of fs.readdirSync(gamesRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (descriptors.has(entry.name)) continue;
      add(entry.name, entry.name, path.join(gamesRoot, entry.name), null);
    }
  }
  return [...descriptors.values()];
}

const descriptors = loadDescriptors();

// ---------- 会话管理 ----------

const sessions = new Map(); // id -> session

function createSession(desc) {
  return {
    id: desc.id,
    title: desc.title,
    dir: desc.dir,
    type: desc.type,
    note: desc.note,
    registered: desc.registered,
    status: 'stopped', // starting | running | stopped | error
    port: null,
    url: null,
    proc: null,
    staticServer: null,
    logs: [],
    error: '',
    startedAt: null,
  };
}

function pushLog(session, text, level = 'info') {
  const line = { t: Date.now(), text: String(text).trimEnd(), level };
  session.logs.push(line);
  if (session.logs.length > 600) session.logs.splice(0, session.logs.length - 600);
}

function getOrCreateSession(desc) {
  let session = sessions.get(desc.id);
  if (!session) {
    session = createSession(desc);
    sessions.set(desc.id, session);
  }
  return session;
}

// ---------- 端口分配 ----------

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.once('listening', () => s.close(() => resolve(true)));
    s.listen(port, '127.0.0.1');
  });
}

async function allocPort(preferred) {
  let p = preferred || 3000;
  for (let i = 0; i < 30; i++) {
    if (await portFree(p)) return p;
    p += 1;
  }
  throw new Error('无可用本地端口');
}

// ---------- 进程 / 服务启动 ----------

function killProc(proc) {
  if (!proc || !proc.pid) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { shell: true, stdio: 'ignore' });
  } else {
    proc.kill('SIGTERM');
  }
}

async function ensureDeps(session) {
  const bin = path.join(session.dir, 'node_modules', 'vite', 'bin', 'vite.js');
  if (fs.existsSync(bin)) return;
  pushLog(session, '未检测到 node_modules，开始安装依赖（pnpm）…');
  try {
    await runInstall(session, 'corepack pnpm install');
  } catch {
    pushLog(session, 'pnpm 安装失败，回退 npm install…', 'error');
    await runInstall(session, 'npm install');
  }
  if (!fs.existsSync(bin)) throw new Error('依赖安装后仍未找到 vite，请在游戏目录手动执行 install');
}

function runInstall(session, cmd) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, { cwd: session.dir, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    pipeOutput(session, proc);
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`依赖安装退出码 ${code}`))));
  });
}

async function waitHttpReady(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await new Promise((resolve, reject) => {
        const req = http.get(`http://127.0.0.1:${port}/`, (res) => {
          res.resume();
          resolve();
        });
        req.on('error', reject);
        req.setTimeout(1500, () => req.destroy(new Error('timeout')));
      });
      return;
    } catch {
      await sleep(300);
    }
  }
  throw new Error('等待服务就绪超时');
}

async function startVite(session, desc) {
  await ensureDeps(session);
  const port = await allocPort(desc.preferredPort || 3000);
  const viteBin = path.join(session.dir, 'node_modules', 'vite', 'bin', 'vite.js');
  pushLog(session, `启动 Vite 开发服务器：端口 ${port}`);
  const proc = spawn(process.execPath, [viteBin, '--port', String(port), '--host', '127.0.0.1'], {
    cwd: session.dir,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });
  session.proc = proc;
  pipeOutput(session, proc);
  proc.on('close', (code) => {
    if (session.status === 'starting' || session.status === 'running') {
      session.status = 'stopped';
      session.url = null;
      session.port = null;
      pushLog(session, `进程退出，退出码 ${code}`, code === 0 ? 'info' : 'error');
    }
  });
  await waitHttpReady(port, 20000);
  session.port = port;
  session.url = `http://127.0.0.1:${port}/`;
  session.status = 'running';
  pushLog(session, `已就绪：${session.url}`);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function createStaticServer(dir, port) {
  return http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    let filePath = path.normalize(path.join(dir, urlPath));
    if (!filePath.startsWith(dir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.stat(filePath, (err, stat) => {
      if (!err && stat.isDirectory()) filePath = path.join(filePath, 'index.html');
      fs.readFile(filePath, (readErr, data) => {
        if (readErr) {
          // SPA 兜底：无扩展名路径回退 index.html
          if (!path.extname(urlPath)) {
            fs.readFile(path.join(dir, 'index.html'), (e2, html) => {
              if (e2) {
                res.writeHead(404);
                res.end('Not Found');
              } else {
                res.writeHead(200, { 'Content-Type': MIME['.html'] });
                res.end(html);
              }
            });
            return;
          }
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
  });
}

async function startStatic(session, desc) {
  const port = await allocPort(desc.preferredPort || 3002);
  const server = createStaticServer(session.dir, port);
  await new Promise((resolve, reject) => {
    server.listen(port, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  session.staticServer = server;
  session.port = port;
  session.url = `http://127.0.0.1:${port}/`;
  session.status = 'running';
  pushLog(session, `静态服务已就绪：${session.url}`);
}

async function startMaker(session, desc) {
  pushLog(session, '启动 TapTap Maker 本地预览（首次运行需下载 @taptap/maker）…');
  const proc = spawn('npx', ['-y', '@taptap/maker@0.0.41', 'preview', '--target-dir', session.dir], {
    cwd: session.dir,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  session.proc = proc;
  let capturedUrl = '';
  let exitedCode = null;
  pipeOutput(session, proc, (line) => {
    const m = line.match(/https?:\/\/(127\.0\.0\.1|localhost):\d+[^\s]*/);
    if (m) capturedUrl = m[0];
  });
  proc.on('close', (code) => {
    exitedCode = code;
    if (session.status === 'starting' || session.status === 'running') {
      session.status = 'stopped';
      session.url = null;
      pushLog(session, `Maker 预览进程退出，退出码 ${code}`, code === 0 ? 'info' : 'error');
    }
  });
  await sleep(4000);
  if (exitedCode !== null) {
    session.status = 'error';
    session.error = `Maker 预览进程提前退出，退出码 ${exitedCode}`;
    return;
  }
  if (capturedUrl) session.url = capturedUrl;
  session.status = 'running';
  pushLog(session, capturedUrl ? `预览地址：${capturedUrl}` : 'Maker 预览窗口已由客户端拉起，请在预览窗口中查看游戏');
}

// ---------- 启停控制 ----------

async function startGame(desc) {
  const session = getOrCreateSession(desc);
  if (session.status === 'running' || session.status === 'starting') return session;
  session.error = '';
  session.logs = [];
  session.status = 'starting';
  session.startedAt = new Date().toISOString();
  try {
    if (!desc.exists) throw new Error('游戏目录不存在');
    if (session.type === 'vite') await startVite(session, desc);
    else if (session.type === 'static') await startStatic(session, desc);
    else if (session.type === 'maker') await startMaker(session, desc);
    else throw new Error('未识别的运行类型，无法启动（请在 registry.json 补充登记运行入口）');
  } catch (err) {
    session.status = 'error';
    session.error = err.message || String(err);
    pushLog(session, `启动失败：${session.error}`, 'error');
  }
  return session;
}

function stopGame(id) {
  const session = sessions.get(id);
  if (!session) return;
  if (session.staticServer) {
    session.staticServer.close();
    session.staticServer = null;
  }
  killProc(session.proc);
  session.proc = null;
  session.status = 'stopped';
  session.url = null;
  session.port = null;
  pushLog(session, '已停止');
}

function openBrowser(url) {
  if (!url) return;
  const isWin = process.platform === 'win32';
  const cmd = isWin
    ? `start "" "${url}"`
    : process.platform === 'darwin'
      ? `open "${url}"`
      : `xdg-open "${url}"`;
  spawn(cmd, { shell: true, detached: true, stdio: 'ignore' });
}

// ---------- API ----------

function snapshot() {
  return descriptors.map((d) => {
    const s = sessions.get(d.id);
    return {
      id: d.id,
      title: d.title,
      type: d.type,
      note: d.note,
      registered: d.registered,
      engine: d.engine,
      platforms: d.platforms,
      dir: path.relative(root, d.dir),
      exists: d.exists,
      status: s?.status || 'stopped',
      port: s?.port || null,
      url: s?.url || null,
      error: s?.error || '',
      startedAt: s?.startedAt || null,
      logCount: s?.logs.length || 0,
    };
  });
}

function sendJson(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean);
  // /api/games
  if (req.method === 'GET' && parts[1] === 'games' && parts.length === 2) {
    return sendJson(res, 200, { games: snapshot() });
  }
  // /api/games/:id/...
  if (parts[1] === 'games' && parts.length >= 3) {
    const id = decodeURIComponent(parts[2]);
    const desc = descriptors.find((d) => d.id === id);
    if (!desc) return sendJson(res, 404, { error: '未找到该游戏' });
    const action = parts[3];
    const session = sessions.get(id);

    if (req.method === 'POST' && action === 'start') {
      await startGame(desc);
      return sendJson(res, 200, { ok: true, status: sessions.get(id)?.status });
    }
    if (req.method === 'POST' && action === 'stop') {
      stopGame(id);
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === 'POST' && action === 'open') {
      if (!session?.url) return sendJson(res, 400, { error: '当前没有可打开的预览地址' });
      openBrowser(session.url);
      return sendJson(res, 200, { ok: true, url: session.url });
    }
    if (req.method === 'GET' && action === 'logs') {
      const cursor = Number(url.searchParams.get('cursor') || 0);
      const logs = (session?.logs || []).slice(cursor).map((l) => ({ ...l }));
      return sendJson(res, 200, { logs, cursor: cursor + logs.length });
    }
  }
  sendJson(res, 404, { error: '接口不存在' });
}

// ---------- 静态 UI ----------

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';
  let filePath = path.normalize(path.join(publicDir, pathname));
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      fs.readFile(path.join(publicDir, 'index.html'), (e2, html) => {
        if (e2) {
          res.writeHead(404);
          res.end('Not Found');
        } else {
          res.writeHead(200, { 'Content-Type': MIME['.html'] });
          res.end(html);
        }
      });
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------- 启动 ----------

async function listenFree(preferred) {
  let port = preferred;
  for (let i = 0; i < 20; i++) {
    if (await portFree(port)) return port;
    port += 1;
  }
  throw new Error('测试台端口被占用');
}

async function main() {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
      return serveStatic(req, res, url);
    } catch (err) {
      console.error(err);
      sendJson(res, 500, { error: err.message });
    }
  });

  const port = await listenFree(LAUNCHER_PORT);
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const launcherUrl = `http://127.0.0.1:${port}/`;
  console.log(`小游戏测试台已启动：${launcherUrl}`);
  openBrowser(launcherUrl);

  const shutdown = () => {
    for (const id of [...sessions.keys()]) stopGame(id);
    server.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('测试台启动失败：', err);
  process.exit(1);
});
