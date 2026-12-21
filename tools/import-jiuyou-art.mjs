/**
 * 从《九幽武道录》Assets 导入可复用的图标 / UI / 地图 / VFX / 单位序列帧 / 音频 / 视频到 shared/art。
 * 自动跳过 Godot 的 .import 元数据与 .gitkeep。
 * 用法：node tools/import-jiuyou-art.mjs [--source <Assets 目录>] [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { idPart, runImport, slug, walkFiles } from './art-import-helpers.mjs';

const DEFAULT_SOURCE = 'G:\\MyProjects\\gitee\\九幽武道\\九幽武道录\\story\\JiuyouWudao\\Assets';

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : path.resolve(process.argv[i + 1] || fallback);
}

const sourceRoot = argValue('--source', DEFAULT_SOURCE);
const apply = !process.argv.includes('--dry-run');

const UNIT_SLUGS = {
  '陈戮': 'chenlu-zh',
  '狐耳娘': 'fox-girl',
  '矿脉之主': 'mine-lord',
  '狼娘': 'wolf-girl',
  '柳婆婆': 'granny-liu',
  '柳烟': 'liu-yan',
  '龙娘': 'dragon-girl',
  '龙冢祭司': 'dragon-tomb-priest',
  '龙冢亡魂': 'dragon-tomb-wraith',
  '鹿娘': 'deer-girl',
  '麻雀小姐': 'miss-sparrow',
  '猫耳娘': 'cat-girl',
  '猫耳少女': 'cat-girl-young',
  '魔法少女': 'magic-girl',
  '判官·冥笔': 'judge-mingbi',
  '犬耳娘': 'dog-girl',
  '煞化甲士': 'corrupted-armor',
  '煞化矿工': 'corrupted-miner',
  '煞化猎犬': 'corrupted-hound',
  '树人': 'treant',
  '碎骨者': 'bone-crusher',
  '铁柱': 'tie-zhu',
  '兔耳娘': 'rabbit-girl',
  '无常使者': 'impermanence-envoy',
  '谢七': 'xie-qi',
  '血将军': 'blood-general',
  '阴兵弓箭手': 'yin-archer',
  '阴煞术士': 'yin-warlock',
  '幽牢看守': 'underworld-guard',
};

const BGM_SLUGS = {
  '丛林bgm': 'jungle-bgm',
  '主题曲1': 'theme-1',
  '主题曲2': 'theme-2',
  '主题曲3': 'theme-3',
  '地牢bgm': 'dungeon-bgm',
  '地牢bgm_original': 'dungeon-bgm-original',
  '营地bgm': 'camp-bgm',
  '营地bgm2': 'camp-bgm-2',
  '遭遇战bgm1': 'encounter-bgm-1',
  '遭遇战bgm2': 'encounter-bgm-2',
  '野外场景bgm1': 'field-bgm-1',
  '野外场景bgm2': 'field-bgm-2',
};

const ILLUSTRATION_SLUGS = {
  '01暮色矿营': '01-dusk-mine-camp',
  '02矿洞入口': '02-mine-entrance',
  '03矿洞房间2': '03-mine-room-2',
  '04煞化矿主': '04-corrupted-mine-lord',
  '05血渊营地': '05-blood-abyss-camp',
  '06血渊深渊': '06-blood-abyss-depths',
  '07血渊刑场': '07-blood-abyss-execution-ground',
  '08血将军': '08-blood-general',
  '09龙葬窟营地': '09-dragon-tomb-camp',
  '11龙骨荒野': '11-dragonbone-wastes',
  '12龙冢洞穴': '12-dragon-tomb-cave',
  '13三首煞龙': '13-three-headed-dragon',
  '14阎罗殿前庭': '14-yama-hall-forecourt',
  '15阎罗大狱': '15-yama-prison',
  '16阎罗殿回廊': '16-yama-hall-corridor',
  '17审判大厅': '17-judgment-hall',
  '18无间前域': '18-avici-outer-realm',
  '19无间门前': '19-avici-gate',
  '20无间深处': '20-avici-depths',
};

const VIDEO_SLUGS = { '宣传': 'xuanchuan', '营地': 'yingdi' };

const entries = [];
const add = (src, id, kind, rel, title, tags) => {
  entries.push({ src, id, kind, rel, title: title || id, tags });
};

const isImage = (n) => /\.(png|webp|jpg|jpeg|bmp)$/i.test(n);
const stat = (full) => fs.statSync(full);

if (!fs.existsSync(sourceRoot)) {
  console.error('找不到九幽武道 Assets 目录：', sourceRoot);
  process.exit(1);
}

/* 1) 图标：Icon/skill、Icon/item/<子包>、Icon/other */
const iconRoot = path.join(sourceRoot, 'Icon');

