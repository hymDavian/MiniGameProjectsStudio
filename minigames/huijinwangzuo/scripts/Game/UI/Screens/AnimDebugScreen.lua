-- ============================================================================
-- 动画调试界面（ENG-012）
--
-- 独立场景的纯 UI 层：只读 ctx.animDebug（ViewData + cmd），不 require 业务模块（H1）。
-- 控件全部来自 urhox-libs/UI；拖拽走 UI 的 onPointer* 事件，不额外订阅 MouseMove（H3）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")

local AnimDebugScreen = {}

local STRINGS = {
    TITLE = "动画调试台 / ANIM STUDIO",
    HERO = "英雄",
    ACTION = "动作",
    LOAD = "加载模型",
    PLAY = "播放",
    PAUSE = "暂停",
    DUMP = "输出信息",
    COPY = "复制数据",
    COPIED = "已复制 ✓",
    RESET = "复位镜头",
    RESET_POSE = "复位调姿",
    TIMELINE = "时间线",
    BONES = "骨骼节点信息",
    HINT = "点骨骼选中 · 拖三轴改姿态(横旋转/纵位移) · 空白处拖拽转镜头",
    SWORD_WARN = "⚠ 此骨骼影响剑挂点",
    ADJUST_TITLE = "旋转/坐标",
    TARGET = "目标：",
    TARGET_BONE = "骨骼",
    TARGET_SOCKET = "武器插槽",
    STEP_SIZE = "单次修改大小",
    ROTATION = "旋转 (度)",
    POSITION = "位移 (×0.01m)",
    NO_SELECTION = "请先选中骨骼",
    NO_WEAPON = "请先装备武器再调武器插槽",
    KEY_TITLE = "关键帧 (Overlay)",
    SAVE_KEY = "存当前帧",
    DEL_KEY = "删除该帧",
    KEY_LAYER = "关键帧层",
    LAYER_ON = "启用",
    LAYER_OFF = "关闭",
    KEY_HINT = "定格调姿后存帧 · 点列表跳帧 · 帧间自动插值（含武器插槽，若已编辑）",
    KEY_SAVED_ENABLED = "已存当前帧（已启用关键帧层）",
    KEY_LAYER_OFF_TIP = "关键帧层已关闭：存帧/跳帧将自动重新启用",
    -- ENG-027 复制当前帧到指定时间点
    COPY_KEY = "复制当前帧",
    COPY_DST_TITLE = "复制到时间点",
    COPY_CONFIRM = "确定",
    COPY_CANCEL = "取消",
    COPY_OK = "已复制到 k=%.2f",
    COPY_BAD_INPUT = "请输入 0~1 的数字",
    COPY_PLACEHOLDER = "0.00~1.00",
    -- 创作工具（模板 / 镜像 / 烘焙初稿 / 克隆）
    TOOLS_TITLE = "创作工具",
    APPLY_PRESET = "套用模板",
    MIRROR = "左右镜像",
    BAKE = "烘焙初稿",
    BAKE_FRAMES = "帧数",
    CLONE = "克隆动作",
    CLONE_FROM = "源",
    PRESET_EMPTY = "无可用模板",
}

local function Fmt3(v)
    if type(v) ~= "table" or #v < 3 then return "-" end
    return string.format("%.2f,%.2f,%.2f", v[1], v[2], v[3])
end

local function Fmt4(v)
    if type(v) ~= "table" or #v < 4 then return "-" end
    return string.format("%.2f,%.2f,%.2f,%.2f", v[1], v[2], v[3], v[4])
end

-- ENG-018: dump → 表格行的纯函数（fillTable 与验证脚本共用，便于断言行数）。
local function BuildBoneRows(info)
    local rows = {}
    for _, b in ipairs(info and info.bones or {}) do
        rows[#rows + 1] = {
            name = tostring(b.name),
            index = tostring(b.index),
            localPos = Fmt3(b.localPos),
            worldPos = Fmt3(b.worldPos),
            finalPos = Fmt3(b.finalTransform and b.finalTransform.translation or nil),
        }
    end
    return rows
end
AnimDebugScreen.BuildBoneRows = BuildBoneRows

-- ENG-019: 长按连发步数的纯函数（UI 计时与验证脚本共用）。
-- timer=已按住秒数；前 delay 秒不连发（onPointerDown 已立即走 1 步），
-- 之后每 interval 秒一步。返回 { steps = 连发步数, consumed = 已消耗秒数 }。
local function RepeatSteps(timer, delay, interval)
    if not timer or timer < delay then return { steps = 0, consumed = 0 } end
    local steps = math.floor((timer - delay) / interval) + 1
    return { steps = steps, consumed = delay + steps * interval }
end
AnimDebugScreen.RepeatSteps = RepeatSteps

