-- ENG-027 截图取证 B：真实弹窗输入 0.50 → 确定 → 列表新增目标帧。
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
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == true, "modal opened by real button")
end)

V.atFrame(330, function()
    local cmd = AnimStudio.BuildUICtx().cmd
    AnimDebugScreen.__copyInputField:SetValue("0.50")
    AnimDebugScreen.__confirmCopyClick()
    V.assert(AnimDebugScreen.__isCopyDialogVisible() == false, "modal closed by real confirm")
    local status = AnimDebugScreen.__getKeyStatus()
    V.assert(status ~= nil and status:find("已复制到", 1, true) ~= nil,
        "real confirm shows copy status, got " .. tostring(status))
    local has050 = false
    for _, k in ipairs(cmd.listKeys()) do
        if math.abs(k - 0.5) < 0.0001 then has050 = true end
    end
    V.assert(has050, "key list contains copied k=0.50")
    print("[C27CAP-D] status=" .. tostring(status) .. " keys=" .. tostring(#cmd.listKeys()))
end)

V.atFrame(345, function()
    AnimKeyframes.Clear("hero_knight")  -- 本脚本 saveKey/copyKey 写过 ById，测完清理
    print("[C27CAP-D] COPY-DONE CAPTURE CALLBACKS DONE")
end)