const skillDir = path.join(iconRoot, 'skill');
for (const src of walkFiles(skillDir, { accept: isImage })) {
  const stem = path.basename(src, path.extname(src));
  add(src, `icons.jy.skill.${idPart(stem)}`, 'icons',
    `icons/jy/skill/jy-${slug(stem)}.png`, `九幽·技能图标·${stem}`, ['rpg', 'skill', 'jiuyou']);
}
for (const sub of ['item1', 'item2', 'weapon1', 'weapon2']) {
  const dir = path.join(iconRoot, 'item', sub);
  for (const src of walkFiles(dir, { accept: isImage })) {
    const stem = path.basename(src, path.extname(src));
    add(src, `icons.jy.item.${idPart(sub)}.${idPart(stem)}`, 'icons',
      `icons/jy/item/${sub}/jy-${slug(stem)}.png`, `九幽·装备图标·${sub}·${stem}`, ['rpg', 'item', 'jiuyou']);
  }
}
for (const src of walkFiles(path.join(iconRoot, 'other'), { accept: isImage })) {
  const stem = path.basename(src, path.extname(src));
  add(src, `icons.jy.other.${idPart(stem)}`, 'icons',
    `icons/jy/other/jy-${slug(stem)}.png`, `九幽·其他图标·${stem}`, ['rpg', 'icon', 'jiuyou']);
}
for (const [pkg, relDir] of [['item1', 'icons/jy/item/item1'], ['item2', 'icons/jy/item/item2'], ['skill', 'icons/jy/skill']]) {
  const src = path.join(iconRoot, pkg === 'skill' ? 'skill' : `item/${pkg}`, 'manifest.json');
  if (fs.existsSync(src)) {
    add(src, `data.jy.icon.${pkg}`, 'data', `${relDir}/manifest.json`, `九幽·图标清单·${pkg}`, ['jiuyou', 'manifest']);
  }
}

/* 2) UI：根目录 + common-1 / common-2 / icons-1 */
const uiRoot = path.join(sourceRoot, 'UI');
for (const src of walkFiles(uiRoot, { accept: isImage })) {
  const relFromUi = path.relative(uiRoot, src);
  const parts = relFromUi.split(path.sep);
  const stem = path.basename(src, path.extname(src));
  if (parts.length === 1) {
    add(src, `ui.jy.ui.${idPart(stem)}`, 'ui', `ui/jy/ui/jy-${slug(stem)}.png`,
      `九幽·界面·${stem}`, ['ui', 'jiuyou']);
  } else {
    const sub = slug(parts[0]);
    add(src, `ui.jy.ui.${idPart(parts[0])}.${idPart(stem)}`, 'ui', `ui/jy/ui/${sub}/jy-${slug(stem)}.png`,
      `九幽·界面·${parts[0]}·${stem}`, ['ui', 'jiuyou']);
  }
}

