/**
 * 从 G:\MyProjects\资源 导入游戏开发素材包到 shared/art：
 * - 像素素材包-小苏早睡（角色序列帧 / 瓦片地图 / Aseprite 源文件）
 * - Kenney Foliage Pack（植被 PNG / 图集 / 矢量）
 * - Kenney Medieval RTS（地形 / 建筑 / 瓦片 / 单位 / 图集 / 矢量）
 * - Kenney Particle Pack（透明底粒子 PNG）
 * 自动跳过 Thumbs.db、SWF 旧格式、黑底重复粒子图与 Unity 示例工程。
 * 用法：node tools/import-resource-packs-art.mjs [--source G:\\MyProjects\\资源] [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { ART_ROOT, idPart, runImport, slug, walkFiles } from './art-import-helpers.mjs';

const DEFAULT_SOURCE = 'G:\\MyProjects\\资源';

function argValue(name, fallback) {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : path.resolve(process.argv[i + 1] || fallback);
}

const sourceRoot = argValue('--source', DEFAULT_SOURCE);
const apply = !process.argv.includes('--dry-run');

if (!fs.existsSync(sourceRoot)) {
  console.error('找不到资源目录：', sourceRoot);
  process.exit(1);
}

const isPng = (n) => /\.png$/i.test(n);

/* ============ 1) 像素素材包-小苏早睡 ============ */
const xiaosuRoot = path.join(sourceRoot, '像素素材包-小苏早睡');
const xiaosuEntries = [];
const addXs = (src, id, kind, rel, title, tags) => xiaosuEntries.push({ src, id, kind, rel, title, tags });

if (fs.existsSync(xiaosuRoot)) {
  const charsRoot = path.join(xiaosuRoot, 'characters', 'Characters');
  for (const src of walkFiles(charsRoot, { accept: isPng })) {
    const relFromChars = path.relative(charsRoot, src);
    const parts = relFromChars.split(path.sep);
    const charName = slug(parts[0]);
    const dirParts = parts.slice(1, -1);
    let variant = 'base';
    if (dirParts.some((p) => /with\s*shadow/i.test(p))) variant = 'with-shadows';
    else if (dirParts.some((p) => /shadow/i.test(p))) variant = 'shadow';
    const stem = path.basename(src, path.extname(src));
    addXs(src, `characters.xs.${idPart(charName)}.${idPart(variant)}.${idPart(stem)}`, 'characters',
      `characters/xs/${charName}/${variant}/${slug(stem)}.png`,
      `小苏像素·角色·${parts[0]}·${variant}·${stem}`, ['characters', 'pixel', 'spritesheet', 'xiaosu']);
  }

  const aseDir = path.join(xiaosuRoot, 'characters', 'Aseprite file');
  for (const src of walkFiles(aseDir, { accept: (n) => n.endsWith('.aseprite') })) {
    const stem = path.basename(src, '.aseprite');
    addXs(src, `data.xs.aseprite.${idPart(stem)}`, 'data', `art-source/xs/characters/${slug(stem)}.aseprite`,
      `小苏像素·Aseprite 源文件·${stem}`, ['aseprite', 'source', 'xiaosu']);
  }

  const tileDir = path.join(xiaosuRoot, 'tilemaps');
  for (const src of walkFiles(tileDir)) {
    const name = path.basename(src);
    const ext = path.extname(name).toLowerCase();
    const stem = path.basename(name, ext);
    if (ext === '.png') {
      addXs(src, `terrain.xs.tilemap.${idPart(stem)}`, 'terrain', `terrain/xs/tilemaps/${slug(stem)}.png`,
        `小苏像素·瓦片地图·${stem}`, ['terrain', 'tilemap', 'pixel', 'xiaosu']);
    } else if (ext === '.aseprite') {
      addXs(src, `data.xs.tilemap.${idPart(stem)}`, 'data', `art-source/xs/tilemaps/${slug(stem)}.aseprite`,
        `小苏像素·瓦片 Aseprite 源文件·${stem}`, ['aseprite', 'source', 'xiaosu']);
    }
  }
}

/* ============ 2) Kenney 三包 ============ */
const kenneyEntries = [];
const addKn = (src, id, kind, rel, title, tags) => kenneyEntries.push({ src, id, kind, rel, title, tags });

