-- ============================================================================
-- 关卡结果结算文本生成（GDD 7.6 / 12.5）
--
-- 只负责结算面板文本（含隐藏目标揭示与"完美结局资格"提示）。
-- 面板展示与关闭由 HUD.ShowResult / HUD.HideResult 承担。
-- ============================================================================

local Result = {}

--- 生成结算文本
---@param data table
---@return string
function Result.BuildText(data)
    local lines = {}

    if data.time then
        local m = math.floor(data.time / 60)
        local s = math.floor(data.time % 60)
        table.insert(lines, string.format("用时  %02d:%02d", m, s))
    end

    if data.rescued ~= nil and data.rescueTotal ~= nil then
        table.insert(lines, string.format("救出  %d / %d", data.rescued, data.rescueTotal))
    end

    if data.kills ~= nil then
        table.insert(lines, string.format("击杀  %d", data.kills))
    end

    if data.level then
        table.insert(lines, string.format("等级  Lv.%d", data.level))
    end

    -- 附加行（混战评级等）
    if data.extraLine then
        table.insert(lines, data.extraLine)
    end

    -- 隐藏目标区（GDD 7.6：revealOnResult）
    if data.hidden and #data.hidden > 0 then
        table.insert(lines, "")
        table.insert(lines, "── 未明的债 ──")
        for _, h in ipairs(data.hidden) do
            local mark = h.done and "✓" or "✗"
            table.insert(lines, string.format("%s  %s", mark, h.name))
            if not h.done and h.hint and h.hint ~= "" then
                table.insert(lines, "    「" .. h.hint .. "」")
            end
        end

        -- 完美资格与存档 flag 共用同一判定（Quest.IsPerfectEligible，由调用方传入）
        if not data.perfect then
            table.insert(lines, "")
            table.insert(lines, "此外尚有未明的债未清")
            table.insert(lines, "（这一章还可以再走一遍，了了心事）")
        else
            table.insert(lines, "")
            table.insert(lines, "此章未明的债，都已还清")
        end
    end

    return table.concat(lines, "\n")
end

return Result
