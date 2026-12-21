// @ts-check
import { clone, emit } from '../shared/index.js';
import { deriveModifiers, drawAffix } from '../rogue/index.js';
import { towerLevel, towerStats, newTower } from '../defense/tower.js';
import { validateBuildPoint, nextTowerId, recordTemporaryCost, TEMP_RESOURCES } from '../defense/state.js';

/** 首局推荐开局：左侧防线的两座一级箭塔（近端 / 侧翼落点）。
 * 坐标落在出生带与法核之间，避开岩体、法核与采集器；仅用于第一趟教学局。 */
const STARTER_TOWERS = [
    { x: 360, y: 380, kind: 'arrow' },
    { x: 360, y: 700, kind: 'arrow' }
];
/**
 * 首局（runs=0）预置两座推荐箭塔，免去新手"先建哪种塔、放哪"的决策。
 * 造价按真实一级箭塔台账从局内补给扣除；落点非法或材料不足时跳过，绝不抛错。
 */
function applyStarterDefense(run, catalog) {
    for (const [index, spot] of STARTER_TOWERS.entries()) {
        const checked = validateBuildPoint(run, spot.x, spot.y);
        if (!checked.ok) continue;
        const config = towerLevel(catalog, spot.kind, 1);
        if (!config || !config.cost) continue;
        const cost = Object.fromEntries(TEMP_RESOURCES.map(key => [key, config.cost[key] || 0]));
        const enough = TEMP_RESOURCES.every(key => (run.temporary[key] || 0) >= cost[key]);
        if (!enough) continue;
        const stats = towerStats(run, spot.kind, config);
        const slot = { id: `starter-${index}`, x: checked.x, y: checked.y, dynamic: true, zoneId: null };
        const identity = nextTowerId(run, slot.id);
        if (!identity) continue;
        const tower = newTower(run, slot, identity.id, spot.kind, 1, stats);
        for (const key of TEMP_RESOURCES) if (cost[key]) run.temporary[key] -= cost[key];
        run.towers.push(tower);
        if (Array.isArray(run.slots) && !run.slots.some(s => s.id === slot.id)) run.slots.push(slot);
        run.defenseSeq = identity.seq;
        recordTemporaryCost(run, tower.id, cost);
    }
}

