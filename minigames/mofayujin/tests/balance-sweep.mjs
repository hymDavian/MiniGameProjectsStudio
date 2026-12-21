// 档位矩阵快扫：每档固定 200 趟，输出继续率/时长/失败/深度分布排序。
// 用法 `node tests/balance-sweep.mjs [count]`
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
    try { tables[key] = JSON.parse(await readFile(join(root, 'public', 'data', `${key}.json`), 'utf8')); }
    catch { tables[key] = key === 'rooms' ? {} : null; }
  }
  return tables;
}
function deepMerge(base, patch) {
  if (patch == null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) deepMerge(base[k], v);
    else base[k] = v;
  }
  return base;
}
const { createCatalog } = await import('../src/config/emberCatalog.js');
const count = Math.min(500, Number(process.argv[2] || 200));

const patches = [
  ['baseline', {}],
  ['growth 1.25', { balance: { growth: 1.25 } }],
  ['growth 1.35', { balance: { growth: 1.35 } }],
  ['coreHp 900', { balance: { coreHp: 900 } }],
  ['harvestYield 14', { balance: { harvest: { baseYield: 14 } } }],
  ['growth1.25+core900', { balance: { growth: 1.25, coreHp: 900 } }],
  ['growth1.25+yield14', { balance: { growth: 1.25, harvest: { baseYield: 14 } } }],
];

const rows = [];
for (const [name, patch] of patches) {
  const tables = await fetchTables();
  if (patch.balance) deepMerge(tables.balance, patch.balance);
  const catalog = createCatalog(tables);
  const r = await simulateRegression(count, { catalog, startIndex: 0 });
  const depth = {};
  for (const s of r.samples) depth[s.depth] = (depth[s.depth] || 0) + 1;
  rows.push({
    name,
    continueRate: +r.continueRate.toFixed(3),
    avgSec: +r.averageSeconds.toFixed(1),
    failures: r.failures,
    depth: Object.keys(depth).sort((a, b) => a - b).map(d => `${d}:${depth[d]}`).join(' ')
  });
}
console.table(rows);
