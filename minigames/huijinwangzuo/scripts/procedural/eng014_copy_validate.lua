-- ENG-014 「复制当前帧数据」验证（独立脚本，不触碰 ENG-012 33 条 / ENG-013 12 条断言）
-- 覆盖：导出文本非空 / 含 ANIM_DUMP v1 标记 / 骨骼行数 == boneCount / 剪贴板链路产出一致文本
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")
local AppState = require("Game.App.AppState")

local SAMPLE_K = 0.60

V.atFrame(2, function()
    local studio = _G.DebugOpenAnimStudio and _G.DebugOpenAnimStudio("hero_knight")
        or AppState.EnterAnimDebug("hero_knight")
    V.assert(studio ~= nil, "ENG-014: AnimStudio opened for copy test")
end)

V.atFrame(6, function()
    _G.DebugAnimSeek(SAMPLE_K, "attack")
    local info = _G.DebugAnimDump()
    V.assert(info ~= nil and info.bones ~= nil, "ENG-014: dump returns current frame")
    V.assert(info.boneCount == #info.bones, "ENG-014: boneCount matches array length")

    -- 纯 formatter（不需 UI 实例）
    local text = AnimDebugScreen.FormatDumpText(info)
    V.assert(type(text) == "string" and #text > 0, "ENG-014: FormatDumpText non-empty")
    V.assert(text:find("# ANIM_DUMP v1", 1, true) ~= nil, "ENG-014: text has ANIM_DUMP v1 marker")
    V.assert(text:find("hero=" .. tostring(info.heroId), 1, true) ~= nil,
        "ENG-014: header carries heroId")
    V.assert(text:find("action=" .. tostring(info.action), 1, true) ~= nil,
        "ENG-014: header carries action")
    V.assert(text:find("name|index|", 1, true) ~= nil, "ENG-014: column header present")

    -- 骨骼行数（数据行以 | 分隔，name 列非空）：应 == boneCount + 1 列表头
    local dataRows = 0
    for line in text:gmatch("[^\n]+") do
        if line:find("|", 1, true) and not line:find("^name|", 1) then
            dataRows = dataRows + 1
        end
    end
    V.assert(dataRows == info.boneCount,
        "ENG-014: bone data rows == boneCount (" .. dataRows .. "/" .. tostring(info.boneCount) .. ")")

    -- 完整链路：格式化 + 写剪贴板；即便系统剪贴板不可用也应产出同一非空文本
    local copied, ok = AnimDebugScreen.CopyInfoToClipboard(info)
    V.assert(type(copied) == "string" and copied == text,
        "ENG-014: CopyInfoToClipboard produces same text as formatter")
    V.assert(ok == true, "ENG-014: system clipboard write verified by read-back")

    print("[ENG014] copied bones=" .. info.boneCount .. " action=" .. tostring(info.action) .. " ok=" .. tostring(ok))
    -- 导出样例前三行供 team-lead 核对格式
    local n = 0
    for line in text:gmatch("[^\n]+") do
        print("[ENG014_SAMPLE] " .. line)
        n = n + 1
        if n >= 3 then break end
    end
end)

V.atFrame(10, function()
    print("[ENG014] ALL COPY ASSERTIONS PASSED")
end)
