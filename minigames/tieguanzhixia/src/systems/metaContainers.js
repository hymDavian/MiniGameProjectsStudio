/** V4+ 长线容器（图鉴/周常）轻量落点；写入 metaGlobal，UI 读 progress.global。 */

const WEEKLY_ARCHETYPES = ['standard', 'resource', 'highland', 'wild', 'defense'];
const WEEKLY_BIOMES = ['grassland', 'forest', 'swamp', 'desert', 'volcanic', 'fog'];
const WEEKLY_PACES = ['fast', 'medium'];

function hashSeed(text) {
    let h = 2166136261;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/** 以该周周一的日历日为 weekId（本地时区）。 */
export function weekIdOf(date = new Date()) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dayStr = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + dayStr;
}

export function ensureMetaContainers(meta) {
    const out = meta && typeof meta === 'object' ? meta : {};
    if (!out.codex || typeof out.codex !== 'object') out.codex = { units: {}, heroes: {}, levels: {} };
    if (!out.codex.units || typeof out.codex.units !== 'object') out.codex.units = {};
    if (!out.codex.heroes || typeof out.codex.heroes !== 'object') out.codex.heroes = {};
    if (!out.codex.levels || typeof out.codex.levels !== 'object') out.codex.levels = {};
    if (!out.weekly || typeof out.weekly !== 'object') {
        const wid = weekIdOf();
        out.weekly = { weekId: wid, seed: hashSeed('weekly:' + wid), bestScore: 0, lastScore: 0 };
    }
    return out;
}

/** 跨周重置周常种子与最高分（保留 lastScore 供界面展示上周成绩可选，这里一并清零）。 */
export function touchWeeklyWeek(meta) {
    const m = ensureMetaContainers(meta);
    const current = weekIdOf();
    if (m.weekly.weekId !== current) {
        m.weekly = {
            weekId: current,
            seed: hashSeed('weekly:' + current),
            bestScore: 0,
            lastScore: 0,
        };
    } else if (!Number.isFinite(m.weekly.seed)) {
        m.weekly.seed = hashSeed('weekly:' + current);
    }
    return m;
}

export function recordCodexClear(meta, { factionId, levelId, heroId } = {}) {
    const m = ensureMetaContainers(meta);
    if (factionId && levelId != null) m.codex.levels[factionId + ':' + levelId] = true;
    if (factionId && heroId) m.codex.heroes[factionId + ':' + heroId] = true;
    return m;
}

export function recordCodexUnit(meta, factionId, unitId) {
    const m = ensureMetaContainers(meta);
    if (factionId && unitId) m.codex.units[factionId + ':' + unitId] = true;
    return m;
}

/** 从各阵营已有进度回填图鉴（打开界面时调用，幂等）。 */
export function backfillCodex(globalMeta, factionRows) {
    const m = ensureMetaContainers(globalMeta);
    (factionRows || []).forEach(row => {
        if (!row || !row.id) return;
        const progress = row.progress || {};
        const config = row.config || {};
        const chapters = config.campaign && Array.isArray(config.campaign.chapters) ? config.campaign.chapters : [];
        (progress.cleared || []).forEach(levelId => {
            if (chapters.some(l => l.id === levelId)) m.codex.levels[row.id + ':' + levelId] = true;
        });
        if (progress.hero) m.codex.heroes[row.id + ':' + progress.hero] = true;
        const recruited = progress.meta && Array.isArray(progress.meta.recruited) ? progress.meta.recruited : [];
        recruited.forEach(heroId => { m.codex.heroes[row.id + ':' + heroId] = true; });
        const mastery = progress.meta && progress.meta.unitMastery && typeof progress.meta.unitMastery === 'object'
            ? progress.meta.unitMastery : {};
        Object.keys(mastery).forEach(unitId => {
            if ((mastery[unitId] || 0) > 0) m.codex.units[row.id + ':' + unitId] = true;
        });
    });
    return m;
}

export function weeklyChallengePayload(globalMeta) {
    const m = touchWeeklyWeek(globalMeta);
    const seed = Number(m.weekly.seed) || hashSeed('weekly:' + m.weekly.weekId);
    const archetype = WEEKLY_ARCHETYPES[seed % WEEKLY_ARCHETYPES.length];
    const biome = WEEKLY_BIOMES[(seed >>> 8) % WEEKLY_BIOMES.length];
    const pace = WEEKLY_PACES[(seed >>> 16) % WEEKLY_PACES.length];
    return {
        weeklyChallenge: true,
        seed,
        enemies: 2,
        allies: 0,
        mapArchetype: archetype,
        biome,
        pace,
        resourceStart: 'standard',
        enemyPersonality: 'turtle',
        victoryRule: 'map-default',
    };
}

export function computeWeeklyScore(report) {
    if (!report || report.result !== 'victory') return 0;
    const kills = Math.max(0, Math.floor(Number(report.kills) || 0));
    const buildings = Math.max(0, Math.floor(Number(report.buildings) || 0));
    const keep = Math.max(0, Math.min(100, Math.floor(Number(report.keepRate) || 0)));
    const seconds = Math.max(0, Math.floor(Number(report.seconds) || 0));
    return Math.max(0, 420 + kills * 8 + buildings * 15 + keep * 2 - seconds);
}

export function recordWeeklyScore(globalMeta, score) {
    const m = touchWeeklyWeek(globalMeta);
    const value = Math.max(0, Math.floor(Number(score) || 0));
    m.weekly.lastScore = value;
    if (value > (Number(m.weekly.bestScore) || 0)) m.weekly.bestScore = value;
    return m;
}

export function codexTotals(globalMeta, factionRows) {
    const m = ensureMetaContainers(globalMeta);
    let levelsTotal = 0; let levelsUnlocked = 0;
    let heroesTotal = 0; let heroesUnlocked = 0;
    let unitsTotal = 0; let unitsUnlocked = 0;
    (factionRows || []).forEach(row => {
        if (!row || !row.id) return;
        const config = row.config || {};
        const chapters = config.campaign && Array.isArray(config.campaign.chapters) ? config.campaign.chapters : [];
        levelsTotal += chapters.length;
        chapters.forEach(l => {
            if (m.codex.levels[row.id + ':' + l.id]) levelsUnlocked++;
        });
        const heroes = config.heroes && typeof config.heroes === 'object' ? Object.keys(config.heroes) : [];
        heroesTotal += heroes.length;
        heroes.forEach(h => { if (m.codex.heroes[row.id + ':' + h]) heroesUnlocked++; });
        const units = config.units && typeof config.units === 'object' ? Object.keys(config.units) : [];
        unitsTotal += units.filter(u => u !== 'worker').length;
        units.filter(u => u !== 'worker').forEach(u => {
            if (m.codex.units[row.id + ':' + u]) unitsUnlocked++;
        });
    });
    return { levelsTotal, levelsUnlocked, heroesTotal, heroesUnlocked, unitsTotal, unitsUnlocked };
}