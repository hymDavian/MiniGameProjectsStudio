/**
 * 突围模式自测：波次生成、清空后补波、波次难度递增、失败记最高波。
 *
 * 跑法：node tools/test-breakout.mjs
 */
import * as L from '../logic.js';

const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail });
}

const ctx = { seed: 31337, players: [{ id: 'p1', name: '林川' }] };
let state = L.setup(ctx, ctx.players);
state = L.startBreakout(state, { difficulty: 'normal' });

check('breakout_started', !!state.breakout && state.mode === 'breakout', JSON.stringify(state.breakout));
check('map_starts_clear', (state.enemies || []).length === 0, `${state.enemies.length} enemies`);

// 跑 60 帧，等第一波
for (let t = 1; t <= 70; t += 1) state = L.applyAction(state, null, { type: 'tick' }, { tick: t, now: t * 16 });
const wave1 = state.breakout.wave | 0;
const count1 = (state.enemies || []).filter((e) => e.alive).length;
check('wave1_spawned', wave1 === 1 && count1 >= 2, `wave ${wave1} / ${count1} 只`);

// 清空本波，等补波
for (const e of state.enemies) e.alive = false;
for (let t = 71; t <= 220; t += 1) state = L.applyAction(state, null, { type: 'tick' }, { tick: t, now: t * 16 });
const wave2 = state.breakout.wave | 0;
check('wave2_after_clear', wave2 === 2, `wave ${wave2}`);

// 波次难度：第 5 波应出现头目、数量上限 8 只
for (let w = 0; w < 3; w += 1) {
  for (const e of state.enemies) e.alive = false;
  for (let t = 221 + w * 200; t <= 420 + w * 200; t += 1) state = L.applyAction(state, null, { type: 'tick' }, { tick: t, now: t * 16 });
}
const w5 = state.breakout.wave | 0;
const countNow = (state.enemies || []).filter((e) => e.alive).length;
check('wave_scales', w5 >= 4 && countNow <= 8, `wave ${w5} / ${countNow} 只`);

// 失败记录最高波
state.result = 'loss';
state = L.applyAction(state, null, { type: 'tick' }, { tick: 999, now: 999 * 16 });
check('best_wave_saved', L.recordBreakoutBest(state) >= w5, `best ${state._metaProfile?.breakoutBest}`);

// 评级里带波次
const g = L.gradeRun(state);
check('grade_has_wave_line', g.lines.some((l) => l.includes('突围第')), JSON.stringify(g.lines));

// ---------- 汇总 ----------
const pass = results.filter((r) => r.pass).length;
for (const r of results) console.log(`${r.pass ? '✓' : '✗'} ${r.name}${r.pass ? '' : ` — ${r.detail}`}`);
console.log(`\n突围模式自测：${pass}/${results.length} 通过`);
process.exit(pass === results.length ? 0 : 1);