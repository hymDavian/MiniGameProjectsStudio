import { createMemoryHost } from '../vendor/platform/hosts.js';
import { rewardAd } from 'adapter/tap-ad.js';

// TapTap 宿主环境会注入全局对象 globalThis.tap；本地浏览器 / 调试环境没有该对象。
const tapAvailable = rewardAd.isAdSupported();

// 存储 / 云存档 / 排行 / 成就 / 事件先用内存宿主兜底；真实宿主能力待绑定后再替换对应方法。
const host = createMemoryHost({ id: tapAvailable ? 'taptap' : 'mock', iap: false });

if (tapAvailable) {
  // 真实 TapTap 宿主：激励视频走 tap 广告桥，仅完整观看（onClose.isEnded === true）才发奖，失败不卡主流程。
  host.showRewarded = async () => {
    const res = await rewardAd.showRewardVideoAd();
    return {
      ok: res.success === true,
      success: res.success === true,
      reason: res.reason,
      msg: res.raw == null ? undefined : String(res.raw),
    };
  };
}

export { host };
