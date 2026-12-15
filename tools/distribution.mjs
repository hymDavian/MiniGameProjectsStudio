import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pipelinePath = path.join(workspaceRoot, 'pipeline.json');
const distRoot = path.join(workspaceRoot, 'shared', 'distribution');

const DEFAULT_IAA_KEY = '718c5f0f7a12b191bf23f2070bb1f9174f0a3368fd83bbf30a8f5ea96bfdc94c';
const DEFAULT_IAP_KEY = '88ec9aa91929dd6e8a5acacfb3c25ba605fdb48ba4d5ea4c52f4e759cccd0e7e';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function arg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return '';
  return process.argv[index + 1] || '';
}

function gameById(data, id) {
  return data.games.find((game) => game.id === id);
}

function linkType() {
  return process.platform === 'win32' ? 'junction' : 'dir';
}

function removeLink(linkPath) {
  try {
    fs.unlinkSync(linkPath);
  } catch {
    fs.rmdirSync(linkPath);
  }
}

function recreateLink(linkPath, targetPath) {
  fs.mkdirSync(path.dirname(linkPath), { recursive: true });
  const absTarget = path.resolve(targetPath);
  if (!fs.existsSync(absTarget)) {
    throw new Error(`联接目标不存在：${absTarget}`);
  }
  // 目标被移动后的断链 existsSync 为 false，必须用 lstat 判断条目本身是否存在。
  let stat = null;
  try {
    stat = fs.lstatSync(linkPath);
  } catch {
    stat = null;
  }
  if (stat) {
    if (!stat.isSymbolicLink()) {
      throw new Error(`已存在普通目录，拒绝覆盖：${linkPath}`);
    }
    removeLink(linkPath);
  }
  fs.symlinkSync(absTarget, linkPath, linkType());
}

function copyTemplateTree(srcDir, destDir, vars) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const name of fs.readdirSync(srcDir)) {
    const src = path.join(srcDir, name);
    const dest = path.join(destDir, name);
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
      copyTemplateTree(src, dest, vars);
      continue;
    }
    const raw = fs.readFileSync(src, 'utf8');
    let text = raw;
    for (const [key, value] of Object.entries(vars)) {
      text = text.split(key).join(value);
    }
    fs.writeFileSync(dest, text);
  }
}

function detectRuntimeKeys(gameRoot) {
  const keys = { iaa: DEFAULT_IAA_KEY, iap: DEFAULT_IAP_KEY };
  const reward = path.join(gameRoot, 'src', 'services', 'RewardAdRuntime.js');
  const iap = path.join(gameRoot, 'src', 'services', 'IapRuntime.js');
  for (const [file, slot] of [[reward, 'iaa'], [iap, 'iap']]) {
    if (!fs.existsSync(file)) continue;
    const match = fs.readFileSync(file, 'utf8').match(/RUNTIME_KEY\s*=\s*'([^']+)'/);
    if (match) keys[slot] = match[1];
  }
  return keys;
}

function patchRuntimeKeys(adapterDir, keys) {
  const file = path.join(adapterDir, 'runtime-keys.js');
  if (!fs.existsSync(file)) return;
  let text = fs.readFileSync(file, 'utf8');
  text = text.replace('__IAA_RUNTIME_KEY__', keys.iaa);
  text = text.replace('__IAP_RUNTIME_KEY__', keys.iap);
  fs.writeFileSync(file, text);
}

function writeChannelMeta(channelDir, game) {
  writeJson(path.join(channelDir, 'channel.meta.json'), {
    gameId: game.id,
    title: game.title,
    engine: game.engine,
    scaffoldedAt: new Date().toISOString(),
  });
}

function initTapTap(game) {
  const gameRoot = path.resolve(workspaceRoot, game.path);
  const channelDir = path.join(gameRoot, 'channels', 'taptap');
  if (fs.existsSync(channelDir) && fs.readdirSync(channelDir).length > 0) {
    throw new Error(`已存在 channels/taptap，拒绝覆盖：${channelDir}`);
  }
  const keys = detectRuntimeKeys(gameRoot);
  const vars = {
    __GAME_ID__: game.id,
    __GAME_TITLE__: game.title,
  };
  copyTemplateTree(path.join(distRoot, 'templates', 'taptap'), channelDir, vars);
  patchRuntimeKeys(path.join(channelDir, 'adapter'), keys);
  writeChannelMeta(channelDir, game);
  linkTapTap(game);
  return channelDir;
}

