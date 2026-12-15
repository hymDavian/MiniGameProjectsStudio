-- ============================================================================
-- 小地图 + 大地图（世界固定朝北）
--
-- 小地图：96×96 圆形，只画玩家附近。点击打开大地图。
-- 大地图：横屏覆盖层，按当前关卡 terrainSize 总览。玩家图标钉在画面中心，
-- 地形绕着玩家平移。未探索是暗色迷雾；已探索留下地形轮廓；当前视野更亮。
-- 敌人只在当前视野里出现，不留残影。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local NvgLayout = require("Game.UI.NvgLayout")
local PanelW = require("urhox-libs/UI/Widgets/Panel")

local MiniMap = {}

local SIZE = Ember.SIZE.MINIMAP

local function ExploredWalk() return Ember.Color("ASH_600") end
local function VisibleWalk() return Ember.Color("ASH_300") end
local function ExploredCliff() return Ember.Color("INK_800") end
local function VisibleCliff() return Ember.Color("INK_700") end
local function UnknownBlack() return Ember.Color("INK_900") end

--- 按圆裁剪后填充矩形（NanoVG 的 scissor 只有矩形，圆形边界必须几何裁剪）
---@param nvg NVGContextWrapper
---@param cx number
---@param cy number
---@param r number
---@param x0 number
---@param y0 number
---@param x1 number
---@param y1 number
local function FillCircleClippedRect(nvg, cx, cy, r, x0, y0, x1, y1)
    if x1 <= x0 or y1 <= y0 then return end
    local r2 = r * r

    local nx = math.max(x0, math.min(cx, x1))
    local ny = math.max(y0, math.min(cy, y1))
    local ndx, ndy = nx - cx, ny - cy
    if ndx * ndx + ndy * ndy >= r2 then return end

    local function Far2(px, py)
        local dx, dy = px - cx, py - cy
        return dx * dx + dy * dy
    end
    if Far2(x0, y0) <= r2 and Far2(x1, y0) <= r2
        and Far2(x0, y1) <= r2 and Far2(x1, y1) <= r2 then
        nvgBeginPath(nvg)
        nvgRect(nvg, x0, y0, x1 - x0, y1 - y0)
        nvgFill(nvg)
        return
    end

    local y = y0
    while y < y1 do
        local h = math.min(1, y1 - y)
        local dy = (y + h * 0.5) - cy
        local rem = r2 - dy * dy
        if rem > 0 then
            local half = math.sqrt(rem)
            local sx = math.max(x0, cx - half)
            local ex = math.min(x1, cx + half)
            if ex > sx then
                nvgBeginPath(nvg)
                nvgRect(nvg, sx, y, ex - sx, h)
                nvgFill(nvg)
            end
        end
        y = y + h
    end
end

--- 圆环描边（独立绘制，便于无数据时仍可见）
---@param nvg NVGContextWrapper
---@param cx number
---@param cy number
---@param r number
local function StrokeRing(nvg, cx, cy, r)
    nvgBeginPath(nvg)
    nvgCircle(nvg, cx, cy, r - 0.5)
    local sc = Ember.Color("ASH_600")
    nvgStrokeColor(nvg, nvgRGBA(sc[1], sc[2], sc[3], 220))
    nvgStrokeWidth(nvg, 1)
    nvgStroke(nvg)
end

--- 世界 → 屏幕。玩家在 (cx, cy)；世界 -Z 朝上、世界 -X 朝右。
---@param cx number
---@param cy number
---@param scale number
---@param px number
---@param pz number
---@param wx number
---@param wz number
---@return number, number
local function ToScreen(cx, cy, scale, px, pz, wx, wz)
    return cx - (wx - px) * scale, cy + (wz - pz) * scale
end

--- 0 未探索 / 1 当前可走 / 2 已探索可走 / 3 当前峭壁 / 4 已探索峭壁
---@param md table
---@param gx integer
---@param gz integer
---@return integer
local function CellStyle(md, gx, gz)
    local explored = md.explored
    local eRow = explored and explored[gz]
    if not eRow or eRow[gx] ~= true then return 0 end
    local pass = true
    local passable = md.passable
    if passable then
        local pRow = passable[gz]
        if pRow and pRow[gx] == false then pass = false end
    end
    local visible = md.visible
    local vRow = visible and visible[gz]
    local bright = vRow ~= nil and vRow[gx] == true
    if pass then return bright and 1 or 2 end
    return bright and 3 or 4
end

