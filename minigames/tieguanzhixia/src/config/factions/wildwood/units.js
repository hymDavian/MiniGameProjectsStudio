import { WILDWOOD_FACTION } from './heroes.js';

export const WILDWOOD_UNITS = {
    worker: { id: 'worker', factionId: WILDWOOD_FACTION, name: '林工', role: 'worker', hp: 58, attack: 0, speed: 105, range: 0, interval: 1, radius: 9, cost: { gold: 28, wood: 0 }, train: 4 },
    'thorn-guard': {
        id: 'thorn-guard', factionId: WILDWOOD_FACTION, name: '荆棘护卫', role: 'frontline',
        attackType: 'normal', armorType: 'heavy', hp: 168, attack: 16, speed: 88, range: 38, interval: 1.15, radius: 11,
        cost: { gold: 40, wood: 14, food: 8 }, train: 6, trainOrder: 1,
        barkArmor: { regenHpPerSecond: 0.012 },
    },
    stalker: {
        id: 'stalker', factionId: WILDWOOD_FACTION, name: '风行者斥候', role: 'ranged',
        attackType: 'pierce', armorType: 'light', hp: 94, attack: 20, speed: 108, range: 152, interval: 1.5, radius: 10,
        cost: { gold: 54, wood: 16, food: 8 }, train: 7, antiAir: true, stealthCapable: true, behavior: 'skirmish', trainOrder: 2,
    },
    treant: {
        id: 'treant', factionId: WILDWOOD_FACTION, name: '树精', role: 'frontline',
        attackType: 'siege', armorType: 'heavy', hp: 210, attack: 22, speed: 72, range: 44, interval: 1.25, radius: 14,
        cost: { gold: 62, wood: 38, food: 9 }, train: 11, rootCapable: true, preferStructures: true, trainOrder: 3,
    },
    'hawk-rider': {
        id: 'hawk-rider', factionId: WILDWOOD_FACTION, name: '角鹰骑手', role: 'mobile',
        attackType: 'pierce', armorType: 'light', hp: 118, attack: 18, speed: 128, range: 136, interval: 1.35, radius: 11,
        cost: { gold: 58, wood: 28, food: 10 }, train: 12, flying: true, mounted: true, detectStealth: true, visionBonus: 2, trainOrder: 4,
    },
    druid: {
        id: 'druid', factionId: WILDWOOD_FACTION, name: '德鲁伊', role: 'support',
        attackType: 'magic', armorType: 'light', hp: 108, attack: 11, speed: 92, range: 118, interval: 1.45, radius: 11,
        cost: { gold: 56, wood: 18, food: 8 }, train: 10, unlock: 'arms-abbey', rootCapable: true,
        heal: { radius: 155, amount: 10, interval: 1.65 }, trainOrder: 5,
    },
    'ancient-guardian': {
        id: 'ancient-guardian', factionId: WILDWOOD_FACTION, name: '远古守护者', role: 'frontline',
        attackType: 'siege', armorType: 'heavy', hp: 320, attack: 28, speed: 58, range: 50, interval: 1.4, radius: 17,
        cost: { gold: 98, wood: 62, food: 12 }, train: 16, unlock: 'arms-siege', rootCapable: true, preferStructures: true, trainOrder: 6,
    },
};

export const WILDWOOD_MIX_KINDS = ['thorn-guard', 'stalker', 'treant', 'hawk-rider', 'druid', 'ancient-guardian'].map(id => ({ id, name: WILDWOOD_UNITS[id].name }));
export const WILDWOOD_MIX_LEVELS = [
    { level: 0, label: '停', weight: 0 },
    { level: 1, label: '低', weight: 1 },
    { level: 2, label: '中', weight: 2 },
    { level: 3, label: '高', weight: 3 },
];