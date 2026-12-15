-- ============================================================================
-- 静态美术资源目录（AI 生成素材）
--
-- 图片路径以引擎资源根（image/...）书写，勿加 assets/ 前缀。
-- ============================================================================

local LegacyArt = require("Game.Data.LegacyArt")

local Art = {}

--- 暗黑回响迁入资源表（详见 LegacyArt.lua）
Art.Legacy = LegacyArt

Art.Title = "image/art/promo/keyart_title.png"
Art.PublishIcon = "image/art/promo/publish_icon.png"
Art.PublishPromo = "image/art/promo/publish_promo.png"

--- 3D 战斗模型（带 rig 的 .mdl 资源路径）
--- 【R1】主角模型只从本表读取；存量《暗黑回响》模型见 LegacyModels.ById。
--- 4 名主角待 B1→B3 本机管线生成后登记；当前由 CharacterView.MODEL 占位。
Art.Models = {
}

Art.Heroes = {
    hero_knight = "image/art/heroes/hero_knight.png",
    hero_mage = "image/art/heroes/hero_mage.png",
    hero_ranger = "image/art/heroes/hero_ranger.png",
    hero_warden = "image/art/heroes/hero_warden.png",
}

Art.Maps = {
    m01_awakening = "image/art/maps/m01_awakening.png",
    m02_silent_wood = "image/art/maps/m02_silent_wood.png",
    m03_deep_mine = "image/art/maps/m03_deep_mine.png",
    m04_castle = "image/art/maps/m04_castle.png",
    m05_dune_caravan = "image/art/maps/m05_dune_caravan.png",
    m06_forge_heart = "image/art/maps/m06_forge_heart.png",
    m07_corridor_rift = "image/art/maps/m07_corridor_rift.png",
    m08_memory_sea = "image/art/maps/m08_memory_sea.png",
    m09_throne_antec = "image/art/maps/m09_throne_antec.png",
    m10_ashen_throne = "image/art/maps/m10_ashen_throne.png",
}

Art.Achievements = {
    platinum = "image/art/achievements/platinum.png",
    first_victory = "image/art/achievements/first_victory.png",
    m01_clear = "image/art/achievements/m01_clear.png",
    all_clear = "image/art/achievements/all_clear.png",
    perfect_route = "image/art/achievements/perfect_route.png",
    ending_rebirth = "image/art/achievements/ending_rebirth.png",
    hidden_m01_children = "image/art/achievements/hidden_m01_children.png",
    hidden_m02_treants = "image/art/achievements/hidden_m02_treants.png",
    hidden_m03_ghost_rest = "image/art/achievements/hidden_m03_ghost_rest.png",
    hidden_m03_the_cut = "image/art/achievements/hidden_m03_the_cut.png",
    hidden_m04_no_death = "image/art/achievements/hidden_m04_no_death.png",
    hidden_m05_all_survivors = "image/art/achievements/hidden_m05_all_survivors.png",
    hidden_m05_share_all = "image/art/achievements/hidden_m05_share_all.png",
    hidden_m06_all_priests = "image/art/achievements/hidden_m06_all_priests.png",
    hidden_m07_all_refugees = "image/art/achievements/hidden_m07_all_refugees.png",
    hidden_m07_hold_all = "image/art/achievements/hidden_m07_hold_all.png",
    hidden_m08_the_ember = "image/art/achievements/hidden_m08_the_ember.png",
    hidden_m09_spare_wardens = "image/art/achievements/hidden_m09_spare_wardens.png",
    first_relic = "image/art/achievements/first_relic.png",
    relic_ten = "image/art/achievements/relic_ten.png",
    level_21 = "image/art/achievements/level_21.png",
    arena_s = "image/art/achievements/arena_s.png",
    kills_100 = "image/art/achievements/kills_100.png",
}