function normalizeHomeStats(stats) {
    const normalized = { ...clone(stats) };
    normalized.harvestSpeed = 1 / Math.max(.01, stats.harvestSpeed || 1);
    if (stats.autoLevel && typeof stats.autoLevel === 'object') {
        const keys = ['autoRepair', 'autoUpgrade', 'autoSkill', 'autoHarvest'];
        normalized.autoPermissions = Object.fromEntries(keys.map(key => [key, Boolean(stats.autoLevel[key])]));
        normalized.autoLevel = keys.reduce((level, key, index) => stats.autoLevel[key] ? index + 1 : level, 0);
    }
    return normalized;
}
const POINT_ZONE_DEFS = {
    ruins: [
        { id: 'zone-near', name: '近端废料区', description: '靠近防线与法核，收益保守，起手即可开采与建设。', resourceKind: 'metal', yieldMultiplier: 1, threatRadius: 300, platformUnlocked: true, unlockCost: null, extraThreat: false },
        { id: 'zone-flank', name: '侧翼晶矿区', description: '高价值魔晶，激活后增加侧翼压力；修复台架可解锁侧翼采集槽。', resourceKind: 'crystal', yieldMultiplier: 1.25, threatRadius: 300, platformUnlocked: false, unlockCost: { metal: 25, wood: 15 }, extraThreat: true },
        { id: 'zone-relic', name: '深处遗迹区', description: '远离撤离锚点，产木材并提高稀有发现概率，需修复台架与调度防线。', resourceKind: 'wood', yieldMultiplier: 1.35, threatRadius: 300, platformUnlocked: false, unlockCost: { metal: 30, wood: 20 }, extraThreat: true }
    ],
    forest: [
        { id: 'zone-edge', name: '林缘伐木区', description: '风道开阔，毒雾较稀薄，起手即可采木与建塔。', resourceKind: 'wood', yieldMultiplier: 1, threatRadius: 280, platformUnlocked: true, unlockCost: null, extraThreat: false },
        { id: 'zone-grove', name: '毒瘴草药区', description: '盛产草药且毒雾较重，可利用火炬净化抵抗持续侵蚀。', resourceKind: 'herb', yieldMultiplier: 1.3, threatRadius: 310, platformUnlocked: false, unlockCost: { metal: 25, wood: 20 }, extraThreat: true },
        { id: 'zone-canopy', name: '古树树冠区', description: '空军飞蛾活跃的高产林冠，需对空火力与远程支援。', resourceKind: 'wood', yieldMultiplier: 1.4, threatRadius: 320, platformUnlocked: false, unlockCost: { metal: 30, wood: 25 }, extraThreat: true }
    ],
    library: [
        { id: 'zone-hall', name: '前厅阅览区', description: '书库外厅，能量共鸣稳定，适合起手建立基础防线。', resourceKind: 'metal', yieldMultiplier: 1, threatRadius: 290, platformUnlocked: true, unlockCost: null, extraThreat: false },
        { id: 'zone-archive', name: '典藏秘阁区', description: '激活共鸣符阵时采集加快，可争夺稀有卷轴与图纸。', resourceKind: 'crystal', yieldMultiplier: 1.25, threatRadius: 300, platformUnlocked: false, unlockCost: { metal: 28, wood: 18 }, extraThreat: true },
        { id: 'zone-vault', name: '禁书密室区', description: '幽魂与重盾卫汇聚之处，产出高价值卷轴，需法术与破甲。', resourceKind: 'crystal', yieldMultiplier: 1.45, threatRadius: 310, platformUnlocked: false, unlockCost: { metal: 35, wood: 22 }, extraThreat: true }
    ],
    rift: [
        { id: 'zone-anchor', name: '裂隙前哨区', description: '法核稳固锚点周边，收益稳健，适合拦截双侧渗入。', resourceKind: 'crystal', yieldMultiplier: 1.1, threatRadius: 300, platformUnlocked: true, unlockCost: null, extraThreat: false },
        { id: 'zone-breach', name: '虚空涌口区', description: '裂隙潮汐高危区，收益丰厚但易受逆向回流敌潮冲击。', resourceKind: 'metal', yieldMultiplier: 1.35, threatRadius: 320, platformUnlocked: false, unlockCost: { metal: 30, crystal: 15 }, extraThreat: true },
        { id: 'zone-abyss', name: '深渊晶簇区', description: '裂隙最深处，稳定涌现高纯魔晶与遗物线索。', resourceKind: 'crystal', yieldMultiplier: 1.55, threatRadius: 330, platformUnlocked: false, unlockCost: { metal: 35, crystal: 20 }, extraThreat: true }
    ],
    crypt: [
        { id: 'zone-antechamber', name: '前厅拱廊区', description: '石室外厅，石墙稳固，适合起手建立基础防线。', resourceKind: 'metal', yieldMultiplier: 1, threatRadius: 290, platformUnlocked: true, unlockCost: null, extraThreat: false },
        { id: 'zone-sealed', name: '封藏石柜区', description: '盾卫巡守的石柜间，可采到纯净魔晶并追索散落图纸。', resourceKind: 'crystal', yieldMultiplier: 1.25, threatRadius: 300, platformUnlocked: false, unlockCost: { metal: 28, wood: 18 }, extraThreat: true },
        { id: 'zone-descend', name: '幽深奥室区', description: '幽魂盘旋的深处石室，魔晶与图纸产出较高，需法术与破甲。', resourceKind: 'crystal', yieldMultiplier: 1.45, threatRadius: 310, platformUnlocked: false, unlockCost: { metal: 35, wood: 22 }, extraThreat: true }
    ]
};
function buildZonesForPoint(pointId, slots) {
    const defs = POINT_ZONE_DEFS[pointId] || [];
    return defs.map((def, idx) => {
        // 按具体地图的全部采集槽位直接预置采集器：三个区同时开采，无需玩家建造/解锁。
        // 槽位与分区按场景内顺序配对（近区/侧翼/深处），避免同资源Kind双槽互相错配。
        const slot = slots[idx];
        return {
            ...clone(def),
            x: slot?.x ?? (800 + idx * 210),
            y: slot?.y ?? (550 + (idx === 2 ? 50 : 0)),
            collectorId: slot ? `collector:${slot.id}` : null,
            active: Boolean(slot),
            sealed: false,
            destroyed: false
        };
    });
}
/** 旧夹具/兼容路径：采集器由场景预置节点给出，按顺序绑定分区。 */
function buildLegacyZones(pointId, collectors) {
    const defs = POINT_ZONE_DEFS[pointId] || [];
    return defs.map((def, idx) => ({
        ...clone(def),
        x: collectors[idx]?.x ?? (800 + idx * 210),
        y: collectors[idx]?.y ?? (550 + (idx === 2 ? 50 : 0)),
        collectorId: collectors[idx]?.id ?? null,
        active: Boolean(collectors[idx]),
        sealed: false,
        destroyed: false
    }));
}
function slotZoneFor(slot, zones) {
    if (!zones.length) return null;
    if (slot.x < 720) return zones[0].id;
    if (slot.x < 1080) return zones[1].id;
    return zones[2].id;
}
/** R1: 以采集器实况为准同步分区领域状态（未激活/作业中/受威胁/封存/毁坏）。
 * 毁坏与封存互斥：采集器耐久归零即该区作业毁坏，不再保留 active 态。 */