-- ENG-014: 把一帧 dump 格式化为「人可读 + AI 可解析」的结构化文本。
-- 纯函数、不依赖 UI 实例，便于独立断言验证（首行含 # ANIM_DUMP v1 标记）。
local function FormatDumpText(info)
    if type(info) ~= "table" then return "" end
    local bones = info.bones or {}
    local out = {}
    out[#out + 1] = string.format(
        "# ANIM_DUMP v1 hero=%s action=%s k=%.4f role=%s boneCount=%d",
        tostring(info.heroId or "-"), tostring(info.action or "-"),
        info.actionK or 0, tostring(info.role or "-"), info.boneCount or #bones)
    out[#out + 1] = string.format(
        "# meta actionTime=%.4f attackTime=%.4f clock=%.4f phase=%s loco=%.4f dead=%s",
        info.actionTime or 0, info.attackTime or 0, info.clock or 0,
        tostring(info.phase or "-"), info.loco or 0, tostring(info.dead))
    -- 列头：字段名，方便 AI 按列名解析
    out[#out + 1] = "name|index|parentIndex|localPos|localRot|worldPos|worldRot|finalPos|finalRot"
    for _, b in ipairs(bones) do
        local ft = b.finalTransform or {}
        out[#out + 1] = string.format("%s|%s|%s|%s|%s|%s|%s|%s|%s",
            tostring(b.name), tostring(b.index), tostring(b.parentIndex),
            Fmt3(b.localPos), Fmt4(b.localRot), Fmt3(b.worldPos), Fmt4(b.worldRot),
            Fmt3(ft.translation), Fmt4(ft.rotation))
    end
    return table.concat(out, "\n")
end

-- 暴露给验证脚本：直接对一帧 dump 断言导出格式，不改业务逻辑。
AnimDebugScreen.FormatDumpText = FormatDumpText

-- 剪贴板包装：优先系统剪贴板，写入失败时保留本地 backup 兜底（照 TextField.lua:setClipboard）。
local clipboardBackup_ = ""
local function setClipboard(text)
    local uiSys = (type(ui) == "table" and ui) or GetUI()
    if not uiSys then return false end
    uiSys.useSystemClipboard = true
    if uiSys.SetUseSystemClipboard then uiSys:SetUseSystemClipboard(true) end
    uiSys:SetClipboardText(text)
    local readBack = uiSys:GetClipboardText()
    if readBack ~= text then
        clipboardBackup_ = text
        return false
    end
    clipboardBackup_ = ""
    return true
end

-- 导出完整「格式化 + 写剪贴板」链路，供按钮与验证脚本共用（返回 text, ok）。
function AnimDebugScreen.CopyInfoToClipboard(info)
    local text = FormatDumpText(info)
    return text, setClipboard(text)
end

--- ENG-025-final: 固定资产 Lua 文本写剪贴板（与骨骼复制共用同一链路）。
function AnimDebugScreen.CopyPresetToClipboard(text)
    return text, setClipboard(text)
end

--- 注册屏幕
function AnimDebugScreen.Register()
    ScreenManager.Register({
        id = "anim_debug",
        IsRoot = true,
        Build = function(ctx) return AnimDebugScreen.Build(ctx) end,
    })
end

---@param ctx table UICtx
---@return Panel, table
function AnimDebugScreen.Build(ctx)
    local data = ctx.animDebug or { heroes = {}, actions = {}, cmd = {} }
    local cmd = data.cmd or {}

    local heroOptions, actionOptions = {}, {}
    for _, h in ipairs(data.heroes or {}) do
        heroOptions[#heroOptions + 1] = { value = h.id, label = h.label }
    end
    for _, a in ipairs(data.actions or {}) do
        actionOptions[#actionOptions + 1] = { value = a.id, label = a.label }
    end

    local selectedHero = (data.heroes[1] or {}).id
    local selectedAction = "idle"
    local dragPointerId, dragButton = nil, nil
    -- ENG-018 轴拖拽仲裁：axisId~=nil 表示正在拖 gizmo 轴（此时禁相机拖拽）
    local axisDragId, axisDragPointer = nil, nil
    local selectedBoneName = nil
    -- ENG-019 长按连发状态机：active={axisId,kind,dir,pointerId} 或 nil
    local repeatState = nil
    local repeatTimer = 0
    local REPEAT_DELAY = 0.30   -- 首次连发延迟（秒）
    local REPEAT_INTERVAL = 0.12 -- 后续每步间隔（秒）
    -- Slider:SetValue 会 DispatchEvent("change")（urhox-libs/UI/Widgets/Slider.lua:312-326）。
    -- 播放态回写时间线时必须屏蔽 onChange，否则每帧 seek → 暂停，播放按钮等于失效。
    local syncingTimeline = false
    -- 先声明再赋值：dumpBtn / copyBtn 的闭包在下面引用这些，Lua 局部变量从声明处才进作用域。
    local boneTable, summaryLabel, copyBtn, selectedLabel
    local keyTable, keyStatusLabel, layerBtn  -- ENG-021 关键帧面板
    local targetBoneBtn, targetSocketBtn      -- ENG-024 调姿目标切换
    local copyOverlay, copyInputField, copyHintLabel  -- ENG-027 复制弹窗
    local fillTable  -- ENG-018: 回填骨骼表（加载模型后自动填 + 输出信息刷新共用）
    local filledHeroId = nil  -- 当前已填表的英雄，切换模型时自动重填
    local currentBoneRows = {}  -- ENG-018: 当前表格行，用于选骨高亮反查 index
    local copyFlashTimer = 0  -- ENG-014: 「已复制 ✓」反馈剩余秒数

    -- ENG-018: 选中骨骼并刷新高亮/提示；Table 行点击与 3D 点选共用
    local function SelectBone(name)
        if not name then return end
        selectedBoneName = name
        if cmd.selectBone then cmd.selectBone(name) end
        local warn = (name == "R_Hand" or name == "Bip001 R Hand") and ("  " .. STRINGS.SWORD_WARN) or ""
        if selectedLabel then selectedLabel:SetText("选中: " .. tostring(name) .. warn) end
        -- 同步表格高亮（SelectRow 只触发 onRowSelect，不会再回调 SelectBone，无递归）
        if boneTable then
            for i, row in ipairs(currentBoneRows) do
                if row.name == name then boneTable:SelectRow(i) break end
            end
        end
    end

    -- 全屏拖拽层：放在最底层，只处理空白区域的指针事件
    local dragPane = UI.Panel {
        position = "absolute", left = 0, top = 0, right = 0, bottom = 0,
        pointerEvents = "auto",
        onPointerDown = function(event)
            if dragPointerId ~= nil or axisDragPointer ~= nil then return end
            if event.button ~= MOUSEB_LEFT and event.button ~= MOUSEB_RIGHT then return end
            -- ENG-018: 左键先测 gizmo 轴命中 → 进入轴拖拽（禁相机）
            if event.button == MOUSEB_LEFT and cmd.pickAxis then
                local axis = cmd.pickAxis(event.x, event.y)
                if axis then
                    axisDragId, axisDragPointer = axis, event.pointerId
                    return
                end
            end
            -- 否则左键点选最近骨骼（3D 视图点选），仍允许相机拖拽
            if event.button == MOUSEB_LEFT and cmd.pickBone then
                local name = cmd.pickBone(event.x, event.y)
                if name then SelectBone(name) end
            end
            dragButton, dragPointerId = event.button, event.pointerId
        end,
        onPointerUp = function(event)
            if axisDragPointer ~= nil and event.pointerId == axisDragPointer then
                axisDragId, axisDragPointer = nil, nil
                return
            end
            if event.button == dragButton then dragButton, dragPointerId = nil, nil end
        end,
        onPointerCancel = function()
            axisDragId, axisDragPointer = nil, nil
            dragButton, dragPointerId = nil, nil
        end,
        onPointerMove = function(event)
            if axisDragPointer ~= nil and event.pointerId == axisDragPointer then
                if cmd.axisDrag and axisDragId then
                    cmd.axisDrag(axisDragId, event.deltaX or 0, event.deltaY or 0)
                end
                return
            end
            if event.pointerId ~= dragPointerId then return end
            if cmd.drag then cmd.drag(event.deltaX or 0, event.deltaY or 0) end
        end,
    }

    local heroDropdown = UI.Dropdown {
        width = 220, height = 34, options = heroOptions, value = selectedHero,
        onChange = function(_, value) selectedHero = value end,
    }
    local actionDropdown = UI.Dropdown {
        width = 150, height = 34, options = actionOptions, value = selectedAction,
        onChange = function(_, value)
            selectedAction = value
            if cmd.setAction then cmd.setAction(value) end
        end,
    }
    local loadBtn = UI.Button {
        text = STRINGS.LOAD, width = 96, height = 34, variant = "primary",
        onClick = UIApp.SafeClick("anim.load", function()
            if cmd.loadHero then cmd.loadHero(selectedHero) end
        end),
    }
    local resetBtn = UI.Button {
        text = STRINGS.RESET, width = 96, height = 34, variant = "secondary",
        onClick = UIApp.SafeClick("anim.resetCamera", function()
            if cmd.resetCamera then cmd.resetCamera() end
        end),
    }

    local playBtn = UI.Button {
        text = STRINGS.PLAY, width = 96, height = 36, variant = "primary",
        onClick = UIApp.SafeClick("anim.playPause", function()
            if cmd.playPause then cmd.playPause() end
        end),
    }
    local dumpBtn = UI.Button {
        text = STRINGS.DUMP, width = 110, height = 36, variant = "secondary",
        onClick = UIApp.SafeClick("anim.dump", function()
            local info = cmd.dump and cmd.dump() or nil
            if not info then return end
            fillTable(info)
            print(string.format("[AnimStudio] dump bones=%d action=%s hero=%s",
                info.boneCount or 0, tostring(info.action), tostring(info.heroId)))
        end),
    }
    copyBtn = UI.Button {
        text = STRINGS.COPY, width = 100, height = 36, variant = "secondary",
        onClick = UIApp.SafeClick("anim.copy", function()
            -- 必须用点按钮那一刻的 dump，保证与当前定格帧一致
            local info = cmd.dump and cmd.dump() or nil
            if not info or not info.bones or #info.bones == 0 then
                summaryLabel:SetText(STRINGS.BONES .. " | 无数据可复制，请先“输出信息”加载模型")
                return
            end
            local text, ok = AnimDebugScreen.CopyInfoToClipboard(info)
            local n = #info.bones
            copyFlashTimer = 1.5
            copyBtn:SetText(STRINGS.COPIED)
            summaryLabel:SetText(string.format("已复制 %d 根骨骼到剪贴板%s",
                n, ok and "" or "（系统剪贴板不可用，已存本地备份）"))
            print(string.format("[AnimStudio] copied bones=%d action=%s ok=%s",
                n, tostring(info.action), tostring(ok)))
        end),
    }

    local resetPoseBtn = UI.Button {
        text = STRINGS.RESET_POSE, width = 100, height = 36, variant = "secondary",
        onClick = UIApp.SafeClick("anim.resetPose", function()
            if cmd.resetPose then cmd.resetPose() end
            selectedBoneName = nil
            if selectedLabel then selectedLabel:SetText("选中: 无") end
            if boneTable then boneTable:ClearSelection() end
        end),
    }

    local timelineLabel = UI.Label {
        text = STRINGS.TIMELINE .. " 0.00", fontSize = Ember.FONT.sub,
        fontColor = Ember.Color("EMBER_200"), width = 150,
    }
    local timeline = UI.Slider {
        width = 420, height = 28, min = 0, max = 1, value = 0, step = 0.01,
        trackBgColor = Ember.Alpha(Ember.Color("ASH_600"), 200),
        trackFillColor = Ember.Color("EMBER_600"),
        thumbColor = Ember.Color("EMBER_500"),
        onChange = function(_, value)
            if syncingTimeline then return end
            if cmd.seek then cmd.seek(value) end
            timelineLabel:SetText(string.format("%s %.2f", STRINGS.TIMELINE, value))
        end,
    }

    boneTable = UI.Table {
        size = "sm", variant = "striped", rowHeight = 22, fontSize = 9, headerSize = 10,
        selectable = true,
        onRowClick = function(_, row) SelectBone(row and row.name) end,
        columns = {
            { key = "name", label = "骨骼", width = 170 },
            { key = "index", label = "序号", width = 52 },
            { key = "localPos", label = "局部位置", width = 175 },
            { key = "worldPos", label = "世界位置", width = 175 },
            { key = "finalPos", label = "最终姿态", width = 175 },
        },
        data = {},
    }
    summaryLabel = UI.Label {
        text = STRINGS.BONES .. " | 点击“输出信息”读取",
        fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("ASH_300"),
        whiteSpace = "normal",
    }
    selectedLabel = UI.Label {
        text = "选中: 无",
        fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("EMBER_200"),
    }
    local boneScroll = UI.ScrollView {
        width = "100%", flexGrow = 1, flexBasis = 0, showScrollbar = true,
    }
    boneScroll:AddChild(summaryLabel)
    boneScroll:AddChild(selectedLabel)
    boneScroll:AddChild(boneTable)

    -- ENG-018: 构造并回填骨骼表行；加载模型后自动调用、“输出信息”按钮亦复用。
    -- 保留当前选中行的高亮（换帧/刷新后 selectedBoneName 仍在）。
    fillTable = function(info)
        if not info or not boneTable then return end
        local rows = BuildBoneRows(info)
        currentBoneRows = rows
        filledHeroId = info.heroId
        boneTable:SetData(rows)
        summaryLabel:SetText(string.format("%s | %s | bones=%d | k=%.2f | role=%s",
            tostring(info.heroId or "-"), tostring(info.action or "-"),
            info.boneCount or 0, info.actionK or 0, tostring(info.role or "-")))
        if selectedBoneName then
            for i, row in ipairs(rows) do
                if row.name == selectedBoneName then boneTable:SelectRow(i) break end
            end
        end
    end

    -- ========================================================================
    -- ENG-019 数值调姿面板（旋转三轴 + 位移三轴，± 按钮长按连发）
    -- ========================================================================
    local stepSizeField, adjustHint
    local valueLabels = {}  -- key = kind..axis, e.g. "rotX" / "posY"

    -- ENG-024: 调姿目标由 cmd 持有（UI 不持有业务状态），默认 bone。
    local function CurrentTarget()
        return cmd.getEditTarget and cmd.getEditTarget() or "bone"
    end

    -- 读取步长：旋转=度，位移按 ×0.01m 标注 → delta 米 = step * 0.01
    local function ReadStep()
        local raw = stepSizeField and stepSizeField:GetValue() or "10"
        local n = tonumber(raw)
        if not n then n = 10 end
        if n < 0.1 then n = 0.1 elseif n > 180 then n = 180 end
        return n
    end

    local function ApplyNudge(axisId, kind, dir)
        -- socket 模式不需要选中骨骼；bone 模式维持原门槛。
        if CurrentTarget() ~= "socket" and not selectedBoneName then return false end
        if not cmd.nudge then return false end
        local step = ReadStep()
        local delta = (kind == "pos") and (step * 0.01) or step
        return cmd.nudge(axisId, kind, dir * delta)
    end

    -- 刷新六行数值显示（选中切换/换帧/复位/写入后调用）
    local function RefreshAdjustValues()
        local t = cmd.getSelectedTransform and cmd.getSelectedTransform() or nil
        local function set(key, v)
            local lbl = valueLabels[key]
            if lbl then lbl:SetText(v and string.format("%.1f", v) or "--") end
        end
        local target = CurrentTarget()
        if not t then
            for _, key in ipairs({ "rotX", "rotY", "rotZ", "posX", "posY", "posZ" }) do set(key, nil) end
            if adjustHint then
                adjustHint:SetText(target == "socket" and STRINGS.NO_WEAPON or STRINGS.NO_SELECTION)
            end
            return
        end
        if adjustHint then adjustHint:SetText("") end
        set("rotX", t.rot[1]); set("rotY", t.rot[2]); set("rotZ", t.rot[3])
        set("posX", t.pos[1]); set("posY", t.pos[2]); set("posZ", t.pos[3])
    end
    AnimDebugScreen.__refreshAdjust = RefreshAdjustValues  -- 便于验证脚本触发刷新（纯 UI 态）
    -- ENG-024 取证钩子：读六行 UI 读数（不绕过真实 SetText/GetText 链路）
    AnimDebugScreen.__getAdjustTexts = function()
        local out = {}
        for _, key in ipairs({ "rotX", "rotY", "rotZ", "posX", "posY", "posZ" }) do
            local lbl = valueLabels[key]
            out[key] = lbl and lbl:GetText() or nil
        end
        return out
    end

    -- ENG-024: 目标切换按钮走真实 SafeClick 回调；验证脚本可用取证钩子触发。
    local onTargetBoneClick = UIApp.SafeClick("anim.targetBone", function()
        if cmd.setEditTarget then cmd.setEditTarget("bone") end
        RefreshAdjustValues()
    end)
    local onTargetSocketClick = UIApp.SafeClick("anim.targetSocket", function()
        if cmd.setEditTarget then cmd.setEditTarget("socket") end
        RefreshAdjustValues()
    end)
    AnimDebugScreen.__targetBoneClick = onTargetBoneClick
    AnimDebugScreen.__targetSocketClick = onTargetSocketClick
    targetBoneBtn = UI.Button {
        text = "[骨骼]", width = 76, height = 28, variant = "secondary",
        onClick = onTargetBoneClick,
    }
    targetSocketBtn = UI.Button {
        text = " 武器插槽 ", width = 104, height = 28, variant = "secondary",
        onClick = onTargetSocketClick,
    }

    -- 自绘 ± 按钮（Panel 不覆盖 OnPointerDown/Up，props 回调可靠；Button 会吞掉）
    local function BeginNudge(axisId, kind, dir, pointerId)
        if repeatState then return false end
        repeatState = { axisId = axisId, kind = kind, dir = dir, pointerId = pointerId or 0 }
        repeatTimer = 0
        local ok = ApplyNudge(axisId, kind, dir)   -- 按下立即一步（单击=1步）
        RefreshAdjustValues()
        return ok
    end
    local function EndNudge(pointerId)
        if repeatState and (pointerId == nil or pointerId == repeatState.pointerId) then
            repeatState = nil; repeatTimer = 0
        end
    end
    -- 暴露给验证脚本：与应用按钮共用同一入口，验证单击/长按状态机
    AnimDebugScreen.__beginNudge = BeginNudge
    AnimDebugScreen.__endNudge = EndNudge
    AnimDebugScreen.__repeatParams = { delay = REPEAT_DELAY, interval = REPEAT_INTERVAL }

    local function MakeNudgeButton(text, axisId, kind, dir)
        return UI.Panel {
            width = 30, height = 26, pointerEvents = "auto",
            backgroundColor = Ember.Alpha(Ember.Color("ASH_600"), 200),
            borderRadius = 4, alignItems = "center", justifyContent = "center",
            onPointerDown = function(event)
                BeginNudge(axisId, kind, dir, event and event.pointerId or 0)
            end,
            onPointerUp = function(event)
                EndNudge(event and event.pointerId or nil)
            end,
            onPointerCancel = function() EndNudge(nil) end,
            UI.Label { text = text, fontSize = Ember.FONT.caption, fontColor = Ember.Color("EMBER_200") },
        }
    end

    local function MakeStepRow(label, key, axisId, kind)
        local valueLbl = UI.Label {
            text = "--", fontSize = Ember.FONT.caption,
            fontColor = Ember.Color("EMBER_200"), width = 54, textAlign = "center",
        }
        valueLabels[key] = valueLbl
        return UI.Panel {
            flexDirection = "row", alignItems = "center", gap = 6, height = 30,
            UI.Label { text = label, fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300"), width = 58 },
            MakeNudgeButton("←", axisId, kind, -1),
            valueLbl,
            MakeNudgeButton("→", axisId, kind, 1),
        }
    end

    stepSizeField = UI.TextField {
        value = "10", width = 90, height = 30, fontSize = Ember.FONT.caption,
        placeholder = "10",
        onChange = function(_, value)
            local n = tonumber(value)
            if not n or n < 0.1 or n > 180 then
                -- 非法输入不阻断，ReadStep 会 clamp 到合法值
            end
        end,
    }
    adjustHint = UI.Label {
        text = STRINGS.NO_SELECTION, fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("ASH_300"),
    }

    local adjustPanel = UI.Panel {
        position = "absolute", left = 16, top = 76, width = 330,
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 230),
        borderRadius = Ember.SIZE.RADIUS_PANEL, padding = 12,
        flexDirection = "column", gap = 8, pointerEvents = "auto",
        children = {
            UI.Label { text = STRINGS.ADJUST_TITLE, fontSize = Ember.FONT.h3,
                fontWeight = "bold", fontColor = Ember.Color("EMBER_200") },
            UI.Panel {
                flexDirection = "row", alignItems = "center", gap = 8,
                UI.Label { text = STRINGS.TARGET, fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300") },
                targetBoneBtn, targetSocketBtn,
            },
            adjustHint,
            UI.Panel {
                flexDirection = "row", alignItems = "center", gap = 8,
                UI.Label { text = STRINGS.STEP_SIZE, fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300") },
                stepSizeField,
            },
            UI.Label { text = STRINGS.ROTATION, fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300") },
            MakeStepRow("x/roll",  "rotX", "X", "rot"),
            MakeStepRow("y/pitch", "rotY", "Y", "rot"),
            MakeStepRow("z/yaw",   "rotZ", "Z", "rot"),
            UI.Label { text = STRINGS.POSITION, fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300") },
            MakeStepRow("x", "posX", "X", "pos"),
            MakeStepRow("y", "posY", "Y", "pos"),
            MakeStepRow("z", "posZ", "Z", "pos"),
        },
    }
    RefreshAdjustValues()

    -- ========================================================================
    -- ENG-021 关键帧面板（存帧 / 删帧 / 跳帧 / layer 开关 / 关键帧列表）
    -- ========================================================================
    local lastKeySig = nil
    local keyStatusMsg = nil  -- ENG-022: 最近一次操作的提示文案
    local function RefreshKeyList()
        local keys = cmd.listKeys and cmd.listKeys() or {}
        local rows, sig = {}, {}
        for _, k in ipairs(keys) do
            rows[#rows + 1] = { k = string.format("%.2f", k) }
            sig[#sig + 1] = string.format("%.4f", k)
        end
        local signature = table.concat(sig, "|")
        if signature ~= lastKeySig then
            lastKeySig = signature
            if keyTable then keyTable:SetData(rows) end
        end
        local enabled = cmd.getKeyLayerEnabled and cmd.getKeyLayerEnabled() or false
        if layerBtn then layerBtn:SetText(enabled and STRINGS.LAYER_ON or STRINGS.LAYER_OFF) end
        -- ENG-022: layer 关闭时给出明确提示，避免"存了却没效果"的困惑
        if keyStatusLabel then
            if not enabled then
                keyStatusLabel:SetText(STRINGS.KEY_LAYER_OFF_TIP)
            else
                keyStatusLabel:SetText(keyStatusMsg or ("关键帧数: " .. tostring(#rows)))
            end
        end
    end
    AnimDebugScreen.__refreshKeys = RefreshKeyList

    local onSaveKeyClick = UIApp.SafeClick("anim.saveKey", function()
        local wasEnabled = cmd.getKeyLayerEnabled and cmd.getKeyLayerEnabled() or false
        local ok = cmd.saveKey and cmd.saveKey() or false
        local nowEnabled = cmd.getKeyLayerEnabled and cmd.getKeyLayerEnabled() or false
        -- ENG-022: 存帧成功且自动开了 layer → 明确提示
        if ok and (not wasEnabled) and nowEnabled then
            keyStatusMsg = STRINGS.KEY_SAVED_ENABLED
        else
            keyStatusMsg = ok and "已存当前帧" or "存帧失败(无姿态?)"
        end
        RefreshKeyList()
        print("[AnimStudio] saveKey ok=" .. tostring(ok) .. " layerEnabled=" .. tostring(nowEnabled))
    end)
    AnimDebugScreen.__saveKeyClick = onSaveKeyClick  -- ENG-022 取证钩子：走真实存帧按钮逻辑（仅暴露引用，无副作用）
    AnimDebugScreen.__getKeyStatus = function()
        return keyStatusLabel and keyStatusLabel:GetText() or nil
    end  -- ENG-024 取证钩子：读真实状态 Label 文案
    local saveKeyBtn = UI.Button {
        text = STRINGS.SAVE_KEY, width = 96, height = 30, variant = "primary",
        onClick = onSaveKeyClick,
    }
    local delKeyBtn = UI.Button {
        text = STRINGS.DEL_KEY, width = 96, height = 30, variant = "secondary",
        onClick = UIApp.SafeClick("anim.delKey", function()
            -- 删当前 k 附近的帧
            local st = cmd.getState and cmd.getState() or {}
            local ok = cmd.deleteKey and cmd.deleteKey(st.k or 0) or false
            keyStatusMsg = ok and "已删该帧" or "该 k 无关键帧"
            RefreshKeyList()
            print("[AnimStudio] deleteKey ok=" .. tostring(ok))
        end),
    }
    -- ENG-025-final: 导出固定资产（Lua 静态表）→ 剪贴板，人工粘贴回 Preset 文件。
    local onExportPresetClick = UIApp.SafeClick("anim.exportPreset", function()
        local text = cmd.exportPreset and cmd.exportPreset() or nil
        if type(text) ~= "string" or #text == 0 then
            keyStatusMsg = "导出失败(无关键帧数据?)"
            RefreshKeyList()
            return
        end
        local _, ok = AnimDebugScreen.CopyPresetToClipboard(text)
        keyStatusMsg = "已复制 AnimKeyframesPreset.lua 内容 → 粘贴覆盖 scripts/Game/Data/AnimKeyframesPreset.lua"
        RefreshKeyList()
        if keyStatusLabel then keyStatusLabel:SetText(keyStatusMsg) end  -- 导出提示优先于 layer-off 提示
        print("[AnimStudio] exportPreset bytes=" .. tostring(#text) .. " clipboardOk=" .. tostring(ok))
    end)
    AnimDebugScreen.__exportPresetClick = onExportPresetClick  -- 取证钩子：走真实导出按钮
    local exportPresetBtn = UI.Button {
        text = "导出固定资产(复制Lua)", width = 168, height = 30, variant = "secondary",
        onClick = onExportPresetClick,
    }

    -- ========================================================================
    -- ENG-027 复制当前帧 → 模态输入弹窗（参照 Confirm.lua 全屏遮罩范式）
    -- 源 k = cmd.getState().k；dst k 由输入框填写，合法区间 [0,1]。
    -- ========================================================================
    local function CloseCopyDialog()
        if copyOverlay then copyOverlay:SetVisible(false) end
        if copyHintLabel then copyHintLabel:SetText("") end
    end
    local function OpenCopyDialog()
        if copyInputField then copyInputField:SetValue("") end
        if copyHintLabel then copyHintLabel:SetText("") end
        if copyOverlay then copyOverlay:SetVisible(true) end
    end

    local onConfirmCopyClick = UIApp.SafeClick("anim.copyKeyConfirm", function()
        local raw = copyInputField and copyInputField:GetValue() or ""
        local dst = tonumber(raw)
        if not dst or dst < 0 or dst > 1 then
            -- 非法输入只提示，不关闭弹窗；数据层 CopyFrame 另有 clamp 兜底。
            if copyHintLabel then copyHintLabel:SetText(STRINGS.COPY_BAD_INPUT) end
            return
        end
        local ok = cmd.copyKey and cmd.copyKey(dst) or false
        if not ok then
            if copyHintLabel then copyHintLabel:SetText("复制失败(无姿态数据?)") end
            return
        end
        keyStatusMsg = string.format(STRINGS.COPY_OK, dst)
        RefreshKeyList()
        CloseCopyDialog()
        print(string.format("[AnimStudio] copyKey dst=%.4f ok=true", dst))
    end)
    local onCancelCopyClick = UIApp.SafeClick("anim.copyKeyCancel", function()
        CloseCopyDialog()
    end)
    local onCopyKeyClick = UIApp.SafeClick("anim.copyKey", function()
        OpenCopyDialog()
    end)

    copyHintLabel = UI.Label {
        text = "", fontSize = Ember.FONT.caption,
        fontColor = Ember.Color("EMBER_200"), whiteSpace = "normal",
    }
    copyInputField = UI.TextField {
        value = "", width = 220, height = 34, fontSize = Ember.FONT.body,
        placeholder = STRINGS.COPY_PLACEHOLDER,
    }
    local confirmCopyBtn = UI.Button {
        text = STRINGS.COPY_CONFIRM, width = 120, height = 40,
        variant = "primary", fontSize = Ember.FONT.body,
        onClick = onConfirmCopyClick,
    }
    local cancelCopyBtn = UI.Button {
        text = STRINGS.COPY_CANCEL, width = 120, height = 40,
        variant = "secondary", fontSize = Ember.FONT.body,
        onClick = onCancelCopyClick,
    }
    local copyDialog = UI.Panel {
        width = 380, padding = 20, borderRadius = Ember.SIZE.RADIUS_PANEL,
        backgroundColor = Ember.Alpha(Ember.C.INK_800, 250),
        borderWidth = 1, borderColor = Ember.Color("ASH_600"),
        flexDirection = "column", gap = 10, pointerEvents = "auto",
        onPointerDown = function() end,  -- 阻止点击内层面板冒泡到遮罩关闭
        children = {
            UI.Label { text = STRINGS.COPY_DST_TITLE, fontSize = Ember.FONT.h2,
                fontWeight = "bold", fontColor = Ember.Color("ASH_100"), textAlign = "center" },
            copyInputField,
            copyHintLabel,
            UI.Panel {
                flexDirection = "row", gap = 12, justifyContent = "center",
                cancelCopyBtn, confirmCopyBtn,
            },
        },
    }
    copyOverlay = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, bottom = 0,
        width = "100%", height = "100%",
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 168),
        justifyContent = "center", alignItems = "center",
        visible = false, pointerEvents = "auto",
        onPointerDown = function(_, widget)
            if widget == copyOverlay then CloseCopyDialog() end
        end,
        children = { copyDialog },
    }

    -- ENG-027 取证钩子：验证脚本走真实按钮/输入框/弹窗回调。
    AnimDebugScreen.__copyKeyClick = onCopyKeyClick
    AnimDebugScreen.__copyInputField = copyInputField
    AnimDebugScreen.__confirmCopyClick = onConfirmCopyClick
    AnimDebugScreen.__cancelCopyClick = onCancelCopyClick
    AnimDebugScreen.__isCopyDialogVisible = function()
        return copyOverlay ~= nil and copyOverlay:IsVisible()
    end
    AnimDebugScreen.__getCopyHint = function()
        return copyHintLabel and copyHintLabel:GetText() or nil
    end

    -- ========================================================================
    -- 创作工具：姿态模板套用 / 左右镜像 / 程序化烘焙初稿 / 跨动作克隆
    -- ========================================================================
    local presetOptions = cmd.listPresets and cmd.listPresets() or {}
    local presetValue = (presetOptions[1] or {}).value
    local cloneHero = (data.heroes[1] or {}).id
    local cloneAction = (data.actions[1] or {}).id
    local bakeFrameText = "5"

    local presetDropdown = UI.Dropdown {
        width = 128, height = 28, options = presetOptions, value = presetValue,
        onChange = function(_, value) presetValue = value end,
    }
    local cloneHeroDropdown = UI.Dropdown {
        width = 88, height = 28, options = heroOptions, value = cloneHero,
        onChange = function(_, value) cloneHero = value end,
    }
    local cloneActionDropdown = UI.Dropdown {
        width = 76, height = 28, options = actionOptions, value = cloneAction,
        onChange = function(_, value) cloneAction = value end,
    }
    local bakeField = UI.TextField {
        value = bakeFrameText, width = 48, height = 28, fontSize = Ember.FONT.caption,
        placeholder = "5",
        onChange = function(_, value) bakeFrameText = value end,
    }

    local function ToolDone(msg)
        keyStatusMsg = msg
        RefreshKeyList()
        RefreshAdjustValues()
    end

    local onApplyPreset = UIApp.SafeClick("anim.applyPreset", function()
        if not presetValue then ToolDone(STRINGS.PRESET_EMPTY) return end
        local n = cmd.applyPreset and cmd.applyPreset(presetValue) or 0
        ToolDone(n < 0 and "已复位到绑定姿态" or string.format("已套用模板（命中 %d 骨），满意后点存帧", n))
        print("[AnimStudio] applyPreset id=" .. tostring(presetValue) .. " hit=" .. tostring(n))
    end)
    local onMirror = UIApp.SafeClick("anim.mirrorPose", function()
        local n = cmd.mirrorPose and cmd.mirrorPose() or 0
        ToolDone(n > 0 and string.format("已左右镜像 %d 骨", n) or "无可镜像姿态")
        print("[AnimStudio] mirrorPose hit=" .. tostring(n))
    end)
    local onBake = UIApp.SafeClick("anim.bakeAction", function()
        local n = cmd.bakeAction and cmd.bakeAction(tonumber(bakeFrameText)) or 0
        ToolDone(n > 0 and string.format("已烘焙 %d 帧程序化初稿，再逐帧修坏骨", n) or "烘焙失败(无模型?)")
        print("[AnimStudio] bakeAction frames=" .. tostring(n))
    end)
    local onClone = UIApp.SafeClick("anim.cloneAction", function()
        local n = cmd.cloneAction and cmd.cloneAction(cloneHero, cloneAction) or 0
        ToolDone(n > 0 and string.format("已从 %s/%s 克隆 %d 帧", tostring(cloneHero), tostring(cloneAction), n)
            or "源动作无关键帧可克隆")
        print("[AnimStudio] cloneAction src=" .. tostring(cloneHero) .. "/" .. tostring(cloneAction) .. " frames=" .. tostring(n))
    end)
    -- 取证钩子：验证脚本走真实按钮回调。
    AnimDebugScreen.__applyPresetClick = onApplyPreset
    AnimDebugScreen.__mirrorClick = onMirror
    AnimDebugScreen.__bakeClick = onBake
    AnimDebugScreen.__cloneClick = onClone

    layerBtn = UI.Button {
        text = STRINGS.LAYER_ON, width = 72, height = 30, variant = "secondary",
        onClick = UIApp.SafeClick("anim.toggleLayer", function()
            if cmd.toggleKeyLayer then cmd.toggleKeyLayer() end
            RefreshKeyList()
        end),
    }
    keyTable = UI.Table {
        size = "sm", variant = "striped", rowHeight = 20, fontSize = 9, headerSize = 9,
        selectable = true,
        columns = { { key = "k", label = "时间点 k", width = 90 } },
        data = {},
        onRowClick = function(_, row)
            if row and row.k and cmd.gotoKey then
                cmd.gotoKey(tonumber(row.k))  -- ENG-022: 跳帧自动启用 layer
                keyStatusMsg = nil
                RefreshKeyList()
            end
        end,
    }
    keyStatusLabel = UI.Label {
        text = "关键帧数: 0", fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300"),
    }
    local keyPanel = UI.Panel {
        position = "absolute", left = 360, top = 76, width = 240,
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 230),
        borderRadius = Ember.SIZE.RADIUS_PANEL, padding = 12,
        flexDirection = "column", gap = 8, pointerEvents = "auto",
        children = {
            UI.Label { text = STRINGS.KEY_TITLE, fontSize = Ember.FONT.h3,
                fontWeight = "bold", fontColor = Ember.Color("EMBER_200") },
            UI.Label { text = STRINGS.KEY_HINT, fontSize = Ember.FONT.caption,
                fontColor = Ember.Alpha(Ember.Color("ASH_300"), 200), whiteSpace = "normal" },
            UI.Panel {
                flexDirection = "row", alignItems = "center", gap = 8,
                UI.Label { text = STRINGS.KEY_LAYER, fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300") },
                layerBtn,
            },
            UI.Panel { flexDirection = "row", gap = 8, saveKeyBtn, delKeyBtn },
            UI.Panel {
                flexDirection = "row", gap = 8,
                UI.Button {
                    text = STRINGS.COPY_KEY, width = 96, height = 30, variant = "secondary",
                    onClick = onCopyKeyClick,
                },
                exportPresetBtn,
            },
            -- 创作工具区
            UI.Label { text = STRINGS.TOOLS_TITLE, fontSize = Ember.FONT.caption,
                fontColor = Ember.Color("ASH_300") },
            UI.Panel { flexDirection = "row", alignItems = "center", gap = 6,
                presetDropdown,
                UI.Button { text = STRINGS.APPLY_PRESET, width = 76, height = 28, variant = "secondary",
                    onClick = onApplyPreset },
            },
            UI.Button { text = STRINGS.MIRROR, width = 120, height = 28, variant = "secondary",
                onClick = onMirror },
            UI.Panel { flexDirection = "row", alignItems = "center", gap = 6,
                UI.Label { text = STRINGS.BAKE_FRAMES, fontSize = Ember.FONT.caption,
                    fontColor = Ember.Color("ASH_300") },
                bakeField,
                UI.Button { text = STRINGS.BAKE, width = 72, height = 28, variant = "secondary",
                    onClick = onBake },
            },
            UI.Panel { flexDirection = "row", alignItems = "center", gap = 6,
                UI.Label { text = STRINGS.CLONE_FROM, fontSize = Ember.FONT.caption,
                    fontColor = Ember.Color("ASH_300") },
                cloneHeroDropdown, cloneActionDropdown,
            },
            UI.Button { text = STRINGS.CLONE, width = 216, height = 28, variant = "secondary",
                onClick = onClone },
            keyStatusLabel,
            keyTable,
        },
    }
    RefreshKeyList()

    local header = UI.Panel {
        position = "absolute", left = 0, right = 0, top = 0, height = 64,
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 235),
        borderBottomWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
        flexDirection = "row", alignItems = "center", gap = 12,
        paddingHorizontal = 20, pointerEvents = "box-none",
        children = {
            UI.Label {
                text = STRINGS.TITLE, fontSize = Ember.FONT.h2,
                fontWeight = "bold", fontColor = Ember.Color("EMBER_200"),
            },
            UI.Label { text = STRINGS.HERO, fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300") },
            heroDropdown, loadBtn,
            UI.Label { text = STRINGS.ACTION, fontSize = Ember.FONT.caption, fontColor = Ember.Color("ASH_300") },
            actionDropdown, resetBtn,
        },
    }

    local infoPanel = UI.Panel {
        position = "absolute", right = 16, top = 76, bottom = 132, width = 400,
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 225),
        borderRadius = Ember.SIZE.RADIUS_PANEL, padding = 12,
        flexDirection = "column", gap = 8, pointerEvents = "box-none",
        children = { boneScroll },
    }

    local bottom = UI.Panel {
        position = "absolute", left = 0, right = 0, bottom = 0, height = 124,
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 235),
        borderTopWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
        flexDirection = "column", justifyContent = "center", gap = 8,
        paddingHorizontal = 20, pointerEvents = "box-none",
        children = {
            UI.Panel {
                flexDirection = "row", alignItems = "center", gap = 12,
                children = {
                    playBtn, timeline, timelineLabel, dumpBtn, copyBtn, resetPoseBtn,
                    UI.Label {
                        text = STRINGS.HINT, fontSize = Ember.FONT.caption,
                        fontColor = Ember.Alpha(Ember.Color("ASH_300"), 180),
                    },
                },
            },
        },
    }

    local root = UI.Panel {
        width = "100%", height = "100%",
        -- 必须透明：这是覆盖在 3D viewport 上的根层，不透明会把整个模型舞台盖成黑底。
        backgroundColor = Ember.Alpha(Ember.C.INK_900, 0),
        pointerEvents = "box-none",
        -- ENG-027: 遮罩放最后，覆盖所有面板（层级最高）。
        children = { dragPane, header, adjustPanel, keyPanel, infoPanel, bottom, copyOverlay },
    }

    ---@type table
    local ctrl = {}
    function ctrl.Update(dt)
        -- ENG-019 长按连发：onPointerDown 已立即走一步；这里从 REPEAT_DELAY 起按间隔连发
        if repeatState then
            repeatTimer = repeatTimer + (dt or 0)
            local r = RepeatSteps(repeatTimer, REPEAT_DELAY, REPEAT_INTERVAL)
            if r.steps > 0 then
                for _ = 1, r.steps do
                    ApplyNudge(repeatState.axisId, repeatState.kind, repeatState.dir)
                end
                repeatTimer = repeatTimer - r.consumed
            end
        end
        -- ENG-014: 「已复制 ✓」文字 1.5s 后复原，不引入新全局事件订阅
        if copyFlashTimer > 0 then
            copyFlashTimer = copyFlashTimer - (dt or 0)
            if copyFlashTimer <= 0 then
                copyFlashTimer = 0
                if copyBtn then copyBtn:SetText(STRINGS.COPY) end
            end
        end
        local state = cmd.getState and cmd.getState() or nil
        if state then
            playBtn:SetText(state.playing and STRINGS.PAUSE or STRINGS.PLAY)
            syncingTimeline = true
            timeline:SetValue(state.k or 0)
            syncingTimeline = false
            timelineLabel:SetText(string.format("%s %.2f / %.2fs",
                STRINGS.TIMELINE, state.k or 0, state.duration or 0))
            -- ENG-018: 模型已加载就自动填表，切换英雄后重填；点目录选骨骼开箱可用。
            -- “输出信息”按钮保留作手动刷新（同一 fillTable）。
            if state.hasModel and cmd.dump and state.heroId ~= filledHeroId then
                local info = cmd.dump()
                if info and (info.boneCount or 0) > 0 then fillTable(info) end
            end
        end
        -- ENG-018: 同步选中骨骼（外部/复位调姿清空 studio 侧选中时回写 UI）
        if cmd.getSelectedBone then
            local sb = cmd.getSelectedBone()
            if sb ~= selectedBoneName then
                selectedBoneName = sb
                if sb then
                    local warn = (sb == "R_Hand" or sb == "Bip001 R Hand") and ("  " .. STRINGS.SWORD_WARN) or ""
                    if selectedLabel then selectedLabel:SetText("选中: " .. tostring(sb) .. warn) end
                    if boneTable then
                        for i, row in ipairs(currentBoneRows) do
                            if row.name == sb then boneTable:SelectRow(i) break end
                        end
                    end
                else
                    if selectedLabel then selectedLabel:SetText("选中: 无") end
                    if boneTable then boneTable:ClearSelection() end
                end
            end
        end
        if input and input.mouseMoveWheel ~= 0 then
            local hovered = UI.GetHoveredWidgetForPointer and UI.GetHoveredWidgetForPointer(0) or nil
            if not hovered or hovered == dragPane then
                if cmd.zoom then cmd.zoom(input.mouseMoveWheel) end
            end
        end
        -- ENG-024 目标切换按钮高亮（纯 UI 态，cmd 才持有真实目标）
        local target = CurrentTarget()
        if targetBoneBtn then targetBoneBtn:SetText(target == "bone" and "[骨骼]" or " 骨骼 ") end
        if targetSocketBtn then targetSocketBtn:SetText(target == "socket" and "[武器插槽]" or " 武器插槽 ") end
        -- ENG-019 每帧同步六行数值：写入后 / 换帧 / 复位 / 切换骨骼都自动刷新
        RefreshAdjustValues()
        -- ENG-021 关键帧列表（签名缓存，无变化时零开销）
        RefreshKeyList()
    end
    function ctrl.OnHide()
        dragPane, heroDropdown, actionDropdown = nil, nil, nil
        boneTable, boneScroll = nil, nil
        keyTable, keyStatusLabel, layerBtn = nil, nil, nil
        targetBoneBtn, targetSocketBtn = nil, nil
        copyOverlay, copyInputField, copyHintLabel = nil, nil, nil
    end

    return root, ctrl
end

return AnimDebugScreen
