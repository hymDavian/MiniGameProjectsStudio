-- ============================================================================
-- 关键帧动画数据（ENG-021 / ENG-025-final）
--
-- 程序化作底 + 稀疏关键帧覆盖层（overlay）：只存被编辑过的骨骼，未编辑骨骼
-- 继续走 AnimProfiles 程序化曲线。数据结构按 heroId → action → keys 组织，
-- keys 按 k 升序；骨骼名一律用 canonical 真名（Bone.name），别名不重复存。
--
-- 固定资产：scripts/Game/Data/AnimKeyframesPreset.lua（Lua 静态表，与 ById 同构）
-- 在模块加载时幂等合并进 ById 作为内置默认；调试台 EnsureFor 与正式游戏读同一份
-- 数据。调试台存帧只改内存副本，靠「导出固定资产」复制到剪贴板后人工固化；
-- 运行时不写文件、不进玩家存档。
-- ============================================================================

local Preset = require("Game.Data.AnimKeyframesPreset")

local AnimKeyframes = {}

---@type table<string, table<string, {keys: table[]}>>
AnimKeyframes.ById = {}

--- 取某英雄的关键帧集。返回的是内部可编辑表（调试台直接改）；正式游戏只读 Apply。
---@param heroId string|nil
---@return table|nil { [action] = { keys = {...} } }
function AnimKeyframes.For(heroId)
    if not heroId then return nil end
    local set = AnimKeyframes.ById[heroId]
    if not set then return nil end
    return set
end

--- 运行时注入/替换某 hero 某 action 的关键帧列表。keys 按 k 升序排列。
---@param heroId string
---@param action string
---@param keys table[] 每项 {k=number, bones={ [canonicalName]={rot={w,x,y,z},pos={x,y,z}} }}
function AnimKeyframes.Register(heroId, action, keys)
    if not heroId or not action then return end
    local set = AnimKeyframes.ById[heroId]
    if not set then set = {}; AnimKeyframes.ById[heroId] = set end
    table.sort(keys, function(a, b) return (a.k or 0) < (b.k or 0) end)
    set[action] = { keys = keys }
end

--- 清空某 hero 某 action 的关键帧（action 省略则清整个 hero）。
---@param heroId string
---@param action string|nil
function AnimKeyframes.Clear(heroId, action)
    if not heroId then return end
    if action then
        local set = AnimKeyframes.ById[heroId]
        if set then set[action] = nil end
    else
        AnimKeyframes.ById[heroId] = nil
    end
end

--- 取 ById 中的英雄关键帧表引用，不存在则创建空表。供调试台工作副本直接引用。
---@param heroId string|nil
---@return table|nil
function AnimKeyframes.EnsureFor(heroId)
    if not heroId then return nil end
    local set = AnimKeyframes.ById[heroId]
    if not set then
        set = {}
        AnimKeyframes.ById[heroId] = set
    end
    return set
end

-- ============================================================================
-- 固定资产 preset（Lua 静态表，非存档）
-- ============================================================================

--- 把 Preset 幂等合并进 ById：ById[hero] 不存在时直接引用 preset 表；
--- 已存在时不覆盖任何 action，只补缺失 action。重复调用结果不变。
---@return table ById
function AnimKeyframes.MergePreset()
    for heroId, presetSet in pairs(Preset or {}) do
        if type(presetSet) == "table" then
            local set = AnimKeyframes.ById[heroId]
            if not set then
                AnimKeyframes.ById[heroId] = presetSet
            else
                for action, entry in pairs(presetSet) do
                    if set[action] == nil then set[action] = entry end
                end
            end
        end
    end
    return AnimKeyframes.ById
end

AnimKeyframes.MergePreset()

-- ---------------------------------------------------------------------------
-- ExportLua：把当前 ById 序列化为完整合法的 Lua 模块文本（人工粘贴固化）
-- ---------------------------------------------------------------------------

local function Quote(s)
    return string.format("[%q]", tostring(s))
end

