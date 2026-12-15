import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const LIB = path.resolve('G:/MyProjects/agent-work/MiniGameProjects/shared/art');
const APPLY = process.argv.includes('--apply');

/* 从游戏数据（src/game/data）读取的中文名称映射，避免在运行时依赖浏览器全局 */
const SKILL_ZH = {
  sorceress_fireball: '炎爆术', sorceress_frost_nova: '霜环', sorceress_chain_lightning: '雷链', sorceress_teleport: '闪现',
  paladin_holy_bolt: '曜光矢', paladin_aura: '灵光切换', paladin_charge: '破阵冲', paladin_holy_shield: '圣辉壁垒',
  berserker_frenzy: '血怒', berserker_whirlwind: '回旋斩', berserker_battle_cry: '威慑怒吼', berserker_bloodlust: '饮血',
  druid_summon_wolves: '唤灵狼群', druid_lava_burst: '熔火喷发', druid_thorn_bind: '棘缚', druid_oak_sage: '古木守望',
};
const RUNE_ZH = {
  el: '烬纹', eld: '霜痕', tir: '星砂', nef: '幽砾', eth: '风髓', ith: '铁语', tal: '毒枝', ral: '火印', ort: '雷骨', thul: '冰魄',
  amn: '血契', sol: '日曜', shael: '疾影', dol: '苦痛', hel: '暮色', io: '生息', lum: '月华', ko: '守御', fal: '烈风', lem: '金辉',
  pul: '裂石', um: '虹膜', mal: '锐意', ist: '财源', gul: '统御', vex: '秘澜', ohm: '磐力', lo: '裁决', sur: '潮汐', ber: '铁壁',
  jah: '疾行', cham: '极寒', zod: '终焉',
};
const GEM_ZH = { ruby: '红宝石', sapphire: '蓝宝石', topaz: '黄玉', emerald: '翡翠', diamond: '钻石', skull: '骷髅' };
const ITEM_ZH = {
  weapon_staff: '法杖', weapon_sword: '长剑', weapon_axe: '战斧', weapon_mace: '钉锤', weapon_polearm: '长柄',
  armor: '护甲', helm: '头盔', gloves: '手套', shield: '盾牌', boots: '靴子', belt: '腰带', amulet: '护符', ring: '戒指',
};
const AFFIX_ZH = { life: '生命', mana: '法力', resistance: '抗性', speed: '速度', magic_find: '寻宝', damage: '伤害', defense: '防御', crit: '暴击' };
const UNIQUE_ZH = {
  chaos_eye: '渊瞳', oathkeeper: '誓壁', bloodroar: '血啸', heartwood: '古木心核', ashen_grip: '烬握',
  nightwalker: '夜履', greed_ring: '贪欲指环', bone_warden: '骨门守望者', verdant_bough: '青枝', ashbringer: '烬誓',
};
const FRAME_ZH = { normal: '普通', superior: '优秀', magic: '魔法', rare: '稀有', set: '套装', unique: '传说' };
const UI_ZH = {
  panel_bg: '面板背景', button_primary: '主按钮', button_secondary: '次按钮', tab_active: '页签选中', tab_idle: '页签常态',
  skill_slot: '技能槽', orb_life: '生命球', orb_mana: '法力球', xp_bar: '经验条', currency_badge: '货币徽章',
  section_header: '区块标题', inventory_cell: '背包格', frame_sheet: '边框图集',
};
const ATLAS_ZH = { 'gem-skull-atlas': '宝石骷髅图集', 'berserker-skill-atlas': '狂战技能图集', 'spell-holy-skill-atlas': '法师圣骑技能图集' };
const MONSTER_ZH = {
  'giant-spider': '巨蛛', 'zombie-ogre': '僵尸蛮怪', 'skeleton-warrior': '骷髅战士', 'winged-imp': '翼魔',
  'goat-demon': '羊魔', 'hellhound': '地狱犬', 'hooded-archer': '兜弓游侠', 'treant-elder': '古树长者',
};
const TERRAIN_ZH = { 'dungeon-ground': '地牢地面', 'dungeon-wall': '地牢墙壁', 'natural-ground': '自然地面', 'natural-water': '自然水面', 'natural-prop': '自然景物' };

const artJs = fs.readFileSync(path.join(root, 'src/game/artAssets.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/data/asset_manifest.json'), 'utf8'));

const art = {};
const re = /(\w+):\s*'public\/images\/character\/([^']+\.webp)'/g;
let m;
while ((m = re.exec(artJs))) art[m[2]] = m[1];
const charDir = path.join(root, 'public/images/character');
const disk = new Set(fs.readdirSync(charDir).filter(f => f.endsWith('.webp')));

const heroPrefix = ['hero_portrait_', 'hero_avatar_', 'hero_figure_'];
const entries = [];
const missing = [];

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function normRel(rel) {
  const parts = rel.split('/');
  const fn = parts.pop();
  const dot = fn.lastIndexOf('.');
  const stem = slug(fn.slice(0, dot));
  const ext = fn.slice(dot);
  return parts.join('/') + '/' + stem + ext;
}

