-- ENG-018 调姿台截图取证：定格 idle + 选中 R_Hand，显示三轴 gizmo。
-- 截图由 CLI --screenshot-frame 1200 触发（加载页到 ~800 帧才完成，必须取更晚帧）。
-- 每帧维持定格与选中，避免状态被加载流程冲掉；截图帧打印前后状态。
local AnimStudio = require("Game.Debug.AnimStudio")

local SHOT_FRAME = 1200
local END_FRAME = 1300
local TARGET = "R_Hand"

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
end)

local function Hold()
    local s = AnimStudio.Get()
    if not s then return end
    s:Seek(0, "idle")
    s:SelectBone(TARGET)
    return s
end

for f = 40, END_FRAME do
    V.atFrame(f, function()
        local s = Hold()
        if f == SHOT_FRAME or f == SHOT_FRAME + 1 then
            local sel = s and s:SelectedBone() or nil
            local state = s and s:GetState() or {}
            print(string.format(
                "[ENGCAP018_STATE] shotFrame=%d logFrame=%d phase=%s selected=%s action=%s playing=%s",
                SHOT_FRAME, f, f == SHOT_FRAME and "PRE_SHOT" or "POST_SHOT",
                tostring(sel), tostring(state.action), tostring(state.playing)))
        end
    end)
end

V.atFrame(END_FRAME, function()
    V.assert(AnimStudio.Get() ~= nil, "studio alive at capture end")
    V.assert(AnimStudio.Get():SelectedBone() == TARGET, "target bone selected at capture end")
    print("[ENGCAP018] shotFrame=" .. SHOT_FRAME .. " targetBone=" .. TARGET)
end)
