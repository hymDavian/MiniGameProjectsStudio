/**
 * 2026-12-24 冲突决议回归：冲锋越崖、随机战弩手、精锐主城 3 级、工人 4 秒、突进残留。
 *
 * 运行：node tests/self-test-conflict-resolutions.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'conflict-resolutions-test';

const mem = new Map();
globalThis.localStorage = {
    getItem: (key) => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, value) => { mem.set(key, String(value)); },
    removeItem: (key) => { mem.delete(key); },
    clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
    'src/runtime/project-meta.json': { projectId: PROJECT_ID },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
if (typeof globalThis.CustomEvent !== 'function') {
    globalThis.CustomEvent = class CustomEvent {
        constructor(type, options) { this.type = type; this.detail = options && options.detail; }
    };
}
globalThis.dispatchEvent = () => true;

const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
async function test(name, fn) {
    try {
        await fn();
        state.pass += 1;
        console.log('  ✓ ' + name);
    } catch (error) {
        state.fail += 1;
        const message = error && error.message ? error.message : String(error);
        state.failed.push({ name, message });
        console.log('  ✗ ' + name + ' — ' + message.replace(/\n/g, '\n      '));
    }
}
function readSource(relativePath) { return readFileSync(join(ROOT, relativePath), 'utf8'); }

const campaign = await import('../src/systems/campaign.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { deriveSceneMap, canStand } = await import('../src/world/sceneMap.js');
const { campaignCanWalk, campaignCliffAt } = await import('../src/world/campaignNavigation.js');
const { UNIT_UPGRADE_RULES, CLIFF_RULES, UNIT_TYPES } = await import('../src/config/campaign.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const reg = await import('../src/config/factions/registry.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});

function makeP(over = {}) {
    return Object.assign({
        factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'lancer', standby: 'guard', recruited: ['lancer', 'commander', 'gunner'],
        runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
    }, over);
}

function makeWorld(hero = 'lancer') {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP({ hero }), 2, CAMP_MAP);
    w.enemies.length = 0;
    w.neutralCamps = [];
    if (w.waves) w.waves.nextAt = 99999;
    return w;
}

function findOpenLane(world) {
    const hero = world.hero;
    const origins = [
        { x: hero.x, y: hero.y },
        { x: hero.spawnX, y: hero.spawnY },
        { x: 900, y: 900 },
        { x: 1200, y: 1100 },
        { x: 1600, y: 1200 },
    ];
    for (const origin of origins) {
        for (let x = origin.x; x < origin.x + 280; x += 8) {
            let ok = true;
            for (let dx = 0; dx <= 220; dx += 8) {
                if (!canStand(world.map, x + dx, origin.y) || !campaignCanWalk(world, x + dx, origin.y, hero)) {
                    ok = false;
                    break;
                }
            }
            if (ok) return { x, y: origin.y };
        }
    }
    throw new Error('找不到可注入悬崖的开阔走道');
}

function placeCliffAhead(world) {
    const lane = findOpenLane(world);
    world.hero.x = lane.x;
    world.hero.y = lane.y;
    world.hero.facing.x = 1;
    world.hero.facing.y = 0;
    world.terrain.cliff = [{ x: lane.x + 48, y: lane.y, w: 28, h: 120 }];
    assert(campaignCanWalk(world, world.hero.x, world.hero.y, world.hero), '英雄起点可走');
    assert(campaignCliffAt(world, lane.x + 48, lane.y), '前方已注入悬崖');
    return lane;
}

section('A. 配置与残留');
await test('A1 工人训练 4 秒，battle.json 不再写 8，突进字段已删', () => {
    eq(UNIT_TYPES.worker.train, 4, 'units.js 工人训练');
    const battle = JSON.parse(readSource('src/config/battle.json'));
    eq(battle.battle.workerTrainSeconds.value, 4, 'battle.json 工人训练');
    assert(!battle.battle.dashSeconds, 'battle.json 已删除 dashSeconds');
    assert(!/dashSeconds/.test(readSource('src/config/battle.json')), '配置正文无 dashSeconds');
});
await test('A2 精锐升级门槛是主城 3 级，越崖距离仍为 96', () => {
    eq(UNIT_UPGRADE_RULES.steps[1].minKeepLevel, 3, '精锐主城 3 级');
    eq(CLIFF_RULES.vaultRange, 96, '越崖距离');
});
await test('A3 随机战招兵清单含弩手，默认配比仍为 0', () => {
    const kinds = reg.randomBattleUnitsOf('iron-crown');
    assert(kinds.includes('crossbow'), '随机战清单含弩手');
    const mix = reg.getFaction('iron-crown').config.randomBattle.mix;
    eq(mix.crossbow, 0, '弩手默认配比 0');
});
await test('A4 演练计数改成现行三技能，第三槽对外叫专属技能', () => {
    const drill = readSource('src/ui/game/DrillUi.js');
    assert(!/突进 0/.test(drill), '演练初始计数不再写突进');
    assert(/专属技能/.test(drill), '第三槽对外叫专属技能');
    assert(/ic-ultimate-tag/.test(drill) && />大招</.test(drill), '大招只作角标');
    assert(!/dash:/.test(readSource('src/world/skillIcons.js')), '技能图标不再登记 dash');
});

section('B. 冲锋越崖');
await test('B1 枪骑冲锋可翻过一道崖，走路不能翻', () => {
    const w = makeWorld('lancer');
    const lane = placeCliffAhead(w);
    const startX = w.hero.x;
    for (let i = 0; i < 40; i++) {
        heroCombat.updateHeroCombat(w, { move: { x: 1, y: 0 }, actions: {}, aims: {} }, w.combatConfig || BATTLE_CONFIG, 0.05);
    }
    assert(w.hero.x < lane.x + 40, '走路停在崖前，实际 x=' + w.hero.x);
    assert(!campaignCliffAt(w, w.hero.x, w.hero.y), '走路后英雄不站在崖上');
    w.hero.x = startX;
    w.hero.y = lane.y;
    w.hero.facing.x = 1;
    w.hero.facing.y = 0;
    w.cooldowns[1] = 0;
    const ok = heroCombat.castHeroSkillNow(w, w.combatConfig || BATTLE_CONFIG, 'skill2');
    eq(ok, true, '铁骑破阵可施放');
    assert(w.hero.x > lane.x + 62, '冲锋翻到崖对面，实际 x=' + w.hero.x);
    assert(campaignCanWalk(w, w.hero.x, w.hero.y, w.hero), '落点可站');
    assert(/翻过悬崖/.test(w.feedback || ''), '越崖有反馈：' + w.feedback);
});
await test('B2 骑士统领冲锋同样可越崖', () => {
    const w = makeWorld('commander');
    const lane = placeCliffAhead(w);
    w.cooldowns[1] = 0;
    const ok = heroCombat.castHeroSkillNow(w, w.combatConfig || BATTLE_CONFIG, 'skill2');
    eq(ok, true, '破军冲锋可施放');
    assert(w.hero.x > lane.x + 62, '骑士统领翻到崖对面，实际 x=' + w.hero.x);
});
await test('B3 铁卫副技能无位移，不能越崖', () => {
    const w = makeWorld('guard');
    const lane = placeCliffAhead(w);
    w.cooldowns[1] = 0;
    heroCombat.castHeroSkillNow(w, w.combatConfig || BATTLE_CONFIG, 'skill2');
    assert(w.hero.x < lane.x + 40, '铁卫仍停在崖前，实际 x=' + w.hero.x);
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    console.log('失败项：');
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
}
process.exit(state.fail > 0 ? 1 : 0);
