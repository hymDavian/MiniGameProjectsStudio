const base = {
    waves: { at: [45, 105], sizes: [3, 4] },
    enemy: { hpMul: 1, attackMul: 1, outpostHp: 1200, nestHp: 2500, outpostGuard: 2, nestGuard: 0 },
    start: { gold: 210, wood: 110, workers: 2 },
    reward: { medals: 1 },
};

export const WILD_CLAN_LEVELS = [
    Object.assign({}, base, { id: 1, name: '氏族内争', variant: '清算分支', brief: '击破叛逆前哨。', objective: { type: 'destroy', target: 'outpost' }, tip: '斧手顶线、掷矛手补输出；血怒在残血时触发。' }),
    Object.assign({}, base, { id: 2, name: '猎场试炼', variant: '占矿', brief: '占下矿点并守住。', objective: { type: 'capture', target: 'mine', seconds: 80 }, waves: { at: [30, 60], sizes: [3, 4], raidKeep: 1, stage: 'outpost' } }),
    Object.assign({}, base, { id: 3, name: '狼群夜袭', variant: '夜雾', brief: '浓雾中拆掉前哨。', fog: 'dense', objective: { type: 'destroy', target: 'outpost' }, waves: { at: [40, 95], sizes: [4, 4] } }),
    Object.assign({}, base, { id: 4, name: '王庭讨伐', variant: '坚守', brief: '顶住铁冠讨伐军。', objective: { type: 'survive', seconds: 170 }, waves: { at: [25, 75, 125], sizes: [4, 5, 5] }, heroUnlock: 'wolf-mother' }),
    Object.assign({}, base, { id: 5, name: '关隘对决', variant: '双线', brief: '拆前哨后进攻主寨。', objective: { type: 'destroy', target: 'nest' }, waves: { at: [40, 100, 150], sizes: [4, 5, 6] }, enemy: { hpMul: 1.2, attackMul: 1.1, outpostHp: 1350, nestHp: 2700, outpostGuard: 3, nestGuard: 2 } }),
    Object.assign({}, base, { id: 6, name: '抗亡结盟', variant: '末战', brief: '摧毁铁冠远征前哨，与联军握手。', objective: { type: 'destroy', target: 'nest' }, waves: { at: [35, 90, 140], sizes: [5, 6, 7] }, enemy: { hpMul: 1.35, attackMul: 1.15, outpostHp: 1500, nestHp: 3000, outpostGuard: 3, nestGuard: 3 }, reward: { medals: 2 }, heroUnlock: 'prophet-shaman' }),
];

export const WILD_CLAN_SIDE_MISSIONS = WILD_CLAN_LEVELS.map((level, i) => [
    level.name, '完成章节地标巡逻。', 'visit', { wood: 30 + i * 4 },
]);