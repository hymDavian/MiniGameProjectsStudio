// 建筑美术：public/images/structures 下的透明底静态单图，按建筑种类登记。
// 图片未加载或加载失败时，绘制方继续用原来的程序化造型，不影响可玩性。
import { manifestPathToUrl } from '../ui/publicAsset.js';

const STRUCTURE_ART = {
    keep: 'public/images/structures/building_keep.webp',
    nest: 'public/images/structures/building_nest.webp',
    outpost: 'public/images/structures/building_outpost.webp',
    mine: 'public/images/structures/building_mine.webp',
    // 中立矿点没人占时的灰暗版本：同一张图的压暗去色版，避免用半透明遮罩压暗地形。
    mineLocked: 'public/images/structures/building_mine_locked.webp',
    tower: 'public/images/structures/building_tower.webp',
    barracks: 'public/images/structures/building_barracks.webp',
    house: 'public/images/structures/building_house.webp',
    dock: 'public/images/structures/building_dock.webp',
    farm: 'public/images/structures/building_farm.webp',
    pointTower: 'public/images/structures/building_point_tower.webp',
    pointBarracks: 'public/images/structures/building_point_barracks.webp',
    pointBarricade: 'public/images/structures/building_point_barricade.webp',
    // 中立点位：被我方拿下用亮色版，还在中立时用同一张图的灰暗版。
    ruins: 'public/images/structures/building_ruins.webp',
    ruinsLocked: 'public/images/structures/building_ruins_locked.webp',
    lumberCamp: 'public/images/structures/building_lumber_camp.webp',
    lumberCampLocked: 'public/images/structures/building_lumber_camp_locked.webp',
    pass: 'public/images/structures/building_pass.webp',
    passLocked: 'public/images/structures/building_pass_locked.webp',
    // 本轮新增聚落建筑：共享库没有专属原画时复用同风格既有建筑图，补齐建筑实体化缺口。
    stable: 'public/images/structures/building_lumber_camp.webp',
    forge: 'public/images/structures/building_forge.webp',
    banner: 'public/images/structures/building_banner.webp',
    wall: 'public/images/structures/building_point_barricade.webp',
    repairShop: 'public/images/structures/building_point_barracks.webp',
    taxOffice: 'public/images/structures/building_house.webp',
    granary: 'public/images/structures/building_granary.webp',
    market: 'public/images/structures/building_market.webp',
    marketLocked: 'public/images/structures/building_market.webp',
    mercenaryCamp: 'public/images/structures/building_merc_camp.webp',
    mercenaryCampLocked: 'public/images/structures/building_merc_camp.webp',
    spring: 'public/images/structures/building_spring.webp',
    'wild-clan:keep': 'public/images/structures/building_wild-clan_keep.webp',
    'wild-clan:barracks': 'public/images/structures/building_wild-clan_barracks.webp',
    'wild-clan:stable': 'public/images/structures/building_wild-clan_stable.webp',
    'wild-clan:abbey': 'public/images/structures/building_wild-clan_abbey.webp',
    'wild-clan:siegeWorkshop': 'public/images/structures/building_wild-clan_siegeWorkshop.webp',
    'wild-clan:granary': 'public/images/structures/building_wild-clan_granary.webp',
    'wild-clan:tower': 'public/images/structures/building_wild-clan_tower.webp',
    'wild-clan:wall': 'public/images/structures/building_wild-clan_wall.webp',
    'bone-legion:keep': 'public/images/structures/building_bone-legion_keep.webp',
    'bone-legion:barracks': 'public/images/structures/building_bone-legion_barracks.webp',
    'bone-legion:taxOffice': 'public/images/structures/building_bone-legion_taxOffice.webp',
    'bone-legion:abbey': 'public/images/structures/building_bone-legion_abbey.webp',
    'bone-legion:tower': 'public/images/structures/building_bone-legion_tower.webp',
    'bone-legion:granary': 'public/images/structures/building_bone-legion_granary.webp',
    'bone-legion:wall': 'public/images/structures/building_bone-legion_wall.webp',
    'wildwood:keep': 'public/images/structures/building_wildwood_keep.webp',
    'wildwood:barracks': 'public/images/structures/building_wildwood_barracks.webp',
    'wildwood:stable': 'public/images/structures/building_wildwood_stable.webp',
    'wildwood:abbey': 'public/images/structures/building_wildwood_abbey.webp',
    'wildwood:spring': 'public/images/structures/building_wildwood_spring.webp',
    'wildwood:tower': 'public/images/structures/building_wildwood_tower.webp',
    'wildwood:wall': 'public/images/structures/building_wildwood_wall.webp',
    'magma-empire:keep': 'public/images/structures/building_magma-empire_keep.webp',
    'magma-empire:barracks': 'public/images/structures/building_magma-empire_barracks.webp',
    'magma-empire:siegeWorkshop': 'public/images/structures/building_magma-empire_siegeWorkshop.webp',
    'magma-empire:pyromancerAcademy': 'public/images/structures/building_magma-empire_pyromancerAcademy.webp',
    'magma-empire:abbey': 'public/images/structures/building_magma-empire_abbey.webp',
    'magma-empire:tower': 'public/images/structures/building_magma-empire_tower.webp',
    'magma-empire:wall': 'public/images/structures/building_magma-empire_wall.webp',
};

