/**
 * V1.1 第 11 关 evacuate（河谷突围）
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
    'src/runtime/project-meta.json': { projectId: 'v1-evacuate-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

let pass = 0;
let fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

const { LEVELS, CHAPTER_SIDE_MISSIONS } = await import('../src/config/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { metaWhitelistOf } = await import('../src/config/factions/registry.js');
const campaign = await import('../src/systems/campaign.js');
const objectives = await import('../src/systems/campaignObjectives.js');
const evac = await import('../src/systems/campaignEvacuate.js');

const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown', cleared: Array.from({ length: 10 }, (_, i) => i + 1),
    hero: 'guard', standby: 'ranger', recruited: [], runs: 0, medals: 0, officerRole: 'guard',
    meta: normalizeMeta({}, metaWhitelistOf('iron-crown')),
});

console.log('\n## A. 配置');
const level = LEVELS.find(item => item.id === 11);
ok(level && level.objective.type === 'evacuate', '第 11 关 evacuate');
ok(CHAPTER_SIDE_MISSIONS.length === LEVELS.length, '支线条数一致');

console.log('\n## B. 运行时');
const w = campaign.createCampaignWorld(readBattleConfig(), makeP(), 11, CAMP_MAP);
w.enemies.length = 0;
ok(w.evacuate && w.evacuate.dest && w.ruins, '撤离点绑定遗迹');
ok(w.command.label.indexOf('突围') !== -1, '默认军令为突围');

const dest = w.evacuate.dest;
w.hero.x = dest.x;
w.hero.y = dest.y;
w.hero.down = false;
w.hero.health = w.hero.maxHealth;
const ally = w.allies.find(u => u.alive && u.kind !== 'worker');
if (ally) { ally.x = dest.x; ally.y = dest.y; }
ok(objectives.updateCampaignObjective(w), '英雄+兵抵达遗迹即胜');

const w2 = campaign.createCampaignWorld(readBattleConfig(), makeP(), 11, CAMP_MAP);
w2.enemies.length = 0;
const keep = w2.structures.find(s => s.kind === 'keep');
keep.alive = false;
keep.hp = 0;
w2.elapsed = 200;
w2.evacuate.keepLostAt = 40;
ok(evac.tickEvacuatePressure(w2) === 'defeat', '王城陷落超时判败');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);