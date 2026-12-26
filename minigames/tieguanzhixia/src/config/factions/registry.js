// 阵营注册表与解析器（多族框架 F1）。
// 运行时通过 getFaction / resolveHero / resolveUnit 等取阵营配置，禁止再写死 import 人族表。
// 过渡阶段：现有人族配置先聚合在 ironCrown/index.js；后续阵营按同一结构登记进来。
// 注意：本文件不 import config/campaign.js 之外的系统代码；config/campaign.js 也不能 import 本文件（避免 registry↔campaign 新环）。

import ironCrown from './ironCrown/index.js';
import wildClan from './wildClan/index.js';
import boneLegion from './boneLegion/index.js';
import wildwood from './wildwood/index.js';
import magmaEmpire from './magmaEmpire/index.js';
import { ATTACK_TYPES, ARMOR_TYPES, UNIT_ROLES, FORMATIONS, BEHAVIORS } from '../shared/combat.js';

export const FACTION_REGISTRY = [ironCrown, wildClan, boneLegion, wildwood, magmaEmpire].map(def => ({
    id: def.factionId,
    name: def.name,
    title: def.title,
    brief: def.brief,
    order: def.order,
    playable: def.playable !== false,
    locked: !!def.locked,
    unlock: def.unlock || { type: 'default' },
    palette: def.palette || {},
    signature: def.signature || null,
    config: def,
}));

// 兼容把“原始阵营配置”直接追加进注册表数组的接入方式（测试注入/后续阵营登记）：
// 统一补成带 id/config 的注册项，再建索引，避免下游读到 half-wrapped 的条目。
function wrapFactionConfig(def) {
    return {
        id: def.factionId || def.id,
        name: def.name,
        title: def.title,
        brief: def.brief,
        order: def.order,
        playable: def.playable !== false,
        locked: !!def.locked,
        unlock: def.unlock || { type: 'default' },
        palette: def.palette || {},
        signature: def.signature || null,
        config: def,
    };
}
for (let i = 0; i < FACTION_REGISTRY.length; i++) {
    const entry = FACTION_REGISTRY[i];
    if (entry && !entry.config && entry.factionId) FACTION_REGISTRY[i] = wrapFactionConfig(entry);
}

// 16 号清单之外、但现有界面/随机对战会直接读取的字段兜底：
// 新阵营没写 mixKinds / mixLevels / randomBattle 时，按本族 units 推导，并在 validateRegistry 里 warning，不静默。
// 默认档位标签与 config/campaign.js 的 MIX_LEVELS 一致；这里不 import campaign.js，保持 registry 无额外相对依赖。
const DEFAULT_MIX_LEVELS = [
    { level: 0, label: '停', weight: 0 },
    { level: 1, label: '低', weight: 1 },
    { level: 2, label: '中', weight: 2 },
    { level: 3, label: '高', weight: 3 },
];
const FACTION_FALLBACKS = new WeakMap();
function techNodeName(config, techId) {
    const lines = config && config.tech && Array.isArray(config.tech.lines) ? config.tech.lines : [];
    for (const line of lines) {
        const node = (line.nodes || []).find(item => item.id === techId);
        if (node) return node.name || techId;
    }
    return techId;
}
function ensureFactionContentDefaults(config) {
    if (!config || typeof config !== 'object') return;
    const applied = [];
    const units = config.units && typeof config.units === 'object' ? config.units : {};
    const unitIds = Object.keys(units).filter(id => id !== 'worker');
    if (!Array.isArray(config.mixLevels) || !config.mixLevels.length) {
        config.mixLevels = DEFAULT_MIX_LEVELS.map(item => Object.assign({}, item));
        applied.push('mixLevels');
    }
    if (!Array.isArray(config.mixKinds) || !config.mixKinds.length) {
        config.mixKinds = unitIds.map(id => {
            const unit = units[id] || {};
            const kind = { id, name: unit.name || id };
            if (unit.unlock) { kind.unlock = unit.unlock; kind.unlockLabel = techNodeName(config, unit.unlock); }
            return kind;
        });
        applied.push('mixKinds');
    }
    if (!config.randomBattle || typeof config.randomBattle !== 'object') {
        config.randomBattle = { units: unitIds };
        applied.push('randomBattle');
    }
    if (applied.length) FACTION_FALLBACKS.set(config, applied);
}
for (const entry of FACTION_REGISTRY) if (entry && entry.config) ensureFactionContentDefaults(entry.config);

const FACTION_MAP = new Map(FACTION_REGISTRY.map(f => [f.id, f]));

/** 默认阵营 id：注册表第一个可玩阵营。 */
export const DEFAULT_FACTION_ID = FACTION_REGISTRY.find(f => f.playable)?.id || ironCrown.factionId;

/**
 * 技能 kind 契约：与 systems/heroCombat.js 的 castPrimarySkill / castSkill2 / castSkill3 分支一一对应。
 * heroCombat 新增技能 kind 时必须同步在这里登记，否则 validateRegistry 会报“没有实现”。
 */
