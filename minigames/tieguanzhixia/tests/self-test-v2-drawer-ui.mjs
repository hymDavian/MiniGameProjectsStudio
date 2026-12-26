/**
 * UI V2 第 4 期：局内抽屉居中浮层、指挥目标胶囊。
 * 运行：node tests/self-test-v2-drawer-ui.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(resolve(ROOT, rel), 'utf8');
const layout = read('src/ui/game/campaignLayout.js');
const css = read('src/ui/game/campaign.css');
const ui = read('src/ui/game/CampaignUi.js');
const tip = read('src/ui/game/v2Tooltip.js');
const iron = read('src/ironCrown.js');
const drill = read('src/ui/game/DrillUi.js');
const randomUi = read('src/ui/game/RandomBattleUi.js');
const metaUi = read('src/ui/game/MetaContainersUi.js');

let passed = 0;
function assert(cond, message) {
    if (!cond) throw new Error('断言失败：' + message);
    passed += 1;
    console.log('  ✓ ' + message);
}

assert(/id="campaign-command-targets"/.test(layout), '指挥页有目标胶囊容器');
assert(/cc-sr-only[\s\S]{0,80}campaign-command-target/.test(layout), 'select 保留但视觉隐藏供战役/随机共用');
assert(/cc-command-cards/.test(layout), '四指令改为卡片网格');
assert(/syncCommandTargetChips/.test(ui) && /commandTargets/.test(ui), 'CampaignUi 同步胶囊与 select');
assert(/esc\(option\.textContent\)/.test(ui) && /data-command-target="' \+ esc\(value\)/.test(ui), '指挥胶囊文案与取值走 esc');
assert(/html\.ic-campaign-mode \.cc-layer\.cc-drawer-open \.cc-drawer \{[^}]*top:\s*50%[^}]*transform:\s*translate\(-50%,\s*-50%\)/s.test(css), '战役抽屉居中浮层');
assert(/cc-sketch-foot[\s\S]{0,120}z-index:\s*10/.test(css), '底栏指挥坞压住抽屉遮罩');
assert(/cc-drawer-open:has\(#campaign-drawer:not\(\[hidden\]\)\)::before/.test(css), '遮罩仅抽屉可见时出现');
assert(/addEventListener\('click', onDockClick, true\)/.test(ui), '指挥坞捕获阶段点击');
assert(/\.cc-command-targets \.cc-command-chip \{[^}]*flex:\s*0 1 auto/s.test(css), '指挥胶囊随文字收缩');
assert(/width: min\(380px/.test(css), '局内抽屉宽度收窄');
assert(/html\.ic-campaign-mode \.cc-sketch-panel \{[^}]*background:\s*none/s.test(css), '消耗品/宝物区不再有整块底板');
assert(/cc-vault-bodies/.test(layout) && !/data-vault-tab/.test(layout), '金库无顶栏页签、双栏同屏');
assert(/html\.ic-campaign-mode \.cc-mix-modal \{[^}]*translate\(-50%,\s*-50%\)/s.test(css), '兵种面板局内居中');
assert(/installV2Tooltips/.test(ui) && /export function installV2Tooltips/.test(tip), '战斗 HUD 长按 tooltip');
assert(/relatedTarget/.test(tip) && /activeTarget === target/.test(tip), 'tooltip 在同一目标内部移动不隐藏');
assert(/\.cc-v2-tooltip \{/.test(css), 'tooltip 样式');
assert(/id="cc-point-close"/.test(layout), '点位条有关闭钮');
assert(/closePointMenu/.test(ui), '点位条可主动收起');
assert(/html\.ic-campaign-mode \.cc-point-menu \{[^}]*--cc-foot-rise[^}]*border-radius:\s*var\(--v2-r-lg/s.test(css), '点位条圆角并避让底栏');
assert(/html\.ic-campaign-mode \.cc-point-menu \{[^}]*padding:\s*10px 42px 11px 12px/s.test(css), '点位条右侧留出关闭钮空位');
assert(/html\.ic-campaign-mode \.cc-target-actions button\[data-target-action="attack"\]/.test(css), '目标卡战术按钮分级');
assert(/\.cc-res \{[^}]*pointer-events:\s*auto/.test(css) && /\.cc-pill \{[^}]*pointer-events:\s*auto/.test(css), '顶部资源条可接收点击');
assert(/@media \(max-width: 900px\) \{[\s\S]{0,80}\.cc-res \{ left: 0; top: 56px;/.test(css), '844 宽度命中资源下移断点');
assert(/@media \(max-height: 430px\) and \(orientation: landscape\) \{[\s\S]{0,120}html\.ic-campaign-mode \.cc-res \{ left: 0;/.test(css), '矮横屏资源改到英雄卡下方');
assert(/回城按钮在小地图左侧/.test(css), '回城位置注释与现行版式一致');

assert(existsSync(resolve(ROOT, 'src/config/randomBattleMapPool.js')), '随机大厅地图池模块存在');
assert(existsSync(resolve(ROOT, 'src/systems/randomBattleVictory.js')), '随机大厅胜负模块存在');
assert(existsSync(resolve(ROOT, 'src/systems/randomBattleAiPersonality.js')), '随机大厅性格模块存在');
assert(existsSync(resolve(ROOT, 'src/systems/randomBattleDiplomacy.js')), '胜负模块依赖的外交模块存在');
assert(existsSync(resolve(ROOT, 'src/systems/metaContainers.js')), '图鉴周常模块存在');
assert(/randomBattleMapPool\.js/.test(randomUi) && /randomBattleVictory\.js/.test(randomUi) && /randomBattleAiPersonality\.js/.test(randomUi), '随机大厅引用图池/胜负/性格');
assert(/metaContainers\.js/.test(metaUi) && /meta:open/.test(metaUi), '图鉴界面监听 meta:open');
assert(/data-command="meta"/.test(drill) && /meta:open/.test(drill), '主菜单图鉴按钮发出 meta:open');
assert(/MetaContainersUi/.test(iron) && /new MetaContainersUi\(app\)\.mount/.test(iron), '入口挂载图鉴界面');

console.log(`\n✓ V2 抽屉/浮层 UI 通过：共 ${passed} 项断言。`);
