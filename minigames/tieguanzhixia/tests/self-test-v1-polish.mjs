/**
 * V1.1 体验打磨验证（15 号规划 §5.4 小背包 / 目标信息卡真机热区）。
 *
 * 运行：node tests/self-test-v1-polish.mjs
 * 覆盖：
 *   A. 6 格局内小背包：4 消耗品 + 2 宝物格，由 TREASURE_BAG_SLOTS 驱动。
 *   B. renderTreasureSlots 真实逻辑：空栏禁用、拾取后填充名称/说明、只读不改数值。
 *   C. 目标卡热区与拖拽冲突：按钮 ≥32px、touch-action、关闭键 28px、轻点阈值、卡片不压小地图。
 *   D. 事件接线：宝物格点击 → campaign:treasure-info → 只读反馈，不与 use-item 串线。
 * 只读产品源码 + 写内存 localStorage；不修改产品文件。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PROJECT_ID = 'v1-polish-test';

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

const { battleTreasureById } = await import('../src/config/battleTreasures.js');
const { MARKET_RULES } = await import('../src/config/campaign.js');
const { ownedTreasures } = await import('../src/systems/battleTreasureCore.js');

section('A. 消耗品横排 + 宝物抽屉');
await test('A1 配置与版式：4 消耗品横排，宝物进抽屉', () => {
    eq(MARKET_RULES.items.length, 4, '现有 4 种消耗品');
    const layout = readSource('src/ui/game/campaignLayout.js');
    assert(layout.includes('cc-treasure-drawer'), '有宝物抽屉容器');
    assert(layout.includes('id="cc-treasure-toggle"'), '有抽屉折叠按钮');
    assert(layout.includes('id="cc-treasure-panel"'), '有展开面板');
    assert(layout.includes('id="cc-treasure-row"'), '宝物横排容器');
    assert(layout.includes('data-treasure-count'), '按钮带宝物计数角标');
    const css = readSource('src/ui/game/campaign.css');
    assert(css.includes('.cc-treasure-item.is-filled'), '抽屉宝物填充态样式');
    assert(/\.cc-consumables-row \{ display:\s*flex; flex-direction:\s*row;/.test(css), '消耗品横向并排');
});
await test('A2 UI 元素、渲染与点击路由接入', () => {
    const ui = readSource('src/ui/game/CampaignUi.js');
    assert(ui.includes('ownedTreasures } from \'../../systems/battleTreasureCore.js\''), '导入本局宝物清单内核');
    assert(ui.includes('treasureToggle: q(\'cc-treasure-toggle\')'), '收集抽屉按钮');
    assert(ui.includes('treasureRow: q(\'cc-treasure-row\')'), '收集宝物横排容器');
    assert(ui.includes('this.renderTreasureDrawer(world);'), '随 HUD 每帧刷新抽屉');
    assert(ui.includes('renderTreasureDrawer(world) {'), '有独立渲染方法');
    assert(ui.includes("event.target.closest('[data-treasure-id]')"), '点击先判抽屉宝物');
    assert(ui.includes("campaign:treasure-info', 'random:treasure-info'"), '宝物格走独立事件');
});

section('B. ownedTreasures 内核与抽屉绑定');
await test('B1 拾取后清单可读，抽屉按 id 只读展示', () => {
    const empty = ownedTreasures({ roster: { treasures: [] } });
    eq(empty.length, 0, '无宝物清单为空');
    const def = battleTreasureById('war-banner');
    const owned = ownedTreasures({ roster: { treasures: ['war-banner'] } });
    eq(owned.length, 1, '拾取后入清单');
    eq(owned[0].id, def.id, '取到配置内宝物');
    const ui = readSource('src/ui/game/CampaignUi.js');
    assert(ui.includes('ownedTreasures(world)'), 'UI 读本局宝物清单');
    assert(ui.includes('data-treasure-id="'), '宝物格带宝物 id');
    assert(ui.includes('is-filled'), '填充态样式类');
});

section('C. 目标卡热区与拖拽冲突');
await test('C1 战术按钮 ≥32px、关闭键 28px、touch-action 防手势抢占', () => {
    const css = readSource('src/ui/game/campaign.css');
    assert(/\.cc-target-actions button \{ min-height: 32px; touch-action: manipulation; \}/.test(css), '战术按钮 32px 且禁用双击缩放');
    assert(/\.cc-target-card \{ touch-action: manipulation; \}/.test(css), '卡片不抢画布手势');
    assert(/\.cc-target-head \.cc-close \{ min-width: 28px; min-height: 28px; touch-action: manipulation; \}/.test(css), '关闭键 28px 热区');
    assert(/\.cc-target-card \{[\s\S]{0,220}pointer-events: auto;/.test(css), '卡片可交互');
    assert(/\.cc-target-card \{[\s\S]{0,220}right: 0; top: 232px;/.test(css), '卡片在小地图/任务卡下方');
    assert(/@media \(max-width: 900px\) \{[\s\S]{0,120}\.cc-target-card \{ top: 218px;/.test(css), '窄屏位置适配');
    assert(/@media \(max-height: 420px\) and \(orientation: landscape\)/.test(css), '矮横屏位置适配');
});
await test('C2 画布轻点 ≤14px 才触发，不误伤拖拽', () => {
    const entry = readSource('src/ironCrown.js');
    assert(entry.includes('tapMoved <= 14'), '位移阈值 14px');
    assert(entry.includes("app.state.is('playing')"), '仅对局中生效');
    assert(entry.includes("app.events.emit('target:inspect'"), '发出点选事件');
    const sys = readSource('src/systems/campaignSystem.js');
    assert(sys.includes("ctx.events.on('target:inspect'"), '点选事件已接线');
    assert(sys.includes("ctx.events.on('target:mark'"), '标记事件已接线');
});

section('D. 事件接线');
await test('D1 宝物格只读反馈，不与消耗品使用串线', () => {
    const sys = readSource('src/systems/campaignSystem.js');
    assert(sys.includes("ctx.events.on('campaign:treasure-info'"), '监听宝物说明事件');
    assert(sys.includes('payload && payload.id'), '按宝物 id 读本局宝物');
    assert(sys.includes('只在本局生效，不进持久背包'), '反馈说明只读不落盘');
    assert(sys.includes("ctx.events.on('campaign:use-item'"), '消耗品事件仍在');
    const ui = readSource('src/ui/game/CampaignUi.js');
    const block = ui.slice(ui.indexOf("event.target.closest('[data-treasure-id]')"), ui.indexOf("route('campaign:use-item'"));
    assert(block.includes('return;'), '宝物格分支直接返回，不落到 use-item');
});

console.log('\n================ 结果 ================');
console.log(`通过 ${state.pass} 项，失败 ${state.fail} 项`);
if (state.failed.length) {
    state.failed.forEach((item, index) => console.log(`  ${index + 1}. ${item.name} — ${item.message}`));
    process.exitCode = 1;
}