export const SKILL_KINDS = {
    primary: ['shield', 'piercing-arrow', 'ash-curse'],
    secondary: ['guarding-stance', 'rapid-volley', 'rejuvenation', 'lancer-charge'],
    ultimate: ['iron-quake', 'thorn-trap', 'flame-storm', 'lancer-sweep'],
};

/** 取阵营定义；未知名回退默认阵营，不再回退到写死的人族英雄。 */
export function getFaction(factionId) {
    return FACTION_MAP.get(factionId) || FACTION_MAP.get(DEFAULT_FACTION_ID) || null;
}

/** 全部已登记阵营（按 order 排序）。 */
export function listFactions(filter) {
    const list = FACTION_REGISTRY.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    if (filter === 'playable') return list.filter(f => f.playable && !f.locked);
    return list;
}

export function factionExists(factionId) {
    return FACTION_MAP.has(factionId);
}

function configOf(factionId) {
    const faction = FACTION_MAP.get(factionId) || FACTION_MAP.get(DEFAULT_FACTION_ID);
    return faction ? faction.config : null;
}

// ── 英雄 / 兵种解析器 ───────────────────────────────────────────────

/** 解析阵营内英雄；查不到回退该阵营第一名免费英雄，再回退默认阵营。 */
export function resolveHero(factionId, heroId) {
    const faction = getFaction(factionId);
    if (!faction) return null;
    const pool = faction.config.heroes || {};
    if (pool[heroId]) return pool[heroId];
    const fallback = Object.keys(pool).find(id => !pool[id].gacha) || Object.keys(pool)[0];
    return fallback ? pool[fallback] : null;
}

/** 解析阵营内兵种。 */
export function resolveUnit(factionId, unitId) {
    const faction = getFaction(factionId);
    if (!faction) return null;
    return (faction.config.units || {})[unitId] || null;
}

/** 阵营英雄 id 列表（用于熟练/卡池/成就动态枚举，禁止写死）。 */
export function heroIdsOf(factionId) {
    const faction = getFaction(factionId);
    return faction ? Object.keys(faction.config.heroes || {}) : [];
}

/** 阵营可训练兵种 id 列表（不含工人，工人单独取）。 */
export function unitIdsOf(factionId, { includeWorker = false } = {}) {
    const faction = getFaction(factionId);
    if (!faction) return [];
    return Object.keys(faction.config.units || {}).filter(id => includeWorker || id !== 'worker');
}

/** 阵营兵种定义（字典）。 */
export function unitsOf(factionId) {
    const faction = getFaction(factionId);
    return faction ? faction.config.units || {} : {};
}

/** 阵营英雄定义（字典）。 */
export function heroesOf(factionId) {
    const faction = getFaction(factionId);
    return faction ? faction.config.heroes || {} : {};
}

/** 卡池英雄：阵营配置里 gacha: true 的英雄；没有则 null（调用方自行回退，避免写死 lancer）。 */
export function gachaHeroOf(factionId) {
    const heroes = heroesOf(factionId);
    return Object.values(heroes).find(hero => hero && hero.gacha) || null;
}

/** 本族全部卡池英雄（按配置顺序）；V1.1 起卡池可有多名候选，征募时优先抽未拥有的。 */
export function gachaHeroesOf(factionId) {
    const heroes = heroesOf(factionId);
    return Object.values(heroes).filter(hero => hero && hero.gacha);
}

// ── 战役 / 科技 / 建筑 / 成长配置解析器 ─────────────────────────────

/** 本族战役章节（关卡）列表。 */
export function chaptersOf(factionId) {
    const cfg = configOf(factionId);
    return cfg && cfg.campaign && Array.isArray(cfg.campaign.chapters) ? cfg.campaign.chapters : [];
}

/** 本族关卡附带的支线任务内容（与 chapters 同序，可缺省）。 */
export function sideMissionsOf(factionId) {
    const cfg = configOf(factionId);
    return cfg && cfg.campaign && Array.isArray(cfg.campaign.sideMissions) ? cfg.campaign.sideMissions : [];
}

/** 按阵营解析关卡；找不到先回退本族第一关，本族没有章节时返回 null（由调用方明确报错，不静默套用人族关卡）。 */
export function resolveLevel(factionId, levelId) {
    const chapters = chaptersOf(factionId);
    return chapters.find(level => level.id === levelId) || chapters[0] || null;
}

/** 本族科技线。 */
export function techLinesOf(factionId) {
    const cfg = configOf(factionId);
    return cfg && cfg.tech && Array.isArray(cfg.tech.lines) ? cfg.tech.lines : [];
}

/** 本族全部科技节点（附 line / lineId），顺序按配置。 */
export function techNodesOf(factionId) {
    const list = [];
    techLinesOf(factionId).forEach(line => (line.nodes || []).forEach(node => list.push(Object.assign({ line: line.name, lineId: line.id }, node))));
    return list;
}

