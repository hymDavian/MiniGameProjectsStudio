/**
 * Phase 7 分点操作条图像工事卡 + 选中框/反馈验证（task-25；docs/design/25-point-menu-build-cards.md）。
 *
 * 运行：node tests/self-test-point-menu-7.mjs
 * 覆盖：
 *   A. POINT_BUILD_RULES 三工事（塔/兵营/拒马）与 POINT_BUILD_ART 3 图；art 素材/manifest；
 *   B. campaignLayout POINT_MENU 左右列结构（.cc-point-left + actions / #cc-point-builds hidden）；
 *   C. CampaignUi 的 pointBuilds 绑定、POINT_BUILD_RULES 导入、pointKey 纳入 choice/done/building；
 *   D. renderPointMenu：左列不再 push 工事按钮；右列三张 cc-point-build-card（selected/aria-pressed/✓/art/state）；
 *      施工/已建成 locked disabled 且选中卡保持高亮；随机单箭塔卡；市场/雇佣兵 is-plain+隐藏右列；
 *   E. CSS：480/232/三卡/选中金框+glow/✓/selected:disabled 保持高亮/移动端。
 *
 * 2026-12-23 修复轮（task-6）：操作条压窄到约 480（右列 232、is-plain 440、驻守步进 36、回归 80、驻守文字 44）；
 * 随机战场不再有 208/190/186 旧 max-width 覆盖；随机 pointKey 不再含 pointTowerLeft 秒数（改走 pointLive 局部更新）。
 *
 * 只读产品源码 + 素材；不修改产品文件；不运行 build。Node 无 DOM，真实布局/点击由 lead headless 验收。
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const state = { pass: 0, fail: 0, failed: [] };
function section(title) { console.log('\n## ' + title); }
function assert(cond, message) { if (!cond) throw new Error(message); }
function eq(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
function deepEq(actual, expected, message) {
    const a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error(`${message}：期望 ${b}，实际 ${a}`);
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
function printSummary() {
    console.log('\n================ 结果 ================');
    console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
    if (state.failed.length) {
        console.log('失败项：');
        state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    }
}
function readSource(relativePath) { return readFileSync(join(ROOT, relativePath), 'utf8'); }

const rules = await import('../src/config/campaign.js');
const layout = readSource('src/ui/game/campaignLayout.js');
const ui = readSource('src/ui/game/CampaignUi.js');
const css = readSource('src/ui/game/campaign.css');
const randomCss = readSource('src/ui/game/randomBattle.css');
const manifest = (() => { try { return readSource('art/manifest.json'); } catch (_) { return readSource('public/art/manifest.json'); } })();

function pointMenuBlock() {
    const p0 = layout.indexOf('const POINT_MENU =');
    const p1 = layout.indexOf('const CONSUMABLES =', p0);
    assert(p0 > 0 && p1 > p0, '应能定位 POINT_MENU');
    return layout.slice(p0, p1);
}
function renderBlock() {
    const p0 = ui.indexOf('renderPointMenu(world, state) {');
    const p1 = ui.indexOf('positionPointMenu() {', p0);
    assert(p0 > 0 && p1 > p0, '应能定位 renderPointMenu');
    return ui.slice(p0, p1);
}

// =========================================================================
// A. 配置/素材
// =========================================================================
async function runAssetsTests() {
    section('A. 工事规则/ART 映射/素材/manifest');
    await test('A1 POINT_BUILD_RULES：tower/barracks/barricade 三选，名称/成本/工期；pointBuildChoice 按 id 查', () => {
        assert(rules.POINT_BUILD_RULES && Array.isArray(rules.POINT_BUILD_RULES.choices), 'POINT_BUILD_RULES.choices');
        deepEq(rules.POINT_BUILD_RULES.choices.map(c => c.id), ['tower', 'barracks', 'barricade'], '三工事顺序');
        deepEq(rules.POINT_BUILD_RULES.choices.map(c => c.name), ['箭塔', '兵营', '拒马'], '三工事名称');
        const t = rules.pointBuildChoice('tower');
        assert(t && t.cost.gold === 25 && t.cost.wood === 60 && t.cost.stone === 25 && t.seconds === 15, '箭塔成本/工期');
        assert(rules.pointBuildChoice('nope') === null, '未知 id → null');
    });
    await test('A2 POINT_BUILD_ART 3 图映射；art/characters/tgx/buildings 三 webp 存在；manifest 含 point_tower/barracks/barricade', () => {
        const art = ui.slice(ui.indexOf('const POINT_BUILD_ART = {'), ui.indexOf('};', ui.indexOf('const POINT_BUILD_ART = {')) + 2);
        for (const [id, path] of [['tower', 'characters/tgx/buildings/point-tower.webp'], ['barracks', 'characters/tgx/buildings/point-barracks.webp'], ['barricade', 'characters/tgx/buildings/point-barricade.webp']]) {
            assert(new RegExp(id + ":\\s*'" + path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'").test(art), 'ART 映射 ' + id + ' → ' + path);
            assert(existsSync(join(ROOT, 'art', path)), '缺素材 art/' + path);
        }
        for (const id of ['characters.tgx.building.point_tower', 'characters.tgx.building.point_barracks', 'characters.tgx.building.point_barricade']) {
            assert(manifest.includes('"' + id + '"'), 'manifest 缺 ' + id);
        }
    });
}

// =========================================================================
// B. 布局
// =========================================================================
async function runLayoutTests() {
    section('B. POINT_MENU 左右列结构');
    await test('B1 POINT_MENU：.cc-point-left 包 head+actions；#cc-point-builds 在右列且初始 hidden；三点位菜单仍 fixed 底栏', () => {
        const block = pointMenuBlock();
        assert(/<div class="cc-point-left">/.test(block) && /cc-point-row/.test(block), '.cc-point-row + 左列');
        assert(/id="cc-point-close"/.test(block), '关闭钮');
        assert(/id="cc-point-actions"/.test(block) && /id="cc-point-builds"/.test(block), 'actions + builds 容器');
        assert(block.indexOf('cc-point-left') < block.indexOf('cc-point-builds'), 'left 在 builds 前');
        assert(/<div class="cc-point-builds" id="cc-point-builds" hidden><\/div>/.test(block), 'builds 初始 hidden');
        assert(/id="cc-point-actions"><\/div><\/div>/.test(block), 'actions 在 left 内闭合');
        assert(/id="cc-point-menu"/.test(block) && /class="cc-point-menu"/.test(block), '菜单容器');
    });
}

// =========================================================================
// C. 绑定/缓存键
// =========================================================================
async function runWiringTests() {
    section('C. CampaignUi 导入/绑定/key');
    await test('C1 CampaignUi import 含 POINT_BUILD_RULES/pointBuildChoice；els.pointBuilds 绑定；POINT_BUILD_ART 3 项', () => {
        assert(/import \{[^}]*POINT_BUILD_RULES[^}]*\} from '..\/..\/config\/campaign.js'/.test(ui), '导入 POINT_BUILD_RULES');
        assert(/import \{[^}]*pointBuildChoice[^}]*\} from '..\/..\/config\/campaign.js'/.test(ui), '导入 pointBuildChoice');
        assert(/pointBuilds:\s*q\('cc-point-builds'\)/.test(ui), 'els.pointBuilds 绑定');
        const art = ui.slice(ui.indexOf('const POINT_BUILD_ART = {'), ui.indexOf('};', ui.indexOf('const POINT_BUILD_ART = {')) + 2);
        for (const id of ['tower', 'barracks', 'barricade']) assert(new RegExp(id + ':').test(art), 'POINT_BUILD_ART 缺 ' + id);
    });
    await test('C2 pointKey：非随机 build 状态纳入 choice/done/building；随机单塔 key 只含 pointTower 状态（不含剩余秒）；市场/营地 key 含 mercSlots', () => {
        const block = renderBlock();
        assert(/const key = world\.mode \+ ':' \+ nearest\.kind/.test(block), 'pointKey 基础');
        assert(/\(hasBuilds && !random \? ':' \+ buildChoice \+ ':' \+ \(buildDone \? 'd' : ''\) \+ ':' \+ \(buildBuilding \? 'b' : ''\) : ''\)/.test(block), 'key 纳入 buildChoice/done/building');
        const keyLine = block.slice(block.indexOf('const key = world.mode'), block.indexOf('if (this.pointKey !== key)'));
        assert(/pointTower \? ':' \+ pointTower : ''/.test(keyLine), '随机塔 key 只含 pointTower 状态');
        assert(!/pointTowerLeft/.test(keyLine), '随机塔 key 不得包含 pointTowerLeft 秒数');
        assert(/facility \? ':' \+ mercSlotsUsed : ''/.test(block), '市场/营地 key 含 mercSlotsUsed');
        assert(/if \(this\.pointKey !== key\)/.test(block), 'key 变化才重建');
        // 随机施工态也走 pointLive：先由 pointTower 得出 buildBuilding，再由 buildLeft/buildPercent 局部更新。
        assert(/if \(random && pointTower === 'building'\) buildBuilding = true;/.test(block), '随机施工态进入 buildBuilding');
        assert(/if \(random\) \{\s*buildLeft = pointTowerLeft;\s*buildTotal = pointTowerTotal;\s*\}/.test(block), '随机施工剩余/总工期进入 buildLeft/buildTotal');
        assert(/if \(buildBuilding\) \{\s*if \(live\.buildState\) putText\(live\.buildState, '施工中 ' \+ Math\.max\(0, Math\.ceil\(buildLeft\)\) \+ '秒'\);/.test(block), '施工秒数由 pointLive 局部更新');
        assert(/if \(live\.buildBar\) live\.buildBar\.style\.width = buildPercent \+ '%'/.test(block), '施工进度条由 pointLive 局部更新');
    });
}

// =========================================================================
// D. renderPointMenu 行为静态
// =========================================================================
async function runRenderTests() {
    section('D. 工事卡渲染/选中/锁定/随机/无工事');
    await test('D1 左列不再 push 箭塔/兵营/拒马按钮：actions 仅 garrison/recall/recruit/attack/市场/雇佣兵；工事只在 buildsHtml', () => {
        const block = renderBlock();
        // 去掉 buildsHtml 右列段后得到纯左列 actions 区（先 push garrison/recruit，右列后才 append attack）
        const buildStart = block.indexOf('if (hasBuilds) {');
        const buildEnd = block.indexOf('// 只有已占领矿点', buildStart);
        assert(buildStart > 0 && buildEnd > buildStart, '应能定位右列 buildsHtml 段');
        const left = block.slice(0, buildStart) + block.slice(buildEnd);
        assert(!/data-point-action="(build|point-tower)"/.test(left), '左列不含 data-point-action=build/point-tower');
        assert(!/data-point-choice="(tower|barracks|barricade)"/.test(left), '左列不含工事卡 data-point-choice');
        assert(!/const action = 'build'/.test(block), '旧 build 动作分支已移除');
        assert(/data-point-action="garrison-step"/.test(left) && /data-point-action="recruit"/.test(left) && /data-point-action="attack"/.test(left), '驻守/招兵/增援保留左列');
        assert(/buildsHtml = '<div class="cc-point-builds-head">/.test(block), '工事卡在 buildsHtml 右列');
    });
    await test('D2 三张图像卡：cc-point-build-card + cc-point-build-grid；每卡 ✓/艺术图/名称/状态；选中 is-selected + aria-pressed；图片来自 POINT_BUILD_ART/uiArtUrl', () => {
        const block = renderBlock();
        assert(/const art = POINT_BUILD_ART\[choice\.id\] \? uiArtUrl\(POINT_BUILD_ART\[choice\.id\]\) : ''/.test(block), '艺术图取 POINT_BUILD_ART→uiArtUrl');
        assert(/class="cc-point-build-grid"/.test(block) && /point-build-card/.test(block), 'build grid/card');
        assert(/<span class="cc-point-build-check" aria-hidden="true">✓<\/span>/.test(block), '每卡 ✓');
        assert(/<img class="cc-point-build-art" src="' \+ art \+ '" alt="">/.test(block), '每卡图像');
        assert(/POINT_BUILD_RULES\.choices\.map\(choice =>/.test(block), '按规则 choices 生成三卡');
        assert(/aria-pressed="' \+ selected \+ '"/.test(block), 'aria-pressed=selected');
        assert(/' is-selected' : ''/.test(block), 'selected class');
        assert(/<b>' \+ choice\.name \+ '<\/b><small>' \+ state/.test(block), '名称+状态');
    });
    await test('D3 状态/锁定：未指定/已指定/施工中/已建成；施工/建成时 locked→disabled，但 selected 卡仍 is-selected/is-done/is-building；CSS 选中禁用保持高亮', () => {
        const block = renderBlock();
        assert(/const locked = buildDone \|\| buildBuilding;/.test(block), 'locked=done||building');
        assert(/const status = buildChoice \? \(buildDone \? '已建成' : buildBuilding \? '施工中' : '已指定'\) : '未指定'/.test(block), '标题状态四态');
        assert(/const state = selected \? \(buildDone \? '已建成' : buildBuilding \? '施工中' : '已指定'\) : \(locked \? '已锁定' : '点击指定'\)/.test(block), '卡状态四态');
        assert(/class="cc-point-build-card' \+ \(selected \? ' is-selected' : ''\) \+ \(buildDone \? ' is-done' : ''\) \+ \(buildBuilding \? ' is-building' : ''\)/.test(block), '选中/done/building class 并存');
        assert(/\(locked \? ' disabled' : ''\)/.test(block), 'locked→disabled');
        assert(/\.cc-point-build-card\.is-selected:disabled \{ opacity: 1; filter: none; \}/.test(css), '选中卡 disabled 仍高亮');
        assert(/\.cc-point-build-card\.is-selected \{[\s\S]{0,240}box-shadow: 0 0 0 2px rgba\(240, 212, 138, \.38\), 0 0 20px rgba\(240, 212, 138, \.25\)/.test(css), '金色选中框+glow');
        assert(/\.cc-point-build-card\.is-selected \.cc-point-build-check \{ display: flex; \}/.test(css), '选中显示 ✓');
        assert(/\.cc-point-build-card\.is-selected\.is-done \{/.test(css) && /\.cc-point-build-card\.is-selected\.is-building \{/.test(css), 'done/building 选中态样式');
    });
    await test('D4 随机：仅一张箭塔卡（is-single），状态 未修/施工中N秒/已建成（秒数走 buildLeft），选中=有塔，disabled=有塔；无塔不显示三卡', () => {
        const block = renderBlock();
        assert(/if \(random\) \{[\s\S]{0,700}const selected = pointTower !== '';/.test(block), '随机选中=pointTower 非空');
        assert(/const state = pointTower === 'built' \? '已建成' : pointTower === 'building' \? '施工中 ' \+ Math\.max\(0, Math\.ceil\(buildLeft\)\) \+ '秒' : '修箭塔'/.test(block), '随机塔文案（buildLeft）');
        assert(!/施工中 ' \+ pointTowerLeft/.test(block), '随机塔文案不再拼 pointTowerLeft');
        assert(/point-build-grid is-single/.test(block), '随机单卡 grid');
        assert(/data-point-action="point-tower"/.test(block), '随机 point-tower 动作');
        assert(/\(pointTower \? ' disabled' : ''\)/.test(block), '随机有塔/施工 disabled');
        assert(/pointTower === 'built' \? '已建成' : pointTower === 'building' \? '施工中' : '未修'/.test(block), '随机标题状态');
    });
    await test('D5 无工事（市场/雇佣兵）：hasBuilds false → pointBuilds.hidden=true、pointMenu.classList is-plain；CSS 两列动作/440 宽', () => {
        const block = renderBlock();
        assert(/const hasBuilds = Boolean\(post && owned\);/.test(block), 'hasBuilds=post&&owned');
        assert(/if \(this\.els\.pointBuilds\) this\.els\.pointBuilds\.hidden = !hasBuilds;/.test(block), '不显示右列');
        assert(/if \(this\.els\.pointMenu\) this\.els\.pointMenu\.classList\.toggle\('is-plain', !hasBuilds\)/.test(block), 'is-plain');
        assert(/\.cc-point-menu\.is-plain \{ width: min\(440px, calc\(100vw - 28px\)\); \}/.test(css), 'is-plain 宽 440');
        assert(/\.cc-point-menu\.is-plain \.cc-point-actions \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/.test(css), '无工事左列 2 列动作');
        assert(/\.cc-point-menu\.is-plain \.cc-point-btn \{ width: 100%; \}/.test(css), '按钮铺满');
    });
}

// =========================================================================
// E. 尺寸/布局 CSS
// =========================================================================
async function runCssTests() {
    section('E. 尺寸/布局 CSS');
    await test('E1 CSS：菜单 480/右列 232/三列卡/art 48/卡 92；窄屏≤520 纵排、卡 78/art 38；无旧 206/208/190/186 覆盖；无横向滚动依据', () => {
        assert(/\.cc-point-menu \{ width: min\(480px, calc\(100vw - 28px\)\);/.test(css), '菜单 480 宽');
        assert(/\.cc-point-row \{ display: flex; flex-direction: row; align-items: stretch; gap: 10px;/.test(css), '内容区横向');
        assert(/\.cc-point-close \{[\s\S]{0,120}position: absolute;[\s\S]{0,80}right: 6px/.test(css), '关闭钮固定右上角');
        assert(/\.cc-point-builds \{ flex: 0 0 232px; min-width: 0; display: flex; flex-direction: column; gap: 4px; \}/.test(css), '右列 232');
        assert(/\.cc-point-build-grid \{ flex: 1 1 auto; display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); gap: 4px; align-items: stretch; \}/.test(css), '三卡三列');
        assert(/\.cc-point-build-card \{[\s\S]{0,260}min-height: 92px;/.test(css), '卡 min-height 92');
        assert(/\.cc-point-build-art \{ display: block; width: 48px; height: 48px;/.test(css), 'art 48');
        assert(/@media \(max-width: 520px\) \{[\s\S]{0,320}\.cc-point-row \{ flex-direction: column;/.test(css), '≤520 纵排');
        assert(/\.cc-point-build-card \{ min-height: 78px; padding: 4px 3px; \}/.test(css) && /\.cc-point-build-art \{ width: 38px; height: 38px; \}/.test(css), '窄屏卡 78/art 38');
        assert(/\.cc-point-builds\[hidden\] \{ display: none !important; \}/.test(css), 'hidden 右列不占位');
        // 旧窄条规则必须删除（206 在 campaign，208/190/186 在 randomBattle），否则随机战左列会被压成 0。
        assert(!/max-width:\s*(206|208|190|186)px/.test(css), 'campaign.css 不得残留 206/208/190/186 max-width');
        assert(!/max-width:\s*(206|208|190|186)px/.test(randomCss), 'randomBattle.css 不得残留 206/208/190/186 max-width');
        assert(!/html\.rb-mode \.cc-point-(menu|btn|step|recall|title|garrison-text)/.test(randomCss), 'randomBattle.css 不再覆盖点位操作条尺寸/字号');
        assert(!/\.cc-point-menu \{[^}]*max-width:\s*214px/.test(css), '旧浮动菜单 max-width:214 已移除');
    });
}

await runAssetsTests();
await runLayoutTests();
await runWiringTests();
await runRenderTests();
await runCssTests();
printSummary();
process.exit(state.fail ? 1 : 0);
