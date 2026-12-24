/**
 * V1.1 第二批 A：三名新英雄与多英雄卡池验证（docs/design/15-version-roadmap-and-content.md §2.2 / §11.2）。
 *
 * 运行：node tests/self-test-v1-heroes.mjs
 * 覆盖：
 *   A. 配置与技能契约：三新英雄标签、SKILL_KINDS 白名单、解锁链、注册表校验与枚举。
 *   B. 卡池与名册：多候选优先未拥有、全拥有后重复转战勋、heroName 列出全池、真实战役世界出战/待命。
 *   C. 真实战场：攻城攻击类型的克制、带队官自动副技能走共享内核。
 *   D. 静态接线：UI 文案、registry/gacha 导入导出。
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-heroes-test';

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
const { LEVELS } = await import('../src/config/campaign.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { heroUnlocked } = await import('../src/systems/progress.js');
const gacha = await import('../src/systems/gacha.js');
const autoSkills = await import('../src/systems/heroAutoSkills.js');
const campaign = await import('../src/systems/campaign.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const makeP = (over = {}) => Object.assign({
    factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
    runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
}, over);
const CFG = reg.getFaction('iron-crown').config;
const NEW_HEROES = ['cleric', 'gunner', 'commander'];
const GACHA_IDS = ['lancer', 'gunner', 'commander'];

section('A. 配置与技能契约');
await test('A1 三新英雄标签合法、技能 kind 全在已实现白名单内、注册表通过校验', () => {
    const report = reg.validateRegistry();
    assert(report.ok, 'registry 有硬错误：' + (report.issues || []).join(' / '));
    for (const id of NEW_HEROES) {
        const hero = CFG.heroes[id];
        assert(hero, '缺英雄 ' + id);
        assert(combat.ATTACK_TYPES.includes(hero.attackType), id + ' attackType 合法');
        assert(combat.ARMOR_TYPES.includes(hero.armorType), id + ' armorType 合法');
        assert(hero.aura && typeof hero.aura === 'object', id + ' 有军旗光环');
        eq(reg.SKILL_KINDS.primary.includes(hero.skill.kind), true, id + ' 主技能已实现');
        eq(reg.SKILL_KINDS.secondary.includes(hero.skill2.kind), true, id + ' 副技能已实现');
        eq(reg.SKILL_KINDS.ultimate.includes(hero.skill3.kind), true, id + ' 终技能已实现');
        assert(hero.skillName && hero.skill2Name && hero.skill3Name, id + ' 三技能名齐全');
        eq(reg.resolveHero('iron-crown', id).id, id, id + ' 解析器命中');
    }
    eq(CFG.heroes.gunner.attackType, 'siege', '火炮手长攻城类型');
    eq(CFG.heroes.cleric.skill2.kind, 'rejuvenation', '教士群疗副技能');
    eq(CFG.heroes.commander.skill2.kind, 'lancer-charge', '骑士统领冲锋副技能');
});
await test('A2 解锁链：cleric 关卡解锁，gunner/commander 归卡池', () => {
    eq(CFG.heroes.cleric.unlockLevel, 9, '教士第 9 关档位');
    eq(CFG.heroes.cleric.gacha, undefined, '教士不是卡池英雄');
    eq(CFG.heroes.gunner.gacha, true, '火炮手长是卡池英雄');
    eq(CFG.heroes.commander.gacha, true, '骑士统领是卡池英雄');
    eq(LEVELS.find(level => level.id === 9).heroUnlock, 'cleric', '末关声明教士解锁');
    const early = makeP({ cleared: [1, 2, 3, 4, 5, 6] });
    eq(heroUnlocked(early, 'cleric'), false, '6 关进度下教士未解锁');
    const late = makeP({ cleared: [1, 2, 3, 4, 5, 6, 7, 8] });
    eq(heroUnlocked(late, 'cleric'), true, '通关 8 关后教士解锁');
    eq(heroUnlocked(early, 'gunner'), false, '未招募的卡池英雄锁着');
});
await test('A3 枚举：7 名英雄、3 名卡池英雄，gachaHeroOf 保持兼容', () => {
    eq(reg.heroIdsOf('iron-crown').length, 7, '本族英雄总数');
    const pool = reg.gachaHeroesOf('iron-crown');
    eq(pool.map(hero => hero.id).join(','), GACHA_IDS.join(','), '卡池英雄清单按配置顺序');
    eq(reg.gachaHeroOf('iron-crown').id, 'lancer', 'gachaHeroOf 仍返回首个卡池英雄');
    eq(reg.gachaHeroesOf('unknown-faction').length >= 0, true, '未知阵营不抛错');
});

section('B. 卡池与名册');
await test('B1 heroName 无 id 时列出全池，指定 id 时精确返回', () => {
    const names = gacha.heroName('', 'iron-crown');
    for (const id of GACHA_IDS) assert(names.includes(reg.resolveHero('iron-crown', id).name), '卡池展示含 ' + id);
    eq(gacha.heroName('gunner', 'iron-crown'), '火炮手长·布兰', '指定英雄名');
    assert(gacha.heroName('no-such-hero', 'iron-crown'), '未知 id 有回退文案');
});
await test('B2 征募优先未拥有者，集齐后重复转战勋', () => {
    const p = makeP({ meta: normalizeMeta({}, WL), medals: 0 });
    const got = [];
    for (let i = 0; i < 3; i++) {
        const roll = gacha.rollOne(p, () => 0);
        eq(roll.kind, 'hero', '第 ' + (i + 1) + ' 抽中英雄');
        got.push(roll.hero);
        const applied = gacha.applyResult(p, roll);
        eq(applied.kind, 'hero', '第 ' + (i + 1) + ' 抽加入队伍');
    }
    eq(got.join(','), GACHA_IDS.join(','), '依次抽到三名不同卡池英雄');
    eq(p.meta.recruited.length, 3, '已招募三名');
    const dup = gacha.applyResult(p, gacha.rollOne(p, () => 0));
    eq(dup.kind, 'duplicate', '全拥有后重复转战勋');
    eq(p.medals, 5, '重复补偿 5 战勋');
    eq(p.meta.recruited.length, 3, '不重复写入名册');
});
await test('B3 真实战役世界：新英雄出战带攻防标签与技能，卡池英雄可作待命带队官', () => {
    const meta = normalizeMeta({ recruited: ['gunner'] }, WL);
    const w = campaign.createCampaignWorld(BATTLE_CONFIG, makeP({
        cleared: [1, 2, 3, 4, 5, 6, 7, 8], hero: 'cleric', standby: 'gunner', meta,
    }), 2, CAMP_MAP);
    eq(w.hero.id, 'cleric', '教士出战');
    eq(w.hero.attackType, 'magic', '教士魔法攻击');
    eq(w.hero.armorType, 'light', '教士轻甲');
    assert(w.hero.skill2 && w.hero.skill2.kind === 'rejuvenation', '教士副技能进入战斗状态');
    assert(w.hero.skill3 && w.hero.skill3.kind === 'iron-quake', '教士终技能进入战斗状态');
    assert(w.roster && w.roster.entries.gunner, '名册含已招募的火炮手长');
    assert(w.officer && w.officer.id === 'gunner', '火炮手长成为待命带队官');
});

section('C. 真实战场与共享内核');
await test('C1 火炮手长攻城类型：拆建筑 ×1.5、对空为 0', () => {
    close(combat.damageTypeMul('siege', 'building'), 1.5, 1e-6, '攻城×建筑');
    close(combat.damageTypeMul('siege', 'air'), 0, 1e-6, '攻城×空中');
    close(combat.damageTypeMul('siege', 'heavy'), 0.85, 1e-6, '攻城×重甲偏弱');
    const hero = CFG.heroes.gunner;
    eq(combat.combatMultiplier({ attackType: hero.attackType }, { armorType: 'building' }), 1.5, '英雄攻城伤害走共享矩阵');
    const src = readSource('src/systems/heroCombat.js');
    assert(src.includes('combatMultiplier(source, enemy)'), '英雄伤害入口接入共享克制');
});
await test('C2 新英雄副技能通过共享自动施放内核生效', () => {
    assert(autoSkills.canAutoCast(CFG.heroes.commander.skill2), '骑士统领冲锋可自动施放');
    assert(autoSkills.canAutoCast(CFG.heroes.cleric.skill2), '教士群疗可自动施放');
    assert(autoSkills.canAutoCast(CFG.heroes.gunner.skill2), '火炮手长速射可自动施放');
    const calls = [];
    const world = { hooks: { damageEnemy: (...args) => calls.push(args) } };
    const officer = { id: 'commander', x: 100, y: 100, hp: 100, down: false, skillCooldown: 0, attackDamage: 30 };
    const foe = { x: 150, y: 100, stunRemaining: 0 };
    const result = autoSkills.tryOfficerAutoSkill(world, officer, CFG.heroes.commander, { foe, foeGap: 50 });
    eq(result.ok, true, '破军冲锋施放');
    eq(officer.skillCooldown, 20, '冷却 20 秒');
    close(calls[0][1], 30 * 1.5, 1e-6, '伤害 = 30×1.5');
    eq(foe.stunRemaining, 1, '眩晕 1 秒');
    assert(calls[0][2] === 'shield-hit', '命中特效走共享口径');
});

section('D. 静态接线');
await test('D1 卡池 UI 与注册表/系统接线', () => {
    const ui = readSource('src/ui/game/CampaignGacha.js');
    assert(ui.includes('史诗英雄池'), '卡池展示改为英雄池');
    assert(ui.includes('优先抽未拥有的英雄'), '公示优先未拥有规则');
    assert(ui.includes('heroName('), '仍走本族英雄解析');
    const gachaSrc = readSource('src/systems/gacha.js');
    assert(gachaSrc.includes('gachaHeroesOf'), '征募系统导入多卡池枚举');
    assert(gachaSrc.includes('gachaCandidates(meta, factionId)'), '按已招募名单挑候选');
    const registrySrc = readSource('src/config/factions/registry.js');
    assert(registrySrc.includes('export function gachaHeroesOf'), '注册表导出多卡池枚举');
    const heroesSrc = readSource('src/config/factions/ironCrown/heroes.js');
    assert(heroesSrc.includes('V1.1 卡池英雄'), '英雄表标注版本来源');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
