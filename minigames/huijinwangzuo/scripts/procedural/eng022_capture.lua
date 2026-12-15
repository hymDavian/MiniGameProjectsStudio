-- ENG-022 截图取证：layer 关闭 → 点「存当前帧」→ layer 自动启用 + 状态提示。
-- 走真实存帧按钮回调（AnimDebugScreen.__saveKeyClick），确保 UI 文案与状态提示一并刷新。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")

local SHOT_FRAME = 1200
local END_FRAME = 1260

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
end)

-- 模拟用户误关 layer → 调姿态 → 点「存当前帧」
V.atFrame(20, function()
    local ctx = AnimStudio.BuildUICtx()
    ctx.cmd.toggleKeyLayer(false)
    ctx.cmd.selectBone("R_Upperarm")
    ctx.cmd.nudge("X", "rot", 30)
    -- 触发真实按钮回调（SafeClick 首帧不锁），产生 KEY_SAVED_ENABLED 提示
    if AnimDebugScreen.__saveKeyClick then AnimDebugScreen.__saveKeyClick() end
    print("[ENGCAP022] layer=" .. tostring(ctx.cmd.getKeyLayerEnabled()) ..
        " keys=" .. tostring(#ctx.cmd.listKeys()))
end)

for f = 40, END_FRAME do
    V.atFrame(f, function()
        local s = AnimStudio.Get()
        if not s then return end
        s:Seek(0, "idle")
        if f == SHOT_FRAME or f == SHOT_FRAME + 1 then
            local ctx = AnimStudio.BuildUICtx()
            print(string.format("[ENGCAP022_STATE] shotFrame=%d logFrame=%d layer=%s keys=%d",
                SHOT_FRAME, f, tostring(ctx.cmd.getKeyLayerEnabled()), #ctx.cmd.listKeys()))
        end
    end)
end

V.atFrame(END_FRAME, function()
    V.assert(AnimStudio.Get() ~= nil, "studio alive")
    V.assert(AnimStudio.BuildUICtx().cmd.getKeyLayerEnabled() == true, "layer enabled at capture")
    print("[ENGCAP022] shotFrame=" .. SHOT_FRAME)
end)
