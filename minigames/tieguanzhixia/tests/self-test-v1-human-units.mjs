/**
 * V1.1 第一批「人族扩充」验证脚本（docs/design/15-version-roadmap-and-content.md §11.2）。
 *
 * 运行：node tests/self-test-v1-human-units.mjs
 * 覆盖：
 *   A. 配置与基线保护：三新兵种标签/解锁链/默认配比 0、军备精研线 gateKeep 3、三座聚落建筑、科技排序门槛。
 *   B. unitAbilities 共享内核：反骑减速、驱散/祝福、祝福计时、投石车溅射的选择性。
 *   C. 真实战役世界：科技解锁后训练、教士驱散祝福走主循环、投石车溅射落到射程外的次要目标。
 *   D. 真实随机战世界：spawnBattleUnit 生成三兵种并携带完整能力字段、共享内核接入主循环。
 *   E. UI/美术/接线静态：图标白名单与回退、科技门槛文案、三建筑造型、兵种译名、双系统接入点。
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-human-units-test';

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
globalThis.dispatchEvent = () => true;

const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
function close(actual, expected, epsilon, message) {
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > epsilon) throw new Error(`${message}：期望 ≈${expected}，实际 ${actual}`);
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

const combat = await import('../src/config/shared/combat.js');
const reg = await import('../src/config/factions/registry.js');
const { TECH_LINES, SETTLEMENT_BUILDINGS, SETTLEMENT_KINDS } = await import('../src/config/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { orderTechLines } = await import('../src/systems/developCore.js');
const abilities = await import('../src/systems/unitAbilities.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
});
const CFG = reg.getFaction('iron-crown').config;
const NEW_UNITS = ['spearman', 'priest', 'catapult'];
const UNLOCKS = { spearman: 'arms-spear', priest: 'arms-abbey', catapult: 'arms-siege' };

function makeCampaignWorld() {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    w.enemies.length = 0;
    w.neutralCamps = [];
    if (w.waves) w.waves.nextAt = 99999;
    w.scoutEye = { remaining: 60, radius: 99999, x: w.hero.x, y: w.hero.y };
    w.command = { type: 'follow', targetId: '', label: '跟随英雄', revision: 1 };
    return w;
}
function makeRandomWorld() {
    const generated = generateRandomBattleMap(77777, { enemies: 3, allies: 2, neutralCamps: [] });
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, makeP(), { enemies: 3, allies: 2, neutralCamps: [] }, generated.map);
}
const FOE_BASE = {
    kind: 'grunt', health: 99999, maxHealth: 99999, alive: true, radius: 18, flying: false,
    attack: null, attackCooldown: 999, mode: 'march', slowMul: 1, speedBuffMul: 1,
    attackBuffMul: 1, resistMul: 1, healReduce: 1, hurtTime: 0, stunRemaining: 0,
    shield: 0, dotTimer: 0, dotRate: 0, attackType: 'normal', armorType: 'light',
    unitRole: 'frontline', formation: 'front', behavior: 'hold-line',
};
function lightFog(w, x, y) {
    const cx = Math.floor(x / w.fog.cell), cy = Math.floor(y / w.fog.cell);
    w.fog.state[cy * w.fog.cols + cx] = 2;
}

section('A. 配置与 V0.5 基线保护');
await test('A1 三新兵种标签合法、解锁链完整、默认配比全为 0', () => {
    const report = reg.validateRegistry();
    assert(report.ok, 'registry 有硬错误：' + (report.issues || []).join(' / '));
    for (const id of NEW_UNITS) {
        const unit = CFG.units[id];
        assert(unit, '缺兵种 ' + id);
        assert(combat.ATTACK_TYPES.includes(unit.attackType), id + ' attackType 合法');
        assert(combat.ARMOR_TYPES.includes(unit.armorType), id + ' armorType 合法');
        assert(combat.UNIT_ROLES.includes(unit.role), id + ' role 合法');
        eq(unit.unlock, UNLOCKS[id], id + ' 锁在对应科技后');
        const mix = CFG.mixKinds.find(item => item.id === id);
        assert(mix && mix.unlock === UNLOCKS[id] && mix.unlockLabel, id + ' 配比卡带解锁提示');
    }
    eq(CFG.units.spearman.antiMounted.mul, 1.5, '长枪反骑倍率');
    eq(CFG.units.priest.support.dispel, true, '教士带驱散');
    eq(CFG.units.catapult.antiAir, false, '投石车不对空');
    close(combat.damageTypeMul('siege', 'air'), 0, 1e-6, '攻城对空为 0');
    for (const id of NEW_UNITS) {
        eq(CFG.defaults.mix[id], 0, 'defaults.mix 中 ' + id + ' 为 0');
        eq(CFG.randomBattle.mix[id], 0, 'randomBattle.mix 中 ' + id + ' 为 0');
    }
    for (const option of CFG.priorityOptions) {
        for (const id of NEW_UNITS) eq(option.mix[id], 0, option.id + ' 预设中 ' + id + ' 为 0');
    }
    eq(CFG.randomBattle.initial.player.shield, 3, '随机战初始盾兵未变');
    eq(CFG.randomBattle.initial.player.archer, 2, '随机战初始弓手未变');
});
await test('A2 军备精研线 gateKeep 3、三项科技与三座聚落建筑齐全', () => {
    const line = TECH_LINES.find(item => item.id === 'arms-advanced');
    assert(line, '有军备精研线');
    eq(line.gateKeep, 3, '主城 3 级开放');
    assert(line.nodes.length >= 3, '军备精研至少含第一批三项科技');
    eq(line.nodes.slice(0, 3).map(node => node.id).join(','), Object.values(UNLOCKS).join(','), '第一批三科技 id 与兵种解锁一致');
    assert(line.nodes.length >= 6, '军备精研含第二批骑士/斥候/破城锤节点');
    for (const id of Object.values(UNLOCKS)) {
        const spec = SETTLEMENT_BUILDINGS[id];
        assert(spec && spec.name && spec.hp > 0, id + ' 有实体建筑');
        assert(SETTLEMENT_KINDS.includes(spec.kind), id + ' 建筑 kind 已登记');
    }
    close(TECH_LINES.length, 4, 0, '科技线仍是 3+1 条');
});
await test('A3 orderTechLines 门槛：主城 1—2 级不排新线，3 级才排；旧线顺序不变', () => {
    const w = makeCampaignWorld();
    w.develop.keepLevel = 1;
    const low = orderTechLines(w, 'balanced');
    assert(!low.some(line => line.id === 'arms-advanced'), '1 级不进军备精研');
    eq(low.map(line => line.id).join(','), 'arms,defense,economy', '1 级旧三线顺序不变');
    w.develop.keepLevel = 2;
    assert(!orderTechLines(w, 'balanced').some(line => line.id === 'arms-advanced'), '2 级仍不进军备精研');
    w.develop.keepLevel = 3;
    assert(orderTechLines(w, 'balanced').some(line => line.id === 'arms-advanced'), '3 级开放军备精研');
    const military = orderTechLines(w, 'military');
    eq(military[0].id, 'arms', '纲领 military 仍以军备开局');
});

section('B. unitAbilities 共享内核');
await test('B1 反骑只对 mounted 生效，减速取更强值且不会叠成负数', () => {
    const spear = { antiMounted: { mul: 1.5, slowSeconds: 1.2, slowMul: 0.72 } };
    const plain = abilities.antiMountedOf(spear, { mounted: false });
    eq(plain.mul, 1, '非骑乘不增伤');
    eq(plain.slowSeconds, 0, '非骑乘不减速');
    const mounted = abilities.antiMountedOf(spear, { mounted: true });
    eq(mounted.mul, 1.5, '骑乘增伤 1.5');
    eq(abilities.antiMountedOf({}, { mounted: true }).mul, 1, '无规则不增伤');
    const target = { slowTimer: 0.4, slowMul: 0.9 };
    abilities.applyMountedSlow(target, mounted);
    eq(target.slowTimer, 1.2, '减速时长取更长');
    eq(target.slowMul, 0.72, '减速倍率取更强');
    abilities.applyMountedSlow(target, { slowSeconds: 0.2, slowMul: 0.3 });
    eq(target.slowTimer, 1.2, '弱减速不缩短已有时间');
    eq(target.slowMul, 0.3, '更强倍率可覆盖');
    abilities.applyMountedSlow(target, { slowSeconds: 0, slowMul: 1 });
    eq(target.slowMul, 0.3, '无效规则不改状态');
});
await test('B2 教士驱散四类减益并给半径内友军挂祝福', () => {
    const healer = {
        alive: true, x: 0, y: 0, supportTimer: 0,
        support: { radius: 190, interval: 3.5, blessAttackMul: 0.12, blessSeconds: 6, dispel: true },
    };
    const ally = {
        alive: true, x: 40, y: 0, hp: 100, kind: 'shield',
        slowTimer: 2, slowMul: 0.5, dotTimer: 1, dotRate: 3, stunRemaining: 1.5, healReduce: 0.6,
    };
    const far = { alive: true, x: 400, y: 0, hp: 100, kind: 'shield', slowTimer: 2 };
    const world = { hero: { x: 0, y: 0, health: 100 }, allies: [healer, ally, far] };
    const touched = abilities.stepSupportAbilities(world, 0.05);
    eq(touched, 2, '半径内友军 + 英雄共两人受益');
    close(world.hero.blessAttackMul, 0.12, 1e-6, '英雄也吃到祝福加攻');
    eq(world.hero.blessTimer, 6, '英雄祝福计时已挂');
    eq(ally.slowTimer, 0, '驱散减速');
    eq(ally.slowMul, 1, '减速倍率复位');
    eq(ally.dotTimer, 0, '驱散 DoT');
    eq(ally.dotRate, 0, 'DoT 速率清零');
    eq(ally.stunRemaining, 0, '驱散定身');
    eq(ally.healReduce, 1, '治疗减免复位');
    close(ally.blessAttackMul, 0.12, 1e-6, '祝福加攻 12%');
    close(ally.blessTimer, 6, 1e-6, '祝福持续 6 秒');
    eq(far.slowTimer, 2, '半径外队友不受影响');
    eq(abilities.stepSupportAbilities(world, 0.05), 0, '周期内不重复施放');
});
await test('B3 祝福计时到期清空，不影响无祝福单位', () => {
    const a = { alive: true, kind: 'shield', hp: 10, blessAttackMul: 0.12, blessTimer: 0.1 };
    const b = { alive: true, kind: 'shield', hp: 10 };
    const world = { hero: { health: 10 }, allies: [a, b] };
    abilities.tickBlessTimers(world, 0.05);
    close(a.blessTimer, 0.05, 1e-6, '未到期继续倒数');
    abilities.tickBlessTimers(world, 0.06);
    eq(a.blessTimer, undefined, '到期清计时');
    eq(a.blessAttackMul, undefined, '到期清加攻');
    eq(b.blessTimer, undefined, '无祝福单位不被写字段');
});
await test('B4 溅射只打半径内其它敌军与敌建筑，排除主目标/己方建筑/半径外', () => {
    const source = { splash: { radius: 95, unitMul: 0.6, structureMul: 0.4 } };
    const primary = { x: 0, y: 0, alive: true };
    const near = { x: 50, y: 0, alive: true };
    const outside = { x: 300, y: 0, alive: true };
    const enemyKeep = { x: 60, y: 0, alive: true, team: 'enemy', radius: 20 };
    const ownKeep = { x: 20, y: 0, alive: true, team: 'player', radius: 20 };
    const world = { enemies: [primary, near, outside], structures: [enemyKeep, ownKeep] };
    const hits = [];
    const count = abilities.splashAround(world, source, primary, 100, {
        hitEnemy: (enemy, amount) => hits.push(['enemy', enemy, amount]),
        hitStructure: (structure, amount) => hits.push(['structure', structure, amount]),
    });
    eq(count, 2, '命中 1 敌兵 + 1 敌建筑');
    eq(hits.filter(hit => hit[0] === 'enemy').length, 1, '只溅射到半径内敌兵');
    eq(hits.find(hit => hit[0] === 'enemy')[1], near, '命中近处敌兵');
    close(hits.find(hit => hit[0] === 'enemy')[2], 60, 1e-6, '敌兵吃 0.6 倍');
    eq(hits.find(hit => hit[0] === 'structure')[1], enemyKeep, '只溅射敌方建筑');
    close(hits.find(hit => hit[0] === 'structure')[2], 40, 1e-6, '建筑吃 0.4 倍');
    eq(abilities.splashAround(world, {}, primary, 100, { hitEnemy: () => {} }), 0, '无 splash 规则不生效');
});

section('C. 真实战役世界');
await test('C1 未解锁调档被拒；三项科技建成后可调档并成为训练候选', () => {
    const w = makeCampaignWorld();
    w.develop.keepLevel = 1;
    campaign.setMix(w, 'catapult', 3);
    assert((w.feedback || '').includes('还没解锁'), '未解锁时明确提示缺科技');
    assert(!(w.mix && w.mix.catapult), '未解锁不写配比');
    assert(!NEW_UNITS.includes(campaign.chooseTrainKind(w)), '默认配比 0 不自动出新兵种');
    w.develop.keepLevel = 3;
    const done = w.develop.done || (w.develop.done = []);
    for (const id of Object.values(UNLOCKS)) if (!done.includes(id)) done.push(id);
    for (const id of NEW_UNITS) {
        campaign.setMix(w, id, 3);
        eq(w.mix[id], 3, id + ' 解锁后可调档');
    }
    // 逐个单独给权重（缺口算法下同权重会按 trainOrder 挑，逐一验证更精确）。
    for (const id of NEW_UNITS) {
        const mix = w.mix;
        for (const key of Object.keys(mix)) mix[key] = key === id ? 3 : 0;
        eq(campaign.chooseTrainKind(w, 'guard'), id, id + ' 独占权重时成为训练候选');
        eq(campaign.chooseTrainKind(w, 'mobile'), id, id + ' 另一岗位也成为候选');
    }
});
await test('C2 主循环真实跑教士：驱散减益并给友军挂祝福', () => {
    const w = makeCampaignWorld();
    const healer = w.allies.find(unit => unit.alive && unit.kind !== 'worker');
    const target = w.allies.filter(unit => unit.alive && unit.kind !== 'worker' && unit !== healer)[0];
    assert(healer && target, '需要两名在场友军');
    healer.support = CFG.units.priest.support;
    healer.supportTimer = 0;
    target.x = healer.x + 40; target.y = healer.y;
    Object.assign(target, { slowTimer: 2, slowMul: 0.5, dotTimer: 1, dotRate: 2, stunRemaining: 1, healReduce: 0.6 });
    for (let i = 0; i < 3; i++) campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
    eq(target.slowTimer, 0, '主循环驱散减速');
    eq(target.dotTimer, 0, '主循环驱散 DoT');
    eq(target.stunRemaining, 0, '主循环驱散定身');
    eq(target.healReduce, 1, '主循环复位治疗减免');
    close(target.blessAttackMul, 0.12, 1e-6, '主循环挂上祝福');
    assert(target.blessTimer > 0, '祝福计时已启动');
});
await test('C3 投石车溅射打到射程外、但处在溅射半径内的次要目标', () => {
    const w = makeCampaignWorld();
    const ally = w.allies.find(unit => unit.alive && unit.kind === 'shield');
    assert(ally, '需要一名盾兵作夹具');
    Object.assign(ally, {
        attackType: 'siege', attack: 42, range: 45, interval: 0.05, cooldown: 0,
        splash: CFG.units.catapult.splash, projectile: 'boulder',
    });
    const primary = { ...FOE_BASE, id: 'foe:splash-primary', x: ally.x + 30, y: ally.y };
    const secondary = { ...FOE_BASE, id: 'foe:splash-secondary', x: ally.x + 70, y: ally.y };
    w.enemies.push(primary, secondary);
    lightFog(w, primary.x, primary.y);
    lightFog(w, secondary.x, secondary.y);
    for (let i = 0; i < 6; i++) campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
    assert(primary.health < 99999, '主目标被直接命中');
    assert(secondary.health < 99999, '射程外次要目标吃到溅射');
    assert(99999 - secondary.health < 99999 - primary.health, '溅射伤害低于主目标');
});

section('D. 真实随机战世界');
await test('D1 spawnBattleUnit 生成三新兵种并携带完整能力字段', () => {
    const w = makeRandomWorld();
    for (const id of NEW_UNITS) {
        const unit = randomBattle.spawnBattleUnit(w, w.factions[0], id, 'guard');
        assert(unit && unit.kind === id, '生成 ' + id);
        eq(unit.attackType, CFG.units[id].attackType, id + ' 攻击类型');
        eq(unit.armorType, CFG.units[id].armorType, id + ' 护甲类型');
        assert(combat.FORMATIONS.includes(unit.formation), id + ' 队形标签');
        assert(combat.BEHAVIORS.includes(unit.behavior), id + ' 行为标签');
        eq(unit.mounted, false, id + ' 骑乘标记为 false');
    }
    const spear = w.allies.find(unit => unit.kind === 'spearman');
    const priest = w.allies.find(unit => unit.kind === 'priest');
    const catapult = w.allies.find(unit => unit.kind === 'catapult');
    eq(spear.antiMounted.mul, 1.5, '长枪带反骑规则');
    eq(priest.support.dispel, true, '教士带祝福/驱散规则');
    eq(catapult.splash.radius, 95, '投石车带溅射规则');
    eq(catapult.attackType, 'siege', '投石车攻城类型');
});
await test('D2 随机战主循环接入反骑/溅射/祝福共享内核', () => {
    const src = readSource('src/systems/randomBattle.js');
    assert(src.includes("from './unitAbilities.js'"), '随机战导入共享能力内核');
    assert(src.includes('antiMountedOf(source, enemy)'), 'hitEnemyUnit 反骑结算');
    assert(src.includes('applyMountedSlow(enemy, mounted)'), '命中后挂减速');
    assert(src.includes('if (unit.support) stepSupportAbilities(world, dt);'), '教士能力进主循环');
    assert(src.includes('unit.attack * (1 + (Number(unit.blessAttackMul) || 0))'), '祝福加攻进入伤害基数');
    assert(src.includes('splashAround(world, unit, target.ref, baseAttack'), '投石车溅射进攻击');
    assert(src.includes('tickCombatStatusEffects(world, step)'), '祝福计时随共享状态推进');
});

section('E. UI / 美术 / 接线静态');
await test('E1 兵种图标白名单含扩编兵种，缺图时回退通用图标', () => {
    const ui = readSource('src/ui/game/CampaignUi.js');
    assert(/const UNIT_ART_IDS = \['worker', 'shield', 'archer', 'rider', 'wader', 'medic', 'flyer', 'crossbow', 'spearman', 'priest', 'catapult', 'knight', 'militia', 'scout', 'ram', 'engineer', 'pyromancer', 'warlock'\]/.test(ui), '图标白名单含扩编兵种');
    for (const id of ['worker', 'shield', 'archer', 'rider', 'wader', 'medic', 'flyer', 'crossbow', 'spearman', 'priest', 'catapult']) {
        assert(existsSync(join(ROOT, 'public/images/units/unit_ally_' + id + '.webp')), '缺素材 unit_ally_' + id + '.webp');
    }
    assert(ui.includes("uiArtUrl('icons/sy-ui-party.svg')"), '无专属素材时回退通用图标');
    assert(ui.includes('gateLocked') && ui.includes("'需主城 ' + line.gateKeep + ' 级'"), '科技树显示主城门槛');
});
await test('E2 三建筑程序化造型、兵种译名与战役接线齐全', () => {
    const drill = readSource('src/adapters/drillRenderer.js');
    for (const kind of ['spearRack', 'abbey', 'siegeWorkshop']) {
        assert(drill.includes("structure.kind === '" + kind + "'"), kind + ' 有造型分支');
    }
    const painter = readSource('src/adapters/heroCombatPainter.js');
    for (const label of ["spearman:'长枪兵'", "priest:'教士'", "catapult:'投石车'"]) {
        assert(painter.includes(label), '兵种译名 ' + label);
    }
    const camp = readSource('src/systems/campaign.js');
    const statusCore = readSource('src/systems/combatStatusCore.js');
    assert(camp.includes("from './unitAbilities.js'") || statusCore.includes("from './unitAbilities.js'"), '战役导入共享能力内核');
    assert(statusCore.includes('tickBlessTimers(world, step)'), '祝福计时进状态推进');
    assert(camp.includes('antiMountedOf(unit, target)'), '战役攻击反骑结算');
    assert(camp.includes('splashAround(world, unit, target, baseAttack * scale'), '战役投石车溅射');
    assert(camp.includes('if (unit.support) stepSupportAbilities(world, dt);'), '战役教士能力进主循环');
    assert(camp.includes("baseAttack = unit.attack * (1 + (Number(unit.blessAttackMul) || 0))"), '战役祝福加攻进入伤害基数');
    const units = readSource('src/config/factions/ironCrown/units.js');
    assert(units.includes('V1.1 人族扩充'), '兵种表标注版本来源');
    assert(readSource('src/config/campaign.js').includes('V1.1 军备精研'), '科技线标注版本来源');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
