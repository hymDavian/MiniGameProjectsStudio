-- ============================================================================
-- 关键帧覆盖层 Apply（ENG-021，ENG-023 扩展区间外衰减）
--
-- 纯逻辑、不依赖 UI，便于独立断言。由 CharacterView:Update 在写骨循环之后、
-- SyncSocketForAction 之前调用；区间内插值两帧都编辑过的骨骼，区间外（含单帧
-- 的非命中时刻）用最近帧按距离权重带动，未编辑骨骼继续走程序化曲线。
-- 写入的是 bone.node 的绝对 local 值（与 Nudge 同语义）。
-- ============================================================================

local AnimKeyframeSet = {}
AnimKeyframeSet.__index = AnimKeyframeSet

---@param data table|nil { [action] = { keys = {...} } }
---@return AnimKeyframeSet
function AnimKeyframeSet.New(data)
    return setmetatable({ data = data or {}, enabled = true }, AnimKeyframeSet)
end

function AnimKeyframeSet:SetEnabled(enabled)
    self.enabled = enabled and true or false
end

function AnimKeyframeSet:IsEnabled()
    return self.enabled
end

--- 取某 action 的 keys（引用，便于调试台增删）
function AnimKeyframeSet:Keys(action)
    local a = self.data and self.data[action]
    return a and a.keys or nil
end

--- 从 view 的当前 node 值快照一根骨骼（canonical 名 + 四元/位置表）。
---@param bone table CharacterView.bones 中的 Bone
---@return table { rot={w,x,y,z}, pos={x,y,z} }
local function SnapshotBone(bone)
    local q = bone.node.rotation
    local p = bone.node.position
    return {
        rot = { q.w, q.x, q.y, q.z },
        pos = { p.x, p.y, p.z },
    }
end

--- 读四元数表 → Quaternion
local function ToQuat(t)
    return Quaternion(t[1], t[2], t[3], t[4])
end

-- ENG-023: 区间外不再裸回退程序化；用最近关键帧 + 距离权重衰减带动整段。
-- 半径单位是动作进度 k（0..1），0.5 即半段周期；d>=R 时权重归零。
local KEY_INFLUENCE_RADIUS = 0.5

local function Clamp01(v)
    if v < 0 then return 0 elseif v > 1 then return 1 end
    return v
end

--- 平滑阶跃：d=0→w=1，d>=R→w=0，中间单调递减且端点导数为 0。
local function InfluenceWeight(d)
    local t = Clamp01(d / KEY_INFLUENCE_RADIUS)
    return 1 - t * t * (3 - 2 * t)
end

--- idle/walk 是循环动作：k=0 与 k=1 相邻，取环形距离避免首尾突变。
local function KeyDistance(k, nearestK, cyclic)
    if not cyclic then return math.abs(k - nearestK) end
    local d = math.abs((k % 1) - (nearestK % 1))
    return math.min(d, 1 - d)
end

--- 用权重 w 把 bone.node 当前程序化值混向关键帧值；w=1 精确落关键帧值。
local function ApplyBlend(node, v, w)
    local applied = false
    if v.rot and w > 0 then
        if w >= 0.999999 then
            node.rotation = ToQuat(v.rot)  -- 命中帧保持原语义（避免 Slerp 取反四元）
        else
            node.rotation = node.rotation:Slerp(ToQuat(v.rot), w)
        end
        applied = true
    end
    if v.pos and w > 0 then
        local p = node.position
        node.position = Vector3(
            p.x + (v.pos[1] - p.x) * w,
            p.y + (v.pos[2] - p.y) * w,
            p.z + (v.pos[3] - p.z) * w)
        applied = true
    end
    return applied
end

-- ENG-024: 武器插槽快照/回写。frame.socket 只在 Capture 收到 socketDirty 时写入；
-- 未显式编辑的帧不带 socket 字段，Apply 不会激活插槽锁定，ENG-016 剑方向照旧。
local function SnapshotSocket(socket)
    local q, p, s = socket.rotation, socket.position, socket.scale
    return {
        rot = { q.w, q.x, q.y, q.z },
        pos = { p.x, p.y, p.z },
        scale = s.x,  -- 与 Weapons.lua def.socket.scale 一致：uniform 标量
    }
