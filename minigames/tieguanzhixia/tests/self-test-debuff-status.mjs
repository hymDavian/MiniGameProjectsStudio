/**
 * 英雄减益（中毒/减速）来源字段 + HUD 状态提示回归（task-22）。
 *
 * 运行：node tests/self-test-debuff-status.mjs
 * 退出码：0 全部通过；1 任一失败。
 *
 * 覆盖：
 *   A. applyEnemySkillStatus(world,target,skill,source)：dotSource/slowSource 写入 name/kindName/factionName 回退；缺 source 为空；ensureCombatStatusFields 默认值。
 *   B. DoT 4/s 3s 仍 t=1/2/3 各 -4、总 12、hp 100→88；来源保持到结束；到期清 dotSource + healReduce。
 *   C. 减速到期清 slowSource（英雄 updateHeroCombat / 友军 tickCombatStatusEffects）。
 *   D. 英雄重生清 dotSource/slowSource；回春术驱散清来源（静态 + 重生函数级）。
 *   E. campaign/random 敌人技能调用传 enemy；随机复用同一状态入口。
 *   F. HUD：#campaign-hero-status 元素/位置/CSS、renderHeroDebuff 文案（中毒/减速 X.X秒 · 来源、；分隔）、无 debuff/down 隐藏、renderHud + renderRandomHud 调用、HEALTH 短经验不受影响。
 *
 * 只读产品源码 + 写内存 localStorage；不改 src/config。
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
    'src/runtime/project-meta.json': { projectId: 'debuff-status-test' },
    'src/config/battle.json': JSON.parse(readFileSync(join(ROOT, 'src/config/battle.json'), 'utf8')),
};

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
function printSummary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}

const campaign = await import('../src/systems/campaign.js');
const heroCombat = await import('../src/systems/heroCombat.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { applyEnemySkillStatus, tickCombatStatusEffects, ensureCombatStatusFields } = campaign;
const { updateHeroCombat, createCombatState, applyDamageToHero } = heroCombat;
const STEP = 1 / 60;
const BATTLE_CONFIG = readBattleConfig();

function dotHeroWorld(healReduce = 1) {
    const hero = { health: 100, maxHealth: 100, down: false, x: 0, y: 0, dotTimer: 0, dotRate: 0, dotAccum: 0, dotSource: '', slowTimer: 0, slowMul: 1, slowSource: '', healReduce };
    const world = {
        mode: 'campaign', hero, allies: [], enemies: [], roster: { officer: null }, hooks: {},
        combat: { deaths: 0, revives: 0 }, combatConfig: {}, elapsed: 0, outcome: null, heroHits: [], allyHits: [],
    };
    world.hooks.damageHero = (amount) => {
        world.heroHits.push(amount);
        hero.health = Math.max(0, hero.health - amount);
        if (hero.health <= 0) hero.down = true;
    };
    world.hooks.damageAlly = (unit, amount) => {
        world.allyHits.push({ unit, amount });
        unit.hp = Math.max(0, unit.hp - amount);
    };
    return world;
}
function tickFor(world, seconds, step = STEP) {
    const steps = Math.round(seconds / step);
    for (let i = 0; i < steps; i++) tickCombatStatusEffects(world, step);
}
function makeUnit(id, kind, hp = 100) {
    return { id, kind, role: 'guard', alive: true, down: false, hp, maxHp: hp, x: 0, y: 0, team: 'player' };
}
function makeCombatHeroWorld() {
    const world = createCombatState(BATTLE_CONFIG, null);
    world.mode = 'campaign'; world.terrain = {}; world.map = null; world.outcome = null;
    world.combatConfig = BATTLE_CONFIG; world.bonus = {}; world.allies = []; world.roster = { officer: null }; world.hooks = {};
    return world;
}

// =========================================================================
// A. 来源字段
// =========================================================================
async function runSourceFieldTests() {
    section('A. applyEnemySkillStatus source：dotSource/slowSource（name / kindName / factionName / 缺省空）');
    await test('source 写入：name 优先、kindName/factionName 回退、缺省为空；ensureCombatStatusFields 默认空字符串', () => {
        const world = dotHeroWorld();
        const hero = world.hero;
        applyEnemySkillStatus(world, hero, { type: 'dot', duration: 3, rate: 4 }, { name: '沼泽喷吐者', kindName: '沼泽喷吐者(技能)', factionName: '沼泽' });
        eq(hero.dotSource, '沼泽喷吐者', 'dotSource 取 source.name');
        applyEnemySkillStatus(world, hero, { type: 'slow', duration: 2, amount: 0.4 }, { name: '骨祭司', kindName: '骨祭司(技能)', factionName: '骨' });
        eq(hero.slowSource, '骨祭司', 'slowSource 取 source.name');
        // 回退 kindName / factionName
        const unitK = makeUnit('u-kind', 'shield'); ensureCombatStatusFields(unitK);
        applyEnemySkillStatus(world, unitK, { type: 'dot', duration: 1, rate: 4 }, { kindName: '骨祭司' });
        eq(unitK.dotSource, '骨祭司', 'source 无 name 时取 kindName');
        const unitF = makeUnit('u-faction', 'shield'); ensureCombatStatusFields(unitF);
        applyEnemySkillStatus(world, unitF, { type: 'slow', duration: 1, amount: 0.4 }, { factionName: '沼泽' });
        eq(unitF.slowSource, '沼泽', 'source 无 name/kindName 时取 factionName');
        // 缺 source：为空字符串
        const unitN = makeUnit('u-none', 'shield'); ensureCombatStatusFields(unitN);
        applyEnemySkillStatus(world, unitN, { type: 'dot', duration: 1, rate: 4 });
        eq(unitN.dotSource, '', '缺 source → dotSource 空字符串');
        applyEnemySkillStatus(world, unitN, { type: 'slow', duration: 1, amount: 0.4 }, null);
        eq(unitN.slowSource, '', 'source=null → slowSource 空字符串');
        // ensureCombatStatusFields 初始值
        const fresh = {};
        ensureCombatStatusFields(fresh);
        eq(fresh.dotSource, '', 'ensure dotSource 默认 ""'); eq(fresh.slowSource, '', 'ensure slowSource 默认 ""');
        // 数值不受 source 影响：带/不带 source 都 4/s
        const w2 = dotHeroWorld();
        applyEnemySkillStatus(w2, w2.hero, { type: 'dot', duration: 1, rate: 4 }, { name: '沼泽喷吐者' });
        tickFor(w2, 1);
        eq(w2.heroHits.length, 1, '带来源仍 1 次 hurt'); eq(w2.heroHits[0], 4, '带来源仍 4 点');
        const w3 = dotHeroWorld();
        applyEnemySkillStatus(w3, w3.hero, { type: 'dot', duration: 1, rate: 4 });
        tickFor(w3, 1);
        eq(w3.heroHits.length, 1, '无来源仍 1 次 hurt'); eq(w3.heroHits[0], 4, '无来源仍 4 点');
    });
}

// =========================================================================
// B. DoT 4/s 3s + 来源保持/到期清空
// =========================================================================
async function runDotSourceTests() {
    section('B. DoT 4/s 3s 仍按整秒 -4；dotSource 保持到结束，到期清空 + healReduce 归 1');
    await test('4/s 3s：t=1/2/3 各一次 4，总 12，hp 100→88；t=2.5 来源仍在；结束 dotSource=""、healReduce=1', () => {
        const world = dotHeroWorld(0.5);
        const source = { name: '沼泽喷吐者' };
        applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 3, rate: 4, healReduce: 0.5 }, source);
        eq(world.hero.dotSource, '沼泽喷吐者', '挂毒后 dotSource');
        tickFor(world, 2.5);
        eq(world.heroHits.length, 2, '2.5 秒时 2 次 hurt'); eq(world.hero.health, 92, '2.5 秒 hp 92');
        eq(world.hero.dotSource, '沼泽喷吐者', 'DoT 期间 dotSource 仍保留'); eq(world.hero.healReduce, 0.5, 'healReduce 仍 0.5');
        tickFor(world, 0.5);
        eq(world.heroHits.length, 3, 't=3s 第 3 次 hurt'); eq(world.heroHits[2], 4, '每次 4'); eq(world.hero.health, 88, '总伤害 12，hp 100→88');
        eq(world.hero.dotSource, '', 'DoT 到期清 dotSource'); eq(world.hero.healReduce, 1, '到期 healReduce 归 1');
        eq(world.hero.dotTimer, 0, 'dotTimer 0'); eq(world.hero.dotAccum, 0, 'dotAccum 0');
        tickFor(world, 1);
        eq(world.heroHits.length, 3, '到期后不再 hurt'); eq(world.hero.dotSource, '', '到期后来源仍空');
    });
    await test('续毒更新来源：沿用/替换 dotSource，余量仍保留；不重复扣血', () => {
        const world = dotHeroWorld();
        applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 0.6, rate: 4 }, { name: '沼泽喷吐者' });
        tickFor(world, 0.5);
        eq(world.heroHits.length, 0, '0.5s 无 hurt'); close(world.hero.dotAccum, 0.5, 1e-6, '余量 0.5'); eq(world.hero.dotSource, '沼泽喷吐者', '来源');
        applyEnemySkillStatus(world, world.hero, { type: 'dot', duration: 0.5, rate: 4 }, { kindName: '骨祭司' });
        eq(world.hero.dotSource, '骨祭司', '续毒更新来源为骨祭司');
        tickFor(world, 0.5);
        eq(world.heroHits.length, 1, '续毒后满 1 秒一次 hurt'); eq(world.heroHits[0], 4, '伤害 4');
        eq(world.hero.dotSource, '', '结束清来源');
    });
}

// =========================================================================
// C. 减速到期清 slowSource（英雄 / 友军）
// =========================================================================
async function runSlowTests() {
    section('C. 减速到期清 slowSource（英雄 updateHeroCombat；友军 tickCombatStatusEffects）');
    await test('英雄减速：slowTimer 1s/来源；updateHeroCombat 1.1s 后 slowTimer=0、slowMul=1、slowSource=""', () => {
        const world = makeCombatHeroWorld();
        applyEnemySkillStatus(world, world.hero, { type: 'slow', duration: 1, amount: 0.4 }, { name: '沼泽喷吐者' });
        eq(world.hero.slowTimer, 1, 'slowTimer=1'); eq(world.hero.slowMul, 0.6, 'slowMul=0.6'); eq(world.hero.slowSource, '沼泽喷吐者', 'slowSource');
        updateHeroCombat(world, {}, BATTLE_CONFIG, 1.1);
        eq(world.hero.slowTimer, 0, '到期 slowTimer=0'); eq(world.hero.slowMul, 1, '到期 slowMul=1'); eq(world.hero.slowSource, '', '到期清 slowSource');
    });
    await test('友军减速：slowTimer 1s/来源；tickCombatStatusEffects 1s 后清 slowSource / slowMul=1', () => {
        const world = dotHeroWorld();
        const ally = makeUnit('ally-slow', 'shield');
        world.allies = [ally];
        applyEnemySkillStatus(world, ally, { type: 'slow', duration: 1, amount: 0.4 }, { kindName: '骨祭司' });
        eq(ally.slowTimer, 1, '友军 slowTimer=1'); eq(ally.slowMul, 0.6, '友军 slowMul=0.6'); eq(ally.slowSource, '骨祭司', '友军 slowSource');
        tickFor(world, 1);
        eq(ally.slowTimer, 0, '友军到期 slowTimer=0'); eq(ally.slowMul, 1, '友军到期 slowMul=1'); eq(ally.slowSource, '', '友军到期清 slowSource');
        eq(ally.hp, 100, '减速不造成伤害');
    });
}

// =========================================================================
// D. 重生 / 驱散清来源
// =========================================================================
async function runResetTests() {
    section('D. 英雄重生清 dotSource/slowSource；回春术驱散清来源');
    await test('英雄死亡重生：dotSource/slowSource/slowMul/dotTimer/slowTimer 全清', () => {
        const world = makeCombatHeroWorld();
        world.hero.dotTimer = 1.2; world.hero.dotRate = 4; world.hero.dotAccum = 0.6; world.hero.dotSource = '沼泽喷吐者'; world.hero.healReduce = 0.5;
        world.hero.slowTimer = 1.2; world.hero.slowMul = 0.6; world.hero.slowSource = '骨祭司';
        applyDamageToHero(world, 99999, BATTLE_CONFIG);
        eq(world.hero.down, true, '先倒地');
        world.hero.respawnRemaining = 0;
        updateHeroCombat(world, {}, BATTLE_CONFIG, 0.1);
        eq(world.hero.down, false, '重生');
        eq(world.hero.dotSource, '', '重生清 dotSource'); eq(world.hero.slowSource, '', '重生清 slowSource');
        eq(world.hero.dotTimer, 0, '重生清 dotTimer'); eq(world.hero.slowTimer, 0, '重生清 slowTimer'); eq(world.hero.slowMul, 1, '重生 slowMul=1'); eq(world.hero.healReduce, 1, '重生 healReduce=1');
    });
    await test('源码：重生/回春术驱散清来源；DoT 到期清 dotSource；减速到期清 slowSource', () => {
        const heroSrc = readSource('src/systems/heroCombat.js');
        const resetAt = heroSrc.indexOf('function resetHeroAtSpawn');
        const resetBlock = heroSrc.slice(resetAt, heroSrc.indexOf('function ', resetAt + 10));
        assert(/hero\.dotSource = ''/.test(resetBlock) && /hero\.slowSource = ''/.test(resetBlock), '重生分支应清 dotSource/slowSource');
        const castAt = heroSrc.indexOf('function castRejuvenation');
        const castBlock = heroSrc.slice(castAt, heroSrc.indexOf('function castIronQuake', castAt));
        assert(/unit\.slowSource = ''/.test(castBlock) && /unit\.dotSource = ''/.test(castBlock), '回春术驱散应清 slowSource/dotSource');
        assert(/hero\.slowSource = ''/.test(heroSrc), '英雄减速到期（advanceTimers）清 slowSource');
        const campSrc = readSource('src/systems/campaign.js') + readSource('src/systems/combatStatusCore.js');
        assert(/target\.dotSource = ''/.test(campSrc), 'DoT 到期清 dotSource');
        assert(/unit\.slowSource = ''/.test(campSrc), '友军/带队官减速到期清 slowSource');
        assert(/if \(unit\.dotSource === undefined\) unit\.dotSource = ''/.test(campSrc) && /if \(unit\.slowSource === undefined\) unit\.slowSource = ''/.test(campSrc), 'ensureCombatStatusFields 默认来源空');
    });
}

// =========================================================================
// E. campaign/random 调用传 enemy
// =========================================================================
async function runCallerTests() {
    section('E. campaign/random 敌人技能调用传 enemy；随机复用同一 applyEnemySkillStatus/tick');
    await test('源码调用点：campaign 传 enemy、random 传 enemy；随机复用共享状态入口', () => {
        const campSrc = readSource('src/systems/campaign.js');
        const rbSrc = readSource('src/systems/randomBattle.js');
        assert(/applyEnemySkillStatus\(world, targetRef, sk, enemy\)/.test(campSrc), 'campaign 敌人技能应传 enemy 作为 source');
        assert(/applyEnemySkillStatus\(world, directTarget, skill, enemy\)/.test(rbSrc), 'random 敌人技能应传 enemy 作为 source');
        assert(/tickCombatStatusEffects\(world, step\)/.test(rbSrc), 'random 复用共享 tick（含来源到期清理）');
        // 所有 applyEnemySkillStatus 调用（除定义/测试外部）都应带第 4 参；本仓库只有这两处调用
        const calls = (campSrc + '\n' + rbSrc).split('\n').filter((line) => /applyEnemySkillStatus\(/.test(line) && !/export function applyEnemySkillStatus/.test(line));
        for (const line of calls) assert(/,\s*(enemy|source)\)/.test(line), 'applyEnemySkillStatus 调用应带来源：' + line.trim());
    });
}

// =========================================================================
// F. HUD 静态
// =========================================================================
async function runHudStaticTests() {
    section('F. HUD：#campaign-hero-status 元素/位置/CSS；renderHeroDebuff 文案/隐藏/调用');
    await test('campaignLayout：HERO_STATUS 元素（role=status hidden）紧跟英雄卡；CSS 样式/隐藏', () => {
        const layout = readSource('src/ui/game/campaignLayout.js');
        assert(/const HERO_STATUS = '<div class="cc-hero-status" id="campaign-hero-status" role="status" hidden><\/div>'/.test(layout), 'HERO_STATUS 元素定义');
        assert(/LEVEL_HUD \+ HERO_STATUS/.test(layout) && /cc-sketch-panel[\s\S]{0,80}VITALS[\s\S]{0,120}CONSUMABLES/.test(layout), 'HERO_STATUS 位于英雄卡/等级节点之后、守备/指挥与消耗品之前');
        const css = readSource('src/ui/game/campaign.css');
        assert(/\.cc-hero-status\s*\{/.test(css), 'CSS 有 .cc-hero-status');
        assert(/\.cc-hero-status\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(css), 'CSS 有 [hidden] 隐藏规则');
        assert(/max-width:\s*280px/.test(css.slice(css.indexOf('.cc-hero-status'))), '状态条 max-width 280');
        assert(/background:\s*rgba\(58,22,20/.test(css.slice(css.indexOf('.cc-hero-status'))), '状态条有高亮底色');
    });
    await test('CampaignUi：#campaign-hero-status 绑定；renderHeroDebuff 文案格式/；分隔/隐藏/标题；战役与随机 HUD 都调用', () => {
        const ui = readSource('src/ui/game/CampaignUi.js');
        assert(/heroStatus:\s*q\('campaign-hero-status'\)/.test(ui), 'CampaignUi 绑定 #campaign-hero-status');
        assert(/renderHeroDebuff\(world\)\s*\{/.test(ui), '有 renderHeroDebuff(world)');
        assert(/const dot = Number\(hero\.dotTimer\) \|\| 0/.test(ui) && /const slow = Number\(hero\.slowTimer\) \|\| 0/.test(ui), '读取 hero.dotTimer/slowTimer');
        assert(/if \(dot > 0\) parts\.push\('中毒 ' \+ dot\.toFixed\(1\) \+ '秒' \+ \(hero\.dotSource \? ' · ' \+ hero\.dotSource : ''\)\)/.test(ui), '中毒文案“中毒 X.X秒 · 来源”（无来源省略）');
        assert(/if \(slow > 0\) parts\.push\('减速 ' \+ slow\.toFixed\(1\) \+ '秒' \+ \(hero\.slowSource \? ' · ' \+ hero\.slowSource : ''\)\)/.test(ui), '减速文案“减速 X.X秒 · 来源”（无来源省略）');
        assert(/parts\.join\('；'\)/.test(ui), '中毒/减速用“；”分隔');
        const debuffAt = ui.indexOf('renderHeroDebuff(world) {');
        const hiddenAt = ui.indexOf('if (!parts.length) {', debuffAt);
        const hiddenBlock = ui.slice(hiddenAt, ui.indexOf('el.hidden = false', hiddenAt));
        assert(hiddenAt > 0 && /el\.hidden = true/.test(hiddenBlock) && /if \(el\.textContent\) el\.textContent = '';/.test(hiddenBlock)
            && /if \(el\.title\) el\.title = '';/.test(hiddenBlock) && /return;/.test(hiddenBlock),
            '无 debuff 隐藏，且清空 textContent 与旧 title（21:34 UI 收尾；避免悬停闪回过期减益）');
        assert(/if \(hero && !hero\.down\)/.test(ui), '英雄倒地不显示');
        assert(/el\.hidden = false/.test(ui), '有 debuff 显示');
        assert(/const title = '当前减益：' \+ text \+ '。英雄被击倒或效果结束时自动消失。'/.test(ui), 'title 说明');
        // 调用点：renderHud / renderRandomHud 各一次
        const hudAt = ui.indexOf('renderHud() {');
        const randomHudAt = ui.indexOf('renderRandomHud(world) {');
        assert(hudAt > 0 && randomHudAt > hudAt, '定位 renderHud / renderRandomHud');
        const hudBody = ui.slice(hudAt, ui.indexOf('\n    }', hudAt));
        const randomBody = ui.slice(randomHudAt, ui.indexOf('\n    }', randomHudAt));
        assert(/this\.renderHeroDebuff\(world\)/.test(hudBody), 'renderHud 调用 renderHeroDebuff');
        assert(/this\.renderHeroDebuff\(world\)/.test(randomBody), 'renderRandomHud 调用 renderHeroDebuff');
        // 短经验不回归（同一 HUD 区域）
        assert(/const mainBlock|const mainText = info\.maxLevel/.test(ui), 'HUD 短经验构造仍在');
        assert(!/距下一级|技能点/.test(ui.slice(ui.indexOf('const mainText = info.maxLevel'), ui.indexOf('set(this.els.levelPill'))), 'HUD 可见 mainText 仍不含距下一级/技能点');
    });
}

await runSourceFieldTests();
await runDotSourceTests();
await runSlowTests();
await runResetTests();
await runCallerTests();
await runHudStaticTests();

printSummary();
process.exit(state.fail > 0 ? 1 : 0);
