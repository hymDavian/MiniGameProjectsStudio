// 开箱演出回归：阶段、掉落范围、确定性、收益派生与过场 UI 契约。
import {
  CHEST_FX_MS, CHEST_SHAKE_MS, CHEST_BURST_MS, CHEST_STAGE,
  chestDropPlan, chestPerformance, chestLoot, chestCaption, hashSeed
} from '../src/adapters/chestPerformance.js';
import { ROOM_ARENA } from '../src/adapters/roomArena.js';
import { exploration } from '../src/ui/emberExplore.js';
import { CHESTS, chooseNode, createExpedition, getNodeChoices } from '../src/systems/expedition/index.js';

const ui = { assetUrl: () => '' };
const hero = { name: '探索者', level: 1, hp: 100, maxHp: 100 };
const fx = (elapsedMs, extra = {}) => ({
  id: 'chest:test', roomName: '远古宝箱', elapsedMs, durationMs: CHEST_FX_MS,
  seed: hashSeed('chest:test'), loot: [
    { icon: 'item_treasure_06', label: '宝物' }, { icon: 'item_blueprint', label: '图纸' }
  ], ...extra
});
const inside = p => p.x >= ROOM_ARENA.x && p.x <= ROOM_ARENA.x + ROOM_ARENA.w &&
  p.y >= ROOM_ARENA.y && p.y <= ROOM_ARENA.y + ROOM_ARENA.h;

function collect(node, predicate, out = []) {
  if (node && typeof node === 'object') {
    if (node.attrs && predicate(node)) out.push(node);
    for (const child of node.children || []) collect(child, predicate, out);
  }
  return out;
}

/** 在若干种子里找一个能直接进入宝箱节点的远征。 */
function chestExpedition() {
  for (let seed = 0; seed < 60; seed++) {
    const exp = createExpedition('chest-ui-' + seed, hero);
    const node = getNodeChoices(exp).find(item => item.type === 'chest');
    if (node && chooseNode(exp, node.id, 1).ok && exp.room.type === 'chest') return exp;
  }
  return null;
}

