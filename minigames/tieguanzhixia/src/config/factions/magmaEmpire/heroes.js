import { MAGMA_EMPIRE_FACTION } from './mechanics.js';

export { MAGMA_EMPIRE_FACTION };

export const MAGMA_EMPIRE_HEROES = {
    'forge-prince': {
        id: 'forge-prince', factionId: MAGMA_EMPIRE_FACTION, name: '铁炉亲王·赫尔克', title: '盾墙战吼',
        brief: '重装前排，盾墙护队；专属技召唤火力覆盖拆阵。',
        hpMul: 1.14, speedMul: 0.9, attackMul: 1.02, rangeMul: 0.92,
        attackType: 'normal', armorType: 'heavy',
        aura: { taken: 0.12, move: 0.04 },
        skillName: '盾击', skill: { kind: 'shield', rangeMul: 1.08 }, skillMul: 1.05, unlockLevel: 1,
        skill2Name: '铁壁阵', skill2: { kind: 'guarding-stance', name: '铁壁阵', cooldown: 17, seconds: 3.5, reduce: 0.42, allyReduce: 0.2, radius: 185 },
        skill3Name: '炮火齐射', skill3: { kind: 'flame-storm', name: '炮火齐射', cooldown: 26, range: 300, radius: 140, seconds: 3.6, interval: 0.48, damageMul: 0.62 },
    },
    'musket-captain': {
        id: 'musket-captain', factionId: MAGMA_EMPIRE_FACTION, name: '火铳手长·瓦恩', title: '排枪扫射',
        brief: '远程爆发与布雷；工兵在场时迫击炮火力更稳。',
        hpMul: 0.84, speedMul: 1.02, attackMul: 1.18, rangeMul: 1.55,
        attackType: 'pierce', armorType: 'light',
        aura: { move: 0.08 },
        skillName: '排枪', skill: { kind: 'piercing-arrow', rangeMul: 2.4, halfWidthMul: 0.22 }, skillMul: 1.15, unlockLevel: 2,
        skill2Name: '短装填连射', skill2: { kind: 'rapid-volley', name: '短装填连射', cooldown: 15, shots: 4, interval: 0.18, damageMul: 0.7, range: 240 },
        skill3Name: '雷火布雷', skill3: { kind: 'thorn-trap', name: '雷火布雷', cooldown: 24, range: 280, radius: 120, seconds: 3.2, interval: 0.65, damageMul: 0.5, rootSeconds: 0.6 },
    },
    'flame-priest': {
        id: 'flame-priest', factionId: MAGMA_EMPIRE_FACTION, name: '烈焰祭司·奥伦', title: '火墙祝祷',
        brief: '火墙持续灼烧，辅疗与熔炉护甲强化前排。',
        hpMul: 0.8, speedMul: 0.96, attackMul: 1.22, rangeMul: 1.3,
        attackType: 'magic', armorType: 'light',
        aura: { regen: 0.014, taken: 0.06 },
        skillName: '灼咒', skill: { kind: 'ash-curse', rangeMul: 1.9, radiusMul: 0.62 }, skillMul: 1.28, unlockLevel: 3,
        skill2Name: '熔炉祝祷', skill2: { kind: 'rejuvenation', name: '熔炉祝祷', cooldown: 16, amount: 0.3, radius: 210 },
        skill3Name: '烈焰风暴', skill3: { kind: 'flame-storm', name: '烈焰风暴', cooldown: 25, range: 310, radius: 132, seconds: 4, interval: 0.5, damageMul: 0.55 },
    },
    'siege-lord': {
        id: 'siege-lord', factionId: MAGMA_EMPIRE_FACTION, name: '破城领·德拉', title: '重锤', gacha: true,
        brief: '卡池英雄：重骑冲锋配合攻城坦克拆寨。',
        hpMul: 1.08, speedMul: 0.98, attackMul: 1.1, rangeMul: 1, unlockLevel: 99,
        attackType: 'siege', armorType: 'heavy', aura: { taken: 0.1 },
        skill: { kind: 'shield', rangeMul: 1.05 },
        skill2: { kind: 'lancer-charge', name: '破城冲锋', cooldown: 19, distance: 160, width: 72, damageMul: 1.38, stun: 1, knockback: 40 },
        skill3: { kind: 'iron-quake', name: '震城锤', cooldown: 24, radius: 195, damageMul: 1.35, stun: 1.4, knockback: 44 },
    },
};