function linkTapTap(game) {
  const gameRoot = path.resolve(workspaceRoot, game.path);
  const channelDir = path.join(gameRoot, 'channels', 'taptap');
  const publicDir = path.join(gameRoot, 'public');
  recreateLink(path.join(channelDir, 'src'), path.join(gameRoot, 'src'));
  if (fs.existsSync(publicDir)) {
    recreateLink(path.join(channelDir, 'public'), publicDir);
  }
}

function initHupu(game) {
  const gameRoot = path.resolve(workspaceRoot, game.path);
  const hupuDir = path.join(gameRoot, 'channels', 'hupu');
  const channelDir = path.join(hupuDir, 'game');
  if (fs.existsSync(channelDir) && fs.readdirSync(channelDir).length > 0) {
    throw new Error(`已存在 channels/hupu/game，拒绝覆盖：${channelDir}`);
  }
  fs.mkdirSync(path.join(hupuDir, 'activity'), { recursive: true });
  const operatorReadme = path.join(distRoot, 'hupu-operator', 'README.md');
  fs.copyFileSync(operatorReadme, path.join(hupuDir, 'README.md'));
  for (const name of ['activity.json.example', 'credentials.json.example']) {
    const src = path.join(distRoot, 'hupu-operator', name);
    const dest = path.join(hupuDir, name);
    if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
  }
  const keys = detectRuntimeKeys(gameRoot);
  const vars = {
    __GAME_ID__: game.id,
    __GAME_TITLE__: game.title,
  };
  copyTemplateTree(path.join(distRoot, 'templates', 'hupu-game'), channelDir, vars);
  patchRuntimeKeys(path.join(channelDir, 'adapter'), keys);
  writeChannelMeta(channelDir, game);
  fs.mkdirSync(path.join(channelDir, 'public-compact'), { recursive: true });
  fs.writeFileSync(path.join(channelDir, 'public-compact', '.gitkeep'), '');
  linkHupu(game);
  return channelDir;
}

function linkHupu(game) {
  const gameRoot = path.resolve(workspaceRoot, game.path);
  const channelDir = path.join(gameRoot, 'channels', 'hupu', 'game');
  const publicDir = path.join(gameRoot, 'public');
  recreateLink(path.join(channelDir, 'src'), path.join(gameRoot, 'src'));
  if (fs.existsSync(publicDir)) {
    recreateLink(path.join(channelDir, 'public'), publicDir);
  }
}

function scaffoldBuildKit(game) {
  const gameRoot = path.resolve(workspaceRoot, game.path);
  const buildDir = path.join(gameRoot, 'build');
  const viteChannelDest = path.join(buildDir, 'vite-channel.mjs');
  if (!fs.existsSync(viteChannelDest)) {
    fs.mkdirSync(buildDir, { recursive: true });
    fs.copyFileSync(
      path.join(distRoot, 'templates', 'build', 'vite-channel.mjs'),
      viteChannelDest,
    );
    console.log(`build vite-channel -> ${viteChannelDest}`);
  }
  const trimExampleDest = path.join(buildDir, 'publish-trim-dirs.example.json');
  if (!fs.existsSync(trimExampleDest)) {
    fs.copyFileSync(
      path.join(distRoot, 'templates', 'build', 'publish-trim-dirs.example.json'),
      trimExampleDest,
    );
  }
  const configDir = path.join(gameRoot, 'src', 'config');
  const genWrapper = path.join(gameRoot, 'scripts', 'gen-content-bundle.mjs');
  if (fs.existsSync(configDir) && !fs.existsSync(genWrapper)) {
    fs.mkdirSync(path.join(gameRoot, 'scripts'), { recursive: true });
    fs.writeFileSync(
      genWrapper,
      `import path from 'node:path';
import { spawnSync } from 'node:child_process';

const gameRoot = path.resolve(import.meta.dirname, '..');
const workspaceRoot = path.resolve(gameRoot, '../..');
const runner = path.join(workspaceRoot, 'shared', 'distribution', 'scripts', 'gen-content-bundle.mjs');
const result = spawnSync(process.execPath, [runner, gameRoot], { stdio: 'inherit' });
process.exit(result.status ?? 1);
`,
    );
    console.log(`scripts gen-content-bundle wrapper -> ${genWrapper}`);
  }
}