---@param nvg NVGContextWrapper
---@param color RGBAColor
local function SetFill(nvg, color)
    nvgFillColor(nvg, nvgRGBA(color[1], color[2], color[3], 255))
end

--- 玩家朝向三角，锚点固定在给定屏幕坐标（大地图即画面中心）
---@param nvg NVGContextWrapper
---@param px number
---@param py number
---@param dirX number
---@param dirZ number
---@param len number
local function PaintFacing(nvg, px, py, dirX, dirZ, len)
    local fx = dirX or 0
    local fz = dirZ or 1
    local flen = math.sqrt(fx * fx + fz * fz)
    if flen > 0.0001 then fx, fz = fx / flen, fz / flen end
    local mxv, myv = -fx, fz
    local nxv, nyv = -myv, mxv
    local x1, y1 = px + mxv * len, py + myv * len
    local x2 = px - mxv * len * 0.55 + nxv * len * 0.62
    local y2 = py - myv * len * 0.55 + nyv * len * 0.62
    local x3 = px - mxv * len * 0.55 - nxv * len * 0.62
    local y3 = py - myv * len * 0.55 - nyv * len * 0.62
    nvgBeginPath(nvg)
    nvgMoveTo(nvg, x1, y1)
    nvgLineTo(nvg, x2, y2)
    nvgLineTo(nvg, x3, y3)
    nvgClosePath(nvg)
    SetFill(nvg, Ember.Color("ASH_100"))
    nvgFill(nvg)
end

---@param nvg NVGContextWrapper
---@param cx number
---@param cy number
---@param scale number
---@param md table
---@param clipR number|nil  小地图圆半径；nil 表示不裁圆
local function PaintMarks(nvg, cx, cy, scale, md, clipR)
    local px, pz = md.x or 0, md.z or 0
    local r2 = clipR and clipR * clipR or nil
    for _, m in ipairs(md.marks or {}) do
        local sx, sy = ToScreen(cx, cy, scale, px, pz, m.x, m.z)
        if not r2 or ((sx - cx) * (sx - cx) + (sy - cy) * (sy - cy) <= r2) then
            local c = Ember.Color("GOLD_500")
            if m.kind == "escape" then c = Ember.Color("MOSS_500")
            elseif m.kind == "shop" then c = Ember.Color("EMBER_500") end
            SetFill(nvg, c)
            local s = clipR and 2.5 or 4
            if clipR then
                FillCircleClippedRect(nvg, cx, cy, clipR, sx - s, sy - s, sx + s, sy + s)
            else
                nvgBeginPath(nvg)
                nvgRect(nvg, sx - s, sy - s, s * 2, s * 2)
                nvgFill(nvg)
            end
        end
    end
end

---@param nvg NVGContextWrapper
---@param cx number
---@param cy number
---@param scale number
---@param md table
---@param clipR number|nil
local function PaintEnemies(nvg, cx, cy, scale, md, clipR)
    local px, pz = md.x or 0, md.z or 0
    local r2 = clipR and clipR * clipR or nil
    for _, e in ipairs(md.enemies or {}) do
        local sx, sy = ToScreen(cx, cy, scale, px, pz, e.x, e.z)
        local dx, dy = sx - cx, sy - cy
        if not r2 or dx * dx + dy * dy <= r2 then
            local boss = e.kind == "boss"
            SetFill(nvg, Ember.Color(boss and "EMBER_500" or "BLOOD_600"))
            nvgBeginPath(nvg)
            nvgCircle(nvg, sx, sy, boss and (clipR and 3.5 or 6) or (clipR and 2.2 or 3.5))
            nvgFill(nvg)
        end
    end
end

---@class MiniMapViewport : Panel
---@field mapData_ table|nil
local MiniMapViewport = PanelW:Extend("MiniMapViewport")

