/**
 * 渠道包瘦身：只保留被代码以字面量引用的 .glb，顺带清掉 233 客户端的预览缓存。
 *
 * 与 233 的 prepare-h5-dist.mjs 不同，这里不改扩展名（TapTap / 虎扑不限制 .glb），
 * 也不维护手工白名单：引用关系从打包产物里的 js / json / html 反查，避免清单漂移。
 *
 * 用法：node scripts/trim-channel-models.mjs <dist 目录>
 */
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'dist');
if (!fs.existsSync(dist)) {
    console.error(`[trim] dist 不存在: ${dist}`);
    process.exit(1);
}

const REF_RE = /([A-Za-z0-9_\-]+\.glb)/g;

function walk(dir, onFile) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, onFile);
        else if (entry.isFile()) onFile(full);
    }
}

const referenced = new Set();
walk(dist, (file) => {
    if (!/\.(js|mjs|json|html)$/i.test(file)) return;
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(REF_RE)) referenced.add(match[1]);
});

let removedGlb = 0;
let removedGlbBytes = 0;
let removedCache = 0;

walk(dist, (file) => {
    if (file.endsWith('.233pmpreview')) {
        fs.rmSync(file);
        removedCache += 1;
        return;
    }
    if (!file.toLowerCase().endsWith('.glb')) return;
    if (referenced.has(path.basename(file))) return;
    removedGlbBytes += fs.statSync(file).size;
    fs.rmSync(file);
    removedGlb += 1;
});

console.log(
    `[trim] 引用模型 ${referenced.size} 个 · 删除未引用 glb ${removedGlb} 个 `
    + `(${(removedGlbBytes / 1048576).toFixed(1)} MB) · 清理预览缓存 ${removedCache} 个`,
);