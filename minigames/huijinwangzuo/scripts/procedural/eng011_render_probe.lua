-- ENG-011 只读渲染参数探针（不参与游戏启动，仅在 --validate-test 显式加载时执行）
-- 目的：坐实 EnsureLightGroup() 执行后 Zone/Light 的真实运行时参数，替代凭范例推断。
-- 不修改任何游戏状态；只在 m01 关卡装配完成后 print 数值。

local AppState = require("Game.App.AppState")

V.atFrame(2, function() AppState.EnterBattle("m01") end)

local function N(v)
    if v == nil then return "nil" end
    if type(v) == "number" then return string.format("%.4f", v) end
    return tostring(v)
end

local function C(c)
    if not c then return "nil" end
    local ok, s = pcall(function()
        return string.format("(%.4f,%.4f,%.4f,%.4f)", c.r, c.g, c.b, c.a)
    end)
    if ok then return s end
    return tostring(c)
end

local function V3(v)
    if not v then return "nil" end
    local ok, s = pcall(function()
        return string.format("(%.4f,%.4f,%.4f)", v.x, v.y, v.z)
    end)
    if ok then return s end
    return tostring(v)
end

-- 安全读取：属性不存在时返回 "<API-N/A: err>"，绝不因探针本身产生 lua error
local function Safe(label, fn)
    local ok, val = pcall(fn)
    if ok then
        print(string.format("[ENG011] %s = %s", label, val))
    else
        print(string.format("[ENG011] %s = <API-N/A: %s>", label, tostring(val)))
    end
end

V.atFrame(12, function()
    print("[ENG011] ===== RENDER PARAMS PROBE BEGIN =====")

    local scene = V.scene()
    print("[ENG011] scene_exists = " .. tostring(scene ~= nil))
    if not scene then
        print("[ENG011] scene is nil; probe aborted")
        return
    end

    local lg = scene:GetChild("LightGroup", false)
    print("[ENG011] LightGroup_node_exists = " .. tostring(lg ~= nil))
    if not lg then
        print("[ENG011] LightGroup node missing; probe aborted")
        return
    end

    local zone = lg:GetComponent("Zone", true)
    local light = lg:GetComponent("Light", true)
    print("[ENG011] zone_component_exists = " .. tostring(zone ~= nil))
    print("[ENG011] light_component_exists = " .. tostring(light ~= nil))

    if zone then
        -- Toon 参数（.emmylua/Zone.d.lua ToonShadingParams）
        Safe("toon.shadowHSV", function() return V3(zone:GetToonShadingParams().shadowHSV) end)
        Safe("toon.skinShadowTint", function() return C(zone:GetToonShadingParams().skinShadowTint) end)
        Safe("toon.mainLightMaxContribution", function() return C(zone:GetToonShadingParams().mainLightMaxContribution) end)
        Safe("toon.mainLightMultiplier", function() return C(zone:GetToonShadingParams().mainLightMultiplier) end)
        Safe("toon.rimTint", function() return C(zone:GetToonShadingParams().rimTint) end)
        Safe("toon.rimIntensity", function() return N(zone:GetToonShadingParams().rimIntensity) end)
        Safe("toon.depthEffectsSimpleOffset", function() return N(zone:GetToonShadingParams().depthEffectsSimpleOffset) end)
        Safe("toon.rimDepthThreshold", function() return N(zone:GetToonShadingParams().rimDepthThreshold) end)
        Safe("toon.rimDepthFadeRange", function() return N(zone:GetToonShadingParams().rimDepthFadeRange) end)
        Safe("toon.depthShadowInfluence", function() return N(zone:GetToonShadingParams().depthShadowInfluence) end)

        -- 曝光 / tonemap / 泛光
        Safe("zone.autoExposureEnabled", function() return tostring(zone.autoExposureEnabled) end)
        Safe("zone.autoExposurePlusEnabled", function() return tostring(zone.autoExposurePlusEnabled) end)
        Safe("zone.autoExposureBias", function() return N(zone.autoExposureBias) end)
        Safe("zone.autoExposureMinBrightness", function() return N(zone.autoExposureMinBrightness) end)
        Safe("zone.autoExposureMaxBrightness", function() return N(zone.autoExposureMaxBrightness) end)
        Safe("zone.autoExposureForceTarget", function() return tostring(zone.autoExposureForceTarget) end)
        Safe("zone.tonemapMode", function() return N(zone.tonemapMode) end)
        Safe("zone.bloomMode", function() return N(zone.bloomMode) end)
        Safe("zone.bloomThreshold", function() return N(zone.bloomThreshold) end)
        Safe("zone.bloomWeight", function() return N(zone.bloomWeight) end)
        Safe("zone.bloomPlusEnabled", function() return tostring(zone.bloomPlusEnabled) end)
        Safe("zone.bloomPlusIntensity", function() return N(zone.bloomPlusIntensity) end)
        Safe("zone.bloomUEIntensity", function() return N(zone.bloomUEIntensity) end)
        Safe("zone.bloomUEThreshold", function() return N(zone.bloomUEThreshold) end)

        -- IBL / 雾
        Safe("zone.envTextureDiffIntensity", function() return N(zone.envTextureDiffIntensity) end)
        Safe("zone.envTextureSpecIntensity", function() return N(zone.envTextureSpecIntensity) end)
        Safe("zone.envSpecTexture", function()
            local t = zone.envSpecTexture
            if not t then return "nil (未加载)" end
            local ok2, nm = pcall(function() return t:GetName() end)
            return ok2 and tostring(nm) or tostring(t)
        end)
        Safe("zone.fogColor", function() return C(zone.fogColor) end)
        Safe("zone.depthFogStart", function() return N(zone.depthFogStart) end)
        Safe("zone.depthFogEnd", function() return N(zone.depthFogEnd) end)
        Safe("zone.priority", function() return N(zone.priority) end)
    end

    if light then
        Safe("light.brightness", function() return N(light.brightness) end)
        Safe("light.useTemperature", function() return tostring(light.useTemperature) end)
        Safe("light.color", function() return C(light.color) end)
        Safe("light.lightType", function() return N(light.lightType) end)
        Safe("light:GetAttribute(Light Units)", function()
            local v = light:GetAttribute("Light Units")
            if not v then return "nil" end
            local ok2, n = pcall(function() return v:GetInt() end)
            return ok2 and tostring(n) or tostring(v)
        end)
    end

    print("[ENG011] ===== RENDER PARAMS PROBE END =====")
    V.assert(true, "ENG011 render probe executed")
end)
