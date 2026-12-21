// 无尽裂缝：层数驱动难度，守卫掉出通关小路。不进 AREAS 表，运行时按层生成。
export const RIFT_LOOT = ['steel', 'frost', 'mithril', 'starfall'];

// 一章 BOSS 打完后在营地解锁：裂缝是长线玩法，不必等三章全通才能见到
export function riftUnlocked(world) {
  return !!(world.chaptersDone && world.chaptersDone.length > 0);
}

// 第 1 层作为入门层，倍率从第 2 层开始累加
export function floorHpMul(floor) {
  return 1 + 0.15 * Math.max(0, floor - 1);
}

export function floorDmgMul(floor) {
  return 1 + 0.1 * Math.max(0, floor - 1);
}

export function isBossFloor(floor) {
  return floor % 5 === 0;
}

// 每 5 层一个 BOSS，按 凝卫 → 爆核 → 终末构造 轮换
export function riftBoss(floor) {
  const order = ['warden', 'core', 'construct'];
  const i = Math.floor(floor / 5) - 1;
  return order[((i % 3) + 3) % 3];
}

// 每 10 层材料档位上限 +1，封顶星陨；深层会混入下一档
export function riftLoot(floor) {
  const tier = Math.min(RIFT_LOOT.length - 1, Math.floor((floor - 1) / 10));
  return tier > 0 ? [RIFT_LOOT[tier], RIFT_LOOT[tier - 1]] : [RIFT_LOOT[0]];
}

// 每层 2–4 波，人数随层数上涨
export function riftWaveCount(floor) {
  return 2 + ((floor - 1) % 3);
}

export function makeRiftArea(floor) {
  const extra = Math.floor(floor / 8);
  const waves = riftWaveCount(floor);
  let list;
  if (floor === 1) {
    // 入门层：只有一个守卫，教会“打守卫开路”
    list = [[{ type: 'elite', guard: true, count: 1 }]];
  } else {
    list = [];
    for (let i = 0; i < waves; i += 1) {
      const type = i % 2 === 1 ? 'ranged' : 'melee';
      if (i === 0) {
        // 守卫站在最前：想速通就打它，想刷材料再清后面几波
        list.push([{ type: 'elite', guard: true, count: 1 }, { type: type, count: 1 + extra }]);
      } else {
        list.push([{ type: type, count: 2 + extra }]);
      }
    }
  }
  if (isBossFloor(floor)) list.push([{ type: 'boss', boss: riftBoss(floor), count: 1 }]);
  return {
    id: 'rift-' + floor,
    chapter: 0,
    rift: true,
    floor: floor,
    name: '无尽裂缝 · 第 ' + floor + ' 层',
    subtitle: '第 ' + floor + ' 层',
    hint: '打掉带金环的守卫，它会掉出一条小路。剩下的清不清由你。',
    loot: riftLoot(floor),
    station: { x: 0.5, y: 0.83 },
    waves: list,
  };
}
