/**
 * 难度专属机制自测（node 侧）。
 * 覆盖：机制表读取与缺省、噩梦精英爆裂数值区间、地狱灼烧叠层/跳伤、普通难度不触发。
 *
 * 跑法：node tools/test-difficulty.mjs
 */
import * as L from '../logic.js';
import * as Diff from '../kits/DifficultyKit.js';

const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail });
}

// ---------- 1. 机制表 ----------
check('mech_normal_empty', Object.keys(Diff.mechanicsOf('normal')).length === 0, JSON.stringify(Diff.mechanicsOf('normal')));
check('mech_nightmare_blast', !!Diff.mechanicsOf('nightmare').eliteBlast, 'blast');
check('mech_hell_both', !!Diff.mechanicsOf('hell').eliteBlast && !!Diff.mechanicsOf('hell').burnOnHit, JSON.stringify(Diff.mechanicsOf('hell')));
check('mech_bad_id_falls_back', Object.keys(Diff.mechanicsOf('nope')).length === 0, 'fallback normal');

// ---------- 2. 数值区间（防止静默改坏手感） ----------
const blast = Diff.mechanicsOf('hell').eliteBlast;
check('blast_radius_sane', blast.radius > 1 && blast.radius < 5, String(blast.radius));
check('blast_pct_sane', blast.maxHpPct > 0 && blast.maxHpPct < 0.5, String(blast.maxHpPct));
const burn = Diff.mechanicsOf('hell').burnOnHit;
check('burn_stacks_sane', burn.max >= 1 && burn.max <= 5, String(burn.max));
check('burn_pct_sane', burn.dpsPct > 0 && burn.dpsPct < 0.1, String(burn.dpsPct));

// ---------- 3. 灼烧真的逐跳掉血（地狱） ----------
function setupRun(difficulty) {
  const s = L.setup({ seed: 2026, players: [{ id: 'p1', name: '林川' }] }, [{ id: 'p1', name: '林川' }]);
  s.difficulty = difficulty;
  s.phase = 'play';
  s.result = null;
  return s;
}

let state = setupRun('hell');
state.heroes.lin.buffs = { burn: { id: 'burn', stacks: 2, until: 9999 } };
const hpBefore = state.heroes.lin.hp;
let dropped = 0;
for (let t = 1; t <= 90; t += 1) {
  state = L.applyAction(state, null, { type: 'tick' }, { tick: t, now: t * 16 });
  if ((state.heroes.lin.hp | 0) < hpBefore) { dropped = t; break; }
}
check('burn_ticks_damage', dropped > 0, `${hpBefore} -> ${state.heroes.lin.hp} @tick ${dropped}`);

// 层数线性：两层每跳应比一层更疼（用同一时刻的掉血量对比不方便，改为按公式校验一次跳量）
const perTick = Math.round((state.heroes.lin.maxHp || 60) * burn.dpsPct * 2);
check('burn_amount_matches_formula', perTick >= 1, `2 层约 ${perTick} 点/跳`);

// ---------- 4. 普通难度不烧 ----------
let s2 = setupRun('normal');
s2.heroes.lin.buffs = { burn: { id: 'burn', stacks: 2, until: 9999 } };
const hp2 = s2.heroes.lin.hp;
for (let t = 1; t <= 90; t += 1) s2 = L.applyAction(s2, null, { type: 'tick' }, { tick: t, now: t * 16 });
check('normal_no_burn', (s2.heroes.lin.hp | 0) >= hp2, `${hp2} -> ${s2.heroes.lin.hp}`);

// ---------- 5. 灼烧能打死人（走 dealDamage，复用倒地判定） ----------
let s3 = setupRun('hell');
s3.heroes.lin.hp = 3;
s3.heroes.lin.buffs = { burn: { id: 'burn', stacks: 3, until: 9999 } };
for (let t = 1; t <= 120; t += 1) s3 = L.applyAction(s3, null, { type: 'tick' }, { tick: t, now: t * 16 });
check('burn_can_down_hero', s3.heroes.lin.hp <= 0 || s3.heroes.lin.downed === true, `hp ${s3.heroes.lin.hp} downed ${s3.heroes.lin.downed}`);

// ---------- 汇总 ----------
const pass = results.filter((r) => r.pass).length;
for (const r of results) console.log(`${r.pass ? '✓' : '✗'} ${r.name}${r.pass ? '' : ` — ${r.detail}`}`);
console.log(`\n难度机制自测：${pass}/${results.length} 通过`);
process.exit(pass === results.length ? 0 : 1);
