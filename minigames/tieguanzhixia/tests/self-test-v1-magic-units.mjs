/**
 * V1.1 火法 / 术士进阶兵种
 * 运行：node tests/self-test-v1-magic-units.mjs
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
    'src/runtime/project-meta.json': { projectId: 'v1-magic-units-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

let pass = 0;
let fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

const reg = await import('../src/config/factions/registry.js');
const { TECH_LINES, SETTLEMENT_BUILDINGS, SETTLEMENT_KINDS } = await import('../src/config/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const abilities = await import('../src/systems/unitAbilities.js');
const campaign = await import('../src/systems/campaign.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const randomBattle = await import('../src/systems/randomBattle.js');

const CFG = reg.getFaction('iron-crown').config;
const UNLOCKS = { pyromancer: 'arms-pyromancer', warlock: 'arms-warlock' };
const NEW = ['pyromancer', 'warlock'];
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const BATTLE = readBattleConfig();
const makeP = () => ({
    factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
});

const report = reg.validateRegistry();
ok(report.ok, 'registry 合法');

for (const id of NEW) {
    const u = CFG.units[id];
    ok(u && u.attackType === 'magic' && u.unlock === UNLOCKS[id], id + ' 配置与科技解锁');
    ok(CFG.defaults.mix[id] === 0 && CFG.randomBattle.mix[id] === 0, id + ' 默认配比 0');
    const spec = SETTLEMENT_BUILDINGS[UNLOCKS[id]];
    ok(spec && SETTLEMENT_KINDS.includes(spec.kind), id + ' 聚落建筑登记');
}

const adv = TECH_LINES.find(line => line.id === 'arms-advanced');
ok(adv && adv.nodes.some(n => n.id === 'arms-pyromancer') && adv.nodes.some(n => n.id === 'arms-warlock'), '军备精研含法系两节点');

const w = campaign.createCampaignWorld(BATTLE, makeP(), 2, CAMP_MAP);
w.enemies.length = 0;
w.waves.nextAt = 99999;
for (const node of adv.nodes) {
    if (w.develop.done.indexOf(node.id) === -1) campaign.markDevelopDone(w, node.id, node.name, true);
}
const pyroUnit = campaign.spawnUnit(w, 'pyromancer', 'mobile');
ok(pyroUnit, '可生成火法');
ok(pyroUnit && pyroUnit.blaze && pyroUnit.curse == null, '火法带 blaze 无 curse');

const foe = { id: 't1', x: pyroUnit.x + 40, y: pyroUnit.y, health: 500, maxHealth: 500, alive: true, radius: 12, armorType: 'light' };
w.enemies.push(foe);
const beforeFx = (w.effects || []).length;
abilities.tryPyromancerBlaze(w, pyroUnit, foe, 30);
ok((w.effects || []).length > beforeFx, '火法落下火区');
abilities.tickAllyBlazeZones(w, 0.6, { damageEnemy: (e, dmg) => { e.health -= dmg; } });
ok(foe.health < 500, '火区造成伤害');

const war = campaign.spawnUnit(w, 'warlock', 'mobile');
ok(war && war.curse, '术士带腐咒');
const victim = { id: 't2', x: war.x, y: war.y, health: 400, maxHealth: 400, alive: true, radius: 12, healReduce: 1, dotTimer: 0, dotRate: 0 };
w.enemies.push(victim);
abilities.applyWarlockCurse(victim, 20, war.curse);
ok(victim.dotTimer >= 3 && victim.healReduce <= 0.55, '腐咒 DoT 与治疗减免');

const rbMap = generateRandomBattleMap(55555, { enemies: 2, allies: 1, neutralCamps: [] });
const rw = randomBattle.createRandomBattleWorld(BATTLE, makeP(), { enemies: 2, allies: 1, neutralCamps: [] }, rbMap.map);
const spawned = randomBattle.spawnBattleUnit(rw, rw.factions.find(f => f.team === 'player'), 'warlock', 'mobile');
ok(spawned && spawned.curse && spawned.blaze == null, '随机战术士字段齐全');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);