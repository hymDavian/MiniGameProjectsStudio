-- 批量导出剧情关卡鸟瞰 PNG（headless / tool_mode）
-- 用法见 docs/campaign/LEVEL_LAYOUT_PREVIEW.md

local Maps = require("Game.Data.Maps")
local LevelLayoutPreview = require("Game.Tools.LevelLayoutPreview")

-- 运行时可在调用 UrhoXRuntime 前设置环境变量 LEVEL_PREVIEW_OUT（绝对路径目录）
local OUT_DIR = os.getenv("LEVEL_PREVIEW_OUT")
    or "g:/MyProjects/taptap/tapzhizao/.tmp/level_layouts"

local MISSION_IDS = {
    "m01_awakening",
    "m02_silent_wood",
    "m03_deep_mine",
    "m04_castle",
    "m05_dune_caravan",
    "m06_forge_heart",
    "m07_corridor_rift",
    "m08_memory_sea",
    "m09_throne_antec",
    "m10_ashen_throne",
}

function Start()
    local ok, err = pcall(function()
        print("[export_level_layouts] out=" .. OUT_DIR)
        LevelLayoutPreview.ExportAll(
            OUT_DIR,
            function() return MISSION_IDS end,
            function(id) return Maps.Get(id) end
        )
    end)
    if not ok then
        log:Write(LOG_ERROR, "[export_level_layouts] " .. tostring(err))
    end
    engine:Exit()
end