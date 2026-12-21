/**
 * 从子游戏《铁冠之下》tieguanzhixia/public 导入通用素材到 shared/art。
 * 自动跳过 channels 构建副本、英雄/角色形象、调试样例、提审物料、未引用音频与带标题背景。
 * 用法：node tools/import-tieguanzhixia-art.mjs [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { idPart, runImport, slug, WORKSPACE_ROOT, walkFiles } from './art-import-helpers.mjs';

const GAME_ID = 'tieguanzhixia';
const PREFIX = 'tgx';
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
const extOf = (n) => path.extname(n).toLowerCase();

/* 1) 地形平铺纹理（只取 terrain 根目录，跳过 src/ 源副本） */
for (const src of walkFiles(path.join(publicRoot, 'images', 'terrain'), { accept: isWebp })) {
  if (src.includes(`${path.sep}src${path.sep}`)) continue;
  const clean = cleanStem(path.basename(src, '.webp')).replace(/^terrain_/, '');
  add(src, `terrain.${PREFIX}.${idPart(clean)}`, 'terrain',
    `terrain/${PREFIX}/${slug(clean)}.webp`,
    `铁冠之下·地形·${clean}`, ['terrain', 'tile', GAME_ID]);
}

/* 2) 兵种单位（透明底静态单图） */
for (const src of walkFiles(path.join(publicRoot, 'images', 'units'), { accept: isWebp })) {
  const clean = cleanStem(path.basename(src, '.webp')).replace(/^unit_/, '');
  add(src, `characters.${PREFIX}.unit.${idPart(clean)}`, 'characters',
    `characters/${PREFIX}/units/${slug(clean)}.webp`,
    `铁冠之下·单位·${clean}`, ['rpg', 'unit', GAME_ID]);
}

/* 3) 建筑（含 locked 变体，透明底静态单图） */
for (const src of walkFiles(path.join(publicRoot, 'images', 'structures'), { accept: isWebp })) {
  const clean = cleanStem(path.basename(src, '.webp')).replace(/^building_/, '');
  add(src, `characters.${PREFIX}.building.${idPart(clean)}`, 'characters',
    `characters/${PREFIX}/buildings/${slug(clean)}.webp`,
    `铁冠之下·建筑·${clean}`, ['rpg', 'building', GAME_ID]);
}

/* 4) 技能图标（文件名带尾内容哈希，入库时去掉） */
for (const src of walkFiles(path.join(publicRoot, 'images', 'icons'), {
  accept: (n) => isWebp(n) && n.startsWith('skill_'),
})) {
  const clean = cleanStem(path.basename(src, '.webp')).replace(/^skill_/, '');
  add(src, `icons.${PREFIX}.skill.${idPart(clean)}`, 'icons',
    `icons/${PREFIX}/skills/${slug(clean)}.webp`,
    `铁冠之下·技能图标·${clean}`, ['rpg', 'skill', GAME_ID]);
}

/* 5) 通用音效（仅代码引用的 8 个语义音效，跳过未引用的 ai_sfx_*） */
const SFX_WHITELIST = ['hit', 'hurt', 'order', 'delivery', 'wave', 'level', 'victory', 'defeat'];
for (const name of SFX_WHITELIST) {
  const src = path.join(publicRoot, 'audio', 'sfx', `${name}.wav`);
  if (fs.existsSync(src)) {
    add(src, `audio.${PREFIX}.sfx.${idPart(name)}`, 'audio',
      `audio/${PREFIX}/sfx/${slug(name)}.wav`,
      `铁冠之下·音效·${name}`, ['sfx', 'rpg', GAME_ID]);
  }
}

/* 6) 场景循环 BGM（跳过未引用的 ai_music_*） */
const bgmSrc = path.join(publicRoot, 'audio', 'bgm', 'campaign_loop.wav');
if (fs.existsSync(bgmSrc)) {
  add(bgmSrc, `audio.${PREFIX}.bgm.campaign_loop`, 'audio',
    `audio/${PREFIX}/bgm/${PREFIX}-bgm-campaign-loop.wav`,
    '铁冠之下·音乐·campaign-loop', ['bgm', 'rpg', GAME_ID]);
}

/* 7) 无文字夜间战场背景（两张带“铁冠之下”标题的主视觉背景已排除） */
const BG_WHITELIST = [
  ['generated_20261220_113716_45ef49.webp', 'night-battlefield', '铁冠之下·背景·夜间战场'],
];
for (const [file, slugName, title] of BG_WHITELIST) {
  const src = path.join(publicRoot, 'images', 'bg', file);
  if (fs.existsSync(src)) {
    add(src, `ui.${PREFIX}.bg.${idPart(slugName)}`, 'ui',
      `ui/${PREFIX}/bg/${slugName}.webp`, title, ['ui', 'background', GAME_ID]);
  }
}

runImport({
  sourceGame: GAME_ID,
  sourcePath: publicRoot,
  entries,
  manifestName: `${GAME_ID}-import.json`,
  excluded: {
    heroPortraits: 'images/heroes 3 张职业英雄形象（盾卫/游侠/法师），按英雄立绘惯例不入库',
    characterMix: 'images/character 27 张未被源码引用，混杂徽章与立绘，不入库',
    generatedSamples: 'generated/<uuid>/ 为角色样例查看器（CharacterSampleViewer）调试图',
    generatedAssetsCopy: 'images/generated-assets 为 units/structures 的带哈希重复副本',
    fallbackIcon: 'images/icon 单张英雄 fallback 图标，未纳入通用库',
    promoMaterials: 'images/processed、project-covers、project-icons 为提审物料',
    titledBackgrounds: 'images/bg 两张带“铁冠之下”标题文字的主视觉背景，含品牌字样',
    terrainSource: 'images/terrain/src 为带哈希源副本，只取根目录成品纹理',
    unusedAudio: 'audio/sfx/ai_sfx_* 与 audio/bgm/ai_music_* 未被源码引用',
    characterAtlas: 'characters/iron-guard 为本游戏专属角色部件图集与清单配置',
    buildCopy: 'channels/taptap/public 为渠道构建副本，与 public 逐文件同哈希',
    diagnostics: 'docs/diagnostics、material/ 为调试图与提审草稿/截图',
  },
  notes: {
    origin: `minigames/${GAME_ID}/public`,
    naming: `公共库文件名 ${PREFIX}- 前缀，路径 terrain/${PREFIX}、characters/${PREFIX}/{units,buildings}、icons/${PREFIX}/skills、audio/${PREFIX}/{sfx,bgm}、ui/${PREFIX}/bg；catalog 前缀 terrain.${PREFIX}.* / characters.${PREFIX}.* / icons.${PREFIX}.* / audio.${PREFIX}.* / ui.${PREFIX}.*`,
  },
  apply,
});
