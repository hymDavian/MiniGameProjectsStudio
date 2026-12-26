// 随机对战地图：每次开局按种子重新生成地形、营寨与散布物件。
// 输出的运行期地图与 Scene 派生地图同形，渲染、寻路和碰撞继续复用同一套入口。
import { RANDOM_BATTLE } from '../config/randomBattle.js';
import { ROCK_OBSTACLE_RULES } from '../config/campaign.js';
import { resolveMapGeneration } from '../config/randomBattleMapPool.js';

const CHECK_CELL = 32;
export { createRng };
const ENEMY_NAMES = ['赤旗营', '铁牙营', '黑鸦营'];
const ALLY_NAMES = ['西营盟军', '南营盟军'];
const EXTRA_OFFSETS = {
    outpost: [[-215, 135], [0, 220], [-200, -145], [205, 150], [215, -120]],
    tower: [[-135, -180], [150, -165], [0, -215], [185, 95], [-175, 95]],
};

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
const between = (rng, min, max) => min + (max - min) * rng();
function intBetween(rng, min, max) {
    const value = Math.floor(between(rng, min, max + 1));
    return Math.max(min, Math.min(max, value));
}
const rect = (x, y, w, h) => ({ x, y, w, h });
function overlaps(a, b, pad) {
    return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + pad && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + pad;
}
function insideAny(list, x, y, pad) {
    const extra = pad || 0;
    for (let i = 0; i < list.length; i++) {
        const zone = list[i];
        if (Math.abs(x - zone.x) <= zone.w / 2 + extra && Math.abs(y - zone.y) <= zone.h / 2 + extra) return true;
    }
    return false;
}
/** 与运行时同一套通行规则：崖、急流、深水都过不去，浅滩可走。 */
export function terrainWalkable(terrain, x, y) {
    if (insideAny(terrain.cliff, x, y, 0)) return false;
    if (insideAny(terrain.rush, x, y, 0)) return false;
    if (insideAny(terrain.water, x, y, 0) && !insideAny(terrain.ford, x, y, 0)) return false;
    return true;
}
function emptyTerrain() {
    return { water: [], ford: [], high: [], cliff: [], ramp: [], rush: [], mud: [], bridge: null, rockRevision: 0, treeRevision: 0, structureRevision: 0 };
}

