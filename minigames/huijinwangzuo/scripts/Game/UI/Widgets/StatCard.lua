-- ============================================================================
-- 状态卡（UI_DESIGN S20「状态卡」）
--
-- 英雄名 + 血/蓝条（伤害白条残影 0.4s 追赶）+ 金币 + 随从存活数。
-- 低血 <30%：血条脉动 + 卡面红晕（GDD 3.5 屏幕受击落地于此）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local StatCard = {}

local GHOST_DELAY = 0.25
local GHOST_CATCH = 0.4
local LOW_HP = 0.30
local PULSE_PERIOD = 1.2

---@class StatCardCtrl
---@field root Panel
---@field Update fun(dt: number, hero: table, followers: table, target: table|nil)

---@return StatCardCtrl
function StatCard.Build()
    local hpRatio, hpGhost, ghostTimer = 1.0, 1.0, 0.0
    local pulseT = 0.0

    local nameLabel = UI.Label {
        text = "", fontSize = Ember.FONT.h2, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"),
    }
    local levelLabel = UI.Label {
        text = "Lv.1", fontSize = Ember.FONT.sub, fontWeight = "bold",
        fontColor = Ember.Color("EMBER_200"),
    }
    local hpText = UI.Label {
        text = "", fontSize = Ember.FONT.caption, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"),
        position = "absolute", left = 6, top = 0,
    }
    local hpFill = UI.Panel {
        height = 10, width = 188, borderRadius = 5,
        backgroundColor = Ember.Color("BLOOD_600"),
        position = "absolute", left = 0, top = 0,
    }
    local hpGhostFill = UI.Panel {
        height = 10, width = 188, borderRadius = 5,
        backgroundColor = Ember.Alpha(Ember.Color("ASH_100"), 110),
        position = "absolute", left = 0, top = 0,
    }
    local hpTrack = UI.Panel {
        width = 188, height = 10, borderRadius = 5,
        backgroundColor = Ember.Alpha(Ember.Color("ASH_600"), 200),
        children = { hpGhostFill, hpFill, hpText },
    }

    local mpFill = UI.Panel {
        height = 6, width = 188, borderRadius = 3,
        backgroundColor = Ember.Color("STEEL_500"),
    }
    local mpTrack = UI.Panel {
        width = 188, height = 6, borderRadius = 3,
        backgroundColor = Ember.Alpha(Ember.Color("ASH_600"), 160),
        children = { mpFill },
    }

    local goldLabel = UI.Label {
        text = "0", fontSize = Ember.FONT.num, fontWeight = "bold",
        fontColor = Ember.Color("GOLD_500"),
    }
    local followerLabel = UI.Label {
        text = "随从 0/0", fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("ASH_300"),
    }
    local targetPortrait = UI.Panel {
        width = 38, height = 38, borderRadius = 19,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 235),
        backgroundFit = "cover", backgroundImageOpacity = 0.95,
        borderWidth = 1, borderColor = Ember.Color("BLOOD_600"),
    }
    local targetName = UI.Label {
        text = "", fontSize = Ember.FONT.sub, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"), maxLines = 1,
    }
    local targetLevel = UI.Label {
        text = "", fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("ASH_300"),
    }
    local targetHpFill = UI.Panel {
        width = 116, height = 5, borderRadius = 3,
        backgroundColor = Ember.Color("BLOOD_600"),
    }
    local targetHpTrack = UI.Panel {
        width = 116, height = 5, borderRadius = 3,
        backgroundColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
        children = { targetHpFill },
    }
    local targetCard = UI.Panel {
        id = "targetPortraitCard", width = "100%", padding = 6,
        borderRadius = 8, backgroundColor = Ember.Alpha(Ember.C.INK_900, 215),
        borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("BLOOD_600"), 140),
        flexDirection = "row", alignItems = "center", gap = 7,
        visible = false,
        children = {
            targetPortrait,
            UI.Panel {
                flexDirection = "column", gap = 3,
                flexGrow = 1, flexShrink = 1,
                children = {
                    UI.Panel {
                        flexDirection = "row", justifyContent = "space-between",
                        alignItems = "center", gap = 4,
                        children = { targetName, targetLevel },
                    },
                    targetHpTrack,
                },
            },
        },
    }

    local root = UI.Panel {
        width = 212, padding = 10, borderRadius = Ember.SIZE.RADIUS_CARD,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 205),
        borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 150),
        flexDirection = "column", gap = 5,
        children = {
            UI.Panel {
                flexDirection = "row", justifyContent = "space-between",
                alignItems = "flex-end",
                children = { nameLabel, levelLabel },
            },
            hpTrack,
            mpTrack,
            UI.Panel {
                flexDirection = "row", justifyContent = "space-between",
                children = {
                    UI.Panel {
                        flexDirection = "row", gap = 4, alignItems = "center",
                        children = {
                            UI.Label {
                                text = "金", fontSize = Ember.FONT.caption,
                                fontColor = Ember.Color("GOLD_500"),
                            },
                            goldLabel,
                        },
                    },
                    followerLabel,
                },
            },
            targetCard,
        },
    }

    ---@type StatCardCtrl
    local ctrl = { root = root, Update = function() end }

    ---@param dt number
    ---@param hero table
    ---@param followers table
    ---@param target table|nil
    function ctrl.Update(dt, hero, followers, target)
        local maxHp = math.max(1, hero.maxHp)
        hpRatio = math.max(0, math.min(1, hero.hp / maxHp))

        -- 主条即时变化；白条延迟 0.25s 后按 0.4s 追赶到当前值
        if hpRatio > hpGhost then
            hpGhost = hpRatio
            ghostTimer = 0
        else
            ghostTimer = ghostTimer + dt
            if ghostTimer >= GHOST_DELAY then
                local step = dt / GHOST_CATCH
                hpGhost = math.max(hpRatio, hpGhost - step)
            end
        end

        hpFill:SetWidth(math.max(0, 188 * hpRatio))
        hpGhostFill:SetWidth(math.max(0, 188 * hpGhost))
        hpText:SetText(string.format("%d / %d", math.floor(hero.hp), math.floor(maxHp)))

        local mpRatio = hero.maxMp > 0 and math.max(0, math.min(1, hero.mp / hero.maxMp)) or 0
        mpFill:SetWidth(math.max(0, 188 * mpRatio))

        nameLabel:SetText(hero.name)
        levelLabel:SetText("Lv." .. tostring(hero.level))
        goldLabel:SetText(tostring(hero.gold))
        followerLabel:SetText(string.format("随从 %d/%d",
            followers.alive or 0, followers.total or 0))

        if target then
            local ratio = (target.maxHp or 0) > 0
                and math.max(0, math.min(1, target.hp / target.maxHp)) or 0
            local portrait = target.art
            local hasPortrait = portrait ~= nil and portrait ~= ""
            targetPortrait:SetBackgroundImage(hasPortrait and portrait or nil)
            targetPortrait:SetStyle({ backgroundImageOpacity = hasPortrait and 0.95 or 0 })
            targetName:SetText(target.name or "")
            targetLevel:SetText("Lv." .. tostring(target.level or 1))
            targetHpFill:SetWidth(math.max(0, 116 * ratio))
            targetCard:SetVisible(true)
        else
            targetCard:SetVisible(false)
        end

        -- 低血脉动（1.2s 周期）+ 卡面红晕
        local low = hpRatio < LOW_HP
        if low then
            pulseT = pulseT + dt
            local phase = (math.sin(pulseT / PULSE_PERIOD * math.pi * 2) + 1) * 0.5
            local alpha = math.floor(120 + phase * 110)
            hpFill:SetBackgroundColor(Ember.Alpha(Ember.Color("BLOOD_600"), alpha))
            root:SetBorderColor(Ember.Alpha(Ember.Color("BLOOD_600"), math.floor(90 + phase * 120)))
        else
            pulseT = 0
            hpFill:SetBackgroundColor(Ember.Color("BLOOD_600"))
            root:SetBorderColor(Ember.Alpha(Ember.Color("ASH_600"), 150))
        end
    end

    return ctrl
end

return StatCard