/** 按阵营解析科技节点。 */
export function techNodeById(factionId, nodeId) {
    return techNodesOf(factionId).find(node => node.id === nodeId) || null;
}

/** 解析阵营科技节点（文档 14 §7 命名契约；等价 techNodeById）。 */
export function resolveTech(factionId, techId) {
    return techNodeById(factionId, techId);
}

/** 解析阵营聚落建筑：按科技 id 键取；也支持按建筑 kind / 显式 id 取。查不到返回 null。 */
export function resolveBuilding(factionId, buildingId) {
    const buildings = settlementBuildingsOf(factionId);
    if (buildings[buildingId]) return buildings[buildingId];
    return Object.values(buildings).find(spec => spec && (spec.id === buildingId || spec.kind === buildingId)) || null;
}

/** 主城升级表。 */
export function keepUpgradesOf(factionId) {
    const cfg = configOf(factionId);
    return cfg && cfg.tech && Array.isArray(cfg.tech.keepUpgrades) ? cfg.tech.keepUpgrades : [];
}

/** 聚落建筑表（以科技节点 id 为键）。 */
export function settlementBuildingsOf(factionId) {
    const cfg = configOf(factionId);
    const buildings = cfg && cfg.buildings && cfg.buildings.settlement;
    return buildings && typeof buildings === 'object' ? buildings : {};
}

/** 聚落建筑外观 kind 清单（去重，供渲染/校验共用）。 */
export function settlementKindsOf(factionId) {
    const buildings = settlementBuildingsOf(factionId);
    return Object.keys(buildings).map(id => buildings[id].kind).filter((kind, index, all) => typeof kind === 'string' && kind && all.indexOf(kind) === index);
}

/** 聚落三层环半径。 */
export function settlementRingRadiiOf(factionId) {
    const cfg = configOf(factionId);
    return (cfg && cfg.buildings && cfg.buildings.ringRadii) || { inner: 215, mid: 325, outer: 430 };
}

/** 发展纲领列表。 */
export function developPlansOf(factionId) {
    const cfg = configOf(factionId);
    return cfg && Array.isArray(cfg.developPlans) && cfg.developPlans.length ? cfg.developPlans : [];
}

/** 天赋树 / 圣物（阵营专属部分）。 */
export function talentsOf(factionId) {
    const cfg = configOf(factionId);
    return cfg && Array.isArray(cfg.talents) ? cfg.talents : [];
}

export function relicsOf(factionId) {
    const cfg = configOf(factionId);
    return cfg && Array.isArray(cfg.relics) ? cfg.relics : [];
}

/** 阵营默认兵种配比：配置 defaults.mix 优先，否则前两个非工人兵种各 2 档。 */
export function defaultMixOf(factionId) {
    const cfg = configOf(factionId);
    const units = (cfg && cfg.units) || {};
    const declared = cfg && cfg.defaults && cfg.defaults.mix && typeof cfg.defaults.mix === 'object' ? cfg.defaults.mix : null;
    const mix = {};
    Object.keys(units).forEach(id => { if (id !== 'worker') mix[id] = 0; });
    if (declared) {
        Object.keys(declared).forEach(id => {
            if (id === 'worker' || mix[id] === undefined) return;
            const value = Number(declared[id]);
            if (Number.isFinite(value)) mix[id] = Math.max(0, Math.min(3, Math.round(value)));
        });
        return mix;
    }
    Object.keys(mix).slice(0, 2).forEach(id => { mix[id] = 2; });
    return mix;
}

/** 战役开局默认赠送的兵种 id（不含工人）；配置 defaults.openingUnits 优先。 */
export function openingUnitsOf(factionId) {
    const cfg = configOf(factionId);
    const units = (cfg && cfg.units) || {};
    const declared = cfg && cfg.defaults && Array.isArray(cfg.defaults.openingUnits) ? cfg.defaults.openingUnits : null;
    if (declared) return declared.filter(id => Boolean(units[id]) && id !== 'worker');
    return Object.keys(units).filter(id => id !== 'worker').slice(0, 2);
}

/** 随机对战可招募兵种：配置 randomBattle.units 优先，否则全部非工人兵种。 */
export function randomBattleUnitsOf(factionId) {
    const cfg = configOf(factionId);
    const units = (cfg && cfg.units) || {};
    const declared = cfg && cfg.randomBattle && Array.isArray(cfg.randomBattle.units) ? cfg.randomBattle.units : null;
    if (declared) return declared.filter(id => Boolean(units[id]) && id !== 'worker');
    return Object.keys(units).filter(id => id !== 'worker');
}

/**
 * 随机对战开局兵种：配置 randomBattle.initial 优先（人族=盾3弓2 / 盟友盾2弓2）；
 * 缺省按本族可招募兵种前两名生成同样的 3+2 / 2+2 结构。
 */
