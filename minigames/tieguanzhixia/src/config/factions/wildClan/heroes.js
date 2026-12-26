export const WILD_CLAN_FACTION = 'wild-clan';

export const WILD_CLAN_HEROES = {
    'blood-chief': {
        id: 'blood-chief', factionId: WILD_CLAN_FACTION, name: '血酋·格隆', title: '战践踏',
        brief: '重装前排，震地控场；低血时部众进入血怒更易破局。',
        hpMul: 1.12, speedMul: 0.96, attackMul: 1.05, rangeMul: 0.95,
        attackType: 'normal', armorType: 'heavy',
        aura: { taken: 0.1, move: 0.08 },
        skillName: '盾击', skill: { kind: 'shield', rangeMul: 1.05 }, skillMul: 1, unlockLevel: 1,
        skill2Name: '坚壁阵', skill2: { kind: 'guarding-stance', name: '坚壁阵', cooldown: 16, seconds: 3.2, reduce: 0.4, allyReduce: 0.18, radius: 180 },
        skill3Name: '战争践踏', skill3: { kind: 'iron-quake', name: '战争践踏', cooldown: 24, radius: 210, damageMul: 1.3, stun: 1.5, knockback: 46 },
    },
    'wolf-mother': {
        id: 'wolf-mother', factionId: WILD_CLAN_FACTION, name: '狼母·茜尔', title: '追猎',
        brief: '机动射手，缚阵牵制狼群侧翼。',
        hpMul: 0.8, speedMul: 1.16, attackMul: 0.92, rangeMul: 1.65,
        attackType: 'pierce', armorType: 'light',
        aura: { move: 0.14 },
        skillName: '穿林箭', skill: { kind: 'piercing-arrow', rangeMul: 2.6, halfWidthMul: 0.15 }, skillMul: 1.1, unlockLevel: 2,
        skill2Name: '疾风连射', skill2: { kind: 'rapid-volley', name: '疾风连射', cooldown: 14, shots: 5, interval: 0.14, damageMul: 0.72, range: 250 },
        skill3Name: '荆棘缚阵', skill3: { kind: 'thorn-trap', name: '荆棘缚阵', cooldown: 22, range: 320, radius: 125, seconds: 4, interval: 0.75, damageMul: 0.52, rootSeconds: 1 },
    },
    'prophet-shaman': {
        id: 'prophet-shaman', factionId: WILD_CLAN_FACTION, name: '先知萨满·乌尔', title: '嗜血图腾',
        brief: '辅助法系，群疗并插图腾守点。',
        hpMul: 0.78, speedMul: 0.98, attackMul: 1.2, rangeMul: 1.35,
        attackType: 'magic', armorType: 'light',
        aura: { regen: 0.018, taken: 0.05 },
        skillName: '灰烬咒', skill: { kind: 'ash-curse', rangeMul: 2, radiusMul: 0.65 }, skillMul: 1.35, unlockLevel: 3,
        skill2Name: '嗜血祷言', skill2: { kind: 'rejuvenation', name: '嗜血祷言', cooldown: 17, amount: 0.32, radius: 220 },
        skill3Name: '烈焰风暴', skill3: { kind: 'flame-storm', name: '先祖雷火', cooldown: 26, range: 310, radius: 135, seconds: 3.8, interval: 0.5, damageMul: 0.58 },
    },
    'beastlord': {
        id: 'beastlord', factionId: WILD_CLAN_FACTION, name: '巨兽使·卡恩', title: '冲锋', gacha: true,
        brief: '卡池英雄：巨兽冲锋开路，震地收尾。',
        hpMul: 1.05, speedMul: 1.08, attackMul: 1.08, rangeMul: 1, unlockLevel: 99,
        attackType: 'normal', armorType: 'heavy', aura: { move: 0.1 },
        skill: { kind: 'shield', rangeMul: 1.1 }, skill2: { kind: 'lancer-charge', name: '巨兽冲锋', cooldown: 20, distance: 170, width: 70, damageMul: 1.35, stun: 0.9, knockback: 38 },
        skill3: { kind: 'iron-quake', name: '裂地震击', cooldown: 24, radius: 190, damageMul: 1.25, stun: 1.2, knockback: 40 },
    },
};