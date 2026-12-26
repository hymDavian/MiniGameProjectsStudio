/**
 * 大招（skill3）标识与链路回归（docs/design/15-version-roadmap-and-content.md §6.1）。
 *
 * 运行：node tests/self-test-ultimate-badge.mjs
 * 退出码：0 全部通过；1 任一失败。
 *
 * 覆盖：
 *   A. 配置契约：全英雄 skill3 槽位齐全、kind 在 ultimate 白名单；ultimate/secondary/primary 互不混装。
 *   B. 真实战役世界信息卡：出战英雄带出「大招 · 技能名」字段，友军/建筑不带大招字段。
 *   C. 施法链路不回归：真实世界可施放 skill3，casts[2]/cooldowns[2] 落位，冷却中二次施放被拒；命中统计字段存在。
 *   D. 静态接线：信息卡大招行、演练按钮角标与样式接入共享读数。
 *
 * 只写内存 localStorage；不改产品源码，不运行 build。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'ultimate-badge-test';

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

const reg = await import('../src/config/factions/registry.js');
const campaign = await import('../src/systems/campaign.js');
const { heroEffectiveConfig } = campaign;
const targetInfo = await import('../src/systems/targetInfo.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const skillAim = await import('../src/systems/skillAim.js');
const combat = await import('../src/config/shared/combat.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { normalizeMeta } = await import('../src/config/campaignExpansion.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
const CFG = reg.getFaction('iron-crown').config;
const HERO_IDS = reg.heroIdsOf('iron-crown');

function makeP(over = {}) {
    return Object.assign({
        factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
        runs: 0, medals: 0, officerRole: 'guard', meta: normalizeMeta({}, WL),
    }, over);
}
function makeWorld(levelId = 2, over = {}) { return campaign.createCampaignWorld(BATTLE_CONFIG, makeP(over), levelId, CAMP_MAP); }

section('A. 配置契约与槽位隔离');
await test('A1 全英雄 skill3 槽位齐全，kind 都在 ultimate 白名单内', () => {
    assert(HERO_IDS.length >= 6, '至少基线 6 名英雄，实际 ' + HERO_IDS.length);
    for (const id of HERO_IDS) {
        const hero = CFG.heroes[id];
        assert(hero, '缺英雄配置 ' + id);
        assert(hero.skill3 && typeof hero.skill3 === 'object', id + ' 有 skill3 配置');
        assert(hero.skill3Name, id + ' 有大招名 skill3Name');
        assert(reg.SKILL_KINDS.ultimate.includes(hero.skill3.kind), `${id} skill3.kind=${hero.skill3.kind} 未在 ultimate 白名单`);
    }
});
await test('A2 ultimate / secondary / primary 三组 kind 互不相交，无槽位混装', () => {
    const overlap = (a, b) => a.filter(kind => b.includes(kind));
    eq(overlap(reg.SKILL_KINDS.ultimate, reg.SKILL_KINDS.secondary).length, 0, 'ultimate 与 secondary 混装');
    eq(overlap(reg.SKILL_KINDS.ultimate, reg.SKILL_KINDS.primary).length, 0, 'ultimate 与 primary 混装');
    eq(overlap(reg.SKILL_KINDS.secondary, reg.SKILL_KINDS.primary).length, 0, 'secondary 与 primary 混装');
});
await test('A3 四种 ultimate 效果形状各有归属英雄，注册表校验无硬错误', () => {
    const report = reg.validateRegistry();
    assert(report.ok, 'registry 有硬错误：' + (report.issues || []).join(' / '));
    const used = new Set(HERO_IDS.map(id => CFG.heroes[id].skill3.kind));
    for (const kind of reg.SKILL_KINDS.ultimate) assert(used.has(kind), 'ultimate 形状 ' + kind + ' 尚无英雄使用');
});

section('B. 真实战役世界信息卡大招标识');
await test('B1 出战英雄信息卡带出大招名与「大招」标识；低等级标记未解锁', () => {
    const w = makeWorld();
    w.roster.level = 1;
    const info = targetInfo.buildTargetInfo(w, w.hero);
    assert(info.skill3Name, '英雄信息卡带大招名：' + info.skill3Name);
    assert(reg.SKILL_KINDS.ultimate.includes(info.skill3Kind), '信息卡大招 kind 合法：' + info.skill3Kind);
    eq(info.ultimateLabel, '大招', '信息卡大招标识固定为「大招」');
    eq(info.skill3Locked, true, '队伍 1 级时大招标记为未解锁');
    eq(info.skill3UnlockLevel, combat.ULTIMATE_UNLOCK_LEVEL, '未解锁门槛读默认 6 级');
    eq(info.ultimateCharge, 0, '新局充能从 0 起');
    eq(info.ultimateCharged, false, '新局未充满');
    eq(info.skill3Tier, 1, '真实战役世界大招阶位读 combatConfig 为 1');
    eq(info.skill3TierLabel, '', '一阶位不显示阶位角标');
    w.roster.level = combat.ULTIMATE_UNLOCK_LEVEL;
    const open = targetInfo.buildTargetInfo(w, w.hero);
    eq(open.skill3Locked, false, '达到门槛后大招解锁');
    eq(open.skill3UnlockLevel, combat.ULTIMATE_UNLOCK_LEVEL, '解锁门槛仍为 6 级');
});
await test('B2 友军单位与建筑信息卡不带大招字段', () => {
    const w = makeWorld();
    const ally = (w.allies || []).find(u => u.alive && u.kind !== 'worker');
    if (ally) {
        const allyInfo = targetInfo.buildTargetInfo(w, ally);
        eq(allyInfo.skill3Name, '', '友军无大招名');
        eq(allyInfo.ultimateLabel, '', '友军无大招标识');
    }
    const structure = w.structures.find(item => item.kind === 'outpost') || w.structures[0];
    const structInfo = targetInfo.buildTargetInfo(w, structure);
    eq(structInfo.skill3Name, '', '建筑无大招名');
    eq(structInfo.ultimateLabel, '', '建筑无大招标识');
});
await test('B3 各英雄配置的大招名都能被信息卡读数口径接受', () => {
    for (const id of HERO_IDS) {
        const hero = CFG.heroes[id];
        assert(typeof hero.skill3Name === 'string' && hero.skill3Name.length > 0, id + ' 大招名非空');
        // 信息卡口径与 hero 战斗状态字段一致：skill3.name 优先于 skill3Name。
        eq(hero.skill3.name || hero.skill3Name, hero.skill3Name, id + ' skill3.name 与 skill3Name 对齐');
    }
});

section('C. 施法/冷却/统计链路不回归');
await test('C1 低等级大招被门槛拦截：施放拒绝、瞄准不进入、计数不增', () => {
    const w = makeWorld();
    w.roster.level = 1;
    const config = w.combatConfig || BATTLE_CONFIG;
    const castsBefore = w.casts[2] || 0;
    const ok = heroCombat.castHeroSkillNow(w, config, 'skill3');
    eq(ok, false, '未解锁时施放被拒');
    eq(w.casts[2], castsBefore, '未解锁不增施放计数');
    eq(skillAim.beginSkillAim(w, config, 'skill3'), null, '未解锁时不进入大招瞄准');
});
await test('C2 解锁但充能未满时施放被拒，加满后可施放，casts[2]/cooldowns[2] 落位', () => {
    const w = makeWorld();
    w.roster.level = combat.ULTIMATE_UNLOCK_LEVEL;
    const config = w.combatConfig || BATTLE_CONFIG;
    w.combat.ultimateCharge = 0;
    const notReady = heroCombat.castHeroSkillNow(w, config, 'skill3');
    eq(notReady, false, '充能未满施放被拒');
    eq(w.casts[2] || 0, 0, '充能未满不增计数');
    w.combat.ultimateCharge = combat.ULTIMATE_CHARGE_MAX;
    const castsBefore = w.casts[2] || 0;
    const ok = heroCombat.castHeroSkillNow(w, config, 'skill3');
    eq(ok, true, '充能满后施放成功');
    eq(w.casts[2], castsBefore + 1, '施放计数 casts[2] +1');
    assert((w.cooldowns[2] || 0) > 0, '进入冷却 cooldowns[2] > 0，实际 ' + w.cooldowns[2]);
    eq(w.combat.ultimateCharge, 0, '施放后充能清零');
    const again = heroCombat.castHeroSkillNow(w, config, 'skill3');
    eq(again, false, '冷却中二次施放被拒');
    eq(w.casts[2], castsBefore + 1, '冷却中不重复计数');
});
await test('C2b 充能来源：命中/受击/参战被动累加，上限封顶', () => {
    const w = makeWorld();
    w.roster.level = combat.ULTIMATE_UNLOCK_LEVEL;
    w.combat.ultimateCharge = 0;
    // 隔离迷雾/LOS 前置门：本用例只验证命中充能记账，能见度由既有链路单独保障。
    if (w.hooks) w.hooks.canDamageEnemy = () => true;
    // 英雄命中敌人
    const enemy = w.enemies.find(e => e.alive);
    assert(enemy, '夹具世界应有可命中敌人');
    const hpBefore = enemy.health;
    heroCombat.applyDamageToEnemy(w, enemy, 5, 'normal-hit', w.combatConfig || BATTLE_CONFIG);
    assert(w.combat.ultimateCharge >= combat.ULTIMATE_CHARGE_ON_HIT, '命中充能 +' + combat.ULTIMATE_CHARGE_ON_HIT + '，实际 ' + w.combat.ultimateCharge);
    // 受击充能
    const chargeBefore = w.combat.ultimateCharge;
    heroCombat.applyDamageToHero(w, 5, w.combatConfig || BATTLE_CONFIG);
    assert(w.combat.ultimateCharge >= chargeBefore + combat.ULTIMATE_CHARGE_ON_TAKEN, '受击充能 +' + combat.ULTIMATE_CHARGE_ON_TAKEN);
    // 被动累加：推进一小段时间
    const passiveBefore = w.combat.ultimateCharge;
    heroCombat.updateHeroCombat(w, { move: { x: 0, y: 0 }, actions: {}, aims: {} }, w.combatConfig || BATTLE_CONFIG, 1);
    assert(w.combat.ultimateCharge > passiveBefore, '参战被动随时间累加');
    // 封顶
    w.combat.ultimateCharge = combat.ULTIMATE_CHARGE_MAX;
    heroCombat.applyDamageToHero(w, 5, w.combatConfig || BATTLE_CONFIG);
    eq(w.combat.ultimateCharge, combat.ULTIMATE_CHARGE_MAX, '充能上限封顶');
    void hpBefore;
});
await test('C3 大招命中统计字段在战斗状态上就位', () => {
    const w = makeWorld();
    assert(w.combat && typeof w.combat.skill3Hits === 'number', 'combat.skill3Hits 字段存在');
    assert(w.hero.skill3 && w.hero.skill3.kind, '出战英雄战斗状态带 skill3');
});

section('D. 静态接线');
await test('D1 战役信息卡大招行挂载到 HUD 并读取信息卡字段', () => {
    const layout = readSource('src/ui/game/campaignLayout.js');
    assert(layout.includes('cc-target-ultimate'), '信息卡模板含大招行');
    const ui = readSource('src/ui/game/CampaignUi.js');
    assert(ui.includes('targetUltimate'), 'UI 注册大招行读数');
    assert(ui.includes('view.skill3Name') && ui.includes('大招'), '渲染读取大招名');
});
await test('D2 演练按钮带大招角标与无障碍标识', () => {
    const drill = readSource('src/ui/game/DrillUi.js');
    assert(drill.includes('ic-ultimate-tag'), '演练第三技能按钮含大招角标');
    assert(drill.includes("'专属技能 · '"), '按钮 aria/标题带「专属技能」前缀');
    assert(drill.includes('ic-ultimate-tag') && drill.includes('>大招<'), '大招只作角标');
    const css = readSource('src/ui/game/drill.css');
    assert(css.includes('.ic-ultimate-tag'), '大招角标样式就位');
});
await test('D3 自测脚本落盘', () => {
    assert(existsSync(join(ROOT, 'tests/self-test-ultimate-badge.mjs')), '本脚本就位');
});

section('E. 大招强化阶位与独立 skill3Mul');
await test('E1 基线：所有英雄大招阶位 1、skill3Mul 倍率 1.0，固定种子不漂移', () => {
    for (const id of HERO_IDS) {
        const cfg = heroEffectiveConfig(BATTLE_CONFIG, id, {}, 'iron-crown');
        eq(cfg.skill3Tier, 1, id + ' 默认阶位 1');
        eq(Math.round(cfg.skill3Mul * 100) / 100, 1, id + ' 默认 skill3Mul=1，实际 ' + cfg.skill3Mul);
    }
});
await test('E2 独立加成键：b.skill3Mul 优先；旧天赋只填 skill2Mul 时仍沿用强化大招', () => {
    const dedicated = heroEffectiveConfig(BATTLE_CONFIG, 'guard', { skill3Mul: 0.3 }, 'iron-crown');
    assert(Math.abs(dedicated.skill3Mul - 1.3) < 1e-9, '独立 skill3Mul=0.3 → skill3Mul=1.3，实际 ' + dedicated.skill3Mul);
    // 旧口径：精研只下发 skill2Mul，大招仍吃到该加成（文案承诺同时强化副技能与大招）。
    const legacy = heroEffectiveConfig(BATTLE_CONFIG, 'guard', { skill2Mul: 0.2 }, 'iron-crown');
    assert(Math.abs(legacy.skill3Mul - 1.2) < 1e-9, '仅 skill2Mul=0.2 时大招沿用 → 1.2，实际 ' + legacy.skill3Mul);
    // 副技能倍率不被大招独立键反向污染。
    assert(Math.abs(legacy.skill2Mul - 1.2) < 1e-9, 'legacy skill2Mul=1.2，实际 ' + legacy.skill2Mul);
});
await test('E3 阶位 helper：配置 tier 与 bonus.skill3Tier 覆盖，每阶 +15%', () => {
    eq(combat.ultimateTier({ skill3: { tier: 2 } }, {}), 2, '配置 tier=2');
    eq(combat.ultimateTier({ skill3: { tier: 2 } }, { skill3Tier: 3 }), 3, 'bonus.skill3Tier 覆盖配置');
    eq(combat.ultimateTier({}, {}), 1, '缺省阶位 1');
    eq(combat.ultimateTierMul(2), 1.15, '二阶位倍率 1.15');
    eq(combat.ultimateTierMul(1), 1, '一阶位倍率 1');
});
await test('E4 注册表校验：skill3.tier 合法，无硬错误', () => {
    const report = reg.validateRegistry();
    assert(report.ok, 'registry 硬错误：' + (report.issues || []).join(' / '));
    for (const id of HERO_IDS) {
        const t = CFG.heroes[id].skill3.tier;
        assert(t === undefined || (Number.isInteger(t) && t >= 1), id + ' skill3.tier 合法');
    }
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
