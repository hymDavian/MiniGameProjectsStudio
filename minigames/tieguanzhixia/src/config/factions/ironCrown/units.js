// 铁冠人类 · 兵种定义（原 UNIT_TYPES / MIX_KINDS / MIX_LEVELS 迁移，补 factionId 与通用标签）。
import { IRON_CROWN_FACTION } from './heroes.js';

export const IRON_CROWN_UNITS = {
    worker: { id: 'worker', factionId: IRON_CROWN_FACTION, name: '工人', role: 'worker', hp: 60, attack: 0, speed: 104, range: 0, interval: 1, radius: 9, cost: { gold: 30, wood: 0 }, train: 4 },
    shield: { id: 'shield', factionId: IRON_CROWN_FACTION, name: '盾兵', role: 'frontline', attackType: 'normal', armorType: 'heavy', hp: 170, attack: 16, speed: 92, range: 36, interval: 1.1, radius: 11, cost: { gold: 40, wood: 10, food: 8 }, train: 6, mixPreference: { guard: 1.3, mobile: 0.9 }, trainOrder: 1 },
    archer: { id: 'archer', factionId: IRON_CROWN_FACTION, name: '弓手', role: 'ranged', attackType: 'pierce', armorType: 'light', hp: 92, attack: 20, speed: 104, range: 150, interval: 1.4, radius: 10, cost: { gold: 55, wood: 15, food: 9 }, train: 7, mixPreference: { guard: 1.25, mobile: 1 }, rangeBonusKey: 'archerRangeMul', highGroundRangeMul: 0.15, hitFx: 'arrow-hit', projectile: 'arrow', trainOrder: 2 },
    // 游骑：马廐科技解锁；跑得快、能打能跑，用于追击、清野和护送英雄。
    rider: { id: 'rider', factionId: IRON_CROWN_FACTION, name: '游骑', role: 'mobile', attackType: 'normal', armorType: 'light', hp: 125, attack: 20, speed: 132, range: 44, interval: 1.15, radius: 12, cost: { gold: 55, wood: 35, food: 10 }, train: 14, unlock: 'arms-stable', mixPreference: { guard: 0.75, mobile: 1.35 }, trainOrder: 6 },
    // 两栖：涉水佣兵靠泳技泅渡深水（水里 45%），其余人与英雄只能走浅滩或木桥。
    wader: { id: 'wader', factionId: IRON_CROWN_FACTION, name: '涉水佣兵', role: 'amphibious', attackType: 'normal', armorType: 'light', hp: 140, attack: 18, speed: 100, range: 42, interval: 1.2, radius: 11, cost: { gold: 60, wood: 25, food: 10 }, train: 12, swim: true, unlock: 'arms-wader', mixPreference: { guard: 0.85, mobile: 1.1 }, trainOrder: 5 },
    // 医疗兵：几乎不打人，站在队伍里给附近受伤的己方单位持续回血。
    medic: { id: 'medic', factionId: IRON_CROWN_FACTION, name: '医疗兵', role: 'support', attackType: 'normal', armorType: 'light', hp: 118, attack: 8, speed: 98, range: 56, interval: 1.5, radius: 11, cost: { gold: 50, wood: 15, food: 8 }, train: 9, heal: { radius: 170, amount: 12, interval: 1.5 }, mixPreference: { guard: 1, mobile: 0.8 }, trainOrder: 3 },
    // 飞行兵：飘在空中打远程，只有远程兵、英雄与工事守备火力能打到。
    flyer: { id: 'flyer', factionId: IRON_CROWN_FACTION, name: '飞行兵', role: 'air', attackType: 'pierce', armorType: 'air', hp: 104, attack: 16, speed: 126, range: 112, interval: 1.25, radius: 12, cost: { gold: 60, wood: 30, food: 10 }, train: 11, flying: true, mixPreference: { guard: 0.9, mobile: 1.15 }, projectile: 'dart', trainOrder: 4 },
    // 弩手：重甲/建筑破甲手。共享克制矩阵 antiArmor 对重甲/建筑 ×1.5；射程够得着但不能对空。
    // 保留 pierce: 1.5 兼容旧字段；attackType 存在时伤害结算只走矩阵，不叠乘旧倍率。
    crossbow: { id: 'crossbow', factionId: IRON_CROWN_FACTION, name: '弩手', role: 'ranged', attackType: 'antiArmor', armorType: 'light', hp: 105, attack: 24, speed: 100, range: 128, interval: 1.6, radius: 10, cost: { gold: 60, wood: 20, food: 10 }, train: 8, pierce: 1.5, antiAir: false, unlock: 'arms-1', mixPreference: { guard: 1.1, mobile: 1.05 }, highGroundRangeMul: 0.15, hitFx: 'arrow-hit', projectile: 'bolt', trainOrder: 7 },
    // V1.1 人族扩充：长枪兵（反骑列阵）、教士（驱散+祝福）、投石车（攻城溅射）均锁在主城 3 级后的军备支线，
    // 默认配比为 0，不进 V0.5 固定种子基线对局。
    spearman: {
        id: 'spearman', factionId: IRON_CROWN_FACTION, name: '长枪兵', role: 'frontline',
        attackType: 'pierce', armorType: 'heavy', hp: 185, attack: 17, speed: 88, range: 44,
        interval: 1.25, radius: 11, cost: { gold: 45, wood: 25, food: 9 }, train: 7,
        unlock: 'arms-spear', mixPreference: { guard: 1.4, mobile: 0.7 }, trainOrder: 8,
        antiMounted: { mul: 1.5, slowSeconds: 1.2, slowMul: 0.72 },
    },
    priest: {
        id: 'priest', factionId: IRON_CROWN_FACTION, name: '教士', role: 'support',
        attackType: 'magic', armorType: 'light', hp: 112, attack: 12, speed: 96, range: 105,
        interval: 1.5, radius: 11, cost: { gold: 65, wood: 20, food: 8 }, train: 10,
        unlock: 'arms-abbey', mixPreference: { guard: 1, mobile: 0.8 }, trainOrder: 9,
        support: { radius: 190, interval: 3.5, blessAttackMul: 0.12, blessSeconds: 6, dispel: true },
    },
    catapult: {
        id: 'catapult', factionId: IRON_CROWN_FACTION, name: '投石车', role: 'siege',
        attackType: 'siege', armorType: 'heavy', hp: 220, attack: 42, speed: 62, range: 260,
        interval: 2.8, radius: 16, cost: { gold: 110, wood: 75, stone: 30, food: 6 }, train: 18,
        unlock: 'arms-siege', mixPreference: { guard: 1, mobile: 0.6 }, trainOrder: 10,
        antiAir: false, splash: { radius: 95, unitMul: 0.6, structureMul: 0.4 },
        hitFx: 'splash-hit', projectile: 'boulder',
    },
    // V1.1 第二批：骑士 / 民兵 / 斥候 / 破城锤 / 工程师；默认配比 0。
    knight: {
        id: 'knight', factionId: IRON_CROWN_FACTION, name: '骑士', role: 'mobile',
        attackType: 'normal', armorType: 'heavy', hp: 210, attack: 28, speed: 118, range: 48,
        interval: 1.05, radius: 13, cost: { gold: 85, wood: 45, food: 14 }, train: 16,
        unlock: 'arms-knight', mixPreference: { guard: 1.05, mobile: 1.25 }, trainOrder: 11,
        mounted: true, behavior: 'flank',
    },
    militia: {
        id: 'militia', factionId: IRON_CROWN_FACTION, name: '民兵', role: 'frontline',
        attackType: 'normal', armorType: 'light', hp: 100, attack: 11, speed: 90, range: 36,
        interval: 1.2, radius: 10, mobilizeFromWorker: true, train: 0,
        cost: { gold: 12, wood: 8 }, mobilizeCost: { gold: 12, wood: 8 }, maxMobilized: 10,
        unlock: 'defense-militia', mixPreference: { guard: 1.5, mobile: 0.6 }, trainOrder: 12,
    },
    scout: {
        id: 'scout', factionId: IRON_CROWN_FACTION, name: '斥候', role: 'scout',
        attackType: 'pierce', armorType: 'light', hp: 88, attack: 9, speed: 138, range: 42,
        interval: 1.35, radius: 9, cost: { gold: 48, wood: 20, food: 7 }, train: 8,
        unlock: 'arms-scout', mixPreference: { guard: 0.85, mobile: 1.3 }, trainOrder: 13,
        visionBonus: 5, detectStealth: true, behavior: 'scout',
    },
    ram: {
        id: 'ram', factionId: IRON_CROWN_FACTION, name: '破城锤', role: 'siege',
        attackType: 'siege', armorType: 'heavy', hp: 290, attack: 58, speed: 56, range: 42,
        interval: 2.2, radius: 15, cost: { gold: 95, wood: 85, stone: 35, food: 5 }, train: 16,
        unlock: 'arms-ram', mixPreference: { guard: 1.1, mobile: 0.55 }, trainOrder: 14,
        antiAir: false, preferStructures: true, behavior: 'siege',
    },
    engineer: {
        id: 'engineer', factionId: IRON_CROWN_FACTION, name: '工程师', role: 'support',
        attackType: 'normal', armorType: 'light', hp: 115, attack: 7, speed: 96, range: 40,
        interval: 1.5, radius: 10, cost: { gold: 55, wood: 35, food: 7 }, train: 10,
        unlock: 'defense-engineer', mixPreference: { guard: 1.05, mobile: 0.85 }, trainOrder: 15,
        repair: { radius: 200, hpMulPerSecond: 0.018 },
        mineLayer: { maxActive: 3, laySeconds: 2.6, interval: 9, cost: { gold: 10, wood: 6 }, damageMul: 1 },
        trapDisarm: { radius: 100, seconds: 2.2 },
    },
    // V1.1 法系进阶：火法（落地火区）、术士（腐咒 DoT + 治疗减免）；默认配比 0。
    pyromancer: {
        id: 'pyromancer', factionId: IRON_CROWN_FACTION, name: '火法', role: 'ranged',
        attackType: 'magic', armorType: 'light', hp: 98, attack: 18, speed: 98, range: 132,
        interval: 1.55, radius: 10, cost: { gold: 68, wood: 25, food: 8 }, train: 11,
        unlock: 'arms-pyromancer', mixPreference: { guard: 0.95, mobile: 1.15 }, trainOrder: 16,
        behavior: 'skirmish', antiAir: false, hitFx: 'splash-hit', projectile: 'mote',
        blaze: { radius: 72, seconds: 2.8, interval: 0.55, damageMul: 0.35, cooldown: 2.4 },
    },
    warlock: {
        id: 'warlock', factionId: IRON_CROWN_FACTION, name: '术士', role: 'ranged',
        attackType: 'magic', armorType: 'light', hp: 104, attack: 16, speed: 96, range: 142,
        interval: 1.65, radius: 10, cost: { gold: 72, wood: 30, stone: 10, food: 8 }, train: 12,
        unlock: 'arms-warlock', mixPreference: { guard: 0.9, mobile: 1.1 }, trainOrder: 17,
        behavior: 'skirmish', antiAir: false, hitFx: 'unit-hit', projectile: 'mote',
        curse: { dotSeconds: 3.5, dotRateMul: 0.22, healReduce: 0.55, splashRadius: 56, splashMul: 0.45 },
    },
};

