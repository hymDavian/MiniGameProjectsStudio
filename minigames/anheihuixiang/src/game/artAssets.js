/**
 * 暗黑回响 · 正式美术资源映射
 *
 * 所有图片都在 public/images/character 下，用 key 统一映射，避免在 UI/渲染层散落路径。
 * 图片按需异步加载；未加载完成时调用方回退到原有程序化字形，不会阻塞玩法。
 */

import { publicAsset } from '../ui/publicAsset.js';
import { RUNE_INDEX, BASE_BY_KEY } from './data/items.js';
import {
    failLoadingTask, finishLoadingTask, isLoadingBlocking, startLoadingTask, subscribeLoading,
} from './loading.js';

export const ART = {
    /* 主视觉 */
    key_art_main: 'public/images/bg/generated_20261113_234731_21d347.webp',
    key_icon_rune: 'public/images/icon/generated_20261113_234731_8f86cc.webp',

    /* 四职业：选人立绘、头像、游戏内形象 */
    hero_portrait_sorceress: 'public/images/character/generated_20261114_022608_28dff5.webp',
    hero_portrait_paladin: 'public/images/character/generated_20261114_022608_e4f249.webp',
    hero_portrait_berserker: 'public/images/character/generated_20261114_022608_42384a.webp',
    hero_portrait_druid: 'public/images/character/generated_20261114_022726_d79941.webp',
    hero_avatar_sorceress: 'public/images/character/generated_20261114_023515_aa6584.webp',
    hero_avatar_paladin: 'public/images/character/generated_20261114_022732_854cd4.webp',
    hero_avatar_berserker: 'public/images/character/generated_20261114_023029_3db097.webp',
    hero_avatar_druid: 'public/images/character/generated_20261114_023029_abc7fb.webp',
    hero_figure_sorceress: 'public/images/character/generated_20261114_023515_ad6b14.webp',
    hero_figure_paladin: 'public/images/character/generated_20261114_023515_881743.webp',
    hero_figure_berserker: 'public/images/character/generated_20261114_023638_b8b96c.webp',
    hero_figure_druid: 'public/images/character/generated_20261114_023330_bc015b.webp',

    /* 16 个职业技能 */
    skill_sorceress_fireball: 'public/images/character/generated_20261114_023048_46245c.webp',
    skill_sorceress_frost_nova: 'public/images/character/generated_20261114_023048_2e0dad.webp',
    skill_sorceress_chain_lightning: 'public/images/character/generated_20261114_023048_44fc87.webp',
    skill_sorceress_teleport: 'public/images/character/generated_20261114_023628_481cd0.webp',
    skill_paladin_holy_bolt: 'public/images/character/generated_20261114_023200_5947ab.webp',
    skill_paladin_aura: 'public/images/character/generated_20261114_023206_d0e0b6.webp',
    skill_paladin_charge: 'public/images/character/generated_20261114_023628_f5f5fd.webp',
    skill_paladin_holy_shield: 'public/images/character/generated_20261114_023331_caf2d6.webp',
    skill_berserker_frenzy: 'public/images/character/generated_20261114_023052_1064c0.webp',
    skill_berserker_whirlwind: 'public/images/character/generated_20261114_023052_01b16a.webp',
    skill_berserker_battle_cry: 'public/images/character/generated_20261114_023052_eed13c.webp',
    skill_berserker_bloodlust: 'public/images/character/generated_20261114_023628_78409a.webp',
    skill_druid_summon_wolves: 'public/images/character/generated_20261114_023742_f610aa.webp',
    skill_druid_lava_burst: 'public/images/character/generated_20261114_023742_3d375a.webp',
    skill_druid_thorn_bind: 'public/images/character/generated_20261114_023750_4765e2.webp',
    skill_druid_oak_sage: 'public/images/character/generated_20261114_023330_66fcde.webp',

    /* 品质底图框 */
    quality_frame_normal: 'public/images/character/generated_20261114_023056_0131b4.webp',
    quality_frame_superior: 'public/images/character/generated_20261114_023056_3f6343.webp',
    quality_frame_magic: 'public/images/character/generated_20261114_023056_b99122.webp',
    quality_frame_rare: 'public/images/character/generated_20261114_023621_02025b.webp',
    quality_frame_set: 'public/images/character/generated_20261114_023621_2dd759.webp',
    quality_frame_unique: 'public/images/character/generated_20261114_023621_6945f3.webp',

    /* 33 枚符文 */
    rune_01_el: 'public/images/character/generated_20261114_023106_47fc3f.webp',
    rune_02_eld: 'public/images/character/generated_20261114_023106_6e9312.webp',
    rune_03_tir: 'public/images/character/generated_20261114_023106_d3210d.webp',
    rune_04_nef: 'public/images/character/generated_20261114_024014_a71875.webp',
    rune_05_eth: 'public/images/character/generated_20261114_024014_b8489c.webp',
    rune_06_ith: 'public/images/character/generated_20261114_023222_f6b30e.webp',
    rune_07_tal: 'public/images/character/generated_20261114_024014_d331ed.webp',
    rune_08_ral: 'public/images/character/generated_20261114_024118_3f665a.webp',
    rune_09_ort: 'public/images/character/generated_20261114_023331_465677.webp',
    rune_10_thul: 'public/images/character/generated_20261114_023331_def39f.webp',
    rune_11_amn: 'public/images/character/generated_20261114_023333_8b84dc.webp',
    rune_12_sol: 'public/images/character/generated_20261114_023112_01e7f9.webp',
    rune_13_shael: 'public/images/character/generated_20261114_023112_18d436.webp',
    rune_14_dol: 'public/images/character/generated_20261114_023112_1e2d44.webp',
    rune_15_hel: 'public/images/character/generated_20261114_024120_5ae917.webp',
    rune_16_io: 'public/images/character/generated_20261114_023229_419bee.webp',
    rune_17_lum: 'public/images/character/generated_20261114_023233_4a8df0.webp',
    rune_18_ko: 'public/images/character/generated_20261114_023331_da3ff5.webp',
    rune_19_fal: 'public/images/character/generated_20261114_023336_de7c62.webp',
    rune_20_lem: 'public/images/character/generated_20261114_023402_8bf61b.webp',
    rune_21_pul: 'public/images/character/generated_20261114_023442_94d0d1.webp',
    rune_22_um: 'public/images/character/generated_20261114_023449_ab89e9.webp',
    rune_23_mal: 'public/images/character/generated_20261114_023117_771a4d.webp',
    rune_24_ist: 'public/images/character/generated_20261114_023117_c83d70.webp',
    rune_25_gul: 'public/images/character/generated_20261114_023117_d31375.webp',
    rune_26_vex: 'public/images/character/generated_20261114_023221_975d13.webp',
    rune_27_ohm: 'public/images/character/generated_20261114_023233_685404.webp',
    rune_28_lo: 'public/images/character/generated_20261114_023235_1344f8.webp',
    rune_29_sur: 'public/images/character/generated_20261114_023345_280d72.webp',
    rune_30_ber: 'public/images/character/generated_20261114_023403_43e15c.webp',
    rune_31_jah: 'public/images/character/generated_20261114_023405_d03274.webp',
    rune_32_cham: 'public/images/character/generated_20261114_023508_998877.webp',
    rune_33_zod: 'public/images/character/generated_20261114_023509_69a100.webp',

    /* 宝石 */
    gem_sapphire: 'public/images/character/generated_20261114_023331_d678c9.webp',
    gem_emerald: 'public/images/character/generated_20261114_023331_df7e69.webp',
    gem_diamond: 'public/images/character/generated_20261114_023332_1a3199.webp',
    gem_skull: 'public/images/character/generated_20261114_023435_05bf49.webp',
    gem_ruby: 'public/images/character/generated_20261114_024142_ca7585.webp',
    gem_topaz: 'public/images/character/generated_20261114_024228_d3153d.webp',

    /* 底材 */
    item_base_weapon_staff: 'public/images/character/generated_20261114_023132_fd3c89.webp',
    item_base_weapon_sword: 'public/images/character/generated_20261114_023132_233f2f.webp',
    item_base_weapon_axe: 'public/images/character/generated_20261114_023132_5eee43.webp',
    item_base_weapon_mace: 'public/images/character/generated_20261114_023235_6ddd43.webp',
    item_base_weapon_polearm: 'public/images/character/generated_20261114_023641_7fb992.webp',
    item_base_armor: 'public/images/character/generated_20261114_023645_a2d084.webp',
    item_base_helm: 'public/images/character/generated_20261114_023749_c756c9.webp',
    item_base_gloves: 'public/images/character/generated_20261114_023135_d66d18.webp',
    item_base_shield: 'public/images/character/generated_20261114_023733_53bf29.webp',
    item_base_boots: 'public/images/character/generated_20261114_023831_174247.webp',
    item_base_belt: 'public/images/character/generated_20261114_023844_863a85.webp',
    item_base_amulet: 'public/images/character/generated_20261114_024240_a5d09d.webp',
    item_base_ring: 'public/images/character/generated_20261114_024240_149e0e.webp',

    /* tier3 底材（P0 扩充，需求 35 档） */
    item_base_t3_staff: 'public/images/character/item_base_t3_staff.webp',
    item_base_t3_sword: 'public/images/character/item_base_t3_sword.webp',
    item_base_t3_axe: 'public/images/character/item_base_t3_axe.webp',
    item_base_t3_mace: 'public/images/character/item_base_t3_mace.webp',
    item_base_t3_polearm: 'public/images/character/item_base_t3_polearm.webp',
    item_base_t3_armor: 'public/images/character/item_base_t3_armor.webp',
    item_base_t3_helm: 'public/images/character/item_base_t3_helm.webp',
    item_base_t3_shield: 'public/images/character/item_base_t3_shield.webp',
    item_base_t3_gloves: 'public/images/character/item_base_t3_gloves.webp',
    item_base_t3_boots: 'public/images/character/item_base_t3_boots.webp',
    item_base_t3_belt: 'public/images/character/item_base_t3_belt.webp',
    item_base_t3_amulet: 'public/images/character/item_base_t3_amulet.webp',
    item_base_t3_ring: 'public/images/character/item_base_t3_ring.webp',

    /* 词缀徽章 */
    affix_life: 'public/images/character/generated_20261114_023851_12d0fa.webp',
    affix_mana: 'public/images/character/generated_20261114_023901_a59c3a.webp',
    affix_resistance: 'public/images/character/generated_20261114_023331_3fc639.webp',
    affix_speed: 'public/images/character/generated_20261114_023331_4f8b81.webp',
    affix_magic_find: 'public/images/character/generated_20261114_023332_380ccc.webp',
    affix_damage: 'public/images/character/generated_20261114_023749_777651.webp',
    affix_defense: 'public/images/character/generated_20261114_023850_fc81fc.webp',
    affix_crit: 'public/images/character/generated_20261114_023901_fd204a.webp',
    affix_elem_pen: 'public/images/icon/affix_elem_pen.webp',
    affix_life_steal: 'public/images/icon/affix_life_steal.webp',
    affix_mana_on_kill: 'public/images/icon/affix_mana_on_kill.webp',
    affix_life_percent: 'public/images/icon/affix_life_percent.webp',
    affix_damage_boss: 'public/images/icon/affix_damage_boss.webp',
    affix_thorns: 'public/images/icon/affix_thorns.webp',
    affix_summon_power: 'public/images/icon/affix_summon_power.webp',

    /* 暗金专属图标 */
    unique_ashen_grip: 'public/images/character/generated_20261114_023332_58e5ca.webp',
    unique_nightwalker: 'public/images/character/generated_20261114_023332_62e761.webp',
    unique_bone_warden: 'public/images/character/generated_20261114_023332_d0f64b.webp',
    unique_verdant_bough: 'public/images/character/generated_20261114_023438_f83db8.webp',
    unique_ashbringer: 'public/images/character/generated_20261114_023446_1780d0.webp',
    unique_chaos_eye: 'public/images/character/generated_20261114_023634_d90009.webp',
    unique_oathkeeper: 'public/images/character/generated_20261114_023635_f70a00.webp',
    unique_bloodroar: 'public/images/character/generated_20261114_023635_4816d5.webp',
    unique_heartwood: 'public/images/character/generated_20261114_023743_9ce0a8.webp',
    unique_greed_ring: 'public/images/character/generated_20261114_023746_f370be.webp',

    /* 扩充暗金（P1 规划，物等 35/50/70） */
    unique_flame_hearth: 'public/images/character/unique_flame_hearth.webp',
    unique_aegis_vow: 'public/images/character/unique_aegis_vow.webp',
    unique_butcher_howl: 'public/images/character/unique_butcher_howl.webp',
    unique_wolf_antler: 'public/images/character/unique_wolf_antler.webp',
    unique_void_prism: 'public/images/character/unique_void_prism.webp',
    unique_dawn_crown: 'public/images/character/unique_dawn_crown.webp',
    unique_crimson_edge: 'public/images/character/unique_crimson_edge.webp',
    unique_den_grip: 'public/images/character/unique_den_grip.webp',
    unique_storm_heart: 'public/images/character/unique_storm_heart.webp',
    unique_death_roar: 'public/images/character/unique_death_roar.webp',

    /* 套装主题徽章 */
    set_wolf_pact: 'public/images/character/set_wolf_pact.webp',
    set_flame_code: 'public/images/character/set_flame_code.webp',
    set_oath_wall: 'public/images/character/set_oath_wall.webp',

    /* 扩充材料 */
    mat_ember_shard: 'public/images/icon/mat_ember_shard.webp',
    shard_worldstone: 'public/images/icon/shard_worldstone.webp',
    mat_set_seal: 'public/images/icon/mat_set_seal.webp',
    mat_crafter_hammer: 'public/images/icon/mat_crafter_hammer.webp',
    mat_remains: 'public/images/icon/mat_remains.png',

    /* UI 元素 */
    ui_panel_bg: 'public/images/character/generated_20261114_023128_bc007e.webp',
    ui_button_primary: 'public/images/character/generated_20261114_023128_f94dfb.webp',
    ui_button_secondary: 'public/images/character/generated_20261114_023727_62f51e.webp',
    ui_tab_active: 'public/images/character/generated_20261114_023236_5b33e9.webp',
    ui_tab_idle: 'public/images/character/generated_20261114_023237_526993.webp',
    ui_skill_slot: 'public/images/character/generated_20261114_023332_c10713.webp',
    ui_orb_life: 'public/images/character/generated_20261114_023338_9787f5.webp',
    ui_orb_mana: 'public/images/character/generated_20261114_023342_e6ff0c.webp',
    ui_xp_bar: 'public/images/character/generated_20261114_023442_fa1306.webp',
    ui_currency_badge: 'public/images/character/generated_20261114_023443_398663.webp',
    ui_section_header: 'public/images/character/generated_20261114_023454_6b6086.webp',
    ui_inventory_cell: 'public/images/character/generated_20261114_023732_a82934.webp',
    ui_frame_sheet: 'public/images/character/generated_20261114_022849_042c57.webp',

    /* 本批新机制：消耗品 / 职业被动徽章 / 状态角标 */
    consumable_town_portal: 'public/images/icon/consumable-town-portal.webp',
    passive_sorceress_elemental: 'public/images/icon/passive-sorceress-elemental.webp',
    passive_paladin_blessing: 'public/images/icon/passive-paladin-blessing.webp',
    passive_berserker_bloodbath: 'public/images/icon/passive-berserker-bloodbath.webp',
    passive_druid_synergy: 'public/images/icon/passive-druid-synergy.webp',
    status_cold_slow: 'public/images/icon/status-cold-slow.webp',
    status_fire_burn: 'public/images/icon/status-fire-burn.webp',
    status_lightning_stun: 'public/images/icon/status-lightning-stun.webp',
    status_gray_blood: 'public/images/icon/status-gray-blood.webp',
};

