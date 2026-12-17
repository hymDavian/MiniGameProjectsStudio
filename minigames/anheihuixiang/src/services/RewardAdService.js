// SDK core is loaded by the pinned script in index.html.
//
// 这里不能在模块求值阶段抛错：广告不是进入游戏的必要条件，
// 而 index.html 的 SDK 脚本一旦加载失败或 SRI 不匹配，
// 顶层 throw 会让整条 main.js 导入链失败，玩家只看到"游戏程序加载失败"。
// 改为首次调用时才解析运行时；缺桥时返回与 tap-ad.js 一致的 sdk_missing 结果。
const KEY = "421fa181e444d815bcd137e1a2b0e00c18c43ce2bae8c84507ec380eb90b0d3d";

function resolveRuntime() {
    // 只解析一次：重复调用 load() 可能重新执行 SDK 模块并新建广告实例。
    // 首次调用时桥还没注入就先返回 null，等下一次调用再解析。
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

let cachedRuntime = null;

const runtime = resolveRuntime();

export const AD_STATUS = runtime?.["AD_STATUS"];
export const AD_TYPE = runtime?.["AD_TYPE"];
export const getBuildProfile = runtime?.["getBuildProfile"];
export const isLikelyLeyuanApp = runtime?.["isLikelyLeyuanApp"];
export const isPreviewBuild = runtime?.["isPreviewBuild"];
export const shouldAutoMockOnFailure = runtime?.["shouldAutoMockOnFailure"];
export const shouldShowIaaDebugPanel = runtime?.["shouldShowIaaDebugPanel"];

/**
 * 激励视频封装：运行时只在首次调用时解析并缓存，
 * 这样 233 广告 SDK 脚本晚于模块加载时也能正常生效。
 * 缺桥时统一返回 sdk_missing，由业务层提示"广告组件未加载"而不是让游戏起不来。
 */
export const rewardAd = {
    isSdkLoaded() {
        const current = resolveRuntime();
        return current ? current.rewardAd?.isSdkLoaded?.() === true : false;
    },
    isAdSupported() {
        const current = resolveRuntime();
        if (!current || typeof current.rewardAd?.isAdSupported !== 'function') return Promise.resolve(false);
        try {
            return Promise.resolve(current.rewardAd.isAdSupported());
        } catch (error) {
            return Promise.reject(error);
        }
    },
    showRewardVideoAd(options) {
        const current = resolveRuntime();
        if (!current || typeof current.rewardAd?.showRewardVideoAd !== 'function') {
            return Promise.resolve({ success: false, status: null, reason: 'sdk_missing', mocked: false });
        }
        try {
            return Promise.resolve(current.rewardAd.showRewardVideoAd(options));
        } catch (error) {
            return Promise.reject(error);
        }
    },
    isMockMode() {
        const current = resolveRuntime();
        return current ? current.rewardAd?.isMockMode?.() === true : false;
    },
    destroy() {
        const current = resolveRuntime();
        try {
            current?.rewardAd?.destroy?.();
        } catch {
            /* 销毁失败不影响游戏继续运行。 */
        }
    },
};
