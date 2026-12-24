/**
 * 铁冠之下 · H5 平台宿主。
 *
 * 公共接口来自总集 shared/platform/h5（vendor/platform 目录联接）。
 * 本文件只做一件事：把本项目已安装的 233 SDK（pm-iaa / pm-iap / pm-assets）
 * 以真实能力交给公共层；业务统一 import { platform } 走 createPlatform，不再直接碰 SDK。
 *
 * - 233：真实 233 运行时（产品配置来自 src/config/game.json 的 iap / SDK 锁版）；
 * - TapTap：渠道 adapter 仍把同一组 233 运行时哈希映射到 TapTap 广告 / 本地军需，
 *   因此这里的绑定在 TapTap 构建中也能工作；id 标记为 taptap，避免 233 身份混入；
 * - 本地存档、云存档仍由 core/save.js 与 services/cloudSave.js 负责（未在本轮迁移）；
 *   233 当前没有云存档绑定，TapTap 云存档仍走原桥接。
 */
import { createPlatform } from '../vendor/platform/index.js';
import { createLeyuanHost } from '../vendor/platform/hosts.js';

const isTapTap = () => typeof window !== 'undefined' && window.__PM_PLATFORM__ === 'taptap';

async function assetService() {
    const mod = await import('./services/AssetService.js');
    return mod.AssetService.Instance;
}
async function iapDeliveryService() {
    const mod = await import('./services/IapDeliveryService.js');
    return mod.IapDeliveryService.Instance;
}
async function iapService() {
    const mod = await import('./services/IapService.js');
    return mod.iap;
}

/**
 * 军需/内购全链路（commerce）：assets 对应 pm-assets（钱包/消费/活动），
 * iap 对应 pm-iap delivery（商品/订单/购买/兑换/恢复）。业务只认回执，不自行改余额。
 */
const commerce = {
    assets: {
        start: async () => (await assetService()).StartAsync(),
        catalog: async () => (await assetService()).GetCatalogAsync(),
        wallet: async () => (await assetService()).GetAssetsAsync(),
        consume: async (code, requestId, version) => (await assetService()).ConsumeAsync(code, requestId, version),
        claimActivity: async (code, requestId) => (await assetService()).ClaimActivityAsync(code, requestId),
        operation: async (requestId) => (await assetService()).GetOperationAsync(requestId),
        disconnect: async () => (await assetService()).Disconnect(),
    },
    iap: {
        start: async () => (await iapDeliveryService()).StartAsync(),
        catalog: async () => (await iapDeliveryService()).GetCatalogAsync(),
        wallet: async () => (await iapDeliveryService()).GetAssetsAsync(),
        orders: async () => (await iapDeliveryService()).GetOrdersAsync(),
        order: async (id) => (await iapDeliveryService()).GetOrderAsync(id),
        purchase: async (code) => (await iapDeliveryService()).PurchaseAsync(code),
        recover: async (id) => (await iapDeliveryService()).RecoverPurchaseAsync(id),
        exchange: async (code, requestId) => (await iapDeliveryService()).ExchangeAsync(code, requestId),
        disconnect: async () => (await iapDeliveryService()).Disconnect(),
        user: async () => (await iapService()).getUser(),
    },
};

/**
 * 激励视频：只有 SDK 返回 success===true 且 status===4 才算 Reward；
 * 其它一律不发奖。shared/platform 还会再加 3 秒冷却与并发拒绝。
 */
async function showRewarded(options = {}) {
    try {
        const { rewardAd } = await import('./services/RewardAdService.js');
        const result = await rewardAd.showRewardVideoAd({ timeoutMs: options.timeoutMs || 120000 });
        const ok = result?.success === true && result?.status === 4;
        return {
            ok,
            success: ok,
            status: result?.status ?? null,
            mocked: result?.mocked === true,
            msg: ok ? '广告已完整观看' : (result?.msg || '广告未完整观看或暂不可用'),
        };
    } catch (_) {
        return { ok: false, success: false, status: null, mocked: false, reason: 'unavailable', msg: '广告暂不可用' };
    }
}

/**
 * shared/platform 的 iap.purchase 是最小购买入口；本项目的完整订单/发货/资产走 commerce.iap。
 * 233 提供该入口；TapTap 无真实支付，不提供。
 */
async function purchase(productId) {
    const service = await iapDeliveryService();
    await service.StartAsync();
    return service.PurchaseAsync(productId);
}

const host = createLeyuanHost({
    id: isTapTap() ? 'taptap' : '233',
    showRewarded,
    commerce,
    ...(isTapTap() ? {} : { purchase }),
});

export { host };
export const platform = createPlatform({ host });
export default platform;
