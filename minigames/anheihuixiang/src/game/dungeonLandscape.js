/**
 * 自然风景包：视觉铺设与玩法地图解耦。
 *
 * map.tiles === 1 是唯一可行走真源；水面、岸线、树丛和岩石只负责表现，
 * 不会写入碰撞，也不会把地图边缘强行变成墙。
 *
 * 三套主题（暮林湖岸 / 秋林湿地 / 月影林泽）由通用 makeLandscapePack 生成，
 * 各自声明地表色调、水体深浅/岸线色、草皮层开关、装饰权重与火把模型，
 * 不再共用同一份蓝色湖水与绿色草地配置。
 */

/**
 * @typedef {Object} LandscapePack
 * @property {string} key
 * @property {string} name
 * @property {Array<{key:string,path:string,role:string}>} groundTextures
 * @property {Array<{key:string,path:string,role:string}>} waterTextures
 * @property {Array<{key:string,path:string,role:string}>} edgeTextures
 * @property {Array<{key:string,path:string,role:string}>} propTextures
 * @property {{kind:string,baseColor:string,glowColor:string,waterDeep:string,waterShallow:string,shoreFoam:string,opacity:number,flow:number}} blockedRenderer
 * @property {{enabled:boolean,atlasPath:string,tilePaths:string[],tint:string,density:number}} grass
 * @property {Array<{key:string,model:string,weight:number}>} decorModels
 * @property {Array<{key:string,model:string,weight:number}>} shoreDecorModels
 * @property {number} decorDensity
 * @property {number} shoreDensity
 * @property {Array<{key:string,model:string,metal:string,flame:string}>} torchModels
 * @property {{land:string,variation:string,path:string,shore:string,leaf:string,bark:string}} tint
 * @property {Object<string,string>} palette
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
    bark_crypt: 'public/terrain/prop/bark-crypt.webp',
    bark_ember: 'public/terrain/prop/bark-ember.webp',
    bark_abyss: 'public/terrain/prop/bark-abyss.webp',
});

/** 树冠轮廓图集（透明底 billboard 变体），供后续树/灌木精灵冠层取用。 */
const CANOPY_PROP = Object.freeze([
    { key: 'canopy_1', path: 'public/terrain/prop/canopy-1.webp', role: '树冠轮廓变体 1' },
    { key: 'canopy_2', path: 'public/terrain/prop/canopy-2.webp', role: '树冠轮廓变体 2' },
    { key: 'canopy_3', path: 'public/terrain/prop/canopy-3.webp', role: '树冠轮廓变体 3' },
    { key: 'canopy_4', path: 'public/terrain/prop/canopy-4.webp', role: '树冠轮廓变体 4' },
    { key: 'canopy_5', path: 'public/terrain/prop/canopy-5.webp', role: '树冠轮廓变体 5' },
    { key: 'canopy_6', path: 'public/terrain/prop/canopy-6.webp', role: '树冠轮廓变体 6' },
]);

const BARK_BY_THEME = Object.freeze({
    crypt: 'bark_crypt',
    ember: 'bark_ember',
    abyss: 'bark_abyss',
});

function texture(key) { return TEXTURE_PATHS[key] || ''; }

// 各主题独立地表底图 + 32 格草皮 atlas（2048×1024，8 列 × 4 行，每格 256×256）。
// 素材由子游戏本地纹理加工而来（无缝修补、主题调色）；不再共用同一套 WC3 绿色草皮。
const THEME_TERRAIN = Object.freeze({
    crypt: Object.freeze({
        ground: 'public/terrain/themes/crypt/ground_base.webp',
        grassAtlas: 'public/terrain/themes/crypt/grass_atlas.webp',
    }),
    ember: Object.freeze({
        ground: 'public/terrain/themes/ember/ground_base.webp',
        grassAtlas: 'public/terrain/themes/ember/grass_atlas.webp',
    }),
    abyss: Object.freeze({
        ground: 'public/terrain/themes/abyss/ground_base.webp',
        grassAtlas: 'public/terrain/themes/abyss/grass_atlas.webp',
    }),
});

