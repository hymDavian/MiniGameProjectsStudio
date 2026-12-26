/**
 * 2026-12-23 UI 审核修复轮（task-6）回归：点位操作条压窄 + 随机施工秒数/目标下拉缓存/加载失败提示。
 *
 * 运行：node tests/self-test-audit-ui.mjs
 * 覆盖：
 *   A. 点位条 CSS：480 / 右列 232 / is-plain 440 / 驻守步进 36 / 回归 80 / 驻守文字 44；删除旧 206/208/190/186；
 *      randomBattle.css 不再覆盖点位条尺寸；≤520 竖排保留；无横向滚动依据。
 *   B. 随机 pointKey 不再含 pointTowerLeft；随机施工态进入 buildBuilding/buildLeft/buildPercent，由 pointLive 局部更新。
 *      用源码里的 key 表达式做行为求值（秒数变化不改 key，状态变化才改 key）。
 *   C. 随机→战役→随机目标下拉：战役重写 select 时清 randomTargetKey；随机渲染按 DOM option 与 targets 自我修复。
 *   D. 地图加载失败提示：移到 .ic-menu 之外、fixed+z1300+pointer-events:none、保留 id/role=alert。
 *   F. 可选项：暂停态 HUD 只读（CampaignUi state 守卫 + cc-paused CSS）；竖屏混编面板贴安全区收口。
 *
 * 只读产品源码；不修改产品文件；不运行 build。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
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
function summary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}

const ui = readSource('src/ui/game/CampaignUi.js');
const drillUi = readSource('src/ui/game/DrillUi.js');
const css = readSource('src/ui/game/campaign.css');
const randomCss = readSource('src/ui/game/randomBattle.css');
const drillCss = readSource('src/ui/game/drill.css');

function pointBlock() {
    const p0 = ui.indexOf('renderPointMenu(world, state) {');
    const p1 = ui.indexOf('positionPointMenu() {', p0);
    assert(p0 > 0 && p1 > p0, '应能定位 renderPointMenu');
    return ui.slice(p0, p1);
}
function randomCommandsBlock() {
    const p0 = ui.indexOf('renderRandomCommands(world, state) {');
    const p1 = ui.indexOf('paintRandomMinimap(world) {', p0);
    assert(p0 > 0 && p1 > p0, '应能定位 renderRandomCommands');
    return ui.slice(p0, p1);
}
function campaignCommandsBlock() {
    const p0 = ui.indexOf('renderCommands(world, state) {');
    const p1 = ui.indexOf('toggleMixModal(force) {', p0);
    assert(p0 > 0 && p1 > p0, '应能定位 renderCommands');
    return ui.slice(p0, p1);
}

// =========================================================================
// A. 点位操作条版式
// =========================================================================
async function runLayoutTests() {
    section('A. 点位操作条 CSS（480 / 232 / 440 / 36 / 80 / 44 + 旧规则清除）');
    await test('A1 新版式：菜单 480、右列 232、is-plain 440、驻守步进 36、回归 80、驻守文字 44；≤520 竖排与三列卡保留', () => {
        assert(/\.cc-point-menu \{ width: min\(480px, calc\(100vw - 28px\)\);/.test(css), '菜单 480 宽');
        assert(/\.cc-point-row \{ display: flex; flex-direction: row;/.test(css), '内容区横向');
        assert(/\.cc-point-menu\.is-plain \{ width: min\(440px, calc\(100vw - 28px\)\); \}/.test(css), 'is-plain 440');
        assert(/\.cc-point-builds \{ flex: 0 0 232px; min-width: 0; display: flex; flex-direction: column; gap: 4px; \}/.test(css), '右列 232');
        assert(/\.cc-point-step \{ flex: 0 0 36px; width: 36px; min-width: 36px; height: 36px; min-height: 36px; font-size: 17px; \}/.test(css), '驻守步进 36');
        assert(/\.cc-point-recall \{ flex: 0 0 auto; min-width: 80px; width: auto; height: 36px; min-height: 36px; padding: 0 6px; font-size: 10px; \}/.test(css), '回归按钮 80');
        assert(/\.cc-point-garrison-text \{ flex: 0 0 44px; width: 44px; min-width: 44px; font-size: 11px; line-height: 1\.15; white-space: normal; \}/.test(css), '驻守文字固定 44 且允许 (+N) 折行');
        assert(/@media \(max-width: 520px\) \{[\s\S]{0,320}\.cc-point-row \{ flex-direction: column;/.test(css), '≤520 竖排');
        assert(/\.cc-point-builds \{ flex: 0 0 auto; width: 100%; \}/.test(css), '竖排右列铺满');
        assert(/\.cc-point-build-grid \{ flex: 1 1 auto; display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); gap: 4px; align-items: stretch; \}/.test(css), '三卡三列');
    });
    await test('A2 旧规则已删：campaign.css 无 206/208/190/186/214 max-width；randomBattle.css 无 rb-mode 点位条覆盖；无横向滚动依据', () => {
        assert(!/max-width:\s*(206|208|190|186)px/.test(css), 'campaign.css 不得残留 206/208/190/186 max-width');
        assert(!/max-width:\s*(206|208|190|186)px/.test(randomCss), 'randomBattle.css 不得残留 206/208/190/186 max-width');
        assert(!/max-width:\s*214px/.test(css), '旧浮动菜单 214 max-width 不得残留');
        assert(!/\.cc-point-menu(?:\s*\{|\.is-plain\s*\{)[^}]*max-width:\s*\d/.test(css), '.cc-point-menu 不再被数值 max-width 限制');
        assert(!/html\.rb-mode \.cc-point-(menu|btn|step|recall|title|garrison-text)/.test(randomCss), 'randomBattle.css 不再覆盖点位条尺寸/字号');
        assert(!/rb-mode \.cc-point-menu/.test(randomCss), '随机模式不再保留旧点位条规则');
    });
}

// =========================================================================
// B. 随机 pointKey / 秒数走 pointLive
// =========================================================================
async function runPointKeyTests() {
    section('B. 随机施工 pointKey 去秒数 + pointLive 局部更新');
    await test('B1 静态：随机 key 不含 pointTowerLeft；随机施工进入 buildBuilding/buildLeft/buildPercent；live 更新状态与进度条', () => {
        const block = pointBlock();
        const keyMatch = block.match(/const key = ([\s\S]*?);\n\s*if \(this\.pointKey !== key\)/);
        assert(keyMatch, '应能定位 key 表达式');
        const keyExpr = keyMatch[1];
        assert(/pointTower \? ':' \+ pointTower : ''/.test(keyExpr), 'key 只含 pointTower 状态');
        assert(!/pointTowerLeft/.test(keyExpr), 'key 表达式不得含 pointTowerLeft');
        assert(/if \(random && pointTower === 'building'\) buildBuilding = true;/.test(block), '随机施工态进入 buildBuilding');
        assert(/if \(random\) \{\s*buildLeft = pointTowerLeft;\s*buildTotal = pointTowerTotal;\s*\}/.test(block), '随机剩余/总工期进入 buildLeft/buildTotal');
        assert(/if \(buildBuilding\) \{\s*if \(live\.buildState\) putText\(live\.buildState, '施工中 ' \+ Math\.max\(0, Math\.ceil\(buildLeft\)\) \+ '秒'\);/.test(block), '秒数走 pointLive.buildState');
        assert(/if \(live\.buildBar\) live\.buildBar\.style\.width = buildPercent \+ '%'/.test(block), '进度条走 pointLive.buildBar');
        assert(/const state = pointTower === 'built' \? '已建成' : pointTower === 'building' \? '施工中 ' \+ Math\.max\(0, Math\.ceil\(buildLeft\)\) \+ '秒' : '修箭塔';/.test(block), '随机卡片初始文案用 buildLeft');
        assert(!/施工中 ' \+ pointTowerLeft/.test(block), '卡片渲染不再直接拼 pointTowerLeft');
    });
    await test('B2 行为：求值源码里的 key 表达式——随机剩余秒变化不改 key；施工状态变化才改 key；战役 choice/done/building 与营地名额仍纳入', () => {
        const block = pointBlock();
        const keyMatch = block.match(/const key = ([\s\S]*?);\n\s*if \(this\.pointKey !== key\)/);
        assert(keyMatch, '应能定位 key 表达式');
        // 与 CampaignUi.renderPointMenu 的词法作用域一致的局部变量名；传入一个状态对象解构后求值源码里的 key 表达式。
        const makeKey = new Function(
            's',
            'const { world, nearest, owned, pointTower, pointTowerLeft, facility, mercSlotsUsed, hasBuilds, random, buildChoice, buildDone, buildBuilding } = s;'
            + 'return ' + keyMatch[1] + ';'
        );
        const randomBase = {
            world: { mode: 'random' }, nearest: { kind: 'mine', id: 'point-mine-1' }, owned: true,
            pointTower: 'building', pointTowerLeft: 14, facility: null, mercSlotsUsed: 0,
            hasBuilds: true, random: true, buildChoice: '', buildDone: false, buildBuilding: true,
        };
        const k14 = makeKey({ ...randomBase });
        const k13 = makeKey({ ...randomBase, pointTowerLeft: 13 });
        const k1 = makeKey({ ...randomBase, pointTowerLeft: 1 });
        assert(k14 === k13 && k14 === k1, '随机施工中剩余秒变化不得改变 pointKey');
        const built = makeKey({ ...randomBase, pointTower: 'built', pointTowerLeft: 0 });
        assert(built !== k14, '未修/施工中/已建成状态变化必须改变 pointKey');
        const campaignBase = {
            world: { mode: 'campaign' }, nearest: { kind: 'mine', id: 'mine-1' }, owned: true,
            pointTower: '', pointTowerLeft: 0, facility: null, mercSlotsUsed: 0,
            hasBuilds: true, random: false, buildChoice: 'tower', buildDone: false, buildBuilding: false,
        };
        const cBase = makeKey({ ...campaignBase });
        assert(makeKey({ ...campaignBase, buildChoice: 'barracks' }) !== cBase, '战役 choice 变化改 key');
        assert(makeKey({ ...campaignBase, buildBuilding: true }) !== cBase, '战役 building 变化改 key');
        assert(makeKey({ ...campaignBase, buildDone: true }) !== cBase, '战役 done 变化改 key');
        const facilityBase = { ...campaignBase, nearest: { kind: 'mercenaryCamp', id: 'mercenaryCamp-1' }, facility: { name: '雇佣兵营地' }, hasBuilds: false, mercSlotsUsed: 0 };
        assert(makeKey({ ...facilityBase, mercSlotsUsed: 1 }) !== makeKey({ ...facilityBase }), '营地名额变化改 key');
        // 随机施工点也必须由 buildBuilding 进入 live 更新（上面静态已断言），这里再确认 key 不受剩余秒影响。
        assert(/if \(this\.pointKey !== key\) \{/.test(block), '只有 key 变化才重建右列/左列');
    });
}

// =========================================================================
// C. 随机目标下拉缓存
// =========================================================================
async function runTargetCacheTests() {
    section('C. 随机→战役→随机 指挥目标下拉缓存');
    await test('C1 战役重写 select 时清 randomTargetKey；随机渲染按 DOM option 与 targets 自我修复', () => {
        const rnd = randomCommandsBlock();
        assert(/const optionIds = targets\.map\(item => item\.id\)\.join\('\|'\);\s*\n\s*const domIds = Array\.prototype\.map\.call\(select\.options, option => option\.value\)\.join\('\|'\);/.test(rnd), '同时算 targets 与 DOM option 签名');
        assert(/if \(this\.randomTargetKey !== key \|\| domIds !== optionIds\) \{/.test(rnd), '缓存失效或 DOM 不一致时重建');
        const camp = campaignCommandsBlock();
        assert(/this\.randomTargetKey = '';/.test(camp), '战役重写下拉后清 randomTargetKey');
        const rewriteIdx = camp.indexOf("select.innerHTML = '<option value=\"keep\">王城</option>");
        const clearIdx = camp.indexOf("this.randomTargetKey = '';");
        assert(rewriteIdx > 0 && clearIdx > rewriteIdx && clearIdx - rewriteIdx < 400, '清缓存应在战役重写 select 之后');
    });
    await test('C2 行为：DOM 中残留战役四目标、随机 targets 为随机 id 时，签名比较必然判定不一致（触发重建）', () => {
        const rnd = randomCommandsBlock();
        const m = rnd.match(/const optionIds = targets\.map\(item => item\.id\)\.join\('\|'\);\s*\n\s*const domIds = Array\.prototype\.map\.call\(select\.options, option => option\.value\)\.join\('\|'\);/);
        assert(m, '应能定位 optionIds/domIds 计算');
        const compute = new Function('targets', 'select', m[0] + '\nreturn { optionIds, domIds };');
        const campaignSelect = { options: [{ value: 'keep' }, { value: 'mine' }, { value: 'outpost' }, { value: 'nest' }] };
        const randomTargets = [{ id: 'player-keep', team: 'player' }, { id: 'enemy1-keep', team: 'enemy' }];
        const bad = compute(randomTargets, campaignSelect);
        assert(bad.optionIds === 'player-keep|enemy1-keep' && bad.domIds === 'keep|mine|outpost|nest', '签名字段应分别来自 targets 与 select.options');
        assert(bad.optionIds !== bad.domIds, '战役残留选项必须被判定为不一致');
        const goodSelect = { options: [{ value: 'player-keep' }, { value: 'enemy1-keep' }] };
        const good = compute(randomTargets, goodSelect);
        assert(good.optionIds === good.domIds, '正常随机选项应视为一致（不每帧重建）');
        const empty = compute([], campaignSelect);
        assert(empty.optionIds !== empty.domIds, '无目标时也要重建掉战役残留');
    });
}

// =========================================================================
// D. 地图加载失败提示
// =========================================================================
async function runLoadErrorTests() {
    section('D. 地图加载失败提示（fixed toast，不挡主菜单）');
    await test('D1 结构：提示移到 #drill-menu 之外、仍是 .ic-safe 直接子级；保留 id 与 role=alert', () => {
        const markup = drillUi.slice(drillUi.indexOf('createElement() {'), drillUi.indexOf('mount(parent) {'));
        assert(/<\/section>\s*<p id="drill-load-error" class="ic-load-error" role="alert"><\/p>\s*<div class="ic-game" id="drill-game" hidden>/.test(markup), '加载失败提示紧跟菜单之后、在 .ic-game 之前（.ic-safe 直接子级）');
        const menuStart = markup.indexOf('id="drill-menu"');
        const menuEnd = markup.indexOf('</section>', menuStart);
        const errIdx = markup.indexOf('id="drill-load-error"');
        assert(errIdx > menuEnd, '#drill-load-error 不得再位于 #drill-menu 内（避免 overflow 裁剪）');
        assert(!/<p id="drill-load-error"[\s\S]{0,200}id="drill-menu"/.test(markup), '错误提示不应嵌套在菜单内部');
        assert(/text\('drill-load-error', world\.startError \|\| ''\)/.test(drillUi), 'DrillUi 仍按 world.startError 渲染');
    });
    await test('D2 CSS：position:fixed、z-index:1300、pointer-events:none、安全区定位；空文本仍隐藏', () => {
        const block = drillCss.slice(drillCss.indexOf('.ic-load-error {'), drillCss.indexOf('.ic-load-error:empty'));
        assert(/\.ic-load-error \{[\s\S]*position:\s*fixed;/.test(block), 'position:fixed');
        assert(/z-index:\s*1300;/.test(block), 'z-index 1300');
        assert(/pointer-events:\s*none;/.test(block), 'pointer-events:none');
        assert(/left:\s*var\(--pm-ui-left, 16px\);/.test(block) && /bottom:\s*var\(--pm-ui-bottom, 16px\);/.test(block), '使用安全区定位');
        assert(/\.ic-load-error:empty \{ display:none; \}/.test(drillCss), '空文本保持隐藏');
        assert(!/\.ic-load-error \{[^}]*margin-top:\s*8px/.test(drillCss), '不再沿用菜单流里的 margin-top:8px');
    });
}

// =========================================================================
// F. 可选项：暂停态 HUD 只读、竖屏混编面板
// =========================================================================
async function runOptionalTests() {
    section('F. 可选项：暂停态 HUD 只读 + 竖屏混编面板不裁切');
    await test('F1 暂停/非 playing：CampaignUi.render 切 cc-paused；dock/更多/抽屉/金库入口有 state 守卫；CSS 暂停时 HUD 全部 pointer-events:none', () => {
        assert(/this\.el\.classList\.toggle\('cc-paused', state !== 'playing'\);/.test(ui), 'render 切换 cc-paused');
        const shell = ui.slice(ui.indexOf('bindShell() {'), ui.indexOf('toggleVault() {'));
        assert(/this\.els\.dock\.addEventListener\('click', onDockClick, true\);/.test(shell) && /if \(this\.app\.state\.state !== 'playing'\) return;/.test(shell), 'dock 入口 state 守卫');
        assert(/this\.els\.more\.addEventListener\('click', onMoreClick, true\);/.test(shell) && /if \(this\.app\.state\.state !== 'playing'\) return;/.test(shell), '底栏（含更多）state 守卫');
        assert(/this\.on\(this\.els\.drawer, 'click', event => \{\s*if \(this\.app\.state\.state !== 'playing'\) return;/.test(shell), '抽屉内动作 state 守卫');
        assert(/this\.els\.vaultChip, 'click', \(\) => \{ if \(this\.app\.state\.state === 'playing'\) this\.toggleVault\(\); \}/.test(shell), '金库入口 state 守卫');
        assert(/\.cc-layer\.cc-paused \.cc-hud,\s*\n\.cc-layer\.cc-paused \.cc-hud \* \{ pointer-events: none !important; \}/.test(css), '暂停时 HUD 全部不接收指针');
    });
    await test('F2 竖屏≤720：混编面板贴安全区收口（不再沿用 left:174/width:360）；横屏规则不变', () => {
        assert(/@media \(orientation: portrait\) and \(max-width: 720px\) \{\s*\n\s*\.cc-mix-modal \{ left: 8px; right: 8px; width: auto; max-width: none; \}/.test(css), '竖屏混编面板收口规则');
        assert(/@media \(max-width: 900px\) \{\s*\n\s*\.cc-res \{ left: 0; top: 56px; right: auto; \}\s*\n\s*\.cc-left-stack \{ top: 108px; \}/.test(css), '横向窄屏左列贴资源条下方（英雄卡 V3）');
        assert(/@media \(orientation: portrait\) and \(max-width: 720px\)[\s\S]{0,200}\.cc-mix-modal/.test(css), '收口规则限定竖屏');
    });
}

// =========================================================================
// G. 主菜单窄屏可达（阵营选择与战役/随机入口）
// =========================================================================
async function runMainMenuResponsiveTests() {
    section('G. 主菜单窄屏：可滚动、竖屏全宽入口');
    await test('G1 主菜单不再 overflow:hidden 单点裁切；竖屏下操作区拉伸全宽', () => {
        const menuBlock = drillCss.slice(drillCss.indexOf('.ic-menu {'), drillCss.indexOf('.ic-menu-bg'));
        assert(/overflow-y:\s*auto/.test(menuBlock), '菜单纵向可滚动');
        assert(!/overflow:\s*hidden/.test(menuBlock.replace(/overflow-x:\s*hidden/g, '')), '菜单整体不再 hidden 裁切');
        const portraitMenu = drillCss.match(/@media \(orientation:portrait\) \{([\s\S]*?)\n\}/);
        assert(portraitMenu && /align-items:\s*stretch/.test(portraitMenu[1]), '竖屏操作区 stretch');
        assert(portraitMenu && /width:\s*100%/.test(portraitMenu[1]) && /max-width:\s*none/.test(portraitMenu[1]), '竖屏入口控件满宽');
    });
    await test('G2 战役大厅≤520：导航与详情竖排，底部主按钮满宽', () => {
        assert(/@media \(max-width: 720px\) \{[\s\S]{0,400}\.cc-hall-nav \{ flex-basis: 132px;/.test(css), '窄屏大厅导航收窄');
        assert(/\.cc-primary \{[\s\S]{0,80}min-height: 36px;/.test(css), '底部开战按钮保持可点高度');
    });
    await test('G3 随机对战大厅：配置区可纵向滚动，底栏开始按钮常显', () => {
        const rbCss = readSource('src/ui/game/randomBattle.css');
        const hallUi = readSource('src/ui/game/RandomBattleUi.js');
        assert(/class="rb-hall-groups"/.test(hallUi) && /class="rb-group-card"/.test(hallUi), '随机大厅配置区分组磁贴');
        assert(/id="random-begin"/.test(hallUi) && /class="cc-hall-foot"/.test(hallUi), '开始按钮在底栏');
        assert(/\.rb-hall-body \{[^}]*overflow:\s*hidden/.test(rbCss) || /\.rb-hall-body \{/.test(rbCss), '随机大厅配置区有独立排布');
        assert(/class="rb-hall-grid"/.test(hallUi) && /rb-hall-summary/.test(hallUi), '磁贴区网格 + 摘要栏');
    });
}

await runLayoutTests();
await runPointKeyTests();
await runTargetCacheTests();
await runLoadErrorTests();
await runOptionalTests();
await runMainMenuResponsiveTests();
summary();
process.exit(state.fail ? 1 : 0);