-- 遗物图标（RelicCard 可选用；未接入时 UI 仍走文字绘制）
Art.Relics = {
    brittle_focus = "image/art/relics/brittle_focus.png",
    forest_whisper = "image/art/relics/forest_whisper.png",
    desert_reed = "image/art/relics/desert_reed.png",
    miner_resonance = "image/art/relics/miner_resonance.png",
    ember_vow = "image/art/relics/ember_vow.png",
    silent_cloak = "image/art/relics/silent_cloak.png",
    sand_cloak = "image/art/relics/sand_cloak.png",
    molten_heart = "image/art/relics/molten_heart.png",
    sunderer_mark = "image/art/relics/sunderer_mark.png",
    cinder_lens = "image/art/relics/cinder_lens.png",
    echoes_pick = "image/art/relics/echoes_pick.png",
    rift_shard = "image/art/relics/rift_shard.png",
    memory_anchor = "image/art/relics/memory_anchor.png",
    warden_sigil = "image/art/relics/warden_sigil.png",
    throne_of_ash = "image/art/relics/throne_of_ash.png",
    first_hearth = "image/art/relics/first_hearth.png",
    ashen_throne_final = "image/art/relics/ashen_throne_final.png",
}

-- 物品图标（背包 / 商店可选用）
Art.Items = {
    emberstone = "image/art/items/emberstone.png",
    flame_orb = "image/art/items/flame_orb.png",
    iron_charm = "image/art/items/iron_charm.png",
    healing_potion = "image/art/items/healing_potion.png",
    torch = "image/art/items/torch.png",
    antidote = "image/art/items/antidote.png",
    miner_pendant = "image/art/items/miner_pendant.png",
    miner_pendant_keepsake = "image/art/items/miner_pendant_keepsake.png",
    forest_heart = "image/art/items/forest_heart.png",
    deep_ember = "image/art/items/deep_ember.png",
    oil_lamp = "image/art/items/oil_lamp.png",
    sand_goggles = "image/art/items/sand_goggles.png",
    fire_ward = "image/art/items/fire_ward.png",
    void_lantern = "image/art/items/void_lantern.png",
}

Art.Enemies = {
    ash_beast = "image/art/enemies/ash_beast.png",
    bandit = "image/art/enemies/bandit.png",
    cinder_wisp = "image/art/enemies/cinder_wisp.png",
    treant = "image/art/enemies/treant.png",
    hunter = "image/art/enemies/hunter.png",
    miner_ghost = "image/art/enemies/miner_ghost.png",
    ash_hound = "image/art/enemies/ash_hound.png",
    ash_brute = "image/art/enemies/ash_brute.png",
    bandit_veteran = "image/art/enemies/bandit_veteran.png",
    cinder_wisp_scout = "image/art/enemies/cinder_wisp_scout.png",
    hunter_outrider = "image/art/enemies/hunter_outrider.png",
    miner_ghost_foreman = "image/art/enemies/miner_ghost_foreman.png",
    frost_wolf = "image/art/enemies/frost_wolf.png",
    frost_wolf_alpha = "image/art/enemies/frost_wolf_alpha.png",
    sandworm = "image/art/enemies/sandworm.png",
    sandworm_queen = "image/art/enemies/sandworm_queen.png",
    flame_spirit = "image/art/enemies/flame_spirit.png",
    flame_spirit_elite = "image/art/enemies/flame_spirit_elite.png",
    silent_echo = "image/art/enemies/silent_echo.png",
    void_crawler = "image/art/enemies/void_crawler.png",
    void_seer = "image/art/enemies/void_seer.png",
    void_core = "image/art/enemies/void_core.png",
    memory_wisp = "image/art/enemies/memory_wisp.png",
    warden_sentinel = "image/art/enemies/warden_sentinel.png",
    warden_prime = "image/art/enemies/warden_prime.png",
    throne_avatar = "image/art/enemies/throne_avatar.png",
}

