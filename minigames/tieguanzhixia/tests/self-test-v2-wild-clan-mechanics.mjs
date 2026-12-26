/**
 * V2.0 荒野氏族：图腾布设 + 猎食经济
 * 运行：node tests/self-test-v2-wild-clan-mechanics.mjs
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
    'src/runtime/project-meta.json': { projectId: 'v2-wild-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
globalThis.dispatchEvent = () => true;

let pass = 0;
let fail = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }

const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { metaWhitelistOf } = await import('../src/config/factions/registry.js');
const campaign = await import('../src/systems/campaign.js');
const totems = await import('../src/systems/factionTotems.js');
const hunt = await import('../src/systems/factionHunt.js');
const { WILD_CLAN_UNITS } = await import('../src/config/factions/wildClan/units.js');

const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const BATTLE_CONFIG = readBattleConfig();
const makeP = () => ({
    factionId: 'wild-clan',
    cleared: [1, 2, 3, 4, 5, 6],
    hero: 'blood-chief',
    standby: 'wolf-mother',
    recruited: [],
    runs: 0,
    medals: 0,
    officerRole: 'blood-chief',
    meta: normalizeMeta({}, metaWhitelistOf('wild-clan')),
});

ok(WILD_CLAN_UNITS.shaman.totemLayer, '萨满配置 totemLayer');

const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 1, CAMP_MAP);
ok(w.faction.id === 'wild-clan', '荒野氏族战役世界');
w.resources.gold = 500;
w.resources.wood = 500;
const msg = totems.placeTotemAtHero(w);
ok(msg && msg.includes('图腾'), '英雄插图腾成功反馈');
ok((w.totems || []).length === 1, '场上生成 1 座图腾');

const ally = campaign.spawnUnit(w, 'shaman', 'guard');
ok(ally.totemLayer, '萨满运行时带 totemLayer');
ally.state = 'idle';
w.resources.gold = 5;
w.resources.wood = 5;
if (w.vault) w.vault.gold = 9999;
const totemsBeforeAi = (w.totems || []).length;
for (let i = 0; i < 40; i++) totems.stepShamanTotemWork(w, 0.1);
ok((w.totems || []).length === totemsBeforeAi, '公共金不足时萨满不花金库自动插桩');
w.resources.gold = 999;
w.resources.wood = 999;
for (let i = 0; i < 40; i++) totems.stepShamanTotemWork(w, 0.1);
ok((w.totems || []).length >= 2, '萨满自动插图腾');

const injured = campaign.spawnUnit(w, 'axeman', 'mobile');
injured.hp = 40;
injured.maxHp = 175;
const totem = w.totems[0];
injured.x = totem.x + 20;
injured.y = totem.y;
injured.healReduce = 0.5;
const hpBeforeHeal = injured.hp;
totems.tickTotems(w, 2);
ok(injured.hp > hpBeforeHeal, '图腾范围治疗友军');
ok(injured.hp - hpBeforeHeal < 12, 'healReduce=0.5 时治疗量约为正常一半');

const food0 = w.resources.food || 0;
w.hero.health = Math.max(1, Math.floor(w.hero.maxHealth * 0.5));
const heroHp0 = w.hero.health;
w.enemies.length = 0;
const foe = { id: 'e-hunt', x: w.hero.x + 30, y: w.hero.y, health: 1, maxHealth: 1, alive: true, radius: 12, external: true };
w.enemies.push(foe);
w.hooks.damageEnemy(foe, 99, 'unit-hit', w.hero);
ok((w.resources.food || 0) > food0, '猎食击杀加粮');
ok(w.hero.health > heroHp0, '猎食击杀英雄回血');

const wIron = campaign.createCampaignWorld(BATTLE_CONFIG, {
    ...makeP(),
    factionId: 'iron-crown',
    hero: 'guard',
    meta: normalizeMeta({}, metaWhitelistOf('iron-crown')),
}, 2, CAMP_MAP);
const foodIron = wIron.resources.food || 0;
wIron.enemies.push({ id: 'e2', health: 1, maxHealth: 1, alive: true, radius: 12, external: true, x: 0, y: 0 });
wIron.hooks.damageEnemy(wIron.enemies[0], 5, 'unit-hit', wIron.hero);
ok((wIron.resources.food || 0) === foodIron, '人族无猎食加成');

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
process.exit(fail > 0 ? 1 : 0);