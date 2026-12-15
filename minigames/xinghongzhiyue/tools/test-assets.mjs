/** 资源槽注册表自测：解析、兜底、工单统计 */
import { assetUrl, sfxUrl, hasAsset, catalog, missing, progress } from '../kits/AssetRegistry.js';

const fails = [];
const ok = (label, cond) => { if (!cond) fails.push(label); };

// 现有资源：cover / icon 标记 done（cover 已转 WebP，icon 仍是占位 png 名）
ok('ui.cover 可解析', assetUrl('ui.cover') === 'assets/cover.webp');
ok('ui.icon 可解析', assetUrl('ui.icon') === 'assets/icon.png');

// todo 资源必须返回 null（迫使调用方兜底）
ok('sfx.hit 已生产可解析', sfxUrl('hit') === 'assets/audio/sfx/hit.mp3');
ok('sfx.ui_click 已生产可解析', sfxUrl('ui_click') === 'assets/audio/sfx/ui_click.mp3');
ok('bgm.lobby 未生产返回 null', assetUrl('bgm.lobby') === null);
ok('voice.lin.greet 未生产返回 null', assetUrl('voice.lin.greet') === null);
ok('不存在的 id 返回 null', assetUrl('sfx.nope') === null);

// 工单统计
const p = progress();
ok('progress 总数 46', p.total === 46);
ok('progress done=16（2 图 + 14 音效）', p.done === 16);
ok('icon 槽 14 个且全部待生产', catalog().icon.total === 14 && catalog().icon.done === 0);
ok('missing 不含已 done', !missing().includes('ui.cover') && !missing().includes('sfx.hit'));
const cat = catalog();
ok('catalog 有 sfx 组', !!cat.sfx && cat.sfx.total >= 12);
ok('catalog 有 bgm 组', !!cat.bgm && cat.bgm.total === 6);
ok('catalog 有 icon 组', !!cat.icon && cat.icon.total === 14);

if (fails.length) {
  console.error('资源槽自测失败：');
  for (const f of fails) console.error('  - ' + f);
  process.exit(1);
}
console.log(`资源槽自测：通过（共 ${p.total} 槽，已交付 ${p.done}，待生产 ${p.todo}）`);