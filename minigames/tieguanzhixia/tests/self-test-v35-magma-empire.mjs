/**
 * V3.5 熔岩帝国：注册、解锁、攻城照料、战役世界
 * 运行：node tests/self-test-v35-magma-empire.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const mem = new Map();
globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
    clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
    'src/runtime/project-meta.json': { projectId: 'v35-magma-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

let pass = 0;
let fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

const { validateRegistry, getFaction, metaWhitelistOf } = await import('../src/config/factions/registry.js');
const { isFactionSelectable, factionContent } = await import('../src/ui/game/factionData.js');
const { saveFactionProgress, reloadProgress } = await import('../src/systems/progressService.js');
const { siegeCrewAttackMul } = await import('../src/systems/factionSiege.js');
const { allyHeavyDamageTakenMul } = await import('../src/systems/factionSpecialization.js');
const { damageCampaignAlly } = await import('../src/systems/combatStatusCore.js');
const { applyDamageToHero } = await import('../src/systems/heroCombat.js');
const { splashAround } = await import('../src/systems/unitAbilities.js');
const traps = await import('../src/systems/campaignFieldTraps.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');

console.log('\n## 注册表');
const report = validateRegistry();
ok(report.ok, 'validateRegistry 通过');
const cfg = getFaction('magma-empire').config;
ok(cfg.campaign.chapters.length === 6, '熔岩战役 6 关');
ok(cfg.units.sapper && cfg.units.sapper.repair && cfg.units.mortar.siegeCrew, '工兵/迫击炮字段');
ok(cfg.units['magma-beast'] && cfg.units['magma-beast'].blaze, '熔岩巨兽带火焰吐息');
ok(Object.keys(cfg.heroes).length >= 3, '至少 3 名英雄');

console.log('\n## 解锁');
reloadProgress();
ok(!isFactionSelectable('magma-empire'), '未通森林时熔岩不可选');
saveFactionProgress('wildwood', { factionId: 'wildwood', version: 3, cleared: [1, 2, 3, 4, 5, 6], unlocked: 6, medals: 0, talents: [], relics: [], threat: 0, runs: 0, hero: 'wood-warden', standby: '', meta: normalizeMeta({}, metaWhitelistOf('wildwood')) });
ok(isFactionSelectable('magma-empire'), '森林通第 6 关后熔岩可选');

console.log('\n## 攻城照料');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const BATTLE_CONFIG = readBattleConfig();
const world = campaign.createCampaignWorld(BATTLE_CONFIG, {
    factionId: 'magma-empire', cleared: [1], hero: 'forge-prince', standby: 'musket-captain', recruited: [],
    meta: normalizeMeta({}, metaWhitelistOf('magma-empire')),
}, 1, CAMP_MAP);
const mortar = campaign.spawnUnit(world, 'mortar', 'siege');
ok(siegeCrewAttackMul(world, mortar) < 1, '无工兵时迫击炮拆楼倍率降低');
const sapper = campaign.spawnUnit(world, 'sapper', 'support');
sapper.x = mortar.x + 40;
sapper.y = mortar.y;
ok(siegeCrewAttackMul(world, mortar) === 1, '工兵贴近时迫击炮满功率');
ok(allyHeavyDamageTakenMul(world, { armorType: 'heavy' }) < 1, '重甲友军享受阵营减伤');
ok(allyHeavyDamageTakenMul(world, { armorType: 'light' }) === 1, '轻甲不受重甲减伤');

console.log('\n## 溅射 / 布雷 / 真实受伤');
ok(mortar.splash && Number.isFinite(mortar.splash.unitMul) && Number.isFinite(mortar.splash.structureMul), '迫击炮溅射使用 unitMul/structureMul');
world.enemies.length = 0;
const primary = { id: 'splash-a', x: mortar.x + 20, y: mortar.y, health: 200, maxHealth: 200, alive: true, radius: 12 };
const nearby = { id: 'splash-b', x: mortar.x + 40, y: mortar.y, health: 200, maxHealth: 200, alive: true, radius: 12 };
world.enemies.push(primary, nearby);
const splashHits = splashAround(world, mortar, primary, 20, {
    hitEnemy: (enemy, amount) => { enemy.health -= amount; },
});
ok(splashHits >= 1 && nearby.health < 200, '迫击炮溅射打到邻近敌军');

world.resources.gold = 999;
world.resources.wood = 999;
sapper.state = 'idle';
sapper.hurtTime = 0;
const minesBefore = (world.fieldTraps || []).filter(t => t.alive && t.team === 'player').length;
for (let i = 0; i < 40; i++) traps.stepEngineerTrapWork(world, 0.1);
const minesAfter = (world.fieldTraps || []).filter(t => t.alive && t.team === 'player').length;
ok(minesAfter > minesBefore, '工兵脱战布雷');

const hammer = campaign.spawnUnit(world, 'hammer-infantry', 'guard');
const gunner = campaign.spawnUnit(world, 'musketeer', 'mobile');
hammer.hp = hammer.maxHp = 200;
gunner.hp = gunner.maxHp = 200;
damageCampaignAlly(world, hammer, 40);
damageCampaignAlly(world, gunner, 40);
ok(200 - hammer.hp < 200 - gunner.hp, '战役重甲步兵受伤低于轻甲火枪手');

const heroBefore = world.hero.health;
applyDamageToHero(world, 40, world.combatConfig);
ok(heroBefore - world.hero.health < 40, '重甲英雄受伤低于原始伤害');

const mix = factionContent('magma-empire').mixKinds.find(item => item.id === 'mortar');
ok(mix && mix.unlock === 'arms-siege' && mix.unlockLabel, '兵种面板回填迫击炮科技锁');
ok(/工兵需先建成/.test(cfg.campaign.chapters[0].tip), '第 1 关提示工兵需科技');
ok(/对建筑伤害降低/.test(cfg.campaign.chapters[2].tip), '第 3 关提示拆楼伤害降低');
ok(/熔岩巨兽/.test(cfg.campaign.chapters[5].tip), '第 6 关提示熔岩巨兽');
world.cap = 40;
const beast = campaign.spawnUnit(world, 'magma-beast', 'guard');
ok(beast && beast.blaze && beast.armorType === 'heavy', '战役可训熔岩巨兽并带火区');

const gen = generateRandomBattleMap(23, { enemies: 1, allies: 0, mapArchetype: 'standard', biome: 'grassland' });
const rb = randomBattle.createRandomBattleWorld(BATTLE_CONFIG, {
    factionId: 'magma-empire', cleared: [], hero: 'forge-prince', standby: '', recruited: [],
    meta: normalizeMeta({}, metaWhitelistOf('magma-empire')),
}, { enemies: 1, allies: 0 }, gen.map);
const rbHeavy = (rb.allies || []).find(unit => unit.kind === 'hammer-infantry');
const rbLight = (rb.allies || []).find(unit => unit.kind === 'musketeer');
ok(rbHeavy && rbLight, '随机战开局有重甲与轻甲');
rbHeavy.hp = rbHeavy.maxHp = 200;
rbLight.hp = rbLight.maxHp = 200;
rb.hooks.damageAlly(rbHeavy, 40);
rb.hooks.damageAlly(rbLight, 40);
ok(200 - rbHeavy.hp < 200 - rbLight.hp, '随机战重甲受伤低于轻甲');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);