-- ============================================================================
-- 武器装备槽（ENG-002）
--
-- 复用 SaveManager.loadouts[heroId].weapon，不占 relics 的 1/2 槽。
-- 本模块只管 id 的读写与校验；表现层刷新通过 SetApplyHandler 注册的回调完成，
-- 避免 App 层 require Battle 层（项目分层约定）。
-- ============================================================================

local SaveManager = require("Game.App.SaveManager")
local Weapons = require("Game.Data.Weapons")

local WeaponLoadout = {}

-- 新存档默认持程序化剑；显式卸下存 false，与"尚未设置"区分。
WeaponLoadout.DEFAULT_WEAPON = "ash_sword"

---@type fun(heroId: string, slot: string, weaponId: string|nil)|nil
local applyHandler_ = nil

--- 注册"装备变更后刷新表现"的回调（由 Player 在 Create 时设置）。
---@param fn fun(heroId: string, slot: string, weaponId: string|nil)|nil
function WeaponLoadout.SetApplyHandler(fn)
    applyHandler_ = fn
end

--- 读取英雄当前某槽的武器 id。
---@param heroId string|nil
---@param slot string|nil 省略为 mainHand
---@return string|nil
function WeaponLoadout.Get(heroId, slot)
    if not heroId then return nil end
    local d = SaveManager.Get()
    local lo = d.loadouts and d.loadouts[heroId]
    local saved = lo and lo.weapon and lo.weapon[slot or Weapons.MAIN_HAND]
    if saved == nil then return WeaponLoadout.DEFAULT_WEAPON end
    if saved == false then return nil end
    return saved
end

--- 装备 / 卸下（weaponId=nil 即卸下）。校验失败时不改存档。
---@param heroId string|nil
---@param slot string|nil
---@param weaponId string|nil
---@return boolean ok, string|nil reason
function WeaponLoadout.Set(heroId, slot, weaponId)
    if not heroId then return false, "missing_hero" end
    slot = slot or Weapons.MAIN_HAND
    if weaponId ~= nil and not Weapons.Get(weaponId) then
        return false, "unknown_weapon"
    end

    local d = SaveManager.Get()
    d.loadouts = d.loadouts or {}
    local lo = d.loadouts[heroId]
    if not lo then
        lo = {}
        d.loadouts[heroId] = lo
    end
    lo.weapon = lo.weapon or {}
    lo.weapon[slot] = (weaponId == nil) and false or weaponId
    SaveManager.Save()

    if applyHandler_ then applyHandler_(heroId, slot, weaponId) end
    return true
end

---@param heroId string|nil
---@param slot string|nil
---@return boolean ok, string|nil reason
function WeaponLoadout.Clear(heroId, slot)
    return WeaponLoadout.Set(heroId, slot, nil)
end

return WeaponLoadout
