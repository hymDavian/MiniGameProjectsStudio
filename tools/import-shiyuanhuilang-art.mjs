/**
 * 从《噬渊回廊》导入全部可复用游戏资源到 shared/art：
 * 图标 / 装备 / 遗物 / 事件 / 角色与敌人形象 / 攻击图 / 战斗特效 / 动画序列帧 /
 * UI / 场景地砖 / 印记 / BGM / 音效 / 语音 / 宣传参考。
 * 自动跳过 opt 与 runtime 压缩副本、重复的处理图标、screenshots 与平台 SDK。
 * 用法：node tools/import-shiyuanhuilang-art.mjs [--source G:\\path\\to\\shiyuanhuilang] [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { idPart, runImport, slug, walkFiles } from './art-import-helpers.mjs';

const DEFAULT_SOURCE = 'G:\\MyProjects\\233\\shiyuanhuilang';

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : path.resolve(process.argv[i + 1] || fallback);
}

const gameRoot = argValue('--source', DEFAULT_SOURCE);
const publicRoot = path.join(gameRoot, 'public');
const apply = !process.argv.includes('--dry-run');

if (!fs.existsSync(publicRoot)) {
  console.error('找不到 public：', publicRoot);
  process.exit(1);
}

const destName = (id, ext) => {
  const leaf = id.includes('.') ? id.split('.').slice(1).join('-') : id;
  return `${leaf.replaceAll('.', '-')}${ext}`;
};

const entries = [];
const add = (src, id, kind, rel, title, tags) => {
  entries.push({ src, id, kind, rel, title: title || id, tags });
};

/* 1) 程序化 SVG 图标（保持原有 id/路径） */
function collectIconSvgs() {
  const iconRoot = path.join(publicRoot, 'images', 'icons');
  const out = [];
  function walk(dir, rel = '') {
    if (!fs.existsSync(dir)) return;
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

function catalogIdForIcon(relFromIcons) {
  const base = path.basename(relFromIcons, '.svg');
  if (base.startsWith('ui_icon_')) return `icons.sy.ui.${base.slice('ui_icon_'.length)}`;
  if (base.startsWith('ui_')) return `icons.sy.ui.${base.slice(3)}`;
  if (base.startsWith('icon_skill_')) return `icons.sy.skill.${base.slice('icon_skill_'.length)}`;
  if (base.startsWith('icon_status_')) return `icons.sy.status.${base.slice('icon_status_'.length)}`;
  if (base.startsWith('icon_intent_')) return `icons.sy.intent.${base.slice('icon_intent_'.length)}`;
  return `icons.sy.misc.${base}`;
}

for (const item of collectIconSvgs()) {
  const id = catalogIdForIcon(item.rel);
  add(item.full, id, 'icons', path.posix.join('icons', destName(id, '.svg')), id, ['rpg', 'svg', 'procedural']);
}

/* 2) 装备 / 遗物 / 事件图标（webp） */
const imgRoot = path.join(publicRoot, 'images');
for (const src of walkFiles(path.join(imgRoot, 'equipment'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  const key = base.replace(/^icon_item_/, '');
  add(src, `icons.sy.equip.${idPart(key)}`, 'icons', `icons/sy/equipment/sy-equip-${slug(key)}.webp`,
    `噬渊·装备·${key}`, ['rpg', 'item', 'shiyuanhuilang']);
}
for (const src of walkFiles(path.join(imgRoot, 'relics'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  const key = base.replace(/^relic_/, '');
  add(src, `icons.sy.relic.${idPart(key)}`, 'icons', `icons/sy/relic/sy-relic-${slug(key)}.webp`,
    `噬渊·遗物·${key}`, ['rpg', 'relic', 'shiyuanhuilang']);
}
for (const src of walkFiles(path.join(imgRoot, 'events'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  const key = base.replace(/^icon_event_/, '');
  add(src, `icons.sy.event.${idPart(key)}`, 'icons', `icons/sy/event/sy-event-${slug(key)}.webp`,
    `噬渊·事件·${key}`, ['rpg', 'event', 'shiyuanhuilang']);
}

/* 3) 角色 / 敌人 / 攻击形象 / 动画序列帧 */
const charDir = path.join(imgRoot, 'character');
if (fs.existsSync(charDir)) {
  const disks = new Set(fs.readdirSync(charDir));
  for (const src of walkFiles(charDir, { accept: (n) => n.endsWith('.webp') })) {
    const name = path.basename(src);
    if (name.includes('_legacy') && disks.has(name.replace('_legacy', ''))) continue;
    const base = name.slice(0, -'.webp'.length);
    if (base.startsWith('ui_')) {
      add(src, `ui.sy.9slice.${idPart(base)}`, 'ui', `ui/sy/9slice/sy-${slug(base)}.webp`,
        `噬渊·界面九宫格·${base}`, ['ui', '9slice', 'shiyuanhuilang']);
    } else {
      add(src, `characters.sy.char.${idPart(base)}`, 'characters', `characters/sy/portraits/sy-char-${slug(base)}.webp`,
        `噬渊·角色形象·${base}`, ['characters', 'portrait', 'shiyuanhuilang']);
    }
  }
}
for (const src of walkFiles(path.join(imgRoot, 'enemy'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  add(src, `characters.sy.enemy.${idPart(base)}`, 'characters', `characters/sy/enemy/sy-enemy-${slug(base)}.webp`,
    `噬渊·敌人·${base}`, ['characters', 'enemy', 'shiyuanhuilang']);
}
for (const src of walkFiles(path.join(imgRoot, 'attack'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  add(src, `characters.sy.attack.${idPart(base)}`, 'characters', `characters/sy/attack/sy-attack-${slug(base)}.webp`,
    `噬渊·攻击图·${base}`, ['characters', 'attack', 'shiyuanhuilang']);
}

const animRoot = path.join(publicRoot, 'animations');
if (fs.existsSync(animRoot)) {
  for (const unit of fs.readdirSync(animRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    for (const anim of fs.readdirSync(path.join(animRoot, unit), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
      const dir = path.join(animRoot, unit, anim);
      const sheet = path.join(dir, 'sheet.webp');
      const meta = path.join(dir, 'animation.json');
      const unitId = idPart(unit);
      const animId = idPart(anim);
      if (fs.existsSync(sheet)) {
        add(sheet, `characters.sy.anim.${unitId}.${animId}`, 'characters',
          `characters/sy/animations/${slug(unit)}/${slug(anim)}/sheet.webp`,
          `噬渊·动画序列帧·${unit}·${anim}`, ['characters', 'animation', 'shiyuanhuilang']);
      }
      if (fs.existsSync(meta)) {
        add(meta, `data.sy.anim.${unitId}.${animId}`, 'data',
          `characters/sy/animations/${slug(unit)}/${slug(anim)}/animation.json`,
          `噬渊·动画帧配置·${unit}·${anim}`, ['animation', 'metadata', 'shiyuanhuilang']);
      }
    }
  }
}

/* 4) 战斗特效图 */
for (const src of walkFiles(path.join(imgRoot, 'battle-fx'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  add(src, `vfx.sy.fx.${idPart(base)}`, 'vfx', `vfx/sy/sy-fx-${slug(base)}.webp`,
    `噬渊·战斗特效·${base}`, ['vfx', 'shiyuanhuilang']);
}

/* 5) UI：背景 / 印记 / 生成素材 / 杂项贴图 + 原有场景地砖 */
for (const src of walkFiles(path.join(imgRoot, 'bg'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  add(src, `ui.sy.bg.${idPart(base)}`, 'ui', `ui/sy/bg/sy-bg-${slug(base)}.webp`,
    `噬渊·背景·${base}`, ['ui', 'background', 'shiyuanhuilang']);
}
for (const src of walkFiles(path.join(imgRoot, 'seals'), { accept: (n) => n.endsWith('.png') })) {
  const base = path.basename(src, '.png');
  const key = base.replace(/^seal_/, '');
  add(src, `ui.sy.seal.${idPart(key)}`, 'ui', `ui/sy/seal/sy-seal-${slug(key)}.png`,
    `噬渊·印记·${key}`, ['ui', 'seal', 'shiyuanhuilang']);
}
for (const src of walkFiles(path.join(imgRoot, 'generated-assets'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  add(src, `ui.sy.gen.${idPart(base)}`, 'ui', `ui/sy/generated/sy-${slug(base)}.webp`,
    `噬渊·生成素材·${base}`, ['ui', 'shiyuanhuilang']);
}
for (const src of walkFiles(path.join(imgRoot, 'ui'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  add(src, `ui.sy.${idPart(base)}`, 'ui', `ui/sy/sy-ui-${slug(base)}.webp`,
    `噬渊·界面·${base}`, ['ui', 'shiyuanhuilang']);
}
for (const src of walkFiles(path.join(imgRoot, 'scene'), { accept: (n) => n.endsWith('.webp') })) {
  const base = path.basename(src, '.webp');
  const id = `ui.sy.scene.${base}`;
  add(src, id, 'ui', path.posix.join('ui', destName(id, '.webp')), id, ['dungeon', 'tile']);
}

/* 6) 音频：BGM / 音效 / 语音 */
const audioRoot = path.join(publicRoot, 'audio');
const isAudio = (n) => /\.(m4a|wav|mp3|ogg)$/i.test(n);

for (const src of walkFiles(path.join(audioRoot, 'bgm'), { accept: isAudio })) {
  const ext = path.extname(src).toLowerCase();
  const base = path.basename(src, ext);
  add(src, `audio.sy.bgm.${idPart(base)}.${ext.slice(1)}`, 'audio', `audio/sy-bgm-${slug(base)}${ext}`,
    `噬渊·音乐·${base}`, ['bgm', 'shiyuanhuilang']);
}
// 旧 catalog 把 sfx 与 skill 音效都登记为 audio.sy.sfx.<base>（同名 heal 以 skill 版为准），保持兼容
const sfxIds = new Set();
for (const src of walkFiles(path.join(audioRoot, 'sfx', 'skill'), { accept: (n) => n.endsWith('.m4a') })) {
  const base = path.basename(src, '.m4a');
  const id = `audio.sy.sfx.${base}`;
  sfxIds.add(id);
  add(src, id, 'audio', path.posix.join('audio', destName(id, '.m4a')),
    id, ['rpg', 'sfx']);
}
for (const src of fs.readdirSync(path.join(audioRoot, 'sfx'), { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.m4a')).map((e) => path.join(audioRoot, 'sfx', e.name))) {
  const base = path.basename(src, '.m4a');
  let id = `audio.sy.sfx.${base}`;
  if (sfxIds.has(id)) id = `audio.sy.sfx.${idPart(base)}_direct`;
  sfxIds.add(id);
  add(src, id, 'audio', path.posix.join('audio', destName(id, '.m4a')),
    id, ['rpg', 'sfx']);
}
for (const sub of ['fist_maiden', 'story']) {
  for (const src of walkFiles(path.join(audioRoot, 'sfx', sub), { accept: isAudio })) {
    const ext = path.extname(src).toLowerCase();
    const base = path.basename(src, ext);
    add(src, `audio.sy.sfx.${idPart(sub)}.${idPart(base)}`, 'audio', `audio/sy-sfx-${slug(sub)}-${slug(base)}${ext}`,
      `噬渊·音效·${sub}·${base}`, ['sfx', sub, 'shiyuanhuilang']);
  }
}
const voiceRoot = path.join(audioRoot, 'voice');
if (fs.existsSync(voiceRoot)) {
  for (const char of fs.readdirSync(voiceRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    for (const src of walkFiles(path.join(voiceRoot, char), { accept: isAudio })) {
      const ext = path.extname(src).toLowerCase();
      const base = path.basename(src, ext);
      add(src, `audio.sy.voice.${idPart(char)}.${idPart(base)}`, 'audio',
        `audio/voice/sy-voice-${slug(char)}-${slug(base)}${ext}`,
        `噬渊·语音·${char}·${base}`, ['voice', 'shiyuanhuilang']);
    }
  }
}

/* 7) 宣传参考：封面 / 应用图标 */
const coverDir = path.join(gameRoot, 'public', 'project-covers');
if (fs.existsSync(coverDir)) {
  for (const src of walkFiles(coverDir, { accept: (n) => /\.(webp|png|jpg)$/i.test(n) })) {
    add(src, 'promo.sy.cover', 'promo', `promo/sy-promo-cover${path.extname(src).toLowerCase()}`,
      '噬渊·宣传封面', ['promo', 'shiyuanhuilang']);
  }
}
const iconDir = path.join(gameRoot, 'public', 'project-icons');
if (fs.existsSync(iconDir)) {
  for (const src of walkFiles(iconDir, { accept: (n) => /\.(webp|png|jpg)$/i.test(n) })) {
    const name = path.basename(src);
    if (name.includes('skeleton')) {
      add(src, 'promo.sy.icon_skeleton', 'promo', `promo/sy-promo-icon-skeleton${path.extname(src).toLowerCase()}`,
        '噬渊·应用图标骨架', ['promo', 'shiyuanhuilang']);
    } else {
      add(src, 'promo.sy.icon', 'promo', `promo/sy-promo-icon${path.extname(src).toLowerCase()}`,
        '噬渊·应用图标', ['promo', 'shiyuanhuilang']);
    }
  }
}

runImport({
  sourceGame: 'shiyuanhuilang',
  sourcePath: publicRoot,
  entries,
  manifestName: 'shiyuanhuilang-import.json',
  excluded: {
    optAndRuntime: 'images/opt、images/runtime 是原图的压缩副本，与原图重复',
    processed: 'images/processed 的圆角图标与 project-icons 重复',
    screenshots: 'screenshots 为运行截图，不属于可复用素材',
    vendorAndSdk: 'vendor/*.js、platform-sdk/*.json、data/asset_manifest.json 为运行时引擎/平台配置',
    generatedTemp: 'generated/<uuid> 为一次性生成缓存',
  },
  notes: {
    origin: 'shiyuanhuilang/public（images / audio / animations / project-covers / project-icons）',
    naming: '保留原有 sy- 前缀与 icons.sy.* / audio.sy.* / ui.sy.* 既有 id；新增资源按类别放入 characters/sy、icons/sy、ui/sy、vfx/sy、promo/',
  },
  apply,
});