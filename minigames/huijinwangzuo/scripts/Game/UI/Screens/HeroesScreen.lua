-- ============================================================================
-- S11 Heroes（英雄选择，UI_DESIGN S11）
--
-- 横向卡片流（4 英雄）：立绘位 + 名字 + 定位 tag + 局外 Lv + 解锁状态。
-- 选中英雄底部展开属性概览 + 技能图标（含解锁等级）+ 遗物槽 + 天赋入口。
-- 底部主 CTA「设为出战英雄」；切换即存（无确认）。
-- 解锁条件不满足时置灰并显示条件文案（GDD 14.2）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local MetaPage = require("Game.UI.Screens.MetaPage")
local Art = require("Game.Data.Art")

local STRINGS = {
    TITLE = "英雄",
    SET_HERO = "设为出战英雄",
    CURRENT = "出战中",
    STATS = "属性",
    SKILLS = "技能",
    RELICS = "遗物",
    TALENTS = "天赋",
    LOCKED = "未解锁",
    ROLE = {
        tank = "坦克", dps = "输出", mage = "法师", support = "辅助",
    },
    STAT_LABEL = {
        maxHp = "生命", atk = "攻击", sp = "法强", armor = "护甲", mr = "魔抗",
    },
    SKILL_LOCKED = "Lv.%d 解锁",
    UNLOCK_BY_STARDUST = "星尘解锁",
}

local HeroesScreen = {}

---@param skill table
---@return string
local function SkillTag(skill)
    if skill.unlocked then return "" end
    return string.format(STRINGS.SKILL_LOCKED, skill.unlockLevel or 1)
end

