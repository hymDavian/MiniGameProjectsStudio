import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pipelinePath = path.join(root, 'pipeline.json');
const KINDS = new Set(['ui', 'audio', 'vfx', 'characters', 'icons']);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function pipeline() {
  return readJson(pipelinePath);
}

function savePipeline(data) {
  writeJson(pipelinePath, data);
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

function hasFlag(name) {
  return process.argv.includes(name);
}

function gameById(data, id) {
  return data.games.find((game) => game.id === id);
}

function assertInside(parent, child) {
  const relative = path.relative(parent, child);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`路径越界：${child}`);
  }
}

function sha256(file) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(file));
  return hash.digest('hex');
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
  // 目标已被移动的断链 existsSync 为 false，必须用 lstat 判断条目本身是否存在。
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
  fs.symlinkSync(targetPath, linkPath, linkType());
  const through = path.join(linkPath, path.basename(targetPath) === 'h5' ? 'index.js' : 'Platform.lua');
  if (!fs.existsSync(through)) {
    throw new Error(`软链接已创建，但读不到目标文件：${through}`);
  }
}

function linkGame(game) {
  const gameRoot = path.resolve(root, game.path);
  const linkPath = path.join(gameRoot, game.platformLink);
  const targetPath = path.resolve(root, game.platformTarget);
  if (!fs.existsSync(gameRoot)) throw new Error(`子游戏目录不存在：${game.path}`);
  if (!fs.existsSync(targetPath)) throw new Error(`公共平台目录不存在：${game.platformTarget}`);
  recreateLink(linkPath, targetPath);
  const metaPath = path.join(gameRoot, '.pipeline', 'platform.link.json');
  writeJson(metaPath, {
    link: game.platformLink.replaceAll('\\', '/'),
    target: game.platformTarget,
    kind: linkType() === 'junction' ? 'junction' : 'symlink',
  });
  return linkPath;
}

function catalogFile() {
  return path.join(root, 'shared', 'art', 'catalog.json');
}

function artRoot() {
  return path.join(root, 'shared', 'art');
}

function manifestFile(game) {
  return path.join(root, game.path, 'art', 'manifest.json');
}

function readManifest(game) {
  const file = manifestFile(game);
  if (!fs.existsSync(file)) return { version: 1, copied: [] };
  return readJson(file);
}

function copyArt(game, assetId) {
  const catalog = readJson(catalogFile());
  const asset = catalog.assets.find((item) => item.id === assetId);
  if (!asset) throw new Error(`公共美术库没有 ${assetId}`);
  const source = path.resolve(artRoot(), asset.path);
  assertInside(artRoot(), source);
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) {
    throw new Error(`登记的文件不存在：${asset.path}`);
  }
  const destination = path.join(root, game.path, 'art', asset.path);
  assertInside(path.join(root, game.path, 'art'), destination);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
  const digest = sha256(destination);
  const manifest = readManifest(game);
  const record = {
    id: asset.id,
    path: asset.path,
    sha256: digest,
    copiedAt: new Date().toISOString(),
  };
  const index = manifest.copied.findIndex((item) => item.id === asset.id);
  if (index === -1) manifest.copied.push(record);
  else manifest.copied[index] = record;
  writeJson(manifestFile(game), manifest);
  return destination;
}

function promoteArt(game, fileArg, id, kind, title) {
  if (!KINDS.has(kind)) throw new Error(`kind 只能是 ${[...KINDS].join(', ')}`);
  if (!/^[a-z0-9]+(\.[a-z0-9]+)*$/.test(id)) {
    throw new Error('资源 id 使用小写字母、数字和点，例如 ui.button.primary');
  }
  const gameRoot = path.resolve(root, game.path);
  const source = path.resolve(gameRoot, fileArg);
  assertInside(gameRoot, source);
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) {
    throw new Error(`找不到要入库的文件：${fileArg}`);
  }
  const catalog = readJson(catalogFile());
  if (catalog.assets.some((item) => item.id === id)) {
    throw new Error(`公共库已有 ${id}，不要覆盖。换一个 id。`);
  }
  const ext = path.extname(source).toLowerCase();
  if (!ext || ext === '.json') throw new Error('入库文件需要图片、音频或模型扩展名');
  const leaf = id.startsWith(`${kind}.`) ? id.slice(kind.length + 1) : id;
  const filename = `${leaf.replaceAll('.', '-')}${ext}`;
  const relativePath = path.posix.join(kind, filename);
  const destination = path.join(artRoot(), kind, filename);
  assertInside(artRoot(), destination);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
  catalog.assets.push({
    id,
    kind,
    path: relativePath,
    title: title || id,
    sourceGame: game.id,
    sha256: sha256(destination),
  });
  writeJson(catalogFile(), catalog);
  return relativePath;
}

