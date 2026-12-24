/**
 * 《暗黑回响》实际使用的 233 运行时键，取自 src/services/* 的 load("<key>")。
 *
 * 本项目的服务是「哈希键 + 直接解构」写法（没有 RewardAdRuntime/IapRuntime 文件），
 * 所以 distribution.mjs 的自动探测拿不到真实键，这里必须手工写死。
 * 业务 src 改动导致键变化时，只更新本文件。
 */
export const RUNTIME_KEYS = {
  /** 激励视频（src/services/RewardAdService.js） */
  iaa: '421fa181e444d815bcd137e1a2b0e00c18c43ce2bae8c84507ec380eb90b0d3d',
  /** 内购（SDK 哈希键；本地门面未接线已移除，键保留给渠道桥降级路由） */
  iap: 'd1c0da591e8de9f0bd38223497c417219df47763d46246533c389a52ac1f3b17',
  /** 乐园桥（SDK 哈希键；本地门面未接线已移除，键保留给渠道桥降级路由） */
  bridge: '9910a8567d2b4310d1b0572903d316271f2ab21bfd6292f244f53b5dd3940c0d',
  /** 受保护资产（src/services/AssetService.js、AssetClient.mjs） */
  asset: [
    '117a410b7386ba65dc835e8a37ce94ff73380189494ae787360436199c413333',
    '67e399f4c9062d281b4dd9143ee764470e8682934080105701c451db519a56e6',
  ],
  /** 内购交付（src/services/IapDeliveryService.js、IapDelivery.mjs、IapPendingPurchase.mjs） */
  iapDelivery: [
    '739aa669fdfcda0ccc826d49cedfc5c153c15dd8404c87e00972729f61cbb614',
    'fea99991608aa57562eed4b0d72d965417593861612e59bcda4a5a1f2d3d5adb',
    'a442a829996f80fad437833de9b0152195f57716daa1cf7038f72cb7593aa468',
  ],
  /** 排行榜（src/services/LeaderboardService.js 及三个客户端封装） */
  leaderboard: [
    '0c2dc3d4b99ac53dd228b884dff969b2a4d3e8ab08156c83f912e1566938dcbb',
    '95e3d4a890fd7897ed61574016770f3be685cf94e910d119c980a34ad3d36868',
    '0e5ac580923c32ccb80d28a2716cc503d546ffb92bf17509107e1e4d55699404',
    '249a2192ff5998a127c8f29ba333a2e325d2a09dc3dd99516b0329208a2e07b6',
  ],
  /** 用户信息（SDK 哈希键；本地门面未接线已移除，键保留给渠道桥降级路由） */
  userInfo: 'b435a09af2c890174fef5844be0a8948c60d2e87929106da33b283712abd1733',
  /** 233 后台调试面板（SDK 哈希键；本地门面未接线已移除，键保留给渠道桥降级路由） */
  debugPanels: [
    '5522067cf4c8dea35caa1864e39917e2bbff184a6a24308dc0f999847d56aca8',
    '067300422c94e6e067b1869cc29f4349876fb32abc99c367f52ae2138daaf5dc',
  ],
};

/** 与模板 runtime-keys 约定保持一致的导出。 */
export const IAA_RUNTIME_KEY = RUNTIME_KEYS.iaa;
export const IAP_RUNTIME_KEY = RUNTIME_KEYS.iap;