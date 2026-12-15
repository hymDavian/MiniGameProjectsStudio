/**
 * 从《噬渊回廊》导入可复用美术到 shared/art（不含立绘/语音/剧情图）。
 * 用法：node tools/import-shiyuanhuilang-art.mjs [--source G:\\path\\to\\shiyuanhuilang]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultSource = path.resolve(workspaceRoot, '..', '233', 'shiyuanhuilang');

function argSource() {
  const i = process.argv.indexOf('--source');
  if (i === -1) return defaultSource;
  return path.resolve(process.argv[i + 1] || defaultSource);
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function catalogIdForIcon(relFromIcons) {
  const base = path.basename(relFromIcons, '.svg');
  if (base.startsWith('ui_icon_')) return `icons.sy.ui.${base.slice('ui_icon_'.length)}`;
  if (base.startsWith('ui_')) return `icons.sy.ui.${base.slice(3)}`;
  if (base.startsWith('icon_skill_')) return `icons.sy.skill.${base.slice('icon_skill_'.length)}`;
  if (base.startsWith('icon_status_')) return `icons.sy.status.${base.slice('icon_status_'.length)}`;
  if (base.startsWith('icon_intent_')) return `icons.sy.intent.${base.slice('icon_intent_'.length)}`;
  return `icons.sy.misc.${base}`;
}

function catalogIdForAudio(rel) {
  const base = path.basename(rel, path.extname(rel));
  if (rel.includes('/skill/')) return `audio.sy.skill.${base}`;
  return `audio.sy.sfx.${base}`;
}

function catalogIdForScene(file) {
  const base = path.basename(file, path.extname(file));
  return `ui.sy.scene.${base}`;
}

function destName(id, ext) {
  const leaf = id.includes('.') ? id.split('.').slice(1).join('-') : id;
  return `${leaf.replaceAll('.', '-')}${ext}`;
}

function ensureCopy(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function collectIconSvgs(publicRoot) {
  const iconRoot = path.join(publicRoot, 'images', 'icons');
  const out = [];
  function walk(dir, rel = '') {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const st = fs.statSync(full);
      if (st.isDirectory()) {
        if (name === 'skill' || name === 'status' || name === 'intent') {
          walk(full, rel ? `${rel}/${name}` : name);
        }
        continue;
      }
      if (!name.endsWith('.svg') || name === '_slots.json') continue;
      out.push({ full, rel: rel ? `${rel}/${name}` : name });
    }
  }
  walk(iconRoot, '');
  return out;
}

function collectGenericSfx(publicRoot) {
  const sfxRoot = path.join(publicRoot, 'audio', 'sfx');
  const out = [];
  for (const name of fs.readdirSync(sfxRoot)) {
    const full = path.join(sfxRoot, name);
    if (fs.statSync(full).isFile() && name.endsWith('.m4a')) {
      out.push({ full, rel: name });
    }
  }
  const skillDir = path.join(sfxRoot, 'skill');
  if (fs.existsSync(skillDir)) {
    for (const name of fs.readdirSync(skillDir)) {
      if (!name.endsWith('.m4a')) continue;
      out.push({ full: path.join(skillDir, name), rel: `skill/${name}` });
    }
  }
  return out;
}

function collectScenes(publicRoot) {
  const sceneDir = path.join(publicRoot, 'images', 'scene');
  if (!fs.existsSync(sceneDir)) return [];
  return fs.readdirSync(sceneDir)
    .filter((n) => /\.webp$/i.test(n))
    .map((n) => ({ full: path.join(sceneDir, n), rel: n }));
}

function main() {
  const gameRoot = argSource();
  const publicRoot = path.join(gameRoot, 'public');
  if (!fs.existsSync(publicRoot)) {
    console.error('找不到 public：', publicRoot);
    process.exit(1);
  }

  const artRoot = path.join(workspaceRoot, 'shared', 'art');
  const catalogPath = path.join(artRoot, 'catalog.json');
  const catalog = fs.existsSync(catalogPath)
    ? JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
    : { version: 1, assets: [] };
  const byId = new Map(catalog.assets.map((a) => [a.id, a]));

  let added = 0;
  let updated = 0;

  for (const item of collectIconSvgs(publicRoot)) {
    const id = catalogIdForIcon(item.rel);
    const destRel = path.posix.join('icons', destName(id, '.svg'));
    const dest = path.join(artRoot, destRel);
    ensureCopy(item.full, dest);
    const digest = sha256(dest);
    const entry = {
      id,
      kind: 'icons',
      path: destRel.replace(/\\/g, '/'),
      title: id,
      sourceGame: 'shiyuanhuilang',
      license: 'project-internal',
      tags: ['rpg', 'svg', 'procedural'],
      sha256: digest,
    };
    if (byId.has(id)) updated += 1;
    else added += 1;
    byId.set(id, entry);
  }

  for (const item of collectGenericSfx(publicRoot)) {
    const id = catalogIdForAudio(item.rel);
    const destRel = path.posix.join('audio', destName(id, '.m4a'));
    const dest = path.join(artRoot, destRel);
    ensureCopy(item.full, dest);
    const digest = sha256(dest);
    const entry = {
      id,
      kind: 'audio',
      path: destRel.replace(/\\/g, '/'),
      title: id,
      sourceGame: 'shiyuanhuilang',
      license: 'project-internal',
      tags: ['rpg', 'sfx'],
      sha256: digest,
    };
    if (byId.has(id)) updated += 1;
    else added += 1;
    byId.set(id, entry);
  }

  for (const item of collectScenes(publicRoot)) {
    const id = catalogIdForScene(item.rel);
    const destRel = path.posix.join('ui', destName(id, '.webp'));
    const dest = path.join(artRoot, destRel);
    ensureCopy(item.full, dest);
    const digest = sha256(dest);
    const entry = {
      id,
      kind: 'ui',
      path: destRel.replace(/\\/g, '/'),
      title: id,
      sourceGame: 'shiyuanhuilang',
      license: 'project-internal',
      tags: ['dungeon', 'tile'],
      sha256: digest,
    };
    if (byId.has(id)) updated += 1;
    else added += 1;
    byId.set(id, entry);
  }

  catalog.assets = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  fs.writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');

  const manifest = {
    importedAt: new Date().toISOString(),
    sourceGame: 'shiyuanhuilang',
    sourcePath: publicRoot,
    added,
    updated,
    counts: {
      icons: collectIconSvgs(publicRoot).length,
      audio: collectGenericSfx(publicRoot).length,
      sceneTiles: collectScenes(publicRoot).length,
    },
    excluded: {
      voice: '角色语音，绑定英灵人设，不入库',
      characterEnemyImages: '立绘/敌怪立绘/装备图，玩法与题材绑定',
      battleFx: '战斗特效序列帧体积大且与技能 ID 强绑定',
      bgm: '曲目与噬渊氛围强绑定，其他游戏需单独选曲',
      animations: 'Spine/行走动画包按英雄 ID 组织，非通用',
    },
    usage: 'node tools/pipeline.mjs copy-art --game <id> --asset <catalog id>',
  };
  fs.mkdirSync(path.join(artRoot, 'sources'), { recursive: true });
  fs.writeFileSync(
    path.join(artRoot, 'sources', 'shiyuanhuilang-import.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8',
  );

  console.log(JSON.stringify(manifest, null, 2));
}

main();