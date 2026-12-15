/** IconKit 自测：道具→图标 key 映射完整性 + 资源槽覆盖（不依赖浏览器） */
import { readFileSync } from 'node:fs';
import { iconKeyForItem, tintForItem, drawIcon } from '../kits/IconKit.js';
import { iconUrl, catalog } from '../kits/AssetRegistry.js';

const fails = [];
const ok = (label, cond) => { if (!cond) fails.push(label); };

const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const KNOWN = ['weapon', 'shield', 'armor', 'boots', 'ring', 'relic',
  'potion_heal', 'potion_haste', 'potion_ward', 'torch', 'ore', 'gem', 'rune', 'book'];

// 1. 每个道具都能落到一个已知形状，不能出现 unknown
for (const [id, it] of Object.entries(items)) {
  const key = iconKeyForItem({ ...it, id });
  ok(`${id} 映射到已知形状（实际 ${key}）`, KNOWN.includes(key));
}

// 2. 关键映射
ok('治疗药水 → potion_heal', iconKeyForItem({ id: 'potion' }) === 'potion_heal');
ok('疾行药剂 → potion_haste', iconKeyForItem({ id: 'haste_potion' }) === 'potion_haste');
ok('护体药剂 → potion_ward', iconKeyForItem({ id: 'ward_potion' }) === 'potion_ward');
ok('营地火把 → torch', iconKeyForItem({ id: 'camp_torch' }) === 'torch');
ok('铁矿 → ore', iconKeyForItem({ id: 'iron_ore' }) === 'ore');
ok('神秘宝石 → gem', iconKeyForItem({ id: 'mystic_gem' }) === 'gem');
ok('神速符 → rune', iconKeyForItem({ id: 'speed_rune' }) === 'rune');
ok('三本属性书都 → book', ['str_book', 'agi_book', 'int_book'].every((id) => iconKeyForItem({ id }) === 'book'));
ok('力量之书有独立主色', typeof tintForItem({ id: 'str_book' }) === 'string');
ok('武器槽道具 → weapon', iconKeyForItem({ id: 'steel_sword', slot: 'weapon' }) === 'weapon');
ok('数据可覆盖形状（iconKey 优先级最高）', iconKeyForItem({ id: 'potion', iconKey: 'relic' }) === 'relic');

// 3. 每个槽都有对应资源槽位，便于美术到位后热替换
for (const slot of ['weapon', 'shield', 'armor', 'boots', 'ring', 'relic']) {
  ok(`icon.slot.${slot} 槽存在`, !!iconUrl('slot', slot) || catalog().icon.items.some((x) => x.id === `icon.slot.${slot}`));
}
for (const key of KNOWN.filter((k) => !['weapon', 'shield', 'armor', 'boots', 'ring', 'relic'].includes(k))) {
  ok(`icon.item.${key} 槽存在`, catalog().icon.items.some((x) => x.id === `icon.item.${key}`));
}

// 4. node 环境没有 document，必须安全返回 null（不能炸，也不能假装有图）
ok('无 document 时 drawIcon 返回 null', drawIcon('weapon') === null);

if (fails.length) {
  console.error('图标自测失败：');
  for (const f of fails) console.error('  - ' + f);
  process.exit(1);
}
console.log(`图标自测：通过（${KNOWN.length} 种形状 · ${Object.keys(items).length} 个道具全覆盖）`);