// 探险战斗舞台契约：作战单位只应出现在不被 UI 遮挡的中央区域。
import { ROOM_ARENA, ROOM_SIZE, roomArenaPoint } from '../src/adapters/roomArena.js';
import { createExpedition, getNodeChoices, chooseNode, stepRoom } from '../src/systems/expedition/index.js';

const W = 1920, H = 1080;
const hero = { name: '探索者', level: 1, hp: 100, maxHp: 100 };
const inside = p => p.x >= ROOM_ARENA.x && p.x <= ROOM_ARENA.x + ROOM_ARENA.w &&
  p.y >= ROOM_ARENA.y && p.y <= ROOM_ARENA.y + ROOM_ARENA.h;

function battleExpedition() {
  for (let seed = 0; seed < 24; seed++) {
    const exp = createExpedition('arena-seed-' + seed, hero);
    const node = getNodeChoices(exp).find(item => item.type === 'battle' || item.type === 'shortcut');
    if (node && chooseNode(exp, node.id, 1).ok) return exp;
  }
  return null;
}

export function runRoomArenaTests() {
  const results = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const equal = (actual, expected, message) =>
    assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}：${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
  function test(name, execute) {
    try { execute(); results.push({ name, ok: true }); }
    catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
  }

  test('舞台位于画布中央且避开上下 UI 带', () => {
    assert(ROOM_ARENA.x >= 0 && ROOM_ARENA.x + ROOM_ARENA.w <= W, '舞台横向在画布内');
    assert(ROOM_ARENA.y > H * 0.30 && ROOM_ARENA.y + ROOM_ARENA.h < H * 0.80,
      '舞台纵向应落在顶部面板之下、底部告警之上');
    assert(ROOM_ARENA.w > W * 0.7, '舞台应足够宽');
  });

  test('任意坐标都被钳进舞台，scale 为正', () => {
    for (const [x, y] of [[-9999, -9999], [99999, 99999], [0, 0], [960, 540], [NaN, undefined]]) {
      const p = roomArenaPoint(x, y);
      assert(inside(p), `(${x},${y}) 应钳进舞台`);
      assert(Number.isFinite(p.scale) && p.scale > 0, 'scale 为正有限值');
    }
  });

  test('房间尺寸与规则层约定一致', () => {
    const exp = battleExpedition();
    assert(exp, '应能进入战斗节点');
    equal([exp.room.width, exp.room.height], [ROOM_SIZE.width, ROOM_SIZE.height], '房间尺寸');
  });

  test('整场战斗里英雄与敌人坐标映射后都不出舞台', () => {
    const exp = battleExpedition();
    assert(exp, '应能进入战斗节点');
    let samples = 0;
    for (let tick = 0; tick < 3600 && exp.stage === 'room'; tick += 1) {
      stepRoom(exp, 1);
      assert(inside(roomArenaPoint(exp.room.roomX, exp.room.roomY, exp.room)), `英雄在第 ${tick} tick 出舞台`);
      for (const enemy of exp.room.enemies || []) {
        assert(inside(roomArenaPoint(enemy.x, enemy.y, exp.room)), `敌人 ${enemy.id} 在第 ${tick} tick 出舞台`);
      }
      samples += 1;
    }
    assert(samples > 10, '战斗应实际推进过若干 tick');
  });

  test('自定义房间尺寸仍映射到同一舞台', () => {
    for (const room of [{ width: 480, height: 270 }, { width: 1920, height: 1080 }]) {
      const a = roomArenaPoint(0, 0, room), b = roomArenaPoint(room.width, room.height, room);
      equal([a.x, a.y], [ROOM_ARENA.x, ROOM_ARENA.y], '房间原点落在舞台左上角');
      equal([b.x, b.y], [ROOM_ARENA.x + ROOM_ARENA.w, ROOM_ARENA.y + ROOM_ARENA.h], '房间右下角落在舞台右下角');
    }
  });

  return { passed: results.filter(item => item.ok).length, total: results.length, results };
}
