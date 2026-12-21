/**
 * 从子游戏《符文战》fuwenzhan/public 导入游戏素材到 shared/art：
 * 程序化美术部件（art/fx、props、terrain、units、sequence）、AI 序列帧（sprite）、
 * 生成图片素材（images、被引用的 generated 图集）、音效与宣传图。
 * 自动跳过 dist 构建副本、processed 重复图标与未被引用的 generated 缓存。
 * 用法：node tools/import-fuwenzhan-art.mjs [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { idPart, runImport, slug, WORKSPACE_ROOT, walkFiles } from './art-import-helpers.mjs';

const GAME_ID = 'fuwenzhan';
const PREFIX = 'fwz';
const publicRoot = path.join(WORKSPACE_ROOT, 'minigames', GAME_ID, 'public');
const apply = !process.argv.includes('--dry-run');

if (!fs.existsSync(publicRoot)) {
  console.error('找不到 public：', publicRoot);
  process.exit(1);
}

const entries = [];
const add = (src, id, kind, rel, title, tags) => entries.push({ src, id, kind, rel, title, tags });
const cleanStem = (stem) => stem.replace(/-[0-9a-f]{8,}$/i, '');
const isWebp = (n) => n.endsWith('.webp');
const toPosix = (p) => p.split(path.sep).join('/');

/* 素材清单：path -> slot，用于读取中文用途与分类 */
const manifestPath = path.join(publicRoot, 'data', 'asset_manifest.json');
const slotByPath = new Map();
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  for (const slot of manifest.slots || []) {
    if (slot.path) slotByPath.set(slot.path.replace(/^public\//, ''), slot);
  }
}

/* 1) art/fx、props、terrain、units、sequence */
for (const src of walkFiles(path.join(publicRoot, 'art', 'fx'), { accept: isWebp })) {
  const stem = path.basename(src, '.webp');
  add(src, `vfx.${PREFIX}.fx.${idPart(stem)}`, 'vfx', `vfx/${PREFIX}/fx/${slug(stem)}.webp`,
    `符文战·特效贴图·${stem}`, ['vfx', GAME_ID]);
}
for (const src of walkFiles(path.join(publicRoot, 'art', 'props'), { accept: isWebp })) {
  const stem = path.basename(src, '.webp');
  add(src, `terrain.${PREFIX}.prop.${idPart(stem)}`, 'terrain', `terrain/${PREFIX}/props/${slug(stem)}.webp`,
    `符文战·机关道具·${stem}`, ['terrain', 'prop', GAME_ID]);
}
for (const src of walkFiles(path.join(publicRoot, 'art', 'terrain'), { accept: isWebp })) {
  const stem = path.basename(src, '.webp');
  add(src, `terrain.${PREFIX}.tile.${idPart(stem)}`, 'terrain', `terrain/${PREFIX}/tiles/${slug(stem)}.webp`,
    `符文战·地形砖块·${stem}`, ['terrain', 'tile', GAME_ID]);
}

const artUnitsRoot = path.join(publicRoot, 'art', 'units');
if (fs.existsSync(artUnitsRoot)) {
  for (const unit of fs.readdirSync(artUnitsRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    const unitSlug = slug(unit);
    for (const src of walkFiles(path.join(artUnitsRoot, unit), { accept: isWebp })) {
      const clean = cleanStem(path.basename(src, '.webp'));
      add(src, `characters.${PREFIX}.unit.${idPart(unit)}.${idPart(clean)}`, 'characters',
        `characters/${PREFIX}/units/${unitSlug}/${slug(clean)}.webp`,
        `符文战·角色部件·${unit}·${clean}`, ['characters', 'parts', GAME_ID]);
    }
  }
}

const artSeqRoot = path.join(publicRoot, 'art', 'sequence');
if (fs.existsSync(artSeqRoot)) {
  for (const seq of fs.readdirSync(artSeqRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    const dir = path.join(artSeqRoot, seq);
    for (const src of walkFiles(dir)) {
      const name = path.basename(src);
      const ext = path.extname(name).toLowerCase();
      const stem = path.basename(name, ext);
      if (ext === '.png' || ext === '.webp') {
        add(src, `characters.${PREFIX}.sequence.${idPart(seq)}.${idPart(stem)}`, 'characters',
          `characters/${PREFIX}/sequence/${slug(seq)}/${slug(stem)}${ext}`,
          `符文战·动作序列帧·${seq}·${stem}`, ['characters', 'animation', GAME_ID]);
      } else if (ext === '.json') {
        add(src, `data.${PREFIX}.sequence.${idPart(seq)}.${idPart(stem)}`, 'data',
          `characters/${PREFIX}/sequence/${slug(seq)}/${slug(stem)}.json`,
          `符文战·动作序列帧配置·${seq}`, ['animation', 'metadata', GAME_ID]);
      }
    }
  }
}

/* 2) sprite/<pack>：AI 生成的序列帧包（图集 / 预览 / 参考图 / 动画配置） */
const spriteRoot = path.join(publicRoot, 'sprite');
if (fs.existsSync(spriteRoot)) {
  for (const pack of fs.readdirSync(spriteRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    const dir = path.join(spriteRoot, pack);
    for (const src of walkFiles(dir)) {
      const relInside = toPosix(path.relative(dir, src));
      const ext = path.extname(relInside).toLowerCase();
      const stemRel = relInside.slice(0, -ext.length);
      if (ext === '.webp' || ext === '.png') {
        add(src, `characters.${PREFIX}.sprite.${idPart(pack)}.${idPart(stemRel)}`, 'characters',
          `characters/${PREFIX}/sprites/${slug(pack)}/${relInside}`,
          `符文战·序列帧包·${pack}·${path.basename(relInside)}`, ['characters', 'animation', 'spritesheet', GAME_ID]);
      } else if (ext === '.json') {
        add(src, `data.${PREFIX}.sprite.${idPart(pack)}.${idPart(stemRel)}`, 'data',
          `characters/${PREFIX}/sprites/${slug(pack)}/${relInside}`,
          `符文战·序列帧配置·${pack}·${path.basename(relInside)}`, ['animation', 'metadata', GAME_ID]);
      }
    }
  }
}

/* 3) images/generated-assets：道具/装备/符文图标（去掉尾哈希） */
for (const src of walkFiles(path.join(publicRoot, 'images', 'generated-assets'), { accept: isWebp })) {
  const clean = cleanStem(path.basename(src, '.webp'));
  add(src, `icons.${PREFIX}.item.${idPart(clean)}`, 'icons', `icons/${PREFIX}/items/${slug(clean)}.webp`,
    `符文战·道具图标·${clean}`, ['icon', 'item', GAME_ID]);
}

/* 4) images/character、images/bg、images/icon：按清单分类归档 */
function classifyImage(src, relFromPublic) {
  const stem = path.basename(src, path.extname(src));
  const slot = slotByPath.get(relFromPublic);
  const cat = slot?.category || '';
  const key = idPart(slot?.id || stem);
  const label = slot?.purpose_zh || stem;
  const title = `符文战·${label}`;
  if (cat === 'background' || cat.includes('背景')) {
    return { id: `maps.${PREFIX}.scene.${key}`, kind: 'maps', rel: `maps/${PREFIX}/scenes/${key}.webp`, title, tags: ['map', 'background', GAME_ID] };
  }
  if (cat === 'icon') {
    return { id: `icons.${PREFIX}.icon.${key}`, kind: 'icons', rel: `icons/${PREFIX}/icon/${key}.webp`, title, tags: ['icon', GAME_ID] };
  }
  if (cat === 'character') {
    return { id: `characters.${PREFIX}.char.${key}`, kind: 'characters', rel: `characters/${PREFIX}/characters/${key}.webp`, title, tags: ['characters', GAME_ID] };
  }
  if (cat === 'game asset sheet') {
    return { id: `ui.${PREFIX}.sheet.${key}`, kind: 'ui', rel: `ui/${PREFIX}/sheets/${key}.webp`, title, tags: ['ui', 'sheet', GAME_ID] };
  }
  if (cat.includes('底板')) {
    return { id: `ui.${PREFIX}.panel.${key}`, kind: 'ui', rel: `ui/${PREFIX}/panels/${key}.webp`, title, tags: ['ui', 'panel', GAME_ID] };
  }
  if (cat === '法术贴图层') {
    return { id: `vfx.${PREFIX}.layer.${key}`, kind: 'vfx', rel: `vfx/${PREFIX}/layers/${key}.webp`, title, tags: ['vfx', 'layer', GAME_ID] };
  }
  return { id: `ui.${PREFIX}.misc.${key}`, kind: 'ui', rel: `ui/${PREFIX}/misc/${key}.webp`, title, tags: ['ui', GAME_ID] };
}

for (const sub of ['images/character', 'images/bg', 'images/icon']) {
  for (const src of walkFiles(path.join(publicRoot, sub), { accept: isWebp })) {
    const relFromPublic = toPosix(path.relative(publicRoot, src));
    const c = classifyImage(src, relFromPublic);
    add(src, c.id, c.kind, c.rel, c.title, c.tags);
  }
}

/* 5) generated/<uuid>/00.webp：只收游戏清单或美术文档明确引用的 8 张，其余视为缓存 */
const GENERATED_USED = {
  '3ef42a91-39c4-411c-b1c0-845ab2ecb0aa': { key: 'arena_backdrop_cel', kind: 'maps', dir: `maps/${PREFIX}/scenes`, label: '战斗与营地背景·遗迹石台' },
  '7d27884e-2d6c-40f6-b4af-944a2a9823dc': { key: 'visual-style-benchmark', kind: 'maps', dir: `maps/${PREFIX}/concepts`, label: '视觉风格基准样张' },
  '947caa2f-3809-47e0-898f-0fe68fb8489f': { key: 'melee-enemy-parts-sheet', kind: 'characters', dir: `characters/${PREFIX}/sheets`, label: '近战敌 7 部件图集' },
  'c18a0bb5-86bb-4b19-87a0-09b190c13ae5': { key: 'melee-enemy-keyframe', kind: 'characters', dir: `characters/${PREFIX}/concepts`, label: '近战敌全身关键帧参考' },
  'd97378a6-21c9-49b4-a76d-cc568fcda3ad': { key: 'fire-burst-frame', kind: 'vfx', dir: `vfx/${PREFIX}/frames`, label: '火系爆发单帧' },
  'e9ac192f-216d-45ac-9e3d-5144305e033e': { key: 'terrain-tiles-sheet', kind: 'terrain', dir: `terrain/${PREFIX}/sheets`, label: '地形砖图集' },
  'f0cf581a-a55e-439c-abf2-739f9f65c3c0': { key: 'props-parts-sheet', kind: 'terrain', dir: `terrain/${PREFIX}/sheets`, label: '机关与可破坏物图集' },
  'f620642a-fe86-4287-a39b-faca5524d846': { key: 'boss-warden-parts-sheet', kind: 'characters', dir: `characters/${PREFIX}/sheets`, label: 'BOSS 凝卫 6 部件图集' },
};
for (const [uuid, cfg] of Object.entries(GENERATED_USED)) {
  const src = path.join(publicRoot, 'generated', uuid, '00.webp');
  if (!fs.existsSync(src)) continue;
  add(src, `${cfg.kind}.${PREFIX}.${cfg.key.replace(/-/g, '_')}`, cfg.kind,
    `${cfg.dir}/${cfg.key}.webp`, `符文战·${cfg.label}`, [cfg.kind, 'generated', GAME_ID]);
}

/* 6) 音效 */
for (const src of walkFiles(path.join(publicRoot, 'audio', 'sfx'), { accept: (n) => /\.(wav|mp3|ogg|m4a)$/i.test(n) })) {
  const ext = path.extname(src).toLowerCase();
  const base = path.basename(src, ext);
  add(src, `audio.${PREFIX}.sfx.${idPart(base)}`, 'audio', `audio/${PREFIX}/sfx/${PREFIX}-sfx-${slug(base)}${ext}`,
    `符文战·音效·${base}`, ['sfx', GAME_ID]);
}

/* 7) 宣传参考 */
const coverDir = path.join(publicRoot, 'project-covers');
for (const src of walkFiles(coverDir, { accept: (n) => /\.(webp|png|jpg)$/i.test(n) })) {
  add(src, `promo.${PREFIX}.cover`, 'promo', `promo/${PREFIX}-promo-cover${path.extname(src).toLowerCase()}`,
    '符文战·宣传封面', ['promo', GAME_ID]);
}
const iconDir = path.join(publicRoot, 'project-icons');
for (const src of walkFiles(iconDir, { accept: (n) => /\.(webp|png|jpg)$/i.test(n) })) {
  add(src, `promo.${PREFIX}.icon`, 'promo', `promo/${PREFIX}-promo-icon${path.extname(src).toLowerCase()}`,
    '符文战·应用图标', ['promo', GAME_ID]);
}

runImport({
  sourceGame: GAME_ID,
  sourcePath: publicRoot,
  entries,
  manifestName: `${GAME_ID}-import.json`,
  excluded: {
    buildCopies: 'dist/、node_modules/、vendor/ 为构建或依赖副本',
    processed: 'images/processed 的圆角图标与 project-icons 重复',
    generatedCache: 'generated/ 下其余 10 个未被清单或文档引用的 uuid 目录视为生成缓存',
    projectData: 'public/data/*.json、public/audio/README.md 为工程数据/说明',
  },
  notes: {
    origin: `minigames/${GAME_ID}/public`,
    naming: `公共库文件名 ${PREFIX}- 前缀，路径 characters/${PREFIX}、icons/${PREFIX}、ui/${PREFIX}、vfx/${PREFIX}、terrain/${PREFIX}、maps/${PREFIX}、audio/${PREFIX}、promo/${PREFIX}-*；catalog 前缀按 kind + .${PREFIX}.`,
  },
  apply,
});