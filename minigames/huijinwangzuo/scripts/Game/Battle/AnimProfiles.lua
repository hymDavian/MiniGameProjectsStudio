-- ============================================================================
-- 职业动画 profile（ENG-006）
--
-- CharacterView 只负责骨骼索引、状态机、挂点、姿态写入等基础设施；
-- 具体“怎么摆姿势”全部在 profile 里。新增职业 = 新增一个 profile + 注册 role，
-- 不改 CharacterView 主逻辑。
--
-- profile.pose(ctx) 可用的 ctx 字段：
--   add(name, deg, axis)          累加骨骼局部旋转（Bip001* 语义名，兼容官方/Tripo 骨架）
--   offset(name, x, y, z)         累加骨骼局部位置偏移（用于跑步 bob / 下蹲重心）
--   dt / clock / phase / sinp / breathe
--   loco                          0..1，ENG-005 的低速下限已由 Player 写入
--   dead / dieK                   死亡状态与 0..1 进度
--   action / actionK              动作名与 0..1 进度（attack / cast）
-- ============================================================================

local Heroes = require("Game.Data.Heroes")

local AnimProfiles = {}

local X = Vector3(1, 0, 0)
local Y = Vector3(0, 1, 0)
local Z = Vector3(0, 0, 1)

local function Clamp01(v)
    if v < 0 then return 0 end
    if v > 1 then return 1 end
    return v
end

local function Smooth(t)
    t = Clamp01(t)
    return t * t * (3 - 2 * t)
end

-- ENG-007：下劈过渡缓动。纯 smoothstep 中段斜率达 1.5×均值，会让 150° 挥砍在
-- 3~5 帧内冲完、看起来像瞬移。混合 75% 线性把峰值斜率压到 ≈1.125×均值，
-- 起止仍平滑，动作全程可见但不变成慢动作。
local function StrikeEase(t)
    t = Clamp01(t)
    local s = t * t * (3 - 2 * t)
    return 0.25 * s + 0.75 * t
end

-- ENG-010：idle → 蓄力顶点的平滑进入窗口。旧实现 k=0 第一帧直接给满蓄力值，
-- 视觉上就是“瞬间前举”。所有攻击指令都乘这条 ramp，保证从基姿滑入。
local WINDUP_RAMP = 0.12

-- ENG-015：攻击时序常量集中在这里，socket 修正与骨骼姿态共用。
-- recoverStart 从 0.96 提前到 0.82：旧值收势窗口只有 4%（约 1.4 帧），k=0.80→1.0
-- 从后仰瞬间跳回站立；提前到 0.82 让收势铺满约 27% 时长，平滑回 idle。
local ATTACK_HOLD_END = 0.34
local ATTACK_STRIKE_SPAN = 0.50
local ATTACK_RECOVER_START = 0.82

--- 兼容 11-26 / 11-27 之前行为：原 CharacterView.Update 的姿态实现原样搬迁。
local Default = {}

function Default.pose(ctx)
    local add, sinp, breathe, loco = ctx.add, ctx.sinp, ctx.breathe, ctx.loco

    if ctx.dead then
        local k = ctx.dieK
        add("Bip001", 78 * k, X)
        add("Bip001 Spine", 10 * k, X)
        add("Bip001 L UpperArm", 20 * k, Z)
        add("Bip001 R UpperArm", -20 * k, Z)
        add("Bip001 L Thigh", -12 * k, X)
        add("Bip001 R Thigh", -12 * k, X)
        return
    end

    add("Bip001 Spine1", 1.5 * breathe, X)
    add("Bip001 Head", 2.0 * math.sin(ctx.clock * 1.1), Y)

    local swing = 20 + loco * 14
    add("Bip001 L Thigh", swing * sinp * loco, X)
    add("Bip001 R Thigh", -swing * sinp * loco, X)
    add("Bip001 L Calf", math.max(0, -sinp) * 28 * loco, X)
    add("Bip001 R Calf", math.max(0, sinp) * 28 * loco, X)

    local armSwing = (10 + loco * 8) * loco
    add("Bip001 L UpperArm", -armSwing * sinp, X)
    add("Bip001 R UpperArm", armSwing * sinp, X)
    add("Bip001 L Forearm", -8 * loco, X)
    add("Bip001 R Forearm", -8 * loco, X)
    add("Bip001 Spine1", 3 * sinp * loco, Y)

    if ctx.action == "attack" then
        local env = math.sin(ctx.actionK * math.pi)
        add("Bip001 R UpperArm", -75 * env, X)
        add("Bip001 R Forearm", -35 * env, X)
        add("Bip001 Spine1", -12 * env, Y)
    elseif ctx.action == "cast" then
        local env = math.sin(ctx.actionK * math.pi)
        add("Bip001 L UpperArm", -40 * env, X)
        add("Bip001 R UpperArm", -40 * env, X)
        add("Bip001 L UpperArm", 55 * env, Z)
        add("Bip001 R UpperArm", -55 * env, Z)
        add("Bip001 L Forearm", -30 * env, X)
        add("Bip001 R Forearm", -30 * env, X)
        add("Bip001 Head", -8 * env, X)
    end
