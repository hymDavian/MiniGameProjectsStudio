-- ============================================================================
-- S13 Codex（遗物图鉴与合成，UI_DESIGN S13）
--
-- 收集度总览：已拥有 X / 总数，按 tier 四行进度条。
-- 合成区：tier 选择 → 该 tier 未拥有遗物列表 → 选中 → 显示碎片余额与消耗
-- （T1×10 / T2×25 / T3×60 / T4×150）→ CTA「合成」。
-- 已拥有则合成按钮置灰文案「已拥有」（GDD 14.4.4）。
-- 合成成功走 O04 RewardPop 弹出遗物卡（品质色光效）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local MetaPage = require("Game.UI.Screens.MetaPage")

local STRINGS = {
    TITLE = "遗物图鉴",
    COLLECTED = "已拥有 %d / %d",
    TIER_PROGRESS = "T%d  %d / %d",
    SYNTH = "合成",
    OWNED = "已拥有",
    NEED_FRAGMENTS = "T%d 碎片 %d / %d",
    FRAGMENTS_SHORT = "碎片不足",
    SYNTH_OK = "合成成功：%s",
    SELECT_HINT = "选择一个遗物查看详情",
    COST = "消耗 T%d 碎片 ×%d",
}

local CodexScreen = {}

function CodexScreen.Register()
    ScreenManager.Register({
        id = "codex",
        Build = function(ctx)
            local meta = ctx.meta or {}
            local view = meta.codex or { tiers = {}, ownedCount = 0, totalCount = 0 }
            local cmd = ctx.cmd or {}

            local activeTier = 1
            ---@type table|nil
            local selectedEntry = nil
            local listHolder = UI.Panel {
                width = "100%", flexDirection = "column", gap = 8, alignItems = "center",
            }
            local detailHolder = UI.Panel {
                width = "100%", alignItems = "center",
            }
            local tierBtns = {}
            local RebuildDetail   -- 前向声明：RebuildList 的点击回调需要它

            --- 找到某 tier 的桶
            ---@param tier integer
            ---@return table|nil
            local function Bucket(tier)
                for _, b in ipairs(view.tiers) do
                    if b.tier == tier then return b end
                end
                return nil
            end

            --- 重建列表
            local function RebuildList()
                listHolder:ClearChildren()
                local bucket = Bucket(activeTier)
                if not bucket then return end
                for _, entry in ipairs(bucket.entries) do
                    local rarity = Ember.RarityColor(entry.rarity)
                    local isSelected = selectedEntry and selectedEntry.id == entry.id
                    listHolder:AddChild(UI.Panel {
                        id = "codexRow_" .. entry.id,
                        width = "100%", maxWidth = 720, flexDirection = "row",
                        alignItems = "center", gap = 10, padding = 10,
                        borderRadius = Ember.SIZE.RADIUS_CARD,
                        backgroundColor = isSelected
                            and Ember.Alpha(Ember.Color("EMBER_600"), 40)
                            or Ember.Alpha(Ember.C.INK_800, 235),
                        borderWidth = isSelected and 2 or 1,
                        borderColor = entry.owned and Ember.Alpha(rarity, 160)
                            or Ember.Alpha(Ember.Color("ASH_600"), 170),
                        pointerEvents = "auto",
                        onClick = function()
                            selectedEntry = entry
                            RebuildList()
                            RebuildDetail()
                        end,
                        children = {
                            UI.Panel {
                                width = 48, height = 48, borderRadius = 8,
                                backgroundColor = Ember.Alpha(Ember.C.INK_900, 210),
                                backgroundImage = entry.art,
                                backgroundFit = "cover",
                                backgroundImageOpacity = entry.art and 0.9 or 0,
                                borderWidth = 1,
                                borderColor = entry.owned and rarity
                                    or Ember.Alpha(Ember.Color("ASH_600"), 200),
                            },
                            UI.Panel {
                                flexDirection = "column", gap = 2,
                                flexGrow = 1, flexShrink = 1,
                                children = {
                                    UI.Label {
                                        text = entry.name, fontSize = Ember.FONT.body,
                                        fontWeight = "bold",
                                        fontColor = entry.owned and rarity
                                            or Ember.Color("ASH_100"),
                                    },
                                    UI.Label {
                                        text = entry.description or "",
                                        fontSize = Ember.FONT.caption,
                                        fontColor = Ember.Color("ASH_300"),
                                        maxLines = 2, whiteSpace = "normal",
                                    },
                                },
                            },
                            UI.Label {
                                text = entry.owned and "已拥有" or "未获得",
                                fontSize = Ember.FONT.caption,
                                fontColor = entry.owned and Ember.Color("MOSS_500")
                                    or Ember.Alpha(Ember.Color("ASH_300"), 190),
                            },
                        },
                    })
                end
            end

            --- 重建详情 + 合成按钮
            function RebuildDetail()
                detailHolder:ClearChildren()
                if not selectedEntry then
                    detailHolder:AddChild(UI.Label {
                        text = STRINGS.SELECT_HINT, fontSize = Ember.FONT.sub,
                        fontColor = Ember.Color("ASH_300"),
                    })
                    return
                end

                local bucket = Bucket(activeTier)
                local cost = bucket and bucket.cost or 0
                local have = bucket and bucket.fragments or 0
                local owned = selectedEntry.owned
                local canSynth = (not owned) and have >= cost

                ---@type Widget[]
                local kids = {
                    UI.Label {
                        text = selectedEntry.name, fontSize = Ember.FONT.h2,
                        fontWeight = "bold",
                        fontColor = Ember.RarityColor(selectedEntry.rarity),
                    },
                    UI.Label {
                        text = selectedEntry.description or "",
                        fontSize = Ember.FONT.sub, fontColor = Ember.Color("ASH_300"),
                        whiteSpace = "normal", maxLines = 3, textAlign = "center",
                    },
                }

                if not owned then
                    kids[#kids + 1] = UI.Label {
                        text = string.format(STRINGS.COST, activeTier, cost),
                        fontSize = Ember.FONT.caption,
                        fontColor = canSynth and Ember.Color("GOLD_500")
                            or Ember.Color("BLOOD_600"),
                    }
                    kids[#kids + 1] = UI.Label {
                        text = string.format(STRINGS.NEED_FRAGMENTS, activeTier, have, cost),
                        fontSize = Ember.FONT.caption,
                        fontColor = Ember.Color("ASH_300"),
                    }
                end

                local ctaText
                if owned then
                    ctaText = STRINGS.OWNED
                elseif canSynth then
                    ctaText = STRINGS.SYNTH
                else
                    ctaText = STRINGS.FRAGMENTS_SHORT
                end

                kids[#kids + 1] = UI.Button {
                    id = "codexSynthBtn",
                    text = ctaText, width = 260, height = Ember.SIZE.CTA_H_META,
                    variant = canSynth and "primary" or "secondary",
                    fontSize = Ember.FONT.body, fontWeight = "bold",
                    disabled = not canSynth,
                    onClick = UIApp.SafeClick("codex_synth", function()
                        if owned or not canSynth then return end
                        if cmd.onSynthRelic then
                            local ok, reason = cmd.onSynthRelic(selectedEntry.id)
                            if ok then
                                -- O04 奖励弹出（品质色）
                                UIApp.RewardPop({
                                    { name = selectedEntry.name, amount = "已合成",
                                      rarity = selectedEntry.rarity, tag = "NEW" },
                                })
                                UIApp.Toast(string.format(STRINGS.SYNTH_OK, selectedEntry.name), "success")
                                CodexScreen.Refresh(ctx)
                            elseif reason == "fragments" then
                                UIApp.Toast(STRINGS.FRAGMENTS_SHORT, "warn")
                            elseif reason == "owned" then
                                UIApp.Toast(STRINGS.OWNED, "info")
                            end
                        end
                    end),
                }

                detailHolder:AddChild(UI.Panel {
                    width = "100%", maxWidth = 720, padding = 14,
                    borderRadius = Ember.SIZE.RADIUS_PANEL,
                    backgroundColor = Ember.Alpha(Ember.C.INK_800, 240),
                    borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
                    flexDirection = "column", alignItems = "center", gap = 8,
                    children = kids,
                })
            end

            --- tier 页签按钮
            local function RefreshTierButtons()
                for tier, btn in pairs(tierBtns) do
                    btn:SetVariant(tier == activeTier and "primary" or "secondary")
                end
            end

            local tierRow = UI.Panel { flexDirection = "row", gap = 8 }
            for tier = 1, 4 do
                local t = tier
                tierBtns[t] = UI.Button {
                    id = "codexTier" .. t, text = "T" .. t,
                    width = 74, height = 36, variant = "secondary",
                    fontSize = Ember.FONT.sub,
                    onClick = UIApp.SafeClick("codex_tier" .. t, function()
                        activeTier = t
                        selectedEntry = nil
                        RefreshTierButtons()
                        RebuildList()
                        RebuildDetail()
                    end),
                }
                tierRow:AddChild(tierBtns[t])
            end

            -- 收集度总览
            local progressRows = {}
            for _, bucket in ipairs(view.tiers) do
                local ratio = bucket.total > 0 and (bucket.owned / bucket.total) or 0
                progressRows[#progressRows + 1] = UI.Panel {
                    width = "100%", maxWidth = 720,
                    flexDirection = "row", alignItems = "center", gap = 10,
                    children = {
                        UI.Label {
                            text = string.format("T%d", bucket.tier),
                            fontSize = Ember.FONT.caption, fontWeight = "bold",
                            fontColor = Ember.Color("ASH_300"), width = 26,
                        },
                        UI.ProgressBar {
                            width = 260, height = 6, value = ratio, borderRadius = 3,
                            trackBgColor = Ember.Alpha(Ember.Color("ASH_600"), 170),
                            fillColor = Ember.Color("EMBER_500"),
                        },
                        UI.Label {
                            text = string.format("%d / %d", bucket.owned, bucket.total),
                            fontSize = Ember.FONT.caption,
                            fontColor = Ember.Color("ASH_300"),
                        },
                        UI.Label {
                            text = string.format("碎片 %d", bucket.fragments or 0),
                            fontSize = Ember.FONT.caption,
                            fontColor = Ember.Color("GOLD_500"),
                        },
                    },
                }
            end

            local root = MetaPage.Build({
                title = STRINGS.TITLE,
                stardust = meta.stardust,
                onBack = function()
                    if cmd.onBack then cmd.onBack() end
                end,
                body = {
                    UI.Label {
                        text = string.format(STRINGS.COLLECTED,
                            view.ownedCount, view.totalCount),
                        fontSize = Ember.FONT.h2, fontWeight = "bold",
                        fontColor = Ember.Color("EMBER_200"),
                    },
                    UI.Panel {
                        width = "100%", flexDirection = "column",
                        alignItems = "center", gap = 5,
                        children = progressRows,
                    },
                    MetaPage.SectionTitle(STRINGS.SYNTH),
                    tierRow,
                    listHolder,
                    detailHolder,
                },
            })

            RefreshTierButtons()
            RebuildList()
            RebuildDetail()

            return root, {
                OnShow = function() UIApp.ToastSetPosition("top") end,
                OnHide = function() UIApp.ToastSetPosition("bottom") end,
            }
        end,
    })
end

--- 数据变更后刷新当前屏
---@param ctx table UICtx
function CodexScreen.Refresh(ctx)
    local cmd = ctx.cmd or {}
    if cmd.onRefreshMetaView then cmd.onRefreshMetaView() end
    UIApp.RefreshCurrentScreen(UIApp.GetCtx() or ctx)
end

return CodexScreen