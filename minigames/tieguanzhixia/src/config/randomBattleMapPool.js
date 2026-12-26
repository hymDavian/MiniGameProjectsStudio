// V1.5 随机对战图池：地图类型、地貌主题与节奏档；纯数据 + 开局解析，不写玩法逻辑。
import { RANDOM_BATTLE } from './randomBattle.js';
import { applyLobbyVictoryToMeta, applyEnemyCampVictoryGate } from '../systems/randomBattleVictory.js';

function createRng(seed) {
    let state = (seed >>> 0) || 1;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** 十类对战图（与 15 号文档 §4.1 对齐）；未标 victoryRule 的默认拆光敌寨，其余图可走占点/波次/首领等特殊胜负。 */
export const MAP_ARCHETYPES = {
    standard: { id: 'standard', name: '标准 1v1', hint: '', terrain: {}, pointCount: null, barricadeCount: null, decor: null, neutralCampCount: 1, neutralCampUnits: 3, waveIntervalMul: 1 },
    trio: {
        id: 'trio', name: '三方混战',
        hint: '建议敌方选 2 营寨；两 AI 可临时结盟互博，最后一家主寨存活即胜',
        terrain: {}, pointCount: [3, 4], neutralCampCount: 1, neutralCampUnits: 3, waveIntervalMul: 1,
        diplomacyFfa: true,
        victoryRule: 'last-standing',
    },
    duo: { id: 'duo', name: '2v2', hint: '建议盟友选 1 个营寨', terrain: {}, pointCount: [3, 4], neutralCampCount: 1, neutralCampUnits: 3, waveIntervalMul: 1 },
    resource: {
        id: 'resource', name: '资源争夺',
        hint: '占多数野外分矿并运回资源可计时取胜，亦可拆光敌寨',
        terrain: { muds: [2, 3] }, pointCount: [4, 5], neutralCampCount: 1, neutralCampUnits: 3, waveIntervalMul: 1,
        victoryRule: 'resource-lead',
    },
    island: { id: 'island', name: '岛屿渡口', hint: '水域与浅滩更多', terrain: { lakes: [2, 4], rushes: [0, 1], cliffs: [0, 1] }, pointCount: null, neutralCampCount: 1, neutralCampUnits: 3, waveIntervalMul: 1 },
    highland: {
        id: 'highland', name: '高地要塞',
        hint: '占多数野外分矿/关隘并守满计时可取胜，亦可拆光敌寨',
        terrain: { cliffs: [1, 3], highs: [2, 3], lakes: [0, 1] }, pointCount: null, neutralCampCount: 1, neutralCampUnits: 3, waveIntervalMul: 1,
        victoryRule: 'control-hold',
    },
    choke: {
        id: 'choke', name: '隘口长廊',
        hint: '占住隘口分点并守满计时可取胜，亦可拆光敌寨',
        terrain: { rushes: [1, 2], cliffs: [0, 1] }, barricadeCount: [2, 3], pointCount: [2, 3], neutralCampCount: 1, neutralCampUnits: 3, waveIntervalMul: 1,
        victoryRule: 'control-hold',
    },
    wild: { id: 'wild', name: '荒野野怪', hint: '中部野怪营地更密', terrain: { muds: [3, 5] }, neutralCampCount: 2, neutralCampUnits: 4, waveIntervalMul: 1 },
    defense: {
        id: 'defense', name: '防守生存',
        hint: '击退固定波次反扑即可取胜（波次更勤），亦可拆光敌寨',
        terrain: { rushes: [0, 1] }, pointCount: [2, 3], neutralCampCount: 1, neutralCampUnits: 3, waveIntervalMul: 0.86,
        victoryRule: 'survive-waves',
        victoryConfig: { waveTarget: 6 },
    },
    boss: {
        id: 'boss', name: '首领挑战',
        hint: '击败地图中央野怪首领即可取胜，亦可拆光敌寨',
        terrain: { highs: [1, 2] }, neutralCampCount: 1, neutralCampUnits: 5, waveIntervalMul: 1.05,
        victoryRule: 'boss-kill', bossRaid: true,
        victoryConfig: { bossHpMul: 1.35 },
    },
};

export const BIOMES = {
    grassland: { id: 'grassland', name: '草原', background: '#7fa27c', terrain: {}, decor: { treeMul: 1, rockMul: 1 } },
    forest: { id: 'forest', name: '林地', background: '#6b9468', terrain: {}, decor: { treeMul: 1.35, rockMul: 0.85 } },
    marsh: { id: 'marsh', name: '沼泽', background: '#6a8a72', terrain: { muds: [3, 6], lakes: [1, 2] }, decor: { treeMul: 0.9, rockMul: 0.95 } },
    desert: { id: 'desert', name: '荒漠', background: '#c4a86a', terrain: { lakes: [0, 1], muds: [1, 2] }, decor: { treeMul: 0.45, rockMul: 1.2 } },
    volcanic: { id: 'volcanic', name: '火山雪岭', background: '#8a7d6e', terrain: { cliffs: [1, 2], highs: [1, 2] }, decor: { treeMul: 0.7, rockMul: 1.3 } },
    nightfog: { id: 'nightfog', name: '夜雾密林', background: '#4a5f5a', terrain: { muds: [2, 4] }, decor: { treeMul: 1.1, rockMul: 1 } },
};

const PACE = {
    fast: { id: 'fast', name: '快节奏', widthMul: 0.92, heightMul: 0.92 },
    medium: { id: 'medium', name: '标准', widthMul: 1, heightMul: 1 },
    slow: { id: 'slow', name: '大图运营', widthMul: 1.06, heightMul: 1.04 },
};

/** 开局资源档（路线 15 §4.3）；只缩放初始金木粮，不改采运规则。 */
export const RESOURCE_START_TIERS = {
    low: { id: 'low', name: '紧缩', mul: 0.82 },
    standard: { id: 'standard', name: '标准', mul: 1 },
    rich: { id: 'rich', name: '富裕', mul: 1.18 },
};

const TIME_LABELS = ['白昼', '薄暮', '深夜'];
const WEATHER_LABELS = ['晴', '小雨', '浓雾'];

export function normalizeArchetype(id) {
    const key = String(id || 'standard').trim();
    return MAP_ARCHETYPES[key] ? key : 'standard';
}
export function normalizeBiome(id) {
    const key = String(id || 'grassland').trim();
    if (key === 'random') return 'random';
    return BIOMES[key] ? key : 'grassland';
}
export function normalizePace(id) {
    const key = String(id || 'medium').trim();
    return PACE[key] ? key : 'medium';
}
export function normalizeResourceStart(id) {
    const key = String(id || 'standard').trim();
    return RESOURCE_START_TIERS[key] ? key : 'standard';
}

function mergeTerrainLayers(...layers) {
    const out = {};
    for (const layer of layers) {
        if (!layer) continue;
        for (const key of Object.keys(layer)) {
            if (Array.isArray(layer[key])) out[key] = layer[key].slice();
        }
    }
    return out;
}

function scaleRange(range, mul) {
    if (!range || !mul || mul === 1) return range;
    const lo = Math.max(0, Math.round(range[0] * mul));
    const hi = Math.max(lo, Math.round(range[1] * mul));
    return [lo, hi];
}

function pickBiomeFromSeed(seed) {
    const ids = Object.keys(BIOMES);
    return ids[(seed >>> 0) % ids.length];
}

/** 解析本局地图生成参数；未传选项时与旧版随机生成完全等价（标准图 + 草原地貌）。 */
export function resolveMapGeneration(seed, options) {
    const baseSeed = ((Number.isFinite(seed) ? Math.floor(seed) : 1) >>> 0) || 1;
    const opt = options || {};
    const archetypeId = normalizeArchetype(opt.mapArchetype);
    const archetype = MAP_ARCHETYPES[archetypeId];
    let biomeId = normalizeBiome(opt.biome);
    if (biomeId === 'random') biomeId = pickBiomeFromSeed(baseSeed + 31);
    const biome = BIOMES[biomeId] || BIOMES.grassland;
    const paceId = normalizePace(opt.pace);
    const pace = PACE[paceId];
    const resourceStartId = normalizeResourceStart(opt.resourceStart);
    const resourceStart = RESOURCE_START_TIERS[resourceStartId];
    const rng = createRng(baseSeed + 909);
    const timeOfDay = TIME_LABELS[Math.floor(rng() * TIME_LABELS.length)];
    const weather = WEATHER_LABELS[Math.floor(rng() * WEATHER_LABELS.length)];
    const terrain = mergeTerrainLayers(archetype.terrain, biome.terrain);
    const pointCount = archetype.pointCount || RANDOM_BATTLE.points.count.slice();
    const barricadeCount = archetype.barricadeCount || RANDOM_BATTLE.barricade.count.slice();
    const decorScale = biome.decor || { treeMul: 1, rockMul: 1 };
    const meta = {
        archetypeId,
        archetypeName: archetype.name,
        biomeId,
        biomeName: biome.name,
        paceId,
        paceName: pace.name,
        resourceStartId,
        resourceStartName: resourceStart.name,
        resourceStartMul: resourceStart.mul,
        timeOfDay,
        weather,
        hint: archetype.hint || '',
        neutralCampCount: archetype.neutralCampCount || 1,
        neutralCampUnits: archetype.neutralCampUnits || 3,
        waveIntervalMul: archetype.waveIntervalMul || 1,
        victoryRule: archetype.victoryRule || 'destroy-all',
        victoryConfig: archetype.victoryConfig || null,
        bossRaid: archetype.bossRaid === true,
        diplomacyFfa: archetype.diplomacyFfa === true,
        bossHpMul: archetype.victoryConfig && archetype.victoryConfig.bossHpMul,
    };
    applyLobbyVictoryToMeta(meta, archetype, opt.victoryRule);
    if (opt.enemies !== undefined && opt.enemies !== null) {
        applyEnemyCampVictoryGate(meta, opt.enemies);
    }
    return {
        terrain,
        pointCount,
        barricadeCount,
        decorScale,
        background: biome.background,
        widthMul: pace.widthMul,
        heightMul: pace.heightMul,
        meta,
    };
}

export function listMapArchetypes() {
    return Object.values(MAP_ARCHETYPES);
}
export function listBiomes() {
    return Object.values(BIOMES);
}
export function listPaceOptions() {
    return Object.values(PACE);
}
export function listResourceStartOptions() {
    return Object.values(RESOURCE_START_TIERS);
}