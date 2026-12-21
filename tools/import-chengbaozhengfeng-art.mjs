/**
 * 从子游戏《城堡争锋》chengbaozhengfeng/public 导入游戏素材到 shared/art。
 * 自动跳过 dist/channels 构建副本、screenshots、exports 宣传产物、processed 重复图与未引用的 generated 缓存。
 * 用法：node tools/import-chengbaozhengfeng-art.mjs [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { idPart, runImport, slug, WORKSPACE_ROOT, walkFiles } from './art-import-helpers.mjs';

const GAME_ID = 'chengbaozhengfeng';
const PREFIX = 'cbzf';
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

/* 1) 战局单位 / 建筑 / 城堡 / 技能图标：文件名带 10 位内容哈希，入库时去掉尾哈希 */
const gameRoot = path.join(publicRoot, 'images', 'game');
for (const src of walkFiles(path.join(gameRoot, 'units'), { accept: isWebp })) {
  const clean = cleanStem(path.basename(src, '.webp'));
  add(src, `characters.${PREFIX}.unit.${idPart(clean.replace(/^unit_/, ''))}`, 'characters',
    `characters/${PREFIX}/units/${slug(clean)}.webp`,
    `城堡争锋·单位·${clean}`, ['rpg', 'unit', GAME_ID]);
}
for (const src of walkFiles(path.join(gameRoot, 'buildings'), { accept: isWebp })) {
  const clean = cleanStem(path.basename(src, '.webp'));
  add(src, `characters.${PREFIX}.building.${idPart(clean.replace(/^bld_/, ''))}`, 'characters',
    `characters/${PREFIX}/buildings/${slug(clean)}.webp`,
    `城堡争锋·建筑·${clean}`, ['rpg', 'building', GAME_ID]);
}
for (const src of walkFiles(path.join(gameRoot, 'castles'), { accept: isWebp })) {
  const clean = cleanStem(path.basename(src, '.webp'));
  add(src, `characters.${PREFIX}.castle.${idPart(clean.replace(/^castle_/, ''))}`, 'characters',
    `characters/${PREFIX}/castles/${slug(clean)}.webp`,
    `城堡争锋·城堡·${clean}`, ['rpg', 'castle', GAME_ID]);
}
for (const src of walkFiles(path.join(gameRoot, 'skills'), { accept: isWebp })) {
  const clean = cleanStem(path.basename(src, '.webp'));
  add(src, `icons.${PREFIX}.skill.${idPart(clean.replace(/^skill_/, ''))}`, 'icons',
    `icons/${PREFIX}/skills/${slug(clean)}.webp`,
    `城堡争锋·技能图标·${clean}`, ['rpg', 'skill', GAME_ID]);
}

/* 2) 角色/英雄/攻击动作/特效立绘（images/character，全部为素材清单登记项） */
for (const src of walkFiles(path.join(publicRoot, 'images', 'character'), { accept: isWebp })) {
  const stem = path.basename(src, '.webp');
  add(src, `characters.${PREFIX}.char.${idPart(stem)}`, 'characters',
    `characters/${PREFIX}/character/${slug(stem)}.webp`,
    `城堡争锋·角色素材·${stem}`, ['characters', 'generated', GAME_ID]);
}

/* 3) 根目录散图（清单里有语义 id 的 4 张） */
const rootImageMap = [
  ['images/_-_2026-08-06T143622.403.png', 'icons.cbzf.item.coin', 'icons', 'icons/cbzf/items/coin.png', '城堡争锋·金币图标'],
  ['images/_.png', 'icons.cbzf.item.chest', 'icons', 'icons/cbzf/items/chest.png', '城堡争锋·宝箱图标'],
  ['images/_ (1).png', 'icons.cbzf.item.gem', 'icons', 'icons/cbzf/items/gem.png', '城堡争锋·宝石图标'],
  ['images/forge-golden-flame.png', 'ui.cbzf.bg.forge', 'ui', 'ui/cbzf/bg/forge-hall-bg.png', '城堡争锋·锻造台背景'],
];
for (const [rel, id, kind, dest, title] of rootImageMap) {
  const src = path.join(publicRoot, rel);
  if (fs.existsSync(src)) add(src, id, kind, dest, title, ['rpg', kind, GAME_ID]);
}