end

--- 战士 / 坦克：全身参与跑姿 + 三阶段双手重劈。
local Warrior = {}

-- ENG-007：攻击总时长 0.58s（默认 0.45s），让下劈有可见的中间过程。
Warrior.attackTime = 0.58

-- ENG-010：攻击期剑身朝向只做“方向修正”，不再充当主运动。
-- ENG-009 让 socket 独自转 117°，数据上剑尖下去了，但手腕几乎不动——用户看到的是“剑耷拉”。
-- 本轮主运动交给双臂真实挥下；这里只把刀身朝前下方微调，最大混合强度 0.32。
-- 返回 {dir=Vector3(世界单位向量), blend=0..1}：dir 是刀身(握把→刀尖)的期望世界方向，
-- blend 控制覆盖固定 socket 的强度。k=0 与收势后 blend=0，精确回退 ENG-005 idle 常量。
-- 角度用仰角 pitch：+24°≈朝上前，0°=水平前，-65°≈前下（末段仅做浅混合修正，非 master rotation）。
---@param k number 0..1 攻击进度
---@param facing Vector3 角色水平前方单位向量
---@return table { dir=Vector3, blend=number }
function Warrior.attackBladeDir(k, facing)
    local f = facing
    -- ENG-016 标定（eng016_calib.lua）：ENG-015 的 blend≤0.32 浅修正实测不足以把剑掰正——
    --   起手 k=0.11: dirFwd=+0.20/dirY=-0.56/lateral=0.80（剑朝下朝侧）；
    --   下劈 k=0.79: dirFwd=-0.12/lateral=0.89（剑横甩到侧面）。
    -- blend=1.0 后两者 lateral=0、dirFwd≈0.95/0.81，剑精确朝正前±pitch。
    -- SyncSocketForAction 用 qBone:Inverse() 反算 dir，故 blend=1 时剑方向由 dir 唯一决定，
    -- 手腕 R_Hand 旋转不会传递（C组实测证实）→ 手腕转正与剑朝正前可同时满足。
    -- pitch：起手 +20°（前上，绝不朝下），下劈 -35°（前下），收在 0.28 窗与手臂同拍。
    local pitch = 20
    if k > ATTACK_HOLD_END then
        local t = StrikeEase((k - ATTACK_HOLD_END) / 0.28)
        pitch = 20 + (-35 - 20) * t
    end
    local enter = Smooth(k / WINDUP_RAMP)
    local leave = 1 - Smooth((k - ATTACK_RECOVER_START) / (1 - ATTACK_RECOVER_START))
    -- 峰值 blend=1.0；k=0 与收势末段随 enter/leave→0 精确回退 ENG-005 idle 常量。
    local blend = enter * leave

    local r = math.rad(pitch)
    local dir = Vector3(f.x * math.cos(r), math.sin(r), f.z * math.cos(r))
    if dir:Length() > 0.0001 then dir = dir:Normalized() end
    return { dir = dir, blend = blend }
end

-- 在起手目标 A 与下劈目标 B 之间插值；k<holdEnd 保持 A，之后 StrikeEase 过渡到 B。
-- ENG-010：额外乘 WINDUP_RAMP 的 enter，消除 k=0 从 idle 直接跳到蓄力顶点；
-- 收势阶段乘 (1-recover) 回到基姿。
local function AttackValue(k, targetA, targetB, holdEnd, strikeSpan, recoverStart)
    local enter = Smooth(k / WINDUP_RAMP)
    local strikeT = StrikeEase((k - holdEnd) / strikeSpan)
    local v = targetA + (targetB - targetA) * strikeT
    return v * enter * (1 - Smooth((k - recoverStart) / (1 - recoverStart)))
end