-- 技能图标（英雄 17 + 敌人 6；BattleHud 技能槽可选用）
---@type table<string, string>
Art.Skills = {
    fireball = "image/art/skills/fireball.png",
    sunder_armor = "image/art/skills/sunder_armor.png",
    fire_nova = "image/art/skills/fire_nova.png",
    self_heal = "image/art/skills/self_heal.png",
    knight_ashen_ascendant = "image/art/skills/knight_ashen_ascendant.png",
    mage_spark = "image/art/skills/mage_spark.png",
    mage_cinder_brand = "image/art/skills/mage_cinder_brand.png",
    mage_flare = "image/art/skills/mage_flare.png",
    mage_ashen_domain = "image/art/skills/mage_ashen_domain.png",
    ranger_quickshot = "image/art/skills/ranger_quickshot.png",
    ranger_huntmark = "image/art/skills/ranger_huntmark.png",
    ranger_storm = "image/art/skills/ranger_storm.png",
    ranger_wildrain = "image/art/skills/ranger_wildrain.png",
    warden_strike = "image/art/skills/warden_strike.png",
    warden_guard = "image/art/skills/warden_guard.png",
    warden_mending = "image/art/skills/warden_mending.png",
    warden_last_hearth = "image/art/skills/warden_last_hearth.png",
    frost_breath = "image/art/skills/frost_breath.png",
    sand_spit = "image/art/skills/sand_spit.png",
    flame_burst = "image/art/skills/flame_burst.png",
    void_gaze = "image/art/skills/void_gaze.png",
    warden_smash = "image/art/skills/warden_smash.png",
    throne_wrath = "image/art/skills/throne_wrath.png",
}

-- Buff/状态徽记（透明底，128px）
---@type table<string, string>
Art.Buffs = {
    burn = "image/art/buffs/burn.png",
    ash_burn = "image/art/buffs/ash_burn.png",
    sundered = "image/art/buffs/sundered.png",
    slow = "image/art/buffs/slow.png",
    stun = "image/art/buffs/stun.png",
    root = "image/art/buffs/root.png",
    root_aura = "image/art/buffs/root_aura.png",
    enrage = "image/art/buffs/enrage.png",
    flame_absorb = "image/art/buffs/flame_absorb.png",
    molten_rage = "image/art/buffs/molten_rage.png",
    knight_last_stand = "image/art/buffs/knight_last_stand.png",
    cinder_brand = "image/art/buffs/cinder_brand.png",
    ash_resonance = "image/art/buffs/ash_resonance.png",
    miner_resonance_buff = "image/art/buffs/miner_resonance_buff.png",
    ranger_mark = "image/art/buffs/ranger_mark.png",
    ranger_momentum = "image/art/buffs/ranger_momentum.png",
    warden_guard = "image/art/buffs/warden_guard.png",
    warden_last_hearth = "image/art/buffs/warden_last_hearth.png",
    warden_fervor = "image/art/buffs/warden_fervor.png",
    warden_rend = "image/art/buffs/warden_rend.png",
}

-- 货币图标（星尘 / 余烬 / 碎片 T1–T4，透明底）
---@type table<string, string>
Art.Currency = {
    stardust = "image/art/currency/stardust.png",
    embers = "image/art/currency/embers.png",
    frag_t1 = "image/art/currency/frag_t1.png",
    frag_t2 = "image/art/currency/frag_t2.png",
    frag_t3 = "image/art/currency/frag_t3.png",
    frag_t4 = "image/art/currency/frag_t4.png",
}

-- 品质边框（中心镂空，透明底，RelicCard / 物品框可选用）
---@type table<string, string>
Art.Frames = {
    common = "image/art/frames/common.png",
    rare = "image/art/frames/rare.png",
    epic = "image/art/frames/epic.png",
    legendary = "image/art/frames/legendary.png",
}

-- 章节徽章 m01–m10（无文字；章节名由 UI 文字层渲染）
---@type table<string, string>
Art.ChapterBadges = {
    m01 = "image/art/chapters/m01.png",
    m02 = "image/art/chapters/m02.png",
    m03 = "image/art/chapters/m03.png",
    m04 = "image/art/chapters/m04.png",
    m05 = "image/art/chapters/m05.png",
    m06 = "image/art/chapters/m06.png",
    m07 = "image/art/chapters/m07.png",
    m08 = "image/art/chapters/m08.png",
    m09 = "image/art/chapters/m09.png",
    m10 = "image/art/chapters/m10.png",
}

