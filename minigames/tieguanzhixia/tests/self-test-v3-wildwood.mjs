/**
 * V3.0 林间异境：隐身 / 扎根 / 6 关战役
 * 运行：node tests/self-test-v3-wildwood.mjs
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
    'src/runtime/project-meta.json': { projectId: 'v3-wildwood-test' },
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
const { STEALTH_RULES, BARK_RULES } = await import('../src/config/factions/wildwood/mechanics.js');
const { WILDWOOD_UNITS } = await import('../src/config/factions/wildwood/units.js');
const campaign = await import('../src/systems/campaign.js');
const stealth = await import('../src/systems/factionStealth.js');
const root = await import('../src/systems/factionRoot.js');
const { enemyTargetUnits } = await import('../src/systems/battleRules.js');
const { WILDWOOD_LEVELS } = await import('../src/config/factions/wildwood/campaign.js');

const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const BATTLE_CONFIG = readBattleConfig();
const makeP = (hero = 'wind-runner') => ({
    factionId: 'wildwood',
    cleared: [1, 2, 3, 4, 5, 6],
    hero,
    standby: 'wood-warden',
    recruited: [],
    runs: 0,
    medals: 0,
    officerRole: hero,
    meta: normalizeMeta({}, metaWhitelistOf('wildwood')),
});

ok(WILDWOOD_LEVELS.length === 6, '林间 6 关战役');
ok(resolveHero('wildwood', 'wood-warden').rootCapable, '林卫可扎根');
ok(resolveHero('wildwood', 'wind-runner').stealthCapable, '风行可隐身');

const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 1, CAMP_MAP);
ok(w.faction.id === 'wildwood', '林间战役世界');
ok(w.hero.stealthCapable, '英雄继承隐身标记');

const stalker = campaign.spawnUnit(w, 'stalker', 'mobile');
stalker.stealthActive = true;
stalker.stealthRevealTimer = 0;
const beforeTargets = enemyTargetUnits(w).length;
const foe = { id: 'e0', x: stalker.x + 30, y: stalker.y, health: 40, maxHealth: 40, alive: true, radius: 12, external: true, detectStealth: false };
w.enemies.push(foe);
const targetsHidden = enemyTargetUnits(w).filter(t => t === stalker).length;
ok(targetsHidden === 0, '隐身斥候不被敌军索敌');

foe.detectStealth = true;
foe.x = stalker.x;
foe.y = stalker.y;
ok(stealth.allyTargetableByEnemy(w, stalker), '反隐贴脸可索敌');

stalker.stealthActive = false;
stalker.stealthRevealTimer = 2;
ok(stealth.allyTargetableByEnemy(w, stalker), '显形后可被索敌');

w.enemies.length = 0;
const treant = campaign.spawnUnit(w, 'treant', 'guard');
ok(treant.rootCapable, '树精可扎根');
treant.x = w.hero.x + 40;
treant.y = w.hero.y;
const up = root.toggleWoodlandRoot(w);
ok(treant.rooted, '风行英雄近距切树精扎根：' + up);

const scout = campaign.spawnUnit(w, 'stalker', 'mobile');
scout.cooldown = scout.interval || 1.2;
scout.state = 'guard';
scout.hurtTime = 0;
scout.stealthActive = false;
scout.stealthIdle = 0;
const idleNeed = STEALTH_RULES.idleSeconds + 0.2;
stealth.tickWoodlandStealth(w, idleNeed);
ok(scout.stealthActive, '斥候站桩 tickWoodlandStealth 后进隐');
scout.state = 'march';
stealth.tickWoodlandStealth(w, 0.05);
ok(!scout.stealthActive, '移动打断隐身');

const wardenW = campaign.createCampaignWorld(BATTLE_CONFIG, makeP('wood-warden'), 1, CAMP_MAP);
const treant2 = campaign.spawnUnit(wardenW, 'treant', 'guard');
treant2.x = wardenW.hero.x + 50;
treant2.y = wardenW.hero.y;
root.toggleWoodlandRoot(wardenW);
ok(wardenW.hero.rooted, '林卫英雄先扎根自己');
root.toggleWoodlandRoot(wardenW);
ok(treant2.rooted, '林卫已扎根时再点切换最近树精');

ok(beforeTargets >= 1, '索敌列表基础可用');

ok(WILDWOOD_UNITS['thorn-guard'].barkArmor, '荆棘护卫配置树甲');
const barkWorld = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 1, CAMP_MAP);
const guard = campaign.spawnUnit(barkWorld, 'thorn-guard', 'guard');
ok(guard.barkArmor && guard.barkArmor.regenHpPerSecond === BARK_RULES.regenHpPerSecond, '出生继承树甲');
guard.hp = guard.maxHp * 0.5;
const hpBeforeBark = guard.hp;
root.tickWoodlandBark(barkWorld, 2);
ok(guard.hp > hpBeforeBark, '树甲未扎根缓慢回血');
guard.rooted = true;
const hpRooted = guard.hp;
root.tickWoodlandBark(barkWorld, 2);
ok(guard.hp === hpRooted, '扎根时树甲 tick 不叠回血');

const nightWorld = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 3, CAMP_MAP);
ok(nightWorld.level.fog === 'dense', '第 3 关夜雾');
ok(stealth.woodlandNightActive(nightWorld), '夜雾关判定夜间');
const dayNeed = stealth.stealthIdleNeed(barkWorld, barkWorld.hero);
const nightNeed = stealth.stealthIdleNeed(nightWorld, nightWorld.hero);
ok(nightNeed < dayNeed, '夜雾隐身蓄力更快');
const nightScout = campaign.spawnUnit(nightWorld, 'stalker', 'mobile');
nightScout.cooldown = nightScout.interval || 1.2;
nightScout.state = 'guard';
nightScout.hurtTime = 0;
nightScout.stealthActive = false;
nightScout.stealthIdle = 0;
nightScout._stealthPrevX = nightScout.x;
nightScout._stealthPrevY = nightScout.y;
const scoutNightNeed = stealth.stealthIdleNeed(nightWorld, nightScout);
ok(scoutNightNeed < STEALTH_RULES.idleSeconds, '夜雾斥候蓄力短于白昼');
stealth.tickWoodlandStealth(nightWorld, scoutNightNeed + 0.05);
ok(nightScout.stealthActive, '夜雾斥候按缩短蓄力进隐');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);