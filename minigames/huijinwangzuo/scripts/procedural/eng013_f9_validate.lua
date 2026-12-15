-- ENG-013 F9 热键进入 AnimStudio 验证（独立脚本，不触碰 ENG-012 的 33 条断言）
-- 模拟 AppState.OnKeyDown 的 Key 事件，覆盖：title→anim_debug / 防重入保留定格帧 / battle→anim_debug
local AppState = require("Game.App.AppState")

-- 构造与引擎 eventData["Key"] 同接口的假对象（只需 GetInt()）
local function KeyEvent(keyConst)
    return { Key = { GetInt = function() return keyConst end } }
end

local F9_OK = (KEY_F9 ~= nil)
print("[ENG013] KEY_F9 runtime=" .. tostring(KEY_F9))

V.atFrame(2, function()
    V.assert(F9_OK, "KEY_F9 global injected by engine runtime")
    V.assert(AppState.State() ~= "anim_debug", "precondition: not in anim_debug at frame 2")
    -- title（或其他非调试态）按 F9 应进入
    AppState.OnKeyDown("KeyDown", KeyEvent(KEY_F9))
    V.assert(AppState.State() == "anim_debug", "F9 enters anim_debug from non-debug state")
    V.assert(_G.DebugAnimSeek ~= nil, "anim debug API available after F9")
    print("[ENG013] F9 entered anim_debug from initial state")
end)

-- 定格一个特定 k，再按 F9，验证不重建（定格帧保留）
V.atFrame(4, function()
    local st = _G.DebugAnimSeek(0.34, "attack")
    V.assert(st ~= nil and math.abs(st.k - 0.34) < 0.02, "seek to k=0.34 before second F9")
end)
V.atFrame(6, function()
    local before = _G.DebugAnimDump()
    V.assert(before ~= nil, "dump before second F9")
    local bk = before.actionK
    AppState.OnKeyDown("KeyDown", KeyEvent(KEY_F9))
    V.assert(AppState.State() == "anim_debug", "F9 while in anim_debug stays in anim_debug")
    local after = _G.DebugAnimDump()
    V.assert(after ~= nil, "dump after second F9")
    V.assert(math.abs((after.actionK or -1) - bk) < 0.0001,
        "second F9 does not rebuild studio (frozen frame preserved)")
    print(string.format("[ENG013] re-entrant F9 preserved k=%.4f", bk))
end)

-- 从 battle 状态按 F9 也应进入（代码为无条件分支，实测确认）
V.atFrame(8, function()
    local ok = pcall(function() AppState.EnterBattle("m01") end)
    V.assert(ok, "EnterBattle(m01) succeeds for F9-from-battle scenario")
    V.assert(AppState.State() == "battle", "state is battle before F9")
    AppState.OnKeyDown("KeyDown", KeyEvent(KEY_F9))
    V.assert(AppState.State() == "anim_debug", "F9 enters anim_debug from battle")
    print("[ENG013] F9 entered anim_debug from battle")
end)

V.atFrame(12, function()
    print("[ENG013] ALL F9 ASSERTIONS PASSED")
end)
