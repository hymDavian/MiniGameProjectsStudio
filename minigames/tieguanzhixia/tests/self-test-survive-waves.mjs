/**
 * 坚守关来袭波次：满编时仍应挤出守军并生成 wave 单位，避免第三波卡死。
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
    'src/runtime/project-meta.json': { projectId: 'survive-waves-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { metaWhitelistOf } = await import('../src/config/factions/registry.js');
const campaign = await import('../src/systems/campaign.js');
const objectives = await import('../src/systems/campaignObjectives.js');

const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const WL = metaWhitelistOf('iron-crown');
const makeP = () => ({
    factionId: 'iron-crown', cleared: [1, 2, 3], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
});

let pass = 0;
let fail = 0;
function ok(cond, msg) {
    if (cond) { pass++; console.log('  ✓ ' + msg); }
    else { fail++; console.log('  ✗ ' + msg); }
}

const w = campaign.createCampaignWorld(readBattleConfig(), makeP(), 4, CAMP_MAP);
const level = w.level;
ok(level.objective.type === 'survive' && level.waves.at.length === 3, '第 4 关为三波坚守');

const outpost = w.structures.find(s => s.kind === 'outpost');
for (let i = 0; i < 40; i++) {
    campaign.spawnEnemy(w, outpost.x + i * 3, outpost.y + 200, 'grunt', 0, '');
}
ok(w.enemies.filter(e => e.alive).length >= 40, '战场敌军满编');

const spawned = campaign.spawnEnemy(w, outpost.x, outpost.y + 300, 'grunt', 3, 'keep');
ok(Boolean(spawned), '来袭波次在满编时仍能生成（挤出守军或短时超限）');
ok(w.enemies.some(e => e.alive && e.waveId === 3), '第三波单位存在');

w.elapsed = 195;
w.waves.index = 3;
w.waves.pending = null;
w.enemies.forEach(e => { if (e.waveId > 0) e.alive = false; });
ok(objectives.updateCampaignObjective(w), '三波击退且超时后坚守目标达成');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);