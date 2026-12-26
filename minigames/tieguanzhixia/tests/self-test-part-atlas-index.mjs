import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = join(ROOT, 'public/characters/units/part-atlas-index.json');
const BINDINGS = join(ROOT, 'public/characters/units/rig-bindings.json');

function assert(cond, msg) {
    if (!cond) throw new Error(msg);
}

let pass = 0;
function ok(name) {
    pass++;
    console.log('  ✓', name);
}

const index = JSON.parse(readFileSync(INDEX, 'utf8'));
assert(index.version === 1 && Array.isArray(index.entries), '索引格式');
assert(index.entries.length === 39, '应收录 39 张部位图集，实际 ' + index.entries.length);
ok('部位图集索引含 39 项');

const keys = new Set();
for (const entry of index.entries) {
    assert(entry.key && entry.atlas, entry.key || '缺键');
    assert(!keys.has(entry.key), '重复键 ' + entry.key);
    keys.add(entry.key);
    const atlasPath = join(ROOT, entry.atlas);
    assert(existsSync(atlasPath), '缺图集文件 ' + entry.atlas);
    if (entry.reference) {
        assert(existsSync(join(ROOT, entry.reference)), '缺参考立绘 ' + entry.reference);
    }
}
ok('每项图集与参考立绘落盘');

assert(existsSync(BINDINGS), 'rig-bindings.json 存在');
const bindings = JSON.parse(readFileSync(BINDINGS, 'utf8'));
assert(bindings.version === 1 && bindings.units && typeof bindings.units === 'object', 'rig-bindings 格式');
const bindingKeys = Object.keys(bindings.units);
assert(bindingKeys.length === index.entries.length, `rig-bindings 应预填 ${index.entries.length} 个单位，实际 ${bindingKeys.length}`);
for (const entry of index.entries) {
    const def = bindings.units[entry.key];
    assert(def && def.atlas === entry.atlas, entry.key + ' 应指向散装图集');
    assert(Array.isArray(def.parts) && def.parts.length >= 3, entry.key + ' 至少 3 片');
    assert(def.atlasPartScale > 0 && def.atlasPartScale < 1.05, entry.key + ' atlasPartScale');
}
ok('rig-bindings 已为全部部位图集预填');

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const drillUi = readFileSync(join(ROOT, 'src/ui/game/DrillUi.js'), 'utf8');
assert(html.includes('partAtlasEditor.css'), 'index 引入编辑器样式');
assert(drillUi.includes('part-atlas-open') && drillUi.includes('PartAtlasEditor'), '主菜单入口');
const editorSrc = readFileSync(join(ROOT, 'src/ui/game/PartAtlasEditor.js'), 'utf8');
assert(editorSrc.includes('part-atlas-save-top') && editorSrc.includes('persistBindingToRigBindingsFile'), '编辑器保存直写 rig-bindings');
const viteCfg = readFileSync(join(ROOT, 'vite.config.js'), 'utf8');
assert(viteCfg.includes('rigBindingsDevSavePlugin'), 'Vite 开发服提供保存接口');
const unitRigSrc = readFileSync(join(ROOT, 'src/world/unitRig.js'), 'utf8');
assert(unitRigSrc.includes("animationMode === 'sprite'"), '立绘整体活动时不加载部件骨骼');
assert(editorSrc.includes('part-atlas-save-sprite-top'), '编辑器可标记立绘整体活动');
ok('可视化图集工具已挂接主菜单');

console.log('\n合计', pass, '项，通过', pass, '，失败 0\n');