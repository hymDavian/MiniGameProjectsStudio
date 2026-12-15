/**
 * 把 h5 里的模型与音频传进虎扑素材库：小批量上传，失败降级为单文件重试。
 * 用法：node upload-assets.cjs <folderId> [--only-models]
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const folderId = process.argv[2];
if (!folderId) throw new Error('缺少 folderId');
const onlyModels = process.argv.includes('--only-models');

const root = __dirname;
const h5 = path.join(root, 'game', 'h5');
const cli = path.join(root, 'skills', 'material-library', 'scripts', 'material-library.mjs');
const logPath = path.join(root, 'upload-log.json');
const log = fs.existsSync(logPath) ? JSON.parse(fs.readFileSync(logPath, 'utf8')) : {};

const files = [];
for (const name of fs.readdirSync(path.join(h5, 'models'))) {
    if (name.toLowerCase().endsWith('.glb')) files.push({ abs: path.join(h5, 'models', name), key: `public/models/${name}` });
}
if (!onlyModels) {
    const walk = (dir, prefix) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.isDirectory()) walk(full, rel);
            else if (/\.(wav|mp3|ogg|m4a)$/i.test(entry.name)) files.push({ abs: full, key: `public/audio/${rel}` });
        }
    };
    walk(path.join(h5, 'audio'), '');
}

const pending = files.filter((file) => !log[file.key] || !log[file.key].ok);
pending.sort((a, b) => fs.statSync(b.abs).size - fs.statSync(a.abs).size);
console.log(`共 ${files.length} 个，待上传 ${pending.length} 个`);

const MAX_BATCH_BYTES = 9 * 1024 * 1024;
const MAX_BATCH_FILES = 5;

const payloadPath = path.join(root, '.upload-payload.json');
function upload(paths) {
    fs.writeFileSync(payloadPath, JSON.stringify({ paths: paths.map((p) => (typeof p === "string" ? p : p.abs)), mode: 'files', folderId }));
    let out = '';
    try {
        out = execFileSync(process.execPath, [cli, 'upload', `@${payloadPath}`], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
    } catch (error) {
        out = `${error.stdout || ''}${error.stderr || ''}`;
    }
    const line = out.trim().split('\n').filter(Boolean).pop() || '';
    let parsed = null;
    try { parsed = JSON.parse(line); } catch { /* 保留原文 */ }
    return { parsed, raw: out.slice(0, 300) };
}

const batches = [];
let current = { files: [], bytes: 0 };
for (const file of pending) {
    const size = fs.statSync(file.abs).size;
    if (current.files.length && (current.bytes + size > MAX_BATCH_BYTES || current.files.length >= MAX_BATCH_FILES)) {
        batches.push(current);
        current = { files: [], bytes: 0 };
    }
    current.files.push({ ...file, size });
    current.bytes += size;
}
if (current.files.length) batches.push(current);

for (const [index, batch] of batches.entries()) {
    const label = `[${index + 1}/${batches.length}] ${batch.files.length} 个 ${(batch.bytes / 1048576).toFixed(1)}MB`;
    const { parsed, raw } = upload(batch.files.map((f) => f.abs));
    if (!parsed || !parsed.items) {
        console.log(`${label} 整批失败：${(parsed && parsed.message) || raw.slice(0, 120)}，改为逐个上传`);
        for (const file of batch.files) {
            const one = upload([file.abs]);
            const ok = one.parsed && one.parsed.successCount > 0;
            log[file.key] = { ok: Boolean(ok), size: file.size, error: ok ? null : (one.parsed && one.parsed.message) || one.raw.slice(0, 120) };
            console.log(`  ${ok ? 'ok' : 'FAIL'} ${path.basename(file.abs)}`);
        }
        fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
        continue;
    }
    for (const item of parsed.items) {
        const match = batch.files.find((f) => path.basename(f.abs) === item.name);
        if (!match) continue;
        log[match.key] = { ok: item.status === 'success', size: match.size, error: item.status === 'success' ? null : (item.reason || item.message || item.status) };
    }
    const failed = parsed.items.filter((i) => i.status !== 'success');
    console.log(`${label} 成功 ${parsed.successCount}/${parsed.items.length}${failed.length ? ` 失败: ${failed.map((i) => i.name).join(',')}` : ''}`);
    fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
}

const ok = files.filter((f) => log[f.key] && log[f.key].ok).length;
const totalMb = files.reduce((sum, f) => sum + fs.statSync(f.abs).size, 0) / 1048576;
console.log(`\n完成 ${ok}/${files.length}（共 ${totalMb.toFixed(1)}MB）`);
