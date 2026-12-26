/**
 * V1.1 第 12 关 trial（遗迹试炼）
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
    'src/runtime/project-meta.json': { projectId: 'v1-trial-test' },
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
const trial = await import('../src/systems/campaignTrial.js');

const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown', cleared: Array.from({ length: 11 }, (_, i) => i + 1),
    hero: 'guard', standby: 'ranger', recruited: [], runs: 0, medals: 0, officerRole: 'guard',
    meta: normalizeMeta({}, metaWhitelistOf('iron-crown')),
});

const level = LEVELS.find(item => item.id === 12);
ok(level && level.objective.type === 'trial', '第 12 关 trial');
ok(CHAPTER_SIDE_MISSIONS.length === LEVELS.length, '支线条数一致');

const w = campaign.createCampaignWorld(readBattleConfig(), makeP(), 12, CAMP_MAP);
const boss = trial.trialBoss(w);
ok(boss && boss.trialBoss, '试炼教官已生成');
ok(w.enemies.filter(e => e.trialGuard).length === 2, '两名试炼护卫');
ok(w.cap === 3 && w.workerCap === 0, '编制 3、无工人');
ok(w.allies.filter(u => u.alive && u.kind !== 'worker').length === 2, '开局仅盾兵+弓手');
ok(w.allies.every(u => u.kind === 'worker' || u.role === 'mobile'), '试炼部队编入机动');
ok(campaign.mobilizeMilitia(w) === '英雄试炼关不可征召', '禁止征召扩编');
ok(campaign.recruitLocal(w, 'mine') === '英雄试炼关不可招兵', '禁止分点招兵');

trial.noteTrialBossDefeated(w);
ok(objectives.updateCampaignObjective(w), '击败教官即胜');

const w2 = campaign.createCampaignWorld(readBattleConfig(), makeP(), 12, CAMP_MAP);
w2.enemies = [];
w2.allies.forEach(u => { if (u.kind !== 'worker') u.alive = false; });
w2.hero.down = true;
ok(trial.tickTrialDefeat(w2) === 'defeat', '英雄倒地且无遗军判败');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);