/* 3) VFX 序列帧包 */
const vfxRoot = path.join(sourceRoot, 'Vfx');
for (const pack of fs.existsSync(vfxRoot) ? fs.readdirSync(vfxRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []) {
  const dir = path.join(vfxRoot, pack);
  const packSlug = slug(pack);
  for (const src of walkFiles(dir, { accept: isImage })) {
    const stem = path.basename(src, path.extname(src));
    add(src, `vfx.jy.${idPart(pack)}.${idPart(stem)}`, 'vfx', `vfx/jy/${packSlug}/jy-${slug(stem)}.png`,
      `九幽·特效·${pack}·${stem}`, ['vfx', 'spritesheet', 'jiuyou']);
  }
  const manifest = path.join(dir, 'manifest.json');
  if (fs.existsSync(manifest)) {
    add(manifest, `data.jy.vfx.${idPart(pack)}`, 'data', `vfx/jy/${packSlug}/manifest.json`,
      `九幽·特效清单·${pack}`, ['jiuyou', 'manifest']);
  }
}

/* 4) 地图：插画 / 纹理 / 装饰 / 测试房间 / 根目录散图 */
const mapsRoot = path.join(sourceRoot, 'Maps');
for (const src of walkFiles(path.join(mapsRoot, 'Illustration'), { accept: isImage })) {
  const stem = path.basename(src, path.extname(src));
  const s = ILLUSTRATION_SLUGS[stem] || slug(stem);
  add(src, `maps.jy.illustration.${idPart(s)}`, 'maps', `maps/jy/illustration/jy-${s}.png`,
    `九幽·场景插画·${stem}`, ['map', 'illustration', 'jiuyou']);
}
for (const src of walkFiles(path.join(mapsRoot, 'Texture'), { accept: isImage })) {
  const stem = path.basename(src, path.extname(src));
  add(src, `terrain.jy.texture.${idPart(stem)}`, 'terrain', `terrain/jy/texture/jy-${slug(stem)}${path.extname(src).toLowerCase()}`,
    `九幽·地图纹理·${stem}`, ['terrain', 'texture', 'jiuyou']);
}
for (const src of walkFiles(path.join(mapsRoot, 'Decoration'), { accept: isImage })) {
  const relFromDeco = path.relative(path.join(mapsRoot, 'Decoration'), src);
  const parts = relFromDeco.split(path.sep);
  const stem = path.basename(src, path.extname(src));
  if (parts.length === 1) {
    add(src, `terrain.jy.decoration.root.${idPart(stem)}`, 'terrain',
      `terrain/jy/decoration/jy-${slug(stem)}${path.extname(src).toLowerCase()}`,
      `九幽·场景装饰·${stem}`, ['terrain', 'decoration', 'jiuyou']);
  } else {
    add(src, `terrain.jy.decoration.${idPart(parts[0])}.${idPart(stem)}`, 'terrain',
      `terrain/jy/decoration/${slug(parts[0])}/jy-${slug(stem)}${path.extname(src).toLowerCase()}`,
      `九幽·场景装饰·${parts[0]}·${stem}`, ['terrain', 'decoration', 'jiuyou']);
  }
}
for (const src of walkFiles(path.join(mapsRoot, 'TestRoom'), { accept: isImage })) {
  const stem = path.basename(src, path.extname(src));
  add(src, `terrain.jy.testroom.${idPart(stem)}`, 'terrain', `terrain/jy/testroom/jy-${slug(stem)}${path.extname(src).toLowerCase()}`,
    `九幽·测试房背景·${stem}`, ['terrain', 'map', 'jiuyou']);
}
for (const src of fs.readdirSync(mapsRoot, { withFileTypes: true }).filter((e) => e.isFile() && isImage(e.name)).map((e) => path.join(mapsRoot, e.name))) {
  const stem = path.basename(src, path.extname(src));
  add(src, `terrain.jy.maps.${idPart(stem)}`, 'terrain', `terrain/jy/maps/jy-${slug(stem)}${path.extname(src).toLowerCase()}`,
    `九幽·地图素材·${stem}`, ['terrain', 'map', 'jiuyou']);
}

/* 5) 单位：序列帧 png + info.json */
const unitsRoot = path.join(sourceRoot, 'Units');
if (fs.existsSync(unitsRoot)) {
  for (const ent of fs.readdirSync(unitsRoot, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const unit = ent.name;
    const unitSlug = UNIT_SLUGS[unit] || slug(unit);
    const dir = path.join(unitsRoot, unit);
    for (const src of walkFiles(dir, { accept: (n) => isImage(n) || n.endsWith('.json') })) {
      const name = path.basename(src);
      if (name.endsWith('.json')) {
        add(src, `data.jy.unit.${idPart(unitSlug)}`, 'data', `characters/jy/units/${unitSlug}/${name}`,
          `九幽·单位帧配置·${unit}`, ['characters', 'sprite', 'jiuyou']);
      } else {
        const stem = path.basename(src, path.extname(src));
        add(src, `characters.jy.unit.${idPart(unitSlug)}.${idPart(stem)}`, 'characters',
          `characters/jy/units/${unitSlug}/${slug(stem)}.png`,
          `九幽·单位·${unit}·${stem}`, ['characters', 'sprite', 'jiuyou']);
      }
    }
  }
}

/* 6) 音频：SceneBGM / SFX / SFX/skill */
const audioRoot = path.join(sourceRoot, 'Audio');
const isAudio = (n) => /\.(wav|mp3|ogg|m4a)$/i.test(n);
for (const src of walkFiles(path.join(audioRoot, 'SceneBGM'), { accept: isAudio })) {
  const stem = path.basename(src, path.extname(src));
  const s = BGM_SLUGS[stem] || slug(stem);
  add(src, `audio.jy.bgm.${idPart(s)}`, 'audio', `audio/jy/bgm/jy-bgm-${s}${path.extname(src).toLowerCase()}`,
    `九幽·音乐·${stem}`, ['bgm', 'jiuyou']);
}
for (const src of walkFiles(path.join(audioRoot, 'SFX', 'skill'), { accept: isAudio })) {
  const stem = path.basename(src, path.extname(src));
  add(src, `audio.jy.sfx.skill.${idPart(stem)}`, 'audio', `audio/jy/sfx/skill/jy-${slug(stem)}.wav`,
    `九幽·技能音效·${stem}`, ['sfx', 'skill', 'jiuyou']);
}
for (const src of fs.readdirSync(path.join(audioRoot, 'SFX'), { withFileTypes: true }).filter((e) => e.isFile() && isAudio(e.name)).map((e) => path.join(audioRoot, 'SFX', e.name))) {
  const stem = path.basename(src, path.extname(src));
  add(src, `audio.jy.sfx.${idPart(stem)}`, 'audio', `audio/jy/sfx/jy-${slug(stem)}.wav`,
    `九幽·音效·${stem}`, ['sfx', 'jiuyou']);
}

/* 7) Videos：宣传 / 营地 gif + ogg */
const videoRoot = path.join(sourceRoot, 'Videos');
for (const src of walkFiles(videoRoot, { accept: (n) => /\.(gif|ogg|mp4|webm)$/i.test(n) })) {
  const stem = path.basename(src, path.extname(src));
  const ext = path.extname(src).toLowerCase().slice(1);
  const s = VIDEO_SLUGS[stem] || slug(stem);
  add(src, `promo.jy.${idPart(s)}.${ext}`, 'promo', `promo/jy-promo-${s}.${ext}`,
    `九幽·宣传资源·${stem}`, ['promo', 'jiuyou']);
}

runImport({
  sourceGame: 'jiuyou',
  sourcePath: sourceRoot,
  entries,
  manifestName: 'jiuyou-import.json',
  excluded: {
    godotImport: 'Godot .import 元数据与 .gitkeep',
    mapsBackgroundNotes: '生成流程用不到的临时文本不收录',
  },
  notes: {
    origin: '九幽武道录/story/JiuyouWudao/Assets（Icon / UI / Maps / Vfx / Units / Audio / Videos）',
    naming: '公共库文件名 jy- 前缀并按类别分目录，catalog id 前缀 icons.jy. / ui.jy. / vfx.jy. / terrain.jy. / maps.jy. / characters.jy. / audio.jy. / promo.jy.',
    audioSize: 'SceneBGM 为原始 WAV，体积约 290MB，未转码',
  },
  apply,
});