/**
 * 战斗特效贴图（public/images/fx，透明底，additive 叠加）。
 * 序列帧以数组给出，单帧为字符串；fx 层按需加载，未就绪时回退现有程序化绘制。
 * 结构：附着/状态帧、旧特效升级帧、地面 DoT 与召唤法阵。
 */
export const FX_TEXTURES = {
    /* B 类 · 本批新机制附着/状态 */
    attach_cold: ['public/images/fx/attach-cold-1.webp', 'public/images/fx/attach-cold-2.webp', 'public/images/fx/attach-cold-3.webp'],
    attach_fire: ['public/images/fx/attach-fire-1.webp', 'public/images/fx/attach-fire-2.webp', 'public/images/fx/attach-fire-3.webp'],
    attach_lightning: ['public/images/fx/attach-lightning-1.webp', 'public/images/fx/attach-lightning-2.webp'],
    grayblood: ['public/images/fx/grayblood-1.webp', 'public/images/fx/grayblood-2.webp'],
    portal_beam: 'public/images/fx/portal-beam.webp',
    blessing_circle: 'public/images/fx/blessing-circle.webp',
    warden_aura: 'public/images/fx/warden-aura.webp',

    /* C 类 · 旧程序化特效升级 */
    slash: ['public/images/fx/slash-1.webp', 'public/images/fx/slash-2.webp', 'public/images/fx/slash-3.webp'],
    claw: ['public/images/fx/claw-1.webp', 'public/images/fx/claw-2.webp', 'public/images/fx/claw-3.webp'],
    hit_neutral: 'public/images/fx/hit-neutral.webp',
    hit_fire: 'public/images/fx/hit-fire.webp',
    hit_cold: 'public/images/fx/hit-cold.webp',
    hit_lightning: 'public/images/fx/hit-lightning.webp',
    blood_splash: 'public/images/fx/blood-splash.webp',
    blood_pool: 'public/images/fx/blood-pool.webp',
    shockwave_neutral: 'public/images/fx/shockwave-neutral.webp',
    shockwave_cold: 'public/images/fx/shockwave-cold.webp',
    shockwave_fire: 'public/images/fx/shockwave-fire.webp',
    lava_ground: 'public/images/fx/lava-ground.webp',
    lightning_beam: 'public/images/fx/lightning-beam.webp',
    summon_wolves: 'public/images/fx/summon-wolves.webp',
    summon_warden: 'public/images/fx/summon-warden.webp',
    heal: ['public/images/fx/heal-1.webp', 'public/images/fx/heal-2.webp'],
    shield_gold: 'public/images/fx/shield-gold.webp',
    shield_ash: 'public/images/fx/shield-ash.webp',
    block: 'public/images/fx/block.webp',
    stun_ring: 'public/images/fx/stun-ring.webp',
    charge_trail: 'public/images/fx/charge-trail.webp',
    shout_wave: 'public/images/fx/shout-wave.webp',
    whirlwind_blade: 'public/images/fx/whirlwind-blade.webp',

    /* D 类 · 本批打击反馈升级（暴击爆裂 / 震地冲击波 / 死亡溃散 / 受击暗痕 / 受伤闪白） */
    crit_burst: ['public/images/fx/crit-burst-1.webp', 'public/images/fx/crit-burst-2.webp', 'public/images/fx/crit-burst-3.webp', 'public/images/fx/crit-burst-4.webp'],
    slam_shock: ['public/images/fx/slam-shock-1.webp', 'public/images/fx/slam-shock-2.webp', 'public/images/fx/slam-shock-3.webp', 'public/images/fx/slam-shock-4.webp'],
    kill_dissolve: ['public/images/fx/kill-dissolve-1.webp', 'public/images/fx/kill-dissolve-2.webp', 'public/images/fx/kill-dissolve-3.webp'],
    hit_shadow: 'public/images/fx/hit-shadow.webp',
    hurt_flash: 'public/images/fx/hurt-flash.webp',

    /* E 类 · particle 素材升级（程序化空白位叠加贴图；程序几何保留回退，未就绪自动回退程序绘制） */
    fx_floor_disc: 'public/images/fx/fx-floor-disc.webp',
    fx_floor_ring: 'public/images/fx/fx-floor-ring.webp',
    fx_ring_thin: 'public/images/fx/fx-ring-thin.webp',
    fx_flame_puff: ['public/images/fx/fx-flame-puff-1.webp', 'public/images/fx/fx-flame-puff-2.webp', 'public/images/fx/fx-flame-puff-3.webp'],
    fx_fire_burst: 'public/images/fx/fx-fire-burst.webp',
    fx_muzzle_jet: 'public/images/fx/fx-muzzle-jet.webp',
    fx_arc_burst: 'public/images/fx/fx-arc-burst.webp',
    fx_star_spark: ['public/images/fx/fx-star-spark-1.webp', 'public/images/fx/fx-star-spark-2.webp'],
    fx_slash_wide: 'public/images/fx/fx-slash-wide.webp',
    fx_trail_streak: 'public/images/fx/fx-trail-streak.webp',
    fx_magic_circle: 'public/images/fx/fx-magic-circle.webp',
    fx_smoke_puff: ['public/images/fx/fx-smoke-puff-1.webp', 'public/images/fx/fx-smoke-puff-2.webp', 'public/images/fx/fx-smoke-puff-3.webp'],
};