function HeroesScreen.Register()
    ScreenManager.Register({
        id = "heroes",
        Build = function(ctx)
            local meta = ctx.meta or {}
            local view = meta.heroes or { cards = {}, current = nil }
            local cmd = ctx.cmd or {}

            local selected = view.current or (view.cards[1] and view.cards[1].id)
            local detailHolder = UI.Panel {
                width = "100%", flexDirection = "column", alignItems = "center", gap = 10,
            }
            local ctaHolder = UI.Panel {
                width = "100%", flexDirection = "row", justifyContent = "center",
                gap = 12, paddingTop = 6,
            }
            local cardRow = UI.Panel {
                width = "100%", flexDirection = "row", gap = 10,
                justifyContent = "center", flexWrap = "wrap",
            }

            --- 卡片
            ---@param card table
            ---@param isSelected boolean
            ---@return Panel
            local function MakeCard(card, isSelected)
                local locked = not card.unlocked
                local border = isSelected and Ember.Color("EMBER_500")
                    or Ember.Alpha(Ember.Color("ASH_600"), 190)
                local kids = {
                    UI.Panel {
                        width = 150, height = 170, borderRadius = 10,
                        backgroundColor = locked
                            and Ember.Alpha(Ember.Color("ASH_600"), 90)
                            or Ember.Alpha(Ember.Color("EMBER_600"), 70),
                        backgroundImage = card.art or Art.Heroes[card.id],
                        backgroundFit = "cover",
                        backgroundImageOpacity = locked and 0.4 or 0.82,
                        borderWidth = 2,
                        borderColor = locked and Ember.Alpha(Ember.Color("ASH_600"), 200)
                            or Ember.Color("EMBER_600"),
                        justifyContent = "flex-end", alignItems = "center",
                        paddingBottom = 8,
                        children = {
                            UI.Label {
                                text = locked and STRINGS.LOCKED or STRINGS.ROLE[card.role] or "英雄",
                                fontSize = Ember.FONT.caption, fontWeight = "bold",
                                fontColor = Ember.Color("ASH_100"),
                                backgroundColor = Ember.Alpha(Ember.C.INK_900, 220),
                                paddingHorizontal = 8, paddingVertical = 3,
                                borderRadius = 4,
                            },
                        },
                    },
                    UI.Label {
                        text = card.name, fontSize = Ember.FONT.body, fontWeight = "bold",
                        fontColor = locked and Ember.Color("ASH_300") or Ember.Color("ASH_100"),
                    },
                    UI.Label {
                        text = string.format("%s · Lv.%d",
                            STRINGS.ROLE[card.role] or tostring(card.role), card.level or 1),
                        fontSize = Ember.FONT.caption,
                        fontColor = Ember.Color("ASH_300"),
                    },
                }
                if locked and card.lockText then
                    kids[#kids + 1] = UI.Label {
                        text = card.lockText, fontSize = Ember.FONT.caption,
                        fontColor = Ember.Color("BLOOD_600"), textAlign = "center",
                        whiteSpace = "normal", maxWidth = 150,
                    }
                end

                return UI.Panel {
                    id = "heroCard_" .. card.id,
                    width = 176, padding = 12, borderRadius = Ember.SIZE.RADIUS_CARD,
                    backgroundColor = isSelected
                        and Ember.Alpha(Ember.Color("EMBER_600"), 45)
                        or Ember.Alpha(Ember.C.INK_800, 240),
                    borderWidth = isSelected and 2 or 1, borderColor = border,
                    flexDirection = "column", alignItems = "center", gap = 6,
                    pointerEvents = "auto",
                    onClick = function()
                        selected = card.id
                        Rebuild()
                    end,
                    children = kids,
                }
            end

            --- 详情区（选中英雄的属性 / 技能 / 遗物 / 天赋）
            local function RebuildDetail()
                detailHolder:ClearChildren()
                local card
                for _, c in ipairs(view.cards) do
                    if c.id == selected then card = c break end
                end
                if not card then return end

                local statChips = {}
                for _, key in ipairs({ "maxHp", "atk", "sp", "armor", "mr" }) do
                    local v = card.stats and card.stats[key] or 0
                    if v > 0 then
                        statChips[#statChips + 1] = UI.Panel {
                            flexDirection = "row", gap = 4, alignItems = "baseline",
                            paddingHorizontal = 8, paddingVertical = 3, borderRadius = 6,
                            backgroundColor = Ember.Alpha(Ember.C.INK_700, 210),
                            children = {
                                UI.Label {
                                    text = STRINGS.STAT_LABEL[key] or key,
                                    fontSize = Ember.FONT.caption,
                                    fontColor = Ember.Color("ASH_300"),
                                },
                                UI.Label {
                                    text = tostring(v), fontSize = Ember.FONT.num,
                                    fontWeight = "bold", fontColor = Ember.Color("ASH_100"),
                                },
                            },
                        }
                    end
                end

                local skillChips = {}
                for _, sk in ipairs(card.skills or {}) do
                    local tag = SkillTag(sk)
                    skillChips[#skillChips + 1] = UI.Panel {
                        width = 70, height = 70, borderRadius = 8,
                        backgroundColor = sk.unlocked
                            and Ember.Alpha({ 56, 77, 122, 255 }, 230)
                            or Ember.Alpha(Ember.C.INK_700, 230),
                        borderWidth = 1,
                        borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
                        justifyContent = "center", alignItems = "center", gap = 1,
                        children = {
                            UI.Label {
                                text = sk.name or "?", fontSize = Ember.FONT.caption,
                                fontWeight = "bold", textAlign = "center",
                                whiteSpace = "normal", maxLines = 2,
                                paddingHorizontal = 2,
                                fontColor = sk.unlocked and Ember.Color("ASH_100")
                                    or Ember.Color("ASH_300"),
                            },
                            UI.Label {
                                text = tag, fontSize = Ember.FONT.caption,
                                fontColor = Ember.Color("BLOOD_600"),
                            },
                        },
                    }
                end

                local quickBtns = {
                    UI.Button {
                        id = "heroRelicEntry", text = STRINGS.RELICS,
                        width = 118, height = 36, variant = "secondary",
                        fontSize = Ember.FONT.sub,
                        onClick = UIApp.SafeClick("heroes_relic", function()
                            if cmd.onOpenRelics then cmd.onOpenRelics() end
                        end),
                    },
                    UI.Button {
                        id = "heroTalentEntry", text = STRINGS.TALENTS,
                        width = 118, height = 36, variant = "secondary",
                        fontSize = Ember.FONT.sub,
                        onClick = UIApp.SafeClick("heroes_talent", function()
                            if cmd.onOpenTalents then cmd.onOpenTalents() end
                        end),
                    },
                }

                detailHolder:AddChild(UI.Panel {
                    width = "100%", maxWidth = 780, padding = 14,
                    borderRadius = Ember.SIZE.RADIUS_PANEL,
                    backgroundColor = Ember.Alpha(Ember.C.INK_800, 235),
                    borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 170),
                    flexDirection = "column", gap = 10,
                    children = {
                        UI.Panel {
                            flexDirection = "row", alignItems = "center", gap = 10,
                            children = {
                                MetaPage.SectionTitle(card.name),
                                UI.Label {
                                    text = card.title or "", fontSize = Ember.FONT.caption,
                                    fontColor = Ember.Alpha(Ember.Color("ASH_300"), 210),
                                    flexGrow = 1, flexShrink = 1, maxLines = 1,
                                },
                            },
                        },
                        UI.Panel {
                            flexDirection = "row", gap = 6, flexWrap = "wrap",
                            children = statChips,
                        },
                        UI.Panel {
                            flexDirection = "row", gap = 6, alignItems = "center",
                            flexWrap = "wrap",
                            children = skillChips,
                        },
                        UI.Panel {
                            flexDirection = "row", gap = 8, marginTop = 2,
                            children = quickBtns,
                        },
                    },
                })
            end

            --- CTA 区
            local function RebuildCta()
                ctaHolder:ClearChildren()
                local card
                for _, c in ipairs(view.cards) do
                    if c.id == selected then card = c break end
                end
                if not card then return end

                local isCurrent = card.id == view.current
                if isCurrent then
                    ctaHolder:AddChild(UI.Label {
                        text = STRINGS.CURRENT, fontSize = Ember.FONT.body,
                        fontWeight = "bold", fontColor = Ember.Color("MOSS_500"),
                        height = Ember.SIZE.CTA_H_META, width = 300,
                        textAlign = "center", verticalAlign = "middle",
                    })
                else
                    ctaHolder:AddChild(UI.Button {
                        id = "heroSetBtn",
                        text = card.unlocked and STRINGS.SET_HERO or STRINGS.UNLOCK_BY_STARDUST,
                        width = 300, height = Ember.SIZE.CTA_H_META,
                        variant = card.unlocked and "primary" or "secondary",
                        fontSize = Ember.FONT.body, fontWeight = "bold",
                        onClick = UIApp.SafeClick("heroes_set", function()
                            if cmd.onSetHero then
                                local ok, reason = cmd.onSetHero(card.id)
                                if ok then
                                    view.current = card.id
                                    Rebuild()
                                elseif reason == "stardust" then
                                    UIApp.Toast("星尘不足", "warn")
                                elseif reason == "locked" then
                                    UIApp.Toast(card.lockText or STRINGS.LOCKED, "warn")
                                end
                            end
                        end),
                    })
                end
            end

            --- 全部重建
            local okOverwrite = view
            function Rebuild()
                cardRow:ClearChildren()
                for _, card in ipairs(view.cards) do
                    cardRow:AddChild(MakeCard(card, card.id == selected))
                end
                RebuildDetail()
                RebuildCta()
            end

            local root = MetaPage.Build({
                title = STRINGS.TITLE,
                stardust = meta.stardust,
                onBack = function()
                    if cmd.onBack then cmd.onBack() end
                end,
                body = {
                    cardRow,
                    detailHolder,
                    ctaHolder,
                },
            })

            -- 首次构建
            Rebuild()

            return root, {
                OnShow = function() UIApp.ToastSetPosition("top") end,
                OnHide = function() UIApp.ToastSetPosition("bottom") end,
            }
        end,
    })
end

return HeroesScreen