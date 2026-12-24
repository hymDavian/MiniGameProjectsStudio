/**
 * Phase 9（D）情境提示 + 分点工事施工/建成态 验证（docs/design/27-context-tips-and-point-build-states.md）。
 *
 * 运行：node tests/self-test-context-tips-9.mjs
 * 覆盖：
 *   A. contextTips 纯逻辑：首局/教程完成条件；点位/市场/雇佣兵/施工四类提示；已读一次；离开范围失效；
 *      不改玩法状态、不占点、不扣资源、不新增存档字段。
 *   B. 首局判定：level 1 未看教程 → onboarding true；跳过教程后本局仍 true；教程已看过/其他关卡 → false。
 *   C. 分点施工读数：pointBuildInfo 暴露 total/remaining；真实推进到建成；暂停/储备不会假装开工。
 *   D. UI 静态：提示卡 DOM/CSS/接线/遮罩不拦截/隐藏条件；施工进度条/局部更新/建成动效；
 *      既有 6 步教程与 point-menu-7 结构不破坏。
 *
 * 不写真实存档（内存 localStorage）；不改产品源码；不运行 build。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'context-tips-9-test';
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
    try { await fn(); state.pass += 1; console.log('  ✓ ' + name); }
    catch (error) {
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

const reg = await import('../src/config/factions/registry.js');
const exp = await import('../src/config/campaignExpansion.js');
const campaign = await import('../src/systems/campaign.js');
const contextTips = await import('../src/systems/contextTips.js');
const { readBattleConfig } = await import('../src/config/ironCrown.js');
const { deriveSceneMap } = await import('../src/world/sceneMap.js');
const { POINT_BUILD_RULES, pointBuildChoice } = await import('../src/config/campaign.js');

const BATTLE_CONFIG = readBattleConfig();
const WL = reg.metaWhitelistOf('iron-crown');
const sceneDoc = JSON.parse(readFileSync(join(ROOT, 'src/partymaker-scenes/borderlands.scene.json'), 'utf8'));
const CAMP_MAP = deriveSceneMap(sceneDoc, { sceneId: sceneDoc.sceneId, sceneRevision: sceneDoc.revision, nodeCount: sceneDoc.nodes.length }, {});
CAMP_MAP.images = {};
const { createCampaignWorld, updateCampaign, skipTutorial } = campaign;

function makeP(tutorialDone) {
    return {
        factionId: 'iron-crown', cleared: [1, 2, 3, 4, 5, 6], hero: 'guard', standby: 'ranger', recruited: [], runs: 0, medals: 0, officerRole: 'guard',
        tutorialDone: tutorialDone === true,
        meta: exp.normalizeMeta({ recruited: [] }, WL),
    };
}
function newWorld(level = 2, tutorialDone = true) {
    return createCampaignWorld(BATTLE_CONFIG, makeP(tutorialDone), level, CAMP_MAP);
}
function quiet(world) {
    world.enemies.length = 0;
    if (world.waves) world.waves = { index: 0, nextAt: Infinity, spawned: 0, cleared: 0, startedAt: null };
    world.neutralCamps = [];
    world.allies = world.allies.filter(unit => unit.kind !== 'worker');
    world.workerCap = 0;
    if (Array.isArray(world.training)) world.training.length = 0;
    if (Array.isArray(world.localRecruit)) world.localRecruit.length = 0;
    return world;
}
function readyWorld() {
    const w = quiet(newWorld(2));
    w.onboarding = true;
    w.tutorial.done = true;
    w.tutorial.step = campaign.TUTORIAL_STEPS.length;
    return w;
}
function ownNear(world, kind) {
    const item = world.structures.find(entry => entry.kind === kind);
    assert(item, 'world 缺少 ' + kind);
    item.team = 'player';
    world.hero.x = item.x + 16;
    world.hero.y = item.y + 16;
    return item;
}
function moveHero(world, x, y) { world.hero.x = x; world.hero.y = y; }
function run(world, seconds, dt = 0.1) {
    world.elapsed = Math.max(100, world.elapsed || 0);
    world.ai.timer = 0;
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) updateCampaign(world, BATTLE_CONFIG, dt);
}

// =========================================================================
// A. contextTips 纯逻辑
// =========================================================================
async function runTipCoreTests() {
    section('A. contextTips：首局条件/四类提示/已读一次/失效/不改玩法');
    await test('A1 onboardingActive：战役+首局+教程已完成+未结算+英雄未倒地；否则 null', () => {
        const w = readyWorld();
        eq(contextTips.onboardingActive(w), true, '首局教程完成后可提示');
        w.tutorial.done = false;
        eq(contextTips.onboardingActive(w), false, '教程未完成不提示');
        w.tutorial.done = true;
        w.onboarding = false;
        eq(contextTips.onboardingActive(w), false, '非首局不提示');
        w.onboarding = true;
        w.outcome = 'victory';
        eq(contextTips.onboardingActive(w), false, '已结算不提示');
        w.outcome = null;
        w.hero.down = true;
        eq(contextTips.onboardingActive(w), false, '英雄倒地不提示');
        w.hero.down = false;
        w.mode = 'random';
        eq(contextTips.onboardingActive(w), false, '随机战场不提示');
    });
    await test('A2 分点工事提示：靠近已占矿点/林场/关隘才出现；教程未完成、未首局、未占、离得远都不出现', () => {
        const w = readyWorld();
        const point = ownNear(w, 'lumberCamp');
        let tip = contextTips.pickContextTip(w);
        assert(tip && tip.id === 'point', '应返回分点提示');
        eq(tip.kind, 'lumberCamp', 'tip.kind 为当前分点');
        eq(tip.images.length, 3, '三张工事图');
        assert(tip.images.every(src => /point-(tower|barracks|barricade)\.webp$/.test(src)), '素材路径');
        assert(/工事/.test(tip.title) && /交互/.test(tip.text), '标题/文案');
        // 未占：不提示
        point.team = 'neutral';
        eq(contextTips.pickContextTip(w), null, '未占领不提示');
        point.team = 'player';
        moveHero(w, 0, 0);
        eq(contextTips.pickContextTip(w), null, '离得远不提示');
        moveHero(w, point.x + 16, point.y + 16);
        w.tutorial.done = false;
        eq(contextTips.pickContextTip(w), null, '教程中不提示');
        w.tutorial.done = true;
        w.onboarding = false;
        eq(contextTips.pickContextTip(w), null, '非首局不提示');
    });
    await test('A3 市场/雇佣兵提示各自独立，一次只提示一条；已读后不再重复；离开范围/打开点位条失效', () => {
        const w = readyWorld();
        const market = ownNear(w, 'market');
        let tip = contextTips.pickContextTip(w);
        assert(tip && tip.id === 'market', '先提示市场');
        assert(/市场/.test(tip.title) && /交互/.test(tip.text), '市场文案');
        contextTips.markContextTipSeen(w, tip.id);
        eq(contextTips.pickContextTip(w), null, '市场已读后不再提示（近旁没有别的未读点）');
        const camp = ownNear(w, 'mercenaryCamp');
        tip = contextTips.pickContextTip(w);
        assert(tip && tip.id === 'mercenary', '再提示雇佣兵营地');
        eq(tip.images[0], 'characters/tgx/buildings/barracks.webp', '雇佣兵图');
        assert(contextTips.contextTipStillValid(w, tip), '仍在范围内有效');
        eq(contextTips.contextTipStillValid(w, tip, { menuOpen: true }), false, '打开点位条后失效');
        moveHero(w, 0, 0);
        eq(contextTips.contextTipStillValid(w, tip), false, '离开范围后失效');
        moveHero(w, camp.x + 16, camp.y + 16);
        eq(contextTips.contextTipStillValid(w, tip), true, '回到范围仍有效');
    });
    await test('A4 施工提示：有在建分点工事且前三类已读才出现；带施工图/工期；建成/移除后失效；不占点/不扣资源', () => {
        const w = readyWorld();
        // 先把近旁可能出现的点都标已读，但不靠近任何点。
        moveHero(w, 0, 0);
        contextTips.markContextTipSeen(w, 'point');
        contextTips.markContextTipSeen(w, 'market');
        contextTips.markContextTipSeen(w, 'mercenary');
        eq(contextTips.pickContextTip(w), null, '没有在建时无提示');
        w.develop.projects.push({ kind: 'pointbuild', id: 'pointbuild-lumberCamp-tower', postKind: 'lumberCamp', choice: 'tower', remaining: 12, total: 15, name: '林场箭塔', lane: 'keep-0' });
        const before = JSON.stringify({ resources: w.resources, point: w.structures.map(s => [s.id, s.team]), allies: w.allies.length });
        let tip = contextTips.pickContextTip(w);
        assert(tip && tip.id === 'pointBuild', '应返回施工提示');
        assert(/施工/.test(tip.title) && /15|工事卡/.test(tip.text) || /工事卡/.test(tip.text), '施工文案');
        eq(tip.images[0], 'characters/tgx/buildings/point-tower.webp', '施工图取当前工事');
        eq(tip.choice, 'tower', 'tip.choice');
        assert(contextTips.contextTipStillValid(w, tip), '在建时有效');
        contextTips.markContextTipSeen(w, 'pointBuild');
        eq(contextTips.pickContextTip(w), null, '施工提示也只一次');
        const after = JSON.stringify({ resources: w.resources, point: w.structures.map(s => [s.id, s.team]), allies: w.allies.length });
        eq(after, before, '提示逻辑不占点/不扣资源/不改单位');
        w.develop.projects.length = 0;
        eq(contextTips.contextTipStillValid(w, tip), false, '工程移除后提示失效');
        eq(w.structures.find(s => s.kind === 'lumberCamp').team, 'neutral', '分点没有被提示占下');
    });
    await test('A5 不新增存档字段：contextTips 只用 world.onboarding/world.contextTips；不 import save/progress；onboarding 来自 tutorialDone', () => {
        const src = readSource('src/systems/contextTips.js');
        assert(!/saveJson|loadJson|progressService|progress\.js|progress\.tutorialDone/.test(src), 'contextTips 不读写存档/不自己读进度');
        assert(/world\.onboarding/.test(src) && /contextTips/.test(src), '只用局内字段');
        const progressService = readSource('src/systems/progressService.js');
        assert(!/contextTips|onboarding|contextTip/.test(progressService), 'progressService 无新字段');
        const campaignSrc = readSource('src/systems/campaign.js');
        assert(/world\.onboarding = level\.id === 1 && !tutorialSeen;/.test(campaignSrc), 'onboarding 由既有 tutorialDone 推导');
        assert(/world\.contextTips = \{ seen: \[\] \};/.test(campaignSrc), 'contextTips 开局清空');
    });
}

// =========================================================================
// B. 首局判定
// =========================================================================
async function runOnboardingTests() {
    section('B. 首局判定：只第一关未看教程的首局');
    await test('B1 level 1 未看教程：onboarding true、tutorial 未完成；跳过教程后本局仍 true；教程已看过/其他关卡 false', () => {
        const fresh = newWorld(1, false);
        eq(fresh.onboarding, true, '第一关未看教程 → 首局');
        eq(fresh.tutorial.done, false, '教程未完成');
        skipTutorial(fresh);
        eq(fresh.tutorial.done, true, '跳过教程');
        eq(fresh.onboarding, true, '跳过教程后本局仍是首局（后续可出情境提示）');
        const seen = newWorld(1, true);
        eq(seen.onboarding, false, '教程已看过 → 非首局');
        eq(seen.tutorial.done, true, '教程直接完成');
        const later = newWorld(2, false);
        eq(later.onboarding, false, '第二关 → 非首局');
        eq(later.tutorial.done, true, '第二关无引导');
    });
}

// =========================================================================
// C. 分点施工读数/真实计时
// =========================================================================
async function runBuildTests() {
    section('C. 分点施工：pointBuildInfo total/remaining + 真实推进到建成');
    await test('C1 施工读数暴露 total/remaining，真实推进约 15s 建成；暂停/储备不会假装开工', () => {
        const w = quiet(newWorld(2));
        const point = w.structures.find(item => item.kind === 'lumberCamp');
        assert(point, 'level 2 应有林场');
        point.team = 'player';
        w.develop.keepLevel = 2;
        w.develop.pointBuilds = { lumberCamp: { choice: 'tower', done: false, at: 0 } };
        w.resources = { gold: 999, wood: 999, stone: 999, food: 999 };
        run(w, 3);
        let part = w.pointBuildInfo.parts.lumberCamp;
        assert(part.building, '应已开工，实际：' + part.text);
        eq(part.total, pointBuildChoice('tower').seconds, 'total=15');
        assert(part.remaining > 0 && part.remaining <= 15, 'remaining 在 0..15');
        run(w, 16);
        part = w.pointBuildInfo.parts.lumberCamp;
        assert(part.done, '真实推进后建成');
        assert(!part.building, '建成后不再 building');
        // 预置在建工程后暂停：已付款工程应继续，读数 remaining 递减、最终完成。
        const pass = w.structures.find(item => item.kind === 'pass');
        if (pass) {
            pass.team = 'player';
            w.develop.pointBuilds.pass = { choice: 'tower', done: false, at: 0 };
            w.develop.projects.push({ kind: 'pointbuild', id: 'pointbuild-pass-tower', postKind: 'pass', choice: 'tower', name: '关隘箭塔', lane: 'keep-0', cost: { gold: 25, wood: 60, stone: 25 }, seconds: 15, remaining: 1, total: 15 });
            w.reserve.paused = true;
            run(w, 2);
            const paused = w.pointBuildInfo.parts.pass;
            assert(paused.done, '暂停中已付款施工应完成');
        }
    });
}

// =========================================================================
// D. UI 静态
// =========================================================================
async function runUiTests() {
    section('D. UI/结构：提示卡、施工进度条、局部更新、既有教程/点位结构');
    const layout = readSource('src/ui/game/campaignLayout.js');
    const ui = readSource('src/ui/game/CampaignUi.js');
    const css = readSource('src/ui/game/campaign.css');
    const campaignSrc = readSource('src/systems/campaign.js');
    const contract = readSource('src/self-test/projectSelfTestContract.js');
    await test('D1 提示卡 DOM：ID/标题/正文/图像/关闭；不遮罩不拦截；位置在反馈上方; contract 目标', () => {
        assert(/id="campaign-context-tip"/.test(layout), 'context tip 容器');
        assert(/id="campaign-context-art"/.test(layout) && /id="campaign-context-title"/.test(layout) && /id="campaign-context-text"/.test(layout) && /id="campaign-context-close"/.test(layout), '提示卡子元素');
        assert(/class="cc-context-tip"/.test(layout), '类名');
        assert(!/cc-context-tip[\s\S]{0,200}cc-guide-mask/.test(layout), '不套引导遮罩');
        assert(/\.cc-context-tip \{[\s\S]{0,300}position: fixed; left: 50%; bottom: 150px;/.test(css), '固定底部、反馈上方');
        assert(/pointer-events: auto/.test(css.slice(css.indexOf('.cc-context-tip'), css.indexOf('.cc-context-tip') + 500)), '自身可点');
        assert(/campaign\.context_tip/.test(contract) && /campaign\.context_tip_close/.test(contract), 'contract 目标');
    });
    await test('D2 接线/隐藏条件：import pick/mark/stillValid；renderContextTip 在 renderHud；教程/抽屉/点位条/金库/大厅/结算/暂停隐藏；不写新存档', () => {
        assert(/pickContextTip, markContextTipSeen, contextTipStillValid/.test(ui), 'import 3 个函数');
        assert(/this\.renderContextTip\(world, state\)/.test(ui), 'renderHud 调用');
        assert(/renderContextTip\(world, state\) \{[\s\S]{0,900}this\.hallOpen \|\| Boolean\(this\.hudTab\)[\s\S]{0,220}this\.vaultOpen \|\| resultOpen \|\| menuOpen/.test(ui), '隐藏条件覆盖大厅/抽屉/金库/结算/点位条');
        assert(/world\.tutorial\.done/.test(readSource('src/systems/contextTips.js')), '教程完成门槛在 core');
        assert(/state !== 'playing'/.test(ui), '非 playing 隐藏');
        assert(/this\.hideContextTip\(\)/.test(ui) && /this\.openDrawer/.test(ui), '打开抽屉时主动收起');
        assert(/contextTip/.test(ui) && !/saveJson|loadJson/.test(ui.slice(ui.indexOf('showContextTip'), ui.indexOf('showContextTip') + 2500)), '提示 UI 不读写存档');
        assert(/TUTORIAL_STEPS = \[[\s\S]{0,800}id: 'fight'/.test(campaignSrc), '6 步教程保持');
    });
    await test('D3 施工进度：pointBuildInfo 含 total；卡有进度条；pointLive 局部更新秒数/宽度；pointKey 不含秒避免重建', () => {
        assert(/total: building \? building\.total \|\| 0 : 0/.test(campaignSrc), 'pointBuildInfo 暴露 total');
        assert(/let buildLeft = 0, buildTotal = 0;/.test(ui) && /const buildPercent =/.test(ui), 'UI 计算剩余/总工期/百分比');
        assert(/data-point-build-bar/.test(ui) && /cc-point-build-bar/.test(css), '进度条 DOM/CSS');
        assert(/buildState: box\.querySelector\('\.cc-point-build-card\.is-selected small'\)/.test(ui), '选中卡秒数元素');
        assert(/buildBar: box\.querySelector\('\[data-point-build-bar\] > i'\)/.test(ui), '进度条元素');
        assert(/putText\(live\.buildState, '施工中 ' \+ Math\.max\(0, Math\.ceil\(buildLeft\)\) \+ '秒'\)/.test(ui), '局部更新秒数');
        assert(/live\.buildBar\.style\.width = buildPercent \+ '%'/.test(ui), '局部更新宽度');
        const pointBlock = ui.slice(ui.indexOf('const key = world.mode'), ui.indexOf('if (this.pointKey !== key)'));
        assert(!/buildLeft|remaining|buildPercent/.test(pointBlock), 'pointKey 不纳入每秒剩余秒');
        assert(/is-done \{ animation: cc-build-done/.test(css), '建成动效');
        assert(/施工中/.test(ui) && /已建成/.test(ui), '状态文案');
    });
    await test('D4 不新增存档/不改引导：progressService 不出现 onboarding/contextTips；contextTips 不读写存档；教程仍 6 步；分点旧测试结构保留', () => {
        const progressService = readSource('src/systems/progressService.js');
        assert(!/contextTips|onboarding|contextTipIds|tipsSeen/.test(progressService), 'progressService 无新字段');
        assert(/onboarding/.test(campaignSrc) && /contextTips/.test(campaignSrc), 'onboarding/contextTips 仅局内 world');
        assert(/id="cc-point-menu"/.test(layout) && /cc-point-build-bar/.test(ui), '分点菜单结构保留');
        assert(/TUTORIAL_STEPS/.test(campaignSrc) && /GUIDE_VIEW/.test(ui), '教程/引导仍在');
        assert(!/saveJson|loadJson/.test(readSource('src/systems/contextTips.js')), 'contextTips 不写存档');
    });
}

await runTipCoreTests();
await runOnboardingTests();
await runBuildTests();
await runUiTests();
printSummary();
process.exit(state.fail ? 1 : 0);