/** 取特效帧路径列表；单帧包装为单元素数组。无登记 key 返回空数组。 */
export function fxFrames(key) {
    const entry = FX_TEXTURES[key];
    if (!entry) return [];
    return Array.isArray(entry) ? entry : [entry];
}

/** 取特效首帧可访问 URL；无登记 key 返回空串。 */
export function fxUrl(key) {
    const frames = fxFrames(key);
    return frames.length ? publicAsset(frames[0]) : '';
}

const fxImageCache = new Map();

/** 取特效帧图（独立于 ART 缓存）；未就绪返回 null，下一帧再取，程序化回退由调用方处理。 */
export function fxImage(key, frameIndex = 0) {
    const frames = fxFrames(key);
    if (!frames.length) return null;
    const path = frames[((frameIndex % frames.length) + frames.length) % frames.length];
    let img = fxImageCache.get(path);
    if (img && img.complete && img.naturalWidth > 0) return img;
    if (!img) {
        img = new Image();
        img.src = publicAsset(path);
        fxImageCache.set(path, img);
    }
    return null;
}

/**
 * 序列帧动作包。每条记录来自平台发布的 sequence-pack.json；
 * 当前每个职业至少提供待机循环，移动/攻击动作在发布后继续补充。
 */
export const SPRITE_ANIMATIONS = {
    paladin: {
        idle: {
            manifest: 'public/sprite/agent-f165211309f45251841b3942/agent-f165211309f45251841b3942-animation.json',
            sheet: 'public/sprite/agent-f165211309f45251841b3942/agent-f165211309f45251841b3942-sprite-sheet.webp',
        },
    },
    berserker: {
        idle: {
            manifest: 'public/sprite/agent-aa569838c11b5ab78e518c51/agent-aa569838c11b5ab78e518c51-animation.json',
            sheet: 'public/sprite/agent-aa569838c11b5ab78e518c51/agent-aa569838c11b5ab78e518c51-sprite-sheet.webp',
        },
    },
    druid: {
        idle: {
            manifest: 'public/sprite/agent-95ee50d3edec52f19dcf8081/agent-95ee50d3edec52f19dcf8081-animation.json',
            sheet: 'public/sprite/agent-95ee50d3edec52f19dcf8081/agent-95ee50d3edec52f19dcf8081-sprite-sheet.webp',
        },
    },
    sorceress: {
        idle: {
            manifest: 'public/sprite/agent-1819045a243951918d624580/agent-1819045a243951918d624580-animation.json',
            sheet: 'public/sprite/agent-1819045a243951918d624580/agent-1819045a243951918d624580-sprite-sheet.webp',
        },
    },
};

