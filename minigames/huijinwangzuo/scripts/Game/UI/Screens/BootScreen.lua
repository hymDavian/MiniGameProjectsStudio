-- ============================================================================
-- S00 Boot（UI_DESIGN S00）
--
-- 全屏 INK_900；中央字标 + 细进度条（EMBER_500）+ 底部 caption。
-- 读档失败或超时：不覆盖存档，toast 提示（GDD 15.1 纪律，由调用方判定后传入）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")

local STRINGS = {
    TITLE = "灰 烬 王 座",
    TAGLINE = "余烬在黑暗中等待",
    MIGRATING = "正在迁移旧存档…",
    LOADING = "正在点燃炉火…",
    FOOTER = "TapTap · UrhoX",
}

local BootScreen = {}

---@type table|nil
local pending_ = nil

--- 请求进入下一屏（需等最短显示时长）
---@param ctx table UICtx
---@param opts { saveFailed: boolean|nil }
function BootScreen.RequestFinish(ctx, opts)
    pending_ = { ctx = ctx, opts = opts or {} }
end

--- 注册
function BootScreen.Register()
    ScreenManager.Register({
        id = "boot",
        IsRoot = true,
        Build = function(ctx)
            local bar = UI.ProgressBar {
                value = 0, width = 300, height = 3, borderRadius = 2,
                fillColor = Ember.Color("EMBER_500"),
                trackBgColor = Ember.Alpha(Ember.Color("ASH_600"), 120),
            }
            local statusLabel = UI.Label {
                text = STRINGS.LOADING, fontSize = Ember.FONT.caption,
                fontColor = Ember.Color("ASH_300"),
            }

            local root = UI.Panel {
                width = "100%", height = "100%",
                backgroundColor = Ember.Color("INK_900"),
                justifyContent = "center", alignItems = "center", gap = 14,
                children = {
                    UI.Label {
                        text = STRINGS.TAGLINE, fontSize = Ember.FONT.sub,
                        fontColor = Ember.Color("ASH_300"),
                    },
                    UI.Label {
                        text = STRINGS.TITLE, fontSize = Ember.FONT.title,
                        fontWeight = "bold", fontColor = Ember.Color("ASH_100"),
                        letterSpacing = 2,
                    },
                    UI.Panel { height = 10 },
                    bar,
                    statusLabel,
                    UI.Panel { height = 30 },
                    UI.Label {
                        text = STRINGS.FOOTER, fontSize = Ember.FONT.caption,
                        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 150),
                        position = "absolute", bottom = Ember.SIZE.SAFE,
                    },
                },
            }

            local elapsed = 0.0
            local migrated = false
            local done = false

            return root, {
                Update = function(dt)
                    elapsed = elapsed + dt

                    -- 存档迁移提示（由 App 层在迁移发生时置标记）
                    local ctxNow = pending_ and pending_.ctx or ctx
                    if not migrated and ctxNow and ctxNow.meta and ctxNow.meta.saveMigrated then
                        migrated = true
                        statusLabel:SetText(STRINGS.MIGRATING)
                    end

                    local p = math.min(1, elapsed / Ember.MOTION.MIN_LOADING)
                    bar:SetValue(p)

                    if not done and pending_ and elapsed >= Ember.MOTION.MIN_LOADING then
                        done = true
                        local target = pending_
                        pending_ = nil
                        if target.opts.saveFailed then
                            print("[Boot] 存档读取失败，降级为空档继续")
                        end
                        if target.ctx and target.ctx.cmd and target.ctx.cmd.onBootDone then
                            target.ctx.cmd.onBootDone()
                        end
                    end
                end,
            }
        end,
    })
end

---@return table|nil
function BootScreen.Pending()
    return pending_
end

--- 取消延迟切屏（验证入口 / 非正常启动路径用）
function BootScreen.ClearPending()
    pending_ = nil
end

return BootScreen