/* 2a) Foliage Pack */
const foliageRoot = path.join(sourceRoot, 'kenney_foliage-pack');
if (fs.existsSync(foliageRoot)) {
  for (const res of ['Default size', 'Retina']) {
    const resKey = res === 'Retina' ? 'retina' : 'default';
    const baseDir = path.join(foliageRoot, 'PNG', res);
    for (const src of walkFiles(baseDir, { accept: isPng })) {
      const relFromRes = path.relative(baseDir, src);
      const parts = relFromRes.split(path.sep);
      const category = parts.length > 1 ? slug(parts[0]) : 'base';
      const stem = path.basename(src, path.extname(src));
      addKn(src, `terrain.kn.foliage.${resKey}.${idPart(category)}.${idPart(stem)}`, 'terrain',
        `terrain/kn/foliage/${resKey}/${category}/${slug(stem)}.png`,
        `Kenney 植被·${resKey}·${category}·${stem}`, ['kenney', 'foliage', 'terrain']);
    }
  }
  const sheetDir = path.join(foliageRoot, 'Spritesheet');
  for (const src of walkFiles(sheetDir)) {
    const name = path.basename(src);
    const ext = path.extname(name).toLowerCase();
    const stem = path.basename(name, ext);
    if (ext === '.png') {
      addKn(src, `terrain.kn.foliage.sheet.${idPart(stem)}`, 'terrain', `terrain/kn/foliage/sheet/${slug(stem)}.png`,
        `Kenney 植被·图集·${stem}`, ['kenney', 'foliage', 'atlas']);
    } else if (ext === '.xml') {
      addKn(src, `data.kn.foliage.sheet.${idPart(stem)}`, 'data', `terrain/kn/foliage/sheet/${slug(stem)}.xml`,
        `Kenney 植被·图集坐标·${stem}`, ['kenney', 'foliage', 'atlas']);
    }
  }
  for (const src of walkFiles(path.join(foliageRoot, 'Tilesheet'), { accept: isPng })) {
    const stem = path.basename(src, path.extname(src));
    addKn(src, `terrain.kn.foliage.tilesheet.${idPart(stem)}`, 'terrain', `terrain/kn/foliage/tilesheet/${slug(stem)}.png`,
      `Kenney 植被·瓦片条·${stem}`, ['kenney', 'foliage', 'tilesheet']);
  }
  for (const src of walkFiles(path.join(foliageRoot, 'Vector'), { accept: (n) => n.endsWith('.svg') })) {
    const stem = path.basename(src, path.extname(src));
    addKn(src, `terrain.kn.foliage.vector.${idPart(stem)}`, 'terrain', `terrain/kn/foliage/vector/${slug(stem)}.svg`,
      `Kenney 植被·矢量·${stem}`, ['kenney', 'foliage', 'vector']);
  }
  const preview = path.join(foliageRoot, 'Preview.png');
  if (fs.existsSync(preview)) {
    addKn(preview, 'promo.kn.foliage.preview', 'promo', 'promo/kn-foliage-preview.png',
      'Kenney 植被·预览图', ['kenney', 'foliage', 'preview']);
  }
}

/* 2b) Medieval RTS */
const rtsRoot = path.join(sourceRoot, 'kenney_medieval-rts');
if (fs.existsSync(rtsRoot)) {
  for (const res of ['Default size', 'Retina']) {
    const resKey = res === 'Retina' ? 'retina' : 'default';
    const baseDir = path.join(rtsRoot, 'PNG', res);
    for (const src of walkFiles(baseDir, { accept: isPng })) {
      const relFromRes = path.relative(baseDir, src);
      const parts = relFromRes.split(path.sep);
      const category = slug(parts[0]);
      const stem = path.basename(src, path.extname(src));
      if (category === 'unit') {
        addKn(src, `characters.kn.medieval-rts.${resKey}.unit.${idPart(stem)}`, 'characters',
          `characters/kn/medieval-rts/${resKey}/unit/${slug(stem)}.png`,
          `Kenney 中世纪 RTS·${resKey}·单位·${stem}`, ['kenney', 'medieval-rts', 'unit']);
      } else {
        addKn(src, `terrain.kn.medieval-rts.${resKey}.${idPart(category)}.${idPart(stem)}`, 'terrain',
          `terrain/kn/medieval-rts/${resKey}/${category}/${slug(stem)}.png`,
          `Kenney 中世纪 RTS·${resKey}·${category}·${stem}`, ['kenney', 'medieval-rts', 'terrain']);
      }
    }
  }
  for (const src of walkFiles(path.join(rtsRoot, 'Spritesheet'))) {
    const name = path.basename(src);
    const ext = path.extname(name).toLowerCase();
    const stem = path.basename(name, ext);
    if (ext === '.png') {
      addKn(src, `characters.kn.medieval-rts.sheet.${idPart(stem)}`, 'characters', `characters/kn/medieval-rts/sheet/${slug(stem)}.png`,
        `Kenney 中世纪 RTS·图集·${stem}`, ['kenney', 'medieval-rts', 'atlas']);
    } else if (ext === '.xml') {
      addKn(src, `data.kn.medieval-rts.sheet.${idPart(stem)}`, 'data', `characters/kn/medieval-rts/sheet/${slug(stem)}.xml`,
        `Kenney 中世纪 RTS·图集坐标·${stem}`, ['kenney', 'medieval-rts', 'atlas']);
    }
  }
  for (const src of walkFiles(path.join(rtsRoot, 'Tilesheet'), { accept: isPng })) {
    const stem = path.basename(src, path.extname(src));
    addKn(src, `terrain.kn.medieval-rts.tilesheet.${idPart(stem)}`, 'terrain', `terrain/kn/medieval-rts/tilesheet/${slug(stem)}.png`,
      `Kenney 中世纪 RTS·瓦片条·${stem}`, ['kenney', 'medieval-rts', 'tilesheet']);
  }
  for (const src of walkFiles(path.join(rtsRoot, 'Vector'), { accept: (n) => n.endsWith('.svg') })) {
    const stem = path.basename(src, path.extname(src));
    addKn(src, `terrain.kn.medieval-rts.vector.${idPart(stem)}`, 'terrain', `terrain/kn/medieval-rts/vector/${slug(stem)}.svg`,
      `Kenney 中世纪 RTS·矢量·${stem}`, ['kenney', 'medieval-rts', 'vector']);
  }
  const preview = path.join(rtsRoot, 'Preview.png');
  if (fs.existsSync(preview)) {
    addKn(preview, 'promo.kn.medieval-rts.preview', 'promo', 'promo/kn-medieval-rts-preview.png',
      'Kenney 中世纪 RTS·预览图', ['kenney', 'medieval-rts', 'preview']);
  }
}

