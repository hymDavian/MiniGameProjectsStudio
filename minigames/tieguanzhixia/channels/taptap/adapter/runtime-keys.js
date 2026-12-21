/**
 * 《铁冠之下》实际使用的 233 运行时键，取自 src/services/* 的 load("<key>")。
 *
 * TapTap 渠道没有 233 SDK，这里按同一批键映射到 TapTap 广告 / 本地军需运行时，
 * 业务 src/services/* 无需改动。业务 src 改动导致键变化时，只更新本文件。
 */
export const RUNTIME_KEYS = {
  /** 激励视频（src/services/RewardAdService.js） */
  iaa: '718c5f0f7a12b191bf23f2070bb1f9174f0a3368fd83bbf30a8f5ea96bfdc94c',
  /** 内购（src/services/IapService.js） */
  iap: '88ec9aa91929dd6e8a5acacfb3c25ba605fdb48ba4d5ea4c52f4e759cccd0e7e',
  /** 资产服务（src/services/AssetService.js、AssetClient.mjs） */
  asset: [
    '4730ab70f8bcacbc8c823ad0f3638e3dcb946928ffb7c1eae7593718be5809eb',
    'b6da84a79cd675a9c53f1f97fdbd7b42b43ac8d8802d30436bde7d25e626b7f7',
  ],
  /** 内购交付（src/services/IapDeliveryService.js、IapDelivery.mjs、IapPendingPurchase.mjs） */
  iapDelivery: [
    'e42c7cf3197136f746dd7abaca82e044dc336f014454f5e1ee6a18dac619ebd7',
    '0a1263da8af6af674dcf0d47a35a69ea1c289d15e71fd8161f3bc4091acedb40',
    '2442e85666addf64e1c9d1927c368129be698530a7cbd18dda994bf6e5532969',
  ],
  /** 云函数依赖（本游戏业务未直接调用，渠道包返回空实现） */
  functions: [
    '2e0ebf2897e81ddf6f587901be7d45c6998a94e89e7ce2cc67195c6ee1d06383',
    '62799154cad4ababffe4462d3db0fe36091104c492ce8bfd2487a2e778e97199',
    'c05f550480fe0698ba3200f3df5459a3c6b72caa6cd1301986b6ac6561c0c370',
    '493cae992df1607414719c80f7e4518103e4914a67306bb686bdfca2df0431a4',
    '49a49f57772b2b5d38fe5bdd3f97fcfccb743adc84cb1f97e0d37a9dc3e8684a',
    '0c4dd3056651b2005ba711f5765cb3689cd3a32199ad9507073388c7cc5c50cb',
    '86ed043abff3724fab04bd817c32fa884e19c0276305129c45c9212a74f00573',
    'fb98ebe35e0c051a482ab3277cd75fddb0af3838ecea81a401587bb67a354bec',
  ],
  /** 233 后台调试面板（渠道包返回空实现） */
  debugPanels: [
    '2b3f871c06c6f96617bba9ace236bfcf03c23d86e9c610ec6e95839b64f8eabd',
    '9de229372c13758686082b1776764a84311a4850c64f77497a2d561fb1c6bc84',
  ],
};

/** 与模板 runtime-keys 约定保持一致的导出。 */
export const IAA_RUNTIME_KEY = RUNTIME_KEYS.iaa;
export const IAP_RUNTIME_KEY = RUNTIME_KEYS.iap;