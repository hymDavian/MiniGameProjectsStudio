/**
 * 末法余烬 · H5 平台宿主。
 *
 * 公共接口来自总集 shared/platform/h5（vendor/platform 目录联接），
 * 这里只负责把本子游戏已安装的 233 SDK 能力交给公共接口。
 * 玩法内已有的 PlatformServices / Commerce 仍保留各自原有的 233 SDK 封装，不在这里重复接线。
 */
import { createPlatform } from '../vendor/platform/index.js';
import { createLeyuanHost } from '../vendor/platform/hosts.js';

export const host = createLeyuanHost({
  // 激励视频：只有 SDK 返回 success 且 status===4 才算完成，其余一律不发奖
  async showRewarded() {
    try {
      const sdk = await import('./services/RewardAdService.js');
      const result = await sdk.rewardAd.showRewardVideoAd({ timeoutMs: 120000 });
      const ok = result?.success === true && result?.status === 4;
      return { ok, success: ok, msg: ok ? '幻象已显现' : (result?.msg || '幻象未显现') };
    } catch {
      return { ok: false, success: false, reason: 'unavailable', msg: '显影法阵暂不可用' };
    }
  },
});

export const platform = createPlatform({ host });

export default platform;