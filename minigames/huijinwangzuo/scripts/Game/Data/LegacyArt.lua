-- ============================================================================
-- 《暗黑回响》迁入美术/音频（与主批次 Art.lua 并列，按需引用）
--
-- 图片路径：`image/legacy/<场景>/<内容>.png`（由 key 如 affix_magic_find 解析）
-- 音频路径：`audio/legacy/*.ogg`
-- 完整清单：docs/assets/legacy/LEGACY_DARK_ECHO_MANIFEST.json
-- ============================================================================

local LegacyArt = {}

local CATEGORIES = {
    hero = true,
    skill = true,
    affix = true,
    ui = true,
    item = true,
    gem = true,
    rune = true,
    quality = true,
    unique = true,
    key = true,
}

---@param key string 语义键（如 affix_magic_find、hero_portrait_paladin）
---@return string
function LegacyArt.Image(key)
    local cat, rest = key:match("^([^_]+)_(.+)$")
    if cat and CATEGORIES[cat] then
        return string.format("image/legacy/%s/%s.png", cat, rest)
    end
    return string.format("image/legacy/misc/%s.png", key)
end

--- 常用子集（避免调用方硬编码长路径）
LegacyArt.Affixes = {
    life = LegacyArt.Image("affix_life"),
    mana = LegacyArt.Image("affix_mana"),
    damage = LegacyArt.Image("affix_damage"),
    defense = LegacyArt.Image("affix_defense"),
    crit = LegacyArt.Image("affix_crit"),
    speed = LegacyArt.Image("affix_speed"),
    resistance = LegacyArt.Image("affix_resistance"),
    magic_find = LegacyArt.Image("affix_magic_find"),
}

LegacyArt.HeroPortraits = {
    paladin = LegacyArt.Image("hero_portrait_paladin"),
    sorceress = LegacyArt.Image("hero_portrait_sorceress"),
    berserker = LegacyArt.Image("hero_portrait_berserker"),
    druid = LegacyArt.Image("hero_portrait_druid"),
}

--- BGM/SFX（《暗黑回响》存量，已接入 Sound.PlayBgm）
LegacyArt.Audio = {
    menu = "audio/legacy/bgm_menu_loop.ogg",
    battle = "audio/legacy/bgm_instrumental_main.ogg",
    dungeon = "audio/legacy/bgm_dungeon_ambient.ogg",
}

return LegacyArt