function scaffold(data, id, engine, title, platformName) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error('子游戏 id 使用小写字母、数字和短横线');
  }
  if (gameById(data, id)) throw new Error(`已经登记过 ${id}`);
  const gameRoot = path.join(root, 'minigames', id);
  if (fs.existsSync(gameRoot)) throw new Error(`目录已存在：minigames/${id}`);
  const game = engine === 'maker'
    ? {
        id,
        title,
        path: `minigames/${id}`,
        engine: 'maker',
        platforms: [platformName || 'taptap'],
        platformLink: 'scripts/vendor',
        platformTarget: 'shared/platform/maker',
      }
    : {
        id,
        title,
        path: `minigames/${id}`,
        engine: 'h5',
        platforms: [platformName || '233'],
        platformLink: 'vendor/platform',
        platformTarget: 'shared/platform/h5',
      };
  fs.mkdirSync(path.join(gameRoot, 'art', 'incoming'), { recursive: true });
  writeJson(path.join(gameRoot, 'minigame.json'), {
    id,
    title,
    engine: game.engine,
    platforms: game.platforms,
  });
  writeJson(path.join(gameRoot, 'art', 'manifest.json'), { version: 1, copied: [] });
  fs.writeFileSync(path.join(gameRoot, 'art', 'incoming', '.gitkeep'), '');
  if (engine === 'maker') {
    fs.mkdirSync(path.join(gameRoot, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(gameRoot, 'scripts', 'main.lua'), `local Platform = require("vendor.Platform")

function Start()
    if not Platform.Has("ads.rewarded") then
        error("公共平台接口没有挂上")
    end
end
`);
    fs.writeFileSync(path.join(gameRoot, '.gitignore'), `/scripts/vendor\n`);
  } else {
    fs.mkdirSync(path.join(gameRoot, 'src'), { recursive: true });
    fs.writeFileSync(path.join(gameRoot, 'src', 'platformHost.js'), `import { createMemoryHost } from '../vendor/platform/hosts.js';

// 233 工具链装进本目录、并读完 .233-agent/233-skill.md 之后，
// 把这里换成 createLeyuanHost，绑定该项目自己的 SDK。
export const host = createMemoryHost({ id: '233', iap: true });
`);
    fs.writeFileSync(path.join(gameRoot, 'src', 'main.js'), `import { createPlatform } from '../vendor/platform/index.js';
import { host } from './platformHost.js';

export function boot() {
  return createPlatform({ host }).ready();
}
`);
    fs.writeFileSync(path.join(gameRoot, '.gitignore'), `node_modules/\ndist/\n/vendor/platform\n`);
  }
  data.games.push(game);
  savePipeline(data);
  linkGame(game);
  return game;
}

function usage() {
  console.log(`用法：node tools/pipeline.mjs <命令>

  list
  link --game <id>
  link --all
  copy-art --game <id> --asset <资源id>
  promote-art --game <id> --file <子游戏内相对路径> --id <资源id> --kind <ui|audio|vfx|characters|icons> [--title 名称]
  new --game <id> --engine <h5|maker> --title <名称> [--platform 233|taptap]
  self-test
`);
}