export function runChestFxTests() {
  const results = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const equal = (actual, expected, message) =>
    assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}：${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
  function test(name, execute) {
    try { execute(); results.push({ name, ok: true }); }
    catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
  }

  test('阶段按 晃动→开盖→散落 单调推进，箱盖只在晃动后掀开', () => {
    equal(chestPerformance(fx(0)).phase, 'shake', '开场晃动');
    equal(chestPerformance(fx(CHEST_SHAKE_MS - 1)).phase, 'shake', '晃动末段');
    equal(chestPerformance(fx(CHEST_SHAKE_MS)).phase, 'burst', '开盖');
    equal(chestPerformance(fx(CHEST_BURST_MS)).phase, 'settle', '散落静置');
    equal(chestPerformance(fx(0)).lid, 0, '晃动时箱盖闭合');
    assert(chestPerformance(fx(CHEST_BURST_MS)).lid > .95, '开盖完成后箱盖应接近全开');
    assert(Math.abs(chestPerformance(fx(100)).shakeX) > 0, '晃动阶段应有位移');
    equal(chestPerformance(fx(CHEST_BURST_MS)).shakeX, 0, '不晃了');
    assert(chestPerformance(fx(CHEST_FX_MS)).fade < 1, '末尾进入淡出');
    assert(chestPerformance(fx(CHEST_FX_MS * 4)).elapsed === CHEST_FX_MS, '时间戳被夹在时长内');
  });

  test('晃动阶段不掉落，开盖后逐渐出现，末尾全部落地且都在舞台内', () => {
    equal(chestPerformance(fx(CHEST_SHAKE_MS - 1)).drops.length, 0, '晃动时还没有掉落');
    const mid = chestPerformance(fx(CHEST_BURST_MS - 100));
    assert(mid.drops.length > 2, '开盖后应已有若干材料飞出');
    const end = chestPerformance(fx(CHEST_FX_MS - 1));
    assert(end.drops.length >= 12, '末尾应有成堆散料');
    for (const drop of [...mid.drops, ...end.drops]) {
      assert(inside(drop), `掉落物 (${drop.x.toFixed(0)},${drop.y.toFixed(0)}) 不得跑出舞台`);
      assert(Number.isFinite(drop.alpha) && drop.alpha >= 0 && drop.alpha <= 1, '透明度有限');
    }
    assert(end.drops.every(drop => drop.landed), '演出结束前所有材料都已落地');
    for (const drop of chestDropPlan(fx(0))) assert(inside({ x: drop.landX, y: drop.landY }), '落点应在舞台内');
  });

  test('掉落计划确定：同 seed 同结果，换 seed 换散点', () => {
    equal(chestDropPlan(fx(0)), chestDropPlan(fx(0)), '同 seed 应逐帧一致');
    const a = chestDropPlan(fx(0)), b = chestDropPlan(fx(0, { seed: hashSeed('other') }));
    assert(a.some((drop, i) => drop.landX !== b[i].landX), '不同 seed 应产生不同散点');
    assert(a.filter(drop => drop.special).length === 2, '真实收益有 2 个高亮图标');
    assert(a.length >= 12 && a.length <= 18, '散料数量有界');
  });

  test('chestLoot 只从真实收益派生高亮图标，不编造数量', () => {
    equal(chestLoot(CHESTS.find(item => item.id === 'chest_ancient').reward),
      [{ icon: 'item_treasure_06', label: '宝物' }, { icon: 'item_blueprint', label: '图纸' }], '远古宝箱收益');
    equal(chestLoot({ materials: { metal: 12, crystal: 3 }, shards: 1 }),
      [{ icon: 'mat_crystal', label: '魔晶' }, { icon: 'mat_metal', label: '金属' },
        { icon: 'item_hero_shard', label: '英雄碎片' }], '材料收益按字典序');
    equal(chestLoot({}), [], '空收益无高亮物');
  });

  test('宝箱静置在舞台中央，旁白随阶段变化', () => {
    assert(CHEST_STAGE.x > ROOM_ARENA.x && CHEST_STAGE.x < ROOM_ARENA.x + ROOM_ARENA.w, '箱子在舞台横向中央');
    assert(CHEST_STAGE.y > ROOM_ARENA.y && CHEST_STAGE.y < ROOM_ARENA.y + ROOM_ARENA.h, '箱子在舞台纵向内');
    assert(chestCaption(fx(0)).includes('松动'), '晃动旁白');
    assert(chestCaption(fx(CHEST_BURST_MS)).includes('暂存'), '散落旁白');
  });

  test('过场 UI：有面板与收益 chip、进度条，且不含任何按钮命令', () => {
    const exp = chestExpedition();
    assert(exp, '应能进入宝箱节点');
    exp.stage = 'awaitWave'; // 接受之后规则层立刻离开 room，正是演出发生的时刻
    const view = {
      screen: 'playing', busy: false, paused: false,
      expedition: exp, chestFx: fx(CHEST_BURST_MS - 100),
      run: { phase: 'map', core: { hp: 100, maxHp: 100 }, cargo: { materials: {} }, towers: [], depth: 1 },
      battleStatus: {}, estimate: {}, service: {}, catalog: { balance: { enemies: [] } }
    };
    const tree = exploration(ui, view);
    const panels = collect(tree, node => node.attrs['aria-label'] === '远古宝箱 · 开启');
    assert(panels.length === 1, '应渲染开箱过场面板');
    const buttons = collect(tree, node => node.tag === 'button');
    const gameplay = buttons.filter(node => node.attrs.command?.type &&
      !['speed', 'pause', 'settings'].includes(node.attrs.command.type));
    assert(gameplay.every(node => node.attrs.disabled),
      '过场期间玩法按钮应全部禁用（控制器也会冻结命令），只留暂停/倍速外壳');
    assert(collect(tree, node => node.attrs['data-ui-id'] === 'chest-loot').length === 1, '应展示收益 chip');
    const fill = collect(tree, node => String(node.attrs.class || '').includes('em-chest-progress-fill'));
    assert(fill.length === 1 && String(fill[0].attrs.style.width).endsWith('%'), '进度条应随演出推进');
  });

  test('宝箱房间有开箱提示', () => {
    const exp = chestExpedition();
    assert(exp, '应能进入宝箱节点');
    const view = {
      screen: 'playing', busy: false, paused: false, expedition: exp,
      run: { phase: 'map', core: { hp: 100, maxHp: 100 }, cargo: { materials: {} }, towers: [], depth: 1 },
      battleStatus: {}, estimate: {}, service: {}, catalog: { balance: { enemies: [] } }
    };
    const tree = exploration(ui, view);
    assert(collect(tree, node => String(node.attrs.class || '').includes('em-chest-hint')).length === 1, '房间面板应有开箱提示');
  });

  return { passed: results.filter(item => item.ok).length, total: results.length, results };
}
