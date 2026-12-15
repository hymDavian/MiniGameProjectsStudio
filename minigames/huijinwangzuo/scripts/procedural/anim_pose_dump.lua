-- headless 冒烟 + 姿态 dump（tool_mode 独立入口，不参与游戏启动）
-- 用法（见 docs/campaign/LEVEL_LAYOUT_PREVIEW.md 方式 B）：
--   UrhoXRuntime.exe scripts/procedural/anim_pose_dump.lua -tapcode_dir=<项目> -tool_mode -graphicsheadless
-- 输出：ANIM_DUMP_OUT 指定的文本（工具冒烟计数 + 各动作采样帧骨骼局部四元数）。
local AnimStudio = require("Game.Debug.AnimStudio")

local OUT = os.getenv("ANIM_DUMP_OUT")
    or "G:/MyProjects/taptap/huijinwangzuo/.tmp/anim_pose_dump.txt"
local ACTIONS = { "idle", "walk", "attack", "cast", "dead" }
local KS = { 0, 0.25, 0.5, 0.75, 1 }

local function fmtRot(r)
    return string.format("%.4f,%.4f,%.4f,%.4f", r.w, r.x, r.y, r.z)
end

function Start()
    local lines = {}
    local ok, err = pcall(function()
        local studio = AnimStudio.Open("hero_knight")
        if not (studio and studio.view) then error("studio/view not ready") end

        -- ① 新工具冒烟：模板 / 镜像 / 烘焙 / 克隆，只取计数，不落盘 preset。
        lines[#lines + 1] = "PRESETS=" .. #studio:ListPosePresets()
        lines[#lines + 1] = "APPLY=" .. tostring(studio:ApplyPosePreset("attack_windup"))
        lines[#lines + 1] = "MIRROR=" .. tostring(studio:MirrorCurrentPose())
        lines[#lines + 1] = "BAKE=" .. tostring(studio:BakeAction(5))
        lines[#lines + 1] = "CLONE=" .. tostring(studio:CloneAction("hero_knight", "attack"))

        -- ② 取纯程序化姿态：临时关闭关键帧层，按动作/节拍采样骨骼局部四元数。
        local s = studio:KeyframeSet()
        s:SetEnabled(false)
        for _, action in ipairs(ACTIONS) do
            for _, k in ipairs(KS) do
                studio:Seek(k, action)
                local bones = {}
                for name, b in pairs(studio.view.bones) do
                    bones[#bones + 1] = string.format("%s|%s", name, fmtRot(b.node.rotation))
                end
                table.sort(bones)
                lines[#lines + 1] = string.format("FRAME action=%s k=%.2f", action, k)
                for _, line in ipairs(bones) do lines[#lines + 1] = "  " .. line end
            end
        end
    end)

    if not ok then lines[#lines + 1] = "ERROR=" .. tostring(err) end

    local f = File.new()
    if f:Open(OUT, FILE_WRITE) then
        f:WriteString(table.concat(lines, "\n"))
        f:Close()
    end
    print("[anim_pose_dump] done ok=" .. tostring(ok) .. " out=" .. OUT)
    engine:Exit()
end
