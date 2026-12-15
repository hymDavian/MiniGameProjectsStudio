/**
 * 找出素材库「暗黑回响」里的重复副本（xxx (1).glb 这类），生成删除准备用的 selections。
 * 用法：node dedupe-material-library.cjs <folderId> [--prepare]
 *   不带 --prepare 只列清单；带 --prepare 输出 delete-prepare 参数文件。
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const folderId = process.argv[2];
if (!folderId) throw new Error('缺少 folderId');
const doPrepare = process.argv.includes('--prepare');

const root = __dirname;
const cli = path.join(root, 'skills', 'material-library', 'scripts', 'material-library.mjs');
const payloadPath = path.join(root, '.list.json');

function run(command, args) {
    fs.writeFileSync(payloadPath, JSON.stringify(args));
    const out = execFileSync(process.execPath, [cli, command, `@${payloadPath}`], { encoding: 'utf8', maxBuffer: 40 * 1024 * 1024 });
    const start = out.indexOf('{');
    return JSON.parse(out.slice(start, out.lastIndexOf('}') + 1));
}

const items = [];
let response = run('list', { category: 'all', parentId: folderId, pageSize: 100 });
items.push(...(response.items || []).filter((i) => i.type === 'file'));
while (response.hasNext) {
    response = run('list', { queryId: response.queryId, direction: 'next' });
    items.push(...(response.items || []).filter((i) => i.type === 'file'));
}

const canonical = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(root, 'activity', 'material-resolved.json'), 'utf8'))).map((v) => v.id));
// 同一文件重复上传后，后台可能加 (1) 后缀，也可能保持原名；统一按「不在外链映射里」判定为多余副本。
const dupes = items.filter((item) => !canonical.has(item.id));
const strays = [];

const rows = dupes.map((item) => `${item.name}  ${(item.sizeBytes / 1048576).toFixed(2)}MB`);
fs.writeFileSync(path.join(root, 'dedupe-list.txt'), `${rows.join('\n')}\n`, 'utf8');

console.log(`文件夹共 ${items.length} 个文件；规范文件 ${canonical.size} 个；重复副本 ${dupes.length} 个；其他 ${strays.length} 个`);
if (strays.length) console.log(`其他: ${strays.map((s) => s.name).join(', ')}`);

if (doPrepare) {
    const prepareArgs = { selections: dupes.map((item) => item.selectionId) };
    fs.writeFileSync(path.join(root, '.dedupe-prepare.json'), JSON.stringify(prepareArgs));
    const plan = run('delete-prepare', prepareArgs);
    fs.writeFileSync(path.join(root, 'dedupe-plan.json'), JSON.stringify(plan, null, 2), 'utf8');
    console.log(`planId=${plan.planId}  targets=${(plan.targets || []).length}`);
    if (plan.warning) console.log(`warning: ${plan.warning}`);
}