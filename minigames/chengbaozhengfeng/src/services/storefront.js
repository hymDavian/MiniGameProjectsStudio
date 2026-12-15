/**
 * 局外商城服务：内购（服务端发货）与激励视频广告的统一入口。
 * - SDK 只在运行时按需加载，加载失败不会影响单机玩法启动。
 * - 到账以服务器订单 delivered 为准，本地发奖由 progression 按 cpOrderId 幂等写入。
 */

const PRODUCT_META = {
    war_merit_small: {
        name: "战功小袋",
        tag: "入门",
        desc: "立得 600 战功，1 派对币等值 1 战功。",
    },
    war_merit_medium: {
        name: "军饷袋",
        tag: "推荐",
        desc: "立得 1800 战功，兵种与技能一起补齐。",
    },
    war_merit_large: {
        name: "战功宝库",
        tag: "超值",
        desc: "立得 4800 战功，快速铺开封测阵容。",
    },
    royal_month: {
        name: "王者月俸",
        tag: "月卡",
        desc: "立即获得 1200 战功；30 天内战斗战功收益 +25%。",
    },
};

const FALLBACK_CATALOG = [
    {
        kind: "sku",
        code: "war_merit_small",
        name: "战功小袋",
        price: 600,
        rewards: [{ kind: "currency", key: "war_merit", amount: 600 }],
    },
    {
        kind: "sku",
        code: "war_merit_medium",
        name: "军饷袋",
        price: 1800,
        rewards: [{ kind: "currency", key: "war_merit", amount: 1800 }],
    },
    {
        kind: "sku",
        code: "war_merit_large",
        name: "战功宝库",
        price: 4800,
        rewards: [{ kind: "currency", key: "war_merit", amount: 4800 }],
    },
    {
        kind: "sku",
        code: "royal_month",
        name: "王者月俸",
        price: 1200,
        rewards: [
            { kind: "currency", key: "war_merit", amount: 1200 },
            { kind: "entitlement", key: "royal_month", amount: 1, durationSeconds: 2592000 },
        ],
    },
];

const PRODUCT_ORDER = ["war_merit_small", "royal_month", "war_merit_medium", "war_merit_large"];

function sortProducts(list) {
    return list.slice().sort(function (a, b) {
        const ai = PRODUCT_ORDER.indexOf(a.code);
        const bi = PRODUCT_ORDER.indexOf(b.code);
        if (ai < 0 && bi < 0) return (a.price || 0) - (b.price || 0);
        if (ai < 0) return 1;
        if (bi < 0) return -1;
        return ai - bi;
    });
}

let iap = null;
let catalogItems = [];
let state = "idle";
let lastError = "";
let initPromise = null;
let adModule = null;
let pendingOrderId = "";

function rewardText(rewards) {
    const parts = [];
    const list = Array.isArray(rewards) ? rewards : [];
    for (let i = 0; i < list.length; i += 1) {
        const reward = list[i];
        if (!reward) continue;
        if (reward.kind === "currency" && reward.key === "war_merit") {
            parts.push("战功 × " + reward.amount);
        } else if (reward.kind === "entitlement" && reward.key === "royal_month") {
            parts.push("王者月俸 30 天");
        } else if (reward.kind === "item") {
            parts.push("物资 × " + reward.amount);
        }
    }
    return parts.join(" · ");
}

export function describeProduct(item) {
    const meta = PRODUCT_META[item.code] || {};
    return {
        code: item.code,
        name: item.name || meta.name || item.code,
        price: item.price,
        tag: meta.tag || "",
        desc: meta.desc || "",
        rewardText: rewardText(item.rewards),
        rewards: Array.isArray(item.rewards) ? item.rewards : [],
    };
}

export function getStorefrontSnapshot() {
    const list = sortProducts(catalogItems.length ? catalogItems : FALLBACK_CATALOG);
    return {
        state: state,
        error: lastError,
        fallback: !catalogItems.length,
        products: list.map(describeProduct),
        pendingOrderId: pendingOrderId,
    };
}

export function getProduct(code) {
    const list = catalogItems.length ? catalogItems : [];
    for (let i = 0; i < list.length; i += 1) {
        if (list[i].code === code) return list[i];
    }
    return null;
}

export function setPendingOrderId(orderId) {
    pendingOrderId = orderId || "";
}

async function loadIap() {
    const mod = await import("./IapDeliveryService.js");
    return mod.IapDeliveryService.Instance;
}

async function doInit() {
    state = "loading";
    lastError = "";
    try {
        iap = await loadIap();
        await iap.StartAsync();
        let catalog = null;
        try {
            catalog = await iap.GetCatalogAsync();
        } catch (error) {
            catalog = null;
        }
        catalogItems = catalog && Array.isArray(catalog.items)
            ? catalog.items.filter(function (item) { return item && item.kind === "sku"; })
            : [];
        state = "ready";
    } catch (error) {
        iap = null;
        catalogItems = [];
        state = "failed";
        lastError = (error && (error.message || error.code)) || "内购服务暂不可用";
        if (String(lastError).indexOf("SDK_RUNTIME_NOT_LOADED") >= 0) {
            lastError = "内购服务尚未就绪，请在 233 乐园 App 内打开游戏。";
        }
    }
    let assets = null;
    let orders = [];
    if (state === "ready") {
        try {
            assets = await iap.GetAssetsAsync();
        } catch (error) {
            assets = null;
        }
        try {
            const result = await iap.GetOrdersAsync();
            orders = result && Array.isArray(result.items) ? result.items : [];
        } catch (error) {
            orders = [];
        }
    }
    return { state: state, error: lastError, products: getStorefrontSnapshot().products, assets: assets, orders: orders };
}

export function initStorefront() {
    if (!initPromise) initPromise = doInit();
    return initPromise;
}

/** 网络或环境恢复后允许重新连接一次。 */
export function retryStorefront() {
    initPromise = null;
    return initStorefront();
}

export async function purchaseProduct(code) {
    if (!iap || state !== "ready") {
        throw new Error(state === "failed" && lastError ? lastError : "内购服务暂不可用，请稍后重试");
    }
    return iap.PurchaseAsync(code);
}

export async function recoverOrder(orderId) {
    if (!iap || state !== "ready") {
        throw new Error("内购服务暂不可用，请稍后重试");
    }
    return iap.RecoverPurchaseAsync(orderId, { waitForDelivery: false });
}

export async function refreshPaidAssets() {
    if (!iap || state !== "ready") return null;
    try {
        return await iap.GetAssetsAsync();
    } catch (error) {
        return null;
    }
}

export async function listOrders() {
    if (!iap || state !== "ready") return [];
    try {
        const result = await iap.GetOrdersAsync();
        return result && Array.isArray(result.items) ? result.items : [];
    } catch (error) {
        return [];
    }
}

/**
 * 拉起一次激励视频。预览环境在 PC 上由 SDK 自身提供模拟结果弹框。
 * 只有 result.success 为 true 才可发奖。
 */
export async function watchRewardAd() {
    try {
        if (!adModule) {
            adModule = await import("./RewardAdService.js");
        }
        return await adModule.rewardAd.showRewardVideoAd({ timeoutMs: 120000 });
    } catch (error) {
        return {
            success: false,
            status: null,
            reason: "exception",
            mocked: false,
            message: (error && error.message) || "广告服务暂不可用",
        };
    }
}