/** 原 mount 首批 17 项 + 主视觉/页签 + buildMenu 实际展示的四职业技能。 */
export const MENU_ART_KEYS = Object.freeze([
    'key_art_main',
    'hero_portrait_sorceress', 'hero_portrait_paladin', 'hero_portrait_berserker', 'hero_portrait_druid',
    'hero_avatar_sorceress', 'hero_avatar_paladin', 'hero_avatar_berserker', 'hero_avatar_druid',
    'ui_panel_bg', 'ui_button_primary', 'ui_button_secondary', 'ui_skill_slot', 'ui_inventory_cell',
    'ui_section_header', 'ui_currency_badge', 'ui_frame_sheet', 'key_icon_rune',
    'ui_tab_active', 'ui_tab_idle',
    'skill_sorceress_fireball', 'skill_sorceress_frost_nova', 'skill_sorceress_chain_lightning', 'skill_sorceress_teleport',
    'skill_paladin_holy_bolt', 'skill_paladin_aura', 'skill_paladin_charge', 'skill_paladin_holy_shield',
    'skill_berserker_frenzy', 'skill_berserker_whirlwind', 'skill_berserker_battle_cry', 'skill_berserker_bloodlust',
    'skill_druid_summon_wolves', 'skill_druid_lava_burst', 'skill_druid_thorn_bind', 'skill_druid_oak_sage',
]);