// 摆放参数：宽度按建筑自身的 w 乘系数，底边落在锚点下方 ground 像素处，与原来的地面接触线一致。
const FIT = {
    keep: { width: 0.97, ground: 10 },
    nest: { width: 1.0, ground: 10 },
    outpost: { width: 1.0, ground: 10 },
    mine: { width: 1.0, ground: 8 },
    mineLocked: { width: 1.0, ground: 8 },
    tower: { width: 0.9, ground: 8 },
    barracks: { width: 1.0, ground: 8 },
    house: { width: 1.0, ground: 8 },
    dock: { width: 1.15, ground: 8 },
    farm: { width: 1.1, ground: 6 },
    pointTower: { width: 0.95, ground: 8 },
    pointBarracks: { width: 1.05, ground: 8 },
    pointBarricade: { width: 1.05, ground: 8 },
    ruins: { width: 1.05, ground: 8 },
    ruinsLocked: { width: 1.05, ground: 8 },
    lumberCamp: { width: 1.05, ground: 8 },
    lumberCampLocked: { width: 1.05, ground: 8 },
    pass: { width: 1.05, ground: 8 },
    passLocked: { width: 1.05, ground: 8 },
    stable: { width: 1.0, ground: 8 },
    forge: { width: 1.1, ground: 18 },
    banner: { width: 1.35, ground: 12 },
    wall: { width: 1.05, ground: 8 },
    repairShop: { width: 1.0, ground: 8 },
    taxOffice: { width: 1.0, ground: 8 },
    granary: { width: 1.05, ground: 24 },
    market: { width: 1.05, ground: 18 },
    marketLocked: { width: 1.05, ground: 18 },
    mercenaryCamp: { width: 1.05, ground: 22 },
    mercenaryCampLocked: { width: 1.05, ground: 22 },
    spring: { width: 1.0, ground: 16 },
    siegeWorkshop: { width: 1.05, ground: 8 },
    abbey: { width: 1.0, ground: 8 },
    pyromancerAcademy: { width: 1.0, ground: 8 },
};

const images = {};
const shadowImages = {};
let started = false;

// 建筑纯黑轮廓阴影底片：与建筑图同名同目录的 .shadow.png，离线由 scripts/gen-structure-shadows.mjs 生成。
function shadowPathFor(srcPath) {
    const name = srcPath.slice(0, srcPath.lastIndexOf('.'));
    return name + '.shadow.png';
}

