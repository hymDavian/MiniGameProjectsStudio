-- ============================================================================
-- S14 Talents（天赋树，UI_DESIGN S14）
--
-- 顶部：英雄 + 可用点数「未分配 X 点」（EMBER_600）。
-- 树形图：root → 3 分支纵向展开；节点 56×56；
-- 连线已点亮 EMBER_500 / 未点亮 ASH_600。
-- 节点状态：已点亮 / 可点（呼吸光）/ 点数不足（灰）/ 二选一互斥（虚化 + 「互斥」角标）。
-- 点击节点 → 底部详情抽屉：名称 / cost / 描述 / 「点亮」按钮。
-- 洗点：右上「重置天赋」→ O02 确认「消耗 500 星尘重置全部天赋」（GDD 14.8.6）。
-- ============================================================================

local UI = require("urhox-libs/UI")
local Ember = require("Game.UI.Theme.EmberTheme")
local ScreenManager = require("Game.UI.ScreenManager")
local UIApp = require("Game.UI.UIApp")
local MetaPage = require("Game.UI.Screens.MetaPage")
local Art = require("Game.Data.Art")

local STRINGS = {
    TITLE = "天赋",
    UNSPENT = "未分配 %d 点",
    RESPEC = "重置天赋",
    RESPEC_TITLE = "重置天赋",
    RESPEC_BODY = "消耗 %d 星尘，清空全部已点亮天赋并返还点数。",
    RESPEC_OK = "重置",
    RESPEC_DONE = "已重置天赋",
    RESPEC_NO_STARDUST = "星尘不足（需 %d）",
    NO_TREE = "该英雄的天赋树尚在构建中",
    LEARN = "点亮",
    LEARNED = "已点亮",
    COST = "消耗 %d 点",
    EXCLUSIVE = "互斥",
    REASON = {
        learned = "已点亮",
        require = "需要先点亮前置节点",
        excluded = "该层二选一已做出选择（洗点可重来）",
        points = "点数不足",
        unknown = "未知节点",
    },
}

local NODE = 68
local TIER_GAP = 74
local BRANCH_LABEL = { A = "铁壁", B = "灰烬", C = "誓约" }

local TalentsScreen = {}