function generateTerrain(rng, width, height, flat, terrainOverrides) {
    const cfg = RANDOM_BATTLE;
    const terrainCfg = Object.assign({}, cfg.terrain, terrainOverrides || {});
    const margin = cfg.map.margin;
    const terrain = emptyTerrain();
    if (flat) return terrain;
    const blocked = [];
    const soft = [];
    let serial = 0;
    const add = (kind, zone) => {
        const item = { id: kind + '-' + (++serial), kind, x: zone.x, y: zone.y, w: zone.w, h: zone.h };
        terrain[kind].push(item);
        if (kind === 'water' || kind === 'cliff' || kind === 'rush') blocked.push(item);
        else soft.push(item);
        return item;
    };
    const fits = (zone, pad) => !blocked.some(item => overlaps(zone, item, pad)) && !soft.some(item => overlaps(zone, item, pad));
    const clampRect = (x, y, w, h) => rect(
        Math.min(Math.max(x, margin + w / 2), width - margin - w / 2),
        Math.min(Math.max(y, margin + h / 2), height - margin - h / 2), w, h);

    // 急流：一条窄带，中间留出可通行缺口。
    for (let i = 0, count = intBetween(rng, terrainCfg.rushes[0], terrainCfg.rushes[1]); i < count; i++) {
        const vertical = rng() < 0.5;
        const thickness = terrainCfg.rushWidth;
        const length = (vertical ? height : width) - margin * 2;
        const center = vertical ? between(rng, width * 0.34, width * 0.66) : between(rng, height * 0.34, height * 0.66);
        const gap = terrainCfg.rushGap;
        const gapStart = between(rng, 0.18, 0.82 - gap / length) * length;
        const box = vertical ? rect(center, margin + length / 2, thickness, length) : rect(margin + length / 2, center, length, thickness);
        if (!fits(box, 140)) continue;
        [[0, gapStart], [gapStart + gap, length]].forEach(part => {
            const a = part[0], b = part[1];
            if (b - a < 70) return;
            const mid = margin + (a + b) / 2;
            add('rush', vertical ? rect(center, mid, thickness, b - a) : rect(mid, center, b - a, thickness));
        });
    }
    // 湖泊与浅滩：湖面不可通行，浅滩横穿湖面成为渡口。
    for (let i = 0, count = intBetween(rng, terrainCfg.lakes[0], terrainCfg.lakes[1]); i < count; i++) {
        for (let attempt = 0; attempt < 40; attempt++) {
            const w = between(rng, terrainCfg.lakeSize[0], terrainCfg.lakeSize[1]);
            const h = between(rng, terrainCfg.lakeSize[0] * 0.8, terrainCfg.lakeSize[1] * 0.9);
            const zone = clampRect(between(rng, margin, width - margin), between(rng, margin, height - margin), w, h);
            if (!fits(zone, 180)) continue;
            add('water', zone);
            const wide = zone.w >= zone.h;
            const fordWidth = between(rng, terrainCfg.fordWidth[0], terrainCfg.fordWidth[1]);
            const fords = rng() < 0.5 ? 2 : 1;
            for (let f = 0; f < fords; f++) {
                let ford;
                if (wide) {
                    const fx = between(rng, zone.x - zone.w / 2 + fordWidth / 2, zone.x + zone.w / 2 - fordWidth / 2);
                    ford = { x: fx, y: zone.y, w: fordWidth, h: zone.h + 70 };
                } else {
                    const fy = between(rng, zone.y - zone.h / 2 + fordWidth / 2, zone.y + zone.h / 2 - fordWidth / 2);
                    ford = { x: zone.x, y: fy, w: zone.w + 70, h: fordWidth };
                }
                const item = { id: 'ford-' + (++serial), kind: 'ford', x: ford.x, y: ford.y, w: ford.w, h: ford.h };
                terrain.ford.push(item);
                soft.push(item);
            }
            break;
        }
    }
    // 崖壁与斜坡：两段崖中间留一个斜坡口，只能从坡口穿过。
    for (let i = 0, count = intBetween(rng, terrainCfg.cliffs[0], terrainCfg.cliffs[1]); i < count; i++) {
        for (let attempt = 0; attempt < 40; attempt++) {
            const horizontal = rng() < 0.5;
            const span = between(rng, terrainCfg.cliffBand[0], terrainCfg.cliffBand[1]);
            const thickness = terrainCfg.cliffWidth;
            const gap = terrainCfg.cliffGap;
            const x = between(rng, margin + span / 2 + 60, width - margin - span / 2 - 60);
            const y = between(rng, margin + span / 2 + 60, height - margin - span / 2 - 60);
            const box = horizontal ? rect(x, y, span + 60, thickness + 150) : rect(x, y, thickness + 150, span + 60);
            if (!fits(box, 180)) continue;
            const rampStart = between(rng, -span / 2 + 70, span / 2 - 70 - gap);
            const left = rampStart + span / 2;
            const right = span / 2 - (rampStart + gap);
            if (horizontal) {
                if (left > 50) add('cliff', rect(x - span / 2 + left / 2, y, left, thickness));
                if (right > 50) add('cliff', rect(x + span / 2 - right / 2, y, right, thickness));
                add('ramp', rect(x + rampStart + gap / 2, y, gap, thickness + 26));
            } else {
                if (left > 50) add('cliff', rect(x, y - span / 2 + left / 2, thickness, left));
                if (right > 50) add('cliff', rect(x, y + span / 2 - right / 2, thickness, right));
                add('ramp', rect(x, y + rampStart + gap / 2, thickness + 26, gap));
            }
            break;
        }
    }
    // 高地：站上去出手更疼，不阻挡通行。
    for (let i = 0, count = intBetween(rng, terrainCfg.highs[0], terrainCfg.highs[1]); i < count; i++) {
        for (let attempt = 0; attempt < 40; attempt++) {
            const w = between(rng, terrainCfg.highSize[0], terrainCfg.highSize[1]);
            const h = between(rng, terrainCfg.highSize[0] * 0.8, terrainCfg.highSize[1]);
            const zone = clampRect(between(rng, margin, width - margin), between(rng, margin, height - margin), w, h);
            if (!fits(zone, 140)) continue;
            add('high', zone);
            break;
        }
    }
    // 泥沼：拖慢行军，不阻挡。
    for (let i = 0, count = intBetween(rng, terrainCfg.muds[0], terrainCfg.muds[1]); i < count; i++) {
        for (let attempt = 0; attempt < 40; attempt++) {
            const w = between(rng, terrainCfg.mudSize[0], terrainCfg.mudSize[1]);
            const h = between(rng, terrainCfg.mudSize[0] * 0.75, terrainCfg.mudSize[1]);
            const zone = clampRect(between(rng, margin, width - margin), between(rng, margin, height - margin), w, h);
            if (!fits(zone, 130)) continue;
            add('mud', zone);
            break;
        }
    }
    return terrain;
}