/* 2c) Particle Pack（只收透明底 PNG，黑底版是同图异底副本） */
const particleRoot = path.join(sourceRoot, 'kenney_particle-pack');
if (fs.existsSync(particleRoot)) {
  for (const src of walkFiles(path.join(particleRoot, 'PNG (Transparent)'), { accept: isPng })) {
    const relFromP = path.relative(path.join(particleRoot, 'PNG (Transparent)'), src);
    const parts = relFromP.split(path.sep);
    const stem = path.basename(src, path.extname(src));
    if (parts.length > 1) {
      addKn(src, `vfx.kn.particle.${idPart(parts[0])}.${idPart(stem)}`, 'vfx',
        `vfx/kn/particle/${slug(parts[0])}/${slug(stem)}.png`,
        `Kenney 粒子·${parts[0]}·${stem}`, ['kenney', 'particle', 'vfx']);
    } else {
      addKn(src, `vfx.kn.particle.${idPart(stem)}`, 'vfx', `vfx/kn/particle/${slug(stem)}.png`,
        `Kenney 粒子·${stem}`, ['kenney', 'particle', 'vfx']);
    }
  }
  const preview = path.join(particleRoot, 'Preview.png');
  if (fs.existsSync(preview)) {
    addKn(preview, 'promo.kn.particle.preview', 'promo', 'promo/kn-particle-preview.png',
      'Kenney 粒子·预览图', ['kenney', 'particle', 'preview']);
  }
}

/* 许可文本单独归档到 sources/licenses（不登记为美术资源） */
if (apply) {
  const licDir = path.join(ART_ROOT, 'sources', 'licenses');
  fs.mkdirSync(licDir, { recursive: true });
  const licenses = [
    [path.join(xiaosuRoot, '使用前请看我！！！！', '免费使用条款.png'), 'xiaosu-free-terms.png'],
    [path.join(foliageRoot, 'License.txt'), 'kenney-foliage-license.txt'],
    [path.join(rtsRoot, 'License.txt'), 'kenney-medieval-rts-license.txt'],
    [path.join(particleRoot, 'License.txt'), 'kenney-particle-license.txt'],
    [path.join(rtsRoot, 'Tilesheet', 'Tilesheet info.txt'), 'kenney-medieval-rts-tilesheet-info.txt'],
  ];
  for (const [src, name] of licenses) {
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(licDir, name));
  }
}

/* 小苏像素包 */
runImport({
  sourceGame: 'xiaosu',
  sourcePath: xiaosuRoot,
  entries: xiaosuEntries,
  manifestName: 'xiaosu-import.json',
  excluded: {
    licenseNotice: '免费使用条款 PNG 归档到 sources/licenses/xiaosu-free-terms.png，不作为美术资源登记',
  },
  notes: {
    origin: 'G:\\MyProjects\\资源\\像素素材包-小苏早睡',
    naming: '公共库路径 characters/xs、terrain/xs、art-source/xs，catalog 前缀 characters.xs. / terrain.xs. / data.xs.',
  },
  apply,
});

/* Kenney 三包 */
runImport({
  sourceGame: 'kenney',
  sourcePath: sourceRoot,
  entries: kenneyEntries,
  manifestName: 'kenney-import.json',
  excluded: {
    thumbsDb: 'Windows Thumbs.db 缓存',
    swf: 'SWF 旧格式，矢量已收 SVG',
    blackBackgroundParticle: 'PNG (Black background) 与透明底粒子图同图异底，只收透明底版本',
    unityPackage: 'Unity samples/*.unitypackage 为引擎专用示例工程',
    previewsBranding: 'Preview_KenneyNL.png 为品牌预览，不入库',
    licenseTxt: 'License.txt / Tilesheet info.txt 归档到 sources/licenses/',
  },
  notes: {
    origin: 'G:\\MyProjects\\资源\\kenney_foliage-pack、kenney_medieval-rts、kenney_particle-pack',
    naming: '公共库路径 terrain/kn、characters/kn、vfx/kn、promo/kn-*，catalog 前缀 terrain.kn.* / characters.kn.* / vfx.kn.* / data.kn.* / promo.kn.*',
  },
  apply,
});