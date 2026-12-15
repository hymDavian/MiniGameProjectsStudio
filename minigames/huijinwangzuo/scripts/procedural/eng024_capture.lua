-- ENG-024 截图取证：全部通过真实 UI 回调触发目标切换 / socket 六轴调姿 / 存帧。
-- 不参与游戏启动，只有 -validate-test 显式加载时执行。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    local studio = AnimStudio.Get()
    V.assert(studio ~= nil and studio.view ~= nil, "studio view ready for screenshot")
    studio:Pause()
end)

-- 真实目标切换按钮 + 真实 ± 按钮（socket 模式）
V.atFrame(320, function()
    AnimDebugScreen.__targetSocketClick()
    V.assert(AnimDebugScreen.__getAdjustTexts ~= nil, "adjust readout hooks ready")
    V.assert(AnimDebugScreen.__beginNudge("Y", "pos", 1, 77) == true, "real + button nudged socket")
    AnimDebugScreen.__endNudge(77)
    V.assert(AnimDebugScreen.__beginNudge("Z", "rot", 1, 78) == true, "real + button rotated socket")
    AnimDebugScreen.__endNudge(78)
    AnimDebugScreen.__refreshAdjust()
    print("[C24CAP] target switched + socket nudged via real UI callbacks")
end)

-- 真实存帧按钮（含 socket，因为上面 socket nudge 已置脏）
V.atFrame(330, function()
    AnimDebugScreen.__saveKeyClick()
    local status = AnimDebugScreen.__getKeyStatus()
    print("[C24CAP] save status=" .. tostring(status))
end)

V.atFrame(345, function()
    local texts = AnimDebugScreen.__getAdjustTexts()
    print(string.format("[C24CAP] socket readouts rot=%s/%s/%s pos=%s/%s/%s",
        tostring(texts.rotX), tostring(texts.rotY), tostring(texts.rotZ),
        tostring(texts.posX), tostring(texts.posY), tostring(texts.posZ)))
end)