function placeBases(rng, width, height, enemyCount, allyCount, terrain) {
    const margin = RANDOM_BATTLE.map.margin;
    const pad = 250;
    const bases = [];
    const clear = (x, y) => !insideAny(terrain.water, x, y, pad) && !insideAny(terrain.cliff, x, y, pad) && !insideAny(terrain.rush, x, y, pad);
    const apart = (x, y, min) => bases.every(base => Math.hypot(base.x - x, base.y - y) >= min);
    const sample = (x0, x1, y0, y1, min, tries) => {
        for (let i = 0; i < tries; i++) {
            const x = between(rng, x0, x1), y = between(rng, y0, y1);
            if (!clear(x, y) || !apart(x, y, min)) continue;
            return { x, y };
        }
        return null;
    };
    const player = sample(margin + 200, width * 0.3, height * 0.26, height * 0.74, 0, 260);
    if (!player) return null;
    bases.push({ faction: 'player', team: 'player', name: '我方王城', x: player.x, y: player.y });
    for (let i = 0; i < allyCount; i++) {
        const spot = sample(margin + 140, width * 0.44, margin + 160, height - margin - 160, 520, 320);
        if (!spot) return null;
        bases.push({ faction: 'ally' + (i + 1), team: 'ally', name: ALLY_NAMES[i] || ('盟军营'), x: spot.x, y: spot.y });
    }
    for (let i = 0; i < enemyCount; i++) {
        const top = margin + 160 + (height - margin * 2 - 320) * (i / enemyCount);
        const bottom = margin + 160 + (height - margin * 2 - 320) * ((i + 1) / enemyCount);
        let spot = sample(width * 0.58, width - margin - 200, top, bottom, 470, 200);
        if (!spot) spot = sample(width * 0.56, width - margin - 200, margin + 160, height - margin - 160, 400, 400);
        if (!spot) return null;
        bases.push({ faction: 'enemy' + (i + 1), team: 'enemy', name: ENEMY_NAMES[i] || ('敌营'), x: spot.x, y: spot.y });
    }
    return bases;
}

function placeStructures(rng, bases, terrain, width, height) {
    const specs = RANDOM_BATTLE.structures;
    const list = [];
    const usable = (x, y) => x > 90 && y > 90 && x < width - 90 && y < height - 90
        && !insideAny(terrain.water, x, y, 30) && !insideAny(terrain.cliff, x, y, 30) && !insideAny(terrain.rush, x, y, 30);
    const free = (x, y, min) => list.every(item => Math.hypot(item.x - x, item.y - y) >= min);
    bases.forEach(base => {
        const keepSpec = base.team === 'player' ? specs.playerKeep : base.team === 'ally' ? specs.allyKeep : specs.enemyKeep;
        const keepName = base.team === 'player' ? '我方王城' : base.team === 'ally' ? base.name + '王城' : base.name + '主寨';
        list.push({
            id: base.faction + '-keep', kind: 'keep', team: base.team, faction: base.faction, name: keepName,
            x: base.x, y: base.y, w: keepSpec.w, h: keepSpec.h, hp: keepSpec.hp, maxHp: keepSpec.hp, radius: keepSpec.radius,
            colliderId: 'collider:' + base.faction + '-keep',
        });
        const extras = base.team === 'enemy' ? ['outpost', 'tower'] : base.team === 'ally' ? ['tower'] : [];
        extras.forEach(kind => {
            const spec = specs[kind];
            const offsets = EXTRA_OFFSETS[kind];
            const start = Math.floor(rng() * offsets.length);
            let spot = null;
            for (let i = 0; i < offsets.length && !spot; i++) {
                const offset = offsets[(start + i) % offsets.length];
                const x = base.x + offset[0], y = base.y + offset[1];
                if (!usable(x, y) || !free(x, y, 200)) continue;
                spot = { x, y };
            }
            if (!spot) return;
            const name = kind === 'outpost' ? base.name + '前哨' : base.name + '箭塔';
            list.push({
                id: base.faction + '-' + kind, kind, team: base.team, faction: base.faction, name,
                x: spot.x, y: spot.y, w: spec.w, h: spec.h, hp: spec.hp, maxHp: spec.hp, radius: spec.radius,
                colliderId: 'collider:' + base.faction + '-' + kind,
            });
        });
    });
    return list;
}

