/**
 * TapTap 云存档服务层自动化自测（零依赖，Node 直接运行）。
 *
 * 不依赖真机 SDK：在内存里注入一个对齐 adapter 桥契约的 mock 桥
 * （window.__PM_CLOUD_SAVE_BRIDGE__），把业务服务 src/services/cloudSave.js 完整跑一遍：
 * 无桥降级 → 注入桥 → 本地写入全局层/阵营层 → 登录自动上传 → 校验动态键 payload →
 * 设备A 用 mock 激励视频领取 TapTap 本机军需（tapCommerce）→ 上传 → 模拟新设备清空本地 →
 * 从云端恢复 metaGlobal + faction:<id> + tapCommerce → 退出 flush。
 *
 * 运行：node tests/self-test-cloud-save.mjs
 * 退出码：0 全部断言通过；1 任一断言失败或链路抛错。
 *
 * 说明：
 * - 2026-12-22 多阵营存档分层后，旧单键 campaignSave 已拆成 metaGlobal + faction:<id>；
 *   本脚本同步改为动态键（listSavedKeys / listKnownProgressKeys），不再断言上传包里有 campaignSave。
 * - TapTap 的 tapCommerce（本机军需：宝石/券/称号、订单、广告分段、活动领取记录）随整份云档同步；
 *   233 没有该键，collect/restore 不会写入它。冲突边界是整份存档 savedAt 的 last-write-wins，
 *   不是服务端钱包；本脚本只验证服务层的数据流、键清单与跨设备恢复，不验证双端并发冲突。
 * - 纯旧档云备份（只有 campaignSave）的恢复由 updated 的 restore 白名单覆盖，见多阵营基础验证脚本
 *   tests/self-test-faction-foundation.mjs 的「纯旧档云备份」用例。
 * - 真机登录授权、60s 上传冷却/限流重试、跨设备时间戳对齐只能在 TapTap SDK 环境验收。
 */
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---- 1. 浏览器/平台环境 polyfill（必须在导入业务模块之前挂好）----
const mem = new Map();
globalThis.localStorage = {
  getItem: (key) => (mem.has(key) ? mem.get(key) : null),
  setItem: (key, value) => { mem.set(key, String(value)); },
  removeItem: (key) => { mem.delete(key); },
  clear: () => { mem.clear(); },
};
globalThis.window = globalThis;
window.__PM_PROJECT_CONFIGS__ = {
  'src/runtime/project-meta.json': { projectId: 'selftest' },
};
globalThis.CustomEvent = class CustomEvent {
  constructor(type, options) { this.type = type; this.detail = options && options.detail; }
};
globalThis.dispatchEvent = () => true;

// ---- 2. 导入业务模块 ----
const cloud = await import('../src/services/cloudSave.js');
const save = await import('../src/core/save.js');
const progress = await import('../src/systems/progressService.js');
// TapTap 渠道的本地军需运行时（只用于模拟“完整观看后领取”，不启动真机桥）。
const tapCommerceAdapter = await import('../channels/taptap/adapter/tap-commerce.js');

// ---- 3. 断言工具 ----
let passed = 0;
function assert(cond, message) {
  if (!cond) throw new Error('断言失败：' + message);
  passed += 1;
  console.log(`  ✓ ${message}`);
}

// ---- 4. mock 桥（对齐 channels/taptap/adapter/cloud-save.js 暴露给服务的方法）----
function makeBridge() {
  const archive = new Map();
  return {
    available: () => true,
    login: async () => ({ ok: true, uid: 'u1', name: '测试官', avatar: '' }),
    checkSession: async () => ({ ok: true }),
    load: async (key) => (archive.has(key)
      ? { ok: true, data: archive.get(key) }
      : { ok: true, data: null, message: '云端暂无存档' }),
    save: async (key, text) => { archive.set(key, text); return { ok: true }; },
    _archive: archive,
  };
}

// 只实现 tap-ad.js 需要的激励视频桥：show 后异步回调 onClose({ isEnded: true })。
// 真机 onClose 是用户关闭广告后的事件；测试用宏任务模拟，避免在 show() 内同步 settle。
// 测试里只有“完整观看”的模拟；取消/失败由 tap-ad 的真机验收覆盖。
function installFakeTapAd() {
  globalThis.tap = {
    createRewardedVideoAd() {
      let close = null;
      return {
        onError() {},
        onClose(fn) { close = fn; },
        load: async () => {},
        show: async () => { setTimeout(() => { if (close) close({ isEnded: true }); }, 0); },
      };
    },
  };
}

