/**
 * 自然风景包：视觉铺设与玩法地图解耦。
 *
 * map.tiles === 1 是唯一可行走真源；水面、岸线、树丛和岩石只负责表现，
 * 不会写入碰撞，也不会把地图边缘强行变成墙。
 */

/**
 * @typedef {Object} LandscapePack
 * @property {string} key
 * @property {string} name
 * @property {Array<{key:string,path:string,role:string}>} groundTextures
 * @property {Array<{key:string,path:string,role:string}>} waterTextures
 * @property {Array<{key:string,path:string,role:string}>} edgeTextures
 * @property {Array<{key:string,path:string,role:string}>} propTextures
 * @property {{kind:'lake'|'marsh',baseColor:string,glowColor:string,opacity:number,flow:number}} blockedRenderer
 * @property {Array<{key:string,model:'tree'|'rock'|'bush'|'firefly',weight:number}>} decorModels
 */

const TEXTURE_PATHS = Object.freeze({
    forest_grass: 'public/images/character/generated_20261116_011901_6fddcc.webp',
    forest_grass_variation: 'public/images/character/generated_20261116_011901_877af2.webp',
    forest_dirt_path: 'public/images/character/generated_20261116_012002_63819b.webp',
    forest_dirt_edge: 'public/images/character/generated_20261116_012002_63819b.webp',
    lake_shallow: 'public/images/character/generated_20261116_012005_d4e877.webp',
    lake_deep: 'public/images/character/generated_20261116_012022_9d7806.webp',
    forest_bark: 'public/images/character/generated_20261116_012109_761f7e.webp',
    forest_leaf_litter: 'public/images/character/generated_20261116_012122_2d925e.webp',
});

function texture(key) { return TEXTURE_PATHS[key] || ''; }

const GRASS_TILE_PATHS = Object.freeze(Array.from({ length: 32 }, (_, index) =>
    `public/terrain/wc3grass/wc3_atlas/tiles/grass_${String(index).padStart(2, '0')}.png`,
));

const FOREST_TEXTURES = Object.freeze({
    ground: Object.freeze([
        { key: 'forest_grass', path: texture('forest_grass'), role: '柔软草地' },
        { key: 'forest_grass_variation', path: texture('forest_grass_variation'), role: '苔藓落叶草地' },
        { key: 'forest_dirt_path', path: texture('forest_dirt_path'), role: '压实泥土路' },
    ]),
    water: Object.freeze([
        { key: 'lake_shallow', path: texture('lake_shallow'), role: '浅滩水面' },
        { key: 'lake_deep', path: texture('lake_deep'), role: '深湖水面' },
    ]),
    edge: Object.freeze([{ key: 'forest_dirt_edge', path: texture('forest_dirt_edge'), role: '湿润岸线' }]),
    props: Object.freeze([
        { key: 'forest_bark', path: texture('forest_bark'), role: '树皮' },
        { key: 'forest_leaf_litter', path: texture('forest_leaf_litter'), role: '落叶苔藓' },
    ]),
});

function makeForestPack(key, name, fog, water, glow) {
    return Object.freeze({
        key,
        name,
        groundTextures: FOREST_TEXTURES.ground,
        grassTilePaths: GRASS_TILE_PATHS,
        waterTextures: FOREST_TEXTURES.water,
        edgeTextures: FOREST_TEXTURES.edge,
        propTextures: FOREST_TEXTURES.props,
        blockedRenderer: Object.freeze({ kind: 'lake', baseColor: water, glowColor: glow, opacity: 0.98, flow: 0.000012 }),
        decorModels: Object.freeze([
            { key: `${key}_tree_cluster`, model: 'tree', weight: 5 },
            { key: `${key}_bush_group`, model: 'bush', weight: 3 },
            { key: `${key}_moss_rock`, model: 'rock', weight: 2 },
            { key: `${key}_fireflies`, model: 'firefly', weight: 1 },
        ]),
        palette: Object.freeze({ fog, land: '#536f45', landAlt: '#6f8b50', dirt: '#8a6a45', shore: '#b0a070', water, glow }),
    });
}

export const LANDSCAPE_PACKS = Object.freeze({
    crypt: makeForestPack('forest_lake', '暮林湖岸', '#101a16', '#275d65', '#83c7bb'),
    ember: makeForestPack('forest_autumn', '秋林湿地', '#1c1712', '#4f624f', '#d5b56b'),
    abyss: makeForestPack('forest_moon', '月影林泽', '#0b1220', '#274e70', '#83b8e8'),
});

export function landscapePackForTheme(themeOrKey) {
    const key = typeof themeOrKey === 'string' ? themeOrKey : themeOrKey?.key;
    return LANDSCAPE_PACKS[key] || LANDSCAPE_PACKS.crypt;
}

