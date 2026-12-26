/**
 * 工程师布雷 / 地图陷阱
 * 运行：node tests/self-test-v1-engineer-traps.mjs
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
    'src/runtime/project-meta.json': { projectId: 'v1-trap-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

let pass = 0;
let fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

const { LEVELS, FIELD_TRAP_RULES } = await import('../src/config/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { metaWhitelistOf } = await import('../src/config/factions/registry.js');
const campaign = await import('../src/systems/campaign.js');
const traps = await import('../src/systems/campaignFieldTraps.js');

const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6, 7, 8, 9], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, metaWhitelistOf('iron-crown')),
});

const lvl10 = LEVELS.find(l => l.id === 10);
ok(lvl10 && lvl10.fieldTraps && lvl10.fieldTraps.count >= 5, '第 10 关配置地雷阵');

const w = campaign.createCampaignWorld(readBattleConfig(), makeP(), 10, CAMP_MAP);
ok((w.fieldTraps || []).filter(t => t.team === 'enemy').length >= 5, '开局生成敌军地雷');

const heroHp = w.hero.health;
const trap = w.fieldTraps[0];
w.hero.x = trap.x; w.hero.y = trap.y;
traps.tickFieldTraps(w, 0.05);
ok(w.hero.health < heroHp, '踏雷伤英雄');

const w2 = campaign.createCampaignWorld(readBattleConfig(), makeP(), 2, CAMP_MAP);
w2.enemies.length = 0;
const eng = campaign.spawnUnit(w2, 'engineer', 'guard');
ok(eng.mineLayer && eng.trapDisarm, '工程师带布雷/拆雷能力');
const mine = traps.spawnFieldTrap(w2, eng.x, eng.y, 'player', { sourceId: eng.id, damage: 50 });
const foe = { id: 'e1', x: mine.x, y: mine.y, health: 200, maxHealth: 200, alive: true, radius: 12, flying: false };
w2.enemies.push(foe);
traps.tickFieldTraps(w2, 0.05);
ok(foe.health < 200, '己方地雷伤敌军');

const w3 = campaign.createCampaignWorld(readBattleConfig(), makeP(), 2, CAMP_MAP);
w3.enemies.length = 0;
w3.resources.gold = 999; w3.resources.wood = 999;
const eng3 = campaign.spawnUnit(w3, 'engineer', 'mobile');
const bad = traps.spawnFieldTrap(w3, eng3.x + 20, eng3.y, 'enemy', { damage: 30 });
eng3.state = 'idle';
for (let i = 0; i < 50; i++) traps.stepEngineerTrapWork(w3, 0.1);
ok(!bad.alive, '工程师拆除敌军地雷');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);