/**
 * 打一个可直接上传的纯静态包（虎扑 AI 工坊 / 任意 Web 容器 / 微信抖音前置预览）。
 *
 * 只拷运行时需要的文件，带上物编/tools/design 会让包体翻倍且过不了审核（审核看得到源码目录）。
 * 用法：node tools/build-web.mjs
 * 产物：build/web/  （index.html + 运行时代码 + data + vendor）
 */
import { cp, rm, mkdir, writeFile, stat, readdir } from 'node:fs/promises';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'build', 'web');

// 运行时必需；顺序即拷贝顺序
const FILES = ['index.html', 'style.css', 'client.js', 'logic.js'];
const DIRS = ['kits', 'data', 'vendor', 'assets'];

async function sizeOf(p) {
  const s = await stat(p);
  if (!s.isDirectory()) return s.size;
  let total = 0;
  for (const name of await readdir(p)) total += await sizeOf(join(p, name));
  return total;
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const f of FILES) await cp(join(ROOT, f), join(OUT, f));
for (const d of DIRS) {
  // assets/_png-orig 是图片瘦身前的原图归档，只留在仓库里，不进包
  const filter = (src) => !src.includes(`${sep}_png-orig`);
  await cp(join(ROOT, d), join(OUT, d), { recursive: true, filter });
}

let total = 0;
const rows = [];
for (const name of [...FILES, ...DIRS]) {
  const bytes = await sizeOf(join(OUT, name));
  total += bytes;
  rows.push(`${name.padEnd(16)} ${(bytes / 1024).toFixed(1).padStart(8)} KB`);
}

// 体积前 5，方便判断还能砍哪里
const flat = [];
async function walk(p, prefix = '') {
  const s = await stat(p);
  if (!s.isDirectory()) { flat.push({ path: prefix, bytes: s.size }); return; }
  for (const name of await readdir(p)) await walk(join(p, name), prefix ? `${prefix}/${name}` : name);
}
for (const name of [...FILES, ...DIRS]) await walk(join(OUT, name), name);
flat.sort((a, b) => b.bytes - a.bytes);
const heaviest = flat.slice(0, 5).map((f) => `${f.path} ${(f.bytes / 1024).toFixed(0)}KB`);

const MB = 1048576;
const info = {
  name: '猩红之约',
  builtAt: new Date().toISOString(),
  entry: 'index.html',
  // 微信主包上限 4MB；超出就要拆分包或把大素材放 CDN
  bytes: total,
  mb: +(total / MB).toFixed(2),
  limits: {
    wechatMainPackageMB: 4,
    headroomMB: +(4 - total / MB).toFixed(2),
    note: '位图已转 WebP；BGM/语音放 CDN 或分包，不进主包',
  },
  heaviest,
  debugParams: ['?nocomply=1', '?autostart=1', '?lab=1', '?mockads'],
};
await writeFile(join(OUT, 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`, 'utf8');

console.log(rows.join('\n'));
console.log(`\n合计 ${(total / 1024).toFixed(1)} KB（${info.mb} MB / 微信主包上限 4MB）`);
console.log(`产物：${OUT}`);