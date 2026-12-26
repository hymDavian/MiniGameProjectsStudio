const base = {
    waves: { at: [42, 100], sizes: [3, 4] },
    enemy: { hpMul: 1.05, attackMul: 1.04, outpostHp: 1180, nestHp: 2480, outpostGuard: 2, nestGuard: 1 },
    start: { gold: 200, wood: 95, workers: 2 },
    reward: { medals: 1 },
};

export const BONE_LEGION_LEVELS = [
    Object.assign({}, base, { id: 1, name: '墓场苏醒', variant: '清算', brief: '在墓园拔起第一面前哨。', objective: { type: 'destroy', target: 'outpost' }, tip: '掘墓工不采矿伐木，只收尸体运回王城换成金木石粮。骷髅兵需消耗尸体招募；食尸鬼与英雄会就近收尸。墓场会持续产出尸体。' }),
    Object.assign({}, base, { id: 2, name: '蚕食边境', variant: '占矿', brief: '占下边境矿点。', objective: { type: 'capture', target: 'mine', seconds: 75 }, waves: { at: [28, 58], sizes: [3, 4], raidKeep: 1, stage: 'outpost' } }),
    Object.assign({}, base, { id: 3, name: '瘟疫散布', variant: '夜雾', brief: '浓雾中拆掉前哨。', fog: 'dense', objective: { type: 'destroy', target: 'outpost' }, tip: '尸巫攻击会叠侵蚀瘟疫，可持续掉血并传染。' }),
    Object.assign({}, base, { id: 4, name: '围点打援', variant: '坚守', brief: '顶住王庭援军。', objective: { type: 'survive', seconds: 165 }, waves: { at: [22, 70, 120], sizes: [4, 5, 5] }, heroUnlock: 'lich' }),
    Object.assign({}, base, { id: 5, name: '围王庭', variant: '双线', brief: '双线推进前哨与主寨。', objective: { type: 'destroy', target: 'nest' }, waves: { at: [38, 95, 145], sizes: [4, 5, 6] }, enemy: { hpMul: 1.18, attackMul: 1.08, outpostHp: 1320, nestHp: 2650, outpostGuard: 3, nestGuard: 2 } }),
    Object.assign({}, base, { id: 6, name: '联军反攻', variant: '末战', brief: '顶住联军反攻并摧毁远征寨。', objective: { type: 'destroy', target: 'nest' }, waves: { at: [32, 88, 135], sizes: [5, 6, 7] }, enemy: { hpMul: 1.32, attackMul: 1.12, outpostHp: 1480, nestHp: 2900, outpostGuard: 3, nestGuard: 3 }, reward: { medals: 2 }, heroUnlock: 'banshee-queen' }),
];

export const BONE_LEGION_SIDE_MISSIONS = BONE_LEGION_LEVELS.map((level, i) => [
    level.name, '清扫墓园周边。', 'visit', { wood: 28 + i * 4 },
]);