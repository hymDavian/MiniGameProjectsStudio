import { BONE_LEGION_FACTION } from './heroes.js';
import { PLAGUE_RULES } from './mechanics.js';

const plague = Object.assign({}, PLAGUE_RULES);

export const BONE_LEGION_UNITS = {
    worker: { id: 'worker', factionId: BONE_LEGION_FACTION, name: '掘墓工', role: 'worker', hp: 58, attack: 0, speed: 102, range: 0, interval: 1, radius: 9, cost: { gold: 26, wood: 0 }, train: 4 },
    skeleton: {
        id: 'skeleton', factionId: BONE_LEGION_FACTION, name: '骷髅兵', role: 'frontline',
        attackType: 'normal', armorType: 'light', hp: 108, attack: 14, speed: 96, range: 38, interval: 1.1, radius: 10,
        cost: { gold: 28, wood: 8, food: 6 }, train: 5, trainOrder: 1,
        corpseCost: 1, corpseRequired: true,
    },
    'bone-archer': {
        id: 'bone-archer', factionId: BONE_LEGION_FACTION, name: '骷髅弓手', role: 'ranged',
        attackType: 'pierce', armorType: 'light', hp: 88, attack: 18, speed: 94, range: 148, interval: 1.5, radius: 10,
        cost: { gold: 48, wood: 14, food: 7 }, train: 7, antiAir: true, trainOrder: 2,
        corpseCost: 1,
    },
    ghoul: {
        id: 'ghoul', factionId: BONE_LEGION_FACTION, name: '食尸鬼', role: 'mobile',
        attackType: 'normal', armorType: 'light', hp: 122, attack: 20, speed: 118, range: 42, interval: 1.05, radius: 11,
        cost: { gold: 44, wood: 10, food: 8 }, train: 8, trainOrder: 3,
        corpseHarvest: { radius: 140 },
    },
    'death-knight': {
        id: 'death-knight', factionId: BONE_LEGION_FACTION, name: '黑骑士', role: 'mobile',
        attackType: 'normal', armorType: 'heavy', hp: 195, attack: 24, speed: 112, range: 44, interval: 1.15, radius: 13,
        cost: { gold: 72, wood: 22, food: 10 }, train: 12, mounted: true, unlock: 'arms-stable', antiMounted: { mul: 1.15 }, trainOrder: 4,
    },
    'crypt-witch': {
        id: 'crypt-witch', factionId: BONE_LEGION_FACTION, name: '尸巫', role: 'ranged',
        attackType: 'magic', armorType: 'light', hp: 98, attack: 22, speed: 90, range: 128, interval: 1.55, radius: 11,
        cost: { gold: 62, wood: 18, food: 8 }, train: 10, unlock: 'arms-abbey', trainOrder: 5,
        plague,
    },
    'bone-golem': {
        id: 'bone-golem', factionId: BONE_LEGION_FACTION, name: '骨巨像', role: 'frontline',
        attackType: 'siege', armorType: 'heavy', hp: 248, attack: 28, speed: 68, range: 48, interval: 1.35, radius: 16,
        cost: { gold: 88, wood: 48, food: 11 }, train: 16, unlock: 'arms-siege', preferStructures: true, trainOrder: 6,
    },
};

export const BONE_LEGION_MIX_KINDS = ['skeleton', 'bone-archer', 'ghoul', 'death-knight', 'crypt-witch', 'bone-golem'].map(id => ({ id, name: BONE_LEGION_UNITS[id].name }));
export const BONE_LEGION_MIX_LEVELS = [
    { level: 0, label: '停', weight: 0 },
    { level: 1, label: '低', weight: 1 },
    { level: 2, label: '中', weight: 2 },
    { level: 3, label: '高', weight: 3 },
];