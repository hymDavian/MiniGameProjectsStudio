/**
 * 广告位 ID 配置。
 * TapTap H5 激励视频无需在代码中传 adUnitId（由后台「商店 → 小游戏广告」开通并配置）；
 * 仅 Unity / Cocos / Laya / Egret 等移动端引擎需要 Dirichlet 广告位 ID。
 * 此配置保留为空即可，桥会按 globalThis.tap 宿主是否存在判断可用性。
 */
export const TAPTAP_AD_PLACEMENTS = {
  portrait: '',
  landscape: '',
};
