// Node 下纯规则回归运行器（浏览器自测页之外的本地入口）。
// 用法：node tests/node-run.mjs
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runRuleTests } from './run-tests.js';
import { runHomeTests } from './home-tests.js';
import { runExpeditionTests } from './expedition-tests.js';
import { runCommerceTests } from './commerce-tests.js';
import { runCodexTests } from './codex-tests.js';
import { runDiscoveryIntegrationTests } from './discovery-integration-tests.js';
import { runFortifyTests } from './fortify-tests.js';
import { runSpeedTests } from './speed-tests.js';
import { runExploreUiTests } from './explore-ui-tests.js';
import { runRoomArenaTests } from './room-arena-tests.js';
import { runChestFxTests } from './chest-fx-tests.js';
import { runFeedbackFxTests } from './feedback-fx-tests.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

/** 把 publicAsset 在 Node 下生成的绝对路径映射回 public/data/*.json。 */
async function fileFetcher(url) {
  const match = String(url).match(/data\/([^?#]+)$/);
  if (!match) throw new Error(`NODE_FETCH_BAD_URL: ${url}`);
  const body = await readFile(join(root, 'public', 'data', match[1]), 'utf8');
  return { ok: true, status: 200, json: async () => JSON.parse(body) };
}

const { loadCatalog } = await import('../src/config/emberCatalog.js');
const catalog = await loadCatalog(fileFetcher);

const suites = {
  run: await runRuleTests({ catalog }),
  home: runHomeTests(),
  expedition: runExpeditionTests(),
  commerce: await runCommerceTests(),
  codex: await runCodexTests(catalog),
  discovery: runDiscoveryIntegrationTests(catalog),
  fortify: runFortifyTests(),
  speed: runSpeedTests(),
  exploreUi: runExploreUiTests(),
  roomArena: runRoomArenaTests(),
  chestFx: runChestFxTests(),
  feedbackFx: runFeedbackFxTests(),
};

let failedTotal = 0;
for (const [name, report] of Object.entries(suites)) {
  const failed = report.results ? report.results.filter(item => !item.ok) : [];
  failedTotal += failed.length;
  console.log(`${name}: ${report.passed ?? report.results?.length - failed.length}/${report.total ?? report.results?.length} 通过, 失败 ${failed.length}`);
  for (const item of failed) console.log(`  ✗ ${item.name} — ${item.error || item.message}`);
}
process.exit(failedTotal === 0 ? 0 : 1);