/** 主题地面贴图槽位：0 底色 / 1 变体 / 2 通行地面（自然地形主材质使用 [2]）。 */
function themeGroundTextures(key) {
    const path = THEME_TERRAIN[key]?.ground || texture('forest_dirt_path');
    return Object.freeze([
        Object.freeze({ key: 'ground_base', path, role: '主题地面底色/石板' }),
        Object.freeze({ key: 'ground_variation', path, role: '主题地面变体' }),
        Object.freeze({ key: 'ground_path', path, role: '主题通行地面' }),
    ]);
}

const WATER_TEXTURES = Object.freeze([
    { key: 'water_shallow', path: texture('lake_shallow'), role: '浅滩水面' },
    { key: 'water_deep', path: texture('lake_deep'), role: '深水水面' },
]);

const EDGE_TEXTURES = Object.freeze([{ key: 'shore_edge', path: texture('forest_dirt_edge'), role: '岸线过渡' }]);

function propTexturesFor(themeKey) {
    const barkKey = BARK_BY_THEME[themeKey] || 'forest_bark';
    return Object.freeze([
        Object.freeze({ key: 'prop_bark', path: texture(barkKey), role: '树皮' }),
        Object.freeze({ key: 'prop_leaf', path: texture('forest_leaf_litter'), role: '叶冠/落叶' }),
    ]);
}

/** 装饰权重表：model 名对应 renderer3d 的装饰工厂；同主题内按权重分摊出现概率。 */
const DEFAULT_DECOR = Object.freeze([
    { model: 'tree', weight: 5 },
    { model: 'bush', weight: 3 },
    { model: 'rock', weight: 2 },
    { model: 'firefly', weight: 1 },
]);

function decorList(key, defs) {
    return Object.freeze(defs.map(([model, weight], index) =>
        Object.freeze({ key: `${key}_${model}_${index}`, model, weight })));
}

/** 通用风景包：所有可调项都由主题定义给出，保持旧字段对外兼容。 */
function makeLandscapePack(def) {
    const p = def.palette;
    const terrain = THEME_TERRAIN[def.key] || {};
    const grassAtlasPath = def.grass?.atlasPath || terrain.grassAtlas || '';
    return Object.freeze({
        key: def.key,
        name: def.name,
        groundTextures: def.groundTextures || themeGroundTextures(def.key),
        grassAtlasPath,
        grassTilePaths: def.grass?.tilePaths || Object.freeze([]),
        grass: Object.freeze({
            enabled: def.grass?.enabled !== false,
            atlasPath: grassAtlasPath,
            tilePaths: def.grass?.tilePaths || Object.freeze([]),
            tint: def.grass?.tint || '#ffffff',
            density: Number.isFinite(def.grass?.density) ? def.grass.density : 1,
        }),
        waterTextures: def.waterTextures || WATER_TEXTURES,
        edgeTextures: EDGE_TEXTURES,
        propTextures: def.propTextures || propTexturesFor(def.key),
        blockedRenderer: Object.freeze({
            kind: def.water?.kind || 'lake',
            baseColor: def.water?.deep || p.waterDeep,
            glowColor: p.glow,
            waterDeep: def.water?.deep || p.waterDeep,
            waterShallow: def.water?.shallow || p.waterShallow,
            shoreFoam: def.water?.foam || p.foam,
            opacity: 0.98,
            flow: 0.000012,
        }),
        decorModels: decorList(def.key, def.decor || [['tree', 5], ['bush', 3], ['rock', 2], ['firefly', 1]]),
        shoreDecorModels: decorList(def.key, (def.shoreDecor || []).map((item) => [item, 1])),
        decorDensity: Number.isFinite(def.decorDensity) ? def.decorDensity : 0.2,
        shoreDensity: Number.isFinite(def.shoreDensity) ? def.shoreDensity : 0.55,
        torchModels: Object.freeze((def.torches || []).map((torch) => Object.freeze({ ...torch }))),
        particles: Object.freeze((def.particles || []).map((particle) => Object.freeze({ ...particle }))),
        tint: Object.freeze({
            land: def.tint?.land || '#ffffff',
            variation: def.tint?.variation || '#ffffff',
            path: def.tint?.path || '#ffffff',
            shore: def.tint?.shore || '#ffffff',
            leaf: def.tint?.leaf || '#ffffff',
            bark: def.tint?.bark || '#ffffff',
            rock: def.tint?.rock || '#ffffff',
        }),
        palette: Object.freeze({ ...p }),
    });
}

