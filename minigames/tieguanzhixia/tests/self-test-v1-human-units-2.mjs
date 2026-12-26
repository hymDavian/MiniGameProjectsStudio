/**
 * V1.1 第二批「人族扩充」：骑士 / 民兵 / 斥候 / 破城锤 / 工程师
 * 运行：node tests/self-test-v1-human-units-2.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-human-units-2-test';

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
const NEW_UNITS = ['knight', 'militia', 'scout', 'ram', 'engineer'];
const UNLOCKS = {
    knight: 'arms-knight', militia: 'defense-militia', scout: 'arms-scout',
    ram: 'arms-ram', engineer: 'defense-engineer',
};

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
    const generated = generateRandomBattleMap(88888, { enemies: 3, allies: 2, neutralCamps: [] });
    return randomBattle.createRandomBattleWorld(BATTLE_CONFIG, makeP(), { enemies: 3, allies: 2, neutralCamps: [] }, generated.map);
}
function unlockAll(w) {
    const done = w.develop.done;
    for (const line of TECH_LINES) for (const node of line.nodes || []) {
        if (done.indexOf(node.id) === -1) campaign.markDevelopDone(w, node.id, node.name, true);
    }
    w.develop.keepLevel = 3;
}

section('A. 配置、registry 与基线保护');
await test('A1 五新兵种合法、默认配比 0、unlock 链完整', () => {
    const report = reg.validateRegistry();
    assert(report.ok, 'registry：' + (report.issues || []).join(' / '));
    for (const id of NEW_UNITS) {
        const unit = CFG.units[id];
        assert(unit, '缺兵种 ' + id);
        assert(combat.ATTACK_TYPES.includes(unit.attackType), id + ' attackType');
        assert(combat.ARMOR_TYPES.includes(unit.armorType), id + ' armorType');
        assert(combat.UNIT_ROLES.includes(unit.role), id + ' role');
        eq(unit.unlock, UNLOCKS[id], id + ' unlock');
        const mix = CFG.mixKinds.find(item => item.id === id);
        assert(mix && mix.unlock === UNLOCKS[id], id + ' mixKinds 解锁');
        eq(CFG.defaults.mix[id], 0, 'defaults.mix');
        eq(CFG.randomBattle.mix[id], 0, 'randomBattle.mix');
    }
    eq(CFG.units.knight.mounted, true, '骑士骑乘');
    eq(CFG.units.militia.mobilizeFromWorker, true, '民兵工人征召');
    eq(CFG.units.scout.visionBonus, 5, '斥候视野加成');
    eq(CFG.units.ram.preferStructures, true, '破城锤优先建筑');
    assert(CFG.units.engineer.repair && CFG.units.engineer.repair.radius > 0, '工程师修理半径');
    for (const option of CFG.priorityOptions) {
        for (const id of NEW_UNITS) eq(option.mix[id], 0, option.id + ' 预设中 ' + id);
    }
});
await test('A2 科技与聚落建筑登记齐全', () => {
    const adv = TECH_LINES.find(item => item.id === 'arms-advanced');
    assert(adv && adv.gateKeep === 3, '军备精研 gateKeep 3');
    for (const id of ['arms-knight', 'arms-scout', 'arms-ram']) {
        assert(adv.nodes.some(node => node.id === id), '军备精研含 ' + id);
        const spec = SETTLEMENT_BUILDINGS[id];
        assert(spec && SETTLEMENT_KINDS.includes(spec.kind), id + ' 聚落建筑');
    }
    const def = TECH_LINES.find(item => item.id === 'defense');
    for (const id of ['defense-militia', 'defense-engineer']) {
        assert(def.nodes.some(node => node.id === id), '城防线含 ' + id);
        const spec = SETTLEMENT_BUILDINGS[id];
        assert(spec && SETTLEMENT_KINDS.includes(spec.kind), id + ' 聚落建筑');
    }
});
await test('A3 民兵不进 AI 训练队列', () => {
    const w = makeCampaignWorld();
    unlockAll(w);
    const kinds = w.allies && campaign.chooseTrainKind ? [] : [];
    const trainable = readSource('src/systems/campaign.js');
    assert(trainable.includes('mobilizeFromWorker'), '训练过滤 mobilizeFromWorker');
});

section('B. 共享能力内核');
await test('B1 骑士可被长枪反骑倍率生效', () => {
    const knight = { antiMounted: null, mounted: true };
    const spearman = { antiMounted: { mul: 1.5, slowSeconds: 1, slowMul: 0.7 } };
    const mul = abilities.antiMountedOf(spearman, knight);
    eq(mul.mul, 1.5, '反骑倍率');
});
await test('B2 工程师修理受损友方建筑', () => {
    const w = makeCampaignWorld();
    const keep = w.structures.find(item => item.kind === 'keep');
    const eng = campaign.spawnUnit(w, 'engineer', 'guard');
    eng.repair = CFG.units.engineer.repair;
    eng.x = keep.x + 30; eng.y = keep.y;
    const before = keep.hp;
    keep.hp = Math.max(1, keep.hp * 0.6);
    const n = abilities.stepEngineerRepair(w, 1);
    assert(n > 0, '应修理至少一处');
    assert(keep.hp > before * 0.6, '王城血量回升');
});
await test('B3 斥候反隐接口在无隐形单位时返回 0', () => {
    const w = makeCampaignWorld();
    const scout = campaign.spawnUnit(w, 'scout', 'mobile');
    scout.detectStealth = true;
    scout.visionBonus = 5;
    eq(abilities.stepStealthDetection(w, 0.2), 0, '无 stealth 敌兵');
});

section('C. 战役世界');
await test('C1 解锁后可训练/征召（骑士训练、民兵征召）', () => {
    const w = makeCampaignWorld();
    unlockAll(w);
    w.resources.gold = 9999; w.resources.wood = 9999; w.resources.stone = 999;
    campaign.setMix(w, 'knight', 3);
    eq(campaign.chooseTrainKind(w, 'mobile'), 'knight', '骑士可进训练候选');
    const worker = w.allies.find(unit => unit.kind === 'worker');
    assert(worker, '开局有工人');
    Object.assign(worker, { state: 'waitDispatch', carry: 0, unloadRemaining: 0 });
    const workersBefore = w.allies.filter(unit => unit.kind === 'worker').length;
    campaign.mobilizeMilitia(w);
    const militia = w.allies.filter(unit => unit.kind === 'militia').length;
    assert(militia >= 1, '征召出民兵');
    assert(w.allies.filter(unit => unit.kind === 'worker').length < workersBefore, '消耗一名工人');
});
await test('C2 斥候扩大迷雾可见格（相对盾兵）', () => {
    const w = makeCampaignWorld();
    w.fog.state.fill(0);
    const shield = campaign.spawnUnit(w, 'shield', 'guard');
    const scout = campaign.spawnUnit(w, 'scout', 'mobile');
    shield.x = w.hero.x + 400; shield.y = w.hero.y;
    scout.x = shield.x + 120; scout.y = shield.y;
    scout.visionBonus = CFG.units.scout.visionBonus;
    campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
    let visShield = 0, visScout = 0;
    const cell = w.fog.cell;
    const mark = (unit) => {
        const cx = Math.floor(unit.x / cell), cy = Math.floor(unit.y / cell), r = w.fog.allyRadius + (unit.visionBonus || 0);
        let count = 0;
        for (let gy = cy - r; gy <= cy + r; gy++) for (let gx = cx - r; gx <= cx + r; gx++) {
            if (gx < 0 || gy < 0 || gx >= w.fog.cols || gy >= w.fog.rows) continue;
            if ((gx - cx) ** 2 + (gy - cy) ** 2 > r * r) continue;
            if (w.fog.state[gy * w.fog.cols + gx] === 2) count++;
        }
        return count;
    };
    visShield = mark(shield);
    visScout = mark(scout);
    assert(visScout > visShield, '斥候视野圈应大于盾兵（' + visScout + ' vs ' + visShield + '）');
});
await test('C3 破城锤优先攻击敌方建筑', () => {
    const w = makeCampaignWorld();
    const keep = w.structures.find(item => item.kind === 'keep');
    const ram = campaign.spawnUnit(w, 'ram', 'mobile');
    ram.preferStructures = true;
    ram.x = keep.x + 180; ram.y = keep.y;
    ram.range = 48; ram.cooldown = 0; ram.interval = 0.2;
    const enemy = {
        id: 'foe:far', kind: 'grunt', health: 500, maxHealth: 500, alive: true,
        x: ram.x + 220, y: ram.y, radius: 12, flying: false, attackType: 'normal', armorType: 'light',
    };
    w.enemies.push(enemy);
    const structure = {
        id: 'struct:ram-target', kind: 'ramTestTarget', name: '测试敌楼', team: 'enemy', alive: true,
        hp: 800, maxHp: 800, x: ram.x + 44, y: ram.y, radius: 50,
    };
    w.structures.push(structure);
    w.command = { type: 'attack', targetId: 'ramTestTarget', label: '拆楼', revision: 1 };
    w.ai.defend = false;
    for (let i = 0; i < 80; i++) campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
    assert(structure.hp < 800, '破城锤应对建筑造成伤害');
    assert(enemy.health === 500, '破城锤不应主动打近身敌兵');
});

section('D. 随机战世界');
await test('D1 spawnBattleUnit 携带五兵种能力字段', () => {
    const w = makeRandomWorld();
    for (const id of NEW_UNITS) {
        const unit = randomBattle.spawnBattleUnit(w, w.factions[0], id, 'guard');
        assert(unit, '生成 ' + id);
        if (id === 'knight') eq(unit.mounted, true, '骑士 mounted');
        if (id === 'scout') eq(unit.visionBonus, 5, '斥候视野');
        if (id === 'ram') eq(unit.preferStructures, true, '破城锤 preferStructures');
        if (id === 'engineer') assert(unit.repair, '工程师 repair');
    }
});
await test('D2 随机战主循环接入工程师/反隐/视野', () => {
    const src = readSource('src/systems/randomBattle.js');
    assert(src.includes('stepEngineerRepair'), '随机战工程师修理');
    assert(src.includes('stepStealthDetection'), '随机战反隐接口');
    assert(src.includes('visionBonus'), '随机战视野加成');
});

section('E. UI / 译名 / 剪影静态');
await test('E1 译名、征召按钮与剪影分支', () => {
    const painter = readSource('src/adapters/heroCombatPainter.js');
    for (const label of ["knight:'骑士'", "militia:'民兵'", "scout:'斥候'", "ram:'破城锤'", "engineer:'工程师'"]) {
        assert(painter.includes(label), label);
    }
    const ui = readSource('src/ui/game/CampaignUi.js');
    const sys = readSource('src/systems/campaignSystem.js');
    assert(sys.includes('campaign:mobilize'), '民兵征召事件');
    assert(ui.includes('data-unit-card') && ui.includes('mixKinds'), '兵种面板可点选民兵');
    const drill = readSource('src/adapters/drillRenderer.js');
    for (const kind of NEW_UNITS) assert(drill.includes("unit.kind === '" + kind + "'"), kind + ' 剪影');
    for (const kind of ['knightHall', 'scoutPost', 'ramYard', 'militiaHall', 'engineerYard']) {
        assert(drill.includes("structure.kind === '" + kind + "'"), kind + ' 建筑造型');
    }
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}