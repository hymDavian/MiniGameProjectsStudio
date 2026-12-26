/**
 * 英雄规则 / 等级经验 / 装备跨局闭环 验证脚本（零依赖，Node 直接运行）。
 * 说明：铭刻/图纸/锻造已由 docs/design/17 的跨局装备/合成系统取代；本脚本 B 段已改为
 *       “胜利写回持久装备与背包 / 失败不写回 / 旧路径移除”，完整装备与合成测试见
 *       tests/self-test-equipment-progression.mjs。
 *
 * 运行：node tests/self-test-hero-rules.mjs
 * 退出码：0 全部契约断言通过；1 任一失败。
 *
 * 覆盖：
 *   A. 局内等级/经验：rosterXp 展示函数、rosterKill 经验/升级、技能点、每局重置属性、HUD/队伍页展示静态断言。
 *   B. 装备跨局闭环（新语义）：胜利结算写回 inventory/equipment/itemSerial；失败不写回；
 *      debrief 仅 runId/studyDone；旧 engrave/forge/forgeBlockers/blueprints 路径已移除。
 *      详细持久读取/合成/穿脱/UI 见 tests/self-test-equipment-progression.mjs。
 *   C. 带队官自动技能：heroAutoSkills.tryOfficerAutoSkill / canAutoCast 的 4 种副技能、冷却门槛、
 *      reju 治疗 hero/allies/officer（3A 方案 A：officer 经权威别名、不在 allies）、两模式经 officerControl 共用同一实现的静态断言。
 *   D. 随机战不继承战役局外成长：临时装备不套用槽位强化（函数级）、不读 progressBonus/heroMastery/unitMastery 等。
 *   E. 随机战满背包拾取不丢地面装备（函数级）。
 *   F. 英雄独立占点/搜遗迹：3A 改用共享 capturePresence；文案/注释不得再写“英雄不能/独自不算”（静态），
 *      并用真实战役/随机世界验证“仅英雄在点内计数/进度增长、仅 officer 为 0”（功能级）。
 *   G. 本轮其它英雄规则（交互攻击、英雄攻击建筑、敌方技能/地面区影响英雄与友军、DoT 到 0 倒地、砍树视觉）——
 *      UI 的新装备页/合成/HUD 等静态断言见 self-test-equipment-progression.mjs F 段。
 *
 * 该脚本只读产品源码、只写内存 localStorage；不修改任何产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'hero-rules-test';

// ---- 0. 最小浏览器环境（先于业务模块 import） ----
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
    // F 段功能级验证会读取真实战斗配置（readBattleConfig）；与 2A/2B 测试同一份注入。
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};
if (typeof globalThis.CustomEvent !== 'function') {
    globalThis.CustomEvent = class CustomEvent {
        constructor(type, options) { this.type = type; this.detail = options && options.detail; }
    };
}
globalThis.dispatchEvent = () => true;

// ---- 1. 测试运行器 ----
const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
function close(actual, expected, epsilon, message) {
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > epsilon) throw new Error(`${message}：期望 ≈${expected}，实际 ${actual}`);
}
function deepEq(actual, expected, message) {
    const a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error(`${message}：期望 ${b}，实际 ${a}`);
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
        if (process.env.HERO_RULES_DEBUG && error && error.stack) console.log('      [stack] ' + error.stack.replace(/\n/g, '\n      '));
    }
}
function readSource(relativePath) { return readFileSync(join(ROOT, relativePath), 'utf8'); }
function printSummary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}

// ---- 2. 业务模块 ----
const reg = await import('../src/config/factions/registry.js');
const exp = await import('../src/config/campaignExpansion.js');
const svc = await import('../src/systems/progressService.js');
const progress = await import('../src/systems/progress.js');
const roster = await import('../src/systems/campaignRoster.js');
const autoSkills = await import('../src/systems/heroAutoSkills.js');
const randomHeroes = await import('../src/systems/randomBattleHeroes.js');
const randomConfig = await import('../src/config/randomBattle.js');
const rosterXp = await import('../src/ui/game/rosterXp.js');
const campaign = await import('../src/systems/campaign.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const randomBattle = await import('../src/systems/randomBattle.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { generateRandomBattleMap } = await import('../src/world/randomBattleMap.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { heroEffectiveConfig } = campaign;
const RANDOM_BATTLE = randomConfig.RANDOM_BATTLE;
const BATTLE_CONFIG = readBattleConfig();
// F 段功能级验证用真实战役地图（与 self-test-officer-unification-2b 相同的派生方式）。
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
CAMP_MAP.images = {};

const wl = reg.metaWhitelistOf('iron-crown');
const freshMeta = () => exp.normalizeMeta(null, wl);
const freshProgress = (meta = freshMeta()) => ({ factionId: 'iron-crown', cleared: [1], medals: 0, meta });
const baseConfig = () => ({
    skillCooldowns: [8, 16, 24], heroHealth: 100, heroSpeed: 100, heroAttack: 10, heroAttackRange: 90,
    heroAttackInterval: 1, shieldDamage: 50, heroRespawnSeconds: 10, shieldStun: 1,
});
function makeEntries() {
    const entries = {};
    for (const id of reg.heroIdsOf('iron-crown')) {
        entries[id] = { id, skills: { power: 0, vitality: 0, command: 0 }, equipment: { weapon: null, armor: null, trinket: null }, cooldowns: [0, 0, 0] };
    }
    return entries;
}

// =========================================================================
// A. 等级 / 经验
// =========================================================================
async function runLevelTests() {
    section('A. 局内等级 / 经验（数据、升级、技能点、展示）');
    await test('rosterXp：等级/经验/下一级阈值/满级/技能点文本', () => {
        const info = rosterXp.rosterLevelInfo({ level: 1, xp: 22 });
        eq(info.level, 1, '等级');
        eq(info.xp, 22, '经验');
        eq(info.threshold, 40, '下一级阈值（XP_LEVELS[1]）');
        eq(info.toNext, 18, '距下一级');
        eq(info.maxLevel, false, '未满级');
        eq(rosterXp.rosterLevelText({ level: 1, xp: 22 }), 'Lv.1 · 经验 22/40 · 距下一级 18', '等级文本');
        const max = rosterXp.rosterLevelInfo({ level: 10, xp: 900 });
        eq(max.maxLevel, true, '10 级满级');
        eq(max.threshold, null, '满级无下一阈值');
        eq(rosterXp.rosterLevelText({ level: 10, xp: 900 }), 'Lv.10 · 已满级 · 经验 900', '满级文本');
        eq(rosterXp.rosterLevelSummary({ level: 2, xp: 44, active: 'guard', entries: { guard: { skills: { power: 0, vitality: 0, command: 0 } } } }, 'guard'), 'Lv.2 · 经验 44/90 · 距下一级 46 · 技能点 1', 'HUD 摘要');
    });
    await test('rosterKill：击杀给经验、升级、技能点可用；升一级 = 1 技能点', () => {
        const entries = makeEntries();
        const r = {
            active: 'guard', standby: '', owned: ['guard'], usedHeroes: ['guard'], entries, level: 1, xp: 0,
            kills: 0, unitKills: {}, loot: [], inventory: [], serial: 0, forge: null, forgePreference: '',
            officer: null, camp: null, trial: null, swap: null, fade: 20, retired: {}, role: 'guard',
            base: baseConfig(), makeConfig: (base, id, bonus) => heroEffectiveConfig(base, id, bonus, 'iron-crown'),
        };
        const p = freshProgress();
        const w = {
            roster: r, faction: { id: 'iron-crown' }, bonus: {}, metaSnapshot: freshMeta(),
            hero: { maxHealth: 100, health: 100, down: false, spawnX: 0, spawnY: 0 }, heroId: 'guard',
            combatConfig: {}, levelId: 1, log: [], outcome: null, allies: [], enemies: [], structures: [],
            ai: { defend: false }, develop: { keepLevel: 1 }, resources: { gold: 0, wood: 0, stone: 0, food: 0 }, hooks: {}, map: { nodes: [] },
        };
        const kill = (i) => roster.rosterKill(w, { id: 'probe-enemy-' + i, kind: 'grunt', x: 0, y: 0 }, { kind: 'guard' });
        kill(1);
        eq(r.xp, 22, '1 杀经验');
        eq(r.level, 1, '1 杀未升级');
        eq(rosterXp.skillPointsLeft(r, 'guard'), 0, '1 级无技能点');
        kill(2);
        eq(r.xp, 44, '2 杀累计经验');
        eq(r.level, 2, '达到 40 经验升到 2 级');
        assert(/升到2级/.test(w.feedback || ''), '升级应有 world.feedback 公告，实际：' + w.feedback);
        eq(rosterXp.skillPointsLeft(r, 'guard'), 1, '2 级有 1 技能点');
        eq(roster.rosterAction(w, p, 'skill', { hero: 'guard', key: 'power' }), '技能点已分配。', '分配技能点');
        eq(r.entries.guard.skills.power, 1, 'power 技能点写入');
        eq(rosterXp.skillPointsLeft(r, 'guard'), 0, '技能点用尽');
        eq(roster.rosterAction(w, p, 'skill', { hero: 'guard', key: 'vitality' }), '技能点不足，升级后再分配。', '超出技能点被拒绝');
    });
    await test('等级/经验每局重置、不持久化：initializeRoster 固定 level:1/xp:0，meta 无 xp/level 字段', () => {
        const src = readSource('src/systems/campaignRoster.js');
        assert(/level:1,xp:0/.test(src), 'initializeRoster 应固定 level:1,xp:0（每局重置）');
        const meta = freshMeta();
        for (const key of ['level', 'xp', 'rosterLevel']) assert(!(key in meta), 'meta 不应持久化 ' + key);
        const saveSrc = readSource('src/systems/campaignRoster.js');
        assert(!/m\.(level|xp)\s*=/.test(saveSrc), 'campaignRoster 不应把 level/xp 写入 meta');
    });
    await test('展示：战役 HUD 左上英雄血条区（可见文本仅 Lv 徽章+经验 A/B，完整信息在 aria/队伍页），随机战隐藏', () => {
        const layout = readSource('src/ui/game/campaignLayout.js');
        const ui = readSource('src/ui/game/CampaignUi.js');
        assert(layout.includes('id="campaign-level-xp"'), 'HUD 缺少 #campaign-level-xp');
        assert(/cc-left-stack.*HERO_STATUS/s.test(layout) && /cc-sketch-panel/.test(layout) && /VITALS/.test(layout), '等级/经验进英雄卡；减益左列；守备在草图面板');
        assert(/id="hero-level-slot"/.test(readSource('src/ui/game/DrillUi.js')) && /heroLevelSlot[\s\S]{0,160}appendChild\(levelXpEl\)/.test(ui), '等级/经验节点应搬进英雄状态卡 #hero-level-slot');
        assert(/data-level-pill/.test(layout) && /data-level-bar/.test(layout), 'HUD 应有等级徽章与经验进度条');
        // 可见文本：初始静态只“ · 经验 0/40”；动态 mainText 只“ · 经验 A/B”/“ · 已满级”，不含距下一级/技能点
        const initialVisible = (layout.match(/data-level-text>([^<]*)</) || [])[1] || '';
        eq(initialVisible, ' · 经验 0/40', 'HUD 初始可见文本应为“ · 经验 0/40”');
        assert(!/距下一级|技能点/.test(initialVisible), 'HUD 初始可见文本不应含“距下一级/技能点”');
        const mainBlock = ui.slice(ui.indexOf('const mainText = info.maxLevel'), ui.indexOf('set(this.els.levelPill'));
        assert(mainBlock.length > 0 && /已满级/.test(mainBlock) && /经验 ' \+ info\.xp \+ '\/' \+ info\.threshold/.test(mainBlock), 'HUD 可见文本构造应为“ · 已满级”/“ · 经验 A/B”');
        assert(!/距下一级|技能点/.test(mainBlock), 'HUD 可见文本（mainText 构造块）不得含“距下一级/技能点”');
        // 完整信息：fullInfo/aria-label 仍保留距下一级+技能点（不是可见文本）
        const fullStart = ui.indexOf('const fullInfo = info.maxLevel');
        const fullBlock = ui.slice(fullStart, ui.indexOf('const label =', fullStart));
        assert(/距下一级/.test(fullBlock), 'aria 的 fullInfo 应保留“距下一级”');
        assert(/const label = 'Lv\.' \+ info\.level \+ ' · ' \+ fullInfo \+ ' · 技能点 ' \+ points/.test(ui), 'aria-label 应保留技能点信息');
        // 队伍/技能页仍保留完整信息
        const expUi = readSource('src/ui/game/CampaignExpansionUi.js');
        const rosterXpSrc = readSource('src/ui/game/rosterXp.js');
        assert(/rosterLevelSummary\(r,\s*r\.active\)/.test(expUi), '队伍页应使用 rosterLevelSummary 展示等级/经验/技能点');
        assert(/skillPointsLeft\(r,\s*hero\)/.test(expUi), '技能装备页应使用 skillPointsLeft 展示当前英雄可用技能点');
        assert(/可用技能点/.test(expUi), '技能装备页应显示“可用技能点”');
        assert(/距下一级/.test(rosterXpSrc), 'rosterXp 完整摘要仍含“距下一级”（供队伍页/aria）');
        assert(/等级每局重置/.test(expUi), '技能装备页应提示等级每局重置');
        assert(/levelXp:\s*q\('campaign-level-xp'\)/.test(ui), 'CampaignUi 应绑定 campaign-level-xp');
        assert(/rosterLevelInfo/.test(ui) && /skillPointsLeft\(world\.roster/.test(ui), 'HUD 应用 rosterLevelInfo + skillPointsLeft(当前出战英雄) 计算完整信息/aria');
        assert(/els\.levelPill/.test(ui) && /els\.levelBar/.test(ui), 'HUD 应更新等级徽章与经验条');
        assert(/els\.levelXp\.hidden\s*=\s*true/.test(ui), '随机战/非战役应隐藏等级经验');
    });
}

// =========================================================================
// B. 装备跨局闭环（胜利写回 / 失败不写回；旧铭刻/图纸/锻造已移除）
// =========================================================================
function makeVictoryWorld(p, { inventory = [], equipment = null, nextItemId = 1 } = {}) {
    const entries = makeEntries();
    if (equipment) Object.assign(entries.guard.equipment, equipment);
    const r = {
        runId: 'hero-rules-run-' + Math.random().toString(36).slice(2), active: 'guard', usedHeroes: ['guard'],
        unitKills: {}, inventory: inventory.map((item) => Object.assign({}, item)), entries,
        loot: [], owned: ['guard', 'ranger', 'mage'], level: 1, xp: 0, kills: 0, serial: 1, itemSerial: nextItemId,
        officer: null, camp: null, trial: null, swap: null, fade: 20, retired: {}, role: 'guard',
        base: baseConfig(), makeConfig: (base, id, bonus) => heroEffectiveConfig(base, id, bonus, 'iron-crown'),
    };
    const w = {
        outcome: 'victory', roster: r, faction: { id: 'iron-crown' }, bonus: {}, metaSnapshot: freshMeta(),
        levelId: 1, threat: 0, allies: [], enemies: [], combat: { kills: 6, deaths: 0 },
        stats: { trained: 1, lost: 0, commandChanges: 0, quotaChanges: 0 }, chapter: null, hooks: {},
        resources: { gold: 0, wood: 0, stone: 0, food: 0 },
    };
    return { w, p, report: { first: true, seconds: 60, keepRate: 100, medals: 0 } };
}

async function runEquipmentLoopTests() {
    section('B. 装备跨局闭环（胜利写回 / 失败不写回；无旧图纸/锻造）');
    await test('胜利结算：本局 inventory/equipment/itemSerial 写回 meta；debrief 仅 runId/studyDone；无 blueprints', () => {
        const p = freshProgress();
        const { w, report } = makeVictoryWorld(p, {
            inventory: [{ id: 'item:2', definition: 'ash-bow', grade: 0 }],
            equipment: { weapon: { id: 'item:3', definition: 'vanguard-blade', grade: 0 } },
            nextItemId: 4,
        });
        roster.settleRoster(w, p, report);
        deepEq(p.meta.inventory, [{ id: 'item:2', definition: 'ash-bow', grade: 0 }], '胜利写回持久背包');
        eq(p.meta.equipment.guard.weapon.id, 'item:3', '胜利写回 guard.weapon');
        eq(p.meta.equipment.guard.armor, null, '空槽保持 null');
        eq(p.meta.nextItemId, 4, '胜利写回 nextItemId');
        deepEq(p.meta.debrief, { runId: w.roster.runId, studyDone: false }, 'debrief 仅 runId/studyDone');
        assert(!('items' in p.meta.debrief) && !('engravingDone' in p.meta.debrief), 'debrief 不再有 items/engravingDone');
        assert(!('blueprints' in p.meta), 'meta 不含 blueprints');
        assert(!('forge' in w.roster) && !('forgePreference' in w.roster), 'roster 无 forge/forgePreference');
        assert(!/图纸|铭刻|锻造/.test(report.growth || ''), 'report.growth 不含图纸/铭刻/锻造旧引导');
        assert(/装备与背包已跨局保留/.test(report.growth || ''), 'report.growth 说明装备背包已跨局保留');
        // 直接验证 meta 可被 normalizeMeta 重读（initializeRoster 的完整读取测试在 self-test-equipment-progression）
        eq(exp.normalizeMeta(p.meta, wl).inventory[0].id, 'item:2', 'meta 背包可被 normalizeMeta 重读');
    });
    await test('失败不写回本局 gear；旧 forgeBlockers/engrave/forge 路径已移除', () => {
        const p = freshProgress();
        const { w, report } = makeVictoryWorld(p, {
            inventory: [{ id: 'item:2', definition: 'ash-bow', grade: 0 }],
            equipment: { weapon: { id: 'item:3', definition: 'vanguard-blade', grade: 0 } },
            nextItemId: 5,
        });
        w.outcome = 'defeat';
        roster.settleRoster(w, p, report);
        deepEq(p.meta.inventory, [], '失败不写回本局背包');
        eq(p.meta.equipment.guard.weapon, null, '失败不写回本局装备');
        eq(p.meta.nextItemId, 1, '失败不写回 nextItemId');
        eq(p.meta.debrief, null, '失败不生成 debrief');
        assert(!('blueprints' in p.meta), '失败后也无 blueprints');
        eq(typeof roster.forgeBlockers, 'undefined', '不再导出 forgeBlockers');
        const p2 = freshProgress();
        const { w: w2 } = makeVictoryWorld(p2, { inventory: [{ id: 'item:1', definition: 'iron-sword', grade: 0 }], nextItemId: 2 });
        w2.outcome = null;
        const oldEngrave = roster.metaAction(p2, 'engrave', { id: 'item:1' });
        assert(typeof oldEngrave === 'string' && !/铭刻|图纸/.test(oldEngrave), '旧 engrave 动作不应成功，实际：' + oldEngrave);
        const oldForge = roster.rosterAction(w2, p2, 'forge', { id: 'iron-sword' });
        assert(typeof oldForge === 'string' && !/锻造|图纸/.test(oldForge), '旧 forge 动作不应成功，实际：' + oldForge);
        assert(!('blueprints' in p2.meta), '旧动作失败后仍无 blueprints');
        assert(!('forgePreference' in w2.roster), '旧 forge 动作不产生 forgePreference');
    });
}

// =========================================================================
// C. 带队官自动技能（共享模块）
// =========================================================================
async function runAutoSkillTests() {
    section('C. 带队官自动技能：共享 heroAutoSkills（4 种 skill2 + 冷却）');
    const heroOf = (id) => reg.resolveHero('iron-crown', id);
    function worldFor(officer, extra = {}) {
        return Object.assign({
            faction: { id: 'iron-crown' },
            hero: { x: 100, y: 100, down: false, health: 50, maxHealth: 100 },
            allies: [{ x: 110, y: 100, alive: true, hp: 10, maxHp: 100, role: 'guard' }],
            // 3A 方案 A：officer 只经权威别名加入候选，不进 world.allies；healableUnits 从这里取到 officer。
            officer, roster: { officer },
            enemies: [], hooks: { damageEnemy: (...args) => { (worldFor.calls = worldFor.calls || []).push(args); } }, log: [],
        }, extra);
    }
    await test('canAutoCast：4 种副技能可自动，未知 kind / 空值不可', () => {
        for (const id of ['guard', 'ranger', 'mage', 'lancer']) {
            assert(autoSkills.canAutoCast(heroOf(id).skill2), `铁冠 ${id} 的 skill2 应可自动施放`);
        }
        assert(!autoSkills.canAutoCast({ kind: 'no-such-auto-skill' }), '未知 skill kind 不可自动');
        assert(!autoSkills.canAutoCast(null), '空技能不可自动');
    });
    await test('冷却门槛：施放后立即再调用不会重复施放；冷却归零后可再次施放', () => {
        const officer = { id: 'guard', x: 100, y: 100, hp: 100, down: false, skillCooldown: 0, attackDamage: 16 };
        const world = worldFor(officer);
        const foe = { x: 130, y: 100 };
        const first = autoSkills.tryOfficerAutoSkill(world, officer, heroOf('guard'), { foe, foeGap: 30 });
        assert(first.ok === true, '首次应施放 guarding-stance');
        eq(officer.skillCooldown, 16, '技能冷却写入（skill2.cooldown=16）');
        assert(officer.stanceRemaining > 0, 'guarding-stance 姿态生效');
        const second = autoSkills.tryOfficerAutoSkill(world, officer, heroOf('guard'), { foe, foeGap: 30 });
        eq(second.ok, false, '冷却中不应再次施放');
        officer.skillCooldown = 0;
        const third = autoSkills.tryOfficerAutoSkill(world, officer, heroOf('guard'), { foe, foeGap: 30 });
        eq(third.ok, true, '冷却归零后可再次施放');
        officer.down = true;
        officer.skillCooldown = 0;
        eq(autoSkills.tryOfficerAutoSkill(world, officer, heroOf('guard'), { foe, foeGap: 30 }).ok, false, '倒地带队官不自动施放');
    });
    await test('rapid-volley / lancer-charge 通过 hooks.damageEnemy，lancer-charge 附带眩晕；冷却正确', () => {
        worldFor.calls = [];
        const ranger = { id: 'ranger', x: 100, y: 100, hp: 100, down: false, skillCooldown: 0, attackDamage: 20 };
        const w1 = worldFor(ranger);
        const foe = { x: 200, y: 100, stunRemaining: 0 };
        const r1 = autoSkills.tryOfficerAutoSkill(w1, ranger, heroOf('ranger'), { foe, foeGap: 100 });
        eq(r1.ok, true, 'rapid-volley 施放');
        eq(ranger.skillCooldown, 14, 'rapid-volley 冷却 14');
        const call1 = worldFor.calls[0];
        assert(call1 && call1[0] === foe && call1[2] === 'arrow-hit', 'rapid-volley 命中同一敌人');
        close(call1[1], 20 * 0.75 * 5, 0.001, 'rapid-volley 伤害 = 20×0.75×5');
        worldFor.calls = [];
        const lancer = { id: 'lancer', x: 100, y: 100, hp: 100, down: false, skillCooldown: 0, attackDamage: 30 };
        const w2 = worldFor(lancer);
        const foe2 = { x: 150, y: 100, stunRemaining: 0 };
        const r2 = autoSkills.tryOfficerAutoSkill(w2, lancer, heroOf('lancer'), { foe: foe2, foeGap: 50 });
        eq(r2.ok, true, 'lancer-charge 施放');
        eq(lancer.skillCooldown, 22, 'lancer-charge 冷却 22');
        close(worldFor.calls[0][1], 30 * 1.4, 0.001, 'lancer-charge 伤害 = 30×1.4');
        eq(foe2.stunRemaining, 0.8, 'lancer-charge 眩晕');
    });
    await test('rejuvenation 治疗自己 + allies + 英雄（3A A：officer 不在 allies，经权威别名仍回 35%），且受 healReduce 影响', () => {
        // 真实 officer 带 alive:true；3A 的 healableUnits 只收“存活、未倒地、生命>0”的权威别名 officer。
        const officer = { id: 'mage', x: 100, y: 100, hp: 50, maxHp: 100, alive: true, down: false, skillCooldown: 0 };
        const world = worldFor(officer, {
            hero: { x: 100, y: 100, down: false, health: 40, maxHealth: 100 },
            allies: [{ x: 110, y: 100, alive: true, hp: 20, maxHp: 100, role: 'guard' }, { x: 1000, y: 1000, alive: true, hp: 20, maxHp: 100, role: 'guard' }],
        });
        assert(world.allies.indexOf(officer) === -1, 'officer 不在 allies（3A 方案 A）');
        eq(world.officer, officer, 'world.officer 权威别名');
        eq(world.roster.officer, officer, 'roster.officer 权威别名');
        const r = autoSkills.tryOfficerAutoSkill(world, officer, heroOf('mage'), {});
        eq(r.ok, true, 'rejuvenation 施放');
        eq(officer.hp, 85, '带队官经权威别名回复 35%（50→85）');
        eq(world.hero.health, 75, '英雄回复 35%（旧实现漏英雄）');
        eq(world.allies[0].hp, 55, '范围内 allies 回复 35%');
        eq(world.allies[1].hp, 20, '范围外 allies 不回复');
        eq(officer.skillCooldown, 18, 'rejuvenation 冷却 18');
        assert(world.allies.indexOf(officer) === -1, '治疗后 officer 仍不在 allies');
    });
    await test('战役与随机战经 officerControl.castOfficerAutoSkill 共用 heroAutoSkills；旧的双份 if/else 已移除', () => {
        const rosterSrc = readSource('src/systems/campaignRoster.js');
        const randomSrc = readSource('src/systems/randomBattleHeroes.js');
        const controlSrc = readSource('src/systems/officerControl.js');
        // 3A：两模式不再各自 import heroAutoSkills，而是经共享 officerControl.castOfficerAutoSkill；
        // heroAutoSkills.tryOfficerAutoSkill 仍是唯一技能实现（officerControl 是唯一桥接处）。
        assert(/from '\.\/officerControl\.js'/.test(rosterSrc), 'campaignRoster 应 import officerControl');
        assert(/from '\.\/officerControl\.js'/.test(randomSrc), 'randomBattleHeroes 应 import officerControl');
        assert(/castOfficerAutoSkill\(/.test(rosterSrc) && /castOfficerAutoSkill\(/.test(randomSrc), '两处都应调用 castOfficerAutoSkill');
        assert(!/tryOfficerAutoSkill\(/.test(rosterSrc) && !/tryOfficerAutoSkill\(/.test(randomSrc), '两模式不再直接调用 tryOfficerAutoSkill');
        assert(/from '\.\/heroAutoSkills\.js'/.test(controlSrc), 'officerControl 应 import heroAutoSkills');
        assert(/tryOfficerAutoSkill\(/.test(controlSrc), 'officerControl 是 tryOfficerAutoSkill 的唯一桥接调用处');
        assert(/from '\.\/heroAutoSkills\.js'/.test(readSource('src/systems/randomBattleHeroes.js')) === false, 'randomBattleHeroes 不再直接依赖 heroAutoSkills');
        assert(!/skill\.kind\s*===\s*'rapid-volley'/.test(rosterSrc) && !/skill\.kind\s*===\s*'lancer-charge'/.test(rosterSrc), 'campaignRoster 不应再保留自己的 skill kind 分支');
        assert(!/skill\.kind\s*===\s*'rapid-volley'/.test(randomSrc) && !/skill\.kind\s*===\s*'lancer-charge'/.test(randomSrc), 'randomBattleHeroes 不应再保留自己的 skill kind 分支');
        assert(/\(Number\(officer\.skillCooldown\)\s*\|\|\s*0\)\s*>\s*0/.test(readSource('src/systems/heroAutoSkills.js')), '共享模块必须检查 skillCooldown');
    });
}

// =========================================================================
// D. 随机战不继承战役局外成长
// =========================================================================
async function runRandomGrowthTests() {
    section('D. 随机战不继承战役局外成长');
    await test('随机战临时装备不套用局外槽位强化（函数级：equipGear/refreshGear）', () => {
        const def = RANDOM_BATTLE.gear.defs[0]; // blade: attack 0.16, health 0
        const item = { id: 'gear:1', definition: def.id, grade: 0 };
        const world = {
            mode: 'random', outcome: null, faction: { id: 'iron-crown' },
            metaSnapshot: { slotUpgrades: { weapon: 5, armor: 5, trinket: 5 } },
            gear: { items: [item], serial: 1, kills: 0, hero: { weapon: '', armor: '', trinket: '' }, officer: { weapon: '', armor: '', trinket: '' }, heroAttack: 1, heroHealth: 1, officerAttack: 1, officerHealth: 1 },
            hero: { maxHealth: 100, health: 100 }, combatConfig: { heroAttack: 10 },
            officer: { attack: 16, hp: 180, maxHp: 180, alive: true, down: false },
            allies: [], log: [], options: { seed: 0 },
        };
        const message = randomHeroes.equipGear(world, 'gear:1', 'hero');
        eq(message, def.name + '已装备给英雄。', '装备成功提示');
        close(world.combatConfig.heroAttack, 10 * (1 + def.attack), 0.0001, '英雄攻击只乘装备基础攻击（不乘槽位强化 ×1.6）');
        eq(world.hero.maxHealth, 100, 'blade 无生命加成，最大生命不变');
        // officer 同样不吃槽位强化
        randomHeroes.equipGear(world, 'gear:1', 'officer');
        close(world.officer.attack, 16 * (1 + def.attack), 0.0001, '带队官攻击只乘装备基础攻击（2B 基础 16）');
    });
    await test('随机战不调用 progressBonus / 不继承熟练、研究、装备槽位强化（静态）', () => {
        const rb = readSource('src/systems/randomBattle.js');
        assert(!/progressBonus/.test(rb), 'randomBattle.js 不应再 import/调用 progressBonus（随机战不继承 talents/relics/rank）');
        assert(!/heroMastery|unitMastery|studies/.test(rb), 'randomBattle.js 不应读取战役熟练/研究');
        assert(/world\.metaSnapshot\s*=\s*\{\}/.test(rb), '随机战 metaSnapshot 应为空对象（不继承局外成长）');
        const rbh = readSource('src/systems/randomBattleHeroes.js');
        assert(!/slotUpgradeMul|slotUpgrades/.test(rbh), 'randomBattleHeroes 不应再读 slotUpgrades');
        assert(!/heroMastery|unitMastery|studies|progressBonus/.test(rbh), 'randomBattleHeroes 不应读取战役局外成长');
        const campaignRoster = readSource('src/systems/campaignRoster.js');
        assert(/heroMastery/.test(campaignRoster) && /unitMastery/.test(campaignRoster), '战役仍保留熟练成长（对照组）');
    });
}

// =========================================================================
// E. 满背包不丢装备
// =========================================================================
async function runLootTests() {
    section('E. 随机战满背包拾取不丢地面装备');
    const makeGear = (n) => Array.from({ length: n }, (_, i) => ({ id: 'gear:' + i, definition: RANDOM_BATTLE.gear.defs[0].id, grade: 0 }));
    function lootWorld(itemCount) {
        return {
            mode: 'random', outcome: null, faction: { id: 'iron-crown' },
            hero: { x: 0, y: 0, down: false, health: 100, maxHealth: 100 },
            officer: null, allies: [], enemies: [], structures: [], log: [], options: { seed: 0 },
            gear: { items: makeGear(itemCount), serial: itemCount, kills: 0, hero: { weapon: '', armor: '', trinket: '' }, officer: { weapon: '', armor: '', trinket: '' }, heroAttack: 1, heroHealth: 1, officerAttack: 1, officerHealth: 1 },
            loot: [{ id: 'loot:1', definition: RANDOM_BATTLE.gear.defs[0].id, grade: 0, x: 10, y: 10, at: 0 }],
        };
    }
    await test('背包满：拾取失败，地面装备保留、不删、不增', () => {
        const world = lootWorld(RANDOM_BATTLE.gear.maxItems);
        randomHeroes.updateBattleHeroes(world, 0.1);
        eq(world.gear.items.length, RANDOM_BATTLE.gear.maxItems, '背包不超上限');
        eq(world.loot.length, 1, '地面装备保留（旧实现直接 splice 删除）');
        assert(/背包装满/.test(world.feedback || ''), '应提示背包已满');
    });
    await test('腾出空位后同一件地面装备可被拾取并移除', () => {
        const world = lootWorld(RANDOM_BATTLE.gear.maxItems - 1);
        randomHeroes.updateBattleHeroes(world, 0.1);
        eq(world.gear.items.length, RANDOM_BATTLE.gear.maxItems, '拾取后背包 +1');
        eq(world.loot.length, 0, '成功拾取后才从地面移除');
        eq(world.gear.items[world.gear.items.length - 1].definition, RANDOM_BATTLE.gear.defs[0].id, '入包装备正确');
    });
    await test('击杀计数每 dropEvery 掉一件（随机战仍保留自己的掉落节奏）', () => {
        const world = lootWorld(0);
        world.loot = [];
        const dropEvery = RANDOM_BATTLE.gear.dropEvery;
        for (let i = 1; i <= dropEvery; i++) randomHeroes.noteBattleKill(world, { x: 5, y: 5 });
        eq(world.loot.length, 1, '第 ' + dropEvery + ' 杀掉一件');
        for (let i = 1; i < dropEvery; i++) randomHeroes.noteBattleKill(world, { x: 5, y: 5 });
        eq(world.loot.length, 1, '未到下一轮不掉');
    });
}

// =========================================================================
// F. 英雄独立占点/搜遗迹：文案与行为一致（决定保留）
// =========================================================================
async function runSoloPresenceCopyTests() {
    section('F. 英雄独立占点/搜遗迹：文案/注释与行为一致（决定保留）');
    await test('不再出现“英雄不能独占矿点/英雄独自不算”的旧文案与旧注释', () => {
        const files = ['src/config/campaign.js', 'src/config/randomBattle.js', 'src/systems/campaign.js'];
        const forbidden = [/不能独占/, /英雄独自搜不算/, /英雄独自占不下/, /不能独自占矿/, /英雄独自不算/, /英雄独自占不下/];
        const hits = [];
        for (const file of files) {
            const source = readSource(file);
            for (const pattern of forbidden) {
                if (pattern.test(source)) hits.push(file + ' :: ' + pattern);
            }
        }
        deepEq(hits, [], '仍存在与“保留英雄独立占点/搜遗迹”决定冲突的旧文案/注释');
    });
    await test('占点/遗迹/市场/佣兵营 presence 统一走 captureCore/ruinsCore（内部 capturePresence；英雄可独立参与；旧 heroNearPoint 已删）', () => {
        const config = readSource('src/config/campaign.js');
        assert(/英雄.*(可|也能|能).*占|英雄.*参与.*占|英雄.*单独.*占/.test(config) || !/部队占矿/.test(config), '关卡 2 文案应体现英雄可参与占矿（不再写“部队占矿”）');
        const campaignSrc = readSource('src/systems/campaign.js');
        const randomSrc = readSource('src/systems/randomBattle.js');
        const captureSrc = readSource('src/systems/captureCore.js');
        const ruinsSrc = readSource('src/systems/ruinsCore.js');
        // 3C：在场人数计算在共享 captureCore/ruinsCore 内部（均走 battleRules.capturePresence：英雄 1 + 范围内 isFieldCombatant 友军含佣兵，排除工人/officer/倒地）。
        assert(/from '\.\/battleRules\.js'/.test(captureSrc) && /capturePresence\(world, point\.x, point\.y, radius\)/.test(captureSrc), 'captureCore 应调用共享 capturePresence（占点在场人数）');
        assert(/from '\.\/battleRules\.js'/.test(ruinsSrc) && /capturePresence\(world, ruins\.x, ruins\.y, radius\)/.test(ruinsSrc), 'ruinsCore 应调用共享 capturePresence（遗迹在场人数）');
        // 战役：矿点/市场/佣兵营/林场/关隘/遗迹全部改为共享入口；仅 updateMineInfo 读数保留一处 capturePresence。
        assert(/stepPointCapture\(world, mine, dt, \{/.test(campaignSrc), '战役矿点应走 captureCore.stepPointCapture');
        assert(/stepPointCapture\(world, point, dt, \{/.test(campaignSrc), '战役市场/佣兵营应走 captureCore.stepPointCapture');
        assert(/stepPointCapture\(world, camp, dt, \{/.test(campaignSrc), '战役林场应走 captureCore.stepPointCapture');
        assert(/stepPointCapture\(world, pass, dt, \{/.test(campaignSrc), '战役关隘应走 captureCore.stepPointCapture');
        assert(/stepRuinsProgress\(world, ruins, 0, \{/.test(campaignSrc), '战役遗迹应走 ruinsCore.stepRuinsProgress（瞬发）');
        assert(/capturePresence\(world, mine\.x, mine\.y, 180\)/.test(campaignSrc), 'updateMineInfo 读数仍调用共享 capturePresence');
        assert((campaignSrc.match(/capturePresence\(/g) || []).length === 1, 'campaign 仅 updateMineInfo 保留 1 处 capturePresence（占点/遗迹逻辑已入共享）');
        assert(!/heroNearPoint/.test(campaignSrc), '旧 heroNearPoint 手工 presence 实现应已删除');
        assert(/英雄.*参与占领|英雄.*参与.*搜索/.test(campaignSrc), 'campaign 注释应说明英雄可参与占领/搜索');
        // 随机：点位/遗迹全部改为共享入口；不再直接调用 capturePresence。
        assert(/stepPointCapture\(world, point, dt, \{/.test(randomSrc), '随机占点应走 captureCore.stepPointCapture');
        assert(/stepRuinsProgress\(world, ruins, dt, \{/.test(randomSrc), '随机遗迹应走 ruinsCore.stepRuinsProgress（6s）');
        assert(!/capturePresence\(/.test(randomSrc), '随机不再直接调用 capturePresence（统一在 captureCore/ruinsCore）');
        assert(/英雄可独自占点|英雄可独自占下/.test(randomSrc), '随机战占点注释应保留英雄可单独参与');
        assert(!/heroNearPoint/.test(randomSrc), '随机战不再手写 hero presence');
        assert(!/hero && !hero\.down && Math\.hypot\(hero\.x - point\.x/.test(randomSrc), '随机战占点不再手写 hero 距离判断（统一走共享）');
    });
    await test('英雄独立占点/搜遗迹（功能级，真实战役/随机世界）：仅英雄在点内计数/进度增长，仅 officer 为 0', () => {
        const progress = () => ({
            factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [],
            runs: 0, medals: 0, officerRole: 'guard', meta: exp.normalizeMeta({ recruited: [] }, wl),
        });
        const resetHero = (w, x, y) => { w.hero.x = x; w.hero.y = y; w.hero.down = false; w.hero.health = w.hero.maxHealth; };
        const resetOfficer = (w, x, y) => {
            const o = w.officer; assert(o, '真实世界应有 officer（待命 ranger）');
            o.x = x; o.y = y; o.alive = true; o.down = false; o.hp = o.maxHp;
            assert(w.allies.indexOf(o) === -1, 'A：officer 不在 allies');
        };
        // 把单位移到点位远处（留在真实地图内、且远大于 capturePresence 半径）。
        const farSpot = (w, x, y) => {
            const dx = x + 1000 <= w.map.width - 60 ? 1000 : -1000;
            const dy = y + 500 <= w.map.height - 60 ? 500 : -500;
            return { x: x + dx, y: y + dy };
        };
        // ---- 战役（真实 borderlands 地图 + createCampaignWorld/updateCampaign）----
        const cw = campaign.createCampaignWorld(BATTLE_CONFIG, progress(), 2, CAMP_MAP);
        cw.enemies.length = 0;
        if (cw.waves) cw.waves = { index: 0, nextAt: Infinity, spawned: 0, cleared: 0, startedAt: null };
        cw.allies.length = 0;
        const mine = cw.structures.find((s) => s.kind === 'mine');
        const ruins = cw.ruins;
        assert(mine, '战役真实地图应有矿点');
        assert(ruins, '战役真实地图应有商路遗迹');
        assert(cw.allies.indexOf(cw.officer) === -1, '战役 officer 不在 allies');
        // 仅 officer 在矿点：garrison=0、进度不涨。
        mine.team = 'neutral'; mine.capture = 0; mine.garrison = 0;
        let far = farSpot(cw, mine.x, mine.y);
        resetHero(cw, far.x, far.y);
        resetOfficer(cw, mine.x, mine.y);
        campaign.updateCampaign(cw, BATTLE_CONFIG, 0.1);
        eq(mine.garrison, 0, '战役仅 officer 在场：矿点 garrison=0（officer 不计占点）');
        eq(mine.capture, 0, '战役仅 officer 在场：矿点 capture 不增长');
        // 仅英雄在矿点：garrison=1、进度增长（英雄可独立占点）。
        resetHero(cw, mine.x, mine.y);
        far = farSpot(cw, mine.x, mine.y);
        resetOfficer(cw, far.x, far.y);
        campaign.updateCampaign(cw, BATTLE_CONFIG, 0.1);
        eq(mine.garrison, 1, '战役仅英雄在场：矿点 garrison=1（英雄计入且 1 人即可）');
        assert(mine.capture > 0, '战役仅英雄在场：矿点 capture 增长（英雄可独自占矿），实际 ' + mine.capture);
        // 仅 officer 在遗迹：不计 soldiers、不探索。
        ruins.explored = false; ruins.team = 'neutral'; ruins.soldiers = 0;
        far = farSpot(cw, ruins.x, ruins.y);
        resetHero(cw, far.x, far.y);
        resetOfficer(cw, ruins.x, ruins.y);
        campaign.updateCampaign(cw, BATTLE_CONFIG, 0.1);
        eq(ruins.soldiers, 0, '战役仅 officer 在遗迹：soldiers=0');
        eq(ruins.explored, false, '战役仅 officer 在遗迹：不会被探索');
        // 仅英雄在遗迹：soldiers=1、立即探索（英雄可独自搜遗迹）。
        resetHero(cw, ruins.x, ruins.y);
        far = farSpot(cw, ruins.x, ruins.y);
        resetOfficer(cw, far.x, far.y);
        campaign.updateCampaign(cw, BATTLE_CONFIG, 0.1);
        eq(ruins.soldiers, 1, '战役仅英雄在遗迹：soldiers=1');
        eq(ruins.explored, true, '战役仅英雄在遗迹：explored=true（英雄可独自搜遗迹）');
        // ---- 随机（真实随机地图 + createRandomBattleWorld/updateRandomBattle）----
        const options = { enemies: 4, allies: 2 };
        const generated = generateRandomBattleMap(77777, options);
        assert(generated && generated.map, '随机地图生成失败');
        const rw = randomBattle.createRandomBattleWorld(BATTLE_CONFIG, progress(), options, generated.map);
        rw.enemies.length = 0;
        rw.allies.length = 0;
        rw.waves.nextAt = 99999;
        rw.neutralCamps = [];
        rw.factions.forEach((f) => { f.timer = 99999; });
        if (rw.training) rw.training.length = 0;
        if (rw.builds) rw.builds.length = 0;
        const point = rw.structures.find((s) => s.kind === 'mine');
        const rruins = rw.ruins;
        assert(point, '随机真实地图应有矿点');
        assert(rruins, '随机真实地图应有遗迹');
        assert(rw.allies.indexOf(rw.officer) === -1, '随机 officer 不在 allies');
        // 仅 officer 在点位：garrison=0、进度不涨。
        point.team = 'neutral'; point.capture = 0; point.garrison = 0;
        let rfar = farSpot(rw, point.x, point.y);
        resetHero(rw, rfar.x, rfar.y);
        resetOfficer(rw, point.x, point.y);
        randomBattle.updateRandomBattle(rw, BATTLE_CONFIG, 0.5);
        eq(point.garrison, 0, '随机仅 officer 在场：矿点 garrison=0（officer 不计占点）');
        eq(point.capture, 0, '随机仅 officer 在场：矿点 capture 不增长');
        // 仅英雄在点位：garrison=1、进度增长。
        point.team = 'neutral'; point.capture = 0; point.garrison = 0;
        resetHero(rw, point.x, point.y);
        rfar = farSpot(rw, point.x, point.y);
        resetOfficer(rw, rfar.x, rfar.y);
        randomBattle.updateRandomBattle(rw, BATTLE_CONFIG, 0.5);
        eq(point.garrison, 1, '随机仅英雄在场：矿点 garrison=1');
        assert(point.capture > 0, '随机仅英雄在场：矿点 capture 增长（英雄可独自占点），实际 ' + point.capture);
        // 仅 officer 在遗迹：soldiers=0、进度不涨；仅英雄：soldiers=1、进度增长。
        rruins.soldiers = 0; rruins.progress = 0; rruins.explored = false;
        rfar = farSpot(rw, rruins.x, rruins.y);
        resetHero(rw, rfar.x, rfar.y);
        resetOfficer(rw, rruins.x, rruins.y);
        randomBattle.updateRandomBattle(rw, BATTLE_CONFIG, 0.5);
        eq(rruins.soldiers, 0, '随机仅 officer 在遗迹：soldiers=0');
        eq(Number(rruins.progress) || 0, 0, '随机仅 officer 在遗迹：进度不涨');
        rruins.soldiers = 0; rruins.progress = 0; rruins.explored = false;
        resetHero(rw, rruins.x, rruins.y);
        rfar = farSpot(rw, rruins.x, rruins.y);
        resetOfficer(rw, rfar.x, rfar.y);
        randomBattle.updateRandomBattle(rw, BATTLE_CONFIG, 0.5);
        eq(rruins.soldiers, 1, '随机仅英雄在遗迹：soldiers=1');
        assert((Number(rruins.progress) || 0) > 0, '随机仅英雄在遗迹：进度增长');
    });
}

// =========================================================================
// G. 本轮其它英雄规则（交互攻击 / 敌方建筑 / 敌方技能与地面区 / 砍树 / UI）
// =========================================================================
async function runNewRuleTests() {
    section('G. 本轮英雄规则：交互攻击、敌方建筑、敌方技能/地面区、砍树视觉');
    const combatConfig = () => ({
        heroId: 'guard', heroName: '铁卫', heroHealth: 100, heroSpeed: 100, heroAttack: 10, heroAttackRange: 90,
        heroAttackInterval: 1, heroAttackWindup: 0.05, heroAttackDuration: 0.1, heroRespawnSeconds: 10,
        recallSeconds: 5, recallCooldown: 60, recallDisengageSeconds: 3,
        beastHealth: 50, beastAttack: 5, beastAttackRange: 40, beastSpeed: 40, beastAttackWindup: 0.2, beastAttackDuration: 0.3, beastAttackInterval: 1,
    });
    function makeHeroWorld() {
        const config = combatConfig();
        const world = heroCombat.createCombatState(config, null);
        world.mode = 'campaign'; world.terrain = {}; world.map = null; world.outcome = null;
        world.combatConfig = config; world.bonus = {}; world.allies = []; world.roster = { officer: null };
        world.hooks = {};
        return { world, config };
    }
    await test('英雄不再自动攻击岩石；交互攻击一次只结算一次（冷却/攻击中拒绝）', () => {
        const { world, config } = makeHeroWorld();
        let obstacleHits = 0;
        world.hooks = {
            findHeroObstacle: (x, y, range, id) => (!id || id === 'rock-1')
                ? { id: 'rock-1', name: '落石堆', kind: 'rockObstacle', x: 50, y: 0, radius: 10, hp: 3, maxHp: 3, destructible: true }
                : null,
            damageHeroObstacle: (id, amount) => { obstacleHits += 1; return true; },
        };
        const found = heroCombat.findHeroObstacle(world);
        assert(found && found.id === 'rock-1', 'findHeroObstacle 应返回可交互岩石（供 UI 显示按钮）');
        heroCombat.updateHeroCombat(world, {}, config, 0.3);
        eq(obstacleHits, 0, '没有敌人时不应自动攻击岩石');
        eq(world.hero.attack, null, '英雄不应自动开始砸岩石');
        const first = heroCombat.attackHeroObstacle(world, config, 'rock-1');
        assert(/英雄开始攻击/.test(first), '点击交互应开始攻击，实际：' + first);
        assert(world.hero.attack && world.hero.attack.targetId === 'obstacle:rock-1', '攻击目标应为 obstacle:rock-1');
        eq(heroCombat.attackHeroObstacle(world, config, 'rock-1'), '英雄正在攻击，等这一击结束。', '攻击中再次点击不叠加');
        heroCombat.updateHeroCombat(world, {}, config, 0.3);
        eq(obstacleHits, 1, '一次点击只结算一次岩石伤害');
        eq(world.hero.attack, null, '攻击结束后不自动续砸');
        heroCombat.updateHeroCombat(world, {}, config, 2);
        eq(obstacleHits, 1, '之后仍不会自动攻击岩石');
        // UI 侧：只有按钮点击发事件；冷却/交战校验由 runtime 返回 feedback
        const drillUi = readSource('src/ui/game/DrillUi.js');
        assert(/findHeroObstacle/.test(drillUi), 'DrillUi 应用 findHeroObstacle 决定按钮');
        assert(/hero:attack-obstacle/.test(drillUi), 'DrillUi 应 emit hero:attack-obstacle');
        assert(/不会自动攻击，需要点击/.test(drillUi), '交互按钮应说明“不会自动攻击，需要点击”');
        assert(!/findBlockingRock/.test(readSource('src/systems/heroCombat.js')), 'heroCombat 不应再保留自动砸岩的 findBlockingRock 逻辑');
    });
    await test('英雄无敌人时自动攻击敌方建筑（不是岩石）；战役/随机战都提供 building hooks', () => {
        const { world, config } = makeHeroWorld();
        let rockHits = 0, structureHits = 0;
        world.hooks = {
            findHeroObstacle: () => ({ id: 'rock-1', name: '落石堆', kind: 'rockObstacle', x: 50, y: 0, radius: 10, hp: 3, maxHp: 3, destructible: true }),
            damageHeroObstacle: () => { rockHits += 1; return true; },
            findEnemyStructure: () => ({ id: 'outpost-1', name: '前哨', kind: 'outpost', x: 50, y: 0, radius: 10, hp: 100, maxHp: 100 }),
            damageEnemyStructure: () => { structureHits += 1; },
        };
        heroCombat.updateHeroCombat(world, {}, config, 0.3);
        eq(rockHits, 0, '有敌方建筑时不应转而自动砸岩石');
        eq(structureHits, 1, '无敌人时英雄应自动攻击敌方建筑一次');
        const campaignSrc = readSource('src/systems/campaign.js');
        const randomSrc = readSource('src/systems/randomBattle.js');
        for (const [name, source] of [['campaign', campaignSrc], ['random', randomSrc]]) {
            assert(/findHeroObstacle:\s*\(/.test(source), name + ' 应提供 findHeroObstacle hook（岩石/路障交互）');
            assert(/damageHeroObstacle:\s*\(/.test(source), name + ' 应提供 damageHeroObstacle hook');
            assert(/findEnemyStructure:\s*\(/.test(source), name + ' 应提供 findEnemyStructure hook（英雄攻击敌方建筑）');
            assert(/damageEnemyStructure:\s*\(/.test(source), name + ' 应提供 damageEnemyStructure hook');
        }
        assert(/findEnemyStructure/.test(readSource('src/systems/heroCombat.js')), 'heroCombat 自动目标应使用 findEnemyStructure');
        // barricade 口径：barricade 是 neutral，不属于敌方建筑，所以英雄不会自动锁它（走交互一次）；
        // 普通跟随部队仍可按既有玩法顺手拆 barricade。
        const randomBattleSrc = readSource('src/systems/randomBattle.js');
        assert(/function findBattleEnemyStructure[\s\S]{0,500}?structure\.team !== 'enemy'/.test(randomBattleSrc), '英雄自动攻击建筑应只锁 team=enemy（barricade 为 neutral，不会自动锁）');
        assert(/function findBattleHeroObstacle[\s\S]{0,300}?structure\.kind !== 'barricade'/.test(randomBattleSrc), 'barricade 应走 hero 交互障碍（findHeroObstacle）');
        assert(/const barricade = structure\.kind === 'barricade'/.test(randomBattleSrc) && /barricade && post\.follow/.test(randomBattleSrc), '普通跟随部队仍应可拆 barricade（英雄不自动拆）');
    });
    await test('敌方技能状态（DoT/slow）作用于 hero/ally/officer；英雄 DoT 到 0 会倒地', () => {
        const { world, config } = makeHeroWorld();
        const ally = { kind: 'shield', role: 'guard', alive: true, hp: 100, maxHp: 100, x: 10, y: 0, down: false };
        const officer = { id: 'officer:1', kind: 'officer', alive: true, hp: 100, maxHp: 100, x: 10, y: 0, down: false };
        world.allies = [ally];
        world.officer = officer; world.roster = { officer };
        // 3A 方案 A：officer 不在 allies，仅经 world.officer/roster.officer 权威别名命中 DoT/slow；仍各结算一次。
        assert(world.allies.indexOf(officer) === -1, 'DoT 夹具：officer 不在 allies');
        let heroHits = 0, allyHits = 0;
        world.hooks = {
            damageHero: (amount) => { heroHits += 1; heroCombat.applyDamageToHero(world, amount, config); },
            damageAlly: (unit, amount) => { allyHits += 1; unit.hp = Math.max(0, unit.hp - amount); },
        };
        world.hero.health = 20;
        campaign.applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 2, rate: 30, healReduce: 1 });
        campaign.applyEnemySkillStatus(world, ally, { type: 'dot', duration: 2, rate: 15, healReduce: 0.5 });
        campaign.applyEnemySkillStatus(world, officer, { type: 'dot', duration: 2, rate: 10, healReduce: 0.5 });
        campaign.applyEnemySkillStatus(world, officer, { type: 'slow', duration: 2, amount: 0.4 });
        eq(ally.healReduce, 0.5, '友军应拿到 healReduce');
        eq(officer.slowMul, 0.6, '带队官应吃到减速');
        campaign.tickCombatStatusEffects(world, 1);
        eq(heroHits, 1, '英雄 DoT 每秒结算一次');
        eq(world.hero.down, true, '英雄 DoT 被打到 0 必须倒地（旧实现 0HP 不 down）');
        eq(world.combat.deaths, 1, '英雄倒地计入 combat.deaths');
        assert(world.hero.respawnRemaining > 0, '英雄倒地后进入复活读秒');
        eq(allyHits, 2, '友军与带队官的 DoT 都走 damageAlly（各一次）');
        eq(ally.hp, 85, '友军 DoT 伤害 15');
        eq(officer.hp, 90, '带队官 DoT 伤害 10');
        eq(officer.slowTimer, 1, '带队官减速计时结算');
        // 敌方技能不再只特判英雄：战役/随机战命中分支都按 kind 包含友军
        assert(/target\.kind === 'hero' \|\| target\.kind === 'ally'/.test(readSource('src/systems/campaign.js')), '战役敌方技能应同时命中 hero/ally');
        assert(/applyEnemySkillStatus\(world, targetRef, sk, enemy\)/.test(readSource('src/systems/campaign.js')), '战役敌方命中应统一挂技能状态并传 enemy 来源（task-22）');
        // 3A：DoT/减速/地面区的候选统一走 battleRules.zoneTargets → friendlyUnits（officer 经权威别名纳入，不依赖 allies）。
        // zoneTargets 实现已抽离至 combatStatusCore.js。
        const statusCoreSrc = readSource('src/systems/combatStatusCore.js');
        assert(/function zoneTargets\(world\)[\s\S]{0,300}?friendlyUnits\(world, \{ workers: false, mercs: true, hero: true, officer: true \}\)/.test(statusCoreSrc), '战役 zoneTargets 应调用共享 friendlyUnits 并在脚本中显式包含 officer');
        const randomSrc = readSource('src/systems/randomBattle.js');
        assert(/applyEnemySkillStatus\(/.test(randomSrc) && /tickCombatStatusEffects\(/.test(randomSrc) && /damageAlly/.test(randomSrc), '随机战敌方技能/DoT 应走同一套入口');
        // 战役光环回血/医疗圣物回血必须吃 healReduce（否则敌方 DoT/诅咒的“治疗 -50%”只对英雄生效）
        const rosterSrc = readSource('src/systems/campaignRoster.js');
        const auraSrc = readSource('src/systems/heroAura.js');
        assert(/aura\.regen[\s\S]{0,260}?healReduce/.test(auraSrc), '光环回血应乘 healReduce（Phase 2B 共享 heroAura.applyAuraToUnit）');
        assert(/applyAuraToUnit\(u,aura/.test(rosterSrc), 'campaignRoster 应使用共享 applyAuraToUnit 应用光环');
        assert(/medicRelic[\s\S]{0,220}?healReduce/.test(rosterSrc), '圣物医疗回血应乘 healReduce');
    });
    await test('地面区（aoe/减速）覆盖 hero/ally/officer，且每个目标只结算一次', () => {
        const { world, config } = makeHeroWorld();
        const ally = { kind: 'shield', role: 'guard', alive: true, hp: 100, maxHp: 100, x: 10, y: 0, down: false };
        const officer = { id: 'officer:1', kind: 'officer', alive: true, hp: 100, maxHp: 100, x: 20, y: 0, down: false };
        world.allies = [ally];
        world.officer = officer; world.roster = { officer };
        // 3A 方案 A：officer 不在 allies，地面区仍经共享 friendlyUnits 命中且只结算一次。
        assert(world.allies.indexOf(officer) === -1, '地面区夹具：officer 不在 allies');
        let heroHits = 0, allyHits = 0;
        world.hooks = {
            damageHero: (amount) => { heroHits += 1; heroCombat.applyDamageToHero(world, amount, config); },
            damageAlly: (unit, amount) => { allyHits += 1; unit.hp = Math.max(0, unit.hp - amount); },
        };
        world.effects = [{
            kind: 'neutral-zone', zone: 'aoe', life: 2, radius: 100, x: 0, y: 0, damage: 25, knockback: 0,
            slowMul: 0.5, appliedTo: new Set(), sourceX: 0, sourceY: 0,
        }];
        campaign.tickNeutralZones(world, 0.5);
        eq(heroHits, 1, '英雄吃一次地面区伤害');
        eq(allyHits, 2, '友军与带队官都吃地面区伤害');
        eq(world.hero.health, 75, '英雄 HP 100→75');
        eq(ally.hp, 75, '友军 HP 100→75');
        eq(officer.hp, 75, '带队官 HP 100→75');
        eq(world.effects[0].appliedTo.size, 3, '地面区命中名单含 hero+ally+officer');
        campaign.tickNeutralZones(world, 0.5);
        eq(world.hero.health, 75, '同一目标不会在持续区内重复吃 aoe');
        eq(ally.hp, 75, '友军不会重复吃 aoe');
        eq(officer.hp, 75, '带队官不会重复吃 aoe');
        const randomSrc = readSource('src/systems/randomBattle.js');
        assert(/tickNeutralZones\(/.test(randomSrc), '随机战应继续复用 tickNeutralZones');
    });
    await test('砍树后视觉立即移除：renderer 认 tree.chopped（不是只认 knownChopped）', () => {
        const renderer = readSource('src/adapters/drillRenderer.js');
        assert(/tree\.chopped\s*\|\|\s*tree\.knownChopped/.test(renderer), 'renderer 应在 tree.chopped 时切树桩/去树冠');
        assert(/source\.chopped\s*=\s*true/.test(readSource('src/systems/workerEconomy.js')), '工人砍光应写 source.chopped=true');
        assert(!/if \(tree && tree\.knownChopped\)\s*\{/.test(renderer), 'renderer 不应再只认 knownChopped（旧 bug）');
    });
}

// =========================================================================
// 入口
// =========================================================================
await runLevelTests();
await runEquipmentLoopTests();
await runAutoSkillTests();
await runRandomGrowthTests();
await runLootTests();
await runSoloPresenceCopyTests();
await runNewRuleTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);
