// SDK core is loaded by the pinned script in index.html.
//
// 缺桥时不在模块求值阶段抛错（否则整条 main.js 导入链会失败、游戏起不来），
// 改为访问 Instance 时才失败，由调用方（adRewards）捕获并提示广告服务不可用。
const KEY = "117a410b7386ba65dc835e8a37ce94ff73380189494ae787360436199c413333";

let cachedRuntime = null;

function resolveRuntime() {
    // 只解析一次：重复调用 load() 可能重新执行 SDK 模块。
    if (cachedRuntime) return cachedRuntime;
    try {
        const load = typeof window !== 'undefined' ? window.__PM_SDK_REQUIRE__ : null;
        if (typeof load !== 'function') return null;
        cachedRuntime = load(KEY) || null;
    } catch {
        cachedRuntime = null;
    }
    return cachedRuntime;
}

const runtime = resolveRuntime();

export const AssetError = runtime?.["AssetError"];
export const createAssetService = runtime?.["createAssetService"];
export const getAssetService = runtime?.["getAssetService"];

/** 惰性取实例：SDK 脚本晚于模块加载时仍可用；缺桥时只有真正取 Instance 才报错。 */
export const AssetService = {
    get Instance() {
        const current = resolveRuntime();
        if (!current || !current["AssetService"]) throw new Error('SDK_RUNTIME_NOT_LOADED');
        return current["AssetService"].Instance;
    },
};
