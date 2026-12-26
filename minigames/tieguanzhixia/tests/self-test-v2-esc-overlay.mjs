/**
 * UI V2：Esc 逐层关闭、抽屉遮罩点击、结算入场动效。
 * 运行：node tests/self-test-v2-esc-overlay.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ui = readFileSync(resolve(ROOT, 'src/ui/game/CampaignUi.js'), 'utf8');
const rb = readFileSync(resolve(ROOT, 'src/ui/game/RandomBattleUi.js'), 'utf8');
const layout = readFileSync(resolve(ROOT, 'src/ui/game/campaignLayout.js'), 'utf8');
const css = readFileSync(resolve(ROOT, 'src/ui/game/campaign.css'), 'utf8');
const rbCss = readFileSync(resolve(ROOT, 'src/ui/game/randomBattle.css'), 'utf8');

let passed = 0;
function assert(cond, message) {
    if (!cond) throw new Error('断言失败：' + message);
    passed += 1;
    console.log('  ✓ ' + message);
}

assert(/handleHudEscape/.test(ui) && /onHudEscape/.test(ui), 'Esc 关闭链方法');
assert(/event\.key !== 'Escape'/.test(ui), '仅响应 Escape');
assert(/closeVault\(\); return true/.test(ui) && /closeDrawer\(\); return true/.test(ui), '金库与抽屉在关闭链中');
assert(/cc-drawer-open'\)\) return/.test(ui) || /contains\('cc-drawer-open'\)/.test(ui), '抽屉遮罩点击关闭');
assert(/this\.els\.more\.addEventListener\('click', onMoreClick, true\)/.test(ui), '补给钮捕获阶段点击');
assert(/onMoreClick[\s\S]{0,180}stopPropagation/.test(ui) && /onMoreClick[\s\S]{0,220}openDrawer\('more'\)/.test(ui), '点补给先打开补给抽屉并阻止冒泡');
assert(/#campaign-more/.test(ui) && /#campaign-vault/.test(ui) && /\.cc-left-stack/.test(ui) && /\.cc-minimap-rail/.test(ui), '遮罩关闭排除补给/金库/左列/小地图');
assert(/if \(event\.target\.closest\('\.cc-drawer[\s\S]{0,240}#campaign-more/.test(ui), '抽屉打开时点补给不会落入遮罩关闭');
assert(/html\.ic-campaign-mode \.cc-more-btn \{[^}]*z-index:\s*8/.test(css), '补给钮压过抽屉遮罩');
assert(/html\.ic-campaign-mode \.cc-minimap-rail \{[^}]*z-index:\s*8/.test(css), '小地图轨压过抽屉遮罩');
assert(/\.cc-left-stack \{[^}]*z-index:\s*8/.test(css), '左列压过抽屉遮罩');
assert(/classList\.add\('is-reveal'\)/.test(ui), '结算面板入场类名');
assert(/html\.ic-result-open \.cc-layer::after/.test(css), '结算全屏压暗');
assert(/@keyframes cc-result-reveal/.test(css) && /\.cc-result\.is-reveal/.test(css), '结算浮起动效');
assert(/skipResultRitual/.test(ui) && /cc-result-card/.test(ui) && /id="campaign-result-skip"/.test(layout), '战役结算仪式与跳过');
assert(/skipResultRitual/.test(rb) && /is-reveal/.test(rb) && /random-result-skip/.test(rb), '随机结算同套 reveal');
assert(/\.cc-result-card:nth-child\(3\)/.test(css) && /\.cc-result\.is-ritual-skip/.test(css), '三卡错峰与跳过态');
assert(/html\.rb-result-open \.rb-layer::after/.test(rbCss), '随机结算压暗');

console.log(`\n✓ V2 Esc/结算通过：共 ${passed} 项断言。`);
