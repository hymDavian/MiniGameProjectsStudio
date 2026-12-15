/**
 * 每章挑战 BOSS（E6）：主线头目后解锁，可重复，不影响通关。
 */

export const CHALLENGES = {
  1: {
    id: 'echo_vanguard',
    name: '回响·血色先锋',
    blurb: '镜影更凶，崖边击退，二阶段双精英。',
    unlockFlag: 'boss1',
    doneFlag: 'challenge1',
    pocketId: 'pk_north_shelf',
    mech: 'knockback',
    stars: 3,
    hpMul: 1.5,
    atkMul: 1.3,
    xp: 120,
    gold: 70,
  },
  2: {
    id: 'fog_warden',
    name: '雾渊看守者',
    blurb: '浓雾周期压境，只打发光核心最稳。',
    unlockFlag: 'boss2',
    doneFlag: 'challenge2',
    pocketId: 'pk_ridge_south',
    mech: 'fog_core',
    stars: 3,
    hpMul: 1.45,
    atkMul: 1.25,
    xp: 130,
    gold: 75,
  },
  3: {
    id: 'rust_warden',
    name: '锈蚀狱长',
    blurb: '毒层叠压，牢笼涌出增援。',
    unlockFlag: 'boss3',
    doneFlag: 'challenge3',
    pocketId: 'pk_shaft_south',
    mech: 'poison_adds',
    stars: 4,
    hpMul: 1.55,
    atkMul: 1.28,
    xp: 140,
    gold: 80,
  },
  4: {
    id: 'blood_heir',
    name: '未名血嗣',
    blurb: '侧台拉扯；地狱再加禁疗脉动。',
    unlockFlag: 'boss4',
    doneFlag: 'challenge4',
    pocketId: 'pk_wing_north',
    mech: 'split_pull',
    stars: 4,
    hpMul: 1.6,
    atkMul: 1.35,
    xp: 160,
    gold: 90,
  },
};

export function defForChapter(ch) {
  return CHALLENGES[ch] || null;
}

export function isUnlocked(state, def) {
  if (!def) return false;
  if (state.instanceCleared) return true;
  return !!(state.flags?.[def.unlockFlag] || state.flags?.[def.doneFlag]);
}

export function gateLabel(state, def) {
  if (!def) return '挑战门';
  if (!isUnlocked(state, def)) return '挑战门·封印';
  if (state.enemies?.some((e) => e.alive && e.challengeBoss)) return '挑战中';
  return `挑战·${def.name}`;
}

/** 从蓝图侧袋取落点；找不到则用誓石偏置 */
export function resolveAnchor(state, def, oathstonePos) {
  const pockets = state.mapBlueprint?.sidePockets || [];
  const hit = pockets.find((p) => p.id === def.pocketId) || pockets[pockets.length - 1];
  if (hit) {
    const pt = hit.spawnPoints?.[0] || hit;
    return { x: pt.x, z: pt.z, regionId: hit.region };
  }
  const o = oathstonePos(state);
  return { x: o.x + 4, z: o.z + 3, regionId: null };
}

export const CHAPTER_LORE = {
  1: [
    { flag: 'gateOpen', text: '暮村北门洞开，磨坊河岸的腥风扑面。' },
    { flag: 'landedFord', text: '渡口登陆。锤卫凯恩在东岸等着。' },
    { flag: 'ch1Done', text: '血色先锋倒下。血契残页落入小队掌心。' },
  ],
  2: [
    { flag: 'fogCleared', text: '烽火撕开浓雾，吊桥对岸终于可见。' },
    { flag: 'bridgeFixed', text: '绞盘咬合，夜戍吊桥落下。' },
    { flag: 'ch2Done', text: '峡谷领主崩裂。前线暂时稳住了。' },
  ],
  3: [
    { flag: 'elevatorOpen', text: '竖井闸再度升降，矿道深处传来水声。' },
    { flag: 'floodDrained', text: '抽水泵轰鸣，淹水退去。' },
    { flag: 'ch3Done', text: '监工倒在锈蚀矿脉。人质得以脱困。' },
  ],
  4: [
    { flag: 'moatOpen', text: '水闸开启，内院的血色石廊显露。' },
    { flag: 'sanctumOpen', text: '双印合璧，血门裂开。' },
    { flag: 'ch4Done', text: '祭主倒下。血契却并未完全熄灭。' },
  ],
};