function add(srcAbs, rel, kind, group, title, tags) {
  if (!fs.existsSync(srcAbs)) { missing.push(srcAbs); return; }
  entries.push({ src: srcAbs, rel: normRel(rel.split(path.sep).join('/')), kind, group, title, tags });
}

/* 1) ART 映射：非英雄图标；暗金并入通用装备图标，不单设 unique 分类 */
for (const [file, key] of Object.entries(art)) {
  if (!disk.has(file)) continue;
  if (heroPrefix.some(p => key.startsWith(p))) continue;
  const src = path.join(charDir, file);
  if (key.startsWith('skill_')) {
    const id = key.slice(6);
    add(src, `icons/skill/de-skill-${id}.webp`, 'icons', 'skill', `技能·${SKILL_ZH[id] || id}`, ['rpg', 'skill']);
  } else if (key.startsWith('rune_')) {
    const parts = key.split('_'); const rk = parts[2];
    add(src, `icons/rune/de-rune-${parts[1]}-${rk}.webp`, 'icons', 'rune', `符文·${RUNE_ZH[rk] || rk}`, ['rpg', 'rune']);
  } else if (key.startsWith('gem_')) {
    const gk = key.slice(4);
    add(src, `icons/gem/de-gem-${gk}.webp`, 'icons', 'gem', `宝石·${GEM_ZH[gk] || gk}`, ['rpg', 'gem']);
  } else if (key.startsWith('item_base_')) {
    const ik = key.slice(10);
    add(src, `icons/item/de-item-${ik}.webp`, 'icons', 'item', `装备·${ITEM_ZH[ik] || ik}`, ['rpg', 'item']);
  } else if (key.startsWith('affix_')) {
    const ak = key.slice(6);
    add(src, `icons/affix/de-affix-${ak}.webp`, 'icons', 'affix', `属性·${AFFIX_ZH[ak] || ak}`, ['rpg', 'affix']);
  } else if (key.startsWith('unique_')) {
    const uk = key.slice(7);
    add(src, `icons/item/de-item-${uk}.webp`, 'icons', 'item', `装备·${UNIQUE_ZH[uk] || uk}`, ['rpg', 'item']);
  } else if (key.startsWith('quality_frame_')) {
    const fk = key.slice(14);
    const fk2 = fk === 'unique' ? 'legendary' : fk;
    add(src, `icons/frame/de-frame-${fk2}.webp`, 'icons', 'frame', `品质框·${FRAME_ZH[fk] || fk}`, ['rpg', 'frame']);
  } else if (key.startsWith('ui_')) {
    const uk = key.slice(3);
    add(src, `icons/ui/de-ui-${uk}.webp`, 'icons', 'ui', `界面·${UI_ZH[uk] || uk}`, ['rpg', 'ui']);
  } else {
    add(src, `icons/misc/de-${key}.webp`, 'icons', 'misc', key, ['rpg', 'misc']);
  }
}

/* 2) 清单散落：怪物 / 地形 / 图集 */
const monsterMap = {
  'generated_20261116_150223_124e21.webp': 'giant-spider', 'generated_20261116_150510_45eaf7.webp': 'zombie-ogre',
  'generated_20261116_150510_82be31.webp': 'skeleton-warrior', 'generated_20261116_150510_849122.webp': 'winged-imp',
  'generated_20261116_150630_73ba93.webp': 'goat-demon', 'generated_20261116_150647_47bf92.webp': 'hellhound',
  'generated_20261116_150632_fa43c2.webp': 'hooded-archer', 'generated_20261116_150804_35a4f2.webp': 'treant-elder',
};
const atlasMap = {
  'generated_20261114_022853_9cc52a.webp': 'gem-skull-atlas', 'generated_20261114_022846_28535b.webp': 'berserker-skill-atlas',
  'generated_20261114_022842_d8692d.webp': 'spell-holy-skill-atlas',
};
const terrainCounter = { 'dungeon-ground': 0, 'dungeon-wall': 0, 'natural-ground': 0, 'natural-water': 0, 'natural-prop': 0 };
for (const s of manifest.slots) {
  const file = path.basename(s.path || '');
  if (!file.endsWith('.webp') || art[file] || !disk.has(file)) continue;
  if (s.category.startsWith('hero_')) continue;
  const src = path.join(charDir, file);
  if (monsterMap[file]) {
    const slug = monsterMap[file];
    add(src, `characters/monsters/de-monster-${slug}.webp`, 'monster', 'monster', `怪物·${MONSTER_ZH[slug]}`, ['rpg', 'monster']);
  } else if (atlasMap[file]) {
    const slug = atlasMap[file];
    add(src, `icons/atlas/de-atlas-${slug}.webp`, 'icons', 'atlas', `图集·${ATLAS_ZH[slug]}`, ['rpg', 'atlas']);
  } else if (terrainCounter[s.category] != null) {
    terrainCounter[s.category] += 1;
    const [theme, part] = s.category.split('-');
    const seq = String(terrainCounter[s.category]).padStart(2, '0');
    add(src, `terrain/${theme}/de-terrain-${theme}-${part}-${seq}.webp`, 'terrain', 'terrain', `地形·${TERRAIN_ZH[s.category]}`, ['rpg', 'terrain']);
  }
}