export function syncZoneStates(run) {
    if (!run || !run.zonesEnabled || !Array.isArray(run.zones)) return;
    for (const zone of run.zones) {
        const collector = (run.collectors || []).find(c => c.id === zone.collectorId);
        if (!collector) continue;
        if (collector.hp <= 0) {
            zone.active = false;
            zone.destroyed = true;
            zone.sealed = false;
            collector.active = false;
        } else if (collector.closed) {
            zone.active = false;
            zone.sealed = true;
            zone.destroyed = false;
            collector.active = false;
        } else {
            zone.destroyed = false;
        }
    }
}
function buildMapMechanic(pointId) {
    if (pointId === 'forest') {
        return {
            kind: 'forest_purify',
            name: '驱瘴火炬',
            description: '点燃后在60秒内驱散腐化毒雾，停止对防御塔的持续侵蚀并小幅提升射速。',
            activeTicks: 0,
            durationTicks: 3600,
            cooldownTicks: 0,
            maxCooldownTicks: 5400,
            cost: { wood: 20 }
        };
    }
    if (pointId === 'library') {
        return {
            kind: 'library_resonance',
            name: '古籍共鸣符阵',
            description: '激活后45秒内所有魔法/增幅单位效能提升25%，采集基础速度加快25%。',
            activeTicks: 0,
            durationTicks: 2700,
            cooldownTicks: 0,
            maxCooldownTicks: 4800,
            cost: { crystal: 15 }
        };
    }
    if (pointId === 'rift') {
        return {
            kind: 'rift_stabilizer',
            name: '裂隙稳定锚',
            description: '激活后30秒内抑制裂隙回流增援并使全场敌军减速15%，为撤离或防守争取喘息。',
            activeTicks: 0,
            durationTicks: 1800,
            cooldownTicks: 0,
            maxCooldownTicks: 5400,
            cost: { metal: 20, crystal: 15 }
        };
    }
    return null;
}
function validateLayout(layout, point) {
    if (!layout || !Array.isArray(layout.slots) || !Array.isArray(layout.collectors) || !layout.core) throw new Error('SCENE_LAYOUT_REQUIRED');
    // 开放战场不设固定塔位，layout.slots 允许为空；不再按 towerSlots 计数校验。
    const collectorSlots = layout.collectorSlots || [];
    if (collectorSlots.length) {
        if (collectorSlots.length !== 3) throw new Error('SCENE_COLLECTOR_SLOTS');
        if (layout.collectors.length > collectorSlots.length) throw new Error('SCENE_LAYOUT_COUNTS');
    } else if (layout.collectors.length !== 3) {
        throw new Error('SCENE_LAYOUT_COUNTS');
    }
    const nodes = [...layout.slots, ...layout.collectors, layout.core];
    if (nodes.some(item => !Number.isFinite(item.x) || !Number.isFinite(item.y))) throw new Error('SCENE_LAYOUT_COORDINATES');
    for (const items of [layout.slots, layout.collectors]) if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('SCENE_DUPLICATE_ID');
    const obstacles = layout.obstacles || [];
    if (obstacles.some(o => !Number.isFinite(o.x) || !Number.isFinite(o.y) || !(Number(o.radius) > 0))) throw new Error('SCENE_OBSTACLE_COORDINATES');
    if (collectorSlots.some(c => !Number.isFinite(c.x) || !Number.isFinite(c.y) || !c.kind)) throw new Error('SCENE_SLOT_COORDINATES');
}
/** Create the run from a Scene-owned layout and read-only departure snapshots.
 * @param {any} options @returns {any} Mutable in-memory aggregate, never a save payload. */