// 野外可争夺点位：矿点、林场、关隘。结构与战役 structureFrom 同形（kind/team/hp/maxHp/radius/alive/capture/cooldown/nodeId），
// 落在可走地面，并与双方王城、营寨和已有建筑拉开距离，不堵路、不贴着别人家门口。
function placePoints(rng, bases, structures, terrain, width, height, pointCountRange) {
    const cfg = RANDOM_BATTLE.points;
    const range = pointCountRange && pointCountRange.length === 2 ? pointCountRange : cfg.count;
    const count = intBetween(rng, range[0], range[1]);
    const kinds = cfg.kinds;
    const start = Math.floor(rng() * kinds.length);
    const list = [];
    const walkable = (x, y) => terrainWalkable(terrain, x, y)
        && !insideAny(terrain.ford, x, y, 40) && !insideAny(terrain.water, x, y, 40)
        && !insideAny(terrain.rush, x, y, 60) && !insideAny(terrain.cliff, x, y, 60);
    const apart = (x, y, min) => list.every(item => Math.hypot(item.x - x, item.y - y) >= min);
    const offBase = (x, y, min) => bases.every(base => Math.hypot(base.x - x, base.y - y) >= min);
    const offStructure = (x, y, min) => structures.every(item => Math.hypot(item.x - x, item.y - y) >= min);
    for (let i = 0; i < count; i++) {
        const kind = kinds[(start + i) % kinds.length];
        for (let attempt = 0; attempt < 160; attempt++) {
            const x = between(rng, cfg.edge, width - cfg.edge);
            const y = between(rng, cfg.edge, height - cfg.edge);
            if (!walkable(x, y) || !offBase(x, y, cfg.baseGap)) continue;
            if (!offStructure(x, y, cfg.structureGap) || !apart(x, y, cfg.pointGap)) continue;
            const serial = i + 1;
            list.push({
                id: 'point-' + kind + '-' + serial, kind, team: 'neutral', faction: 'neutral',
                name: cfg.names[kind] || '野外点位',
                x, y, w: cfg.w, h: cfg.h, hp: cfg.hp, maxHp: cfg.hp, radius: cfg.radius,
                alive: true, hurtTime: 0, capture: 0, cooldown: 0,
                nodeId: 'random-' + kind + '-' + serial,
                colliderId: 'collider:point-' + kind + '-' + serial,
            });
            break;
        }
    }
    return list;
}

// 中立功能建筑（商店 / 雇佣兵营地 / 恢复泉水）：每局各一座，落在野外开阔地，远离营寨与已有建筑。
function placeFacilities(rng, bases, structures, terrain, width, height) {
    const cfg = RANDOM_BATTLE.facilities;
    const walkable = (x, y) => terrainWalkable(terrain, x, y)
        && !insideAny(terrain.ford, x, y, 40) && !insideAny(terrain.water, x, y, 40)
        && !insideAny(terrain.rush, x, y, 60) && !insideAny(terrain.cliff, x, y, 60);
    const list = [];
    cfg.kinds.forEach((kind, index) => {
        const spec = cfg[kind];
        if (!spec) return;
        for (let attempt = 0; attempt < 200; attempt++) {
            const x = between(rng, cfg.edge, width - cfg.edge);
            const y = between(rng, cfg.edge, height - cfg.edge);
            if (!walkable(x, y)) continue;
            if (!bases.every(base => Math.hypot(base.x - x, base.y - y) >= cfg.baseGap)) continue;
            const all = structures.concat(list);
            if (!all.every(item => Math.hypot(item.x - x, item.y - y) >= cfg.structureGap + (item.radius || 90))) continue;
            if (!list.every(item => Math.hypot(item.x - x, item.y - y) >= cfg.gap)) continue;
            const item = {
                id: 'facility-' + kind, kind, team: 'neutral', faction: 'neutral', name: spec.name,
                x, y, w: spec.w, h: spec.h, hp: spec.hp, maxHp: spec.hp, radius: spec.radius,
                alive: true, hurtTime: 0, capture: 0, cooldown: 0,
                nodeId: 'random-' + kind, colliderId: 'collider:' + kind,
            };
            if (spec.captureRadius) item.captureRadius = spec.captureRadius;
            if (spec.auraRadius) item.auraRadius = spec.auraRadius;
            list.push(item);
            break;
        }
    });
    return list;
}