/* 3) public/terrain 草地图集 */
function walk(dir, cb) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, cb); else cb(p);
  }
}
const terrainDir = path.join(root, 'public/terrain');
walk(terrainDir, (p) => {
  if (!/\.(png|webp|jpg)$/i.test(p)) return;
  const base = path.basename(p);
  let name;
  if (/^grass_\d+/.test(base)) { name = `de-terrain-grass-tile-${base.match(/\d+/)[0].padStart(2, '0')}.png`; }
  else if (base === 'lawn_seamless_real.png') name = 'de-terrain-grass-seamless.png';
  else if (base === 'decor_samples.png') name = 'de-terrain-grass-decor-samples.png';
  else if (base === 'transition_strip.png') name = 'de-terrain-grass-transition.png';
  else name = `de-terrain-grass-${base}`;
  add(p, `terrain/grass/${name}`, 'terrain', 'terrain', '地形·草地地砖', ['rpg', 'terrain']);
});

/* 4) 音频 */
const audioDir = path.join(root, 'public/audio');
walk(audioDir, (p) => {
  if (!/\.(wav|mp3|m4a|ogg)$/i.test(p)) return;
  const rel = path.relative(audioDir, p).split(path.sep).join('/');
  const base = path.basename(p);
  if (rel.startsWith('bgm/')) {
    const stem = base.replace(/\.wav$/, '');
    add(p, `audio/de-bgm-${stem}.wav`, 'audio', 'bgm', `音乐·${stem}`, ['rpg', 'bgm']);
  } else if (rel.startsWith('voice/')) {
    add(p, `audio/de-voice-${base}`, 'audio', 'voice', `语音·${base}`, ['rpg', 'voice']);
  } else {
    add(p, `audio/de-skill-${base}`, 'audio', 'sfx', `音效·${base}`, ['rpg', 'sfx']);
  }
});

/* 5) 宣传/参考 */
const promoList = [
  ['public/project-covers/f24c4428640a30299b569bd5c9d96f4cf43288e057ff0c6acd8d13a11b7a8cb7.webp', 'de-promo-cover.webp', '宣传封面'],
  ['public/project-icons/903180bd56fa6ee01e90e2a17b41417334bade94b60e8a516fa7a0bb35679de9.png', 'de-promo-icon.png', '应用图标'],
  ['public/images/bg/generated_20261113_234731_21d347.webp', 'de-promo-keyart.webp', '主视觉'],
  ['public/images/icon/generated_20261113_234731_8f86cc.webp', 'de-promo-rune-icon.webp', '符文图标'],
  ['public/images/wolf-concept-reference.webp', 'de-promo-wolf-concept.webp', '狼概念稿'],
];
for (const [rel, name, title] of promoList) add(path.join(root, rel), `promo/${name}`, 'promo', 'promo', title, ['rpg', 'promo']);

/* 汇总 */
const byKind = {};
for (const e of entries) (byKind[e.kind] = byKind[e.kind] || []).push(e);
console.log('=== 入库分组计数 ===');
for (const [k, arr] of Object.entries(byKind).sort((a, b) => b[1].length - a[1].length)) {
  const sub = {};
  for (const e of arr) { const s = path.dirname(e.rel); sub[s] = (sub[s] || 0) + 1; }
  console.log(`${k.padEnd(8)} ${arr.length}`);
  for (const [s, c] of Object.entries(sub)) console.log(`         └ ${s}  ${c}`);
}
console.log('\n总条目:', entries.length, ' 缺失源文件:', missing.length);
if (missing.length) console.log(missing);

if (!APPLY) { console.log('\n[干跑] 未写入。确认后运行：node tools/import-anheihuixiang-art.mjs --apply'); process.exit(0); }

/* 清理旧 de 产物（文件 + catalog 条目），再按新方案写入 */
const catalogPath = path.join(LIB, 'catalog.json');
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
catalog.assets = catalog.assets.filter(a => !a.id.includes('.de.'));
function walkLib(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walkLib(p);
    else if (f.name.startsWith('de-')) fs.rmSync(p);
  }
}
walkLib(LIB);

let added = 0;
for (const e of entries) {
  const target = path.join(LIB, e.rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(e.src, target);
  const slug = path.basename(e.rel).replace(/\.[^.]+$/, '');
  const id = `${e.kind}.de.${slug}`;
  const hash = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
  catalog.assets.push({ id, kind: e.kind, path: e.rel, title: e.title, sourceGame: 'anheihuixiang', license: 'project-internal', tags: e.tags, sha256: hash });
  added++;
}
fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2));
console.log(`\n[完成] 复制 ${entries.length} 个文件，catalog 新增 ${added} 条（原有 ${catalog.assets.length - added} 条保留）。`);
