-- 本地 preview validate 专用：ENG-008 临时调试开关取证（不参与游戏启动）。
-- 验证三层：
--   A) 数据层：主角 maxHp/atkSpeed、Warrior.attackTime、M01 敌人 maxHp/atkSpeed 覆盖 + ResolveEntry 展开
--   B) 运行时：玩家/敌人血量生效、战斗可推进
--   C) 行为层：触发 attack 后逐帧采样 actionTime，确认按放慢后的 1.5s 完整播放且不被冷却重置
-- 本轮只读不改游戏状态（除触发一次表现层 attack）。
local AppState = require("Game.App.AppState")
local Player = require("Game.Battle.Player")
local AnimProfiles = require("Game.Battle.AnimProfiles")
local Heroes = require("Game.Data.Heroes")
local M01 = require("Game.Data.M01")
local EnemiesData = require("Game.Data.Enemies")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

-- ---------- A) 数据层断言 ----------
V.atFrame(30, function()
    local knight = Heroes.Get("hero_knight")
    V.assert(knight ~= nil, "hero_knight def exists")
    V.assert(knight.baseStats.maxHp == 3000, "hero_knight baseStats.maxHp=3000 (ENG-008)")
    V.assert(knight.baseStats.atkSpeed == 0.55, "hero_knight baseStats.atkSpeed=0.55 (ENG-008)")
    V.assert(AnimProfiles.Warrior.attackTime == 1.5, "Warrior.attackTime=1.5 (ENG-008)")

    local expected = {
        ash_beast = 800, ash_hound = 700, ash_brute = 1200,
        bandit_veteran = 1200, cinder_wisp_scout = 550, cinder_wisp = 650,
    }
    local physical = { ash_beast = true, ash_hound = true, ash_brute = true, bandit_veteran = true }
    local checked = 0
    for _, raw in ipairs(M01.Enemies) do
        local want = expected[raw.enemyId]
        V.assert(want ~= nil, "M01 enemy " .. tostring(raw.enemyId) .. " is in ENG-008 expected table")
        V.assert(raw.maxHp == want,
            "M01 " .. raw.enemyId .. ".maxHp override=" .. want)
        if physical[raw.enemyId] then
            V.assert(raw.atkSpeed == 0.55, "M01 " .. raw.enemyId .. ".atkSpeed override=0.55")
        end
        -- 验证 ResolveEntry 展开后覆盖字段生效（证明只影响第一章、不污染全局 registry）
        local resolved = EnemiesData.ResolveEntry(raw)
        V.assert(resolved.maxHp == want,
            "ResolveEntry " .. raw.enemyId .. ".maxHp=" .. want .. " (M01 override wins)")
        print(string.format("[ENG008] enemy %-18s maxHp=%d atkSpeed=%s",
            raw.enemyId, resolved.maxHp or -1, tostring(resolved.atkSpeed)))
        checked = checked + 1
    end
    V.assert(checked == 6, "M01 has exactly 6 enemies covered (no boss missed)")
end)

-- ---------- B) 运行时血量 + 冷却关系 ----------
V.atFrame(40, function()
    local itemInfo = _G.DebugItemInfo and _G.DebugItemInfo() or nil
    local u = itemInfo and itemInfo.unit or nil
    if u then
        print(string.format("[ENG008] player hp=%s/%s atkSpeed=%s cooldown=%.3f",
            tostring(u.hp), tostring(u.maxHp), tostring(u.atkSpeed), 1.0 / (u.atkSpeed or 1.1)))
        V.assert(u.maxHp == 3000, "runtime player unit.maxHp=3000")
        V.assert((1.0 / u.atkSpeed) > (AnimProfiles.Warrior.attackTime),
            "player cooldown(1.818s) > Warrior attack anim(1.5s), no reset")
    end
    local enemies = _G.DebugEnemyInfo and _G.DebugEnemyInfo() or nil
    if enemies then
        for _, e in ipairs(enemies) do
            print(string.format("[ENG008] runtime enemy %-18s hp=%s alive=%s",
                tostring(e.name), tostring(e.hp), tostring(e.alive)))
        end
        V.assert(#enemies == 6, "runtime M01 enemy count=6")
    end
end)

-- ---------- C) 玩家攻击动画完整播放（不被重置） ----------
local trace = {}
local maxActionTime = 0
local resetCount = 0
local prevActionTime = 0

V.atFrame(70, function()
    local v = Player.GetView()
    V.assert(v ~= nil, "player view exists")
    if v then
        v:PlayAction("attack")
        print("[ENG008] attack fired at frame 70, action=" .. tostring(v.action))
    end
end)

for f = 71, 210 do
    V.atFrame(f, function()
        local v = Player.GetView()
        if not v then return end
        if v.action == "attack" then
            if v.actionTime > maxActionTime then maxActionTime = v.actionTime end
            -- actionTime 在动作仍为 attack 时回落 => 被 PlayAction 重置
            if v.actionTime + 0.02 < prevActionTime then resetCount = resetCount + 1 end
            prevActionTime = v.actionTime
            if (#trace < 40) and (f % 5 == 0) then
                trace[#trace + 1] = string.format("f=%d at=%.3f", f, v.actionTime)
            end
        else
            prevActionTime = 0
        end
    end)
end

V.atFrame(215, function()
    for i = 1, #trace do print("[ENG008] ATK " .. trace[i]) end
    print(string.format("[ENG008] attack maxActionTime=%.3f resetCount=%d", maxActionTime, resetCount))
    -- 放慢后动画应播到接近 1.5s（>1.3s），且中途不被重置
    V.assert(maxActionTime > 1.3, "attack anim plays to >1.3s (slowed 1.5s, not cut at 0.58s)")
    V.assert(resetCount == 0, "attack anim never reset mid-play (cooldown > anim duration)")
end)