const GLOBAL_SAMPLE = {
  version: 3, selectedFaction: 'iron-crown', materials: 37, rank: 2,
  slotUpgrades: { weapon: 1, armor: 0, trinket: 0 },
  gacha: { pity: 4, total: 6, history: [], ops: [] },
  collection: { version: 1, title: '', owned: [], totals: { wins: 2 }, levels: {}, history: [] },
  tutorialDone: true,
};
const FACTION_SAMPLE = {
  version: 3, factionId: 'iron-crown', hero: 'ranger', standby: '', officerRole: 'mobile',
  medals: 12, cleared: [1], unlocked: 2, talents: [], relics: [], threat: 0, runs: 1, bestTime: 42, lastLevel: 2,
  meta: { heroMastery: { guard: 1, ranger: 3 }, unitMastery: { shield: 5 }, studies: {}, recruited: ['ranger'], inventory: [], equipment: {}, nextItemId: 1 },
};

async function main() {
  // 4.1 无桥环境：不可用，且不抛错
  assert(cloud.cloudSaveAvailable() === false, '无桥时 cloudSaveAvailable 为 false（降级不报错）');

  // 4.2 注入 mock 桥后视为可用
  const bridge = makeBridge();
  window.__PM_CLOUD_SAVE_BRIDGE__ = bridge;
  assert(cloud.cloudSaveAvailable() === true, '注入桥后 cloudSaveAvailable 为 true');

  // 4.3 登录前先落一份本地进度（全局层 + 阵营层；不写旧 campaignSave）
  progress.saveGlobalMeta(GLOBAL_SAMPLE);
  progress.saveFactionProgress('iron-crown', FACTION_SAMPLE);
  assert(JSON.parse(save.readSaveText('metaGlobal')).materials === 37, '本地 metaGlobal 已落盘（materials=37）');
  assert(JSON.parse(save.readSaveText('faction:iron-crown')).medals === 12, '本地 faction:iron-crown 已落盘（medals=12）');
  assert(save.readSaveText('campaignSave') === null, '新结构写入后本地不再产生旧 campaignSave');

  // 4.4 启动对齐：本机有档但未登录 → anonymous 降级，不阻断进游戏
  const boot = await cloud.initCloudSave({ timeoutMs: 2000 });
  assert(boot && (boot.ok !== false || boot.reason === 'anonymous'),
    'initCloudSave 在未登录环境下正常完成（anonymous 降级，不阻断进入游戏）');

  // 4.5 登录授权；本地已有存档且云端为空 → 自动上传
  const login = await cloud.loginCloud();
  assert(login.ok === true && login.uid === 'u1', 'loginCloud 授权成功并写入本地登录缓存');

  const raw = bridge._archive.get('auto_save');
  assert(typeof raw === 'string' && raw.length > 0, '云端存档条目已生成');
  const payload = JSON.parse(raw);
  assert(payload.game === 'tieguanzhixia' && payload.savedAt > 0, '存档包含版本标识与保存时间戳');
  const keys = Object.keys(payload.data);
  assert(keys.includes('metaGlobal'), '上传包按动态键包含全局层 metaGlobal');
  assert(keys.includes('faction:iron-crown'), '上传包按动态键包含已存在的阵营层 faction:iron-crown');
  assert(!keys.includes('campaignSave'), '新上传不再写入旧 campaignSave 键');
  assert(JSON.parse(payload.data.metaGlobal).materials === 37, '上传包内 metaGlobal 内容完整');
  assert(JSON.parse(payload.data['faction:iron-crown']).medals === 12, '上传包内 faction:iron-crown 内容完整');

  // 4.5b 设备A：mock 完整观看一段激励视频，领取 60 宝石包 → 写入 tapCommerce → 上传。
  // 该状态只代表 TapTap 本机军需，不是服务端钱包；云端冲突按整份存档 savedAt last-write-wins。
  installFakeTapAd();
  const localCommerce = tapCommerceAdapter.createIapDeliveryRuntime().IapDeliveryService.Instance;
  const purchase = await localCommerce.PurchaseAsync('crown_gems_60');
  assert(purchase && purchase.delivered === true, '设备A完整观看广告后本机军需到账（crown_gems_60）');
  const tapCommerceText = save.readSaveText('tapCommerce');
  assert(typeof tapCommerceText === 'string' && tapCommerceText.length > 0, '设备A领取后写入 tapCommerce 本地存档');
  const tapCommerceState = JSON.parse(tapCommerceText);
  const gemItem = tapCommerceState.items.find(item => item.kind === 'currency' && item.key === 'gem');
  assert(gemItem && gemItem.amount === 60, '设备A本机军需余额为 60 宝石');
  assert(Array.isArray(tapCommerceState.orders) && tapCommerceState.orders.length === 1, '设备A本机军需保留 1 笔领取记录');

  const uploaded = await cloud.uploadCloudNow();
  assert(uploaded && uploaded.ok === true, '设备A领取后手动上传成功');
  await cloud.flushCloudSave(); // 清掉 tapCommerce 保存触发的自动同步定时器；刚才已上传最新数据
  const rawAfterClaim = bridge._archive.get('auto_save');
  const payloadAfterClaim = JSON.parse(rawAfterClaim);
  assert(typeof payloadAfterClaim.data.tapCommerce === 'string', '领取后上传包包含 tapCommerce 安全键');
  assert(payloadAfterClaim.data.tapCommerce === tapCommerceText, '云端 tapCommerce 内容与设备A本地完全一致');
  assert(payloadAfterClaim.data.metaGlobal === payload.data.metaGlobal, '带本机军需上传不改变既有进度键');

  // 4.6 模拟换设备/清缓存：清空本地，并先按启动顺序读一次（缓存默认层）
  mem.clear();
  progress.reloadProgress();
  assert(save.readSaveText('metaGlobal') === null && save.readSaveText('faction:iron-crown') === null,
    '本地全局层/阵营层已清空（待云端恢复）');
  assert(save.readSaveText('tapCommerce') === null, '换设备后本地 tapCommerce 已清空（待云端恢复）');
  const beforeRestore = progress.getFactionProgress('iron-crown');
  assert(beforeRestore.medals === 0 && beforeRestore.meta.materials === 0, '恢复前读到的是默认进度（验证恢复后缓存会刷新）');

  // 4.7 从云端恢复：新设备本地没有 faction 键，也必须按已注册阵营键恢复阵营层
  const rest = await cloud.restoreCloud();
  assert(rest.ok === true, 'restoreCloud 读取云端成功');
  assert(save.readSaveText('faction:iron-crown') !== null, '新设备成功恢复 faction:iron-crown（旧实现只枚举本地已有键会丢阵营层）');
  assert(save.readSaveText('metaGlobal') !== null, '新设备成功恢复 metaGlobal');
  const restoredFaction = JSON.parse(save.readSaveText('faction:iron-crown'));
  const restoredGlobal = JSON.parse(save.readSaveText('metaGlobal'));
  assert(restoredFaction.medals === 12 && restoredFaction.cleared[0] === 1, '恢复的阵营层内容与上传一致');
  assert(restoredGlobal.materials === 37 && restoredGlobal.tutorialDone === true, '恢复的全局层内容与上传一致');
  const afterRestore = progress.getFactionProgress('iron-crown');
  assert(afterRestore.medals === 12 && afterRestore.meta.materials === 37 && afterRestore.tutorialDone === true,
    '恢复后重新读取的合并进度已刷新（medals=12 / materials=37 / tutorialDone）');
  assert(save.readSaveText('campaignSave') === null, '新结构 payload 恢复不写旧 campaignSave');

  // 4.7b 设备B：tapCommerce 与进度一起从云端恢复，余额/订单/广告记录保留。
  const restoredTapCommerceText = save.readSaveText('tapCommerce');
  assert(restoredTapCommerceText === tapCommerceText, '新设备恢复的 tapCommerce 与设备A完全一致');
  const restoredTapCommerce = JSON.parse(restoredTapCommerceText);
  const restoredGem = restoredTapCommerce.items.find(item => item.kind === 'currency' && item.key === 'gem');
  assert(restoredGem && restoredGem.amount === 60, '恢复后本机军需宝石余额为 60');
  assert(Array.isArray(restoredTapCommerce.orders) && restoredTapCommerce.orders.length === 1
    && restoredTapCommerce.orders[0].productCode === 'crown_gems_60', '恢复后订单/领取记录保留');
  const walletB = await localCommerce.GetAssetsAsync();
  const walletGemB = walletB.items.find(item => item.kind === 'currency' && item.key === 'gem');
  assert(walletGemB && walletGemB.amount === 60, '恢复后本机军需服务读取的余额为 60 宝石');
  const ordersB = await localCommerce.GetOrdersAsync();
  assert(Array.isArray(ordersB.items) && ordersB.items.length === 1, '恢复后本机军需服务读取的领取记录为 1 笔');

  // 4.8 退出 flush：无新改动时应判定 clean，不重复上传
  const flush = await cloud.flushCloudSave();
  assert(flush.ok === true && (flush.reason === 'clean' || flush.reason === ''),
    'flushCloudSave 在无新改动时安全退出（clean）');

  console.log(`\n✓ 云存档自测通过：共 ${passed} 项断言。`);
}

main().catch((error) => {
  console.error('\n✗ 云存档自测失败：', error && error.stack ? error.stack : error);
  process.exit(1);
});