/* 4) 背景与图标 */
for (const src of walkFiles(path.join(publicRoot, 'images', 'bg'), { accept: isWebp })) {
  const stem = path.basename(src, '.webp');
  add(src, `ui.${PREFIX}.bg.${idPart(stem)}`, 'ui', `ui/${PREFIX}/bg/${slug(stem)}.webp`,
    `城堡争锋·背景·${stem}`, ['ui', 'background', GAME_ID]);
}
for (const src of walkFiles(path.join(publicRoot, 'images', 'icon'), { accept: isWebp })) {
  const stem = path.basename(src, '.webp');
  add(src, `icons.${PREFIX}.icon.${idPart(stem)}`, 'icons', `icons/${PREFIX}/icon/${slug(stem)}.webp`,
    `城堡争锋·应用图标素材·${stem}`, ['icon', GAME_ID]);
}

/* 5) 音频 BGM */
for (const src of walkFiles(path.join(publicRoot, 'audio', 'bgm'), { accept: (n) => /\.(wav|mp3|ogg|m4a)$/i.test(n) })) {
  const ext = path.extname(src).toLowerCase();
  const base = path.basename(src, ext);
  add(src, `audio.${PREFIX}.bgm.${idPart(base)}`, 'audio', `audio/${PREFIX}/bgm/${PREFIX}-bgm-${slug(base)}${ext}`,
    `城堡争锋·音乐·${base}`, ['bgm', GAME_ID]);
}

/* 6) 宣传参考：封面与应用图标 */
const coverDir = path.join(publicRoot, 'project-covers');
for (const src of walkFiles(coverDir, { accept: (n) => /\.(webp|png|jpg)$/i.test(n) })) {
  add(src, `promo.${PREFIX}.cover`, 'promo', `promo/${PREFIX}-promo-cover${path.extname(src).toLowerCase()}`,
    '城堡争锋·宣传封面', ['promo', GAME_ID]);
}
const iconDir = path.join(publicRoot, 'project-icons');
for (const src of walkFiles(iconDir, { accept: (n) => /\.(webp|png|jpg)$/i.test(n) })) {
  add(src, `promo.${PREFIX}.icon`, 'promo', `promo/${PREFIX}-promo-icon${path.extname(src).toLowerCase()}`,
    '城堡争锋·应用图标', ['promo', GAME_ID]);
}

runImport({
  sourceGame: GAME_ID,
  sourcePath: publicRoot,
  entries,
  manifestName: `${GAME_ID}-import.json`,
  excluded: {
    buildCopies: 'dist/、channels/、node_modules/ 为构建或依赖副本',
    screenshots: 'screenshots/ 为运行截图，不属于可复用素材',
    exports: 'exports/ 为宣传截图与演示视频产物',
    processed: 'images/processed 的圆角图标与 project-icons 重复',
    generatedCache: 'generated/11df7d3a.../00.webp 未被引用且与 bld_witch_tent 重复',
    projectData: 'public/data/*.json、platform-sdk/*、audio/README.md 为工程数据/说明',
  },
  notes: {
    origin: `minigames/${GAME_ID}/public`,
    naming: `公共库文件名 ${PREFIX}- 前缀，路径 characters/${PREFIX}、icons/${PREFIX}、ui/${PREFIX}、audio/${PREFIX}、promo/${PREFIX}-*；catalog 前缀 characters.${PREFIX}.* / icons.${PREFIX}.* / ui.${PREFIX}.* / audio.${PREFIX}.* / promo.${PREFIX}.*`,
  },
  apply,
});