--- 小地图像素绘制
---@param viewport MiniMapViewport
---@param nvg NVGContextWrapper
local function PaintMinimap(viewport, nvg)
    local l = NvgLayout.Abs(viewport)
    local cx = l.x + l.w * 0.5
    local cy = l.y + l.h * 0.5
    local r = math.min(l.w, l.h) * 0.5
    if r <= 0 then return end
    local md = viewport.mapData_

    nvgSave(nvg)
    nvgBeginPath(nvg)
    nvgCircle(nvg, cx, cy, r)
    local ub = UnknownBlack()
    SetFill(nvg, ub)
    nvgFill(nvg)
    nvgScissor(nvg, l.x, l.y, l.w, l.h)

    if not md or not md.explored or (md.cols or 0) < 1 then
        nvgRestore(nvg)
        StrokeRing(nvg, cx, cy, r)
        return
    end

    local range = math.max(16, math.min(32, (md.radius or 12) * 1.8))
    local scale = r / range
    local cols = md.cols or 0
    local rows = md.rows or 0
    local cell = md.cell or 2
    local px, pz = md.x or 0, md.z or 0

    local cLo = math.max(1, math.floor((px - range) / cell + cols / 2 + 0.5) - 1)
    local cHi = math.min(cols, math.floor((px + range) / cell + cols / 2 + 0.5) + 1)
    local rLo = math.max(1, math.floor((pz - range) / cell + rows / 2 + 0.5) - 1)
    local rHi = math.min(rows, math.floor((pz + range) / cell + rows / 2 + 0.5) + 1)
    local side = cell * scale

    local colors = {
        VisibleWalk(), ExploredWalk(), VisibleCliff(), ExploredCliff(),
    }
    for gz = rLo, rHi do
        for gx = cLo, cHi do
            local st = CellStyle(md, gx, gz)
            if st > 0 then
                local col = colors[st]
                if col then SetFill(nvg, col) end
                local wx = (gx - cols / 2) * cell
                local wz = (gz - rows / 2) * cell
                local sx, sy = ToScreen(cx, cy, scale, px, pz, wx, wz)
                local x0 = sx - side * 0.5
                local y0 = sy - side * 0.5
                FillCircleClippedRect(nvg, cx, cy, r, x0, y0, x0 + side, y0 + side)
            end
        end
    end

    PaintMarks(nvg, cx, cy, scale, md, r)
    PaintEnemies(nvg, cx, cy, scale, md, r)
    PaintFacing(nvg, cx, cy, md.dirX, md.dirZ, 7)

    nvgRestore(nvg)
    StrokeRing(nvg, cx, cy, r)
end

---@param nvg NVGContextWrapper
function MiniMapViewport:Render(nvg)
    PaintMinimap(self, nvg)
end

---@class LargeMapViewport : Panel
---@field mapData_ table|nil
---@field paint_ boolean|nil
local LargeMapViewport = PanelW:Extend("LargeMapViewport")

--- 大地图：整张关卡缩进这一块，玩家钉在中心
---@param viewport LargeMapViewport
---@param nvg NVGContextWrapper
local function PaintLarge(viewport, nvg)
    if not viewport.paint_ then return end
    local l = NvgLayout.Abs(viewport)
    if l.w <= 2 or l.h <= 2 then return end
    local md = viewport.mapData_

    nvgSave(nvg)
    nvgScissor(nvg, l.x, l.y, l.w, l.h)
    nvgBeginPath(nvg)
    nvgRoundedRect(nvg, l.x, l.y, l.w, l.h, Ember.SIZE.RADIUS_PANEL)
    SetFill(nvg, UnknownBlack())
    nvgFill(nvg)

    local cx = l.x + l.w * 0.5
    local cy = l.y + l.h * 0.5

    if md and md.explored and (md.cols or 0) >= 1 and (md.rows or 0) >= 1 then
        local cols = md.cols
        local rows = md.rows
        local cell = md.cell or 2
        local worldW = cols * cell
        local worldH = rows * cell
        local pad = 18
        local scale = math.min((l.w - pad * 2) / worldW, (l.h - pad * 2) / worldH)
        if scale > 0 then
            local px, pz = md.x or 0, md.z or 0
            local colors = {
                VisibleWalk(), ExploredWalk(), VisibleCliff(), ExploredCliff(),
            }
            for gz = 1, rows do
                local gx = 1
                while gx <= cols do
                    local st = CellStyle(md, gx, gz)
                    if st == 0 then
                        gx = gx + 1
                    else
                        local start = gx
                        gx = gx + 1
                        while gx <= cols and CellStyle(md, gx, gz) == st do
                            gx = gx + 1
                        end
                        local col = colors[st]
                        if col then SetFill(nvg, col) end
                        local wxL = (start - cols / 2 - 0.5) * cell
                        local wxR = (gx - 1 - cols / 2 + 0.5) * cell
                        local wzT = (gz - rows / 2 - 0.5) * cell
                        local wzB = (gz - rows / 2 + 0.5) * cell
                        local sxL, syT = ToScreen(cx, cy, scale, px, pz, wxL, wzT)
                        local sxR, syB = ToScreen(cx, cy, scale, px, pz, wxR, wzB)
                        local x = math.min(sxL, sxR)
                        local y = math.min(syT, syB)
                        nvgBeginPath(nvg)
                        nvgRect(nvg, x, y, math.abs(sxR - sxL), math.abs(syB - syT))
                        nvgFill(nvg)
                    end
                end
            end

            PaintMarks(nvg, cx, cy, scale, md, nil)
            PaintEnemies(nvg, cx, cy, scale, md, nil)
        end
    end

    PaintFacing(nvg, cx, cy, md and md.dirX or 0, md and md.dirZ or 1, 11)

    nvgBeginPath(nvg)
    nvgRoundedRect(nvg, l.x + 0.5, l.y + 0.5, l.w - 1, l.h - 1, Ember.SIZE.RADIUS_PANEL)
    local sc = Ember.Color("ASH_600")
    nvgStrokeColor(nvg, nvgRGBA(sc[1], sc[2], sc[3], 220))
    nvgStrokeWidth(nvg, 1)
    nvgStroke(nvg)
    nvgRestore(nvg)
