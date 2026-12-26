/**
 * UI V2 第 6 期：遇袭/引导/情境提示材质 + 技能瞄准专注退让。
 * 运行：node tests/self-test-v2-focus-alarm.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(resolve(ROOT, 'src/ui/game/campaign.css'), 'utf8');
const ui = readFileSync(resolve(ROOT, 'src/ui/game/CampaignUi.js'), 'utf8');

let passed = 0;
function assert(cond, message) {
    if (!cond) throw new Error('断言失败：' + message);
    passed += 1;
    console.log('  ✓ ' + message);
}

assert(/html\.ic-campaign-mode \.cc-alarm-banner \{[\s\S]{0,200}v2-r-pill/.test(css), '遇袭横幅胶囊 V2');
assert(/html\.ic-campaign-mode \.cc-coach \{[\s\S]{0,220}v2-r-md/.test(css), '教程教练卡 V2 材质');
assert(/html\.ic-campaign-mode \.cc-context-tip \{[\s\S]{0,240}--cc-foot-rise/.test(css), '情境提示避让底栏');
assert(/html\.ic-campaign-mode:has\(\.ic-safe \.ic-skill\.is-aiming\)[\s\S]{0,400}\.cc-sketch-foot/.test(css), '瞄准退让含指挥坞');
assert(/:has\(\.ic-safe \.ic-skill\.is-aiming\) \.cc-hud \.cc-sketch-foot[\s\S]{0,120}pointer-events: none;/.test(css), '退让态停用指挥坞点击');
assert(/:has\(\.ic-safe \.ic-skill\.is-aiming\) \.cc-hud \.cc-left-stack \*/.test(css), '退让态停用左列子节点点击');
assert(/:has\(\.ic-safe \.ic-skill\.is-aiming\) \.cc-hud \.cc-sketch-foot \*/.test(css), '退让态停用指挥坞子节点点击');
assert(/:has\(\.ic-safe \.ic-skill\.is-aiming\) \.cc-hud \.cc-sketch-panel/.test(css), '退让态覆盖 .cc-sketch-panel');
assert(/:has\(\.ic-safe \.ic-skill\.is-aiming\) \.cc-hud \.cc-dock/.test(css), '退让态覆盖 .cc-dock');
assert(/:has\(\.ic-safe \.ic-skill\.is-aiming\) \.cc-hud \.cc-pill/.test(css), '退让态覆盖 .cc-pill');
assert(/:has\(\.ic-safe \.ic-skill\.is-aiming\) \.cc-hud \.cc-minimap canvas/.test(css), '退让态覆盖小地图 canvas');
assert(/:has\(\.ic-safe \.ic-skill\.is-aiming\) \.ic-heading/.test(css) && /:has\(\.ic-safe \.ic-skill\.is-aiming\) \.ic-heading,[\s\S]{0,700}opacity: \.36/.test(css), '瞄准退让弱化英雄卡');
assert(!/:has\(\.ic-safe \.ic-skill\.is-aiming\)[^{,\n]*\.ic-skills?\b/.test(css), '退让态不关闭技能点击');
assert(!/:has\(\.ic-safe \.ic-skill\.is-aiming\)[^{,\n]*\.ic-stick/.test(css), '退让态不关闭摇杆点击');
assert(/classList\.remove\('is-alert'\)/.test(ui) && !/tip\.tone/.test(ui), '情境提示不再依赖缺失的 tip.tone');

console.log(`\n✓ V2 退让/遇袭/提示通过：共 ${passed} 项断言。`);
