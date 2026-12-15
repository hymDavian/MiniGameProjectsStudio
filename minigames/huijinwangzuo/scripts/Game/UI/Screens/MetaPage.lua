-- ============================================================================
-- B3 Meta 子页共用骨架
--
-- 压栈式全屏子页的统一外框：顶部「‹ 返回 + 标题 + 右侧货币」+ 内容区。
-- 各子页只提供内容与返回回调；样式全部走 EmberTheme（H4）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local UIApp = require("Game.UI.UIApp")
local Art = require("Game.Data.Art")

local MetaPage = {}

---@class MetaPageSpec
---@field title string
---@field stardust integer|nil
---@field fragments table|nil      { [1]=n, [2]=n, [3]=n, [4]=n }
---@field onBack fun()
---@field body Widget[]           内容区子节点（纵向排列）
---@field backgroundImage string|nil
---@field backgroundImageOpacity number|nil
---@field backgroundColor RGBAColor|nil
---@field headerBackdrop boolean|nil
---@field bind table|nil          写出 title / back，供同屏切换文案

--- 构建标准 Meta 子页外框
---@param spec MetaPageSpec
---@return Panel root
function MetaPage.Build(spec)
    local rightChips = {}
    if spec.stardust then
        rightChips[#rightChips + 1] = UI.Panel {
            flexDirection = "row", alignItems = "center", gap = 6,
            paddingHorizontal = 10, paddingVertical = 5, borderRadius = 8,
            backgroundColor = Ember.Alpha(Ember.C.INK_700, 200),
            children = {
                UI.Label {
                    text = "星尘", fontSize = Ember.FONT.caption,
                    fontColor = Ember.Color("STAR_400"),
                },
                UI.Label {
                    text = tostring(spec.stardust), fontSize = Ember.FONT.num,
                    fontWeight = "bold", fontColor = Ember.Color("STAR_400"),
                },
            },
        }
    end
    if spec.fragments then
        local fragKids = {}
        for tier = 1, 4 do
            local n = spec.fragments[tier]
            if n and n > 0 then
                local icon = Art.Currency["frag_t" .. tier]
                local chipKids = {}
                if icon then
                    chipKids[#chipKids + 1] = UI.Panel {
                        width = 18, height = 18,
                        backgroundImage = icon, backgroundFit = "contain",
                        backgroundImageOpacity = 0.95,
                    }
                end
                chipKids[#chipKids + 1] = UI.Label {
                    text = tostring(n), fontSize = Ember.FONT.caption,
                    fontWeight = "bold", fontColor = Ember.Color("GOLD_500"),
                }
                fragKids[#fragKids + 1] = UI.Panel {
                    flexDirection = "row", alignItems = "center", gap = 4,
                    paddingHorizontal = 6, paddingVertical = 4, borderRadius = 6,
                    backgroundColor = Ember.Alpha(Ember.C.INK_700, 190),
                    children = chipKids,
                }
            end
        end
        if #fragKids > 0 then
            rightChips[#rightChips + 1] = UI.Panel {
                flexDirection = "row", alignItems = "center", gap = 6,
                children = fragKids,
            }
        end
    end

    local backBtn = UI.Button {
        id = "metaBack", text = "‹ 返回", width = 92, height = 34,
        variant = "secondary", fontSize = Ember.FONT.sub,
        paddingHorizontal = 0,
        onClick = UIApp.SafeClick("meta_back", function()
            if spec.onBack then spec.onBack() end
        end),
    }
    local titleLabel = UI.Label {
        text = spec.title, fontSize = Ember.FONT.h1, fontWeight = "bold",
        fontColor = Ember.Color("ASH_100"), letterSpacing = 1,
        flexGrow = 1,
    }
    local header = UI.Panel {
        width = "100%", height = Ember.SIZE.HEADER_H,
        flexDirection = "row", alignItems = "center", gap = 12,
        paddingHorizontal = Ember.SIZE.SAFE,
        backgroundColor = spec.headerBackdrop and Ember.Alpha(Ember.C.INK_800, 220) or nil,
        children = { backBtn, titleLabel },
    }
    for _, w in ipairs(rightChips) do header:AddChild(w) end

    local body = UI.Panel {
        width = "100%", flexGrow = 1, flexShrink = 1,
        flexDirection = "column", alignItems = "center", gap = 10,
        paddingHorizontal = Ember.SIZE.SAFE, paddingBottom = Ember.SIZE.SAFE,
        children = spec.body,
    }

    local rootSpec = {
        width = "100%", height = "100%",
        backgroundColor = spec.backgroundColor or Ember.Color("INK_900"),
        flexDirection = "column",
        children = { header, body },
    }
    if spec.backgroundImage then
        rootSpec.backgroundImage = spec.backgroundImage
        rootSpec.backgroundFit = "cover"
        rootSpec.backgroundImageOpacity = spec.backgroundImageOpacity or 1
    end
    local root = UI.Panel(rootSpec)
    if spec.bind then
        spec.bind.title = titleLabel
        spec.bind.back = backBtn
    end
    return root
end

--- 通用区块标题（左侧 EMBER_600 竖条）
---@param text string
---@return Panel
function MetaPage.SectionTitle(text)
    return UI.Panel {
        flexDirection = "row", alignItems = "center", gap = 8,
        children = {
            UI.Panel {
                width = 3, height = 14, borderRadius = 2,
                backgroundColor = Ember.Color("EMBER_600"),
            },
            UI.Label {
                text = text, fontSize = Ember.FONT.sub, fontWeight = "bold",
                fontColor = Ember.Color("ASH_100"),
            },
        },
    }
end

return MetaPage