export function createRun(options) {
    const { id, seed, pointId, profile, stats = {}, hero = {}, layout, modules = [], catalog } = options;
    const point = catalog.points.find(item => item.id === pointId);
    if (!point) throw new Error('POINT_NOT_FOUND');
    if (!id || seed === undefined) throw new Error('RUN_ID_SEED_REQUIRED');
    validateLayout(layout, point);
    const snapshot = clone(profile || { progress: { runs: 0, firstLoss: false } });
    const source = clone(layout);
    // R1/R4 分区与地图特色仅对真实 Scene 布局（或显式启用）生效，保留 ruleTestLayout 测试夹具兼容性
    const zonesEnabled = Boolean(POINT_ZONE_DEFS[pointId]) && !String(source.sceneId || '').startsWith('fixture-');
    // 开放战场：后排采集槽位按近区/侧翼/深处顺序配对分区；全部槽位开局预置对应采集器并同时开采。
    const rawSlots = source.collectorSlots || [];
    const zones = zonesEnabled
        ? (rawSlots.length ? buildZonesForPoint(pointId, rawSlots) : buildLegacyZones(pointId, source.collectors || []))
        : [];
    const collectorSlots = rawSlots.map((slot, idx) => {
        const zone = zones[idx];
        const prebuilt = Boolean(zone?.collectorId === `collector:${slot.id}`);
        return {
            ...clone(slot),
            zoneId: zone?.id ?? null,
            occupied: prebuilt,
            collectorId: prebuilt ? `collector:${slot.id}` : null
        };
    });
    const mapMechanic = zonesEnabled ? buildMapMechanic(pointId) : null;
    const collectors = collectorSlots.length
        ? collectorSlots.filter(slot => slot.occupied).map(slot => {
            const zone = zones.find(z => z.id === slot.zoneId);
            return {
                id: `collector:${slot.id}`, slotId: slot.id, kind: slot.kind, x: slot.x, y: slot.y,
                zoneId: zone ? zone.id : null, active: true, threatened: false,
                hp: catalog.balance.collectorHp, maxHp: catalog.balance.collectorHp,
                progress: 0, closed: false
            };
        })
        : source.collectors.map((site, idx) => {
            const zone = zones[idx];
            const kind = zone ? zone.resourceKind : site.kind;
            const active = true;
            return {
                ...site,
                kind,
                zoneId: zone ? zone.id : null,
                active,
                threatened: false,
                hp: catalog.balance.collectorHp,
                maxHp: catalog.balance.collectorHp,
                progress: 0,
                closed: false
            };
        });
    const slots = zonesEnabled
        ? source.slots.map(slot => {
            const zoneId = slotZoneFor(slot, zones);
            const zone = zones.find(z => z.id === zoneId);
            const unlocked = !zone || zone.platformUnlocked !== false;
            return { ...slot, zoneId, locked: slot.locked || !unlocked, enabled: unlocked };
        })
        : source.slots;
    const buildZones = zonesEnabled ? zones.map((zone, idx) => {
        const minX = idx === 0 ? 240 : idx === 1 ? 720 : 1080;
        const maxX = idx === 0 ? 720 : idx === 1 ? 1080 : 1540;
        return {
            id: 'bz-' + zone.id,
            zoneId: zone.id,
            name: zone.name + '建设区',
            xMin: minX,
            xMax: maxX,
            yMin: 260,
            yMax: 800
        };
    }) : [];
    const heroAnchors = zonesEnabled ? [
        { id: 'anchor-near', zoneId: zones[0].id, name: zones[0].name.slice(0, 2) + '驻守点', x: zones[0].x - 50, y: zones[0].y },
        { id: 'anchor-flank', zoneId: zones[1].id, name: zones[1].name.slice(0, 2) + '驻守点', x: zones[1].x, y: zones[1].y - 110 },
        { id: 'anchor-relic', zoneId: zones[2].id, name: zones[2].name.slice(0, 2) + '驻守点', x: zones[2].x, y: zones[2].y },
        { id: 'anchor-core', zoneId: 'zone-core', name: '法核撤离锚点', x: source.core.x - 160, y: source.core.y }
    ] : [];
    const initialAnchor = heroAnchors[0];
    const run = {
        id, seed: String(seed), pointId, phase: 'prepare', phaseEpoch: 0, depth: 1, tick: 0,
        waveIndex: 0, batchWaveIndex: 0, nextWaveTick: 0,
        zonesEnabled, zones, buildZones, maxActiveZones: collectorSlots.length || 3,
        heroAnchors, mapMechanic,
        obstacles: clone(source.obstacles || []),
        collectorSlots,
        temporary: { metal: 0, wood: 0, crystal: 0, ...clone(catalog.balance.initialTemporary) },
        core: { ...source.core, hp: catalog.balance.coreHp, maxHp: catalog.balance.coreHp },
        collectors,
        slots, towers: [], enemies: [], projectiles: [], effects: [],
        walls: [], traps: [], fortifyRev: 0, fortifySeq: 0,
        cargo: { materials: {}, treasures: [], blueprints: [], shards: 0, tokens: [] },
        modules: clone(modules).map(module => ({ ...module, state: 'carried' })),
        affixes: [], relics: [],
        hero: {
            ...clone(hero),
            id: hero.id || 'mage',
            hp: hero.hp || 100,
            maxHp: hero.hp || 100,
            resting: false,
            restTicks: 0,
            maxRestTicks: 480,
            x: hero.x ?? (initialAnchor ? initialAnchor.x : source.core.x - 180),
            y: hero.y ?? (initialAnchor ? initialAnchor.y : source.core.y),
            homeX: hero.x ?? (initialAnchor ? initialAnchor.x : source.core.x - 180),
            homeY: hero.y ?? (initialAnchor ? initialAnchor.y : source.core.y),
            targetX: null,
            targetY: null,
            anchorId: initialAnchor ? initialAnchor.id : null,
            zoneId: initialAnchor ? initialAnchor.zoneId : null,
            moving: false,
            patrolRadius: 110,
            attackCooldown: 0,
            stationRadius: hero.id === 'third' ? 320 : 280
        },
        heroPresent: true, skillCooldown: 0, repairUsed: false, offers: [], incident: null,
        result: null, reason: null, dirty: 0, terminalLocked: false, settlementQuote: null,
        stats: { capacity: 6, stack: 20, salvage: 0, protection: 0, harvestSpeed: 1, rareBonus: 0, auraBonus: 0, autoLevel: 0, towerBonus: 0, ...normalizeHomeStats(stats) }, homeStats: clone(stats),
        profileSnapshot: snapshot, catalogBalance: catalog.balance,
        layout: source, sceneId: source.sceneId, sceneRevision: source.sceneRevision,
        sceneData: source.sceneData, background: source.background, nodeCount: source.nodeCount,
        wave: { id: null, queue: [], startedTick: 0, completed: true, suppressHarvest: false },
        waveCache: {}, randomState: {}, rogueCounters: {}, rogueEvents: {}, incidentCount: 0,
        costLedger: [], seen: [], events: [], eventSeq: 0, entitySeq: 0, kills: 0,
        autoTokens: [], autoPolicy: { repairPriority: 'core', upgradePriority: 'quantity', skillEnemyCount: 6, skillCoreRatio: .3, harvest: 'full' },
        harvestPolicy: 'full', firstWindowOnlyExtract: (snapshot.progress?.runs || 0) === 0,
        tutorial: (snapshot.progress?.runs || 0) < 3, tutorialBuilt: false, tutorialHarvested: false,
        predictUsed: false, prediction: null, modifiers: {}, baseCoreHp: catalog.balance.coreHp
    };
    deriveModifiers(run, catalog);
    if (run.firstWindowOnlyExtract) applyStarterDefense(run, catalog);
    // 点位额外词缀层：开局预抽对应层数，仍受三层上限约束（配置驱动，不再硬编码裂隙）。
    const extraAffixLayers = Number(point.environment?.extraAffixLayers ?? 0);
    for (let layer = 0; layer < extraAffixLayers; layer += 1) drawAffix(run, catalog);
    emit(run, 'RunStarted', { pointId, seed: run.seed, ruleVersion: catalog.balance.version });
    return run;
}
/** Rebase max HP without healing damage whenever max-HP effects change. */
export function refreshRunStats(run, catalog) {
    deriveModifiers(run, catalog);
    const maximum = Math.round(run.baseCoreHp * (run.modifiers.coreHp || 1));
    if (maximum !== run.core.maxHp) {
        const damage = run.core.maxHp - run.core.hp;
        run.core.maxHp = maximum; run.core.hp = Math.max(1, maximum - damage);
    }
    run.modifiersDirty = false;
}
