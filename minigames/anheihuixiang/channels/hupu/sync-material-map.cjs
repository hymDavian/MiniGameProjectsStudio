/**
 * 把素材库「暗黑回响」文件夹里的文件与本地 h5 资源对齐，产出 URL 清单。
 * 用法：node sync-material-map.cjs <folderId>
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const folderId = process.argv[2];
if (!folderId) throw new Error('缺少 folderId');

const root = __dirname;
const h5 = path.join(root, 'game', 'h5');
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

const targets = [];
const addFile = (abs, key) => targets.push({ abs, key, name: path.basename(abs), size: fs.statSync(abs).size });
for (const name of fs.readdirSync(path.join(h5, 'models'))) {
    if (name.toLowerCase().endsWith('.glb')) addFile(path.join(h5, 'models', name), `public/models/${name}`);
}
const walk = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) walk(full, rel);
        else if (/\.(wav|mp3|ogg|m4a)$/i.test(entry.name)) addFile(full, `public/audio/${rel}`);
    }
};
walk(path.join(h5, 'audio'), '');

const byBase = new Map();
for (const item of items) {
    const base = item.name.replace(/\s\(\d+\)(?=\.[^.]+$)/, '');
    if (!byBase.has(base)) byBase.set(base, []);
    byBase.get(base).push(item);
}

const resolved = {};
const missing = [];
let duplicateCount = 0;
for (const target of targets) {
    const candidates = byBase.get(target.name) || [];
    if (!candidates.length) {
        missing.push(target);
        continue;
    }
    const exact = candidates.find((c) => c.sizeBytes === target.size) || candidates[0];
    resolved[target.key] = { url: exact.url, size: exact.sizeBytes, id: exact.id, name: exact.name };
    duplicateCount += candidates.length - 1;
}

fs.writeFileSync(path.join(root, 'activity', 'material-resolved.json'), JSON.stringify(resolved, null, 2));
fs.writeFileSync(path.join(root, 'material-missing.json'), JSON.stringify(missing.map((m) => ({ key: m.key, name: m.name, size: m.size })), null, 2));

console.log(`素材库文件 ${items.length}，其中重复副本 ${duplicateCount}`);
console.log(`目标资源 ${targets.length}，已就位 ${Object.keys(resolved).length}，缺失 ${missing.length}`);
for (const m of missing) console.log(`  缺失 ${m.key} ${(m.size / 1048576).toFixed(1)}MB`);