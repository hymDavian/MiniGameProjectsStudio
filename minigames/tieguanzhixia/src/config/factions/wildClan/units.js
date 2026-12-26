import { WILD_CLAN_FACTION } from './heroes.js';

const rage = { threshold: 0.35, attackMul: 0.22, seconds: 8 };

export const WILD_CLAN_UNITS = {
    worker: { id: 'worker', factionId: WILD_CLAN_FACTION, name: '苦工', role: 'worker', hp: 58, attack: 0, speed: 106, range: 0, interval: 1, radius: 9, cost: { gold: 28, wood: 0 }, train: 4 },
    axeman: { id: 'axeman', factionId: WILD_CLAN_FACTION, name: '斧手', role: 'frontline', attackType: 'normal', armorType: 'heavy', hp: 175, attack: 17, speed: 90, range: 38, interval: 1.15, radius: 11, cost: { gold: 38, wood: 12, food: 8 }, train: 6, bloodrage: rage, trainOrder: 1 },
    thrower: { id: 'thrower', factionId: WILD_CLAN_FACTION, name: '掷矛手', role: 'ranged', attackType: 'pierce', armorType: 'light', hp: 96, attack: 19, speed: 100, range: 142, interval: 1.45, radius: 10, cost: { gold: 52, wood: 14, food: 9 }, train: 7, antiAir: true, trainOrder: 2 },
    'wolf-rider': { id: 'wolf-rider', factionId: WILD_CLAN_FACTION, name: '狼骑', role: 'mobile', attackType: 'normal', armorType: 'light', hp: 128, attack: 21, speed: 136, range: 44, interval: 1.1, radius: 12, cost: { gold: 58, wood: 32, food: 10 }, train: 13, mounted: true, unlock: 'arms-stable', behavior: 'flank', bloodrage: rage, trainOrder: 3 },
    headhunter: { id: 'headhunter', factionId: WILD_CLAN_FACTION, name: '猎头者', role: 'ranged', attackType: 'pierce', armorType: 'light', hp: 102, attack: 26, speed: 96, range: 155, interval: 1.65, radius: 10, cost: { gold: 62, wood: 18, food: 9 }, train: 9, unlock: 'arms-1', trainOrder: 4 },
    shaman: { id: 'shaman', factionId: WILD_CLAN_FACTION, name: '萨满', role: 'support', attackType: 'magic', armorType: 'light', hp: 110, attack: 10, speed: 94, range: 100, interval: 1.5, radius: 11, cost: { gold: 58, wood: 16, food: 8 }, train: 10, unlock: 'arms-abbey', heal: { radius: 165, amount: 11, interval: 1.55 }, support: { radius: 180, interval: 3.8, blessAttackMul: 0.14, blessSeconds: 5.5 }, totemLayer: { maxActive: 2 }, trainOrder: 5 },
    beast: { id: 'beast', factionId: WILD_CLAN_FACTION, name: '战兽', role: 'frontline', attackType: 'siege', armorType: 'heavy', hp: 260, attack: 32, speed: 72, range: 46, interval: 1.35, radius: 16, cost: { gold: 95, wood: 55, food: 12 }, train: 16, unlock: 'arms-siege', bloodrage: rage, preferStructures: true, trainOrder: 6 },
};

export const WILD_CLAN_MIX_KINDS = ['axeman', 'thrower', 'wolf-rider', 'headhunter', 'shaman', 'beast'].map(id => ({ id, name: WILD_CLAN_UNITS[id].name }));
export const WILD_CLAN_MIX_LEVELS = [
    { level: 0, label: '停', weight: 0 },
    { level: 1, label: '低', weight: 1 },
    { level: 2, label: '中', weight: 2 },
    { level: 3, label: '高', weight: 3 },
];