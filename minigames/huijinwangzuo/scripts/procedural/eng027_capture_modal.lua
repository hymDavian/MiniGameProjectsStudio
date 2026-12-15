-- ENG-027 截图取证 A：真实「复制当前帧」按钮打开模态输入框。
-- 不参与游戏启动，只有 preview validate --validate-test 显式加载时执行。
local AnimStudio = require("Game.Debug.AnimStudio")
local AnimDebugScreen = require("Game.UI.Screens.AnimDebugScreen")
local AnimKeyframes = require("Game.Data.AnimKeyframes")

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
    V.assert(cmd.saveKey(0.0) == true, "store source frame at k=0.00")
    AnimDebugScreen.__copyKeyClick()
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == true, "real copy button opens modal for screenshot")
    print("[C27CAP-M] dialog visible=" .. tostring(AnimDebugScreen.__isCopyDialogVisible()))
end)

V.atFrame(345, function()
    AnimKeyframes.Clear("hero_knight")  -- 本脚本 saveKey 写过 ById，测完清理
    print("[C27CAP-M] MODAL CAPTURE CALLBACKS DONE")
end)
