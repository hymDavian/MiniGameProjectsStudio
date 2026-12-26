import { BONE_LEGION_FACTION, BONE_LEGION_HEROES } from './heroes.js';
import { BONE_LEGION_UNITS, BONE_LEGION_MIX_KINDS, BONE_LEGION_MIX_LEVELS } from './units.js';
import { BONE_LEGION_LEVELS, BONE_LEGION_SIDE_MISSIONS } from './campaign.js';
import { BONE_LEGION_TACTICS } from './tactics.js';
import {
    TALENT_TREE, RELICS, TECH_LINES, KEEP_UPGRADES, SETTLEMENT_BUILDINGS, SETTLEMENT_KINDS, SETTLEMENT_RING_RADII,
    DEVELOP_PLANS, PRIORITY_OPTIONS, mixFromPreset,
} from '../../campaign.js';

const boneMix = { skeleton: 2, 'bone-archer': 2, ghoul: 0, 'death-knight': 0, 'crypt-witch': 0, 'bone-golem': 0 };

export default {
    factionId: BONE_LEGION_FACTION,
    name: '亡骨军团',
    title: '亡骨军团',
    brief: '尸体池召兵与侵蚀瘟疫。',
    order: 3,
    playable: true,
    locked: true,
    unlock: { type: 'campaign-clear', faction: 'wild-clan', level: 6 },
    palette: { primary: '#5a3d72', banner: '#d8c8e8' },
    signature: { id: 'corpse-plague', name: '尸体池与瘟疫' },
    specialization: {
        offense: { siegeVsStructureMul: 1.16 },
        defense: { towerDamageMul: 0.84, towerHpMul: 0.76, structureHpMul: 0.9, repairMul: 0.88 },
    },
    heroes: BONE_LEGION_HEROES,
    units: BONE_LEGION_UNITS,
    mixLevels: BONE_LEGION_MIX_LEVELS,
    mixKinds: BONE_LEGION_MIX_KINDS,
    talents: TALENT_TREE,
    relics: RELICS,
    campaign: { chapters: BONE_LEGION_LEVELS, sideMissions: BONE_LEGION_SIDE_MISSIONS, tactics: BONE_LEGION_TACTICS },
    tech: { lines: TECH_LINES, keepUpgrades: KEEP_UPGRADES },
    buildings: { settlement: SETTLEMENT_BUILDINGS, kinds: SETTLEMENT_KINDS, ringRadii: SETTLEMENT_RING_RADII },
    priorityOptions: PRIORITY_OPTIONS.map((option, index) => ({
        id: option.id, label: option.label,
        mix: index === 0 ? { skeleton: 2, 'bone-archer': 2 } : index === 1 ? { skeleton: 3, ghoul: 1 } : index === 2 ? boneMix : { ghoul: 2, 'crypt-witch': 2 },
    })),
    randomBattle: {
        units: ['skeleton', 'bone-archer', 'ghoul', 'death-knight', 'crypt-witch', 'bone-golem'],
        mix: boneMix,
        initial: { player: { skeleton: 3, 'bone-archer': 2 }, ally: { skeleton: 2, 'bone-archer': 2 } },
    },
    defaults: {
        start: { gold: 200, wood: 95, workers: 2 },
        plan: 'balanced',
        mix: boneMix,
        openingUnits: ['skeleton', 'bone-archer'],
    },
    developPlans: DEVELOP_PLANS,
};