async function selfTest() {
  const { createPlatform } = await import('../shared/platform/h5/index.js');
  const { createMemoryHost } = await import('../shared/platform/h5/hosts.js');
  const host = createMemoryHost({ iap: false });
  let grants = 0;
  host.showRewarded = async () => ({ ok: false, success: false, msg: 'closed' });
  const denied = createPlatform({ host });
  const failed = await denied.ads.showRewarded({ placement: 'revive' });
  if (failed.ok) throw new Error('失败广告被当成可发奖');
  host.showRewarded = async () => {
    grants += 1;
    return { success: true, msg: 'embed success' };
  };
  const rewarded = createPlatform({ host });
  const first = await rewarded.ads.showRewarded({ placement: 'revive' });
  const second = await rewarded.ads.showRewarded({ placement: 'revive' });
  if (!first.ok || grants !== 1) throw new Error('成功广告没有放行');
  if (second.ok || second.reason !== 'cooldown') throw new Error('冷却没有生效');
  const purchase = await rewarded.iap.purchase('gems');
  if (purchase.ok || purchase.reason !== 'capability_unavailable') {
    throw new Error('没有内购的平台仍允许购买');
  }

  const temp = path.join(root, '.pipeline-selftest');
  const probeId = 'icons.probe.coin';
  const probe = {
    id: '_probe',
    title: '探针',
    path: '.pipeline-selftest/game',
    engine: 'h5',
    platforms: ['233'],
    platformLink: 'vendor/platform',
    platformTarget: 'shared/platform/h5',
  };
  fs.rmSync(temp, { recursive: true, force: true });
  try {
    fs.mkdirSync(path.join(temp, 'game', 'art', 'incoming'), { recursive: true });
    fs.writeFileSync(path.join(temp, 'game', 'art', 'incoming', 'coin.png'), 'png-bytes');
    const promoted = promoteArt(probe, 'art/incoming/coin.png', probeId, 'icons', '探针币');
    const copied = copyArt(probe, probeId);
    if (sha256(copied) !== sha256(path.join(artRoot(), promoted))) {
      throw new Error('复制进子游戏的文件和公共库不一致');
    }
    linkGame(probe);
    const linked = fs.readFileSync(path.join(temp, 'game', 'vendor', 'platform', 'index.js'), 'utf8');
    if (!linked.includes('createPlatform')) throw new Error('软链接没有指向公共平台');
    console.log('self-test ok');
  } finally {
    const link = path.join(temp, 'game', 'vendor', 'platform');
    if (fs.existsSync(link)) fs.unlinkSync(link);
    const catalog = readJson(catalogFile());
    const next = catalog.assets.filter((item) => item.id !== probeId && item.id !== 'icons.probe.coin');
    if (next.length !== catalog.assets.length) {
      catalog.assets = next;
      writeJson(catalogFile(), catalog);
    }
    fs.rmSync(path.join(artRoot(), 'icons', 'probe-coin.png'), { force: true });
    fs.rmSync(path.join(artRoot(), 'icons', 'icons-probe-coin.png'), { force: true });
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main() {
  const command = process.argv[2];
  if (!command || command === 'help' || command === '--help') {
    usage();
    return;
  }
  const data = command === 'self-test' ? null : pipeline();
  if (command === 'list') {
    for (const game of data.games) {
      const mark = game.id === data.activeGame ? '*' : ' ';
      console.log(`${mark} ${game.id}\t${game.engine}\t${game.platforms.join(',')}\t${game.path}`);
    }
    if (!data.activeGame) console.log('activeGame 为空。开发某一款之前，在命令里写明 --game。');
    return;
  }
  if (command === 'self-test') {
    await selfTest();
    return;
  }
  if (command === 'link') {
    const games = hasFlag('--all')
      ? data.games
      : [gameById(data, arg('--game'))].filter(Boolean);
    if (!games.length) return fail('指定 --game <id>，或使用 --all');
    for (const game of games) {
      const linked = linkGame(game);
      console.log(`linked ${game.id} -> ${linked}`);
    }
    return;
  }
  if (command === 'copy-art') {
    const game = gameById(data, arg('--game'));
    const assetId = arg('--asset');
    if (!game || !assetId) return fail('用法：copy-art --game <id> --asset <资源id>');
    console.log(copyArt(game, assetId));
    return;
  }
  if (command === 'promote-art') {
    const game = gameById(data, arg('--game'));
    const fileArg = arg('--file');
    const id = arg('--id');
    const kind = arg('--kind');
    if (!game || !fileArg || !id || !kind) {
      return fail('用法：promote-art --game <id> --file <相对路径> --id <资源id> --kind <种类>');
    }
    console.log(promoteArt(game, fileArg, id, kind, arg('--title')));
    return;
  }
  if (command === 'new') {
    const id = arg('--game');
    const engine = arg('--engine');
    const title = arg('--title');
    if (!id || !title || (engine !== 'h5' && engine !== 'maker')) {
      return fail('用法：new --game <id> --engine h5|maker --title <名称>');
    }
    const game = scaffold(data, id, engine, title, arg('--platform'));
    console.log(`created ${game.path}`);
    return;
  }
  usage();
  fail(`未知命令：${command}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
