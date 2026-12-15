-- ============================================================================
-- 槽位与网格（UI_DESIGN §3.4「槽位」）
--
-- 56×56（Meta）/ 64×64（HUD），圆角 8；品质边框 2px；充能角标右下。
-- SlotGrid 用于背包 5×2 网格与遗物列表，固定列数手动分行（不依赖 flexWrap）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")

local SlotGrid = {}

--- 取字符串首字符（UTF-8 安全，程序化图标占位）
---@param s string
---@return string
local function FirstChar(s)
    if not s or s == "" then return "?" end
    local off = utf8.offset(s, 2)
    return off and string.sub(s, 1, off - 1) or s
end

---@class SlotSpec
---@field name string
---@field rarity string|nil
---@field charges number|nil         -1 = 无限
---@field count integer|nil           堆叠数量（>1 时优先显示数量角标）
---@field questLocked boolean|nil    任务物品锁角标
---@field empty boolean|nil
---@field onClick fun()|nil
---@field selected boolean|nil
---@field icon string|nil
---@field frame string|nil

--- 单个槽位
---@param spec SlotSpec
---@param size integer|nil
---@return Panel
function SlotGrid.Slot(spec, size)
    local s = size or Ember.SIZE.SLOT_META
    local rarity = spec.rarity or "common"
    local color = Ember.RarityColor(rarity)
    local kids = {}

    if not spec.empty then
        local hasIcon = spec.icon and spec.icon ~= ""
        kids[#kids + 1] = UI.Label {
            text = FirstChar(spec.name), fontSize = Ember.FONT.h1, fontWeight = "bold",
            fontColor = Ember.Color("ASH_100"), textAlign = "center",
            visible = not hasIcon,
        }
        if spec.frame and spec.frame ~= "" then
            kids[#kids + 1] = UI.Panel {
                position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
                backgroundImage = spec.frame, backgroundFit = "fill",
                backgroundImageOpacity = 0.88, pointerEvents = "none",
            }
        end
        if spec.charges ~= nil or (spec.count ~= nil and spec.count > 1) then
            -- 堆叠数量优先；单件消耗品显示充能
            local text
            if spec.count ~= nil and spec.count > 1 then
                text = tostring(spec.count)
            else
                text = spec.charges ~= nil and (spec.charges < 0 and "∞" or tostring(spec.charges)) or ""
            end
            if text ~= "" then
                kids[#kids + 1] = UI.Label {
                    text = text, fontSize = Ember.FONT.caption, fontWeight = "bold",
                    fontColor = Ember.Color("ASH_100"),
                    position = "absolute", right = 3, bottom = 1,
                    backgroundColor = Ember.Alpha(Ember.C.INK_900, 200),
                    paddingHorizontal = 3, borderRadius = 3,
                }
            end
        end
        if spec.questLocked then
            kids[#kids + 1] = UI.Label {
                text = "锁", fontSize = Ember.FONT.caption, fontWeight = "bold",
                fontColor = Ember.Color("INK_900"),
                position = "absolute", left = 2, top = 1,
                backgroundColor = Ember.Color("GOLD_500"),
                paddingHorizontal = 3, borderRadius = 3,
            }
        end
    end

    local slot = UI.Panel {
        width = s, height = s, borderRadius = Ember.SIZE.RADIUS_SLOT,
        backgroundColor = spec.empty and Ember.Alpha(Ember.C.INK_700, 200)
            or Ember.Alpha(Ember.C.INK_700, 245),
        backgroundImage = (not spec.empty) and spec.icon or nil,
        backgroundFit = "cover",
        backgroundImageOpacity = spec.icon and 0.9 or 0,
        borderWidth = spec.empty and 1 or 2,
        borderColor = spec.empty and Ember.Alpha(Ember.Color("ASH_600"), 190)
            or (spec.selected and Ember.Color("EMBER_500") or color),
        justifyContent = "center", alignItems = "center",
        pointerEvents = spec.onClick and "auto" or "none",
        onClick = spec.onClick,
        children = kids,
    }
    return slot
end

--- 槽位网格：固定列数，按行拆（列表长度不足时补空槽）
---@param specs SlotSpec[]
---@param opts { columns: integer|nil, size: integer|nil, gap: integer|nil, maxSlots: integer|nil, onEmptyClick: (fun(index: integer)|nil) }
---@return Panel
function SlotGrid.Build(specs, opts)
    opts = opts or {}
    local cols = opts.columns or 5
    local size = opts.size or Ember.SIZE.SLOT_META
    local gap = opts.gap or 8
    local total = math.max(opts.maxSlots or #specs, #specs)

    local grid = UI.Panel { flexDirection = "column", gap = gap }
    local i = 1
    while i <= total do
        local row = UI.Panel { flexDirection = "row", gap = gap }
        for _ = 1, cols do
            if i > total then break end
            ---@type SlotSpec
            local spec = specs[i]
            if not spec then
                spec = { name = "", empty = true }
            end
            if spec.empty and not spec.onClick and opts.onEmptyClick then
                local idx = i
                spec.onClick = function() opts.onEmptyClick(idx) end
            end
            row:AddChild(SlotGrid.Slot(spec, size))
            i = i + 1
        end
        grid:AddChild(row)
    end
    return grid
end

return SlotGrid