export function landscapePackForDepth(depth) {
    if (depth <= 2) return LANDSCAPE_PACKS.crypt;
    if (depth <= 4) return LANDSCAPE_PACKS.ember;
    return LANDSCAPE_PACKS.abyss;
}

function landAt(map, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
    return map.tiles[ty * map.width + tx] === 1;
}

/** 湖岸带：只用于材质/装饰，不改变 map.tiles。 */
export function shoreBandForTile(map, tx, ty) {
    if (!landAt(map, tx, ty)) return 0;
    let water = 0;
    if (!landAt(map, tx - 1, ty)) water++;
    if (!landAt(map, tx + 1, ty)) water++;
    if (!landAt(map, tx, ty - 1)) water++;
    if (!landAt(map, tx, ty + 1)) water++;
    return water;
}

/** 四角权重混合，渲染器可把返回值作为地表材质权重。 */
export function groundBlendForTile(map, tx, ty, hash) {
    const corners = [hash(tx, ty), hash(tx + 1, ty), hash(tx, ty + 1), hash(tx + 1, ty + 1)];
    const average = corners.reduce((sum, value) => sum + value, 0) / 4;
    const cardinal = [landAt(map, tx - 1, ty), landAt(map, tx + 1, ty), landAt(map, tx, ty - 1), landAt(map, tx, ty + 1)];
    const landNeighbors = cardinal.filter(Boolean).length;
    const straightPath = (cardinal[0] && cardinal[1] && !cardinal[2] && !cardinal[3])
        || (cardinal[2] && cardinal[3] && !cardinal[0] && !cardinal[1]);
    const shore = shoreBandForTile(map, tx, ty);
    const variation = Math.max(0, Math.min(1, average * 0.7 + hash(tx * 3 + 17, ty * 5 + 29) * 0.3));
    const dirt = Math.max(0, Math.min(1, (straightPath ? 0.7 : landNeighbors <= 2 ? 0.42 : 0.14) + shore * 0.04));
    const shoreWeight = Math.max(0, Math.min(1, shore * 0.2));
    const grass = Math.max(0, 1 - dirt - shoreWeight);
    return { grass, variation: grass * variation, dirt, shore: shoreWeight };
}

export function decorKindForTile(map, tx, ty, hash) {
    if (!landAt(map, tx, ty) || shoreBandForTile(map, tx, ty) > 0) return '';
    const n = hash(tx * 7 + 41, ty * 11 + 13);
    if (n < 0.065) return 'tree';
    if (n < 0.13) return 'bush';
    if (n < 0.17) return 'rock';
    if (n < 0.195) return 'firefly';
    return '';
}

export function waterDepthForTile(map, tx, ty, hash) {
    if (landAt(map, tx, ty)) return 0;
    const nearLand = landAt(map, tx - 1, ty) || landAt(map, tx + 1, ty)
        || landAt(map, tx, ty - 1) || landAt(map, tx, ty + 1);
    return nearLand || hash(tx + 31, ty + 19) < 0.12 ? 0.35 : 1;
}

// 旧渲染回退仍会调用这两个纯视觉辅助，保持已有项目版本兼容。
export function floorTextureIndex(map, tx, ty, pack, hash) {
    const blend = groundBlendForTile(map, tx, ty, hash);
    return pack?.groundTextures?.length > 1 && blend.variation > 0.28 ? 1 : 0;
}

export function mergeWallRuns(wallTiles) {
    const byKey = new Map(wallTiles.map((tile) => [`${tile.tx}:${tile.ty}`, tile]));
    const used = new Set();
    const segments = [];
    const has = (tx, ty) => byKey.has(`${tx}:${ty}`);
    for (const tile of wallTiles) {
        const key = `${tile.tx}:${tile.ty}`;
        if (used.has(key)) continue;
        const horizontal = (has(tile.tx - 1, tile.ty) || has(tile.tx + 1, tile.ty))
            && !(has(tile.tx, tile.ty - 1) || has(tile.tx, tile.ty + 1));
        const dx = horizontal ? 1 : 0;
        const dy = horizontal ? 0 : 1;
        let length = 1;
        while (has(tile.tx + dx * length, tile.ty + dy * length)
            && !used.has(`${tile.tx + dx * length}:${tile.ty + dy * length}`)) length++;
        const cells = [];
        for (let i = 0; i < length; i++) {
            const tx = tile.tx + dx * i;
            const ty = tile.ty + dy * i;
            used.add(`${tx}:${ty}`);
            cells.push([tx, ty]);
        }
        segments.push({ ...tile, length, horizontal, model: length >= 6 ? 'arch' : length >= 4 ? 'buttress' : 'run', cells });
    }
    return segments;
}