export const IRON_CROWN_MIX_LEVELS = [
    { level: 0, label: '停', weight: 0 },
    { level: 1, label: '低', weight: 1 },
    { level: 2, label: '中', weight: 2 },
    { level: 3, label: '高', weight: 3 },
];

export const IRON_CROWN_MIX_KINDS = [
    { id: 'shield', name: '盾兵' },
    { id: 'archer', name: '弓手' },
    { id: 'rider', name: '游骑', unlock: 'arms-stable', unlockLabel: '马廐' },
    { id: 'wader', name: '涉水佣兵', unlock: 'arms-wader', unlockLabel: '船坞' },
    { id: 'medic', name: '医疗兵' },
    { id: 'flyer', name: '飞行兵' },
    { id: 'crossbow', name: '弩手', unlock: 'arms-1', unlockLabel: '兵营' },
    { id: 'spearman', name: '长枪兵', unlock: 'arms-spear', unlockLabel: '长枪架' },
    { id: 'priest', name: '教士', unlock: 'arms-abbey', unlockLabel: '修道院' },
    { id: 'catapult', name: '投石车', unlock: 'arms-siege', unlockLabel: '攻城坊' },
    { id: 'knight', name: '骑士', unlock: 'arms-knight', unlockLabel: '重装马场' },
    { id: 'militia', name: '民兵', unlock: 'defense-militia', unlockLabel: '义勇所' },
    { id: 'scout', name: '斥候', unlock: 'arms-scout', unlockLabel: '斥候哨' },
    { id: 'ram', name: '破城锤', unlock: 'arms-ram', unlockLabel: '破城槌坊' },
    { id: 'engineer', name: '工程师', unlock: 'defense-engineer', unlockLabel: '工兵队' },
    { id: 'pyromancer', name: '火法', unlock: 'arms-pyromancer', unlockLabel: '烈焰学院' },
    { id: 'warlock', name: '术士', unlock: 'arms-warlock', unlockLabel: '咒术尖塔' },
];

// 旧预设只描述盾/弓相对比例，换算成每兵种四档，供兼容旧取值。
export function ironCrownMixFromPreset(index) {
    const table = {
        'shield': { shield: 3, archer: 0 },
        'shield-lean': { shield: 3, archer: 1 },
        'balanced': { shield: 2, archer: 2 },
        'archer-lean': { shield: 1, archer: 3 },
    };
    return Object.assign({
        shield: 2, archer: 2, rider: 0, wader: 0, medic: 0, flyer: 0, crossbow: 0,
        spearman: 0, priest: 0, catapult: 0, knight: 0, militia: 0, scout: 0, ram: 0, engineer: 0,
        pyromancer: 0, warlock: 0,
    }, table[index] || table.balanced);
}
