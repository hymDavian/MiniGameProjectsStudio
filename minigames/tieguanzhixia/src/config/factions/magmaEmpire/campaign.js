const base = {
    waves: { at: [44, 102], sizes: [3, 4] },
    enemy: { hpMul: 1.06, attackMul: 1.05, outpostHp: 1220, nestHp: 2520, outpostGuard: 2, nestGuard: 1 },
    start: { gold: 215, wood: 105, stone: 40, workers: 2 },
    reward: { medals: 1 },
};

export const MAGMA_EMPIRE_LEVELS = [
    Object.assign({}, base, {
        id: 1, name: '矿脉争端', variant: '清算', brief: '占领火山矿道前哨。',
        objective: { type: 'destroy', target: 'outpost' },
        tip: '铁锤步兵顶线、火枪手补输出。工兵需先建成工兵队，之后可修理箭塔并在脱战布雷。',
    }),
    Object.assign({}, base, {
        id: 2, name: '熔炉补给', variant: '占矿', brief: '守住矿点运输线。',
        objective: { type: 'capture', target: 'mine', seconds: 82 },
        waves: { at: [32, 65], sizes: [3, 4], raidKeep: 1, stage: 'outpost' },
    }),
    Object.assign({}, base, {
        id: 3, name: '烟幕奇袭', variant: '夜雾', brief: '浓雾中拆掉联军前哨。',
        fog: 'dense', objective: { type: 'destroy', target: 'outpost' },
        tip: '迫击炮拆建筑需工兵在旁照料，否则对建筑伤害降低。',
    }),
    Object.assign({}, base, {
        id: 4, name: '阵地坚守', variant: '坚守', brief: '顶住联军反扑。',
        objective: { type: 'survive', seconds: 168 },
        waves: { at: [24, 74, 122], sizes: [4, 5, 5] }, heroUnlock: 'musket-captain',
    }),
    Object.assign({}, base, {
        id: 5, name: '火器援战', variant: '双线', brief: '火力压制后摧毁远征寨。',
        objective: { type: 'destroy', target: 'nest' },
        waves: { at: [38, 96, 148], sizes: [4, 5, 6] },
        enemy: { hpMul: 1.2, attackMul: 1.1, outpostHp: 1380, nestHp: 2720, outpostGuard: 3, nestGuard: 2 },
    }),
    Object.assign({}, base, {
        id: 6, name: '终局守城', variant: '末战', brief: '守住铁炉主城并击退末波。',
        objective: { type: 'survive', seconds: 175 },
        waves: { at: [30, 82, 130, 165], sizes: [5, 6, 6, 7] },
        enemy: { hpMul: 1.34, attackMul: 1.14, outpostHp: 1520, nestHp: 2950, outpostGuard: 3, nestGuard: 3 },
        reward: { medals: 2 }, heroUnlock: 'flame-priest',
        tip: '攻城坦克与迫击炮拆箭塔；火药师铺火区封路。攻城坊建成后可训熔岩巨兽，吐息会留下火区。',
    }),
];

export const MAGMA_EMPIRE_SIDE_MISSIONS = MAGMA_EMPIRE_LEVELS.map((level, i) => [
    level.name, '巡视熔炉工事线。', 'visit', { stone: 30 + i * 5 },
]);