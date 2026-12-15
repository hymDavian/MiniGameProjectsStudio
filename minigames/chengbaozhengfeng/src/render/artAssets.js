/**
 * 正式美术资源映射与预加载。
 * - Canvas 渲染按 art key 取已加载的图片；资源未就绪时保留原程序化绘制。
 * - DOM 图标按 skillId / card.art 取 URL，未注册时回退到 emoji。
 */
import { getAsset } from "../utils/assetRegistry.js";
import { assetsReady } from "../utils/renderAsset.js";
import { loadSpriteAnimation } from "../utils/spriteAnimation.js";

export const UNIT_ART_IDS = {
    militia: "unit_militia",
    knight: "unit_knight",
    gryphon: "unit_gryphon",
    grunt: "unit_grunt",
    tauren: "unit_tauren",
    shaman: "unit_shaman",
    ghoul: "unit_ghoul",
    abomination: "unit_abomination",
    banshee: "unit_banshee",
    heroPaladin: "hero_paladin",
    heroRanger: "hero_ranger",
    heroChieftain: "hero_chieftain",
    heroSeer: "hero_seer",
    heroDeathknight: "hero_deathknight",
    heroBanshee: "hero_banshee",
    steamTank: "generated_20261214_045311_8a24d1",
    vampire: "generated_20261214_045417_e938f5",
    vampireSpawn: "generated_20261214_045442_8c9fcd",
    skeleton: "generated_20261214_045445_e47df1",
};

export const BUILDING_ART_IDS = {
    farm: "bld_farm",
    barracks: "bld_barracks",
    archerTower: "bld_archer_tower",
    knightHall: "bld_knight_hall",
    roost: "bld_roost",
    chapel: "bld_chapel",
    burrow: "bld_burrow",
    orcBarracks: "bld_orc_barracks",
    spearTower: "bld_spear_tower",
    taurenTotem: "bld_tauren_totem",
    shamanHut: "bld_shaman_hut",
    warDrum: "bld_war_drum",
    graveyard: "bld_graveyard",
    crypt: "bld_crypt",
    soulTower: "bld_soul_tower",
    abattoir: "bld_abattoir",
    bansheeSpire: "bld_banshee_spire",
    frostTower: "bld_frost_tower",
    workshop: "generated_20261214_045310_7fc134",
    vampireKeep: "generated_20261214_045311_76f1c5",
    witchTent: "bld_witch_tent",
};

/** 主基地城堡按种族取图；缺失时保留原有程序化城堡绘制。 */
export const CASTLE_ART_IDS = {
    human: "castle_human",
    orc: "castle_orc",
    undead: "castle_undead",
};

export const SKILL_ART_IDS = {
    paladin_whirl: "skill_paladin_whirl",
    paladin_heal: "skill_paladin_heal",
    paladin_rally: "skill_paladin_rally",
    ranger_volley: "skill_ranger_volley",
    ranger_trap: "skill_ranger_trap",
    ranger_focus: "skill_ranger_focus",
    chieftain_cleave: "skill_chieftain_cleave",
    chieftain_roar: "skill_chieftain_roar",
    chieftain_blood: "skill_chieftain_blood",
    seer_chain: "skill_seer_chain",
    seer_totem: "skill_seer_totem",
    seer_quake: "skill_seer_quake",
    dk_frost: "skill_dk_frost",
    dk_pact: "skill_dk_pact",
    dk_harvest: "skill_dk_harvest",
    banshee_wail: "skill_banshee_wail",
    banshee_drain: "skill_banshee_drain",
    banshee_curse: "skill_banshee_curse",
};

/** 兵种攻击图案：攻击发动时在角色前方显示的专属图案，按兵种 art 取图。 */
export const ATTACK_ART_IDS = {
    militia: "attack_militia",
    knight: "attack_knight",
    gryphon: "attack_gryphon",
    grunt: "attack_grunt",
    tauren: "attack_tauren",
    shaman: "attack_shaman",
    ghoul: "attack_ghoul",
    abomination: "attack_abomination",
    banshee: "attack_banshee",
};

/** 英雄专属攻击图案：按英雄 id 取图，与同兵种单位区分。 */
export const HERO_ATTACK_ART_IDS = {
    human_paladin: "attack_hero_paladin",
    human_ranger: "attack_hero_ranger",
    orc_chieftain: "attack_hero_chieftain",
    orc_seer: "attack_hero_seer",
    undead_deathknight: "attack_hero_dk",
    undead_banshee: "attack_hero_banshee",
};

/** 攻击动作形象：攻击瞬间替换单位待机形象的整身动作图，按兵种 art 取图。 */
export const ATTACK_ACTION_ART_IDS = {
    militia: "action_militia",
    knight: "action_knight",
    gryphon: "action_gryphon",
    grunt: "action_grunt",
    tauren: "action_tauren",
    shaman: "action_shaman",
    ghoul: "action_ghoul",
    abomination: "action_abomination",
    banshee: "action_banshee",
};

/** 英雄动作形象：按英雄专属 art 取图，攻击与施法各一张。 */
export const HERO_ACTION_ART_IDS = {
    heroPaladin: { attack: "hero_attack_paladin", cast: "hero_cast_paladin" },
    heroRanger: { attack: "hero_attack_ranger", cast: "hero_cast_ranger" },
    heroChieftain: { attack: "hero_attack_chieftain", cast: "hero_cast_chieftain" },
    heroSeer: { attack: "hero_attack_seer", cast: "hero_cast_seer" },
    heroDeathknight: { attack: "hero_attack_deathknight", cast: "hero_cast_deathknight" },
    heroBanshee: { attack: "hero_attack_banshee", cast: "hero_cast_banshee" },
};

