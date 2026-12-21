// 数值基线分解：按深度 × 结局拆解模拟样本，输出平均时长/失败/撤离分布。
// 用法 `node tests/balance-analyze.mjs [count] [startIndex] [patchJson]`
// patchJson 例：'{"balance":{"growth":1.3},"towers":[{"id":"arrow","levels":[{"damage":22}]}]}'
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { simulateRegression } from './run-tests.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const KEYS = ['towers', 'points', 'affixes', 'relics', 'incidents', 'balance', 'rooms'];
async function fetchTables() {
  const tables = {};
  for (const key of KEYS) {
    try {
      tables[key] = JSON.parse(await readFile(join(root, 'public', 'data', `${key}.json`), 'utf8'));
    } catch { tables[key] = key === 'rooms' ? {} : null; }
  }
  return tables;
}
function deepMerge(base, patch) {
  if (patch == null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'levels' && Array.isArray(base[k]) && Array.isArray(v)) {
      for (const lv of v) { const hit = base[k].find(b => b.level === lv.level); if (hit) deepMerge(hit, lv); }
    } else if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      deepMerge(base[k], v);
    } else { base[k] = v; }
  }
  return base;
}
const { createCatalog } = await import('../src/config/emberCatalog.js');
const count = Math.min(5000, Number(process.argv[2] || 500));
const startIndex = Number(process.argv[3] || 0);
const patchArg = process.argv[4];
const tables = await fetchTables();
const patch = patchArg ? JSON.parse(patchArg) : JSON.parse(process.env.BALANCE_PATCH || '{}');
// 数组型补丁按 id 对齐合并（towers/enemies）。
for (const key of ['towers', 'enemies']) {
  if (patch[key] && Array.isArray(tables.balance?.enemies)) { /* enemies 挂在 balance */ }
  if (patch[key] && Array.isArray(tables[key])) {
    for (const row of patch[key]) {
      const hit = tables[key].find(t => t.id === row.id || t.kind === row.kind);
      if (hit) deepMerge(hit, row); else tables[key].push(row);
    }
  }
}
if (patch.balance) deepMerge(tables.balance, patch.balance);
const catalog = createCatalog(tables);
const result = await simulateRegression(count, { catalog, startIndex });

const byDepth = {};
for (const s of result.samples) {
  const d = s.depth;
  byDepth[d] = byDepth[d] || { n: 0, ticks: 0, failure: 0, extract: 0, continues: 0, decisions: 0 };
  const b = byDepth[d];
  b.n += 1; b.ticks += s.ticks;
  if (s.reason === 'failure') b.failure += 1; else b.extract += 1;
  b.continues += s.continues; b.decisions += s.decisions;
}
const rows = Object.keys(byDepth).sort((a, b) => a - b).map(d => {
  const b = byDepth[d];
  return {
    depth: Number(d), n: b.n,
    avgSeconds: +(b.ticks / b.n / 60).toFixed(1),
    failure: b.failure, extract: b.extract,
    failRate: +(b.failure / b.n).toFixed(3),
    continueRate: b.decisions ? +(b.continues / b.decisions).toFixed(3) : null
  };
});
const failures = result.samples.filter(s => s.reason === 'failure');
const failureDepth = {};
for (const f of failures) failureDepth[f.depth] = (failureDepth[f.depth] || 0) + 1;
console.log(JSON.stringify({
  count: result.count,
  continueRate: +result.continueRate.toFixed(4),
  averageSeconds: +result.averageSeconds.toFixed(1),
  failures: result.failures, timeouts: result.timeouts,
  byDepth: rows,
  failureByDepth: failureDepth,
  failureAvgSeconds: +(failures.reduce((sum, f) => sum + f.ticks, 0) / Math.max(1, failures.length) / 60).toFixed(1),
  extractAvgSeconds: +(result.samples.filter(s => s.reason !== 'failure').reduce((sum, s) => sum + s.ticks, 0) / Math.max(1, result.count - failures.length) / 60).toFixed(1)
}, null, 2));
