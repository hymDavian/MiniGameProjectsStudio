export const BONE_LEGION_FACTION = 'bone-legion';

export const BONE_LEGION_HEROES = {
    'bone-lord': {
        id: 'bone-lord', factionId: BONE_LEGION_FACTION, name: '亡灵领主·科尔', title: '死亡缠绕',
        brief: '召唤骸骨、死亡缠绕伤敌疗己；尸堆越厚越能续兵。',
        hpMul: 1.05, speedMul: 0.94, attackMul: 1.12, rangeMul: 1.1,
        attackType: 'magic', armorType: 'heavy',
        aura: { taken: 0.08, regen: 0.012 },
        skillName: '死亡缠绕', skill: { kind: 'ash-curse', rangeMul: 1.8, radiusMul: 0.55 }, skillMul: 1.2, unlockLevel: 1,
        skill2Name: '骸骨壁垒', skill2: { kind: 'guarding-stance', name: '骸骨壁垒', cooldown: 17, seconds: 3.4, reduce: 0.38, allyReduce: 0.16, radius: 175 },
        skill3Name: '亡者复苏', skill3: { kind: 'flame-storm', name: '亡者复苏', cooldown: 26, range: 300, radius: 130, seconds: 3.5, interval: 0.55, damageMul: 0.5 },
    },
    lich: {
        id: 'lich', factionId: BONE_LEGION_FACTION, name: '巫妖·严冬', title: '冰霜瘟疫',
        brief: '范围减速与瘟疫叠层，拆阵利器。',
        hpMul: 0.82, speedMul: 0.92, attackMul: 1.25, rangeMul: 1.4,
        attackType: 'magic', armorType: 'light',
        aura: { taken: 0.04 },
        skillName: '冰触', skill: { kind: 'ash-curse', rangeMul: 2, radiusMul: 0.7 }, skillMul: 1.3, unlockLevel: 2,
        skill2Name: '霜甲', skill2: { kind: 'guarding-stance', name: '霜甲', cooldown: 15, seconds: 4, reduce: 0.32, allyReduce: 0.12, radius: 160 },
        skill3Name: '冰霜新星', skill3: { kind: 'iron-quake', name: '冰霜新星', cooldown: 24, radius: 200, damageMul: 1.1, stun: 1.2, knockback: 34 },
    },
    'banshee-queen': {
        id: 'banshee-queen', factionId: BONE_LEGION_FACTION, name: '女妖女王·莉琳', title: '尖啸',
        brief: '诅咒沉默与恐惧，擅长打断敌方后排。',
        hpMul: 0.76, speedMul: 1.08, attackMul: 1.05, rangeMul: 1.5,
        attackType: 'magic', armorType: 'light',
        aura: { move: 0.1 },
        skillName: '诅咒', skill: { kind: 'ash-curse', rangeMul: 1.6, radiusMul: 0.6 }, skillMul: 1.15, unlockLevel: 3,
        skill2Name: '尖啸', skill2: { kind: 'rapid-volley', name: '尖啸', cooldown: 16, shots: 4, interval: 0.2, damageMul: 0.65, range: 220 },
        skill3Name: '群怖', skill3: { kind: 'thorn-trap', name: '群怖', cooldown: 23, range: 300, radius: 140, seconds: 3.5, interval: 0.7, damageMul: 0.45, rootSeconds: 0.8 },
    },
    'death-prince': {
        id: 'death-prince', factionId: BONE_LEGION_FACTION, name: '黑骑士·马尔', title: '恐惧冲锋', gacha: true,
        brief: '卡池英雄：重骑突进收尾。',
        hpMul: 1.1, speedMul: 1.02, attackMul: 1.08, rangeMul: 1, unlockLevel: 99,
        attackType: 'normal', armorType: 'heavy', aura: { taken: 0.12 },
        skill: { kind: 'shield', rangeMul: 1.08 },
        skill2: { kind: 'lancer-charge', name: '恐惧冲锋', cooldown: 19, distance: 165, width: 68, damageMul: 1.32, stun: 1, knockback: 36 },
        skill3: { kind: 'iron-quake', name: '震骸', cooldown: 24, radius: 185, damageMul: 1.2, stun: 1.3, knockback: 38 },
    },
};