/**
 * 《城堡争锋》实际使用的 233 运行时键，取自 src/services/* 的 load("<key>")。
 *
 * 本项目的服务是「哈希键 + 直接解构」写法（没有 RewardAdRuntime/IapRuntime 文件），
 * distribution.mjs 的自动探测拿不到真实键，这里必须手工写死。
 * 业务 src 改动导致键变化时，只更新本文件。
 */
export const RUNTIME_KEYS = {
  /** 激励视频（src/services/RewardAdService.js） */
  iaa: '718c5f0f7a12b191bf23f2070bb1f9174f0a3368fd83bbf30a8f5ea96bfdc94c',
  /** 内购（src/services/IapService.js） */
  iap: '88ec9aa91929dd6e8a5acacfb3c25ba605fdb48ba4d5ea4c52f4e759cccd0e7e',
  /** 乐园桥（src/services/LeyuanBridge.js） */
  bridge: '9910a8567d2b4310d1b0572903d316271f2ab21bfd6292f244f53b5dd3940c0d',
  /** 内购交付（src/services/IapDeliveryService.js、IapDelivery.mjs、IapPendingPurchase.mjs） */
  iapDelivery: [
    'e42c7cf3197136f746dd7abaca82e044dc336f014454f5e1ee6a18dac619ebd7',
    '0a1263da8af6af674dcf0d47a35a69ea1c289d15e71fd8161f3bc4091acedb40',
    '2442e85666addf64e1c9d1927c368129be698530a7cbd18dda994bf6e5532969',
  ],
  /** 排行榜（src/services/LeaderboardService.js 及三个客户端封装） */
  leaderboard: [
    '5756f4a9831bc2a4e7d70b20b6745253d1564b403a78fbedf24746b1cb5b3812',
    '95e3d4a890fd7897ed61574016770f3be685cf94e910d119c980a34ad3d36868',
    '249a2192ff5998a127c8f29ba333a2e325d2a09dc3dd99516b0329208a2e07b6',
    '4b1a4e19800d1791960ae0bc150019b1e122eb80ba5a2f8a741725380b0f5d11',
  ],
  /** 用户信息（src/services/UserInfoService.js） */
  userInfo: 'b435a09af2c890174fef5844be0a8948c60d2e87929106da33b283712abd1733',
  /** 233 后台调试面板（iaaDebugPanel.js、iapDebugPanel.js） */
  debugPanels: [
    '2b3f871c06c6f96617bba9ace236bfcf03c23d86e9c610ec6e95839b64f8eabd',
    '9de229372c13758686082b1776764a84311a4850c64f77497a2d561fb1c6bc84',
  ],
};

/** 与模板 runtime-keys 约定保持一致的导出。 */
export const IAA_RUNTIME_KEY = RUNTIME_KEYS.iaa;
export const IAP_RUNTIME_KEY = RUNTIME_KEYS.iap;
