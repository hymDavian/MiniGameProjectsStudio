/**
 * 暗黑回响 · 灰烬营地（S04）
 *
 * 独立于地牢的 3D 可行走营地区域：固定布局、独立碰撞与站点表。
 * 这里不生成随机地图，也不修改 dungeon.js 的 MAP_W / MAP_H；
 * 营地状态只在进程内存在，跨地牢往返由 world 负责挂起与恢复。
 */

export const CAMP_TILE = 64;
export const CAMP_W = 22;
export const CAMP_H = 15;

export const CAMP_THEME = Object.freeze({
    key: 'camp',
    name: '灰烬营地',
    floorA: '#3b3a33',
    floorB: '#4a463c',
    wallTop: '#5b5548',
    wallSide: '#211f1c',
    accent: '#d8b45f',
    torch: '#ffb35c',
    fog: '#0d0b09',
    glow: '#ffc978',
});

/**
 * 唯一稳定布局。tx/ty 是格坐标中心（0.5 偏移由函数补齐）。
 * panel/tab 表示交互后打开哪一页；空 panel 表示只给反馈、不打断移动。
 */
export const CAMP_STATIONS = Object.freeze([
    {
        id: 'campfire', label: '篝火', kind: 'campfire',
        tx: 11.5, ty: 8.5, radius: 38, panel: '', tab: '',
        detail: '篝火在营地中央安静燃烧。这里不会恢复生命或法力。',
    },
    {
        id: 'gate', label: '远征门', kind: 'expedition_gate',
        tx: 11.5, ty: 1.5, radius: 46, panel: 'camp', tab: 'expedition',
        detail: '远征门通往遗忘墓穴。',
    },
    {
        id: 'merchant', label: '商人', kind: 'merchant',
        tx: 3.5, ty: 5.5, radius: 28, panel: 'camp', tab: 'merchant',
        detail: '商人正在整理货物。',
    },
    {
        id: 'stash', label: '仓库', kind: 'stash',
        tx: 18.5, ty: 5.5, radius: 28, panel: 'camp', tab: 'stash',
        detail: '仓库管理员替你保管装备与材料。',
    },
    {
        id: 'forge', label: '熔炉', kind: 'forge',
        tx: 3.5, ty: 10.5, radius: 30, panel: 'camp', tab: 'cube',
        detail: '秘法熔炉仍在低声嗡鸣。',
    },
    {
        id: 'monument', label: '回响碑', kind: 'monument',
        tx: 18.5, ty: 10.5, radius: 32, panel: 'quest', tab: '',
        detail: '回响碑记录着本层目标与待领取奖励。',
    },
    {
        id: 'ember', label: '余烬服务站', kind: 'ember_service',
        tx: 18.5, ty: 1.5, radius: 28, panel: 'camp', tab: 'ember',
        detail: '余烬服务站连接着受保护的余烬币账户。',
    },
]);

/** 营地内不阻挡移动的装饰柱；只改变视野层次，不切分通路。 */
const PILLARS = Object.freeze([
    [8, 3], [14, 3], [8, 12], [14, 12],
]);

function tileIndex(map, tx, ty) {
    return ty * map.width + tx;
}

export function createCampMap() {
    const width = CAMP_W;
    const height = CAMP_H;
    const tiles = new Uint8Array(width * height);
    for (let ty = 1; ty < height - 1; ty++) {
        for (let tx = 1; tx < width - 1; tx++) {
            tiles[ty * width + tx] = 1;
        }
    }
    for (const [tx, ty] of PILLARS) {
        if (tx > 0 && ty > 0 && tx < width - 1 && ty < height - 1) tiles[ty * width + tx] = 0;
    }
    const stations = CAMP_STATIONS.map((station) => ({
        ...station,
        x: station.tx * CAMP_TILE,
        y: station.ty * CAMP_TILE,
    }));
    const spawn = campSpawnPoint({ width, height, tiles }, 'new');
    return {
        width,
        height,
        tiles,
        theme: CAMP_THEME,
        stations,
        pillars: PILLARS.map(([tx, ty]) => ({ x: tx * CAMP_TILE, y: ty * CAMP_TILE })),
        spawn,
        gatePoint: campSpawnPoint({ width, height, tiles }, 'gate'),
    };
}

