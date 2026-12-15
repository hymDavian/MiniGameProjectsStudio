/**
 * 属性维度自测：装备上的 hp / 暴击 / 暴伤 / 吸血。
 * 覆盖：汇总与上限、进 maxHp、词条掷点不归零、词条池规模。
 *
 * 跑法：node tools/test-attributes.mjs
 */
import * as L from '../logic.js';
import * as Affix from '../kits/AffixKit.js';
import { AFFIXES } from '../data/affixes.js';

const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail });
}

const ctx = { seed: 4242, players: [{ id: 'p1', name: '林川' }] };
let state = L.setup(ctx, ctx.players);

// ---------- 1. 词条池规模 ----------
const pool = Object.values(AFFIXES);
check('affix_pool_16', pool.length >= 15, `${pool.length} 条`);
const stats = new Set(pool.map((a) => a.stat));
check('affix_stats_cover_new', ['hp', 'crit', 'critMul', 'lifesteal'].every((s) => stats.has(s)), [...stats].join(','));

// ---------- 2. 掷点：百分比词条不能四舍五入成 0 ----------
let badRoll = null;
const rnd = (() => { let s = 7; return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); })();
for (let i = 0; i < 200; i += 1) {
  const rolled = Affix.generateAffixedItem(rnd, { ilvl: 20, rarity: 'legendary' });
  for (const a of rolled.affixes) {
    if (['crit', 'critMul', 'lifesteal', 'spd', 'eliteMul'].includes(a.stat) && !(a.roll > 0)) {
      badRoll = `${a.affixId}=${a.roll}`;
    }
  }
}
check('percent_roll_not_zero', !badRoll, badRoll || 'all > 0');

// ---------- 3. 汇总与上限 ----------
const itemId = 'test_attr_plate';
L.registerItemDef({
  id: itemId,
  name: '测试·嗜血甲',
  slot: 'armor',
  category: 'equip',
  statMods: { def: 2, hp: 20, crit: 0.9, critMul: 2, lifesteal: 0.5 },
  passiveAbilities: [],
  rarity: 'rare',
  ilvl: 10,
  sellPrice: 30,
});
state.heroes.lin.equip.armor = itemId;
const pow = L.unitPower(state.heroes.lin, state.heroes.lin.equip);
check('crit_capped', pow.crit === 0.6, String(pow.crit));
check('critmul_capped', pow.critMul === 1.2, String(pow.critMul));
check('lifesteal_capped', pow.lifesteal === 0.3, String(pow.lifesteal));

// ---------- 4. 生命词条抬 maxHp（且不反复叠加） ----------
state.heroes.lin.equip.armor = null;
const baseMax = state.heroes.lin.maxHp | 0;
state.bag[itemId] = 1;
state = L.applyAction(state, state.selfId, { type: 'equip', itemId, heroId: 'lin' }, ctx);
const afterMax = state.heroes.lin.maxHp | 0;
check('hp_bonus_applied', afterMax === baseMax + 20, `${baseMax} -> ${afterMax}`);
check('hp_bonus_keeps_full', (state.heroes.lin.hp | 0) === afterMax, `hp ${state.heroes.lin.hp}`);

// 跑几帧 tick，确认不叠加
for (let t = 1; t <= 30; t += 1) state = L.applyAction(state, state.selfId, { type: 'tick' }, { tick: t, now: t * 16 });
const settled = state.heroes.lin.maxHp | 0;
check('hp_no_stacking', settled === baseMax + 20, `${settled}`);

// 卸下后回落
state = L.applyAction(state, state.selfId, { type: 'unequip', slot: 'armor', heroId: 'lin' }, ctx);
check('hp_bonus_removed', (state.heroes.lin.maxHp | 0) === baseMax, `${state.heroes.lin.maxHp}`);

// ---------- 汇总 ----------
const pass = results.filter((r) => r.pass).length;
for (const r of results) console.log(`${r.pass ? '✓' : '✗'} ${r.name}${r.pass ? '' : ` — ${r.detail}`}`);
console.log(`\n属性维度自测：${pass}/${results.length} 通过`);
process.exit(pass === results.length ? 0 : 1);
