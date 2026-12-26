/**
 * 手机 HUD / 背包版式回归（2026-12-23 用户追加）：
 *  - 四资源 2×2，金库归入右上 2×2 状态列；资源块改用 max-content，避免与右上「回英雄/视野/补给」重叠；
 *  - ≤900 左列收窄到 166px；≤800 资源移到合并英雄卡下方（top 56），左列从 108 起，不遮 HUD；
 *  - 英雄状态卡内合并等级/经验（#hero-level-slot），消耗品下移到守备/指挥面板下方，单竖列 44px 纯图标（36px 按钮、26px 图标、名称 10px）；
 *  - 大厅「装备」与战斗「军务 → 英雄 → 背包」：左图标棋盘、右所选详情。
 *
 * 运行：node tests/self-test-hud-bag-10.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(resolve(ROOT, rel), 'utf8');
const css = read('src/ui/game/campaign.css');
const exp = read('src/ui/game/CampaignExpansionUi.js');
const layout = read('src/ui/game/campaignLayout.js');
const drill = read('src/ui/game/DrillUi.js');
const ui = read('src/ui/game/CampaignUi.js');
let passed = 0;
function assert(cond, message) {
    if (!cond) throw new Error('断言失败：' + message);
    passed += 1;
    console.log('  ✓ ' + message);
}

// ---- A. 顶部资源 2×2 + 金库/状态列 ----
assert(/\.cc-res\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(4, max-content\);[^}]*grid-template-rows:\s*repeat\(2, auto\);/s.test(css), '顶部资源是 4 列 × 2 行网格');
assert(/\.cc-res\s*\{[^}]*width:\s*max-content;[^}]*right:\s*auto;/s.test(css), '资源块宽度收缩为 max-content，不再横跨整行');
assert(/\.cc-res\s*\{[^}]*left:\s*calc\(var\(--cc-left-w, 184px\) \+ 8px\);/s.test(css), '资源块按左列宽定位，离开英雄条 8px');
assert(/\.cc-res > \.cc-pill-gold \{ grid-area: 1 \/ 1; \}/.test(css) && /\.cc-res > \.cc-pill-wood \{ grid-area: 1 \/ 2; \}/.test(css)
    && /\.cc-res > \.cc-pill-stone \{ grid-area: 2 \/ 1; \}/.test(css) && /\.cc-res > \.cc-pill-food \{ grid-area: 2 \/ 2; \}/.test(css),
    '金币/木材/石料/口粮固定排成 2×2');
assert(/\.cc-res > \.cc-pill-pop \{ grid-area: 1 \/ 3; \}/.test(css) && /\.cc-res > \.cc-pill-worker \{ grid-area: 2 \/ 3; \}/.test(css)
    && /\.cc-res > \.cc-pill-keep \{ grid-area: 1 \/ 4; \}/.test(css) && /\.cc-res > \.cc-pill-vault \{ grid-area: 2 \/ 4; \}/.test(css),
    '编制/工人、王城/金库组成右侧 2×2，金库不再压右上按钮');
assert(!/\.cc-res \{ position: absolute; left: 166px;/.test(css), '旧的固定 left:166px 长条布局已移除');
assert(/@media \(max-width: 900px\) \{\s*html\.ic-campaign-mode \{ --cc-left-w: 166px; \}/.test(css), '≤900（含 844 手机横屏）左列收窄到 166px');
assert(/@media \(max-width: 900px\) \{\s*\.cc-res \{ left: 0; top: 56px; right: auto; \}\s*\.cc-left-stack \{ top: 108px; \}\s*\}/.test(css), '≤900 资源移到合并英雄卡下方，左列从 108px 开始且不与资源重叠');
assert(/\.cc-pill-vault \.cc-pill-name \{ display: none; \}/.test(css), '≤720 继续隐藏金库文字，仅留图标/数值/比例');

// ---- A2. 英雄状态卡合并等级/经验；左列：守备/指挥 → 单竖列 44px 消耗品 ----
assert(/cc-sketch-column.*LEVEL_HUD \+ HERO_STATUS[\s\S]{0,120}cc-sketch-panel[\s\S]{0,80}VITALS[\s\S]{0,120}消耗品[\s\S]{0,40}CONSUMABLES/.test(layout), '草图左列：英雄减益 → 守备面板 → 消耗品（等级节点挂载后搬入英雄卡）');
assert(/cc-sketch-foot/.test(layout) && /cc-sketch-gear-inline/.test(layout) && /cc-sketch-dock/.test(layout), '底中 foot：装备与指挥坞同一横排');
assert(/cc-recall-top/.test(layout) && /cc-quick-row/.test(layout), '回城在右上列；守备三键横排（兵种/回防/跟随）');
assert(!/cc-sketch-shortcut/.test(layout) && !/荣誉/.test(layout), '左列不再额外挂图鉴/荣誉快捷钮（走右下指挥坞抽屉）');
assert(/html\.ic-campaign-mode \.cc-sketch-foot \{[^}]*left:\s*50%[^}]*transform:\s*translateX\(-50%\)/s.test(css), '底中 foot 水平居中');
assert(/cc-minimap-rail[\s\S]{0,120}RECALL_TOP[\s\S]{0,120}campaign-minimap-wrap/.test(layout), '回城在小地图左侧横排，不在顶上叠压');
assert(/html\.ic-campaign-mode \.cc-minimap-rail \{[^}]*flex-direction:\s*row/s.test(css), '小地图列与回城横向排列');
assert(/\.cc-dock:not\(\.cc-sketch-dock\)/.test(css), '窄屏 104px 抬升不作用于草图指挥坞');
assert(/const LEVEL_HUD = '<div class="cc-level-hud"/.test(layout) && /id="campaign-level-xp"/.test(layout), '等级/经验仍由 campaignLayout 提供且保留 #campaign-level-xp');
assert(/id="hero-level-slot"/.test(drill), '英雄状态卡（DrillUi #drill-heading）预留 #hero-level-slot');
assert(/heroLevelSlot[\s\S]{0,160}appendChild\(levelXpEl\)/.test(ui), 'CampaignUi 挂载时把 #campaign-level-xp 搬进英雄卡的 #hero-level-slot');
assert(/\.cc-left-stack \{[^}]*top:\s*58px;[^}]*gap:\s*3px;/s.test(css), '左列默认 top 58（给合并英雄卡让位）/ gap 3');
assert(/\.cc-level-hud \{[^}]*width:\s*100%;[^}]*padding:\s*2px 0 0;/s.test(css), '等级/经验条改为卡内无底板行，宽度 100%');
assert(/html\.ic-campaign-mode \.ic-heading \.ic-vital-line \{ display:\s*flex;/.test(css) && /html\.ic-campaign-mode \.ic-heading \.ic-vital-line \.ic-bar \{ flex:\s*1 1 60px;/.test(css), '英雄卡内生命/技能条改为行内伸缩，生命文字右置');
assert(/\.ic-heading \.cc-level-hud \{ width:\s*100%; max-width:\s*100%; padding:\s*2px 0 0; \}/.test(css), '等级/经验条占满英雄卡内宽');
assert(/\.cc-vitals \{[^}]*padding:\s*3px 6px;/s.test(css) && /\.cc-vital-btn \{[^}]*min-height:\s*24px;/s.test(css), '守备/指挥面板内边距与按钮高度保持紧凑');
assert(/\.cc-consumables \{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*background:\s*none;[^}]*border:\s*0;[^}]*box-shadow:\s*none;/s.test(css), '消耗品外层无底板，纵向承载消耗品行与宝物抽屉');
assert(!/cc-consumables-title/.test(layout) && !/cc-consumables-title/.test(css), '消耗品不再显示“消耗品”标题块');
assert(/\.cc-consumables-row \{ display:\s*flex; flex-direction:\s*row; flex-wrap:\s*nowrap; gap:\s*6px;/.test(css), '消耗品按钮横向并排，间距 6px');
assert(/\.cc-consumable \{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*width:\s*40px;/s.test(css), '单个消耗品为纵向图标+下方名称按钮（宽 40px）');
assert(/\.cc-consumable-ico \{ width:\s*26px; height:\s*26px;/.test(css) && /\.cc-consumable-name \{ font-size:\s*9px;/.test(css), '消耗品图标 26px，名称在下方 9px');
assert(/\.cc-consumable:disabled \{ cursor:\s*default; background: none; \}/.test(css) && /\.cc-consumable:disabled \.cc-consumable-ico/.test(css), '空栏保留尺寸与位置，只压暗图标/文字');
assert(/\.cc-treasure-toggle/.test(css) && /\.cc-treasure-panel/.test(css), '宝物抽屉有折叠按钮与展开面板样式');

// ---- B. 大厅装备：左图标棋盘 + 右详情 ----
assert(/<div class="ce-bag-layout">[\s\S]{0,260}id="campaign-equip-bag"[\s\S]{0,260}id="campaign-equip-detail"/.test(exp), '大厅装备页保留 #campaign-equip-bag/#campaign-equip-detail，但包进左右布局');
assert(/class="ce-bag-board" id="campaign-equip-bag"/.test(exp) && /class="ce-bag-side" id="campaign-equip-detail"/.test(exp), '大厅背包是左棋盘容器 + 右侧详情容器');
const hallBagMap = exp.slice(exp.indexOf('const bagHtml = bag.map(item =>'), exp.indexOf("this.write(this.refs['campaign-equip-bag']"));
assert(/class="ce-bag-tile/.test(hallBagMap) && /data-ce-action="select-item"/.test(hallBagMap), '大厅背包装备渲染为可选中图标格');
assert(/class="ce-bag-tile-name"/.test(hallBagMap) && /tierBadge\(item\)/.test(hallBagMap), '图标格带短名与阶位徽标');
assert(!/button\('装备', 'equip'/.test(hallBagMap), '大厅背包装备不再逐格放“装备”按钮，动作集中到右侧详情');
assert(/if \(!this\.equipSelected && bag\.length\) this\.equipSelected = bag\[0\]\.id;/.test(exp), '未选中时默认展示背包第一件（右侧始终有详情）');
assert(/\.ce-bag-layout \{ display: flex; align-items: flex-start; gap: 8px;/.test(css), '大厅背包左右排布');
assert(/\.ce-bag-board \{ display: grid; grid-template-columns: repeat\(auto-fill, minmax\(52px, 1fr\)\);/.test(css), '左侧图标棋盘为 grid');
assert(/\.ce-bag-side \{ flex: 0 0 216px;/.test(css) && /\.ce-bag-tile \{/.test(css), '右侧 216px 详情列 + 图标格样式');

// ---- C. 战斗内「军务 → 英雄 → 背包」同样左棋盘/右详情 ----
assert(/ce-bag-layout--battle/.test(exp) && /id="campaign-bag-detail"/.test(exp), '战斗背包复用左右布局并新增所选详情容器');
assert(/class="ce-bag-board" id="campaign-bag-list"/.test(exp) && /class="ce-bag-side" id="campaign-bag-detail"/.test(exp), '战斗背包左侧棋盘、右侧详情');
assert(/data-ce-action="select-battle-bag"/.test(exp) && /this\.battleBagSelected = b\.dataset\.id/.test(exp), '战斗背包图块可切换选中');
assert(/const battleBagItem = r\.inventory\.find\(item => item\.id === this\.battleBagSelected\)/.test(exp), '战斗背包详情按选中物品解析');
assert(/const battleBagItem =[\s\S]{0,1200}?button\('装备', 'equip'[\s\S]{0,220}?button\('出售', 'sell'/.test(exp), '战斗背包详情保留装备/出售动作（动作从旧列表卡移到详情）');
assert(/createPager\(this\.refs\['campaign-bag-list'\], \{ size: 6, label: '背包' \}\)/.test(exp), '战斗背包每页 6 件，适配 3 列棋盘');
assert(/\.ce-bag-layout--battle \.ce-bag-board \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/.test(css), '战斗抽屉内棋盘为 3 列');
assert(/\.ce-bag-layout--battle \.ce-bag-side \{ flex-basis: 150px; \}/.test(css), '战斗抽屉内详情列 150px');
assert(/createPager\(this\.refs\['campaign-equip-bag'\], \{ size: 8, label: '背包' \}\)/.test(exp), '大厅背包每页 8 件，适配 4 列棋盘');

console.log(`\n✓ 手机 HUD / 背包版式回归通过：共 ${passed} 项断言。`);
