// 2000 趟代理回归汇总：继续率 / 时长 / 深度分布 / 结局原因 / 稳定度分档。
// 用法：node tests/regression-summary.mjs [趟数]
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
async function fileFetcher(url) {
  const match = String(url).match(/data\/([^?#]+)$/);
  const body = await readFile(join(root, 'public', 'data', match[1]), 'utf8');
  return { ok: true, status: 200, json: async () => JSON.parse(body) };
}
const { loadCatalog } = await import('../src/config/emberCatalog.js');
const { createRegressionRunner } = await import('./run-tests.js');
const catalog = await loadCatalog(fileFetcher);
const count = Math.max(1, Number(process.argv[2] || 2000));
const runner = createRegressionRunner(catalog, count);
const res = runner.step(count);

const depthDist = {}; const reasonDist = {};
for (const s of res.samples) {
  depthDist[s.depth] = (depthDist[s.depth] || 0) + 1;
  reasonDist[s.reason] = (reasonDist[s.reason] || 0) + 1;
}
const scores = [];
for (const s of res.samples) for (const p of (s.probe || [])) if (Number.isFinite(p.score)) scores.push(p.score);
const band = { safe: 0, risk: 0, danger: 0 };
for (const v of scores) { if (v >= 1.3) band.safe += 1; else if (v >= .9) band.risk += 1; else band.danger += 1; }
const secs = res.samples.map(s => s.ticks / 60);
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;

// 失败样本临终诊断：波次 / 核心血量 / 塔阵 / 峰值敌人
const fails = res.samples.filter(s => s.reason === 'failure');
const failWave = {}; const failCore = { zero: 0, low: 0, mid: 0 }; const failTowers = {}; let failPeak = [];
for (const s of fails) {
  const last = (s.probe || []).slice(-1)[0] || {};
  failWave[last.wave] = (failWave[last.wave] || 0) + 1;
  const c = last.core ?? 0;
  if (c <= 0) failCore.zero += 1; else if (c < 120) failCore.low += 1; else failCore.mid += 1;
  const t = last.towers || '(无塔)';
  failTowers[t] = (failTowers[t] || 0) + 1;
  failPeak.push(s.peakEnemies);
}
const topTowers = Object.entries(failTowers).sort((a, b) => b[1] - a[1]).slice(0, 8);
console.log(`\n失败诊断（${fails.length} 趟）`);
console.log('失败波次=', Object.entries(failWave).sort((a, b) => a[0] - b[0]).map(([w, n]) => `w${w}:${n}`).join('  '));
console.log('临终核心=', `归零:${failCore.zero} 低血(<120):${failCore.low} 中血:${failCore.mid}`);
console.log('峰值敌人: 平均=', (failPeak.length ? avg(failPeak) : 0).toFixed(1), ' 最大=', Math.max(0, ...failPeak));
console.log('失败塔阵 TOP=', topTowers.map(([t, n]) => `${t}×${n}`).join('  '));

console.log(`趟数=${res.count} 规则版本=${res.ruleVersion} 策略=${res.policy}`);
console.log(`继续率=${res.continueRate == null ? '—' : (res.continueRate * 100).toFixed(2)}%（决策 ${res.decisions} 次 / 继续 ${res.continues} 次）`);
console.log(`平均时长=${avg(secs).toFixed(1)}s  失败=${res.failures}（${(res.failures / res.count * 100).toFixed(2)}%） 超时=${res.timeouts}`);
console.log('深度分布=', Object.entries(depthDist).sort((a, b) => a[0] - b[0]).map(([d, n]) => `d${d}:${n}`).join('  '));
console.log('结局分布=', Object.entries(reasonDist).map(([r, n]) => `${r}:${n}`).join('  '));
console.log(`稳定度采样=${scores.length} 档: safe(≥1.3)=${band.safe} risk(≥.9)=${band.risk} danger(<.9)=${band.danger}`);
console.log('注：代理自动机结果，不代表真人选择或可解性证明。');