export { CANOPY_PROP };

export const LANDSCAPE_PACKS = Object.freeze({
    // 暮林湖岸：柔绿草地 + 青绿湖岸，保留现状基准并统一调色。
    crypt: makeLandscapePack({
        key: 'crypt',
        name: '暮林湖岸',
        palette: {
            fog: '#101a16', land: '#536f45', landAlt: '#6f8b50', dirt: '#8a6a45', shore: '#b0a070',
            waterDeep: '#1c4f58', waterShallow: '#4f8f86', foam: '#e8f0d8', water: '#1c4f58',
            leaf: '#477247', leafAlt: '#6f9a4e', bark: '#765334', rock: '#68736c',
            glow: '#83c7bb', particle: '#d9ffb0', torch: '#ffd58a', blood: '#421a1a',
            wallTop: '#3c5a40', wallSide: '#243a2c',
        },
        grass: { enabled: true, tint: '#ffffff', density: 1 },
        tint: { land: '#f4f0e4', variation: '#ffffff', path: '#f4f0e4', shore: '#f0f0e0', leaf: '#ffffff', bark: '#ffffff', rock: '#ffffff' },
        water: { kind: 'lake', deep: '#1c4f58', shallow: '#4f8f86', foam: '#e8f0d8' },
        decor: [['tree', 5], ['bush', 3], ['rock', 2], ['firefly', 1], ['log', 1]],
        shoreDecor: ['reed'],
        decorDensity: 0.2,
        torches: [{ key: 'crypt_torch', model: 'torch', metal: '#496c58', flame: '#ffd58a' }],
        particles: [{ key: 'crypt_firefly', color: '#d9ffb0', kind: 'firefly' }],
    }),
    // 秋林湿地：降低饱和度与明度对比的暮秋配色（暗赭枫冠 + 灰绿沼泽水 + 枯草），久看不刺眼。
    ember: makeLandscapePack({
        key: 'ember',
        name: '秋林湿地',
        palette: {
            fog: '#141613', land: '#5f5540', landAlt: '#75684a', dirt: '#6f6049', shore: '#8f846b',
            waterDeep: '#2b342e', waterShallow: '#4b5848', foam: '#aaa78d', water: '#2b342e',
            leaf: '#8d5738', leafAlt: '#a97a4d', leafEmissive: 0.05, bark: '#4b3c2f', rock: '#6b655c',
            glow: '#b6a984', particle: '#c39a68', torch: '#d9a66b', blood: '#451d16',
            wallTop: '#52463a', wallSide: '#2b261f',
        },
        grass: { enabled: true, tint: '#dfd8ca', density: 0.72 },
        tint: { land: '#e4e0d6', variation: '#e1ded4', path: '#dedace', shore: '#d6cfbd', leaf: '#e9e0d4', bark: '#d4cabb', rock: '#dcd6cc' },
        water: { kind: 'marsh', deep: '#2b342e', shallow: '#4b5848', foam: '#aaa78d' },
        decor: [['maple', 6], ['dead_tree', 2], ['bush', 1], ['rock', 1], ['log', 1], ['ember_mote', 2]],
        shoreDecor: ['reed'],
        decorDensity: 0.2,
        torches: [{ key: 'ember_brazier', model: 'brazier', metal: '#4a3a2c', flame: '#d9a66b' }],
        particles: [{ key: 'ember_mote', color: '#c39a68', kind: 'ember' }],
    }),
    // 月影林泽：冷靛苔地 + 靛紫深潭，关闭绿色草皮层，改枯树/发光蘑菇/魂火。
    abyss: makeLandscapePack({
        key: 'abyss',
        name: '月影林泽',
        palette: {
            fog: '#0a1020', land: '#27324a', landAlt: '#33445e', dirt: '#3c3a52', shore: '#8a90b8',
            waterDeep: '#241a44', waterShallow: '#4a3a80', foam: '#d8e0ff', water: '#241a44',
            leaf: '#3f5f8a', leafAlt: '#5a7fb8', bark: '#2e2f40', rock: '#5a6278',
            glow: '#a8c8ff', particle: '#9ad0ff', torch: '#bfe0ff', blood: '#34144a',
            wallTop: '#3a4468', wallSide: '#161c34',
        },
        grass: { enabled: true, tint: '#7e8fd6', density: 0.55 },
        tint: { land: '#ffffff', variation: '#e8eeff', path: '#ffffff', shore: '#c8d4ff', leaf: '#b8c8ff', bark: '#9aa0c0', rock: '#b0b8d8' },
        water: { kind: 'moon_bog', deep: '#241a44', shallow: '#4a3a80', foam: '#d8e0ff' },
        decor: [['dead_tree', 5], ['mushroom', 3], ['rock', 2], ['wisp', 2], ['log', 1]],
        shoreDecor: ['lily'],
        decorDensity: 0.2,
        shoreDensity: 0.18,
        torches: [{ key: 'abyss_lantern', model: 'lantern', metal: '#3a4058', flame: '#bfe0ff' }],
        particles: [{ key: 'abyss_wisp', color: '#9ad0ff', kind: 'wisp' }],
    }),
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

/** 在给定装饰权重表里按 hash 值挑一个模型；n 超出密度返回空。 */
function pickDecorModel(list, n, density) {
    if (!Array.isArray(list) || !list.length) return '';
    const limit = Math.max(0, Math.min(1, Number(density) || 0));
    if (limit <= 0 || n >= limit) return '';
    const total = list.reduce((sum, entry) => sum + Math.max(0, Number(entry.weight) || 0), 0);
    if (total <= 0) return '';
    let roll = (n / limit) * total;
    for (const entry of list) {
        roll -= Math.max(0, Number(entry.weight) || 0);
        if (roll <= 0) return entry.model;
    }
    return list[list.length - 1].model;
}

/**
 * 装饰类型：陆地按装饰权重表抽取；水岸带从 shoreDecorModels 抽查芦苇/睡莲。
 * pack 缺省时回退旧版四类（tree/bush/rock/firefly），保持旧调用兼容。
 */
export function decorKindForTile(map, tx, ty, hash, pack = null) {
    if (!landAt(map, tx, ty)) return '';
    const n = hash(tx * 7 + 41, ty * 11 + 13);
    if (shoreBandForTile(map, tx, ty) > 0) {
        const shoreList = pack?.shoreDecorModels;
        if (!Array.isArray(shoreList) || !shoreList.length) return '';
        const shoreN = hash(tx * 5 + 17, ty * 13 + 29);
        const shoreDensity = Number.isFinite(pack?.shoreDensity) ? pack.shoreDensity : 0.55;
        return pickDecorModel(shoreList, shoreN, shoreDensity);
    }
    const list = pack?.decorModels?.length ? pack.decorModels : DEFAULT_DECOR;
    const density = Number.isFinite(pack?.decorDensity) ? pack.decorDensity : 0.195;
    return pickDecorModel(list, n, density);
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
