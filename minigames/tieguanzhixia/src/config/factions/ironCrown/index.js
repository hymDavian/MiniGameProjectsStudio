// 铁冠人类阵营配置入口：聚合本族英雄/兵种/天赋/圣物/战役/建筑/科技。
// 过渡阶段先从旧 campaign.js 再导出，F4 运行时抽象完成后再把其余表迁入本目录。
import { IRON_CROWN_FACTION, IRON_CROWN_HEROES } from './heroes.js';
import { IRON_CROWN_UNITS, IRON_CROWN_MIX_LEVELS, IRON_CROWN_MIX_KINDS } from './units.js';
import { CHAPTER_TACTICS } from '../../chapterTactics.js';
import {
    TALENT_TREE, RELICS, LEVELS, TECH_LINES, KEEP_UPGRADES,
    SETTLEMENT_BUILDINGS, SETTLEMENT_KINDS, SETTLEMENT_RING_RADII,
    DEVELOP_PLANS, PRIORITY_OPTIONS, mixFromPreset, CHAPTER_SIDE_MISSIONS,
} from '../../campaign.js';

export default {
    factionId: IRON_CROWN_FACTION,
    name: '铁冠人类',
    title: '铁冠之下',
    brief: '均衡稳健的人族城邦，工事与步兵成熟。',
    order: 1,
    playable: true,
    locked: false,
    unlock: { type: 'default' },
    palette: { primary: '#3d6ea5', banner: '#c9d6e8' },
    signature: { id: 'fortification', name: '工事体系' },
    specialization: {
        defense: { towerDamageMul: 1.1, towerHpMul: 1.12, structureHpMul: 1.06, repairMul: 1.22 },
        economy: { towerCostMul: 0.9 },
    },
    heroes: IRON_CROWN_HEROES,
    units: IRON_CROWN_UNITS,
    mixLevels: IRON_CROWN_MIX_LEVELS,
    mixKinds: IRON_CROWN_MIX_KINDS,
    talents: TALENT_TREE,
    relics: RELICS,
    // 战役章节、支线目标与波次战术都归本族配置（原侧栏/战术表从系统代码按 levelId 写死）。
    campaign: { chapters: LEVELS, sideMissions: CHAPTER_SIDE_MISSIONS, tactics: CHAPTER_TACTICS },
    tech: { lines: TECH_LINES, keepUpgrades: KEEP_UPGRADES },
    buildings: {
        settlement: SETTLEMENT_BUILDINGS,
        kinds: SETTLEMENT_KINDS,
        ringRadii: SETTLEMENT_RING_RADII,
    },
    // 旧四档“盾/弓”预设：人族沿用既有取值；其他阵营可自带 priorityOptions，或用前两个兵种自动生成。
    priorityOptions: PRIORITY_OPTIONS.map((option, index) => ({ id: option.id, label: option.label, mix: mixFromPreset(index) })),
    // 随机对战可用兵种与默认配比：V1.1 加入长枪/教士/投石车（默认配比 0，不影响 V0.5 基线）。
    randomBattle: {
        units: ['shield', 'archer', 'rider', 'wader', 'medic', 'flyer', 'crossbow', 'spearman', 'priest', 'catapult', 'knight', 'militia', 'scout', 'ram', 'engineer', 'pyromancer', 'warlock'],
        mix: { shield: 2, archer: 2, rider: 0, wader: 0, medic: 0, flyer: 0, crossbow: 0, spearman: 0, priest: 0, catapult: 0, knight: 0, militia: 0, scout: 0, ram: 0, engineer: 0, pyromancer: 0, warlock: 0 },
        initial: { player: { shield: 3, archer: 2 }, ally: { shield: 2, archer: 2 } },
    },
    defaults: {
        start: { gold: 220, wood: 100, workers: 2 },
        plan: 'balanced',
        mix: { shield: 2, archer: 2, rider: 0, wader: 0, medic: 0, flyer: 0, crossbow: 0, spearman: 0, priest: 0, catapult: 0, knight: 0, militia: 0, scout: 0, ram: 0, engineer: 0, pyromancer: 0, warlock: 0 },
        openingUnits: ['shield', 'archer'],
    },
    developPlans: DEVELOP_PLANS,
};
