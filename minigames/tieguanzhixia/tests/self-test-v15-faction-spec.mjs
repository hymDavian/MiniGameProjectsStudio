/**
 * V1.5 阵营专属数值专精
 * 运行：node tests/self-test-v15-faction-spec.mjs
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
    'src/runtime/project-meta.json': { projectId: 'v15-spec-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

let pass = 0;
let fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { metaWhitelistOf, getFaction } = await import('../src/config/factions/registry.js');
const campaign = await import('../src/systems/campaign.js');
const spec = await import('../src/systems/factionSpecialization.js');

const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const BATTLE_CONFIG = readBattleConfig();

const ironCfg = getFaction('iron-crown').config.specialization;
ok(ironCfg.defense.towerDamageMul > 1, '铁冠箭塔伤害专精');
const wildCfg = getFaction('wild-clan').config.specialization;
ok(wildCfg.defense.towerHpMul < 1, '氏族工事偏弱');
const boneCfg = getFaction('bone-legion').config.specialization;
ok(boneCfg.offense.siegeVsStructureMul > 1, '亡骨攻城专精');

const wIron = campaign.createCampaignWorld(BATTLE_CONFIG, {
    factionId: 'iron-crown', cleared: [1, 2], hero: 'guard', standby: 'ranger', recruited: [],
    meta: normalizeMeta({}, metaWhitelistOf('iron-crown')),
}, 2, CAMP_MAP);
const keepIron = wIron.structures.find(s => s.kind === 'keep');
ok(keepIron && keepIron.maxHp > 400, '铁冠王城耐久加成');

const wWild = campaign.createCampaignWorld(BATTLE_CONFIG, {
    factionId: 'wild-clan', cleared: [1, 2, 3, 4, 5, 6], hero: 'blood-chief', standby: 'wolf-mother', recruited: [],
    meta: normalizeMeta({}, metaWhitelistOf('wild-clan')),
}, 1, CAMP_MAP);
const keepWild = wWild.structures.find(s => s.kind === 'keep');
ok(keepWild && keepWild.maxHp < keepIron.maxHp, '氏族王城低于铁冠');

const wBone = campaign.createCampaignWorld(BATTLE_CONFIG, {
    factionId: 'bone-legion', cleared: [1, 2, 3, 4, 5, 6], hero: 'bone-lord', standby: 'lich', recruited: [],
    meta: normalizeMeta({}, metaWhitelistOf('bone-legion')),
}, 1, CAMP_MAP);
ok(spec.siegeStructureAttackMul(wBone, { preferStructures: true }) > 1.1, '亡骨攻城倍率');
ok(spec.scaledTowerDamage(wBone, 22) < 22, '亡骨箭塔偏弱');

const baseHp = 500;
const ironTower = { maxHp: baseHp, hp: baseHp };
const boneTower = { maxHp: baseHp, hp: baseHp };
spec.applyFactionTowerHp(wIron, ironTower);
spec.applyFactionTowerHp(wBone, boneTower);
ok(ironTower.maxHp > baseHp, '铁冠新塔 HP 高于基础');
ok(boneTower.maxHp < baseHp, '亡骨新塔 HP 低于基础');

const rider = campaign.spawnUnit(wWild, 'wolf-rider', 'mobile');
const wader = campaign.spawnUnit(wWild, 'thrower', 'mobile');
ok(rider.speed > wader.speed * 1.05, '狼骑有坐骑专精移速');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);