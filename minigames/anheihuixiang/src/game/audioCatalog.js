/** 本地游戏音频（含用户上传素材）。与 publicAsset 共用相对 URL，不使用外网音源。 */
export const MUSIC = {
    menu: { path: 'public/audio/bgm/menu-loop.wav', gain: 0.16 },
    dungeon: { path: 'public/audio/bgm/dungeon-user.wav', gain: 0.12, enabled: true },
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
    cold: { path: 'public/audio/sfx/fx-cold-1.wav', gain: 0.38, fallback: 'frost' },
    fire: { path: 'public/audio/sfx/fx-fire-1.wav', gain: 0.38, fallback: 'fire' },
    lightning: { path: 'public/audio/sfx/fx-lightning-1.wav', gain: 0.38, fallback: 'lightning' },
    town_portal: { path: 'public/audio/sfx/fx-town-portal.wav', gain: 0.4, fallback: 'blink' },
    grayblood: { path: 'public/audio/sfx/fx-grayblood-1.wav', gain: 0.4, fallback: 'hurt' },
    blessing: { path: 'public/audio/sfx/fx-blessing-1.wav', gain: 0.38, fallback: 'holy' },
    boss_growth: { path: 'public/audio/sfx/fx-boss-growth.wav', gain: 0.4, fallback: 'levelup' },
};