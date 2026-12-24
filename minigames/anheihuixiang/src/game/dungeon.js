/**
 * 随机地牢生成：房间 + 走廊 + 火把 + 出生点。
 * 每次进入新层都使用新种子，布局和怪物分布会改变。
 */

import { landscapePackForDepth, landscapePackForTheme } from './dungeonLandscape.js';

export const TILE = 64;
export const MAP_W = 66;
export const MAP_H = 66;

/** 主题调色板单一真源：全部从 landscapePack 派生，避免 dungeon.js 另写第二份色值。 */
function themeFromPack(key, pack) {
    const p = pack.palette || {};
    return Object.freeze({
        key,
        name: pack.name,
        floorA: p.land || '#536f45',
        floorB: p.landAlt || '#6f8b50',
        wallTop: p.wallTop || '#444a55',
        wallSide: p.wallSide || '#1b1e25',
        accent: p.glow || '#83c7bb',
        torch: p.torch || '#ffd58a',
        fog: p.fog || '#101a16',
        blood: p.blood || '#421a1a',
        glow: p.glow || '#83c7bb',
        particle: p.particle || '#d9ffb0',
        waterDeep: p.waterDeep || '#1c4f58',
        waterShallow: p.waterShallow || '#4f8f86',
        shoreFoam: p.foam || '#e8f0d8',
    });
}

const THEMES = {
    crypt: themeFromPack('crypt', landscapePackForTheme('crypt')),
    ember: themeFromPack('ember', landscapePackForTheme('ember')),
    abyss: themeFromPack('abyss', landscapePackForTheme('abyss')),
};

export function themeForDepth(depth) {
    if (depth <= 2) return THEMES.crypt;
    if (depth <= 4) return THEMES.ember;
    return THEMES.abyss;
}

function idx(x, y) {
    return y * MAP_W + x;
}

export function tileAt(map, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return 0;
    return map.tiles[idx(tx, ty)];
}

export function worldToTile(x, y) {
    return { x: Math.floor(x / TILE), y: Math.floor(y / TILE) };
}

export function tileCenter(tx, ty) {
    return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
}

export function isWalkable(map, x, y, radius = 12) {
    const r = Math.max(2, radius * 0.82);
    const points = [
        [x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r],
    ];
    for (const p of points) {
        const t = worldToTile(p[0], p[1]);
        if (tileAt(map, t.x, t.y) !== 1) return false;
    }
    return true;
}

export function moveCircle(map, x, y, dx, dy, radius) {
    let nx = x;
    let ny = y;
    if (dx && isWalkable(map, x + dx, y, radius)) nx = x + dx;
    if (dy && isWalkable(map, nx, y + dy, radius)) ny = y + dy;
    return { x: nx, y: ny, blocked: nx === x && ny === y };
}

export function hasLineOfSight(map, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / 18));
    for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const p = worldToTile(x1 + dx * t, y1 + dy * t);
        if (tileAt(map, p.x, p.y) !== 1) return false;
    }
    return true;
}

/**
 *  carving 一间可选密室：贴在普通房间外侧的 5×5 小隔间 + 1 格连廊。
 * 密室不进 spawnRooms（不刷怪、不铺普通机关），仅作为探索奖励点；
 * 连通性在 tiles 层完成，可见性沿用既有迷雾，走近/LOS 后自然显露。
 */