const IMAGE_CONCURRENCY = 3;
const IMAGE_TIMEOUT_MS = 20000;
const imageCache = new Map();
// 每张图共享终态 Promise（包括失败）；前台任务 token 只属于各次调用，不能挂在缓存上。
const imageRequests = new Map();
const imageQueue = [];
let activeImages = 0;
let pumpingImages = false;
let queueBatchDepth = 0;
let unsubscribeQueue = null;
let foregroundSequence = 0;
let backgroundPromise = null;

export function artPath(key) {
    return ART[key] || '';
}

export function artUrl(key) {
    const path = ART[key];
    return path ? publicAsset(path) : '';
}

export function artImage(key) {
    const img = imageCache.get(key);
    if (!img && ART[key] && !imageRequests.has(key)) void preloadArt([key]);
    return img && img.complete && img.naturalWidth > 0 ? img : null;
}

function artLoadError(key, code) {
    const error = new Error(`图片资源加载失败：${key}（${code}）`);
    error.key = key;
    error.code = code;
    return error;
}

function loadQueuedImage(request) {
    let img = null;
    let settled = false;
    let decoding = false;
    let timer = null;
    const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (img) {
            img.onload = null;
            img.onerror = null;
        }
        request.state = error ? 'rejected' : 'fulfilled';
        if (error) {
            // 超时后尽力终止该图片请求；迟到的事件/decode 不得再入缓存或扣减并发。
            if (img && typeof img.removeAttribute === 'function') img.removeAttribute('src');
            console.warn('[美术] 图片加载失败，保留备用显示', request.key, error);
            request.resolve({ key: request.key, status: 'rejected', reason: error });
        } else {
            imageCache.set(request.key, img);
            request.resolve({ key: request.key, status: 'fulfilled', value: img });
        }
        activeImages -= 1;
        pumpImageQueue();
    };
    const loaded = () => {
        if (settled || decoding) return;
        if (!(img.naturalWidth > 0)) {
            finish(artLoadError(request.key, 'IMAGE_EMPTY'));
            return;
        }
        decoding = true;
        if (typeof img.decode !== 'function') {
            finish(null);
            return;
        }
        // decode 也占用并发名额且受同一个 20 秒超时保护，不把 load 当成已解码。
        Promise.resolve().then(() => {
            if (!settled) return img.decode();
        }).then(() => {
            if (!settled) finish(img.naturalWidth > 0 ? null : artLoadError(request.key, 'IMAGE_EMPTY'));
        }, () => finish(artLoadError(request.key, 'IMAGE_DECODE_FAILED')));
    };
    try {
        img = new Image();
        img.decoding = 'async';
        img.onload = loaded;
        img.onerror = () => finish(artLoadError(request.key, 'IMAGE_LOAD_FAILED'));
        timer = setTimeout(() => finish(artLoadError(request.key, 'IMAGE_TIMEOUT')), IMAGE_TIMEOUT_MS);
        img.src = artUrl(request.key);
        // 命中浏览器缓存时某些旧内核不再发 load，仍须验证尺寸并等待可用的 decode。
        if (img.complete && img.naturalWidth > 0) loaded();
    } catch {
        finish(artLoadError(request.key, 'IMAGE_LOAD_FAILED'));
    }
}