function init233Scaffold(game) {
  const gameRoot = path.resolve(workspaceRoot, game.path);
  const scriptsDir = path.join(gameRoot, 'scripts');
  const publishPath = path.join(gameRoot, 'publish.json');
  const packTemplate = path.join(distRoot, 'templates', '233', 'pack-h5.ps1.template');
  const packDest = path.join(scriptsDir, 'pack-h5.ps1');
  if (!fs.existsSync(packDest) && fs.existsSync(packTemplate)) {
    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.copyFileSync(packTemplate, packDest);
    console.log(`copied 233 pack script -> ${packDest}`);
  }
  if (!fs.existsSync(publishPath)) {
    const tpl = fs.readFileSync(path.join(distRoot, 'templates', '233', 'publish.template.json'), 'utf8');
    fs.writeFileSync(publishPath, tpl.split('__GAME_TITLE__').join(game.title));
    console.log(`created publish.json -> ${publishPath}`);
  } else {
    console.log(`publish.json 已存在，跳过：${publishPath}`);
  }
}

function registerChannels(game, channels) {
  const data = readJson(pipelinePath);
  const entry = gameById(data, game.id);
  if (!entry) return;
  const set = new Set(entry.distributionChannels || []);
  for (const ch of channels) set.add(ch);
  entry.distributionChannels = [...set];
  writeJson(pipelinePath, data);
}

function status(game) {
  const gameRoot = path.resolve(workspaceRoot, game.path);
  const rows = [];
  const taptap = path.join(gameRoot, 'channels', 'taptap');
  const hupu = path.join(gameRoot, 'channels', 'hupu', 'game');
  rows.push(['233', fs.existsSync(path.join(gameRoot, '.233-agent', '233-skill.md')) ? 'toolchain' : 'missing', gameRoot]);
  rows.push(['taptap', fs.existsSync(taptap) ? 'scaffold' : '—', taptap]);
  rows.push(['hupu', fs.existsSync(hupu) ? 'scaffold' : '—', hupu]);
  for (const [ch, state, p] of rows) {
    console.log(`${ch}\t${state}\t${p}`);
  }
}

function usage() {
  console.log(`用法：node tools/distribution.mjs <命令>

  status --game <id>
  scaffold-build --game <id>
  init --game <id> --channel <233|taptap|hupu|all>
  link --game <id> --channel <taptap|hupu|all>

说明与 zip 规则：shared/distribution/README.md
`);
}

function parseChannels(flagValue, defaultAll) {
  if (!flagValue) return defaultAll;
  if (flagValue === 'all') return defaultAll;
  return flagValue.split(',').map((s) => s.trim()).filter(Boolean);
}

function main() {
  const command = process.argv[2];
  if (!command || command === 'help' || command === '--help') {
    usage();
    return;
  }
  const data = readJson(pipelinePath);
  const gameId = arg('--game');
  const game = gameById(data, gameId);
  if (!game) return fail('请用 --game <id> 指定 pipeline.json 里已登记的子游戏');

  if (command === 'status') {
    status(game);
    return;
  }

  if (command === 'scaffold-build') {
    scaffoldBuildKit(game);
    console.log(`scaffold-build ok: ${game.id}`);
    return;
  }

  if (command === 'link') {
    const channels = parseChannels(arg('--channel'), ['taptap', 'hupu']);
    for (const ch of channels) {
      if (ch === 'taptap') linkTapTap(game);
      else if (ch === 'hupu') linkHupu(game);
      else return fail(`link 仅支持 taptap、hupu，收到：${ch}`);
      console.log(`linked ${ch} for ${game.id}`);
    }
    return;
  }

  if (command === 'init') {
    const channels = parseChannels(arg('--channel'), ['233', 'taptap', 'hupu']);
    const done = [];
    if (channels.some((ch) => ch === 'taptap' || ch === 'hupu' || ch === '233')) {
      scaffoldBuildKit(game);
    }
    if (channels.includes('233')) {
      init233Scaffold(game);
      done.push('233');
    }
    if (channels.includes('taptap')) {
      const dir = initTapTap(game);
      console.log(`taptap channel -> ${dir}`);
      done.push('taptap');
    }
    if (channels.includes('hupu')) {
      const dir = initHupu(game);
      console.log(`hupu channel -> ${dir}`);
      done.push('hupu');
    }
    registerChannels(game, done);
    console.log(`init ok: ${done.join(', ')}`);
    return;
  }

  usage();
  fail(`未知命令：${command}`);
}

main();