end

-- ENG-027: 递归深拷贝；帧数据只有 number/string/table，逐层复制避免源帧与目标帧
-- 共享 bones/socket 子表（否则改一帧会串到另一帧）。
local function DeepCopyValue(value)
    if type(value) ~= "table" then return value end
    local out = {}
    for k, v in pairs(value) do out[k] = DeepCopyValue(v) end
    return out
end

local function DeepCopyFrame(frame)
    local out = { k = frame.k or 0, bones = {} }
    for name, v in pairs(frame.bones or {}) do out.bones[name] = DeepCopyValue(v) end
    if frame.socket then out.socket = DeepCopyValue(frame.socket) end
    return out
end

-- ENG-027: 源 k 无帧时从 view 当前 node 值实时快照（与 Capture 的 Snapshot* 同语义）；
-- 与 Capture 不同，这里 socket 不设 dirty gate——用户“刚调好的当前姿态”含插槽。
local function SnapshotLiveFrame(view)
    local bones, seen = {}, {}
    for name, bone in pairs(view.bones) do
        if bone and bone.node and not seen[bone.node] then
            seen[bone.node] = true
            bones[bone.name or name] = SnapshotBone(bone)
        end
    end
    local out = { bones = bones }
    if view.socket then out.socket = SnapshotSocket(view.socket) end
    if next(bones) == nil and not out.socket then return nil end
    return out
end

local function LerpScale(a, b, t)
    return a + (b - a) * t
end

local function WriteSocket(view, q, p, scale)
    if not view.socket then return false end
    view.socket:SetTransform(p, q, Vector3(scale, scale, scale))
    view.socketKeyframeActive = true
    return true
end

--- 区间外/命中帧：把 socket 从 idle 基准按 w 混向该帧值。
--- w<1 必须用 socketIdleRot/Pos/Scale 而非上一帧 socket 值，避免播放累积漂移。
local function ApplySocketBlend(view, v, w)
    local socket = view.socket
    if not socket or not v or w <= 0 then return false end
    local qBase = view.socketIdleRot or socket.rotation
    local pBase = view.socketIdlePos or socket.position
    local sBase = view.socketIdleScale or socket.scale.x
    local q, p, scale
    if w >= 0.999999 then
        q = v.rot and ToQuat(v.rot) or qBase
        p = v.pos and Vector3(v.pos[1], v.pos[2], v.pos[3]) or pBase
        scale = v.scale and v.scale or sBase
    else
        q = v.rot and qBase:Slerp(ToQuat(v.rot), w) or qBase
        p = v.pos and Vector3(
            pBase.x + (v.pos[1] - pBase.x) * w,
            pBase.y + (v.pos[2] - pBase.y) * w,
            pBase.z + (v.pos[3] - pBase.z) * w) or pBase
        scale = v.scale and LerpScale(sBase, v.scale, w) or sBase
    end
    return WriteSocket(view, q, p, scale)
end

--- 区间内两帧 socket 插值；与骨骼一致，只在一端显式编辑的帧不接管（回退 profile）。
local function ApplySocketSpan(view, s1, s2, t)
    if not view.socket or not s1 or not s2 or not s1.rot or not s2.rot then return false end
    if not s1.pos or not s2.pos then return false end
    local scaleBase = view.socketIdleScale or 1.0
    local q = ToQuat(s1.rot):Slerp(ToQuat(s2.rot), t)
    local p = Vector3(
        s1.pos[1] + (s2.pos[1] - s1.pos[1]) * t,
        s1.pos[2] + (s2.pos[2] - s1.pos[2]) * t,
        s1.pos[3] + (s2.pos[3] - s1.pos[3]) * t)
    local scale = LerpScale(s1.scale or scaleBase, s2.scale or scaleBase, t)
    return WriteSocket(view, q, p, scale)
