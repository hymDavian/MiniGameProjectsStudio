// 单趟数值诊断：复刻回归自动机，打印每局选择相位的稳定性/资源/塔等级与结局。
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ruleTestLayout } from './run-tests.js';
import { createRun, commandRun, stepRun, estimateStability, quoteSettlement } from '../src/systems/run/index.js';
import { packCargo } from '../src/systems/cargo/index.js';
import { createProfile, deriveHome, deriveHero } from '../src/systems/home/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
async function fileFetcher(url) {
  const match = String(url).match(/data\/([^?#]+)$/);
  const body = await readFile(join(root, 'public', 'data', match[1]), 'utf8');
  return { ok: true, status: 200, json: async () => JSON.parse(body) };
}
const { loadCatalog } = await import('../src/config/emberCatalog.js');
const catalog = await loadCatalog(fileFetcher);
const count = Math.min(60, Number(process.argv[2] || 12));

function towerBrief(run) {
  return run.towers.map(t => `${t.kind.slice(0, 3)}L${t.level}(${Math.round(t.hp)}/${t.maxHp})`).join(' ');
}
for (let index = 0; index < count; index += 1) {
  const profile = createProfile();
  const tier = index % 3;
  profile.progress.runs = tier === 0 ? 0 : 3;
  profile.progress.tutorial = tier === 0 ? 0 : 4;
  profile.tech.ringCapacity = tier; profile.tech.stack = tier;
  const run = createRun({ id: `regression:${index}`, seed: `regression-v1-${index}`, pointId: 'ruins', catalog,
    profile, stats: deriveHome(profile), hero: deriveHero(profile), layout: ruleTestLayout() });
  const plan = ['arrow', 'arrow', 'frost', 'cannon'];
  run.slots.filter(s => !s.locked && s.enabled !== false).slice(0, 4).forEach((slot, i) => {
    if (plan[i]) commandRun(run, { type: 'build', slotId: slot.id, kind: plan[i] }, catalog);
  });
  commandRun(run, { type: 'start' }, catalog);
  const spendUpgrades = () => {
    for (const tower of run.towers.filter(t => t.hp > 0 && t.level < 3).sort((a, b) => a.level - b.level || a.id.localeCompare(b.id))) {
      commandRun(run, { type: 'upgrade', slotId: tower.slotId }, catalog);
    }
    if (!run.towers.some(t => t.kind === 'repair')) {
      const free = run.slots.find(s => !s.locked && s.enabled !== false && !run.towers.some(t => t.slotId === s.id));
      if (free) commandRun(run, { type: 'build', slotId: free.id, kind: 'repair' }, catalog);
    }
  };
  let guard = 0; const trail = [];
  while (!run.terminalLocked && guard < 36000) {
    if (run.phase === 'defense') {
      spendUpgrades(); const stepped = stepRun(run, 120, catalog); guard += stepped.ticks;
      if (guard % 1200 < 120) {
        const towerHp = run.towers.reduce((s, t) => s + Math.max(0, t.hp), 0);
        trail.push(`   snap t=${(run.tick / 60).toFixed(0)}s wave=${run.waveIndex} alive=${run.enemies.filter(e => e.hp > 0).length} towerHp=${Math.round(towerHp)} core=${Math.round(run.core.hp)}`);
      }
    }
    else if (run.phase === 'choice') {
      const pack = packCargo(run); const stability = estimateStability(run, catalog);
      const worth = !run.firstWindowOnlyExtract && run.depth < 5 && stability.score >= .95 && pack.used < pack.capacity && run.core.hp / run.core.maxHp > .45;
      trail.push(`d${run.depth} score=${stability.score.toFixed(2)} dps=${stability.dps.toFixed(0)} hpNext=${stability.hpNext} core=${(run.core.hp / run.core.maxHp).toFixed(2)} pack=${pack.used}/${pack.capacity} temp=${JSON.stringify(run.temporary)} ${worth ? 'CONTINUE' : 'EXTRACT'}`);
      if (!worth) quoteSettlement(run, run.profileSnapshot, 'extract');
      else { commandRun(run, { type: 'continue' }, catalog); }
    } else if (run.phase === 'relicChoice') {
      const chosen = run.offers.map(id => catalog.relics.find(r => r.id === id)).sort((a, b) => Number(b.series === 'offense') - Number(a.series === 'offense') || a.id.localeCompare(b.id, 'en'))[0];
      if (!chosen || !commandRun(run, { type: 'relic', id: chosen.id, smelt: run.relics.length >= 6 }, catalog).ok) break;
    } else if (run.phase === 'incident') {
      const definition = catalog.incidents.find(item => item.id === run.incident.id);
      let accepted = false;
      for (const option of definition.options.map((o, i) => ({ option: o, index: i })).sort((a, b) => Number(b.option.skip) - Number(a.option.skip))) {
        if (commandRun(run, { type: 'incident', index: option.index }, catalog).ok) { accepted = true; break; }
      }
      if (!accepted) break;
    } else break;
  }
  console.log(`#${index} ${run.result.reason} depth=${run.depth} sec=${(run.tick / 60).toFixed(1)} alive=${run.enemies.filter(e => e.hp > 0).length} towers=[${towerBrief(run)}]`);
  for (const line of trail) console.log('   ' + line);
}