function carveSecretRoom(rng, rooms, tiles, startRoom, bossRoom, secretRooms, depth) {
    // 低层数少给密室；高层更常见。
    const chance = depth <= 2 ? 0.3 : depth <= 4 ? 0.55 : 0.7;
    if (!rng.chance(chance)) return null;

    const hosts = rooms.filter((r) => r !== startRoom && r !== bossRoom);
    if (!hosts.length) return null;
    const secretW = 5, secretH = 5;
    const sides = ['left', 'right', 'up', 'down'];

    for (let attempt = 0; attempt < 6; attempt++) {
        const host = hosts[rng.int(0, hosts.length - 1)];
        const side = sides[rng.int(0, sides.length - 1)];
        let sx, sy, connector;
        if (side === 'left') {
            sx = host.x - secretW - 1;
            sy = Math.max(2, host.cy - Math.floor(secretH / 2));
            connector = { x: host.x - 1, y: host.cy };
        } else if (side === 'right') {
            sx = host.x + host.w + 1;
            sy = Math.max(2, host.cy - Math.floor(secretH / 2));
            connector = { x: host.x + host.w, y: host.cy };
        } else if (side === 'up') {
            sx = Math.max(2, host.cx - Math.floor(secretW / 2));
            sy = host.y - secretH - 1;
            connector = { x: host.cx, y: host.y - 1 };
        } else {
            sx = Math.max(2, host.cx - Math.floor(secretW / 2));
            sy = host.y + host.h + 1;
            connector = { x: host.cx, y: host.y + host.h };
        }

        // 边界校验。
        if (sx < 2 || sy < 2 || sx + secretW >= MAP_W - 2 || sy + secretH >= MAP_H - 2) continue;
        // 先校验密室与连廊当前必须是墙（未被其他房间/走廊占用），再统一开凿。
        const roomTiles = [];
        for (let y = sy; y < sy + secretH; y++) {
            for (let x = sx; x < sx + secretW; x++) roomTiles.push([x, y]);
        }
        let free = roomTiles.every(([x, y]) => (
            x >= 1 && y >= 1 && x < MAP_W - 1 && y < MAP_H - 1 && tiles[idx(x, y)] === 0
        ));
        if (!free) continue;
        if (connector.x < 1 || connector.y < 1 || connector.x >= MAP_W - 1 || connector.y >= MAP_H - 1) continue;
        if (tiles[idx(connector.x, connector.y)] !== 0) continue;

        for (const [x, y] of roomTiles) tiles[idx(x, y)] = 1;
        tiles[idx(connector.x, connector.y)] = 1;

        const room = {
            x: sx, y: sy, w: secretW, h: secretH,
            cx: sx + Math.floor(secretW / 2),
            cy: sy + Math.floor(secretH / 2),
            secret: true,
            host: { x: host.x, y: host.y },
        };
        rooms.push(room);
        secretRooms.push(room);
        return room;
    }
    return null;
}