// 商路遗迹：一次性探索点，不占点位也不参战，只按坐标对齐成一座中立建筑（贴图沿用战役的遗迹图）。
function placeRuins(rng, bases, structures, terrain, width, height) {
    const cfg = RANDOM_BATTLE.ruins;
    const walkable = (x, y) => terrainWalkable(terrain, x, y)
        && !insideAny(terrain.ford, x, y, 40) && !insideAny(terrain.water, x, y, 40)
        && !insideAny(terrain.rush, x, y, 60) && !insideAny(terrain.cliff, x, y, 60);
    for (let attempt = 0; attempt < 220; attempt++) {
        const x = between(rng, cfg.edge, width - cfg.edge);
        const y = between(rng, cfg.edge, height - cfg.edge);
        if (!walkable(x, y)) continue;
        if (!bases.every(base => Math.hypot(base.x - x, base.y - y) >= cfg.baseGap)) continue;
        if (!structures.every(item => Math.hypot(item.x - x, item.y - y) >= cfg.structureGap + (item.radius || 90))) continue;
        return {
            id: 'ruins-1', kind: 'ruins', team: 'neutral', faction: 'neutral', name: cfg.name,
            x, y, w: cfg.w, h: cfg.h, hp: cfg.hp, maxHp: cfg.hp, radius: cfg.radius,
            alive: true, hurtTime: 0, explored: false, progress: 0, soldiers: 0,
            nodeId: 'random-ruins-1', colliderId: 'collider:ruins-1',
        };
    }
    return null;
}

// 商路路障：拦在进军道路上的落石。真挡路（走地图同一份碰撞与寻路）、能砸开，
// 耐久沿用战役 ROCK_OBSTACLE_RULES.breakHp，砸破时顺手得一份石料。
function placeBarricades(rng, bases, existing, terrain, width, height, barricadeCountRange) {
    const cfg = RANDOM_BATTLE.barricade;
    const player = bases[0];
    const homes = bases.filter(base => base.team === 'enemy');
    const list = [];
    if (!player || !homes.length) return list;
    const range = barricadeCountRange && barricadeCountRange.length === 2 ? barricadeCountRange : cfg.count;
    const want = intBetween(rng, range[0], range[1]);
    for (const home of homes) {
        if (list.length >= want) break;
        for (let attempt = 0; attempt < 80; attempt++) {
            const t = between(rng, cfg.roadAt[0], cfg.roadAt[1]);
            const nx = -(home.y - player.y), ny = home.x - player.x;
            const len = Math.hypot(nx, ny) || 1;
            const side = (rng() < 0.5 ? -1 : 1) * between(rng, cfg.roadSide[0], cfg.roadSide[1]);
            const x = player.x + (home.x - player.x) * t + nx / len * side;
            const y = player.y + (home.y - player.y) * t + ny / len * side;
            if (x < 140 || y < 140 || x > width - 140 || y > height - 140) continue;
            if (!terrainWalkable(terrain, x, y)) continue;
            if (insideAny(terrain.ford, x, y, 40) || insideAny(terrain.water, x, y, 40)) continue;
            if (insideAny(terrain.rush, x, y, 60) || insideAny(terrain.cliff, x, y, 60)) continue;
            // 不堵死斜坡、浅滩这类唯一通道，只拦在开阔的进军道路上。
            if (insideAny(terrain.ramp, x, y, 110)) continue;
            const apart = existing.every(item => Math.hypot(item.x - x, item.y - y) >= (item.radius || 90) + cfg.radius + 130)
                && list.every(item => Math.hypot(item.x - x, item.y - y) >= cfg.radius * 2 + 200);
            if (!apart) continue;
            const serial = list.length + 1;
            list.push({
                id: 'barricade-' + serial, kind: 'barricade', team: 'neutral', faction: 'neutral',
                name: cfg.name + (cfg.tags[serial - 1] || serial),
                x, y, w: cfg.w, h: cfg.h, hp: ROCK_OBSTACLE_RULES.breakHp, maxHp: ROCK_OBSTACLE_RULES.breakHp,
                radius: cfg.radius, alive: true, hurtTime: 0, destructible: true,
                nodeId: 'random-barricade-' + serial, colliderId: 'collider:barricade-' + serial,
            });
            break;
        }
    }
    return list;
}