-- 天赋徽记（按英雄 × 分支；分支内节点共用，透明底）
---@type table<string, table<string, string>>
Art.Talents = {
    knight = {
        root = "image/art/talents/knight_root.png",
        a = "image/art/talents/knight_a.png",
        b = "image/art/talents/knight_b.png",
        c = "image/art/talents/knight_c.png",
    },
    mage = {
        root = "image/art/talents/mage_root.png",
        a = "image/art/talents/mage_a.png",
        b = "image/art/talents/mage_b.png",
        c = "image/art/talents/mage_c.png",
    },
    ranger = {
        root = "image/art/talents/ranger_root.png",
        a = "image/art/talents/ranger_a.png",
        b = "image/art/talents/ranger_b.png",
        c = "image/art/talents/ranger_c.png",
    },
    warden = {
        root = "image/art/talents/warden_root.png",
        a = "image/art/talents/warden_a.png",
        b = "image/art/talents/warden_b.png",
        c = "image/art/talents/warden_c.png",
    },
}

-- 随从头像
---@type table<string, string>
Art.Followers = {
    ash_militia = "image/art/followers/ash_militia.png",
    ying = "image/art/followers/ying.png",
    militia_captain = "image/art/followers/militia_captain.png",
    tower_guard = "image/art/followers/tower_guard.png",
    caravan_guard = "image/art/followers/caravan_guard.png",
}

-- 剧情说话人 → 头像（专用 NPC 立绘待批次；先复用随从/功能图）
---@type table<string, string>
Art.Speakers = {
    ["提姆"] = Art.Followers.ash_militia,
    ["莉亚"] = Art.Followers.ash_militia,
    ["玛拉"] = Art.Followers.militia_captain,
    ["盈"] = Art.Followers.ying,
    ["萤"] = Art.Followers.ying,
    ["祭司"] = Art.Followers.militia_captain,
    ["俘虏甲"] = Art.Followers.ash_militia,
    ["俘虏乙"] = Art.Followers.ash_militia,
    ["俘虏"] = Art.Followers.ash_militia,
    ["林母"] = Art.Enemies.treant,
    ["商人"] = Art.Followers.caravan_guard,
    ["幽灵"] = Art.Enemies.miner_ghost,
    ["矿工"] = Art.Enemies.miner_ghost_foreman,
    ["商队幸存者"] = Art.Followers.caravan_guard,
    ["商队护卫"] = Art.Followers.caravan_guard,
    ["商队首领"] = Art.Followers.militia_captain,
    ["沙虫女王"] = Art.Enemies.sandworm_queen,
    ["难民"] = Art.Followers.ash_militia,
    ["老人"] = Art.Followers.militia_captain,
    ["民兵队长"] = Art.Followers.militia_captain,
    ["塔卫"] = Art.Followers.tower_guard,
    ["缄默的余影"] = Art.Enemies.silent_echo,
    ["缄默"] = Art.Enemies.silent_echo,
    ["年轻的缄默"] = Art.Enemies.silent_echo,
    ["铁匠"] = Art.Followers.militia_captain,
    ["女孩"] = Art.Followers.ying,
    ["守炉残卫"] = Art.Followers.tower_guard,
    ["守炉主脑"] = Art.Enemies.warden_prime,
    ["灰烬王座"] = Art.Enemies.throne_avatar,
    ["余烬试炼碑"] = Art.Items.emberstone,
}

-- 剧情说话人名 → 局外英雄立绘（队友台词复用 Heroes）
---@type table<string, string>
Art.HeroSpeakerNames = {
    ["骑士"] = "hero_knight",
    ["灰烬骑士"] = "hero_knight",
    ["余烬法师"] = "hero_mage",
    ["法师"] = "hero_mage",
    ["荒原游侠"] = "hero_ranger",
    ["灰烬守望者"] = "hero_warden",
}

-- 交互物 id → 图标（未列出的按 kind / itemId 推断）
---@type table<string, string>
Art.InteractById = {
    merchant = Art.Followers.caravan_guard,
    npc_villager_tim = Art.Followers.ash_militia,
    npc_villager_lyia = Art.Followers.ash_militia,
    npc_elder = Art.Followers.militia_captain,
    npc_ying = Art.Followers.ying,
    flame_orb_chest = Art.Items.flame_orb,
    emberstone_chest = Art.Items.emberstone,
}

