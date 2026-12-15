/**
 * 图片瘦身：把 assets/ 下的 PNG 转成 WebP（ffmpeg libwebp），原图归档到 assets/_png-orig/。
 *
 * 为什么要做：微信主包 4MB，当前包 3.36MB，光 assets 里 7 张 PNG 就占了 1.22MB。
 * WebP q=82 在像素风上肉眼看不出差别，体积通常只剩 1/4。
 *
 * 只处理 assets/ 下的位图；不改玩法、不改尺寸、不动 JSON 帧数据（帧坐标与图集尺寸无关）。
 * 用法：node tools/optimize-images.mjs [--quality 82] [--dry]
 */
import { readdir, stat, mkdir, rename, readFile, writeFile } from 'node:fs/promises';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets');
const ARCHIVE = join(ASSETS, '_png-orig');

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const qIdx = argv.indexOf('--quality');
const quality = qIdx >= 0 ? String(parseInt(argv[qIdx + 1], 10) || 82) : '82';

async function walk(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    if (name === '_png-orig') continue;
    const p = join(dir, name);
    const s = await stat(p);
    if (s.isDirectory()) out.push(...(await walk(p)));
    else if (extname(name).toLowerCase() === '.png') out.push(p);
  }
  return out;
}

const files = await walk(ASSETS);
if (!files.length) console.log('assets/ 下已无 PNG（仍会同步资源表文件名）。');

let before = 0;
let after = 0;
const rows = [];
for (const src of files) {
  const rel = relative(ASSETS, src);
  const out = src.replace(/\.png$/i, '.webp');
  const srcSize = (await stat(src)).size;
  before += srcSize;
  if (dry) {
    rows.push(`${rel.padEnd(34)} ${(srcSize / 1024).toFixed(1).padStart(7)} KB → 预览`);
    continue;
  }
  try {
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-c:v', 'libwebp', '-quality', quality, '-preset', 'picture', out]);
    const outSize = (await stat(out)).size;
    after += outSize;
    const archived = join(ARCHIVE, rel);
    await mkdir(dirname(archived), { recursive: true });
    await rename(src, archived);
    rows.push(`${rel.padEnd(34)} ${(srcSize / 1024).toFixed(1).padStart(7)} KB → ${(outSize / 1024).toFixed(1).padStart(6)} KB  (${Math.round((1 - outSize / srcSize) * 100)}%↓)`);
  } catch (err) {
    after += srcSize;
    rows.push(`${rel.padEnd(34)} 转换失败，保留 PNG：${String(err.message || err).slice(0, 60)}`);
  }
}

// 资源表里的文件名同步成 .webp（只改确实转成功的）
const assetsJsonPath = join(ROOT, 'data', 'assets.json');
const raw = await readFile(assetsJsonPath, 'utf8');
const table = JSON.parse(raw);
let touched = 0;
for (const [key, slot] of Object.entries(table.items || table.slots || table)) {
  if (!slot || typeof slot.file !== 'string') continue;
  if (!/\.png$/i.test(slot.file)) continue;
  const webp = slot.file.replace(/\.png$/i, '.webp');
  try {
    await stat(join(ASSETS, webp));
    if (!dry) { slot.file = webp; touched += 1; }
  } catch {}
}
if (touched && !dry) {
  await writeFile(assetsJsonPath, `${JSON.stringify(table, null, 2)}\n`, 'utf8');
}

console.log(rows.join('\n'));
console.log(`\n合计 ${(before / 1024).toFixed(1)} KB → ${(after / 1024).toFixed(1)} KB，省 ${((before - after) / 1024).toFixed(0)} KB`);
if (!dry) {
  console.log(`原图归档：${relative(ROOT, ARCHIVE)}（打包时排除）`);
  console.log(`资源表同步：${touched} 槽改名 .webp${touched ? '，记得 node tools/gen-gameData.mjs' : ''}`);
}