end

--- 核心：把 action 在 k 时刻的关键帧姿态覆盖到 view。
--- 区间内相邻帧插值；区间外用最近端点帧 + 距离权重衰减（ENG-023）；
--- 带 socket 数据的帧同时接管武器插槽（ENG-024）；
--- 无 keys / layer 关闭 / 权重归零 → return false（纯程序化）。
---@param view table CharacterView 实例（有 .bones 索引）
---@param action string
---@param k number 0..1
---@return boolean 是否实际应用了覆盖
function AnimKeyframeSet:Apply(view, action, k)
    if not view or not view.bones then return false end
    -- ENG-024: 每帧先清插槽接管标志；只有命中带 socket 数据的帧才重新置 true。
    view.socketKeyframeActive = false
    if not self.enabled then return false end
    local keys = self:Keys(action)
    if not keys or #keys == 0 then return false end
    k = k or 0
    local firstK, lastK = keys[1].k or 0, keys[#keys].k or 1

    -- ENG-023: 区间外（单帧时除命中帧外都是区间外）不再裸回退。
    -- 只取最近端点帧编辑过的骨骼，把当前程序化姿态按权重混向该帧。
    if k < firstK or k > lastK then
        local nearest = keys[1]
        if #keys > 1 and k > lastK then nearest = keys[#keys] end
        local cyclic = (action == "idle" or action == "walk")
        local w = InfluenceWeight(KeyDistance(k, nearest.k or 0, cyclic))
        if w <= 0 then return false end
        local applied = false
        for name, v in pairs(nearest.bones or {}) do
            local bone = view.bones[name]
            if bone and bone.node and ApplyBlend(bone.node, v, w) then applied = true end
        end
        if ApplySocketBlend(view, nearest.socket, w) then applied = true end
        return applied
    end

    -- 找 k1<=k<=k2
    local i1, i2 = nil, nil
    if #keys == 1 then
        i1, i2 = 1, 1
    else
        for i = 1, #keys - 1 do
            local k1, k2 = keys[i].k or 0, keys[i + 1].k or 0
            if k >= k1 and k <= k2 then i1, i2 = i, i + 1; break end
        end
    end
    if not i1 then return false end

    local f1, f2 = keys[i1], keys[i2]
    local span = (f2.k or 0) - (f1.k or 0)
    local t = (span > 0.000001) and ((k - (f1.k or 0)) / span) or 0
    if t < 0 then t = 0 elseif t > 1 then t = 1 end

    local b1, b2 = f1.bones or {}, f2.bones or {}
    local applied = false
    -- 只插值两帧编辑骨骼的交集；只在一端出现的骨骼跳过（回退程序化）
    for name, v1 in pairs(b1) do
        local v2 = b2[name]
        if v2 then
            local bone = view.bones[name]
            if bone and bone.node and v1.rot and v2.rot then
                local q = ToQuat(v1.rot):Slerp(ToQuat(v2.rot), t)
                bone.node.rotation = q
                if v1.pos and v2.pos then
                    bone.node.position = Vector3(
                        v1.pos[1] + (v2.pos[1] - v1.pos[1]) * t,
                        v1.pos[2] + (v2.pos[2] - v1.pos[2]) * t,
                        v1.pos[3] + (v2.pos[3] - v1.pos[3]) * t)
                end
                applied = true
            end
        elseif i1 == i2 then
            -- 单关键帧命中：直接落该帧值（无需插值）
            local bone = view.bones[name]
            if bone and bone.node and v1.rot then
                bone.node.rotation = ToQuat(v1.rot)
                if v1.pos then bone.node.position = Vector3(v1.pos[1], v1.pos[2], v1.pos[3]) end
                applied = true
            end
        end
    end
    if i1 == i2 then
        if f1.socket and ApplySocketBlend(view, f1.socket, 1.0) then applied = true end
    elseif t <= 0.000001 then
        -- 命中首帧：即使下一帧没编辑 socket，本帧数据也必须生效（w=1）。
        if f1.socket and ApplySocketBlend(view, f1.socket, 1.0) then applied = true end
    elseif t >= 0.999999 then
        -- 命中末帧：同理。
        if f2.socket and ApplySocketBlend(view, f2.socket, 1.0) then applied = true end
    elseif ApplySocketSpan(view, f1.socket, f2.socket, t) then
        -- 帧间只在该帧编辑过 socket 才插值；单端编辑不接管（回退 profile）。
        applied = true
    end
    return applied
end

--- 生成/覆盖一个关键帧：从 view 当前 node 值快照所有已编辑骨（canonical 真名）。
--- k 已存在则覆盖；bones 与 socket 都为空时该帧不写入。
--- ENG-024: socketDirty 为真才快照 view.socket；未编辑插槽的帧绝不带 socket 字段。
---@param action string
---@param k number
---@param boneNames string[]|nil 指定要记录的骨骼名（canonical/别名均可）；省略则记录全部骨骼
---@param socketDirty boolean|nil 本帧是否显式编辑过武器插槽
function AnimKeyframeSet:Capture(view, action, k, boneNames, socketDirty)
    if not view or not view.bones then return false end
    local keys = self:Keys(action)
    if not keys then
        self.data[action] = { keys = {} }
        keys = self.data[action].keys
    end
    k = k or 0
    local bones = {}
    local seen = {}
    local function add(name)
        local bone = view.bones[name]
        if not bone or not bone.node or seen[bone.node] then return end
        seen[bone.node] = true
        local canonical = bone.name or name  -- Bone.name 为真名，归一化别名
        bones[canonical] = SnapshotBone(bone)
    end
    if boneNames then
        for _, n in ipairs(boneNames) do add(n) end
    else
        for name, _ in pairs(view.bones) do add(name) end
    end
    local socket = nil
    if socketDirty and view.socket then socket = SnapshotSocket(view.socket) end
    if next(bones) == nil and not socket then return false end

    -- 覆盖同 k 帧 或 插入
    local idx = nil
    for i, f in ipairs(keys) do
        if math.abs((f.k or 0) - k) < 0.0001 then idx = i; break end
    end
    local frame = { k = k, bones = bones }
    if socket then frame.socket = socket end  -- 只有显式编辑过的帧才带 socket
    if idx then keys[idx] = frame
    else
        keys[#keys + 1] = frame
        table.sort(keys, function(a, b) return (a.k or 0) < (b.k or 0) end)
    end
    return true
end

--- ENG-027: 把 srcK 的帧复制到 dstK。
--- 源帧优先取 srcK 已存帧（深拷贝完整 bones + socket）；srcK 无帧则取 view 实时姿态快照。
--- dstK clamp 到 [0,1]；同 k 覆盖，否则插入并排序。源与绝不共享表引用。
---@param view table CharacterView 实例（有 .bones）
---@param action string
---@param srcK number
---@param dstK number
---@return boolean
function AnimKeyframeSet:CopyFrame(view, action, srcK, dstK)
    if not view or not view.bones then return false end
    dstK = tonumber(dstK)
    if not dstK then return false end
    dstK = Clamp01(dstK)
    local keys = self:Keys(action)
    if not keys then
        self.data[action] = { keys = {} }
        keys = self.data[action].keys
    end

    local src = nil
    for _, f in ipairs(keys) do
        if math.abs((f.k or 0) - (srcK or 0)) < 0.0001 then src = f; break end
    end
    local frame = src and DeepCopyFrame(src) or SnapshotLiveFrame(view)
    if not frame then return false end
    frame.k = dstK

    local idx = nil
    for i, f in ipairs(keys) do
        if math.abs((f.k or 0) - dstK) < 0.0001 then idx = i; break end
    end
    if idx then
        keys[idx] = frame
    else
        keys[#keys + 1] = frame
        table.sort(keys, function(a, b) return (a.k or 0) < (b.k or 0) end)
    end
    return true
end

--- 删除 k 附近的关键帧（容差 0.0001）
function AnimKeyframeSet:Delete(action, k)
    local keys = self:Keys(action)
    if not keys then return false end
    for i, f in ipairs(keys) do
        if math.abs((f.k or 0) - k) < 0.0001 then
            table.remove(keys, i)
            return true
        end
    end
    return false
end

--- 关键帧 k 列表（只读副本，供 UI 显示）
function AnimKeyframeSet:List(action)
    local out = {}
    for _, f in ipairs(self:Keys(action) or {}) do out[#out + 1] = f.k or 0 end
    return out
end

-- ---------------------------------------------------------------------------
-- 提速工具：模板套用 / 左右镜像 / 动作克隆（AnimStudio 编排，纯逻辑可断言）
-- ---------------------------------------------------------------------------

--- 把一张姿态 bones 表写到 view 当前 node（不存帧）。未在当前骨架上命中的
--- 骨骼名静默跳过（占位 Bip001 模型与 Tripo rig 骨名不一致时安全）。
---@param view table CharacterView 实例
---@param bones table { [name] = { rot={w,x,y,z}, pos={x,y,z}? } }
---@return number 命中并写入的骨骼数
function AnimKeyframeSet:ApplyPose(view, bones)
    if not view or not view.bones or type(bones) ~= "table" then return 0 end
    local applied = 0
    for name, v in pairs(bones) do
        local bone = view.bones[name]
        if bone and bone.node and type(v) == "table" then
            if v.rot then bone.node.rotation = ToQuat(v.rot) end
            if v.pos then
                bone.node.position = Vector3(v.pos[1], v.pos[2], v.pos[3])
            end
            applied = applied + 1
        end
    end
    return applied
end

--- 左右骨名互换：L_ 前缀 ↔ R_ 前缀；中轴骨（Root/Hip/Pelvis/Spine/Head/Neck…）原样。
---@param name string
---@return string
local function MirrorName(name)
    if type(name) ~= "string" then return name end
    if name:sub(1, 2) == "L_" then return "R_" .. name:sub(3) end
    if name:sub(1, 2) == "R_" then return "L_" .. name:sub(3) end
    return name
end

--- 四元数矢状面镜像（法向 X）：观测对称腿/臂实测 x、z 分量反号、y 不变。
--- 粗调起点，套到对侧骨后仍可在编辑器内微调。
---@param rot number[] {w,x,y,z}
---@return number[]
local function MirrorRot(rot)
    if type(rot) ~= "table" or #rot < 4 then return rot end
    return { rot[1], -rot[2], rot[3], -rot[4] }
end

--- 纯函数：输入一张 bones 表，输出左右镜像后的新表（深拷贝，不共享引用）。
---@param bones table
---@return table
function AnimKeyframeSet.MirrorBones(bones)
    local out = {}
    if type(bones) ~= "table" then return out end
    for name, v in pairs(bones) do
        local entry = {}
        if type(v) == "table" then
            if v.rot then entry.rot = MirrorRot(v.rot) end
            if v.pos then entry.pos = DeepCopyValue(v.pos) end
        end
        out[MirrorName(name)] = entry
    end
    return out
end

--- 把源英雄某动作的关键帧深拷贝进当前实例的目标动作（替换，不共享子表引用）。
---@param srcSet table 裸 ById 表（AnimKeyframes.ById[srcHero]）
---@param srcAction string
---@param dstAction string
---@return number 拷贝的帧数（0 = 无源数据）
function AnimKeyframeSet:CloneAction(srcSet, srcAction, dstAction)
    if type(srcSet) ~= "table" then return 0 end
    local src = srcSet[srcAction]
    local srcKeys = src and src.keys
    if not srcKeys or #srcKeys == 0 then return 0 end
    local keys = {}
    for _, f in ipairs(srcKeys) do
        keys[#keys + 1] = DeepCopyFrame(f)
    end
    self.data[dstAction] = { keys = keys }
    return #keys
end

return AnimKeyframeSet
