-- ENG-018 gizmo 颜色探针（一次性实测，不参与游戏启动）
-- 在角色上方蓝天背景画多组线，对比 DebugRenderer.AddLine 的：
--   ① Color 4参 + depthTest=false（当前 gizmo 用法）
--   ② Color 4参 + depthTest=true
--   ③ Color 3参（无 alpha）
--   ④ integer 颜色（ToUInt）
--   ⑤ 加粗（多条平行线模拟）
-- 截图看哪组能显示纯红/绿/蓝。
local AnimStudio = require("Game.Debug.AnimStudio")

local SHOT_FRAME = 1200
local END_FRAME = 1260

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
end)

local function DrawTests()
    local s = AnimStudio.Get()
    if not s then return end
    local dr = s.scene and s.scene:GetComponent("DebugRenderer", false)
    if not dr then return end
    -- SetView 试试显式绑定相机
    if dr.SetView then pcall(function() dr:SetView(s.orbit.camera) end) end
    local baseY, z = 2.45, 0.0
    local function line(y, x1, x2, color, depth)
        dr:AddLine(Vector3(x1, y, z), Vector3(x2, y, z), color, depth)
    end
    local R = Color(1.0, 0.0, 0.0, 1.0)
    local G = Color(0.0, 1.0, 0.0, 1.0)
    local B = Color(0.0, 0.0, 1.0, 1.0)
    -- ① depthTest=false
    line(baseY,        -0.6, 0.6, R, false)
    line(baseY - 0.12, -0.6, 0.6, G, false)
    line(baseY - 0.24, -0.6, 0.6, B, false)
    -- ② depthTest=true
    line(baseY - 0.40, -0.6, 0.6, R, true)
    line(baseY - 0.52, -0.6, 0.6, G, true)
    line(baseY - 0.64, -0.6, 0.6, B, true)
    -- ③ 3参 Color
    line(baseY - 0.80, -0.6, 0.6, Color(1, 0, 0), false)
    line(baseY - 0.92, -0.6, 0.6, Color(0, 1, 0), false)
    line(baseY - 1.04, -0.6, 0.6, Color(0, 0, 1), false)
    -- ④ integer 颜色
    line(baseY - 1.20, -0.6, 0.6, 0xFF0000FF, false)
    line(baseY - 1.32, -0.6, 0.6, 0xFF00FF00, false)
    line(baseY - 1.44, -0.6, 0.6, 0xFFFF0000, false)
    -- ⑤ 加粗：R 画 4 条平行线
    for i = 0, 3 do line(baseY - 1.60 - i * 0.02, -0.6, 0.6, R, false) end
end

for f = 40, END_FRAME do
    V.atFrame(f, function()
        DrawTests()
        if f == SHOT_FRAME then
            print("[C18CP] color probe shot at frame " .. f)
        end
    end)
end

V.atFrame(END_FRAME, function()
    V.assert(true, "color probe done")
end)