/**
 * 单位序列帧动画生成任务已取消，不再预留 anim_* 资源 id。
 * 单位统一使用静态精灵 + 程序化分层动画；若以后重新启用序列帧，再在此登记动作 id。
 */
export const ANIMATION_IDS = {};

const imageCache = Object.create(null);
const boundsCache = Object.create(null);
const animationCache = Object.create(null);
let preloadStarted = false;
let boundsCanvas = null;
let boundsCtx = null;

function computeImageBounds(img) {
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) return null;
    if (!boundsCanvas) {
        boundsCanvas = document.createElement("canvas");
        boundsCtx = boundsCanvas.getContext("2d", { willReadFrequently: true });
    }
    if (!boundsCtx) return null;
    if (boundsCanvas.width !== width) boundsCanvas.width = width;
    if (boundsCanvas.height !== height) boundsCanvas.height = height;
    boundsCtx.clearRect(0, 0, width, height);
    boundsCtx.drawImage(img, 0, 0);
    const pixels = boundsCtx.getImageData(0, 0, width, height).data;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y += 1) {
        const row = y * width * 4;
        for (let x = 0; x < width; x += 1) {
            if (pixels[row + x * 4 + 3] > 48) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }
    if (maxX < minX || maxY < minY) return null;
    const x = Math.max(0, minX - 2);
    const y = Math.max(0, minY - 2);
    return {
        x: x,
        y: y,
        width: Math.min(width - 1, maxX + 2) - x + 1,
        height: Math.min(height - 1, maxY + 2) - y + 1,
    };
}

function assetIdFor(kind, key) {
    if (kind === "unit") return UNIT_ART_IDS[key] || "";
    if (kind === "building") return BUILDING_ART_IDS[key] || "";
    if (kind === "castle") return CASTLE_ART_IDS[key] || "";
    if (kind === "skill") return SKILL_ART_IDS[key] || "";
    if (kind === "attack") return ATTACK_ART_IDS[key] || "";
    if (kind === "heroAttack") return HERO_ATTACK_ART_IDS[key] || "";
    if (kind === "action") return ATTACK_ACTION_ART_IDS[key] || "";
    return "";
}

function loadImage(kind, key, asset) {
    if (!asset || asset.kind !== "image" || !asset.src) return;
    const img = new Image();
    img.decoding = "async";
    img.onload = function () {
        imageCache[kind + ":" + key] = img;
        try {
            const bounds = computeImageBounds(img);
            if (bounds) boundsCache[kind + ":" + key] = bounds;
        } catch (error) {
            /* 跨域或像素读取失败时保持整图绘制 */
        }
    };
    img.src = asset.src;
}

export function preloadArtAssets() {
    if (preloadStarted) return;
    preloadStarted = true;
    void assetsReady.then(function () {
        for (const key in UNIT_ART_IDS) {
            loadImage("unit", key, getAsset(UNIT_ART_IDS[key]));
        }
        for (const key in BUILDING_ART_IDS) {
            loadImage("building", key, getAsset(BUILDING_ART_IDS[key]));
        }
        for (const key in CASTLE_ART_IDS) {
            loadImage("castle", key, getAsset(CASTLE_ART_IDS[key]));
        }
        for (const key in SKILL_ART_IDS) {
            loadImage("skill", key, getAsset(SKILL_ART_IDS[key]));
        }
        for (const key in ATTACK_ART_IDS) {
            loadImage("attack", key, getAsset(ATTACK_ART_IDS[key]));
        }
        for (const key in HERO_ATTACK_ART_IDS) {
            loadImage("heroAttack", key, getAsset(HERO_ATTACK_ART_IDS[key]));
        }
        for (const key in ATTACK_ACTION_ART_IDS) {
            loadImage("action", key, getAsset(ATTACK_ACTION_ART_IDS[key]));
        }
        for (const key in HERO_ACTION_ART_IDS) {
            const actions = HERO_ACTION_ART_IDS[key];
            loadImage("heroAction", key, getAsset(actions.attack));
            loadImage("heroCast", key, getAsset(actions.cast));
        }
        for (const key in ANIMATION_IDS) {
            const entry = ANIMATION_IDS[key];
            const actions = typeof entry === "string" ? { idle: entry } : entry;
            for (const action in actions) {
                const assetId = actions[action];
                if (!assetId) continue;
                loadSpriteAnimation(assetId)
                    .then(function (animation) {
                        animationCache[key + ":" + action] = animation;
                        if (action === "idle") animationCache[key] = animation;
                    })
                    .catch(function () {
                        /* 资源未就绪时继续使用静态精灵或程序化绘制 */
                    });
            }
        }
    });
}

export function getArtImage(kind, key) {
    return imageCache[kind + ":" + key] || null;
}

export function getArtBounds(kind, key) {
    return boundsCache[kind + ":" + key] || null;
}

export function getArtAnimation(artKey, action) {
    const key = action || "idle";
    return animationCache[artKey + ":" + key] || animationCache[artKey + ":idle"] || animationCache[artKey] || null;
}

export function getArtUrl(kind, key) {
    const id = assetIdFor(kind, key);
    if (!id) return "";
    const asset = getAsset(id);
    return asset && asset.kind === "image" && asset.src ? asset.src : "";
}

export function getUnitArtUrl(artKey) {
    return getArtUrl("unit", artKey);
}

export function getBuildingArtUrl(artKey) {
    return getArtUrl("building", artKey);
}

export function getCastleArtUrl(raceId) {
    return getArtUrl("castle", raceId);
}

export function getSkillArtUrl(skillId) {
    return getArtUrl("skill", skillId);
}