function Warrior.pose(ctx)
    local add, offset = ctx.add, ctx.offset
    local sinp, breathe, loco = ctx.sinp, ctx.breathe, ctx.loco

    if ctx.dead then
        -- 战士倒地沿用默认重倒姿态，避免为死亡单独调参。
        Default.pose(ctx)
        return
    end

    -- ---------- 跑姿：全身动力链 ----------
    -- loco 在 ENG-005 已有低速下限，这里所有幅度都乘 loco，保证小步也全身协调。
    local lean = 12 * loco
    add("Bip001 Waist", lean * 0.35, X)
    add("Bip001 Spine", lean * 0.75, X)
    add("Bip001 Spine1", lean * 0.55, X)

    -- 步频 2 倍垂直起伏；脚落地相位附近最低，腾空相位抬高。
    local bob = 0.055 * loco * math.cos(ctx.phase * 2 - 0.6)
    offset("Bip001", 0, bob, 0)

    -- 左右侧倾 + 肩髋反向扭转，制造跑步对抗感。
    add("Bip001", 3.5 * loco * sinp, Z)
    local twist = 9 * loco * sinp
    add("Bip001 L Clavicle", -twist, Y)
    add("Bip001 R Clavicle", twist, Y)
    add("Bip001 L Thigh", twist * 0.55, Y)
    add("Bip001 R Thigh", -twist * 0.55, Y)

    -- 腿：大幅前后摆 + 后摆小腿折叠 + 脚掌缓冲。
    local legSwing = 34 * loco * sinp
    add("Bip001 L Thigh", legSwing, X)
    add("Bip001 R Thigh", -legSwing, X)
    add("Bip001 L Calf", -math.max(0, -sinp) * 42 * loco, X)
    add("Bip001 R Calf", -math.max(0, sinp) * 42 * loco, X)
    add("Bip001 L Foot", math.max(0, sinp) * 12 * loco, X)
    add("Bip001 R Foot", math.max(0, -sinp) * 12 * loco, X)

    -- 手臂与同侧腿反向，肘部常弯，摆幅明显大于旧实现。
    local armSwing = 42 * loco * sinp
    add("Bip001 L UpperArm", -armSwing, X)
    add("Bip001 R UpperArm", armSwing, X)
    add("Bip001 L Forearm", -28 * loco - 10 * loco * sinp, X)
    add("Bip001 R Forearm", -28 * loco + 10 * loco * sinp, X)

    -- 头部反向补偿（ENG-007）：躯干前倾链累计约 23.9°（世界 pitch），旧系数
    -- 0.55 只补 6.6°，头部世界 pitch 仍达 17.3°、相对颈部仰 6.6° → 视觉"仰头走"。
    -- 实测 Head 局部 X 与世界 pitch 近 1:1，把系数提到 1.75（-21°）将头部压回
    -- idle 基准（~3°）附近，视线水平偏下；去掉原 Neck 绕 Z 的不稳定侧仰。
    add("Bip001 Head", -lean * 1.75, X)

    -- 静止呼吸仅作为底色，不动腿。
    add("Bip001 Spine1", 1.2 * breathe, X)

    -- ---------- 攻击：idle→蓄力滑入 → 停顿 → 双臂挥下 → 收势 ----------
    -- ENG-010 重做：手臂重新做主运动；+X 实测 = 手在头前上方，旧 -108° = 手在头后方。
    -- attackBladeDir 已降级为浅方向修正，只保证剑尖朝前下不穿模，不再让剑独自转 117°。
    if ctx.action == "attack" then
        local k = ctx.actionK
        -- ENG-007：下劈窗口 0.50，StrikeEase 近匀速；三段时序保留。
        -- ENG-010：recoverStart 0.90→0.96，避免收势过早把双手分开。
        local holdEnd, strikeSpan, recoverStart = ATTACK_HOLD_END, ATTACK_STRIKE_SPAN, ATTACK_RECOVER_START

        -- 下盘（保留 ENG-006）：蓄力微弓下沉，下劈蹬地，收势复位。
        local thigh = AttackValue(k, 20, -8, holdEnd, strikeSpan, recoverStart)
        local calf = AttackValue(k, -26, 6, holdEnd, strikeSpan, recoverStart)
        -- ENG-015：下盘下沉从 -0.10→-0.20（旧 -0.28 过深、叠加上肢降手会让重心过低）。
        -- 手腕下降主要靠 armX 挥下 + 前臂屈完成，rootY 只做重心配合。
        local rootY = AttackValue(k, -0.08, -0.14, holdEnd, strikeSpan, recoverStart)
        offset("Bip001", 0, rootY, 0)
        add("Bip001 L Thigh", thigh, X)
        add("Bip001 R Thigh", thigh, X)
        add("Bip001 L Calf", calf, X)
        add("Bip001 R Calf", calf, X)

        -- 腰马合一（ENG-015 实测重建）：eng015_calib2.lua 实测本 rig 的 +X 脊柱 = 后仰
        -- （spine=+30 → headFront=-0.33、headPitch=+42°），-X 才是前俯（spine=-30 → headFront=+0.29）。
        -- 旧代码 +30 写成了"前压"实为后仰，正是 k=0.81 全身后仰根因。
        -- 新：起手 +6（微后引，≤8°合规），下劈 -20（前俯，头到髋前方），平滑过渡。
        local spine = AttackValue(k, -2, -20, holdEnd, strikeSpan, recoverStart)
        add("Bip001 Waist", spine * 0.45, X)
        add("Bip001 Spine", spine * 0.65, X)
        add("Bip001 Spine1", spine * 0.55, X)
        local twistAtk = AttackValue(k, 16, -22, holdEnd, strikeSpan, recoverStart)
        add("Bip001 Spine1", twistAtk, Y)
        add("Bip001 Head", -spine * 0.35, X)

        -- 双手（ENG-015 按帧重做）：eng015_calib/candidate.lua 实测标定结论——
        --   ① 旧 armX 160→90 全程手腕都在头部以上（handUp +0.36→+0.06），是"举手投降/头顶插地"根因；
        --   ② 本 rig 降手(减小 X)会让双手散开、Y/clavZ 内收反抬手，dist<0.2 与 handUp≤-0.25 不可兼得；
        --   ③ 折中最优：起手 X=118/Y=15/clavZ=50（手在头侧 handUp≈+0.04），
        --      下劈 X≈58/Y=12/clavZ=30/foreX=85（手到胸腹 handUp≈-0.20、dist≈0.25）。
        -- 主轴 118→58 挥下 60°，配合前臂屈曲把手腕真实带到胸前下方；socket 只做浅修正。
        local armSpan = 0.28  -- 下劈窗 0.34→0.62
        local armX = AttackValue(k, 110, 58, holdEnd, armSpan, recoverStart)
        local armY = AttackValue(k, 15, 5, holdEnd, armSpan, recoverStart)
        local clavZ = AttackValue(k, 50, 15, holdEnd, armSpan, recoverStart)
        local foreX = AttackValue(k, 20, 70, holdEnd, armSpan, recoverStart)
        add("Bip001 R UpperArm", armX, X)
        add("Bip001 L UpperArm", armX, X)
        add("Bip001 R UpperArm", armY, Y)
        add("Bip001 L UpperArm", -armY, Y)
        add("Bip001 R Clavicle", clavZ, Z)
        add("Bip001 L Clavicle", -clavZ, Z)
        -- 前臂屈曲：下劈时肘部收，手腕进一步下沉并靠近身体中线（calib3 实测 foreX↑则 handUp↓、dist↓）。
        add("Bip001 R Forearm", foreX, X)
        add("Bip001 L Forearm", foreX, X)

        -- ENG-016 手腕：绑定态手腕 localRot 恒定（w≈0.87），视觉上是僵直/扭腕。
        -- wrist_calib 实测左右手 worldRot 固有差 62.3°（rest pose 不对称，下限）；
        -- 同向 rx 前屈保持该差不变、镜像 ry/rz 反增至 114~157°，故只做同向小幅 rx。
        -- 剑方向由 blend=1 的 attackBladeDir 接管，手腕旋转不影响它（calib C组实测）。
        -- 随收势回 0，非攻击态不写手腕 → idle 剑精确回退 socket 常量。
        local wristX = AttackValue(k, 18, 10, holdEnd, armSpan, recoverStart)
        add("Bip001 R Hand", wristX, X)
        add("Bip001 L Hand", wristX, X)

        -- 跑姿与攻击叠加时完全抵消跑动摆幅，避免步态残留把手腕高位抬离标定值。
        local damp = 1 - Smooth(k / 0.10)
        add("Bip001 L Thigh", -legSwing * damp, X)
        add("Bip001 R Thigh", legSwing * damp, X)
        add("Bip001 L UpperArm", armSwing * damp, X)
        add("Bip001 R UpperArm", -armSwing * damp, X)
    elseif ctx.action == "cast" then
        -- 战士施法沿用默认双手上举，保持职业差异集中在移动/攻击。
        local env = math.sin(ctx.actionK * math.pi)
        add("Bip001 L UpperArm", -40 * env, X)
        add("Bip001 R UpperArm", -40 * env, X)
        add("Bip001 L UpperArm", 55 * env, Z)
        add("Bip001 R UpperArm", -55 * env, Z)
        add("Bip001 L Forearm", -30 * env, X)
        add("Bip001 R Forearm", -30 * env, X)
        add("Bip001 Head", -8 * env, X)
    end
end

AnimProfiles.Default = Default
AnimProfiles.Warrior = Warrior

---@type table<string, table>
AnimProfiles.ByRole = {
    tank = Warrior,
    mage = Default,
    dps = Default,
    support = Default,
}

--- 注册/覆盖某个 role 的 profile。新增职业只需调用这里。
---@param role string
---@param profile table
function AnimProfiles.RegisterRole(role, profile)
    if role and profile and profile.pose then AnimProfiles.ByRole[role] = profile end
end

---@param role string|nil
---@return table
function AnimProfiles.ForRole(role)
    return (role and AnimProfiles.ByRole[role]) or Default
end

---@param heroId string|nil
---@return table
function AnimProfiles.ForHero(heroId)
    if not heroId then return Default end
    local hero = Heroes.Get(heroId)
    return AnimProfiles.ForRole(hero and hero.role or nil)
end

return AnimProfiles
