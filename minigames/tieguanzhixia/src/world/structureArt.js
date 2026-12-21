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
};

const images = {};
let started = false;

export function ensureStructureArt() {
    if (started || typeof document === 'undefined' || typeof Image === 'undefined') return;
    started = true;
    Object.keys(STRUCTURE_ART).forEach(key => {
        const image = new Image();
        image.onload = () => { try { if (image.naturalWidth > 0 && image.naturalHeight > 0) images[key] = image; } catch (_) { /* 图不可用时保留程序化造型 */ } };
        image.onerror = () => { };
        image.src = manifestPathToUrl(STRUCTURE_ART[key], { cacheBust: true });
    });
}

// 建筑状态决定用哪张图：矿点按归属分亮/暗两版，其余建筑按种类取图。
export function structureArtKey(structure) {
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
    return STRUCTURE_ART[structure.kind] ? structure.kind : '';
}

export function structureSprite(structure) {
    const key = structureArtKey(structure);
    const image = key ? images[key] : null;
    if (!image) return null;
    const fit = FIT[key] || { width: 1.0, ground: 10 };
    const w = (structure.w || 200) * fit.width;
    return { image, w, h: w * (image.naturalHeight / image.naturalWidth), ground: fit.ground };
}

export function structureArtReady() {
    return Object.keys(STRUCTURE_ART).every(key => Boolean(images[key]));
}
