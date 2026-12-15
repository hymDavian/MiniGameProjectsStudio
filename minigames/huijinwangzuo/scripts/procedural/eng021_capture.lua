-- ENG-021 关键帧面板截图取证：存 3 帧，显示列表 + 存帧按钮 + layer 开关。
local AnimStudio = require("Game.Debug.AnimStudio")

local SHOT_FRAME = 1200
local END_FRAME = 1260

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
end)

-- 早期存帧（走 cmd 生产路径），使列表有内容
V.atFrame(20, function()
    local s = AnimStudio.Get()
    local ctx = AnimStudio.BuildUICtx()
    ctx.cmd.saveKey(0.20)
    ctx.cmd.saveKey(0.60)
    ctx.cmd.saveKey(0.85)
    s:SelectBone("R_Upperarm")
    print("[ENGCAP021] saved keys=" .. tostring(#ctx.cmd.listKeys()))
end)

for f = 40, END_FRAME do
    V.atFrame(f, function()
        local s = AnimStudio.Get()
        if not s then return end
        s:Seek(0, "idle")
        if f == SHOT_FRAME or f == SHOT_FRAME + 1 then
            local ctx = AnimStudio.BuildUICtx()
            print(string.format("[ENGCAP021_STATE] shotFrame=%d logFrame=%d keys=%d layer=%s",
                SHOT_FRAME, f, #ctx.cmd.listKeys(), tostring(ctx.cmd.getKeyLayerEnabled())))
        end
    end)
end

V.atFrame(END_FRAME, function()
    V.assert(AnimStudio.Get() ~= nil, "studio alive")
    print("[ENGCAP021] shotFrame=" .. SHOT_FRAME)
end)
