-- ============================================================================
-- 终局回到回廊后的余波（坐 / 砸 / 重燃各一段）
--
-- 只服务展示。胜利原因仍由 m10 触发器写下，本表不参与胜负。
-- 重燃文案只在句点确认为 rebirth 时取出。
-- ============================================================================

local SeasonCoda = {}

--- 胜利原因 → 本季句点。未列出的原因没有余波。
local REASON_TO_ID = {
    sit_throne = "sit",
    break_throne = "smash",
    rebirth = "rebirth",
}

local TEXT = {
    sit = table.concat({
        "回廊的炉还亮着。我从烫椅上把这一季的火接了回来。",
        "重量留在厅心，热跟到炉边。没有人再点名。",
        "炭是稳的，像有人把句点按在火上，不许它灭。",
        "我站在炉前，披风上还烫。",
        "炉火照常亮。厅里的人各自走开，披风上的烫慢慢退下去。",
    }, "\n"),
    smash = table.concat({
        "回廊还在。椅子不在了，扶手碎在厅心里。",
        "没有下一只手能再坐上去，我也不当守炉人。",
        "灯暗了一档，也比再坐进一个人干净。",
    }, "\n"),
    rebirth = table.concat({
        "炉还亮着，火却不是从椅子上接来的。",
        "它从裂缝里回来，回到还可能活着的人手里。",
        "灰里有一茎绿，细得像刚学会呼吸。",
        "我没有坐下。这一季才有了去处。",
    }, "\n"),
}

---@param reason string|nil
---@return string|nil id  sit / smash / rebirth
function SeasonCoda.IdFromReason(reason)
    if not reason then return nil end
    return REASON_TO_ID[reason]
end

---@param id string|nil
---@return string|nil
function SeasonCoda.Text(id)
    if id ~= "sit" and id ~= "smash" and id ~= "rebirth" then return nil end
    return TEXT[id]
end

---@param reason string|nil
---@return string|nil
function SeasonCoda.TextForReason(reason)
    return SeasonCoda.Text(SeasonCoda.IdFromReason(reason))
end

return SeasonCoda