export function generateDungeon(rng, depth) {
    const tiles = new Uint8Array(MAP_W * MAP_H);
    const rooms = [];
    const attempts = 90;
    // 房间块整体放大：单房 8–15 格宽、8–14 格高，房间距压到 2 格，
    // 让房间与走廊连成更大片的连续陆地，而不是零散小隔间。
    const ROOM_MIN_W = 8, ROOM_MAX_W = 15, ROOM_MIN_H = 8, ROOM_MAX_H = 14, ROOM_GAP = 2;
    for (let i = 0; i < attempts && rooms.length < 11; i++) {
        const w = rng.int(ROOM_MIN_W, ROOM_MAX_W);
        const h = rng.int(ROOM_MIN_H, ROOM_MAX_H);
        const x = rng.int(2, MAP_W - w - 3);
        const y = rng.int(2, MAP_H - h - 3);
        const overlaps = rooms.some((r) => (
            x < r.x + r.w + ROOM_GAP && x + w + ROOM_GAP > r.x && y < r.y + r.h + ROOM_GAP && y + h + ROOM_GAP > r.y
        ));
        if (overlaps) continue;
        rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
    }
    if (rooms.length < 5) {
        // 保底：按网格重新铺房间，避免极小地图
        rooms.length = 0;
        for (let gy = 0; gy < 3; gy++) {
            for (let gx = 0; gx < 4; gx++) {
                const w = 12;
                const h = 10;
                rooms.push({
                    x: 3 + gx * 15, y: 3 + gy * 18, w, h,
                    cx: 3 + gx * 15 + 6, cy: 3 + gy * 18 + 5,
                });
            }
        }
    }

    const carve = (x, y) => {
        if (x >= 1 && y >= 1 && x < MAP_W - 1 && y < MAP_H - 1) tiles[idx(x, y)] = 1;
    };
    const carveRoom = (r) => {
        for (let y = r.y; y < r.y + r.h; y++) {
            for (let x = r.x; x < r.x + r.w; x++) carve(x, y);
        }
    };
    const carveH = (x1, x2, y) => {
        const a = Math.min(x1, x2);
        const b = Math.max(x1, x2);
        for (let x = a; x <= b; x++) {
            carve(x, y);
            carve(x, y + 1);
        }
    };
    const carveV = (y1, y2, x) => {
        const a = Math.min(y1, y2);
        const b = Math.max(y1, y2);
        for (let y = a; y <= b; y++) {
            carve(x, y);
            carve(x + 1, y);
        }
    };

    rooms.forEach(carveRoom);
    for (let i = 1; i < rooms.length; i++) {
        const a = rooms[i - 1];
        const b = rooms[i];
        if (rng.chance(0.5)) {
            carveH(a.cx, b.cx, a.cy);
            carveV(a.cy, b.cy, b.cx);
        } else {
            carveV(a.cy, b.cy, a.cx);
            carveH(a.cx, b.cx, b.cy);
        }
    }
    // 额外环路，减少单线走廊
    for (let i = 0; i < 3; i++) {
        const a = rooms[rng.int(0, rooms.length - 1)];
        const b = rooms[rng.int(0, rooms.length - 1)];
        if (a === b) continue;
        carveH(a.cx, b.cx, a.cy);
        carveV(a.cy, b.cy, b.cx);
    }

    const startRoom = rooms[0];
    let bossRoom = rooms[1] || rooms[0];
    let best = -1;
    for (const r of rooms.slice(1)) {
        const d = Math.abs(r.cx - startRoom.cx) + Math.abs(r.cy - startRoom.cy);
        if (d > best) {
            best = d;
            bossRoom = r;
        }
    }

    // 可选密室：贴在某个普通房间外侧的小隔间，靠探索走近显露，无钥匙/符文。
    // 与主房间之间留 1 格宽连廊；tiles 保持可行走，可见性沿用既有迷雾。
    const secretRooms = [];
    carveSecretRoom(rng, rooms, tiles, startRoom, bossRoom, secretRooms, depth);

    const start = tileCenter(startRoom.cx, startRoom.cy);
    const boss = tileCenter(bossRoom.cx, bossRoom.cy);
    let exitTile = { x: bossRoom.cx, y: bossRoom.cy + Math.min(3, Math.floor(bossRoom.h / 2) - 1) };
    if (!isWalkable({ tiles }, (exitTile.x + 0.5) * TILE, (exitTile.y + 0.5) * TILE, 10)) {
        exitTile = { x: bossRoom.cx, y: bossRoom.cy };
    }

    const torches = [];
    const decor = [];
    for (let y = 1; y < MAP_H - 1; y++) {
        for (let x = 1; x < MAP_W - 1; x++) {
            if (tiles[idx(x, y)] !== 1) continue;
            const wallNear = tiles[idx(x - 1, y)] !== 1 || tiles[idx(x + 1, y)] !== 1
                || tiles[idx(x, y - 1)] !== 1 || tiles[idx(x, y + 1)] !== 1;
            if (wallNear && rng.chance(0.055)) {
                torches.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, phase: rng.range(0, 6.28) });
            } else if (rng.chance(0.035)) {
                decor.push({
                    x: (x + 0.5) * TILE, y: (y + 0.5) * TILE,
                    type: rng.weighted(['bones', 'rubble', 'blood', 'cracks'], (t) => t === 'blood' ? 1 : 3),
                    rot: rng.range(0, 6.28),
                });
            }
        }
    }

    // 保证每个房间至少有一支火把，避免整间房完全陷入黑屏
    for (const room of rooms) {
        const has = torches.some((t) => {
            const tx = Math.floor(t.x / TILE);
            const ty = Math.floor(t.y / TILE);
            return tx >= room.x && tx < room.x + room.w && ty >= room.y && ty < room.y + room.h;
        });
        if (!has) {
            const tx = Math.max(room.x + 1, Math.min(room.x + room.w - 2, room.x + 1));
            const ty = Math.max(room.y + 1, Math.min(room.y + room.h - 2, room.y + 1));
            torches.push({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, phase: room.cx * 0.7 });
        }
    }

    const spawnRooms = rooms
        .filter((r) => r !== startRoom && r !== bossRoom && !r.secret)
        .map((r) => ({ room: r, x: tileCenter(r.cx, r.cy).x, y: tileCenter(r.cx, r.cy).y }));

    const theme = themeForDepth(depth);
    const landscapePack = landscapePackForDepth(depth);
    return {
        tiles,
        rooms,
        startRoom,
        bossRoom,
        start,
        boss,
        exit: tileCenter(exitTile.x, exitTile.y),
        spawnRooms,
        secretRooms,
        torches,
        decor,
        theme,
        landscapePack,
        depth,
        explored: new Uint8Array(MAP_W * MAP_H),
        visible: new Uint8Array(MAP_W * MAP_H),
        // 火把照亮范围：不写入永久探索，只用于本帧更宽的地形照明。
        lit: new Uint8Array(MAP_W * MAP_H),
        width: MAP_W,
        height: MAP_H,
    };
}