function placeDecor(rng, terrain, bases, structures, width, height, decorScale) {
    const cfg = RANDOM_BATTLE.decor;
    const treeMul = decorScale && decorScale.treeMul ? decorScale.treeMul : 1;
    const rockMul = decorScale && decorScale.rockMul ? decorScale.rockMul : 1;
    const trees = intBetween(rng, Math.round(cfg.trees[0] * treeMul), Math.round(cfg.trees[1] * treeMul));
    const rocks = intBetween(rng, Math.round(cfg.rocks[0] * rockMul), Math.round(cfg.rocks[1] * rockMul));
    const list = [];
    const clearOfBase = (x, y) => bases.every(base => Math.hypot(base.x - x, base.y - y) > cfg.clearRadius)
        && structures.every(item => Math.hypot(item.x - x, item.y - y) > cfg.clearRadius);
    const usable = (x, y) => x > 130 && y > 130 && x < width - 130 && y < height - 130
        && terrainWalkable(terrain, x, y)
        && !insideAny(terrain.ford, x, y, 30) && !insideAny(terrain.water, x, y, 30)
        && clearOfBase(x, y) && list.every(item => Math.hypot(item.x - x, item.y - y) > 78);
    const push = kind => {
        for (let attempt = 0; attempt < 90; attempt++) {
            const x = between(rng, 150, width - 150), y = between(rng, 150, height - 150);
            if (!usable(x, y)) continue;
            // 岩石带真实储量：工人采一趟扣一趟，采空就废了（见 randomBattleEconomy 的采石岗位）。
            list.push({ id: 'decor-' + (list.length + 1), kind, x, y, stone: kind === 'rock' ? RANDOM_BATTLE.rocks.perRock : 0 });
            return;
        }
    };
    for (let i = 0; i < trees; i++) push('tree');
    for (let i = 0; i < rocks; i++) push('rock');
    return list;
}

function validateLayout(terrain, bases, structures, width, height) {
    const cols = Math.ceil(width / CHECK_CELL), rows = Math.ceil(height / CHECK_CELL);
    const seen = new Uint8Array(cols * rows);
    const walk = (gx, gy) => {
        if (gx < 1 || gy < 1 || gx >= cols - 1 || gy >= rows - 1) return false;
        return terrainWalkable(terrain, (gx + 0.5) * CHECK_CELL, (gy + 0.5) * CHECK_CELL);
    };
    const startX = Math.floor(bases[0].x / CHECK_CELL), startY = Math.floor(bases[0].y / CHECK_CELL);
    if (!walk(startX, startY)) return false;
    const queue = [startY * cols + startX];
    seen[queue[0]] = 1;
    for (let head = 0; head < queue.length; head++) {
        const id = queue[head], x = id % cols, y = (id - x) / cols;
        const around = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
        for (let i = 0; i < 4; i++) {
            const nx = around[i][0], ny = around[i][1];
            if (!walk(nx, ny)) continue;
            const nid = ny * cols + nx;
            if (seen[nid]) continue;
            seen[nid] = 1;
            queue.push(nid);
        }
    }
    const reached = (x, y) => {
        const gx = Math.floor(x / CHECK_CELL), gy = Math.floor(y / CHECK_CELL);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx, ny = gy + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            if (seen[ny * cols + nx]) return true;
        }
        return false;
    };
    return bases.every(base => reached(base.x, base.y)) && structures.every(item => reached(item.x, item.y));
}

function spawnSpotFor(terrain, structures, base, width, height) {
    const blockedByStructure = (x, y) => structures.some(item => Math.abs(x - item.x) <= item.w * 0.42 && y >= item.y - item.h * 0.4 && y <= item.y + item.h * 0.2);
    for (let radius = 0; radius <= 260; radius += 40) {
        for (let i = 0; i < 8; i++) {
            const angle = i / 8 * Math.PI * 2;
            const x = base.x + Math.cos(angle) * radius, y = base.y + 180 + Math.sin(angle) * radius;
            if (x < 60 || y < 60 || x > width - 60 || y > height - 60) continue;
            if (!terrainWalkable(terrain, x, y) || blockedByStructure(x, y)) continue;
            return { x, y };
        }
    }
    return { x: base.x, y: base.y + 180 };
}