end

---@param nvg NVGContextWrapper
function LargeMapViewport:Render(nvg)
    PaintLarge(self, nvg)
end

---@class MiniMapSpec
---@field data table

---@class MiniMapCtrl
---@field root Panel
---@field overlay Panel
---@field Update fun(dt: number, spec: MiniMapSpec)
---@field IsOpen fun(): boolean
---@field CloseNow fun()

---@param onToggle fun(expanded: boolean)|nil
---@param onPause fun()|nil
---@return MiniMapCtrl
function MiniMap.Build(onToggle, onPause)
    local open = false
    local armClose = false
    local wantClose = false

    ---@type LargeMapViewport
    local canvas = LargeMapViewport {
        width = "76%", height = "78%",
        pointerEvents = "auto",
        borderRadius = Ember.SIZE.RADIUS_PANEL,
    }
    canvas.paint_ = false

    local overlay = UI.Panel {
        id = "largeMap",
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 168),
        justifyContent = "center", alignItems = "center",
        visible = false, pointerEvents = "auto",
        children = {
            canvas,
            UI.Label {
                text = "北",
                position = "absolute", top = 12, left = 0, right = 0,
                textAlign = "center", fontSize = Ember.FONT.caption,
                fontColor = Ember.Color("ASH_300"), pointerEvents = "none",
            },
            UI.Label {
                text = "点击关闭",
                position = "absolute", bottom = 14, left = 0, right = 0,
                textAlign = "center", fontSize = Ember.FONT.caption,
                fontColor = Ember.Color("ASH_300"), pointerEvents = "none",
            },
        },
    }

    local function CloseNow()
        open = false
        armClose = false
        wantClose = false
        canvas.paint_ = false
        overlay:SetVisible(false)
        if onToggle then onToggle(false) end
    end

    local function OpenMap()
        open = true
        armClose = false
        wantClose = false
        canvas.paint_ = true
        overlay:SetVisible(true)
        print("[Map] 打开大地图")
        if onToggle then onToggle(true) end
    end

    local function TryClose()
        if open and armClose then wantClose = true end
    end

    -- 点遮罩或地图都关闭。onClick 存在 props 里，点击时才读取。
    canvas.props.onClick = TryClose
    overlay.props.onClick = TryClose

    ---@type MiniMapViewport
    local mapRing = MiniMapViewport {
        width = SIZE, height = SIZE, borderRadius = SIZE * 0.5,
        pointerEvents = "auto",
        onClick = function()
            if open then TryClose() else OpenMap() end
        end,
    }

    local root = UI.Panel {
        position = "absolute", right = Ember.SIZE.PAD, top = Ember.SIZE.PAD,
        flexDirection = "column", alignItems = "flex-end", gap = 8,
        children = {
            mapRing,
            UI.Button {
                id = "btnPause",
                text = "暂停", width = 46, height = 34, fontSize = Ember.FONT.h2,
                variant = "secondary", paddingHorizontal = 0,
                onClick = function()
                    if onPause then onPause() end
                end,
            },
        },
    }

    ---@type MiniMapCtrl
    local ctrl = { root = root, overlay = overlay }

    function ctrl.IsOpen()
        return open
    end

    function ctrl.CloseNow()
        if open or overlay:IsVisible() then CloseNow() end
    end

    ---@param dt number
    ---@param spec MiniMapSpec
    function ctrl.Update(dt, spec)
        local data = spec and spec.data or nil
        mapRing.mapData_ = data
        canvas.mapData_ = data
        if wantClose then
            CloseNow()
        elseif open then
            armClose = true
        end
    end

    return ctrl
end

return MiniMap