-- UI 功能图标（透明底）
---@type table<string, string>
Art.UI = {
    home = "image/art/ui/home.png",
    campaign = "image/art/ui/campaign.png",
    heroes = "image/art/ui/heroes.png",
    relics = "image/art/ui/relics.png",
    talents = "image/art/ui/talents.png",
    codex = "image/art/ui/codex.png",
    arena = "image/art/ui/arena.png",
    daily = "image/art/ui/daily.png",
    achievements = "image/art/ui/achievements.png",
    shop = "image/art/ui/shop.png",
    settings = "image/art/ui/settings.png",
    back = "image/art/ui/back.png",
    close = "image/art/ui/close.png",
    bag = "image/art/ui/bag.png",
}

-- 属性小图标（透明底）
---@type table<string, string>
Art.Stats = {
    atk = "image/art/stats/atk.png",
    armor = "image/art/stats/armor.png",
    mr = "image/art/stats/mr.png",
    sp = "image/art/stats/sp.png",
    hp = "image/art/stats/hp.png",
    movespeed = "image/art/stats/movespeed.png",
}

--- 技能 id 可能带天赋实例后缀（fireball@knight_b1）
---@param id string|nil
---@return string|nil
function Art.SkillIcon(id)
    if not id or id == "" then return nil end
    local base = id:match("^([^@]+)") or id
    return Art.Skills[base]
end

---@param id string|nil
---@return string|nil
function Art.ItemIcon(id)
    return id and Art.Items[id] or nil
end

---@param id string|nil
---@return string|nil
function Art.RelicIcon(id)
    return id and Art.Relics[id] or nil
end

---@param id string|nil
---@return string|nil
function Art.BuffIcon(id)
    return id and Art.Buffs[id] or nil
end

---@param rarity string|nil
---@return string|nil
function Art.FrameRarity(rarity)
    if not rarity then return Art.Frames.common end
    return Art.Frames[rarity] or Art.Frames.common
end

--- missionId 如 m03_deep_mine → 章节徽章 m03
---@param missionId string|nil
---@return string|nil
function Art.ChapterBadge(missionId)
    if not missionId then return nil end
    local short = missionId:match("^(m%d+)")
    return short and Art.ChapterBadges[short] or nil
end

---@param key string|nil
---@return string|nil
function Art.UIIcon(key)
    return key and Art.UI[key] or nil
end

---@param id string|nil
---@return string|nil
function Art.AchievementIcon(id)
    return id and Art.Achievements[id] or nil
end

--- hero_knight → knight（天赋徽记键）
---@param heroId string|nil
---@return string|nil
function Art.TalentHeroKey(heroId)
    if not heroId then return nil end
    local short = heroId:match("^hero_(.+)$")
    return short
end

---@param heroId string|nil
---@param branch string|nil  A/B/C 或 root
---@return string|nil
function Art.TalentBranchIcon(heroId, branch)
    local key = Art.TalentHeroKey(heroId)
    if not key or not branch then return nil end
    local b = branch:lower()
    if b == "root" then return Art.Talents[key] and Art.Talents[key].root or nil end
    local icons = Art.Talents[key]
    return icons and icons[b] or nil
end

---@param name string|nil
---@return string|nil
function Art.SpeakerPortrait(name)
    if not name or name == "" then return nil end
    local portrait = Art.Speakers[name]
    if portrait then return portrait end
    local heroId = Art.HeroSpeakerNames[name]
    if heroId then return Art.Heroes[heroId] end
    return nil
end

---@param it { id?: string, kind?: string, itemId?: string, shopId?: string }|nil
---@return string|nil
function Art.InteractIcon(it)
    if not it then return nil end
    if it.id and Art.InteractById[it.id] then
        return Art.InteractById[it.id]
    end
    if it.itemId then
        return Art.ItemIcon(it.itemId)
    end
    if it.shopId or it.kind == "shop" then
        return Art.UI.shop
    end
    if it.kind == "npc" then
        return Art.UI.heroes
    end
    if it.kind == "escape" then
        return Art.UI.campaign
    end
    if it.kind == "lever" then
        return Art.UI.settings
    end
    if it.kind == "pickup" then
        return Art.UI.bag
    end
    return nil
end

return Art
