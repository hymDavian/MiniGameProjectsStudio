/**
 * V1.0 底层补齐验证脚本（docs/design/15-version-roadmap-and-content.md §5.1 / §11.1）。
 *
 * 运行：node tests/self-test-v1-foundation.mjs
 * 覆盖：
 *   A. shared/combat：攻防类型矩阵、兵种角色/队形/行为标签、旧 pierce 兼容、阵营覆写与提示文案。
 *   B. registry.validateRegistry：合法配置通过；非法 attackType/armorType/role/formation/behavior/英雄 attackType 报硬错误。
 *   C. 双模式运行时接线：真实战役/随机战世界的英雄与兵种带标签；伤害入口只乘一次克制矩阵，V0.5 既有组合不变。
 *   D. 二阶进阶：老兵 → 精锐两段配置、主城 3 级门槛、真实完工后加成与已有单位即时生效。
 *   E. 计策栏：五项效果、冷却、阵营换皮与失败保护。
 *   F. 目标信息卡：点选可见目标、血量与克制读数、进攻/集火/绕开三标记的真实战场效果与事件接线。
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-foundation-test';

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
const { UNIT_UPGRADE_RULES } = await import('../src/config/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const campaign = await import('../src/systems/campaign.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const stratagems = await import('../src/config/shared/stratagems.js');
const stratagemCore = await import('../src/systems/stratagemCore.js');
const { campaignEnemyVisible } = await import('../src/systems/campaignOrders.js');
const targetInfo = await import('../src/systems/targetInfo.js');
const { CampaignSystem } = await import('../src/systems/campaignSystem.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = () => ({
    factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
});

section('A. shared/combat 攻防矩阵与兵种标签');
await test('A1 枚举完整且矩阵覆盖全部 5×5 组合；V0.5 现有对局组合保持 1.0', () => {
    eq(combat.ATTACK_TYPES.length, 5, 'attackTypes 数量');
    eq(combat.ARMOR_TYPES.length, 5, 'armorTypes 数量');
    for (const atk of combat.ATTACK_TYPES) {
        for (const arm of combat.ARMOR_TYPES) {
            const mul = combat.COUNTER_MATRIX[atk][arm];
            assert(Number.isFinite(mul) && mul >= 0, `矩阵 ${atk}×${arm} 合法`);
        }
    }
    // 现有铁冠/敌军对局组合全部不动既有平衡
    for (const atk of ['normal', 'pierce', 'magic']) {
        for (const arm of ['light', 'heavy', 'air', 'building']) {
            eq(combat.damageTypeMul(atk, arm), 1, `${atk}×${arm} 保持 1.0`);
        }
    }
    eq(combat.damageTypeMul('antiArmor', 'heavy'), 1.5, '破甲×重甲');
    eq(combat.damageTypeMul('antiArmor', 'building'), 1.5, '破甲×建筑');
    eq(combat.damageTypeMul('siege', 'building'), 1.5, '攻城×建筑');
    eq(combat.damageTypeMul('siege', 'air'), 0, '攻城×空中');
    eq(combat.damageTypeMul('normal', 'unarmored'), 1.15, '普通×无甲');
});
await test('A2 阵营覆写、旧 pierce 兼容、护甲推断与队形/行为派生', () => {
    eq(combat.damageTypeMul('magic', 'heavy', { magic: { heavy: 1.3 } }), 1.3, '阵营覆写生效');
    eq(combat.damageTypeMul('unknown', 'unknown'), 1, '未知键回退 normal×light');
    eq(combat.attackTypeOf({ pierce: 1.5 }), 'antiArmor', '旧 pierce 字段回退破甲');
    eq(combat.attackTypeOf({ attackType: 'siege', pierce: 1.5 }), 'siege', '显式 attackType 优先');
    eq(combat.armorTypeOf({ hp: 500 }), 'building', '建筑推断');
    eq(combat.armorTypeOf({ flying: true }), 'air', '飞行推断');
    eq(combat.armorTypeOf({ heavy: true }), 'heavy', '重甲推断');
    eq(combat.combatMultiplier({ attackType: 'antiArmor' }, { armorType: 'heavy' }), 1.5, '整笔倍率');
    eq(combat.formationOf({ role: 'ranged' }), 'back', '远程后排');
    eq(combat.formationOf({ role: 'support' }), 'center', '辅助居中');
    eq(combat.formationOf({ role: 'frontline' }), 'front', '近战顶线');
    eq(combat.behaviorOf({ role: 'mobile' }), 'flank', '机动绕侧');
    eq(combat.behaviorOf({ role: 'frontline' }), 'hold-line', '盾兵挡线');
    eq(combat.behaviorOf({ role: 'ranged', behavior: 'scout' }), 'scout', '显式行为覆写');
    assert(combat.counterHint('antiArmor', 'heavy').includes('克制'), '克制提示');
    assert(combat.counterHint('siege', 'air').includes('无法命中'), '无法命中提示');
});

section('B. registry 配置校验');
await test('B1 当前铁冠配置通过校验，且英雄/兵种标签齐全', () => {
    const report = reg.validateRegistry();
    assert(report.ok, 'registry 有硬错误：' + report.issues.join(' / '));
    assert(report.factionCount >= 5, '已登记多族（含荒野氏族等）');
    const cfg = reg.getFaction('iron-crown').config;
    eq(combat.attackTypeOf(cfg.units.crossbow), 'antiArmor', '弩手破甲手归位');
    eq(cfg.units.crossbow.antiAir, false, '弩手显式不对空');
    for (const [id, hero] of Object.entries(cfg.heroes)) {
        assert(combat.ATTACK_TYPES.includes(hero.attackType), `英雄 ${id} attackType 合法`);
        assert(combat.ARMOR_TYPES.includes(hero.armorType), `英雄 ${id} armorType 合法`);
    }
});
await test('B2 注入非法标签会被 validateRegistry 报硬错误', () => {
    const entry = structuredClone(reg.getFaction('iron-crown'));
    const cfg = entry.config;
    cfg.units.shield.attackType = 'laser';
    cfg.units.archer.armorType = 'diamond';
    cfg.units.rider.role = 'teleport';
    cfg.units.wader.formation = 'sideways';
    cfg.units.medic.behavior = 'dance';
    cfg.heroes.guard.attackType = 'holy';
    const report = reg.validateRegistry([entry]);
    assert(!report.ok, '非法标签应导致校验失败');
    assert(report.issues.some(x => x.includes('attackType "laser"')), '检出兵种 attackType');
    assert(report.issues.some(x => x.includes('armorType "diamond"')), '检出兵种 armorType');
    assert(report.issues.some(x => x.includes('role "teleport"')), '检出 role');
    assert(report.issues.some(x => x.includes('formation "sideways"')), '检出 formation');
    assert(report.issues.some(x => x.includes('behavior "dance"')), '检出 behavior');
    assert(report.issues.some(x => x.includes('英雄 guard 的 attackType')), '检出英雄 attackType');
});

section('C. 双模式运行时接线');
await test('C1 真实战役世界：英雄与兵种携带攻防/队形标签，伤害路径接入共享矩阵', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    eq(w.hero.attackType, 'normal', '英雄 attackType 来自阵营配置');
    eq(w.hero.armorType, 'heavy', '英雄 armorType 来自阵营配置');
    const ally = w.allies.find(x => x.kind === 'archer') || w.allies[0];
    assert(ally && combat.ATTACK_TYPES.includes(ally.attackType), '友军携带 attackType');
    assert(combat.ARMOR_TYPES.includes(ally.armorType), '友军携带 armorType');
    assert(combat.FORMATIONS.includes(ally.formation), '友军携带 formation');
    assert(combat.BEHAVIORS.includes(ally.behavior), '友军携带 behavior');
    const foe = w.enemies[0];
    if (foe) assert(combat.ARMOR_TYPES.includes(foe.armorType), '敌军携带 armorType');
    const src = readSource('src/systems/campaign.js');
    assert(src.includes("from '../config/shared/combat.js'"), '战役系统导入共享战斗表');
    assert(src.includes('combatMultiplier('), '战役系统使用共享克制倍率');
    const heroSrc = readSource('src/systems/heroCombat.js');
    assert(heroSrc.includes("from '../config/shared/combat.js'"), '英雄战斗导入共享表');
    assert(heroSrc.includes('combatMultiplier(source, enemy)'), '英雄伤害入口乘一次矩阵');
});
await test('C2 真实随机战世界：兵种/敌军标签齐全，建筑与友军受伤也走矩阵', () => {
    const generated = generateRandomBattleMap(77777, { enemies: 3, allies: 2, neutralCamps: [] });
    const w = randomBattle.createRandomBattleWorld(BATTLE_CONFIG, makeP(), { enemies: 3, allies: 2, neutralCamps: [] }, generated.map);
    eq(w.hero.attackType, 'normal', '随机战英雄 attackType');
    const ally = w.allies.find(x => x.kind === 'shield') || w.allies[0];
    assert(ally && ally.unitRole && combat.FORMATIONS.includes(ally.formation), '随机友军队形标签');
    assert(combat.BEHAVIORS.includes(ally.behavior), '随机友军行为标签');
    const foe = w.enemies[0];
    assert(foe && combat.ATTACK_TYPES.includes(foe.attackType), '随机敌军 attackType');
    const src = readSource('src/systems/randomBattle.js');
    assert(src.includes('combatMultiplier(source, enemy)'), 'hitEnemyUnit 接入矩阵');
    assert(src.includes('combatMultiplier(source, unit)'), 'hitAllyUnit 接入矩阵');
    assert(src.includes("armorType: 'building'"), 'hitStructure 按建筑护甲结算');
});

section('D. 二阶进阶（老兵 → 精锐）');
await test('D1 两段配置与主城门槛', () => {
    eq(UNIT_UPGRADE_RULES.steps.length, 2, '两段进阶');
    eq(UNIT_UPGRADE_RULES.steps[0].tier, '老兵', '第一段');
    eq(UNIT_UPGRADE_RULES.steps[1].tier, '精锐', '第二段');
    eq(UNIT_UPGRADE_RULES.steps[0].minKeepLevel, 3, '老兵主城 3 级');
    eq(UNIT_UPGRADE_RULES.steps[1].minKeepLevel, 3, '精锐主城 3 级');
    eq(UNIT_UPGRADE_RULES.steps[0].id, UNIT_UPGRADE_RULES.id, '第一段兼容旧 id');
});
await test('D2 真实战役世界完工：老兵 → 精锐逐阶加成并即时作用于在场单位', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    w.enemies.length = 0;
    w.neutralCamps = [];
    if (w.waves) w.waves.nextAt = 99999;
    const ally = w.allies.find(x => x.alive && x.kind !== 'worker');
    assert(ally, '需要有在场战斗单位');
    const baseAttack = ally.attack, baseHp = ally.maxHp;
    const freshInfo = targetInfo.buildTargetInfo(w, ally);
    eq(freshInfo.upgradeTier, 0, '未进阶信息卡无阶位');
    eq(freshInfo.upgradeTierLabel, '', '未进阶无阶位签');
    const inject = step => {
        w.develop.projects = [{
            kind: 'upgrade', id: step.id, name: step.name, cost: step.cost,
            seconds: step.seconds, remaining: 0.01, total: step.seconds, brief: step.brief,
        }];
        w.develop.project = w.develop.projects[0];
    };
    w.develop.keepLevel = 3;
    inject(UNIT_UPGRADE_RULES.steps[0]);
    campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
    eq(w.develop.unitUpgrade, 1, '老兵完工');
    close(ally.attack / baseAttack, 1.1, 1e-6, '老兵攻击 +10%');
    close(ally.maxHp / baseHp, 1.2, 1e-6, '老兵生命 +20%');
    let allyInfo = targetInfo.buildTargetInfo(w, ally);
    eq(allyInfo.upgradeTier, 1, '信息卡老兵阶位 1');
    eq(allyInfo.upgradeTierLabel, '老兵', '信息卡阶位签「老兵」');
    w.develop.keepLevel = 3;
    inject(UNIT_UPGRADE_RULES.steps[1]);
    campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
    eq(w.develop.unitUpgrade, 2, '精锐完工');
    close(ally.attack / baseAttack, 1.1 * 1.15, 1e-6, '精锐攻击再 +15%');
    close(ally.maxHp / baseHp, 1.2 * 1.25, 1e-6, '精锐生命再 +25%');
    allyInfo = targetInfo.buildTargetInfo(w, ally);
    eq(allyInfo.upgradeTier, 2, '信息卡精锐阶位 2');
    eq(allyInfo.upgradeTierLabel, '精锐', '信息卡阶位签「精锐」');
    assert(w.develop.note.includes('精锐'), '发展读数写精锐');
});
await test('D3 进阶标识接到兵牌、详情与战场名牌', () => {
    const ui = readSource('src/ui/game/CampaignUi.js');
    const painter = readSource('src/adapters/heroCombatPainter.js');
    const css = readSource('src/ui/game/campaign.css');
    assert(ui.includes('UNIT_UPGRADE_RULES'), '发展面板读取进阶规则');
    assert(ui.includes('unitUpgrade'), '发展读数含进阶阶位');
    assert(ui.includes('进阶'), '发展行写进阶状态');
    assert(painter.includes('unitUpgradeTier(world)'), '战场名牌读取进阶阶位');
    assert(css.includes('.cc-unit-card'), '兵种面板仍有兵牌样式');
});

section('E. 计策栏（共用国王令 + 阵营换皮 + 五项效果）');
await test('E1 五项计策与阵营换皮配置', () => {
    eq(stratagems.STRATAGEMS.length, 5, '五项计策');
    eq(stratagems.STRATAGEM_ORDER_COST, 1, '每项消耗 1 次国王令');
    eq(stratagems.stratagemSkin('iron-crown').title, '王令', '铁冠换皮');
    eq(stratagems.stratagemSkin('wild-clan').title, '战争号角', '氏族换皮');
    eq(stratagems.stratagemList('iron-crown')[0].orderCost, 1, '清单带成本');
    assert(stratagems.stratagemById('firestrike'), '火球打击有定义');
    eq(stratagems.stratagemById('unknown'), null, '未知计策返回 null');
});
await test('E2 内核校验：未知/未支持/次数不足/冷却中；失败不扣次数不进冷却', () => {
    const w = { kingOrders: 1, stats: {}, outcome: null };
    const effects = { scout: world => { world.hit = (world.hit || 0) + 1; return ''; }, repair: () => '条件不满足' };
    assert(stratagemCore.castStratagem(w, 'unknown', effects).includes('没有这项计策'), '未知计策');
    assert(stratagemCore.castStratagem(w, 'firestrike', effects).includes('不支持'), '未注入效果');
    eq(stratagemCore.castStratagem(w, 'repair', effects), '条件不满足', '效果失败原因透传');
    eq(w.kingOrders, 1, '失败不扣次数');
    eq(stratagemCore.castStratagem(w, 'scout', effects), '', '成功');
    eq(w.hit, 1, '效果执行');
    assert(stratagemCore.castStratagem(w, 'scout', effects).includes('冷却中'), '冷却挡住重复施展');
    stratagemCore.tickStratagemCooldowns(w, 999);
    eq(stratagemCore.stratagemState(w).cooldowns.scout, undefined, '冷却到期清除');
    w.kingOrders = 0;
    assert(stratagemCore.stratagemReason(w, 'scout', { scout: () => '' }).includes('国王令已用完'), '次数不足提示');
});
await test('E3 真实战役世界五项计策：扣国王令、生效、进冷却', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    w.kingOrders = 8;
    const effects = stratagemCore.createCampaignStratagemEffects({
        useKingOrder: campaign.useKingOrder, rushDevelop: campaign.rushDevelop, isVisible: campaignEnemyVisible,
    });
    const alliesBefore = w.allies.filter(x => x.alive && x.kind !== 'worker').length;
    eq(stratagemCore.castStratagem(w, 'reinforce', effects), '', '增援成功');
    eq(w.kingOrders, 7, '增援扣 1 次');
    assert(w.allies.filter(x => x.alive && x.kind !== 'worker').length > alliesBefore, '确实增援了兵');
    // 插一票：塞一个 0.01 秒完工的发展工程
    w.develop.projects = [{ kind: 'tech', id: 'arms-1', name: '兵营', cost: { gold: 30 }, seconds: 20, remaining: 0.01, total: 20, brief: '' }];
    w.develop.project = w.develop.projects[0];
    eq(stratagemCore.castStratagem(w, 'accelerate', effects), '', '插一票成功');
    eq(w.kingOrders, 6, '插一票扣 1 次');
    eq(w.develop.projects.length, 0, '工程已完工出队');
    // 修城：先扣一点王城血
    const keep = w.structures.find(x => x.kind === 'keep' && x.alive);
    keep.hp = Math.max(1, keep.maxHp * 0.5);
    const hpBefore = keep.hp;
    eq(stratagemCore.castStratagem(w, 'repair', effects), '', '修城成功');
    eq(w.kingOrders, 5, '修城扣 1 次');
    close(keep.hp - hpBefore, keep.maxHp * 0.15, 1e-6, '王城回复 15%');
    // 侦察照亮
    eq(stratagemCore.castStratagem(w, 'scout', effects), '', '照亮成功');
    eq(w.kingOrders, 4, '照亮扣 1 次');
    assert(w.scoutEye && w.scoutEye.remaining === 30, '视野计时生效');
    // 火球打击：放一个可见敌兵在英雄旁边
    const foe = w.enemies[0] || null;
    if (foe) {
        foe.x = w.hero.x + 80; foe.y = w.hero.y; foe.alive = true; foe.health = 500;
        const hpBeforeFoe = foe.health;
        eq(stratagemCore.castStratagem(w, 'firestrike', effects), '', '火球成功');
        eq(w.kingOrders, 3, '火球扣 1 次');
        assert(foe.health < hpBeforeFoe, '火球造成伤害');
    }
    assert(stratagemCore.castStratagem(w, 'scout', effects).includes('冷却中'), '已用计策进冷却');
    assert(w.log.some(item => item.kind === 'order' && item.text.includes('王令')), '战报记录王令事件');
});

section('F. 目标信息卡（点选 / 读数 / 战术标记真实生效）');
await test('F1 buildTargetInfo / inspectTargetAt / resolveTargetById / showTargetInfo', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    const heroInfo = targetInfo.buildTargetInfo(w, w.hero);
    assert(heroInfo.name.includes('铁卫'), '英雄名称可读');
    eq(heroInfo.side, 'player', '英雄归属己方');
    eq(heroInfo.attackType, 'normal', '英雄攻击类型');
    eq(heroInfo.armorType, 'heavy', '英雄护甲类型');
    eq(heroInfo.brief, '当前出战英雄', '英雄简介不误标敌方');
    eq(targetInfo.showTargetInfo(w, heroInfo).mark, '', '己方英雄不带战术标记');

    const outpost = w.structures.find(item => item.kind === 'outpost');
    const outInfo = targetInfo.buildTargetInfo(w, outpost);
    eq(outInfo.name, '敌军前哨', '建筑译名可读');
    eq(outInfo.structure, true, '前哨是建筑');
    eq(outInfo.armorType, 'building', '建筑护甲');
    eq(outInfo.drops, '拆毁得战果', '建筑战果说明');
    assert(inspectAt(w, outpost.x, outpost.y).id === 'outpost', '点选命中敌方前哨');
    eq(targetInfo.resolveTargetById(w, 'outpost'), outpost, '按 id 找回建筑实体');
    eq(targetInfo.resolveTargetById(w, w.hero.id), w.hero, '按 id 找回英雄实体');
    eq(targetInfo.showTargetInfo(w, outInfo).mark, '', '未下标记时为空');

    const foe = {
        id: 'foe:info-test', kind: 'brute', kindName: '重甲斧兵',
        x: w.hero.x + 120, y: w.hero.y + 90, radius: 24, alive: true,
        health: 320, maxHealth: 400, drops: { gold: 12, wood: 4 },
        attackType: 'normal', armorType: 'heavy', heavy: true,
    };
    w.enemies.length = 0;
    w.enemies.push(foe);
    // 放到英雄身旁无遮挡处，单独验证迷雾可见性对点选的约束。
    const fx = Math.floor(foe.x / w.fog.cell), fy = Math.floor(foe.y / w.fog.cell);
    w.fog.state[fy * w.fog.cols + fx] = 0;
    eq(targetInfo.inspectTargetAt(w, foe.x, foe.y), null, '迷雾未照亮时点不到敌军');
    w.scoutEye = { remaining: 30, radius: 99999, x: w.hero.x, y: w.hero.y };
    w.fog.state[fy * w.fog.cols + fx] = 2;
    const foeInfo = targetInfo.inspectTargetAt(w, foe.x, foe.y);
    assert(foeInfo && foeInfo.id === foe.id, '照亮后可点选敌军');
    eq(foeInfo.name, '重甲斧兵', '敌军名称可读');
    eq(foeInfo.armorType, 'heavy', '信息卡带护甲类型');
    assert(combat.ATTACK_TYPES.includes(foeInfo.attackType), '信息卡带攻击类型');
    assert(foeInfo.counter.includes('×'), '信息卡带克制提示');
    assert(foeInfo.drops.includes('金 12'), '信息卡带掉落读数');
    eq(targetInfo.resolveTargetById(w, foeInfo.id), foe, '按 id 找回敌军实体以刷新血量');
    eq(targetInfo.inspectTargetAt(w, NaN, foe.y), null, '非法坐标不弹卡');
    eq(targetInfo.inspectTargetAt(w, foe.x + 99999, foe.y), null, '空地不弹卡');
});
function inspectAt(world, x, y) {
    const info = targetInfo.inspectTargetAt(world, x, y);
    return info || {};
}
await test('F2 markTarget / clearTargetMark：进攻 / 集火 / 绕开与失败保护', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    const outpost = w.structures.find(item => item.kind === 'outpost');
    const outInfo = targetInfo.buildTargetInfo(w, outpost);
    eq(targetInfo.markTarget(w, outInfo, 'teleport'), '无效的战术标记', '非法动作被拒');
    // 己方目标不允许下达任何战术标记，避免点自己人却触发进攻/集火/绕开。
    const ownHeroInfo = targetInfo.buildTargetInfo(w, w.hero);
    const ownKeep = w.structures.find(item => item.kind === 'keep');
    const ownKeepInfo = targetInfo.buildTargetInfo(w, ownKeep);
    const ownMarks = w.targetMark;
    const ownCmd = w.command;
    assert(targetInfo.markTarget(w, ownHeroInfo, 'attack').includes('己方目标'), '己方英雄拒绝战术标记');
    assert(targetInfo.markTarget(w, ownKeepInfo, 'focus').includes('己方目标'), '己方建筑拒绝战术标记');
    eq(w.targetMark, ownMarks, '己方目标不写 targetMark');
    eq(w.command, ownCmd, '己方目标不改军令');
    assert(!w.focusTargetId, '己方目标不写集火');
    assert(!w.avoidTargetId, '己方目标不写绕开');
    eq(targetInfo.markTarget(w, outInfo, 'attack'), '', '进攻前哨成功');
    eq(w.command.type, 'attack', '进攻走既有军令');
    eq(w.command.targetId, 'outpost', '军令目标正确');
    eq(w.targetMark.action, 'attack', '卡片高亮进攻');
    assert(w.feedback.includes('敌军前哨'), '战报说明推进目标');
    assert(w.log.some(item => item.kind === 'target' && item.text.includes('进攻')), '战报留痕');

    const foe = w.enemies[0];
    const foeInfo = targetInfo.buildTargetInfo(w, foe);
    targetInfo.showTargetInfo(w, foeInfo);
    eq(targetInfo.markTarget(w, foeInfo, 'focus'), '', '集火成功');
    eq(w.focusTargetId, foe.id, '集火写入 focusTargetId');
    eq(w.avoidTargetId, '', '切标记时清空绕开');
    eq(w.targetInfo.mark, 'focus', '卡片高亮集火');
    eq(targetInfo.markTarget(w, foeInfo, 'avoid'), '', '绕开成功');
    eq(w.avoidTargetId, foe.id, '绕开写入 avoidTargetId');
    eq(w.focusTargetId, '', '切标记时清空集火');
    eq(w.targetInfo.mark, 'avoid', '卡片高亮绕开');
    targetInfo.clearTargetMark(w);
    eq(w.targetMark, null, '清除标记');
    eq(w.focusTargetId, '', '清除集火');
    eq(w.avoidTargetId, '', '清除绕开');
    eq(w.targetInfo.mark, '', '卡片取消高亮');
    w.outcome = 'victory';
    assert(targetInfo.markTarget(w, foeInfo, 'focus').includes('已经结束'), '结算后不许下战术标记');
});
await test('F3 真实战场：集火、绕开与默认索敌三种结果确实不同', () => {
    const makeMarkWorld = () => {
        const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
        w.enemies.length = 0;
        w.neutralCamps = [];
        if (w.waves) w.waves.nextAt = 99999;
        w.scoutEye = { remaining: 60, radius: 99999, x: w.hero.x, y: w.hero.y };
        w.command = { type: 'follow', targetId: '', label: '跟随英雄', revision: 1 };
        for (const ally of w.allies) if (ally.attack !== undefined) ally.cooldown = 0;
        const ally = w.allies.find(item => item.kind === 'shield');
        const base = {
            kind: 'grunt', health: 99999, maxHealth: 99999, alive: true, radius: 18,
            flying: false, attack: null, attackCooldown: 999, mode: 'march',
            slowMul: 1, speedBuffMul: 1, attackBuffMul: 1, resistMul: 1, healReduce: 1,
            hurtTime: 0, stunRemaining: 0, shield: 0, dotTimer: 0, dotRate: 0,
            attackType: 'normal', armorType: 'light', unitRole: 'frontline',
            formation: 'front', behavior: 'hold-line',
        };
        const near = { ...base, id: 'foe:mark-near', kindName: '近处靶子', x: ally.x + 40, y: ally.y };
        const far = { ...base, id: 'foe:mark-far', kindName: '远处靶子', x: ally.x + 90, y: ally.y + 10 };
        w.enemies.push(near, far);
        for (const enemy of w.enemies) {
            const cx = Math.floor(enemy.x / w.fog.cell), cy = Math.floor(enemy.y / w.fog.cell);
            w.fog.state[cy * w.fog.cols + cx] = 2;
        }
        return { w, near, far };
    };
    const run = action => {
        const { w, near, far } = makeMarkWorld();
        if (action) {
            const target = action === 'focus' ? far : near;
            const info = targetInfo.inspectTargetAt(w, target.x, target.y);
            assert(info && info.id === target.id, `${action} 点选命中目标`);
            eq(targetInfo.markTarget(w, info, action), '', `${action} 下令成功`);
        }
        for (let i = 0; i < 30; i++) campaign.updateCampaign(w, BATTLE_CONFIG, 0.05);
        return { nearDone: 99999 - near.health, farDone: 99999 - far.health };
    };
    const focus = run('focus');
    assert(focus.farDone > 0 && focus.nearDone === 0, '集火让部队专打远处目标，不被近处自卫带偏');
    const avoid = run('avoid');
    assert(avoid.nearDone === 0 && avoid.farDone > 0, '绕开只跳过被标记目标，仍会打其他敌人');
    const plain = run('');
    assert(plain.nearDone > 0 && plain.farDone === 0, '无标记时按默认就近索敌');
});
await test('F4 事件接线：画布轻点 → target:inspect → target:mark → 战术生效', () => {
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP(), 2, CAMP_MAP);
    const handlers = new Map();
    const ctx = {
        events: {
            on: (name, fn) => { handlers.set(name, fn); return () => handlers.delete(name); },
            emit: () => true,
        },
        store: { get: () => w, mutate: fn => fn(w) },
        state: { is: () => true, setState: () => {}, subscribe: () => () => {} },
    };
    const sys = new CampaignSystem(BATTLE_CONFIG, { setPaused() {}, sample: () => ({}) }, async () => CAMP_MAP, makeP());
    sys.init(ctx);
    assert(handlers.has('target:inspect') && handlers.has('target:mark'), '战役系统已注册点选与标记事件');
    const outpost = w.structures.find(item => item.kind === 'outpost');
    handlers.get('target:inspect')({ x: outpost.x, y: outpost.y });
    eq(w.targetInfo && w.targetInfo.id, 'outpost', '点选事件弹出前哨信息卡');
    handlers.get('target:mark')({ action: 'attack' });
    eq(w.command.targetId, 'outpost', '卡片进攻按钮下达到军令');
    handlers.get('target:mark')({ action: 'clear' });
    eq(w.targetInfo, null, '关闭按钮收起卡片');
    sys.teardown();
    const entry = readSource('src/ironCrown.js');
    assert(entry.includes("app.events.emit('target:inspect'"), '画布轻点发出点选事件');
    assert(entry.includes('tapMoved <= 14'), '拖动不误触发点选');
    const ui = readSource('src/ui/game/CampaignUi.js');
    assert(ui.includes('renderTargetCard(world)'), 'HUD 每帧刷新目标卡');
    assert(/targetActions\.hidden\s*=\s*friendly/.test(ui), '己方目标隐藏战术按钮组');
    assert(/targetFriendly\.hidden\s*=\s*!friendly/.test(ui), '己方目标显示无需标记提示');
    const layout = readSource('src/ui/game/campaignLayout.js');
    assert(layout.includes('id="cc-target-friendly"') && layout.includes('id="cc-target-actions"'), '目标卡有己方提示与按钮组节点');
    const css = readSource('src/ui/game/campaign.css');
    assert(css.includes('.cc-target-card'), '目标卡有独立样式');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    console.log('失败项：');
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
}
process.exit(state.fail ? 1 : 0);
