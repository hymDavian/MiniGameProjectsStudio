-- ============================================================================
-- 入口引导
--
-- 全局事件只在这里订阅一次（GDD 16.2 ①），转发给 AppState 路由：
--   Game/App/AppState.lua      顶层状态机（Meta ⇄ Battle）
--   Game/App/LevelRunner.lua   场景装配 + 主循环 + 交互
--   Game/App/BattleState.lua   胜负结算
--   Game/Debug.lua             调试接口
-- ============================================================================

local AppState = require("Game.App.AppState")
local Achievements = require("Game.Meta.Achievements")
local Debug = require("Game.Debug")

-- ENG-012：独立动画调试场景入口。全局事件仍只在这里订阅；不订阅 MouseMove
--（urhox-libs/UI/Core/UI.lua:639-665 已自行订阅，重复订阅会互相覆盖）。
local wantAnimDebug_ = false
local function ParseAnimDebugArg()
    if type(GetArguments) ~= "function" then return end
    for _, arg in ipairs(GetArguments()) do
        if arg == "-anim-debug" then wantAnimDebug_ = true end
    end
end

function Start()
    ParseAnimDebugArg()
    -- 启动即可用：DebugOpenAnimStudio() / DebugAnimStudio() 全局入口
    Debug.RegisterAnimStudioEntry(function(heroId)
        return AppState.EnterAnimDebug(heroId)
    end)
    AppState.Start({ animDebug = wantAnimDebug_ })
    Achievements.Init()
    SubscribeToEvent("Update", "HandleUpdate")
    SubscribeToEvent("KeyDown", "HandleKeyDown")
    SubscribeToEvent("MouseButtonDown", "HandleMouseButtonDown")
    if wantAnimDebug_ then AppState.EnterAnimDebug() end
end

function HandleUpdate(eventType, eventData)
    AppState.OnUpdate(eventType, eventData)
end

function HandleKeyDown(eventType, eventData)
    AppState.OnKeyDown(eventType, eventData)
end

function HandleMouseButtonDown(eventType, eventData)
    AppState.OnMouseDown(eventType, eventData)
end

function Stop()
    Achievements.Shutdown()
end