export function campTileAt(map, tx, ty) {
    if (!map || tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 0;
    return map.tiles[ty * map.width + tx];
}

export function isCampWalkable(map, x, y, radius = 12) {
    if (!map || !map.tiles) return false;
    const r = Math.max(2, radius * 0.82);
    const points = [
        [x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r],
    ];
    for (const [px, py] of points) {
        const tx = Math.floor(px / CAMP_TILE);
        const ty = Math.floor(py / CAMP_TILE);
        if (campTileAt(map, tx, ty) !== 1) return false;
    }
    return true;
}

export function moveCampCircle(map, x, y, dx, dy, radius) {
    let nx = x;
    let ny = y;
    if (dx && isCampWalkable(map, x + dx, y, radius)) nx = x + dx;
    if (dy && isCampWalkable(map, nx, y + dy, radius)) ny = y + dy;
    return { x: nx, y: ny, blocked: nx === x && ny === y };
}

/** 出生点：新角色/回营在篝火旁；从远征返回在远征门内侧。 */
export function campSpawnPoint(map, source = 'new') {
    const width = map?.width || CAMP_W;
    const gate = source === 'gate' || source === 'travel' || source === 'resume';
    const tx = Math.floor(width / 2);
    const ty = gate ? 3.15 : 10.2;
    return {
        x: (tx + 0.5) * CAMP_TILE,
        y: ty * CAMP_TILE,
        facing: gate ? { x: 0, y: 1 } : { x: 0, y: -1 },
    };
}

export function campStationById(map, stationId) {
    if (!map || !stationId) return null;
    return (map.stations || CAMP_STATIONS.map((station) => ({
        ...station,
        x: station.tx * CAMP_TILE,
        y: station.ty * CAMP_TILE,
    }))).find((station) => station.id === stationId) || null;
}

/** 最近可交互站点；距离按“玩家中心到站点中心 ≤ 交互半径 + 站点半径”。 */
export function nearestCampStation(map, x, y, interactRadius = 120) {
    const stations = map?.stations || [];
    let best = null;
    for (const station of stations) {
        const distance = Math.hypot(station.x - x, station.y - y);
        if (distance > interactRadius + (station.radius || 0)) continue;
        if (!best || distance < best.distance) best = { station, distance };
    }
    return best;
}

/** 世界点击命中：站点命中区略宽于交互半径，便于触屏点选。 */
export function campStationAtPoint(map, x, y) {
    const stations = map?.stations || [];
    let best = null;
    for (const station of stations) {
        const distance = Math.hypot(station.x - x, station.y - y);
        const hit = Math.max(48, (station.radius || 0) + 32);
        if (distance > hit) continue;
        if (!best || distance < best.distance) best = { station, distance };
    }
    return best ? best.station : null;
}

/** 从出生点洪泛可走格，用于验证所有站点可达（不依赖渲染或访问记录）。 */
export function campReachableTiles(map, startX = null, startY = null) {
    const visited = new Uint8Array(map.width * map.height);
    const spawn = { x: startX ?? map.spawn.x, y: startY ?? map.spawn.y };
    let tx = Math.floor(spawn.x / CAMP_TILE);
    let ty = Math.floor(spawn.y / CAMP_TILE);
    if (campTileAt(map, tx, ty) !== 1) return visited;
    const queue = [tileIndex(map, tx, ty)];
    visited[queue[0]] = 1;
    for (let head = 0; head < queue.length; head++) {
        const current = queue[head];
        const x = current % map.width;
        const y = Math.floor(current / map.width);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
            if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
            const index = tileIndex(map, nx, ny);
            if (visited[index] || map.tiles[index] !== 1) continue;
            visited[index] = 1;
            queue.push(index);
        }
    }
    return visited;
}

/** 结构化布局校验：站点中心可走、从出生点可达、出生点本身可走。 */
export function validateCampLayout(map = createCampMap()) {
    const reachable = campReachableTiles(map);
    const blocked = [];
    const unreachable = [];
    const spawnTile = {
        x: Math.floor(map.spawn.x / CAMP_TILE),
        y: Math.floor(map.spawn.y / CAMP_TILE),
    };
    const spawnOk = isCampWalkable(map, map.spawn.x, map.spawn.y, 12);
    for (const station of map.stations) {
        const tx = Math.floor(station.x / CAMP_TILE);
        const ty = Math.floor(station.y / CAMP_TILE);
        if (!isCampWalkable(map, station.x, station.y, 12)) blocked.push(station.id);
        else if (!reachable[tileIndex(map, tx, ty)]) unreachable.push(station.id);
    }
    return {
        ok: spawnOk && blocked.length === 0 && unreachable.length === 0,
        spawnOk,
        spawnTile,
        blocked,
        unreachable,
        stationCount: map.stations.length,
        stationIds: map.stations.map((station) => station.id),
    };
}

/** 只读投影，供预览自测与 HUD 使用。 */
export function campSnapshot(map, player = null) {
    if (!map) return null;
    const validation = validateCampLayout(map);
    return {
        area: 'camp',
        layoutOk: validation.ok,
        stationCount: validation.stationCount,
        stationIds: validation.stationIds,
        spawn: {
            x: Math.round(map.spawn.x),
            y: Math.round(map.spawn.y),
            tileX: validation.spawnTile.x,
            tileY: validation.spawnTile.y,
        },
        player: player ? {
            x: Math.round(player.x * 10) / 10,
            y: Math.round(player.y * 10) / 10,
            walkable: isCampWalkable(map, player.x, player.y, player.radius || 12),
        } : null,
    };
}
