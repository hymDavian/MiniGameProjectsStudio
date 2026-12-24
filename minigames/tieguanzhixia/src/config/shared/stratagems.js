// 计策栏（15 号规划 §8.1）：一次性指令做成可选计策，共用现有国王令次数，不新增资源/付费入口。
// 阵营换皮只改标题与文案；效果由 stratagemCore 按 id 分发，不写阵营特判。

export const STRATAGEM_ORDER_COST = 1;

export const STRATAGEMS = [
    { id: 'reinforce', name: '增援', brief: '按兵种配比补 2 名援兵，全体友军回满血', cooldown: 8 },
    { id: 'accelerate', name: '插一票', brief: '最靠前的在建工程立刻完工', cooldown: 8 },
    { id: 'repair', name: '修城', brief: '王城回复 15% 最大生命', cooldown: 12 },
    { id: 'scout', name: '侦察照亮', brief: '30 秒内扩大英雄视野，照亮周围战场', cooldown: 15 },
    { id: 'firestrike', name: '火球打击', brief: '对英雄附近最密集的敌群造成范围打击', cooldown: 12 },
];

export const STRATAGEM_SKINS = {
    'iron-crown': { title: '王令' },
    'wild-clan': { title: '战争号角' },
    'bone-legion': { title: '瘟疫蔓延' },
    'wildwood': { title: '自然之怒' },
    'magma-empire': { title: '炮火齐射' },
};

export function stratagemSkin(factionId) {
    return STRATAGEM_SKINS[factionId] || STRATAGEM_SKINS['iron-crown'];
}

/** 取计策清单，注入当前阵营的换皮标题。 */
export function stratagemList(factionId) {
    const title = stratagemSkin(factionId).title;
    return STRATAGEMS.map(item => Object.assign({}, item, { title, orderCost: STRATAGEM_ORDER_COST }));
}

export function stratagemById(id) {
    return STRATAGEMS.find(item => item.id === id) || null;
}
