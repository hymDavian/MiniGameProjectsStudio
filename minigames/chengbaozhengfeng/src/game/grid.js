/**
 * 横向战场网格工具：建造区、主路占用与坐标换算。
 * 地图几何全部来自 public/data/maps/*.json，不在代码里写死关卡。
 */

export function getZone(map, team) {
    return team === 'player' ? map.zones.player : map.zones.enemy;
}

/** 地图数据包支持多条横向路线：lanes 为数组，旧数据仍有单条 lane 时兼容。 */
export function getLanes(map) {
    if (Array.isArray(map.lanes) && map.lanes.length) return map.lanes;
    if (map.lane) return [map.lane];
    return [{ id: "main", name: "主路", y: map.world.height / 2, width: 56 }];
}

export function getLaneBand(lane) {
    const half = (lane.width || 56) / 2;
    return {
        top: lane.y - half,
        bottom: lane.y + half,
    };
}

export function isLaneCell(map, gy) {
    const size = map.grid.size;
    const top = map.grid.originY + gy * size;
    const bottom = top + size;
    const lanes = getLanes(map);
    for (let i = 0; i < lanes.length; i += 1) {
        const band = getLaneBand(lanes[i]);
        if (bottom > band.top && top < band.bottom) return true;
    }
    return false;
}

/** 地形阻挡格：岩脊、深水等不能建造的位置，由地图数据声明。 */
export function isBlockedCell(map, gx, gy) {
    const list = map && map.terrain && map.terrain.blocked;
    if (!Array.isArray(list)) return false;
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].gx === gx && list[i].gy === gy) return true;
    }
    return false;
}

/** 世界坐标是否落在地图水洼内，用于移动减速判定。 */
export function isWaterAt(map, worldX, worldY) {
    const list = map && map.terrain && map.terrain.waters;
    if (!Array.isArray(list)) return false;
    for (let i = 0; i < list.length; i += 1) {
        const water = list[i];
        const rx = water.rx || water.r || 60;
        const ry = water.ry || water.r || 40;
        const dx = (worldX - water.x) / rx;
        const dy = (worldY - water.y) / ry;
        if (dx * dx + dy * dy <= 1) return true;
    }
    return false;
}

export function getNearestLane(map, worldY) {
    const lanes = getLanes(map);
    let best = lanes[0];
    let bestDistance = Infinity;
    for (let i = 0; i < lanes.length; i += 1) {
        const distance = Math.abs(lanes[i].y - worldY);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = lanes[i];
        }
    }
    return best;
}

export function cellCenter(map, team, gx, gy) {
    const zone = getZone(map, team);
    const size = map.grid.size;
    return {
        x: zone.x + (gx + 0.5) * size,
        y: map.grid.originY + (gy + 0.5) * size,
    };
}

export function cellRect(map, team, gx, gy) {
    const zone = getZone(map, team);
    const size = map.grid.size;
    return {
        x: zone.x + gx * size,
        y: map.grid.originY + gy * size,
        w: size,
        h: size,
    };
}

/** 将世界坐标换算成某个阵营建造区的格坐标；不在区内返回 null。 */
export function pickGridCell(map, team, worldX, worldY) {
    const zone = getZone(map, team);
    const size = map.grid.size;
    if (worldX < zone.x || worldX >= zone.x + zone.cols * size) return null;
    if (worldY < map.grid.originY) return null;
    const gx = Math.floor((worldX - zone.x) / size);
    const gy = Math.floor((worldY - map.grid.originY) / size);
    if (gx < 0 || gx >= zone.cols || gy < 0 || gy >= map.grid.rows) return null;
    return { gx: gx, gy: gy };
}

/** 严格校验：区域、主路、占用。返回 {ok, reason, x, y}。 */
export function validatePlacement(state, team, gx, gy) {
    const map = state.map;
    if (!map) return { ok: false, reason: '地图尚未载入' };
    const zone = getZone(map, team);
    if (gx < 0 || gx >= zone.cols || gy < 0 || gy >= map.grid.rows) {
        return { ok: false, reason: '只能建造在己方棋盘区域内' };
    }
    if (isLaneCell(map, gy)) {
        return { ok: false, reason: '主路上不能建造建筑' };
    }
    if (isBlockedCell(map, gx, gy)) {
        return { ok: false, reason: '这里的地形无法建造' };
    }
    for (let i = 0; i < state.buildings.length; i += 1) {
        const b = state.buildings[i];
        if (!b.dead && b.team === team && b.gx === gx && b.gy === gy) {
            return { ok: false, reason: '这个格子已经有建筑了', occupied: true, building: b };
        }
    }
    const center = cellCenter(map, team, gx, gy);
    return { ok: true, reason: '', x: center.x, y: center.y };
}
