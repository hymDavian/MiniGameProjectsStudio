import { WILD_CLAN_FACTION, WILD_CLAN_HEROES } from './heroes.js';
import { WILD_CLAN_UNITS, WILD_CLAN_MIX_KINDS, WILD_CLAN_MIX_LEVELS } from './units.js';
import { WILD_CLAN_LEVELS, WILD_CLAN_SIDE_MISSIONS } from './campaign.js';
import { WILD_CLAN_TACTICS } from './tactics.js';
import {
    TALENT_TREE, RELICS, TECH_LINES, KEEP_UPGRADES, SETTLEMENT_BUILDINGS, SETTLEMENT_KINDS, SETTLEMENT_RING_RADII,
    DEVELOP_PLANS, PRIORITY_OPTIONS, mixFromPreset,
} from '../../campaign.js';

const wildMix = { axeman: 2, thrower: 2, 'wolf-rider': 0, headhunter: 0, shaman: 0, beast: 0 };

export default {
    factionId: WILD_CLAN_FACTION,
    name: '荒野氏族',
    title: '荒野氏族',
    brief: '部落血怒与狼骑骚扰，图腾守点。',
    order: 2,
    playable: true,
    locked: false,
    unlock: { type: 'default' },
    palette: { primary: '#9a4a3a', banner: '#e8c9b8' },
    signature: { id: 'bloodrage-totem', name: '血怒与图腾' },
    specialization: {
        offense: { mountedSpeedMul: 1.1 },
        defense: { towerDamageMul: 0.9, towerHpMul: 0.82, structureHpMul: 0.92 },
    },
    heroes: WILD_CLAN_HEROES,
    units: WILD_CLAN_UNITS,
    mixLevels: WILD_CLAN_MIX_LEVELS,
    mixKinds: WILD_CLAN_MIX_KINDS,
    talents: TALENT_TREE,
    relics: RELICS,
    campaign: { chapters: WILD_CLAN_LEVELS, sideMissions: WILD_CLAN_SIDE_MISSIONS, tactics: WILD_CLAN_TACTICS },
    tech: { lines: TECH_LINES, keepUpgrades: KEEP_UPGRADES },
    buildings: { settlement: SETTLEMENT_BUILDINGS, kinds: SETTLEMENT_KINDS, ringRadii: SETTLEMENT_RING_RADII },
    priorityOptions: PRIORITY_OPTIONS.map((option, index) => ({ id: option.id, label: option.label, mix: index === 0 ? { axeman: 2, thrower: 2 } : index === 1 ? { axeman: 3, thrower: 1 } : index === 2 ? wildMix : { 'wolf-rider': 2, headhunter: 2 } })),
    randomBattle: {
        units: ['axeman', 'thrower', 'wolf-rider', 'headhunter', 'shaman', 'beast'],
        mix: wildMix,
        initial: { player: { axeman: 3, thrower: 2 }, ally: { axeman: 2, thrower: 2 } },
    },
    defaults: {
        start: { gold: 210, wood: 110, workers: 2 },
        plan: 'balanced',
        mix: wildMix,
        openingUnits: ['axeman', 'thrower'],
    },
    developPlans: DEVELOP_PLANS,
};