export function randomBattleInitialOf(factionId) {
    const cfg = configOf(factionId);
    const available = randomBattleUnitsOf(factionId);
    const declared = cfg && cfg.randomBattle && cfg.randomBattle.initial && typeof cfg.randomBattle.initial === 'object' ? cfg.randomBattle.initial : null;
    const read = source => {
        const out = {};
        if (!source || typeof source !== 'object') return out;
        Object.keys(source).forEach(id => {
            if (available.indexOf(id) === -1) return;
            const count = Math.floor(Number(source[id]) || 0);
            if (count > 0) out[id] = count;
        });
        return out;
    };
    const fallback = (first, second) => {
        const out = {};
        if (available[0]) out[available[0]] = first;
        if (available[1]) out[available[1]] = second;
        return out;
    };
    const player = read(declared && declared.player);
    const ally = read(declared && declared.ally);
    return {
        player: Object.keys(player).length ? player : fallback(3, 2),
        ally: Object.keys(ally).length ? ally : fallback(2, 2),
    };
}

/** normalizeMeta 用的本族白名单（英雄/兵种/关卡 id），避免把其他阵营的熟练/战史写进本族。 */
export function metaWhitelistOf(factionId) {
    return {
        heroIds: heroIdsOf(factionId),
        // 与 progressService 清洗层一致：熟练字段允许 worker（旧档可能残留），玩法层不产出 worker 熟练。
        unitIds: unitIdsOf(factionId, { includeWorker: true }),
        levelIds: chaptersOf(factionId).map(level => level.id),
    };
}

/** 随机对战默认配比：配置 randomBattle.mix 优先，否则本族默认配比。 */
export function randomBattleMixOf(factionId) {
    const cfg = configOf(factionId);
    const declared = cfg && cfg.randomBattle && cfg.randomBattle.mix && typeof cfg.randomBattle.mix === 'object' ? cfg.randomBattle.mix : null;
    const base = defaultMixOf(factionId);
    if (!declared) return base;
    const mix = {};
    Object.keys(base).forEach(id => { mix[id] = 0; });
    Object.keys(declared).forEach(id => {
        if (id === 'worker' || mix[id] === undefined) return;
        const value = Number(declared[id]);
        if (Number.isFinite(value)) mix[id] = Math.max(0, Math.min(3, Math.round(value)));
    });
    return mix;
}

/**
 * 启动期配置校验（F5）。按文档契约汇总：
 * - 阵营 id 全局唯一；英雄/兵种/建筑/科技/关卡 id 仅阵营内唯一（跨阵营允许重名）；
 * - 名称、成本、工期、技能槽与技能 kind 实现、兵种角色/攻防标签、worker 存在；
 * - 引用完整性：兵种 unlock → 科技节点、关卡 heroUnlock → 本族英雄、关卡 startUnits → 本族兵种、
 *   mixKinds/randomBattle → 本族兵种、建筑 → 外观 kind、圣物/天赋 effect。
 * 不抛异常，只返回报告；issues 为硬错误，warnings 为可运行的配置缺口（同样不能静默忽略，自检应一并展示）。
 */