function pumpImageQueue() {
    if (pumpingImages || queueBatchDepth > 0) return;
    pumpingImages = true;
    try {
        while (activeImages < IMAGE_CONCURRENCY && imageQueue.length) {
            const blocking = isLoadingBlocking();
            let next = -1;
            for (let i = 0; i < imageQueue.length; i++) {
                const request = imageQueue[i];
                if (blocking && request.priority <= 0 && !request.foreground) continue;
                // 相同优先级保持入队顺序；按需请求可提升尚未开始的后台项。
                if (next < 0 || request.priority > imageQueue[next].priority) next = i;
            }
            if (next < 0) break;
            const request = imageQueue.splice(next, 1)[0];
            request.state = 'loading';
            activeImages += 1;
            loadQueuedImage(request);
        }
    } finally {
        // 只在有排队项时监听；阻塞解除即继续，不靠定时器伪造完成或轮询进度。
        if (imageQueue.length && !unsubscribeQueue) {
            unsubscribeQueue = subscribeLoading(pumpImageQueue);
        } else if (!imageQueue.length && unsubscribeQueue) {
            const unsubscribe = unsubscribeQueue;
            unsubscribeQueue = null;
            unsubscribe();
        }
        pumpingImages = false;
    }
}

function requestArtImage(key, priority, foreground) {
    let request = imageRequests.get(key);
    if (request) {
        if (request.state === 'queued') {
            request.priority = Math.max(request.priority, priority);
            request.foreground = request.foreground || foreground;
        }
        return request.promise;
    }
    if (!Object.prototype.hasOwnProperty.call(ART, key)) {
        return Promise.resolve({ key, status: 'rejected', reason: artLoadError(key, 'ART_KEY_UNKNOWN') });
    }
    request = { key, priority, foreground, state: 'queued', promise: null, resolve: null };
    request.promise = new Promise((resolve) => { request.resolve = resolve; });
    imageRequests.set(key, request);
    imageQueue.push(request);
    return request.promise;
}