function TalentsScreen.Register()
    ScreenManager.Register({
        id = "talents",
        Build = function(ctx)
            local meta = ctx.meta or {}
            local view = meta.talents or { hero = {}, nodes = {}, branches = {}, hasTree = false }
            local cmd = ctx.cmd or {}
            local heroId = view.hero and view.hero.id

            ---@type string|nil
            local selectedId = nil
            local detailHolder = UI.Panel { width = "100%", alignItems = "center" }
            --- 可呼吸节点：id -> 控件（避免往 Widget 上挂自定义字段）
            ---@type table<string, Panel>
            local breatheNodes = {}

            --- 找节点
            ---@param id string
            ---@return table|nil
            ---@param id string
            ---@return table|nil
            local function Node(id)
                for _, n in ipairs(view.nodes) do
                    if n.id == id then return n end
                end
                return nil
            end

            --- 单个节点
            ---@param node table
            ---@return Panel
            local function MakeNode(node)
                local color
                if node.learned then
                    color = Ember.Color("EMBER_500")
                elseif node.available then
                    color = Ember.Alpha(Ember.Color("EMBER_200"), 200)
                else
                    color = Ember.Alpha(Ember.Color("ASH_600"), 190)
                end

                local isSelected = selectedId == node.id
                local tier = node.tier or 0
                local branchKey = tier == 0 and "root" or node.branch
                local nodeIcon = Art.TalentBranchIcon(heroId, branchKey)
                local kids = {}
                if nodeIcon then
                    kids[#kids + 1] = UI.Panel {
                        width = tier == 0 and 40 or 32, height = tier == 0 and 40 or 32,
                        backgroundImage = nodeIcon, backgroundFit = "contain",
                        backgroundImageOpacity = node.learned and 1 or 0.55,
                        marginBottom = 2,
                    }
                end
                kids[#kids + 1] = UI.Label {
                    text = node.name or "?", fontSize = Ember.FONT.caption,
                    fontWeight = "bold", textAlign = "center",
                    whiteSpace = "normal", maxLines = 2,
                    paddingHorizontal = 2,
                    fontColor = node.learned and Ember.Color("INK_900")
                        or (node.available and Ember.Color("ASH_100")
                            or Ember.Color("ASH_300")),
                }

                if node.reason == "excluded" then
                    kids[#kids + 1] = UI.Label {
                        text = STRINGS.EXCLUSIVE, fontSize = Ember.FONT.caption,
                        fontColor = Ember.Color("BLOOD_600"),
                        position = "absolute", right = 1, top = 1,
                    }
                end

                local p = UI.Panel {
                    id = "talentNode_" .. node.id,
                    width = NODE, height = NODE, borderRadius = Ember.SIZE.RADIUS_SLOT,
                    backgroundColor = node.learned
                        and Ember.Alpha(Ember.Color("EMBER_600"), 210)
                        or Ember.Alpha(Ember.C.INK_700, 235),
                    borderWidth = isSelected and 3 or 2,
                    borderColor = isSelected and Ember.Color("ASH_100") or color,
                    justifyContent = "center", alignItems = "center",
                    pointerEvents = "auto",
                    onClick = function()
                        selectedId = node.id
                        Rebuild()
                    end,
                    children = kids,
                }
                -- 可点亮：呼吸光
                if node.available and not node.learned then
                    breatheNodes[node.id] = p
                end
                return p
            end

            --- 分支列
            ---@param branchId string
            ---@return Panel
            local function MakeBranch(branchId)
                local branchIcon = Art.TalentBranchIcon(heroId, branchId)
                local branchHead = {}
                if branchIcon then
                    branchHead[#branchHead + 1] = UI.Panel {
                        width = 28, height = 28,
                        backgroundImage = branchIcon, backgroundFit = "contain",
                        backgroundImageOpacity = 0.95,
                    }
                end
                branchHead[#branchHead + 1] = UI.Label {
                    text = BRANCH_LABEL[branchId] or branchId,
                    fontSize = Ember.FONT.caption,
                    fontColor = Ember.Color("ASH_300"),
                }
                local col = UI.Panel {
                    flexDirection = "column", alignItems = "center", gap = 6,
                    width = NODE * 2 + 6,
                    children = {
                        UI.Panel {
                            flexDirection = "row", gap = 6, alignItems = "center",
                            children = branchHead,
                        },
                    },
                }
                for tier = 1, 4 do
                    local row
                    for _, n in ipairs(view.nodes) do
                        if n.branch == branchId and (n.tier or 0) == tier then
                            row = row or UI.Panel {
                                flexDirection = "row", gap = 6,
                                height = TIER_GAP, alignItems = "center",
                                justifyContent = "center",
                                flexWrap = "nowrap",
                                width = NODE * 2 + 6,
                            }
                            row:AddChild(MakeNode(n))
                        end
                    end
                    if row then col:AddChild(row) end
                end
                return col
            end

            -- 根节点 + 三分支
            local rootNode
            for _, n in ipairs(view.nodes) do
                if (n.tier or 0) == 0 then rootNode = n break end
            end

            local treeHolder = UI.Panel {
                width = "100%", flexDirection = "column", alignItems = "center", gap = 8,
            }
            if view.hasTree then
                if rootNode then
                    treeHolder:AddChild(UI.Panel {
                        flexDirection = "column", alignItems = "center", gap = 4,
                        children = { MakeNode(rootNode) },
                    })
                end
                treeHolder:AddChild(UI.Panel {
                    flexDirection = "row", gap = 24, justifyContent = "center",
                    children = {
                        MakeBranch("A"), MakeBranch("B"), MakeBranch("C"),
                    },
                })
            else
                treeHolder:AddChild(UI.Label {
                    text = STRINGS.NO_TREE, fontSize = Ember.FONT.sub,
                    fontColor = Ember.Color("ASH_300"),
                })
            end

            --- 底部详情抽屉
            local function RebuildDetail()
                detailHolder:ClearChildren()
                ---@type table|nil
                local node = selectedId and Node(selectedId) or nil
                if not node then return end

                local ctaText, ctaEnabled
                if node.learned then
                    ctaText, ctaEnabled = STRINGS.LEARNED, false
                elseif node.available then
                    ctaText, ctaEnabled = STRINGS.LEARN, true
                else
                    ctaText = STRINGS.REASON[node.reason or "unknown"] or "不可点亮"
                    ctaEnabled = false
                end

                detailHolder:AddChild(UI.Panel {
                    width = "100%", maxWidth = 720, padding = 12,
                    borderRadius = Ember.SIZE.RADIUS_CARD,
                    backgroundColor = Ember.Alpha(Ember.C.INK_800, 245),
                    borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("ASH_600"), 180),
                    flexDirection = "row", alignItems = "center", gap = 12,
                    children = {
                        UI.Panel {
                            flexDirection = "column", gap = 3,
                            flexGrow = 1, flexShrink = 1,
                            children = {
                                UI.Panel {
                                    flexDirection = "row", gap = 8, alignItems = "center",
                                    children = {
                                        UI.Label {
                                            text = node.name, fontSize = Ember.FONT.body,
                                            fontWeight = "bold",
                                            fontColor = Ember.Color("ASH_100"),
                                        },
                                        UI.Label {
                                            text = string.format(STRINGS.COST, node.cost or 0),
                                            fontSize = Ember.FONT.caption,
                                            fontColor = Ember.Color("EMBER_200"),
                                        },
                                    },
                                },
                                UI.Label {
                                    text = node.desc or "", fontSize = Ember.FONT.caption,
                                    fontColor = Ember.Color("ASH_300"),
                                    whiteSpace = "normal", maxLines = 2,
                                },
                            },
                        },
                        UI.Button {
                            id = "talentLearnBtn",
                            text = ctaText, width = 168, height = 44,
                            variant = ctaEnabled and "primary" or "secondary",
                            fontSize = Ember.FONT.sub, fontWeight = "bold",
                            disabled = not ctaEnabled,
                            onClick = UIApp.SafeClick("talent_learn", function()
                                if not ctaEnabled then return end
                                if cmd.onTalentPick then
                                    local ok, reason = cmd.onTalentPick(view.hero.id, node.id)
                                    if ok then
                                        UIApp.Toast("已点亮：" .. node.name, "success")
                                        TalentsScreen.Refresh(ctx)
                                    else
                                        UIApp.Toast(STRINGS.REASON[reason or "unknown"] or "无法点亮", "warn")
                                    end
                                end
                            end),
                        },
                    },
                })
            end

            --- 全部重建
            function Rebuild()
                breatheNodes = {}
                treeHolder:ClearChildren()
                if view.hasTree then
                    if rootNode then
                        treeHolder:AddChild(UI.Panel {
                            flexDirection = "column", alignItems = "center", gap = 4,
                            children = { MakeNode(rootNode) },
                        })
                    end
                    treeHolder:AddChild(UI.Panel {
                        flexDirection = "row", gap = 8, justifyContent = "center",
                        children = { MakeBranch("A"), MakeBranch("B"), MakeBranch("C") },
                    })
                end
                RebuildDetail()
            end

            -- 顶部点数与洗点
            local headerExtra = UI.Panel {
                flexDirection = "row", alignItems = "center", gap = 10,
                paddingHorizontal = 12, paddingVertical = 5, borderRadius = 8,
                backgroundColor = Ember.Alpha(Ember.Color("EMBER_600"), 55),
                borderWidth = 1, borderColor = Ember.Alpha(Ember.Color("EMBER_500"), 160),
                children = {
                    UI.Label {
                        text = string.format(STRINGS.UNSPENT, view.unspent or 0),
                        fontSize = Ember.FONT.sub, fontWeight = "bold",
                        fontColor = Ember.Color("EMBER_200"),
                    },
                },
            }

            local respBtn = UI.Button {
                id = "talentRespec",
                text = STRINGS.RESPEC, width = 118, height = 34,
                variant = "danger", fontSize = Ember.FONT.caption,
                onClick = UIApp.SafeClick("talent_respec", function()
                    UIApp.Confirm({
                        title = STRINGS.RESPEC_TITLE,
                        body = string.format(STRINGS.RESPEC_BODY, view.respCost or 0),
                        danger = true,
                        okText = STRINGS.RESPEC_OK,
                        onOk = function()
                            if not cmd.onTalentReset then return end
                            local ok = cmd.onTalentReset(view.hero.id)
                            if ok then
                                UIApp.Toast(STRINGS.RESPEC_DONE, "success")
                                TalentsScreen.Refresh(ctx)
                            else
                                UIApp.Toast(string.format(STRINGS.RESPEC_NO_STARDUST,
                                    view.respCost or 0), "warn")
                            end
                        end,
                    })
                end),
            }

            local root = MetaPage.Build({
                title = string.format("%s · %s", STRINGS.TITLE, view.hero.name or ""),
                stardust = meta.stardust,
                onBack = function()
                    if cmd.onBack then cmd.onBack() end
                end,
                body = {
                    UI.Panel {
                        flexDirection = "row", alignItems = "center", gap = 10,
                        children = { headerExtra, respBtn },
                    },
                    treeHolder,
                    detailHolder,
                },
            })

            RebuildDetail()

            --- 呼吸光动画（L1 微动效：可用节点脉动）
            local t = 0.0
            return root, {
                OnShow = function() UIApp.ToastSetPosition("top") end,
                OnHide = function() UIApp.ToastSetPosition("bottom") end,
                Update = function(dt)
                    t = t + dt
                    local phase = (math.sin(t * 2.2) + 1) * 0.5
                    local base = Ember.Color("EMBER_200")
                    for _, w in pairs(breatheNodes) do
                        w:SetBorderColor({
                            base[1], base[2], base[3],
                            math.floor(130 + phase * 120),
                        })
                    end
                end,
            }
        end,
    })
end

--- 数据变更后刷新当前屏
---@param ctx table UICtx
function TalentsScreen.Refresh(ctx)
    local cmd = ctx.cmd or {}
    if cmd.onRefreshMetaView then cmd.onRefreshMetaView() end
    UIApp.RefreshCurrentScreen(UIApp.GetCtx() or ctx)
end

return TalentsScreen