export function markVisibility(map, px, py, radiusTiles = 8) {
    const center = worldToTile(px, py);
    map.visible.fill(0);
    if (map.lit) map.lit.fill(0);
    map.lastVisibilityRadius = radiusTiles;
    let litCount = 0;
    const r2 = radiusTiles * radiusTiles;
    // 半径可能是 8.5/11.5 这类小数；循环变量必须是整数格子索引，
    // 否则 idx()/typed array 会写入小数属性而全部失效，最后只剩中心格被点亮。
    const span = Math.max(1, Math.ceil(radiusTiles));
    for (let ty = center.y - span; ty <= center.y + span; ty++) {
        for (let tx = center.x - span; tx <= center.x + span; tx++) {
            if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
            const dx = tx - center.x;
            const dy = ty - center.y;
            if (dx * dx + dy * dy > r2) continue;
            const i = idx(tx, ty);
            // 光照半径内的地形都获得环境照明，不再被房间墙完全截断；
            // 实体与高亮仍由 LOS 决定，避免透过墙壁看到怪物。
            if (map.lit) {
                map.lit[i] = 1;
                litCount++;
            }
            const w = tileCenter(tx, ty);
            if (!hasLineOfSight(map, px, py, w.x, w.y)) continue;
            map.visible[i] = 1;
            map.explored[i] = 1;
        }
    }
    const ci = idx(center.x, center.y);
    if (ci >= 0 && ci < map.explored.length) {
        if (map.lit && map.lit[ci] !== 1) {
            map.lit[ci] = 1;
            litCount++;
        }
        map.visible[ci] = 1;
        map.explored[ci] = 1;
    }
    map.lastLitCount = litCount;
}

export function randomFloorInRoom(rng, room) {
    const tx = rng.int(room.x + 1, room.x + room.w - 2);
    const ty = rng.int(room.y + 1, room.y + room.h - 2);
    return tileCenter(tx, ty);
}

export function roomCenter(room) {
    return room ? tileCenter(room.cx, room.cy) : { x: 0, y: 0 };
}

/**
 * 只读可达性辅助：从出生点洪泛可走格，返回真正能走到的房间列表。
 * 用于任务对象放置；不写任务状态、不依赖 `explored` 的照亮格。
 */
export function reachableRooms(map, startX, startY) {
    if (!map || !map.tiles || !Array.isArray(map.rooms)) return [];
    const start = worldToTile(startX, startY);
    if (tileAt(map, start.x, start.y) !== 1) return [];
    const visited = new Uint8Array(MAP_W * MAP_H);
    const queue = [idx(start.x, start.y)];
    visited[queue[0]] = 1;
    for (let head = 0; head < queue.length; head++) {
        const current = queue[head];
        const x = current % MAP_W;
        const y = Math.floor(current / MAP_W);
        const neighbors = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
        for (const [nx, ny] of neighbors) {
            if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
            const i = idx(nx, ny);
            if (visited[i] || map.tiles[i] !== 1) continue;
            visited[i] = 1;
            queue.push(i);
        }
    }
    return map.rooms.filter((room) => {
        const center = idx(room.cx, room.cy);
        return visited[center] === 1;
    });
}

/** 在房间内找一块可走空地；优先中心，其次四向偏移。 */
export function openPointInRoom(map, room, radius = 14) {
    if (!room) return null;
    const center = roomCenter(room);
    if (isWalkable(map, center.x, center.y, radius)) return center;
    const offsets = [
        [0, 0], [32, 0], [-32, 0], [0, 32], [0, -32],
        [64, 0], [-64, 0], [0, 64], [0, -64], [64, 64], [-64, 64], [64, -64], [-64, -64],
    ];
    for (const [dx, dy] of offsets) {
        const x = center.x + dx;
        const y = center.y + dy;
        if (isWalkable(map, x, y, radius)) return { x, y };
    }
    return null;
}