/**
 * 返回按去重 key 顺序排列的 settled 结果：{ key, status, value|reason }。
 * 单图失败不 reject 整批（兼容渲染器的 fire-and-forget），但绝不伪装 fulfilled。
 * 默认仅按需预热、priority=1；只有 foreground:true 才登记本次会话的独立图片任务。
 * 图片允许原有 fallback，因此任务 required=false；不提供虚构的字节/百分比进度。
 */
export function preloadArt(keys, options = {}) {
    const uniqueKeys = [...new Set(typeof keys === 'string' ? [keys] : keys || [])];
    const foreground = options.foreground === true;
    const priority = Number.isFinite(options.priority) ? options.priority : 1;
    const callId = foreground ? ++foregroundSequence : 0;
    const promises = [];
    queueBatchDepth += 1;
    try {
        for (const key of uniqueKeys) {
            const token = foreground
                ? startLoadingTask(`art:${callId}:${key}`, `图片资源 · ${key}`, 'assets', false)
                : null;
            const promise = requestArtImage(key, priority, foreground);
            promises.push(foreground ? promise.then((result) => {
                if (result.status === 'fulfilled') finishLoadingTask(token);
                else failLoadingTask(token, result.reason.code === 'IMAGE_TIMEOUT'
                    ? '图片加载超时，已保留备用显示。'
                    : '图片加载或解码失败，已保留备用显示。');
                return result;
            }) : promise);
        }
    } finally {
        queueBatchDepth -= 1;
        pumpImageQueue();
    }
    // 不依赖旧 WebView 可能缺少的 Promise.allSettled；各底层 Promise 已返回显式终态。
    return Promise.all(promises);
}

export function preloadStartupArt() {
    return preloadArt(MENU_ART_KEYS, { foreground: true, priority: 10 });
}

/** 后台入口可重复调用并复用整批 Promise；idle/timer 仅负责调度，绝不算作加载成功。 */
export function preloadAllArt() {
    if (!backgroundPromise) {
        backgroundPromise = new Promise((resolve) => {
            const start = () => resolve(preloadArt(Object.keys(ART), { priority: 0 }));
            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(start, { timeout: 2500 });
            } else {
                setTimeout(start, 120);
            }
        });
    }
    return backgroundPromise;
}

export function heroPortraitKey(classId) {
    return `hero_portrait_${classId}`;
}

export function heroAvatarKey(classId) {
    return `hero_avatar_${classId}`;
}

export function heroFigureKey(classId) {
    return `hero_figure_${classId}`;
}

export function passiveBadgeKey(classId) {
    return ART[`passive_${classId}_${PASSIVE_BADGE_SUFFIX[classId]}`]
        ? `passive_${classId}_${PASSIVE_BADGE_SUFFIX[classId]}`
        : '';
}

