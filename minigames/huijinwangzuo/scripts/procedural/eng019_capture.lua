-- ENG-019 UI 数值调姿面板截图取证。
-- 维持 idle 定格 + 选中 R_UpperArm，使六行数值有真实读数；截图帧 1200。
local AnimStudio = require("Game.Debug.AnimStudio")

local SHOT_FRAME = 1200
local END_FRAME = 1260
local TARGET = "Bip001 R UpperArm"

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
end)

for f = 40, END_FRAME do
    V.atFrame(f, function()
        local s = AnimStudio.Get()
        if not s then return end
        s:Seek(0, "idle")
        -- 选一根有代表性的手臂骨
        if not s:SelectedBone() then
            local ok = s:SelectBone(TARGET)
            if not ok then s:SelectBone("R_Hand") end
        end
        if f == SHOT_FRAME or f == SHOT_FRAME + 1 then
            local t = s:GetSelectedTransform()
            print(string.format("[ENGCAP019_STATE] shotFrame=%d logFrame=%d selected=%s rot=%s pos=%s",
                SHOT_FRAME, f, tostring(s:SelectedBone()),
                t and string.format("%.1f,%.1f,%.1f", t.rot[1], t.rot[2], t.rot[3]) or "nil",
                t and string.format("%.2f,%.2f,%.2f", t.pos[1], t.pos[2], t.pos[3]) or "nil"))
        end
    end)
end

V.atFrame(END_FRAME, function()
    V.assert(AnimStudio.Get() ~= nil, "studio alive at capture end")
    print("[ENGCAP019] shotFrame=" .. SHOT_FRAME)
end)