export function ensureStructureArt() {
    if (started || typeof document === 'undefined' || typeof Image === 'undefined') return;
    started = true;
    Object.keys(STRUCTURE_ART).forEach(key => {
        const image = new Image();
        image.onload = () => { try { if (image.naturalWidth > 0 && image.naturalHeight > 0) images[key] = image; } catch (_) { /* 图不可用时保留程序化造型 */ } };
        image.onerror = () => { };
        image.src = manifestPathToUrl(STRUCTURE_ART[key], { cacheBust: true });
        // 阴影底片按同目录登记；加载失败时回退运行时剪影，不阻塞建筑本体。
        const shadow = new Image();
        shadow.onload = () => { try { if (shadow.naturalWidth > 0) shadowImages[key] = shadow; } catch (_) { } };
        shadow.onerror = () => { };
        shadow.src = manifestPathToUrl(shadowPathFor(STRUCTURE_ART[key]), { cacheBust: true });
    });
}

// 建筑状态决定用哪张图：矿点按归属分亮/暗两版，其余建筑按种类取图。
export function structureArtKey(structure, factionId) {
    if (!structure) return '';
    if (structure.kind === 'mine' || structure.kind === 'homeMine') {
        return structure.kind === 'homeMine' || structure.team === 'player' ? 'mine' : 'mineLocked';
    }
    // 遗迹、林场、关隘开局中立：没人占时压成灰暗版，被我方拿下后换成亮色版。
    if (structure.kind === 'ruins' || structure.kind === 'lumberCamp' || structure.kind === 'pass') {
        return structure.team === 'player' ? structure.kind : structure.kind + 'Locked';
    }
    // 随机战场商路上的落石路障：直接复用分点拒马那张图，不必另做一张。
    if (structure.kind === 'barricade') return 'pointBarricade';
    // 中立商店/雇佣兵营地未占领时按既有 locked 口径去色压暗。
    if (structure.kind === 'market' || structure.kind === 'mercenaryCamp') {
        return structure.team === 'player' ? structure.kind : structure.kind + 'Locked';
    }
    const base = STRUCTURE_ART[structure.kind] ? structure.kind : '';
    const faction = factionId ? String(factionId) : '';
    if (!faction || faction === 'iron-crown') return base;
    const playerOwned = structure.team === 'player';
    const wildwoodSpring = faction === 'wildwood' && structure.kind === 'spring' && structure.team !== 'enemy';
    if (playerOwned || wildwoodSpring) {
        const key = faction + ':' + structure.kind;
        if (STRUCTURE_ART[key]) return key;
    }
    return base;
}

const dimmedCache = {};
function dimmedSprite(key, image) {
    if (dimmedCache[key]) return dimmedCache[key];
    if (typeof document === 'undefined') return null;
    try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth || image.width || 1;
        canvas.height = image.naturalHeight || image.height || 1;
        const g = canvas.getContext('2d');
        if (!g) return null;
        if ('filter' in g) g.filter = 'grayscale(.7) brightness(.78)';
        g.drawImage(image, 0, 0, canvas.width, canvas.height);
        if ('filter' in g) g.filter = 'none';
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = 'rgba(14,24,28,.18)';
        g.fillRect(0, 0, canvas.width, canvas.height);
        dimmedCache[key] = canvas;
        return canvas;
    } catch (_) {
        return null;
    }
}

export function structureSprite(structure, factionId) {
    const key = structureArtKey(structure, factionId);
    const image = key ? images[key] : null;
    if (!image) return null;
    const drawImage = key === 'marketLocked' || key === 'mercenaryCampLocked' ? dimmedSprite(key, image) : image;
    if (!drawImage) return null;
    const kind = structure && structure.kind;
    const fit = FIT[key] || FIT[kind] || { width: 1.0, ground: 10 };
    const w = (structure.w || 200) * fit.width;
    const naturalWidth = drawImage.naturalWidth || drawImage.width || 1;
    const naturalHeight = drawImage.naturalHeight || drawImage.height || 1;
    return { image: drawImage, shadow: shadowImages[key] || null, w, h: w * (naturalHeight / naturalWidth), ground: fit.ground };
}

export function structureArtReady() {
    return Object.keys(STRUCTURE_ART).every(key => Boolean(images[key]));
}
