import { MAGMA_EMPIRE_FACTION } from './heroes.js';

export const MAGMA_EMPIRE_UNITS = {
    worker: {
        id: 'worker', factionId: MAGMA_EMPIRE_FACTION, name: '熔工', role: 'worker',
        hp: 62, attack: 0, speed: 100, range: 0, interval: 1, radius: 9,
        cost: { gold: 30, wood: 0 }, train: 4,
    },
    'hammer-infantry': {
        id: 'hammer-infantry', factionId: MAGMA_EMPIRE_FACTION, name: '铁锤步兵', role: 'frontline',
        attackType: 'normal', armorType: 'heavy', hp: 188, attack: 18, speed: 88, range: 40, interval: 1.15, radius: 12,
        cost: { gold: 42, wood: 16, food: 8 }, train: 7, trainOrder: 1, behavior: 'hold-line',
    },
    musketeer: {
        id: 'musketeer', factionId: MAGMA_EMPIRE_FACTION, name: '火枪手', role: 'ranged',
        attackType: 'pierce', armorType: 'light', hp: 94, attack: 22, speed: 92, range: 150, interval: 1.55, radius: 10,
        cost: { gold: 54, wood: 18, food: 8 }, train: 8, antiAir: true, trainOrder: 2, behavior: 'skirmish',
    },
    mortar: {
        id: 'mortar', factionId: MAGMA_EMPIRE_FACTION, name: '迫击炮组', role: 'siege',
        attackType: 'siege', armorType: 'heavy', hp: 118, attack: 26, speed: 62, range: 165, interval: 2.1, radius: 13,
        cost: { gold: 78, wood: 42, stone: 18, food: 7 }, train: 14, unlock: 'arms-siege', trainOrder: 3,
        preferStructures: true, siegeCrew: true, behavior: 'siege',
        splash: { radius: 88, unitMul: 0.42, structureMul: 0.38 },
    },
    'siege-tank': {
        id: 'siege-tank', factionId: MAGMA_EMPIRE_FACTION, name: '攻城坦克', role: 'frontline',
        attackType: 'siege', armorType: 'heavy', hp: 270, attack: 34, speed: 58, range: 46, interval: 1.65, radius: 17,
        cost: { gold: 98, wood: 65, stone: 28, food: 9 }, train: 18, unlock: 'arms-siege', trainOrder: 4,
        preferStructures: true, siegeCrew: true, behavior: 'siege',
    },
    sapper: {
        id: 'sapper', factionId: MAGMA_EMPIRE_FACTION, name: '工兵', role: 'support',
        attackType: 'normal', armorType: 'light', hp: 112, attack: 8, speed: 94, range: 40, interval: 1.45, radius: 10,
        cost: { gold: 52, wood: 38, food: 7 }, train: 10, unlock: 'defense-engineer', trainOrder: 5,
        repair: { radius: 205, hpMulPerSecond: 0.02 },
        mineLayer: { maxActive: 4, laySeconds: 2.4, interval: 8, cost: { gold: 8, wood: 8 }, damageMul: 1.1 },
        trapDisarm: { radius: 105, seconds: 2 },
        behavior: 'support',
    },
    'fire-bomber': {
        id: 'fire-bomber', factionId: MAGMA_EMPIRE_FACTION, name: '火药师', role: 'ranged',
        attackType: 'magic', armorType: 'light', hp: 100, attack: 19, speed: 96, range: 118, interval: 1.5, radius: 10,
        cost: { gold: 64, wood: 22, food: 8 }, train: 11, unlock: 'arms-pyromancer', trainOrder: 6,
        behavior: 'skirmish', antiAir: false, hitFx: 'splash-hit', projectile: 'mote',
        blaze: { radius: 76, seconds: 3, interval: 0.52, damageMul: 0.38, cooldown: 2.2 },
    },
    'magma-beast': {
        id: 'magma-beast', factionId: MAGMA_EMPIRE_FACTION, name: '熔岩巨兽', role: 'frontline',
        attackType: 'magic', armorType: 'heavy', hp: 286, attack: 30, speed: 68, range: 54, interval: 1.45, radius: 17,
        cost: { gold: 104, wood: 58, stone: 18, food: 12 }, train: 18, unlock: 'arms-siege', trainOrder: 7,
        behavior: 'hold-line', hitFx: 'splash-hit',
        blaze: { radius: 84, seconds: 2.8, interval: 0.5, damageMul: 0.42, cooldown: 2.6 },
    },
};

export const MAGMA_EMPIRE_MIX_KINDS = ['hammer-infantry', 'musketeer', 'mortar', 'siege-tank', 'sapper', 'fire-bomber', 'magma-beast'].map(id => ({
    id, name: MAGMA_EMPIRE_UNITS[id].name,
}));

export const MAGMA_EMPIRE_MIX_LEVELS = [
    { level: 0, label: '停', weight: 0 },
    { level: 1, label: '低', weight: 1 },
    { level: 2, label: '中', weight: 2 },
    { level: 3, label: '高', weight: 3 },
];