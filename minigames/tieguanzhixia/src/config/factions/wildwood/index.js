import { WILDWOOD_FACTION, WILDWOOD_HEROES } from './heroes.js';
import { WILDWOOD_UNITS, WILDWOOD_MIX_KINDS, WILDWOOD_MIX_LEVELS } from './units.js';
import { WILDWOOD_LEVELS, WILDWOOD_SIDE_MISSIONS } from './campaign.js';
import { WILDWOOD_TACTICS } from './tactics.js';
import {
    TALENT_TREE, RELICS, TECH_LINES, KEEP_UPGRADES, SETTLEMENT_BUILDINGS, SETTLEMENT_KINDS, SETTLEMENT_RING_RADII,
    DEVELOP_PLANS, PRIORITY_OPTIONS, mixFromPreset,
} from '../../campaign.js';

const woodMix = { 'thorn-guard': 2, stalker: 2, treant: 0, 'hawk-rider': 0, druid: 0, 'ancient-guardian': 0 };

export default {
    factionId: WILDWOOD_FACTION,
    name: '林间异境',
    title: '林间异境',
    brief: '隐身、扎根与古树林哨。',
    order: 4,
    playable: true,
    locked: true,
    unlock: { type: 'campaign-clear', faction: 'bone-legion', level: 6 },
    palette: { primary: '#3d7a52', banner: '#c8e8d0' },
    signature: { id: 'root-stealth', name: '隐身扎根' },
    specialization: {
        offense: { mountedSpeedMul: 1.1, siegeVsStructureMul: 1.05 },
        defense: { towerHpMul: 0.92, structureHpMul: 0.94, repairMul: 1.08 },
        economy: { towerCostMul: 1.05 },
    },
    heroes: WILDWOOD_HEROES,
    units: WILDWOOD_UNITS,
    mixLevels: WILDWOOD_MIX_LEVELS,
    mixKinds: WILDWOOD_MIX_KINDS,
    talents: TALENT_TREE,
    relics: RELICS,
    campaign: { chapters: WILDWOOD_LEVELS, sideMissions: WILDWOOD_SIDE_MISSIONS, tactics: WILDWOOD_TACTICS },
    tech: { lines: TECH_LINES, keepUpgrades: KEEP_UPGRADES },
    buildings: { settlement: SETTLEMENT_BUILDINGS, kinds: SETTLEMENT_KINDS, ringRadii: SETTLEMENT_RING_RADII },
    priorityOptions: PRIORITY_OPTIONS.map((option, index) => ({
        id: option.id, label: option.label,
        mix: index === 0 ? { 'thorn-guard': 2, stalker: 2 } : index === 1 ? { 'thorn-guard': 2, treant: 1 } : index === 2 ? woodMix : { stalker: 2, druid: 2 },
    })),
    randomBattle: {
        units: ['thorn-guard', 'stalker', 'treant', 'hawk-rider', 'druid', 'ancient-guardian'],
        mix: woodMix,
        initial: { player: { 'thorn-guard': 3, stalker: 2 }, ally: { 'thorn-guard': 2, stalker: 2 } },
    },
    defaults: {
        start: { gold: 205, wood: 110, workers: 2 },
        plan: 'balanced',
        mix: woodMix,
        openingUnits: ['thorn-guard', 'stalker'],
    },
    developPlans: DEVELOP_PLANS,
};