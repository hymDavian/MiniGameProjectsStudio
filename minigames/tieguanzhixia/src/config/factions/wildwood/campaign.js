const base = {
    waves: { at: [40, 96], sizes: [3, 4] },
    enemy: { hpMul: 1.04, attackMul: 1.03, outpostHp: 1160, nestHp: 2450, outpostGuard: 2, nestGuard: 1 },
    start: { gold: 205, wood: 110, workers: 2 },
    reward: { medals: 1 },
};

export const WILDWOOD_LEVELS = [
    Object.assign({}, base, { id: 1, name: '林火初燃', variant: '清算', brief: '驱逐亵渎林缘的前哨。', objective: { type: 'destroy', target: 'outpost' }, tip: '风行者静止片刻会隐身；荆棘护卫树甲会缓慢回血；树精与英雄可扎根变林哨。' }),
    Object.assign({}, base, { id: 2, name: '月井之危', variant: '占矿', brief: '守住月井矿脉。', objective: { type: 'capture', target: 'mine', seconds: 78 }, waves: { at: [30, 60], sizes: [3, 4], raidKeep: 1, stage: 'outpost' } }),
    Object.assign({}, base, { id: 3, name: '浓雾猎杀', variant: '夜雾', brief: '夜雾中拔掉入侵营地。', fog: 'dense', objective: { type: 'destroy', target: 'outpost' }, tip: '角鹰骑手可反隐；夜雾中斥候更快隐身，可贴林绕侧。' }),
    Object.assign({}, base, { id: 4, name: '古树防线', variant: '坚守', brief: '扎根守住生命线。', objective: { type: 'survive', seconds: 160 }, waves: { at: [24, 72, 118], sizes: [4, 5, 5] }, heroUnlock: 'wind-runner' }),
    Object.assign({}, base, { id: 5, name: '双翼合围', variant: '双线', brief: '双路推进主寨。', objective: { type: 'destroy', target: 'nest' }, waves: { at: [36, 92, 140], sizes: [4, 5, 6] }, enemy: { hpMul: 1.16, attackMul: 1.07, outpostHp: 1300, nestHp: 2620, outpostGuard: 3, nestGuard: 2 } }),
    Object.assign({}, base, { id: 6, name: '林间盟约', variant: '末战', brief: '击退联军并摧毁远征寨。', objective: { type: 'destroy', target: 'nest' }, waves: { at: [34, 86, 132], sizes: [5, 6, 7] }, enemy: { hpMul: 1.28, attackMul: 1.1, outpostHp: 1450, nestHp: 2850, outpostGuard: 3, nestGuard: 3 }, reward: { medals: 2 }, heroUnlock: 'arch-druid' }),
];

export const WILDWOOD_SIDE_MISSIONS = WILDWOOD_LEVELS.map((level, i) => [
    level.name, '清理林径威胁。', 'visit', { wood: 32 + i * 5 },
]);