export function validateRegistry(registries = FACTION_REGISTRY) {
    const issues = [];
    const warnings = [];
    const factionIds = new Set();
    const isObj = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
    const isText = value => typeof value === 'string' && value.trim().length > 0;
    const isNum = (value, min = 0) => typeof value === 'number' && Number.isFinite(value) && value >= min;
    const hasCost = cost => isObj(cost) && Object.keys(cost).some(key => isNum(cost[key]) && cost[key] > 0);

    for (const faction of registries) {
        const prefix = `[${faction && faction.id ? faction.id : '?'}]`;
        if (!faction || !isText(faction.id)) { issues.push(`${prefix} 阵营缺少 id`); continue; }
        if (factionIds.has(faction.id)) issues.push(`${prefix} 阵营 id 重复`);
        factionIds.add(faction.id);
        if (!faction.config) { issues.push(`${prefix} 缺少阵营配置 config`); continue; }
        const cfg = faction.config;
        (FACTION_FALLBACKS.get(cfg) || []).forEach(field => {
            warnings.push(`${prefix} 未配置 ${field}，已按本族 units 自动推导默认值（建议按 16 号清单之外显式补上）`);
        });
        if (cfg.factionId !== faction.id) issues.push(`${prefix} config.factionId(${cfg.factionId}) 与注册 id 不一致`);
        if (!isText(faction.name)) issues.push(`${prefix} 缺少阵营名 name`);

        // 科技树先收集，供兵种 unlock / 建筑等引用校验。
        const tech = isObj(cfg.tech) ? cfg.tech : {};
        const techLines = Array.isArray(tech.lines) ? tech.lines : [];
        const techNodeIds = new Set();
        const techLineIds = new Set();
        if (!techLines.length) issues.push(`${prefix} 缺少科技线 tech.lines`);
        techLines.forEach((line, lineIndex) => {
            if (!isObj(line) || !isText(line.id)) { issues.push(`${prefix} 科技线 #${lineIndex + 1} 缺少 id`); return; }
            if (techLineIds.has(line.id)) issues.push(`${prefix} 科技线 id 重复: ${line.id}`);
            techLineIds.add(line.id);
            if (!isText(line.name)) issues.push(`${prefix} 科技线 ${line.id} 缺少 name`);
            if (!Array.isArray(line.nodes) || !line.nodes.length) { issues.push(`${prefix} 科技线 ${line.id} 没有节点`); return; }
            line.nodes.forEach((node, nodeIndex) => {
                if (!isObj(node) || !isText(node.id)) { issues.push(`${prefix} 科技线 ${line.id} 第 ${nodeIndex + 1} 个节点缺少 id`); return; }
                if (techNodeIds.has(node.id)) issues.push(`${prefix} 科技节点 id 重复: ${node.id}`);
                techNodeIds.add(node.id);
                if (!isText(node.name)) issues.push(`${prefix} 科技节点 ${node.id} 缺少 name`);
                if (!hasCost(node.cost)) issues.push(`${prefix} 科技节点 ${node.id} 缺少成本 cost`);
                if (!isNum(node.seconds)) issues.push(`${prefix} 科技节点 ${node.id} 缺少工期 seconds`);
            });
        });
        const keepUpgrades = Array.isArray(tech.keepUpgrades) ? tech.keepUpgrades : [];
        if (!Array.isArray(tech.keepUpgrades) || !tech.keepUpgrades.length) warnings.push(`${prefix} 缺少主城升级 tech.keepUpgrades，主城无法升级`);
        const keepLevels = new Set();
        keepUpgrades.forEach(upgrade => {
            if (!isObj(upgrade)) { issues.push(`${prefix} 主城升级条目格式错误`); return; }
            if (!Number.isInteger(upgrade.level) || upgrade.level < 2) issues.push(`${prefix} 主城升级缺少合法 level`);
            else if (keepLevels.has(upgrade.level)) issues.push(`${prefix} 主城升级 level 重复: ${upgrade.level}`);
            else keepLevels.add(upgrade.level);
            if (!hasCost(upgrade.cost)) issues.push(`${prefix} 主城升级 ${upgrade.level} 缺少成本 cost`);
            if (!isNum(upgrade.seconds)) issues.push(`${prefix} 主城升级 ${upgrade.level} 缺少工期 seconds`);
            if (!isNum(upgrade.cap)) issues.push(`${prefix} 主城升级 ${upgrade.level} 缺少编制上限 cap`);
        });

        // 英雄：阵营内唯一；技能 kind 必须有 heroCombat 实现。
        const heroes = isObj(cfg.heroes) ? cfg.heroes : {};
        const heroIds = new Set();
        let gachaCount = 0;
        let freeCount = 0;
        if (!isObj(cfg.heroes)) issues.push(`${prefix} 缺少 heroes 配置`);
        Object.entries(heroes).forEach(([heroId, hero]) => {
            if (!isObj(hero)) { issues.push(`${prefix} 英雄 ${heroId} 配置格式错误`); return; }
            heroIds.add(heroId);
            if (hero.id !== undefined && hero.id !== heroId) issues.push(`${prefix} 英雄 ${heroId} 的 id 字段(${hero.id}) 与键名不一致`);
            if (hero.factionId !== faction.id) issues.push(`${prefix} 英雄 ${heroId} 缺少/写错 factionId(${hero.factionId})`);
            if (!isText(hero.name)) issues.push(`${prefix} 英雄 ${heroId} 缺少 name`);
            if (hero.attackType !== undefined && !ATTACK_TYPES.includes(hero.attackType)) issues.push(`${prefix} 英雄 ${heroId} 的 attackType "${hero.attackType}" 不在共享攻防表内`);
            if (hero.armorType !== undefined && !ARMOR_TYPES.includes(hero.armorType)) issues.push(`${prefix} 英雄 ${heroId} 的 armorType "${hero.armorType}" 不在共享攻防表内`);
            let slotCount = 0;
            [['skill', 'primary'], ['skill2', 'secondary'], ['skill3', 'ultimate']].forEach(([slot, group]) => {
                const skill = hero[slot];
                if (!skill) return;
                slotCount++;
                if (!isObj(skill) || !isText(skill.kind)) { issues.push(`${prefix} 英雄 ${heroId} 的 ${slot} 缺少 kind`); return; }
                if (!SKILL_KINDS[group].includes(skill.kind)) issues.push(`${prefix} 英雄 ${heroId} 的 ${slot}.kind "${skill.kind}" 没有实现（${group} 可用: ${SKILL_KINDS[group].join('/')}）`);
                if (slot === 'skill3' && skill.unlockLevel !== undefined && (!Number.isInteger(skill.unlockLevel) || skill.unlockLevel < 1)) {
                    issues.push(`${prefix} 英雄 ${heroId} 的 skill3.unlockLevel 必须是 ≥1 的整数`);
                }
                if (slot === 'skill3' && skill.tier !== undefined && (!Number.isInteger(skill.tier) || skill.tier < 1)) {
                    issues.push(`${prefix} 英雄 ${heroId} 的 skill3.tier 必须是 ≥1 的整数`);
                }
            });
            if (!slotCount) issues.push(`${prefix} 英雄 ${heroId} 缺少技能槽`);
            // 军旗光环现在读 hero.aura；不配置时英雄没有光环（可为空，但必须提示而不是静默）。
            if (!hero.aura || typeof hero.aura !== 'object') warnings.push(`${prefix} 英雄 ${heroId} 未配置 aura，军旗光环不会生效`);
            if (hero.gacha) gachaCount++;
            else {
                freeCount++;
                if (!isNum(hero.unlockLevel, 1)) issues.push(`${prefix} 英雄 ${heroId} 缺少解锁关卡 unlockLevel`);
            }
        });
        if (!Object.keys(heroes).length) issues.push(`${prefix} 没有英雄 heroes`);
        if (Object.keys(heroes).length && !gachaCount) warnings.push(`${prefix} 没有 gacha:true 的卡池英雄，征募英雄结果会回退到本族首个英雄`);
        if (Object.keys(heroes).length && !freeCount) warnings.push(`${prefix} 没有非卡池英雄，开局/关卡解锁会无人可用`);

        // 兵种：阵营内唯一；worker 是经济/编制系统的保留 id，必须存在。
        const units = isObj(cfg.units) ? cfg.units : {};
        const unitIds = new Set();
        let combatCount = 0;
        if (!isObj(cfg.units)) issues.push(`${prefix} 缺少 units 配置`);
        Object.entries(units).forEach(([unitId, unit]) => {
            if (!isObj(unit)) { issues.push(`${prefix} 兵种 ${unitId} 配置格式错误`); return; }
            unitIds.add(unitId);
            if (unit.id !== undefined && unit.id !== unitId) issues.push(`${prefix} 兵种 ${unitId} 的 id 字段(${unit.id}) 与键名不一致`);
            if (unit.factionId !== faction.id) issues.push(`${prefix} 兵种 ${unitId} 缺少/写错 factionId(${unit.factionId})`);
            if (!isText(unit.name)) issues.push(`${prefix} 兵种 ${unitId} 缺少 name`);
            if (!hasCost(unit.cost)) issues.push(`${prefix} 兵种 ${unitId} 缺少成本 cost`);
            if (!isNum(unit.train)) issues.push(`${prefix} 兵种 ${unitId} 缺少训练秒数 train`);
            if (!isNum(unit.hp)) issues.push(`${prefix} 兵种 ${unitId} 缺少生命 hp`);
            if (unitId === 'worker') {
                if (unit.role !== 'worker') issues.push(`${prefix} worker 兵种的 role 必须为 worker`);
            } else {
                combatCount++;
                if (!UNIT_ROLES.includes(unit.role)) issues.push(`${prefix} 兵种 ${unitId} 的 role "${unit.role}" 不在共享兵种标签内`);
                if (!ATTACK_TYPES.includes(unit.attackType)) issues.push(`${prefix} 兵种 ${unitId} 的 attackType "${unit.attackType}" 不在共享攻防表内`);
                if (!ARMOR_TYPES.includes(unit.armorType)) issues.push(`${prefix} 兵种 ${unitId} 的 armorType "${unit.armorType}" 不在共享攻防表内`);
                if (unit.formation !== undefined && !FORMATIONS.includes(unit.formation)) issues.push(`${prefix} 兵种 ${unitId} 的 formation "${unit.formation}" 不在共享队形内`);
                if (unit.behavior !== undefined && !BEHAVIORS.includes(unit.behavior)) issues.push(`${prefix} 兵种 ${unitId} 的 behavior "${unit.behavior}" 不在共享行为标签内`);
                if (unit.unlock !== undefined && !techNodeIds.has(unit.unlock)) issues.push(`${prefix} 兵种 ${unitId} 的 unlock 引用未知科技节点 ${unit.unlock}`);
            }
        });
        if (!units.worker) issues.push(`${prefix} 缺少保留兵种 worker（经济、编制与工人系统依赖 id=worker）`);
        if (!combatCount) issues.push(`${prefix} 没有可训练的战斗兵种`);

        // 配比清单 / 默认配比 / 随机对战兵种清单 / 开局赠送：全部引用本族兵种。
        if (cfg.mixKinds !== undefined) {
            if (!Array.isArray(cfg.mixKinds)) issues.push(`${prefix} mixKinds 必须是数组`);
            else {
                const seen = new Set();
                cfg.mixKinds.forEach(item => {
                    if (!isObj(item) || !isText(item.id)) { issues.push(`${prefix} mixKinds 条目缺少 id`); return; }
                    if (seen.has(item.id)) issues.push(`${prefix} mixKinds 兵种 id 重复: ${item.id}`);
                    seen.add(item.id);
                    if (!unitIds.has(item.id)) issues.push(`${prefix} mixKinds 引用未知兵种 ${item.id}`);
                    if (item.unlock !== undefined && !techNodeIds.has(item.unlock)) issues.push(`${prefix} mixKinds ${item.id} 的 unlock 引用未知科技节点 ${item.unlock}`);
                });
            }
        }
        const checkMix = (mix, label) => {
            if (mix === undefined) return;
            if (!isObj(mix)) { issues.push(`${prefix} ${label} 必须是对象`); return; }
            Object.keys(mix).forEach(id => { if (!unitIds.has(id) || id === 'worker') issues.push(`${prefix} ${label} 引用未知/不可配比兵种 ${id}`); });
        };
        checkMix(cfg.defaults && cfg.defaults.mix, 'defaults.mix');
        if (cfg.defaults && cfg.defaults.openingUnits !== undefined) {
            if (!Array.isArray(cfg.defaults.openingUnits)) issues.push(`${prefix} defaults.openingUnits 必须是数组`);
            else cfg.defaults.openingUnits.forEach(id => { if (!unitIds.has(id)) issues.push(`${prefix} defaults.openingUnits 引用未知兵种 ${id}`); });
        }
        if (cfg.randomBattle) {
            if (cfg.randomBattle.units !== undefined) {
                if (!Array.isArray(cfg.randomBattle.units)) issues.push(`${prefix} randomBattle.units 必须是数组`);
                else cfg.randomBattle.units.forEach(id => { if (!unitIds.has(id) || id === 'worker') issues.push(`${prefix} randomBattle.units 引用未知/不可招募兵种 ${id}`); });
            }
            checkMix(cfg.randomBattle.mix, 'randomBattle.mix');
        }

        // 聚落建筑：外观 kind 不能缺；按科技 id 建表，键指向未知科技时提示（可能永远建不出来）。
        if (!isObj(cfg.buildings)) warnings.push(`${prefix} 缺少 buildings 配置，聚落建筑/工事不会出现`);
        else {
            const settlement = isObj(cfg.buildings.settlement) ? cfg.buildings.settlement : null;
            if (!settlement) warnings.push(`${prefix} 缺少 buildings.settlement，科技落成后不会长建筑`);
            else Object.entries(settlement).forEach(([techId, spec]) => {
                if (!isObj(spec)) { issues.push(`${prefix} 聚落建筑 ${techId} 配置格式错误`); return; }
                if (!isText(spec.name)) issues.push(`${prefix} 聚落建筑 ${techId} 缺少 name`);
                if (!isText(spec.kind)) issues.push(`${prefix} 聚落建筑 ${techId} 缺少外观 kind（没有外观回退键会画不出建筑）`);
                if (!isNum(spec.hp)) issues.push(`${prefix} 聚落建筑 ${techId} 缺少生命 hp`);
                if (!techNodeIds.has(techId)) warnings.push(`${prefix} 聚落建筑 ${techId} 没有对应科技节点，现有科技流程不会触发它`);
            });
            const kinds = isObj(cfg.buildings.kinds) ? cfg.buildings.kinds : Array.isArray(cfg.buildings.kinds) ? cfg.buildings.kinds : null;
            if (kinds && !Array.isArray(kinds)) warnings.push(`${prefix} buildings.kinds 应为数组（运行时由 settlement 派生）`);
        }

        if (!Array.isArray(cfg.developPlans) || !cfg.developPlans.length) warnings.push(`${prefix} 缺少 developPlans，发展纲领界面会回退通用默认项`);

        if (cfg.talents === undefined) warnings.push(`${prefix} 缺少 talents，天赋页为空`);
        if (cfg.relics === undefined) warnings.push(`${prefix} 缺少 relics，圣物页为空`);
        // 天赋 / 圣物：存在时校验 id 唯一、成本与 effect。
        if (cfg.talents !== undefined) {
            const talents = Array.isArray(cfg.talents) ? cfg.talents : null;
            if (!talents) issues.push(`${prefix} talents 必须是数组`);
            else {
                const nodeIds = new Set();
                talents.forEach(line => {
                    const nodes = isObj(line) && Array.isArray(line.nodes) ? line.nodes : [];
                    if (!nodes.length) { issues.push(`${prefix} 天赋线 ${line && line.id ? line.id : '?'} 没有节点`); return; }
                    nodes.forEach(node => {
                        if (!isObj(node) || !isText(node.id)) { issues.push(`${prefix} 天赋节点缺少 id`); return; }
                        if (nodeIds.has(node.id)) issues.push(`${prefix} 天赋节点 id 重复: ${node.id}`);
                        nodeIds.add(node.id);
                        if (!isText(node.name)) issues.push(`${prefix} 天赋节点 ${node.id} 缺少 name`);
                        if (!isNum(node.cost)) issues.push(`${prefix} 天赋节点 ${node.id} 缺少成本 cost`);
                        if (!isObj(node.effect) || !isText(node.effect.key)) issues.push(`${prefix} 天赋节点 ${node.id} 缺少 effect.key`);
                    });
                });
                talents.forEach(line => (Array.isArray(line && line.nodes) ? line.nodes : []).forEach(node => {
                    if (node && node.needs && !nodeIds.has(node.needs)) issues.push(`${prefix} 天赋节点 ${node.id} 的 needs 引用未知节点 ${node.needs}`);
                }));
            }
        }
        if (cfg.relics !== undefined) {
            if (!Array.isArray(cfg.relics)) issues.push(`${prefix} relics 必须是数组`);
            else {
                const relicIds = new Set();
                cfg.relics.forEach(relic => {
                    if (!isObj(relic) || !isText(relic.id)) { issues.push(`${prefix} 圣物缺少 id`); return; }
                    if (relicIds.has(relic.id)) issues.push(`${prefix} 圣物 id 重复: ${relic.id}`);
                    relicIds.add(relic.id);
                    if (!isText(relic.name)) issues.push(`${prefix} 圣物 ${relic.id} 缺少 name`);
                    if (!isObj(relic.effect) || !isText(relic.effect.key)) issues.push(`${prefix} 圣物 ${relic.id} 缺少 effect.key`);
                    if (!isNum(relic.unlockLevel, 1)) issues.push(`${prefix} 圣物 ${relic.id} 缺少 unlockLevel`);
                });
            }
        }

        // 关卡：引用本族英雄/兵种，并校验基础结构。
        const chapters = cfg.campaign && Array.isArray(cfg.campaign.chapters) ? cfg.campaign.chapters : [];
        if (!chapters.length) issues.push(`${prefix} 缺少战役关卡 campaign.chapters`);
        if (!Array.isArray(cfg.campaign && cfg.campaign.tactics) || !cfg.campaign.tactics.length) warnings.push(`${prefix} 缺少 campaign.tactics，波次战术使用通用兜底`);
        if (!Array.isArray(cfg.campaign && cfg.campaign.sideMissions) || !cfg.campaign.sideMissions.length) warnings.push(`${prefix} 缺少 campaign.sideMissions，关卡没有支线目标`);
        const levelIds = new Set();
        chapters.forEach((level, index) => {
            if (!isObj(level)) { issues.push(`${prefix} 关卡 #${index + 1} 配置格式错误`); return; }
            const tag = isText(String(level.id)) ? `关卡 ${level.id}` : `关卡 #${index + 1}`;
            if (!Number.isInteger(level.id) || level.id < 1) issues.push(`${prefix} ${tag} 缺少合法 id`);
            else if (levelIds.has(level.id)) issues.push(`${prefix} 关卡 id 重复: ${level.id}`);
            else levelIds.add(level.id);
            if (!isText(level.name)) issues.push(`${prefix} ${tag} 缺少 name`);
            if (!isObj(level.objective) || !isText(level.objective.type)) issues.push(`${prefix} ${tag} 缺少 objective.type`);
            // 波次不是所有关卡类型的必需项（部分合成/占点关只靠 objective + start）；缺 waves 时提示运行期可能读不到波次。
            if (!isObj(level.waves) || !Array.isArray(level.waves.at) || !Array.isArray(level.waves.sizes)) warnings.push(`${prefix} ${tag} 缺少 waves.at/sizes，运行期按空波次处理`);
            if (!isObj(level.start)) issues.push(`${prefix} ${tag} 缺少 start 开局配置`);
            const heroUnlocks = Array.isArray(level.heroUnlock) ? level.heroUnlock : (level.heroUnlock ? [level.heroUnlock] : []);
            heroUnlocks.forEach(heroId => { if (!heroIds.has(heroId)) issues.push(`${prefix} ${tag} 的 heroUnlock 引用未知英雄 ${heroId}`); });
            const startUnits = Array.isArray(level.startUnits) ? level.startUnits : [];
            startUnits.forEach(unitId => { if (!unitIds.has(unitId)) issues.push(`${prefix} ${tag} 的 startUnits 引用未知兵种 ${unitId}`); });
            const waveUnits = level.waves && Array.isArray(level.waves.units) ? level.waves.units : [];
            waveUnits.forEach(unitId => { if (!unitIds.has(unitId)) issues.push(`${prefix} ${tag} 的 waves.units 引用未知兵种 ${unitId}`); });
        });
    }
    return { ok: issues.length === 0, issues, warnings, factionCount: FACTION_REGISTRY.length };
}
