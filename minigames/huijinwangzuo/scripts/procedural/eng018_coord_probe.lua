-- ENG-018 坐标探针（一次性实测，不参与游戏启动）
-- 判据：相机 focus 必在屏幕正中。
--   若 WorldToScreenPoint(focus) ≈ (0.5,0.5) → UV[0,1]，需乘 graphics 宽高转像素；
--   若 ≈ (0,0) → NDC[-1,1]，需 (v+1)*0.5*宽高。
-- 同时打印 head 骨世界位置投影，供比对。
local AnimStudio = require("Game.Debug.AnimStudio")

V.atFrame(2, function()
    _G.DebugOpenAnimStudio("hero_knight")
end)

V.atFrame(20, function()
    local s = AnimStudio.Get()
    local cam = s.orbit.camera
    local W, H = graphics:GetWidth(), graphics:GetHeight()
    print(string.format("[C18P] graphics W=%d H=%d", W, H))

    local function proj(tag, wp)
        local ok, sp = pcall(function() return cam:WorldToScreenPoint(wp) end)
        if not ok or not sp then
            print(string.format("[C18P] %-10s proj FAILED", tag))
            return
        end
        print(string.format("[C18P] %-10s uv=(%.4f,%.4f) px_from_uv=(%.1f,%.1f)",
            tag, sp.x, sp.y, sp.x * W, sp.y * H))
    end

    proj("focus", s.orbit.focus)
    local dump = _G.DebugAnimDump() or {}
    for _, want in ipairs({ "Head", "Bip001 Head", "R_Hand" }) do
        for _, b in ipairs(dump.bones or {}) do
            if b.name == want and b.worldPos then
                proj(want, Vector3(b.worldPos[1], b.worldPos[2], b.worldPos[3]))
                break
            end
        end
    end
    -- NDC 判据补充：投影一个明确在相机右前方的点
    local right = s.orbit.node.position + s.orbit.node:GetWorldDirection() * 4.4
        + Vector3(1, 0, 0) * 0.5
    proj("rightpt", right)
end)
