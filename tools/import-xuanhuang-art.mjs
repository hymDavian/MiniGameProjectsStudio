/**
 * 从《游戏人间 / Livingworld · 玄荒 pack》导入图标到 shared/art。
 * 用法：node tools/import-xuanhuang-art.mjs [--source <icons 目录>] [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { idPart, runImport, slug, walkFiles } from './art-import-helpers.mjs';

const DEFAULT_SOURCE = 'G:\\MyProjects\\gitee\\游戏人间\\Livingworld\\packs\\xuanhuang\\assets\\textures\\icons';

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : path.resolve(process.argv[i + 1] || fallback);
}

const sourceRoot = argValue('--source', DEFAULT_SOURCE);
const apply = !process.argv.includes('--dry-run');

const CATEGORIES = {
  items: { kind: 'icons', strip: /^item_/i, group: 'item', tags: ['rpg', 'item', 'xuanhuang'] },
  skills: { kind: 'icons', strip: /^skill_/i, group: 'skill', tags: ['rpg', 'skill', 'xuanhuang'] },
  status: { kind: 'icons', strip: /^buff_/i, group: 'status', tags: ['rpg', 'status', 'xuanhuang'] },
  techniques: { kind: 'icons', strip: /^tech_/i, group: 'technique', tags: ['rpg', 'technique', 'xuanhuang'] },
};

const entries = [];
for (const [dirName, cfg] of Object.entries(CATEGORIES)) {
  const dir = path.join(sourceRoot, dirName);
  const files = walkFiles(dir, { accept: (name) => /\.(png|webp|jpg|jpeg)$/i.test(name) });
  for (const src of files) {
    const original = path.basename(src);
    const ext = path.extname(original).toLowerCase();
    const stem = path.basename(original, path.extname(original));
    const key = idPart(stem.replace(cfg.strip, ''));
    const id = `icons.xh.${cfg.group}.${key}`;
    const fileStem = slug(stem);
    const rel = `icons/xh/${dirName}/xh-${fileStem}${ext}`;
    entries.push({
      src,
      id,
      kind: cfg.kind,
      rel,
      title: `玄荒·${original.replace(/\.[^.]+$/, '')}`,
      tags: cfg.tags,
    });
  }
}

if (!fs.existsSync(sourceRoot)) {
  console.error('找不到玄荒 icons 目录：', sourceRoot);
  process.exit(1);
}

runImport({
  sourceGame: 'xuanhuang',
  sourcePath: sourceRoot,
  entries,
  manifestName: 'xuanhuang-import.json',
  excluded: {},
  notes: {
    origin: 'Livingworld packs/xuanhuang/assets/textures/icons（items / skills / status / techniques）',
    naming: '公共库文件名 xh- 前缀，catalog id 前缀 icons.xh.',
  },
  apply,
});