const PASSIVE_BADGE_SUFFIX = {
    sorceress: 'elemental',
    paladin: 'blessing',
    berserker: 'bloodbath',
    druid: 'synergy',
};

export function skillIconKey(classId, skillId) {
    return `skill_${classId}_${skillId}`;
}

export function spriteAnimationFor(classId) {
    return SPRITE_ANIMATIONS[classId]?.idle || null;
}

export function spriteAnimationUrls(entry) {
    if (!entry) return null;
    return {
        manifest: publicAsset(entry.manifest),
        sheet: publicAsset(entry.sheet),
    };
}

export function runeArtKey(runeKey) {
    const index = RUNE_INDEX[runeKey];
    if (index == null) return '';
    return `rune_${String(index + 1).padStart(2, '0')}_${String(runeKey).toLowerCase()}`;
}

/** 套装主题徽章 key（图鉴/收藏用；装备槽位仍走底材类别图标）。 */
export function setBadgeKey(setKey) {
    return setKey && ART[`set_${setKey}`] ? `set_${setKey}` : '';
}

export function itemArtKey(item) {
    if (!item) return '';
    if (item.uniqueKey && ART[`unique_${item.uniqueKey}`]) return `unique_${item.uniqueKey}`;
    if (item.kind === 'shard') return 'shard_worldstone';
    if (item.kind === 'rune') return runeArtKey(item.runeKey);
    if (item.kind === 'gem') return item.gemKey ? `gem_${item.gemKey}` : '';
    // tier3 及以上底材优先使用高档变体图标，未登记时回退到类别通用图标
    const baseTier = BASE_BY_KEY[item.baseKey]?.tier || 0;
    if (baseTier >= 3) {
        let t3Key = '';
        if (item.kind === 'weapon' && item.weaponType) t3Key = `item_base_t3_${item.weaponType}`;
        else if (item.kind === 'ring' || item.kind === 'amulet') t3Key = `item_base_t3_${item.kind}`;
        else if (item.slot) t3Key = `item_base_t3_${item.slot}`;
        if (t3Key && ART[t3Key]) return t3Key;
    }
    if (item.kind === 'weapon') return item.weaponType ? `item_base_weapon_${item.weaponType}` : 'item_base_weapon_sword';
    if (item.kind === 'ring' || item.kind === 'amulet') return `item_base_${item.kind}`;
    if (item.slot && ART[`item_base_${item.slot}`]) return `item_base_${item.slot}`;
    return '';
}

export function itemArtUrl(item) {
    return artUrl(itemArtKey(item));
}

export function qualityFrameKey(item) {
    if (!item) return '';
    if (item.rarity === 'unique') return 'quality_frame_unique';
    if (item.rarity === 'set') return 'quality_frame_set';
    if (item.rarity === 'rare') return 'quality_frame_rare';
    if (item.rarity === 'magic') return 'quality_frame_magic';
    if (item.rarity === 'superior') return 'quality_frame_superior';
    return 'quality_frame_normal';
}

const AFFIX_GROUPS = {
    life: ['life', 'lifeRegen'],
    mana: ['mana', 'manaRegen'],
    damage: ['damage', 'enhancedDamage', 'fireDamage', 'coldDamage', 'lightDamage', 'poisonDamage', 'damageVsUndead', 'allSkills', 'classSkills'],
    defense: ['defense', 'enhancedDefense', 'blockChance', 'reduceDamage'],
    crit: ['critChance', 'critDamage'],
    resistance: ['fireRes', 'coldRes', 'lightRes', 'poisonRes', 'allRes'],
    speed: ['attackSpeed', 'castSpeed', 'moveSpeed'],
    magic_find: ['magicFind', 'goldFind'],
    life_percent: ['lifePercent'],
    mana_on_kill: ['manaOnKill'],
    life_steal: ['lifesteal'],
    elem_pen: ['elemPen'],
    damage_boss: ['bossDamage'],
    thorns: ['thorns'],
    summon_power: ['summonPower'],
};

export function affixBadgeKey(stat) {
    for (const [key, stats] of Object.entries(AFFIX_GROUPS)) {
        if (stats.includes(stat)) return `affix_${key}`;
    }
    return '';
}

export function affixBadgeKeys(item) {
    if (!item) return [];
    const seen = new Set();
    const out = [];
    const add = (stat) => {
        const key = affixBadgeKey(stat);
        if (key && !seen.has(key)) {
            seen.add(key);
            out.push(key);
        }
    };
    for (const a of item.affixes || []) add(a.stat);
    for (const m of item.mods || []) add(m.stat);
    for (const m of item.runeword?.mods || []) add(m.stat);
    return out.slice(0, 3);
}