local function Num(v, fmt)
    return string.format(fmt, tonumber(v) or 0)
end

local function Array(t, fmt)
    local out = {}
    if type(t) == "table" then
        for i = 1, #t do out[#out + 1] = Num(t[i], fmt) end
    end
    return "{ " .. table.concat(out, ", ") .. " }"
end

local function SortedKeys(t)
    local out = {}
    for k in pairs(t or {}) do out[#out + 1] = k end
    table.sort(out, function(a, b) return tostring(a) < tostring(b) end)
    return out
end

--- 序列化 ById 选中英雄为 `return { ... }` Lua 模块文本。
--- heroIds 为 nil 导出全部；可为单个 heroId 字符串或 heroId 数组。
---@param heroIds string[]|string|nil
---@return string luaText
function AnimKeyframes.ExportLua(heroIds)
    ---@type table<string, boolean>|nil
    local wanted = nil
    if type(heroIds) == "string" then
        wanted = { [heroIds] = true }
    elseif type(heroIds) == "table" then
        wanted = {}
        for _, id in ipairs(heroIds) do
            if id then wanted[id] = true end
        end
    end

    local lines = { "return {" }
    for _, heroId in ipairs(SortedKeys(AnimKeyframes.ById)) do
        if not wanted or wanted[heroId] then
            local set = AnimKeyframes.ById[heroId]
            if type(set) == "table" then
                lines[#lines + 1] = "    " .. Quote(heroId) .. " = {"
                for _, action in ipairs(SortedKeys(set)) do
                    local entry = set[action]
                    if type(entry) == "table" then
                        lines[#lines + 1] = "        " .. Quote(action) .. " = {"
                        lines[#lines + 1] = "            keys = {"
                        local keys = {}
                        if type(entry.keys) == "table" then
                            for _, f in ipairs(entry.keys) do
                                if f then keys[#keys + 1] = f end
                            end
                        end
                        table.sort(keys, function(a, b)
                            return (tonumber(a.k) or 0) < (tonumber(b.k) or 0)
                        end)
                        for _, f in ipairs(keys) do
                            lines[#lines + 1] = "                {"
                            lines[#lines + 1] = "                    k = " .. Num(f.k, "%.4f") .. ","
                            local bones = (type(f.bones) == "table") and f.bones or {}
                            if next(bones) ~= nil then
                                lines[#lines + 1] = "                    bones = {"
                                for _, name in ipairs(SortedKeys(bones)) do
                                    local v = bones[name]
                                    if type(v) == "table" then
                                        lines[#lines + 1] = "                        " .. Quote(name) .. " = {"
                                        if v.rot then
                                            lines[#lines + 1] = "                            rot = " .. Array(v.rot, "%.6g") .. ","
                                        end
                                        if v.pos then
                                            lines[#lines + 1] = "                            pos = " .. Array(v.pos, "%.6g") .. ","
                                        end
                                        lines[#lines + 1] = "                        },"
                                    end
                                end
                                lines[#lines + 1] = "                    },"
                            end
                            if type(f.socket) == "table" then
                                lines[#lines + 1] = "                    socket = {"
                                if f.socket.rot then
                                    lines[#lines + 1] = "                        rot = " .. Array(f.socket.rot, "%.6g") .. ","
                                end
                                if f.socket.pos then
                                    lines[#lines + 1] = "                        pos = " .. Array(f.socket.pos, "%.6g") .. ","
                                end
                                if f.socket.scale ~= nil then
                                    lines[#lines + 1] = "                        scale = " .. Num(f.socket.scale, "%.6g") .. ","
                                end
                                lines[#lines + 1] = "                    },"
                            end
                            lines[#lines + 1] = "                },"
                        end
                        lines[#lines + 1] = "            },"
                        lines[#lines + 1] = "        },"
                    end
                end
                lines[#lines + 1] = "    },"
            end
        end
    end
    lines[#lines + 1] = "}"
    return table.concat(lines, "\n") .. "\n"
end

return AnimKeyframes
