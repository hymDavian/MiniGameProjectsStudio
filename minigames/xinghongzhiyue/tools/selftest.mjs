/**
 * 逻辑自测入口（node 运行，不依赖浏览器 / THREE）
 *
 *   node tools/selftest.mjs
 *   node tools/selftest.mjs --verbose     打印每条用例
 *   node tools/selftest.mjs --filter=map  只跑名字含 map 的用例
 *
 * 退出码 0 = 全通过；1 = 有失败。
 */
import { runSelfTests } from '../logic.js';

const argv = process.argv.slice(2);
const verbose = argv.includes('--verbose') || argv.includes('-v');
const filterArg = argv.find((a) => a.startsWith('--filter='));
const filter = filterArg ? filterArg.slice('--filter='.length) : null;

let tests;
try {
  tests = runSelfTests();
} catch (err) {
  console.error('自测崩溃：', err);
  process.exit(1);
}

const selected = filter ? tests.filter((t) => t.name.includes(filter)) : tests;
const failed = selected.filter((t) => !t.pass);

if (verbose) {
  for (const t of selected) {
    const mark = t.pass ? 'PASS' : 'FAIL';
    console.log(`[${mark}] ${t.name}${t.detail ? `  · ${t.detail}` : ''}`);
  }
  console.log('');
}

const total = selected.length;
const pass = total - failed.length;
console.log(`自测：${pass}/${total} 通过${filter ? `（过滤：${filter}）` : ''}`);

if (failed.length) {
  console.log('\n失败用例：');
  for (const t of failed) console.log(`  - ${t.name}  ·  ${t.detail ?? ''}`);
  process.exit(1);
}

process.exit(0);