function buildMap(built) {
    const width = built.width, height = built.height;
    const terrain = built.terrain, bases = built.bases, structures = built.structures, decor = built.decor;
    const background = built.background || '#7fa27c';
    const nodes = [];
    const push = node => { nodes.push(node); return node; };
    push({
        id: 'random-ground', name: '随机战场地面', layerId: 'ground', order: 0, visible: true,
        sortGroupId: 'fixed', sortAnchorY: 0, sortOffset: 0,
        transform: { x: 0, y: 0, width, height, rotation: 0, anchorX: 0, anchorY: 0 },
        appearance: { opacity: 1, flipX: false, flipY: false }, resource: { assetId: '' },
        editorPreview: { mode: 'procedural', presetId: 'ground', label: '随机战场地面', params: { color: background } },
        gameplay: { role: 'decoration', logicKey: 'random_ground', tags: [] },
    });
    const playerBase = bases[0];
    bases.slice(1).forEach((base, index) => {
        const dx = base.x - playerBase.x, dy = base.y - playerBase.y;
        push({
            id: 'random-road-' + (index + 1), name: '进军道路', layerId: 'ground', order: 2 + index, visible: true,
            sortGroupId: 'fixed', sortAnchorY: 0, sortOffset: 0,
            transform: {
                x: (base.x + playerBase.x) / 2, y: (base.y + playerBase.y) / 2, width: Math.hypot(dx, dy), height: 46,
                rotation: Math.atan2(dy, dx) * 180 / Math.PI, anchorX: 0.5, anchorY: 0.5,
            },
            appearance: { opacity: 1, flipX: false, flipY: false }, resource: { assetId: '' },
            editorPreview: { mode: 'procedural', presetId: 'road', label: '道路', params: { color: '#bdaf89' } },
            gameplay: { role: 'decoration', logicKey: 'random_road_' + (index + 1), tags: [] },
        });
    });
    decor.forEach((item, index) => {
        const tree = item.kind === 'tree';
        item.node = push({
            id: 'random-' + item.kind + '-' + (index + 1), name: tree ? '杉树' : '岩石', layerId: 'objects', order: 10 + index, visible: true,
            sortGroupId: 'ground-y', sortAnchorY: 1, sortOffset: 0,
            transform: { x: item.x, y: item.y, width: tree ? 104 : 140, height: tree ? 158 : 92, rotation: 0, anchorX: 0.5, anchorY: 1 },
            appearance: { opacity: 1, flipX: false, flipY: false }, resource: { assetId: '' },
            editorPreview: {
                mode: 'procedural', presetId: item.kind,
                params: tree ? { color: '#658759', accentColor: '#819c6b' } : { color: '#8a9699', accentColor: '#b0b9ae' },
            },
            gameplay: { role: 'decoration', logicKey: 'random_' + item.kind + '_' + (index + 1), tags: [] },
        });
    });
    structures.forEach((structure, index) => {
        push({
            id: 'marker-' + structure.id, name: structure.name, layerId: 'objects', order: 60 + index, visible: true,
            sortGroupId: 'fixed', sortAnchorY: 0, sortOffset: 0,
            transform: { x: structure.x, y: structure.y, width: 60, height: Math.round(structure.h * 0.62), rotation: 0, anchorX: 0.5, anchorY: 1 },
            appearance: { opacity: 0, flipX: false, flipY: false }, resource: { assetId: '' },
            editorPreview: { mode: 'procedural', presetId: 'marker', params: {} },
            gameplay: { role: 'decoration', logicKey: 'random_marker_' + structure.id, tags: ['landmark', structure.team === 'enemy' ? 'enemy' : 'friendly'] },
        });
    });
    const spawn = spawnSpotFor(terrain, structures, playerBase, width, height);
    const playerNode = {
        id: 'random-player', name: '英雄出生点', layerId: 'objects', order: 100, visible: true,
        sortGroupId: 'ground-y', sortAnchorY: 1, sortOffset: 0,
        transform: { x: spawn.x, y: spawn.y, width: 60, height: 90, rotation: 0, anchorX: 0.5, anchorY: 1 },
        appearance: { opacity: 1, flipX: false, flipY: false }, resource: { assetId: '' },
        editorPreview: { mode: 'procedural', presetId: 'knight', label: '英雄', params: { color: '#3b82c4', accentColor: '#e8c87b' } },
        gameplay: { role: 'player', logicKey: 'player', tags: [], moveSpeed: 134.4 },
        collider: {
            enabled: true, shape: 'rect', bodyType: 'kinematic', offsetX: 0, offsetY: -10, rotation: 0,
            width: 28, height: 24, isTrigger: false, group: 'player', mask: ['world', 'interactive'],
        },
    };
    push(playerNode);
    bases.forEach(base => { base.spawn = spawnSpotFor(terrain, structures, base, width, height); });
    const colliders = structures.map(structure => ({
        id: structure.colliderId,
        transform: { x: structure.x, y: structure.y, width: structure.w, height: structure.h, rotation: 0, anchorX: 0.5, anchorY: 0.5 },
        collider: {
            enabled: true, shape: 'rect', bodyType: 'static', offsetX: 0, offsetY: -Math.round(structure.h * 0.16), rotation: 0,
            width: Math.round(structure.w * 0.68), height: Math.round(structure.h * 0.32), isTrigger: false,
            group: 'world', mask: ['player'],
        },
    }));
    const ground = nodes.filter(node => node !== playerNode && node.sortGroupId !== 'ground-y');
    const objects = nodes.filter(node => node !== playerNode && node.sortGroupId === 'ground-y');
    const landmarks = nodes.filter(node => (node.gameplay.tags || []).indexOf('landmark') !== -1);
    const camera = { zoom: 1, mode: 'follow-player', deadZoneWidth: 0.16, deadZoneHeight: 0.12, followSmoothing: 0.14 };
    const sceneId = 'random-battle-' + built.seed;
    const document = {
        format: 'partymaker-scene-2d', version: 1, revision: built.seed, sceneId, name: '随机对战',
        canvas: { width, height, backgroundColor: background }, camera, layers: [], nodes,
    };
    return {
        document,
        source: { sceneId, sceneRevision: built.seed, nodeCount: nodes.length, manifestRevision: 0, manifestLandscape: 'landscape' },
        nodes, ground, objects, landmarks, colliders, player: playerNode,
        width, height, background, camera, images: {}, assetUrls: {}, terrain,
        decorCount: decor.length,
    };
}

