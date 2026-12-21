// Node 数值基线模拟入口：用法 `node tests/balance-sim.mjs [count] [startIndex]`
// 只读跑回归策略，输出继续率/平均时长/失败/超时汇总，供 P0-07 调参对照。
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { simulateRegression } from './run-tests.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

async function fileFetcher(url) {
  const match = String(url).match(/data\/([^?#]+)$/);
  if (!match) throw new Error(`NODE_FETCH_BAD_URL: ${url}`);
  const body = await readFile(join(root, 'public', 'data', match[1]), 'utf8');
  return { ok: true, status: 200, json: async () => JSON.parse(body) };
}

const { loadCatalog } = await import('../src/config/emberCatalog.js');
const catalog = await loadCatalog(fileFetcher);
const count = Math.max(1, Math.min(5000, Number(process.argv[2] || 500)));
const startIndex = Number(process.argv[3] || 0);
const result = await simulateRegression(count, { catalog, startIndex });
const sec = s => `${(s.ticks / 60).toFixed(1)}s`;
console.log(JSON.stringify({
  count: result.count, ruleVersion: result.ruleVersion, policy: result.policy,
  decisions: result.decisions, continues: result.continues, continueRate: result.continueRate,
  averageSeconds: result.averageSeconds, failures: result.failures, timeouts: result.timeouts,
  depthBreakdown: Object.fromEntries([...new Set(result.samples.map(s => s.depth))]
    .sort((a, b) => a - b).map(d => [d, result.samples.filter(s => s.depth === d).length])),
  reasons: Object.fromEntries([...new Set(result.samples.map(s => s.reason))]
    .map(r => [r, result.samples.filter(s => s.reason === r).length])),
  averageTicks: result.samples.reduce((sum, s) => sum + s.ticks, 0) / result.samples.length,
  maxTicks: Math.max(...result.samples.map(s => s.ticks)),
  shortest: sec(result.samples.slice().sort((a, b) => a.ticks - b.ticks)[0]),
  longest: sec(result.samples.slice().sort((a, b) => b.ticks - a.ticks)[0])
}, null, 2));
