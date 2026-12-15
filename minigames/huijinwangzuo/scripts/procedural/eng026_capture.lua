-- ENG-025-final 截图取证：真实存帧按钮 + 真实「导出固定资产(复制Lua)」按钮。
-- 不参与游戏启动，只有 preview validate --validate-test 显式加载时执行。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
    local studio = AnimStudio.Get()
    V.assert(studio ~= nil and studio.view ~= nil, "studio view ready for screenshot")
    studio:Pause()
end)

V.atFrame(320, function()
    local cmd = AnimStudio.BuildUICtx().cmd
    V.assert(cmd.selectBone("R_Upperarm") == true, "select bone via real command")
    V.assert(cmd.nudge("X", "rot", 18) == true, "nudge bone via real command")
    AnimDebugScreen.__saveKeyClick()
    print("[C26CAP] save status=" .. tostring(AnimDebugScreen.__getKeyStatus()))
end)

V.atFrame(330, function()
    AnimDebugScreen.__exportPresetClick()
    local status = AnimDebugScreen.__getKeyStatus()
    V.assert(status ~= nil and status:find("已复制 AnimKeyframesPreset.lua", 1, true) ~= nil,
        "real export button sets preset caption, got " .. tostring(status))
    print("[C26CAP] export status=" .. tostring(status))
end)

V.atFrame(345, function()
    print("[C26CAP] ALL EXPORT CAPTURE CALLBACKS DONE")
end)
