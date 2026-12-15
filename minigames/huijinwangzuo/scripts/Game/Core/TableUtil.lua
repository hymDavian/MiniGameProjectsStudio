-- ============================================================================
-- 表工具：统一浅拷贝/浅合并
--
-- 定义与运行时状态解耦时到处需要「复制一张表再改」，此前散落十余处手写循环。
-- 只做浅拷贝；嵌套表需调用方自行深拷（当前所有使用点都只需顶层隔离）。
-- ============================================================================

local TableUtil = {}

--- 浅拷贝到新表
---@param src table|nil
---@return table
function TableUtil.Copy(src)
    local out = {}
    if src then
        for k, v in pairs(src) do out[k] = v end
    end
    return out
end

--- 浅合并到 dst（覆盖同名键），返回 dst
---@param dst table
---@param src table|nil
---@return table
function TableUtil.Merge(dst, src)
    if src then
        for k, v in pairs(src) do dst[k] = v end
    end
    return dst
end

return TableUtil
