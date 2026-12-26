/** 路线图占位阵营：共用科技/建筑表，战役 6 关骨架，默认锁定。 */
import {
    TALENT_TREE, RELICS, TECH_LINES, KEEP_UPGRADES, SETTLEMENT_BUILDINGS, SETTLEMENT_KINDS, SETTLEMENT_RING_RADII,
    DEVELOP_PLANS, PRIORITY_OPTIONS, mixFromPreset,
} from '../campaign.js';

function hero(id, factionId, name, unlockLevel, gacha) {
    return {
        id, factionId, name, title: name, brief: name,
        hpMul: 1, speedMul: 1, attackMul: 1, rangeMul: 1,
        attackType: 'normal', armorType: 'heavy', aura: { taken: 0.08 },
        skillName: '盾击', skill: { kind: 'shield', rangeMul: 1 }, skillMul: 1, unlockLevel: unlockLevel || 1, gacha: gacha || false,
        skill2Name: '坚壁阵', skill2: { kind: 'guarding-stance', name: '坚壁阵', cooldown: 16, seconds: 3, reduce: 0.4, allyReduce: 0.18, radius: 180 },
        skill3Name: '震地', skill3: { kind: 'iron-quake', name: '震地', cooldown: 24, radius: 200, damageMul: 1.25, stun: 1.4, knockback: 42 },
    };
}

function unit(id, factionId, name, role, atk, arm) {
    return {
        id, factionId, name, role,
        attackType: atk || 'normal', armorType: arm || 'light',
        hp: 130, attack: 16, speed: 92, range: role === 'ranged' ? 140 : 40, interval: 1.2, radius: 11,
        cost: { gold: 42, wood: 12, food: 8 }, train: 7, trainOrder: 1,
    };
}

function levels(factionLabel) {
    const base = {
        waves: { at: [40, 95], sizes: [3, 4] },
        enemy: { hpMul: 1.05, attackMul: 1.02, outpostHp: 1200, nestHp: 2500, outpostGuard: 2, nestGuard: 1 },
        start: { gold: 210, wood: 100, workers: 2 },
        reward: { medals: 1 },
    };
    return [1, 2, 3, 4, 5, 6].map(i => Object.assign({}, base, {
        id: i,
        name: factionLabel + ' · 第 ' + i + ' 章',
        variant: '战役骨架',
        brief: '摧毁' + (i < 6 ? '敌军前哨' : '敌方主寨') + '。',
        objective: { type: 'destroy', target: i < 6 ? 'outpost' : 'nest' },
        tip: factionLabel + ' 战役占位关：玩法循环与铁冠一致，数值批次待专精。',
    }));
}

export function createStubFaction(spec) {
    const {
        factionId, name, title, brief, order, signature, locked,
        heroes: heroIds, units: combatUnitIds, unlock,
    } = spec;
    const heroes = {};
    heroIds.forEach((id, index) => {
        heroes[id] = hero(id, factionId, name + '英雄' + (index + 1), index === 0 ? 1 : index + 2, index === heroIds.length - 1);
    });
    const units = { worker: { id: 'worker', factionId, name: '工人', role: 'worker', hp: 60, attack: 0, speed: 104, range: 0, interval: 1, radius: 9, cost: { gold: 30, wood: 0 }, train: 4 } };
    combatUnitIds.forEach((id, index) => {
        const role = index % 2 === 1 ? 'ranged' : 'frontline';
        units[id] = unit(id, factionId, name + '兵' + (index + 1), role, role === 'ranged' ? 'pierce' : 'normal', role === 'ranged' ? 'light' : 'heavy');
        units[id].trainOrder = index + 1;
    });
    const mix = {};
    combatUnitIds.slice(0, 2).forEach((id, i) => { mix[id] = i === 0 ? 2 : 2; });
    const LEVELS = levels(name);
    const sideMissions = LEVELS.map((lv, i) => [lv.name, '推进战役节点。', 'visit', { gold: 35 + i * 5 }]);
    const tactics = LEVELS.map(lv => ({ id: lv.id, opening: lv.name, hint: lv.brief, waves: [{ name: '来袭', brief: '正面压迫。', lanes: [{ squad: 'keep', dir: 'center' }] }] }));
    return {
        factionId,
        name,
        title: title || name,
        brief,
        order,
        playable: true,
        locked: locked !== false,
        unlock: unlock || { type: 'campaign-clear', faction: 'wild-clan', level: 6 },
        palette: spec.palette || { primary: '#666', banner: '#ccc' },
        signature,
        heroes,
        units,
        mixKinds: combatUnitIds.map(id => ({ id, name: units[id].name })),
        talents: TALENT_TREE,
        relics: RELICS,
        campaign: { chapters: LEVELS, sideMissions, tactics },
        tech: { lines: TECH_LINES, keepUpgrades: KEEP_UPGRADES },
        buildings: { settlement: SETTLEMENT_BUILDINGS, kinds: SETTLEMENT_KINDS, ringRadii: SETTLEMENT_RING_RADII },
        priorityOptions: PRIORITY_OPTIONS.map((option, index) => ({ id: option.id, label: option.label, mix: mixFromPreset(index) })),
        randomBattle: { units: combatUnitIds, mix, initial: { player: { [combatUnitIds[0]]: 3, [combatUnitIds[1]]: 2 } } },
        defaults: { start: { gold: 210, wood: 100, workers: 2 }, plan: 'balanced', mix, openingUnits: combatUnitIds.slice(0, 2) },
        developPlans: DEVELOP_PLANS,
    };
}