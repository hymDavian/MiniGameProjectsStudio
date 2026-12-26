import { MAGMA_EMPIRE_FACTION, MAGMA_EMPIRE_HEROES } from './heroes.js';
import { MAGMA_EMPIRE_UNITS, MAGMA_EMPIRE_MIX_KINDS, MAGMA_EMPIRE_MIX_LEVELS } from './units.js';
import { MAGMA_EMPIRE_LEVELS, MAGMA_EMPIRE_SIDE_MISSIONS } from './campaign.js';
import { MAGMA_EMPIRE_TACTICS } from './tactics.js';
import {
    TALENT_TREE, RELICS, TECH_LINES, KEEP_UPGRADES, SETTLEMENT_BUILDINGS, SETTLEMENT_KINDS, SETTLEMENT_RING_RADII,
    DEVELOP_PLANS, PRIORITY_OPTIONS,
} from '../../campaign.js';

const magmaMix = { 'hammer-infantry': 2, musketeer: 2, mortar: 0, 'siege-tank': 0, sapper: 0, 'fire-bomber': 0, 'magma-beast': 0 };

export default {
    factionId: MAGMA_EMPIRE_FACTION,
    name: '熔岩帝国',
    title: '熔岩帝国',
    brief: '重甲火器、攻城器械与地雷工事。',
    order: 5,
    playable: true,
    locked: true,
    unlock: { type: 'campaign-clear', faction: 'wildwood', level: 6 },
    palette: { primary: '#b85c2a', banner: '#f0d4b8' },
    signature: { id: 'siege-mines', name: '攻城火器' },
    specialization: {
        offense: { siegeVsStructureMul: 1.22 },
        defense: { structureHpMul: 1.12, towerHpMul: 1.08, repairMul: 1.18, allyDamageTakenMul: 0.9 },
        economy: { towerCostMul: 1.06 },
    },
    heroes: MAGMA_EMPIRE_HEROES,
    units: MAGMA_EMPIRE_UNITS,
    mixLevels: MAGMA_EMPIRE_MIX_LEVELS,
    mixKinds: MAGMA_EMPIRE_MIX_KINDS,
    talents: TALENT_TREE,
    relics: RELICS,
    campaign: { chapters: MAGMA_EMPIRE_LEVELS, sideMissions: MAGMA_EMPIRE_SIDE_MISSIONS, tactics: MAGMA_EMPIRE_TACTICS },
    tech: { lines: TECH_LINES, keepUpgrades: KEEP_UPGRADES },
    buildings: { settlement: SETTLEMENT_BUILDINGS, kinds: SETTLEMENT_KINDS, ringRadii: SETTLEMENT_RING_RADII },
    priorityOptions: PRIORITY_OPTIONS.map((option, index) => ({
        id: option.id, label: option.label,
        mix: index === 0 ? { 'hammer-infantry': 2, musketeer: 2 }
            : index === 1 ? { 'hammer-infantry': 3, mortar: 1 }
                : index === 2 ? magmaMix
                    : { mortar: 1, 'siege-tank': 1, sapper: 1 },
    })),
    randomBattle: {
        units: ['hammer-infantry', 'musketeer', 'mortar', 'siege-tank', 'sapper', 'fire-bomber', 'magma-beast'],
        mix: magmaMix,
        initial: { player: { 'hammer-infantry': 3, musketeer: 2 }, ally: { 'hammer-infantry': 2, musketeer: 2 } },
    },
    defaults: {
        start: { gold: 215, wood: 105, stone: 40, workers: 2 },
        plan: 'balanced',
        mix: magmaMix,
        openingUnits: ['hammer-infantry', 'musketeer'],
    },
    developPlans: DEVELOP_PLANS,
};