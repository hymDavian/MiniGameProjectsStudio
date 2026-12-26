/**
 * V2.5 亡骨军团：尸体池 + 侵蚀瘟疫
 * 运行：node tests/self-test-v25-bone-legion.mjs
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
    'src/runtime/project-meta.json': { projectId: 'v25-bone-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

let pass = 0;
let fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { metaWhitelistOf, resolveHero } = await import('../src/config/factions/registry.js');
const { BONE_LEGION_UNITS } = await import('../src/config/factions/boneLegion/units.js');
const campaign = await import('../src/systems/campaign.js');
const corpses = await import('../src/systems/factionCorpses.js');
const plague = await import('../src/systems/factionPlague.js');
const { BONE_LEGION_LEVELS } = await import('../src/config/factions/boneLegion/campaign.js');

const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const BATTLE_CONFIG = readBattleConfig();
const makeP = () => ({
    factionId: 'bone-legion',
    cleared: [1, 2, 3, 4, 5, 6],
    hero: 'bone-lord',
    standby: 'lich',
    recruited: [],
    runs: 0,
    medals: 0,
    officerRole: 'bone-lord',
    meta: normalizeMeta({}, metaWhitelistOf('bone-legion')),
});

ok(BONE_LEGION_LEVELS.length === 6, '亡骨 6 关战役');
ok(resolveHero('bone-legion', 'bone-lord').id === 'bone-lord', '亡灵领主英雄');

const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 1, CAMP_MAP);
ok(w.faction.id === 'bone-legion', '亡骨战役世界');
w.enemies.length = 0;
const foe = { id: 'e1', x: w.hero.x + 40, y: w.hero.y, health: 50, maxHealth: 50, alive: true, radius: 12, external: true };
w.enemies.push(foe);
w.hooks.damageEnemy(foe, 99, 'unit-hit', w.hero);
ok((w.corpses || []).length >= 1, '击杀留下战场尸体');

const goldBeforeHarvest = Number(w.resources.gold) || 0;
corpses.tickCorpseHarvest(w, 0.2);
ok((w.corpseStock || 0) >= 1, '英雄收尸入库');
ok((Number(w.resources.gold) || 0) > goldBeforeHarvest, '收尸回收金币');

const ghoul = campaign.spawnUnit(w, 'ghoul', 'mobile');
ghoul.corpseHarvest = BONE_LEGION_UNITS.ghoul.corpseHarvest;
corpses.spawnCorpse(w, ghoul.x + 30, ghoul.y, 2);
corpses.tickCorpseHarvest(w, 0.2);
ok((w.corpseStock || 0) >= 2, '食尸鬼收尸');

w.corpseStock = 0;
w.resources.gold = 500;
w.resources.wood = 200;
w.resources.food = 50;
const skelType = BONE_LEGION_UNITS.skeleton;
ok(!corpses.corpseTrainAffordable(w, skelType), '无尸体不能召骷髅');
w.corpseStock = 2;
ok(corpses.corpseTrainAffordable(w, skelType), '有尸体可召骷髅');
const gold0 = w.resources.gold;
const corpses0 = w.corpseStock;
const payment = corpses.payCorpseTrain(w, skelType);
w.training.push({ kind: 'skeleton', remaining: 99, paidCost: payment.paidCost, corpsesPaid: payment.corpsesPaid });
ok((w.corpseStock || 0) < corpses0, '召骷髅消耗尸体');
campaign.cancelTraining(w, 0);
ok(Math.abs((w.resources.gold || 0) - gold0) < 0.01, '退训练单金/粮退回实付');
ok((w.corpseStock || 0) === corpses0, '退训练单尸体退回');

const witch = campaign.spawnUnit(w, 'crypt-witch', 'guard');
ok(witch.plague, '尸巫带瘟疫配置');
const plagueFoe = { id: 'e2', health: 200, maxHealth: 200, alive: true, x: witch.x + 50, y: witch.y, radius: 12, external: true };
w.enemies.push(plagueFoe);
plague.applyBonePlague(plagueFoe, 30, witch.plague);
plague.bonePlagueSplash(w, witch, plagueFoe, 30, witch.plague);
ok(plagueFoe.dotTimer > 0, '瘟疫叠 DoT');
ok(plagueFoe.dotSource === 'plague', '瘟疫来源标记');

ok((w.corpseStock || 0) >= 1, '开局墓场/库存有尸体');
const worker = (w.allies || []).find(unit => unit.alive && unit.kind === 'worker');
ok(Boolean(worker), '开局有掘墓工');
const woodBefore = Number(w.resources.wood) || 0;
const corpse = { id: 'corpse:test', x: worker.x + 8, y: worker.y, value: 2, life: 40, alive: true };
w.corpses.push(corpse);
worker.x = corpse.x;
worker.y = corpse.y;
for (let i = 0; i < 80; i++) campaign.updateCampaign(w, BATTLE_CONFIG, 0.1);
ok(worker.carryKind !== 'gold' && worker.carryKind !== 'wood', '掘墓工不背金木');
ok((Number(w.resources.wood) || 0) >= woodBefore, '收尸后木材不因采集减少');
ok((w.corpseStock || 0) >= 1, '掘墓工或墓场维持尸体库存');

const iron = campaign.createCampaignWorld(BATTLE_CONFIG, Object.assign(makeP(), { factionId: 'iron-crown', hero: 'guard', standby: 'ranger', officerRole: 'guard', meta: normalizeMeta({}, ['iron-crown']) }), 1, CAMP_MAP);
const ironWorker = (iron.allies || []).find(unit => unit.alive && unit.kind === 'worker');
ok(Boolean(ironWorker), '铁冠仍有采矿工人');
ok(!corpses.isBoneLegionPlayer(iron), '铁冠不走招魂经济');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);