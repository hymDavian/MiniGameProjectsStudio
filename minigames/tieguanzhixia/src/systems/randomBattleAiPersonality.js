// V1.5 随机战敌方 AI 性格：与阵营解耦，按营寨挂性格，影响守备/波次/出兵配比。
import { RANDOM_BATTLE } from '../config/randomBattle.js';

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

export const AI_PERSONALITIES = {
    balanced: {
        id: 'balanced', name: '均衡',
        ai: {},
        spawnOrder: null,
        productionIntervalMul: 1,
        waveIntervalMul: 1,
        waveSizeBonus: 0,
    },
    scout: {
        id: 'scout', name: '侦察',
        ai: { guardPerBase: 1, guardLeash: 340, waveTargets: ['point', 'keep', 'point'], defendRecall: 560 },
        spawnOrder: ['flyer', 'archer', 'grunt', 'archer', 'grunt'],
        productionIntervalMul: 0.95,
        waveIntervalMul: 1,
        waveSizeBonus: 0,
    },
    rush: {
        id: 'rush', name: '莽推',
        ai: { guardPerBase: 1, defendRecall: 460, waveTargets: ['keep', 'keep', 'point'] },
        spawnOrder: ['brute', 'grunt', 'grunt', 'archer', 'brute'],
        productionIntervalMul: 0.82,
        waveIntervalMul: 0.88,
        waveSizeBonus: 1,
    },
    turtle: {
        id: 'turtle', name: '龟守',
        ai: { guardPerBase: 4, guardLeash: 340, defendRadius: 380, defendRecall: 760 },
        spawnOrder: ['grunt', 'grunt', 'medic', 'archer', 'brute'],
        productionIntervalMul: 1.14,
        waveIntervalMul: 1.18,
        waveSizeBonus: -1,
    },
    economy: {
        id: 'economy', name: '运营',
        ai: { guardPerBase: 3, waveTargets: ['point', 'point', 'keep'], pointHoldChase: 260 },
        spawnOrder: ['archer', 'grunt', 'medic', 'grunt', 'archer'],
        productionIntervalMul: 1.06,
        waveIntervalMul: 1.05,
        waveSizeBonus: 0,
    },
};

const PERSONALITY_IDS = Object.keys(AI_PERSONALITIES).filter(id => id !== 'balanced');
const RANDOM_POOL = PERSONALITY_IDS.length ? PERSONALITY_IDS : ['rush', 'scout', 'turtle', 'economy'];

export function normalizePersonality(id) {
    const key = String(id || 'random').trim();
    if (key === 'random') return 'random';
    return AI_PERSONALITIES[key] ? key : 'balanced';
}

export function listAiPersonalities() {
    return Object.values(AI_PERSONALITIES);
}

function personalityDef(id) {
    return AI_PERSONALITIES[id] || AI_PERSONALITIES.balanced;
}

export function assignEnemyPersonalities(world, options) {
    const seed = world.options && Number.isFinite(world.options.seed) ? world.options.seed : 1;
    const rng = createRng((seed >>> 0) + 901);
    const mode = normalizePersonality(options && options.enemyPersonality);
    world.factions.forEach(faction => {
        if (faction.team !== 'enemy') return;
        if (mode === 'random') {
            faction.personality = RANDOM_POOL[Math.floor(rng() * RANDOM_POOL.length)];
        } else {
            faction.personality = mode;
        }
    });
}

export function enemyAiForFaction(world, factionId) {
    const base = RANDOM_BATTLE.enemyAI;
    const faction = (world.factions || []).find(item => item.id === factionId);
    const extra = personalityDef(faction && faction.personality).ai || {};
    return Object.assign({}, base, extra);
}

export function enemySpawnOrderForFaction(world, factionId) {
    const faction = (world.factions || []).find(item => item.id === factionId);
    const custom = personalityDef(faction && faction.personality).spawnOrder;
    return custom && custom.length ? custom : (RANDOM_BATTLE.enemyOrder || ['grunt']);
}

export function enemyProductionInterval(world, factionId) {
    const faction = (world.factions || []).find(item => item.id === factionId);
    const mul = personalityDef(faction && faction.personality).productionIntervalMul || 1;
    return RANDOM_BATTLE.production.interval * mul;
}

export function averageEnemyWaveInterval(world) {
    const rule = RANDOM_BATTLE.waves;
    const mapMul = world.mapMeta && world.mapMeta.waveIntervalMul ? world.mapMeta.waveIntervalMul : 1;
    const enemies = (world.factions || []).filter(item => item.team === 'enemy');
    if (!enemies.length) return rule.interval * mapMul;
    let sum = 0;
    for (const faction of enemies) {
        sum += personalityDef(faction.personality).waveIntervalMul || 1;
    }
    return rule.interval * mapMul * (sum / enemies.length);
}

export function waveSizeForEnemyPersonality(world, factionId, baseSize) {
    const faction = (world.factions || []).find(item => item.id === factionId);
    const bonus = personalityDef(faction && faction.personality).waveSizeBonus || 0;
    return Math.max(1, baseSize + bonus);
}

export function formatEnemyPersonalities(world) {
    const enemies = (world.factions || []).filter(item => item.team === 'enemy');
    return enemies.map(item => {
        const def = personalityDef(item.personality);
        return (item.name || item.id) + '·' + def.name;
    }).join('、');
}