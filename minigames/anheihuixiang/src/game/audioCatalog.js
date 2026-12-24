/** 本地游戏音频（含用户上传素材）。与 publicAsset 共用相对 URL，不使用外网音源。 */
export const MUSIC = {
    menu: { path: 'public/audio/bgm/menu-loop.wav', gain: 0.16 },
    dungeon: { path: 'public/audio/bgm/dungeon-user.wav', gain: 0.12, enabled: true },
    camp: { path: 'public/audio/bgm/bgm_camp.wav', gain: 0.14 },
    boss_epic: { path: 'public/audio/bgm/bgm_boss_epic.wav', gain: 0.16 },
    boss_pressure: { path: 'public/audio/bgm/bgm_boss_pressure.wav', gain: 0.16 },
    /* 环境氛围层：叠加在地牢/Boss 轨之下，低音量铺底。 */
    amb_forest_lake: { path: 'public/audio/bgm/amb_forest_lake.wav', gain: 0.06, ambient: true },
    amb_autumn_swamp: { path: 'public/audio/bgm/amb_autumn_swamp.wav', gain: 0.06, ambient: true },
    amb_night_marsh: { path: 'public/audio/bgm/amb_night_marsh.wav', gain: 0.06, ambient: true },
};

export const SKILL_AUDIO = {
    fireball: { classId: 'sorceress', path: 'public/audio/sfx/skill-dark-01.wav', gain: 0.42, fallback: 'fire' },
    frost_nova: { classId: 'sorceress', path: 'public/audio/sfx/skill-dark-02.wav', gain: 0.38, fallback: 'frost' },
    chain_lightning: { classId: 'sorceress', path: 'public/audio/sfx/skill-game-01.wav', gain: 0.36, fallback: 'lightning' },
    teleport: { classId: 'sorceress', path: 'public/audio/sfx/skill-dark-03.wav', gain: 0.38, fallback: 'blink' },
    holy_bolt: { classId: 'paladin', path: 'public/audio/sfx/skill-dark-04.wav', gain: 0.40, fallback: 'holy' },
    aura: { classId: 'paladin', path: 'public/audio/sfx/skill-game-02.wav', gain: 0.38, fallback: 'aura' },
    charge: { classId: 'paladin', path: 'public/audio/sfx/skill-arpg-01.wav', gain: 0.40, fallback: 'charge' },
    holy_shield: { classId: 'paladin', path: 'public/audio/sfx/skill-fant-01.wav', gain: 0.40, fallback: 'aura' },
    frenzy: { classId: 'berserker', path: 'public/audio/sfx/skill-dark-05.wav', gain: 0.42, fallback: 'aura' },
    whirlwind: { classId: 'berserker', path: 'public/audio/sfx/skill-arpg-02.wav', gain: 0.38, fallback: 'whirl' },
    battle_cry: { classId: 'berserker', path: 'public/audio/sfx/skill-fant-02.wav', gain: 0.38, fallback: 'shout' },
    bloodlust: { classId: 'berserker', path: 'public/audio/sfx/skill-dark-06.wav', gain: 0.40, fallback: 'aura' },
    summon_wolves: { classId: 'druid', path: 'public/audio/sfx/skill-druid-01.wav', gain: 0.40, fallback: 'summon' },
    lava_burst: { classId: 'druid', path: 'public/audio/sfx/skill-druid-02.wav', gain: 0.40, fallback: 'fire' },
    thorn_bind: { classId: 'druid', path: 'public/audio/sfx/skill-dark-07.wav', gain: 0.40, fallback: 'nature' },
    oak_sage: { classId: 'druid', path: 'public/audio/sfx/skill-game-03.wav', gain: 0.40, fallback: 'summon' },
};

export const SHOP_VOICE = {
    path: 'public/audio/voice/shop-welcome-01.mp3',
    gain: 0.72,
    text: '欢迎回来，冒险者。想补充药水，还是挑一件趁手的装备？',
};

/** 本批新机制状态反馈音（命中附着 / 消耗品 / 濒死 / 祝福 / 成长）。fallback 为合成提示音名。 */
export const FX_AUDIO = {
    /* 命中与打击分层 */
    hit: { path: 'public/audio/sfx/hit_light.wav', gain: 0.4, fallback: 'hit' },
    crit: { path: 'public/audio/sfx/hit_crit.wav', gain: 0.42, fallback: 'crit' },
    heavy: { path: 'public/audio/sfx/hit_heavy.wav', gain: 0.4, fallback: 'slam' },
    slam: { path: 'public/audio/sfx/hit_heavy.wav', gain: 0.42, fallback: 'slam' },
    swingHit: { path: 'public/audio/sfx/hit_light.wav', gain: 0.36, fallback: 'swingHit' },
    fire: { path: 'public/audio/sfx/hit_fire.wav', gain: 0.38, fallback: 'fire' },
    cold: { path: 'public/audio/sfx/hit_ice.wav', gain: 0.38, fallback: 'frost' },
    lightning: { path: 'public/audio/sfx/hit_lightning.wav', gain: 0.38, fallback: 'lightning' },
    poison: { path: 'public/audio/sfx/hit_poison.wav', gain: 0.38, fallback: 'nature' },
    /* 受伤 / 格挡 / 闪避 */
    hurt: { path: 'public/audio/sfx/hurt_light.wav', gain: 0.4, fallback: 'hurt' },
    hurt_heavy: { path: 'public/audio/sfx/hurt_heavy.wav', gain: 0.42, fallback: 'hurt' },
    block: { path: 'public/audio/sfx/block_metal.wav', gain: 0.4, fallback: 'block' },
    dodge: { path: 'public/audio/sfx/dodge_step.wav', gain: 0.32, fallback: 'swing' },
    /* 掉落与交互 */
    pickup: { path: 'public/audio/sfx/pickup_common.wav', gain: 0.38, fallback: 'pickup' },
    rare: { path: 'public/audio/sfx/pickup_rare.wav', gain: 0.38, fallback: 'rare' },
    legend: { path: 'public/audio/sfx/pickup_treasure.wav', gain: 0.4, fallback: 'legend' },
    coin: { path: 'public/audio/sfx/coin.wav', gain: 0.36, fallback: 'coin' },
    equip: { path: 'public/audio/sfx/equip.wav', gain: 0.38, fallback: 'equip' },
    potion: { path: 'public/audio/sfx/potion.wav', gain: 0.38, fallback: 'potion' },
    craft: { path: 'public/audio/sfx/forge.wav', gain: 0.4, fallback: 'craft' },
    door_chest: { path: 'public/audio/sfx/door_chest.wav', gain: 0.4, fallback: 'craft' },
    ui_click: { path: 'public/audio/sfx/ui_click.wav', gain: 0.3, fallback: 'error' },
    ui_tab: { path: 'public/audio/sfx/ui_tab.wav', gain: 0.3, fallback: 'pickup' },
    /* 既有机制音 */
    town_portal: { path: 'public/audio/sfx/fx-town-portal.wav', gain: 0.4, fallback: 'blink' },
    grayblood: { path: 'public/audio/sfx/fx-grayblood-1.wav', gain: 0.4, fallback: 'hurt' },
    blessing: { path: 'public/audio/sfx/fx-blessing-1.wav', gain: 0.38, fallback: 'holy' },
    boss_growth: { path: 'public/audio/sfx/fx-boss-growth.wav', gain: 0.4, fallback: 'levelup' },
};