/** 生成一局随机战场：种子相同则地形与营寨相同。 */
export function generateRandomBattleMap(seed, options) {
    const cfg = RANDOM_BATTLE;
    const pick = (value, range) => value === undefined || value === null ? range.default : Math.max(range.min, Math.min(range.max, Math.round(Number(value))));
    const enemies = pick(options && options.enemies, cfg.enemyRange);
    const allies = pick(options && options.allies, cfg.allyRange);
    const baseSeed = ((Number.isFinite(seed) ? Math.floor(seed) : 1) >>> 0) || 1;
    const gen = resolveMapGeneration(baseSeed, Object.assign({}, options || {}, { enemies, allies }));
    for (let attempt = 0; attempt < 12; attempt++) {
        const rng = createRng(baseSeed + attempt * 7919);
        const flat = attempt >= 9;
        let width = Math.round(between(rng, cfg.map.minWidth, cfg.map.maxWidth) / 48) * 48;
        let height = Math.round(between(rng, cfg.map.minHeight, cfg.map.maxHeight) / 48) * 48;
        width = Math.max(2016, Math.round(width * gen.widthMul / 48) * 48);
        height = Math.max(1536, Math.round(height * gen.heightMul / 48) * 48);
        const terrain = generateTerrain(rng, width, height, flat, gen.terrain);
        const bases = placeBases(rng, width, height, enemies, allies, terrain);
        if (!bases) continue;
        const structures = placeStructures(rng, bases, terrain, width, height);
        if (!validateLayout(terrain, bases, structures, width, height)) continue;
        const points = placePoints(rng, bases, structures, terrain, width, height, gen.pointCount);
        const allStructures = structures.concat(points);
        if (!validateLayout(terrain, bases, allStructures, width, height)) continue;
        // 阶段 4：商路遗迹（一次性探索点）与拦在商路上的落石路障，一起进建筑表与通行校验。
        const facilities = placeFacilities(rng, bases, allStructures, terrain, width, height);
        const withFacilities = allStructures.concat(facilities);
        const ruins = placeRuins(rng, bases, withFacilities, terrain, width, height);
        const withRuins = ruins ? withFacilities.concat([ruins]) : withFacilities;
        const barricades = placeBarricades(rng, bases, withRuins, terrain, width, height, gen.barricadeCount);
        const placed = withRuins.concat(barricades);
        if (!validateLayout(terrain, bases, placed, width, height)) continue;
        const decor = placeDecor(rng, terrain, bases, placed, width, height, gen.decorScale);
        const built = {
            seed: baseSeed, enemies, allies, width, height, terrain, bases, structures: placed, decor,
            attempts: attempt + 1, background: gen.background, mapMeta: gen.meta,
        };
        const map = buildMap(built);
        // 运行期地图同时带上营寨与地形定义，玩法直接读同一份生成结果。
        map.structures = placed;
        map.points = points;
        map.facilities = facilities;
        map.ruins = ruins;
        map.barricades = barricades;
        map.rocks = decor.filter(item => item.kind === 'rock').map(item => ({
            id: item.id, kind: 'rock', x: item.x, y: item.y, stone: item.stone, node: item.node || null,
        }));
        map.bases = bases;
        map.seed = baseSeed;
        map.enemies = enemies;
        map.allies = allies;
        map.mapMeta = gen.meta;
        return Object.assign(built, { map, mapMeta: gen.meta });
    }
    return null;
}
