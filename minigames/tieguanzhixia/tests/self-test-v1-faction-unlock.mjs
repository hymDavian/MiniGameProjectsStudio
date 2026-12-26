/**
 * 亡灵/森林阵营：战役通关解锁 + 可玩验收
 * 运行：node tests/self-test-v1-faction-unlock.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const mem = new Map();
globalThis.localStorage = {
    getItem: (key) => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, value) => { mem.set(key, String(value)); },
    removeItem: (key) => { mem.delete(key); },
    clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
    'src/runtime/project-meta.json': { projectId: 'faction-unlock-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

let pass = 0;
let fail = 0;
function assert(c, m) {
    if (c) { pass++; console.log('  ✓ ' + m); }
    else { fail++; console.log('  ✗ ' + m); }
}
function eq(a, b, m) { assert(a === b, m + (a === b ? '' : ` (${JSON.stringify(a)} vs ${JSON.stringify(b)})`)); }

const {
    isFactionSelectable, isFactionUnlockMet, factionLockLabel,
} = await import('../src/ui/game/factionData.js');
const {
    saveFactionProgress, reloadProgress, switchFaction, loadFactionProgress,
} = await import('../src/systems/progressService.js');
const { getFaction, listFactions } = await import('../src/config/factions/registry.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { metaWhitelistOf } = await import('../src/config/factions/registry.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');

function seedWildClanCleared(levels) {
    reloadProgress();
    const base = loadFactionProgress('wild-clan');
    saveFactionProgress('wild-clan', Object.assign({}, base, { cleared: levels.slice() }));
}
function seedBoneCleared(levels) {
    const base = loadFactionProgress('bone-legion');
    saveFactionProgress('bone-legion', Object.assign({}, base, { cleared: levels.slice() }));
}

console.log('\n## 解锁门槛');
reloadProgress();
assert(!isFactionSelectable('bone-legion'), '未通关氏族时亡骨不可选');
assert(!isFactionSelectable('wildwood'), '未通关亡骨时森林不可选');
assert(isFactionSelectable('iron-crown'), '铁冠默认可选');
assert(isFactionSelectable('wild-clan'), '氏族默认可选');

seedWildClanCleared([1, 2, 3, 4, 5]);
assert(!isFactionSelectable('bone-legion'), '氏族仅通 5 关时亡骨仍锁定');
eq(factionLockLabel(getFaction('bone-legion')), '通关荒野氏族 第 6 关后解锁', '亡骨锁定文案');

seedWildClanCleared([1, 2, 3, 4, 5, 6]);
assert(isFactionSelectable('bone-legion'), '氏族通第 6 关后亡骨可选');
assert(!isFactionSelectable('wildwood'), '亡骨未通 6 关时森林仍锁定');
eq(factionLockLabel(getFaction('bone-legion')), '', '亡骨解锁后无锁定文案');

seedBoneCleared([1, 2, 3, 4, 5, 6]);
assert(isFactionSelectable('wildwood'), '亡骨通第 6 关后森林可选');
assert(isFactionUnlockMet(getFaction('magma-empire')) === false, '熔岩需森林通第 6 关');

console.log('\n## 切族落盘');
reloadProgress();
seedWildClanCleared([1, 2, 3, 4, 5, 6]);
switchFaction('bone-legion');
assert(loadFactionProgress('bone-legion').factionId === 'bone-legion', '亡骨阵营层可读');
const { loadGlobalMeta } = await import('../src/systems/progressService.js');
eq(loadGlobalMeta().selectedFaction, 'bone-legion', '全局 selectedFaction 写入亡骨');

console.log('\n## 战役/随机战可玩');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const BATTLE_CONFIG = readBattleConfig();

const wBone = campaign.createCampaignWorld(BATTLE_CONFIG, {
    factionId: 'bone-legion',
    cleared: [1], hero: 'bone-lord', standby: 'lich', recruited: [],
    meta: normalizeMeta({}, metaWhitelistOf('bone-legion')),
}, 1, CAMP_MAP);
assert(wBone.faction && wBone.faction.id === 'bone-legion', '亡骨战役世界阵营');
assert(Number.isFinite(wBone.corpseStock), '亡骨尸体池初始化');
assert(wBone.hero && wBone.hero.id === 'bone-lord', '亡骨出战英雄');

const wWood = campaign.createCampaignWorld(BATTLE_CONFIG, {
    factionId: 'wildwood',
    cleared: [1], hero: 'wood-warden', standby: 'wind-runner', recruited: [],
    meta: normalizeMeta({}, metaWhitelistOf('wildwood')),
}, 1, CAMP_MAP);
assert(wWood.faction && wWood.faction.id === 'wildwood', '森林战役世界阵营');
eq(wWood.hero && wWood.hero.id, 'wood-warden', '森林出战英雄');

const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const gen = generateRandomBattleMap(19, { enemies: 1, allies: 0, mapArchetype: 'standard', biome: 'grassland' });
const rb = randomBattle.createRandomBattleWorld(BATTLE_CONFIG, {
    factionId: 'wildwood',
    cleared: [], hero: 'wood-warden', standby: '', recruited: [],
    meta: normalizeMeta({}, metaWhitelistOf('wildwood')),
}, { enemies: 1, allies: 0 }, gen.map);
assert(rb.faction && rb.faction.id === 'wildwood', '森林随机战玩家阵营');
const woodUnits = Object.keys(rb.faction.config.units || {}).filter(id => id !== 'worker');
assert(woodUnits.includes('stalker'), '随机战仍招森林兵种');

console.log('\n## UI 菜单逻辑（静态）');
const drillSrc = readFileSync(join(ROOT, 'src/ui/game/DrillUi.js'), 'utf8');
assert(/!isFactionSelectable\(f\.id\)/.test(drillSrc), '主菜单阵营条按 isFactionSelectable 禁用');
assert(!/f\.locked \|\| f\.playable/.test(drillSrc), '主菜单不再仅靠静态 locked 字段');

const boneDef = listFactions().find(f => f.id === 'bone-legion');
const woodDef = listFactions().find(f => f.id === 'wildwood');
assert(boneDef && boneDef.locked === true, '注册表仍标记亡骨为 gated');
assert(woodDef && woodDef.locked === true, '注册表仍标记森林为 gated');

console.log(`\n合计 通过 ${pass} 失败 ${fail}`);
process.exit(fail ? 1 : 0);