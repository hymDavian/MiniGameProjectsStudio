/**
 * TapTap 云存档服务层自动化自测（零依赖，Node 直接运行）。
 *
 * 不依赖真机 SDK：在内存里注入一个对齐 adapter 桥契约的 mock 桥
 * （window.__PM_CLOUD_SAVE_BRIDGE__），把业务服务 src/services/cloudSave.js
 * 完整跑一遍：无桥降级 → 启动对齐 → 登录 → 本地写入自动打包上传 → 清本地 →
 * 云端恢复回写 → 退出 flush。
 *
 * 运行：node scripts/self-test-cloud-save.mjs
 * 退出码：0 全部断言通过；1 任一断言失败或链路抛错。
 *
 * 说明：真机登录授权、60s 上传冷却/限流重试、跨设备时间戳对齐只能在 TapTap SDK
 * 环境验收；本脚本覆盖服务层的数据流、键清单、回写与兜底路径。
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

// ---- 2. 导入业务模块 ----
const cloud = await import('../src/services/cloudSave.js');
const save = await import('../src/core/save.js');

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

const SAMPLE = {
  version: 2, cleared: [1], medals: 12, unlocked: 2, hero: 'guard',
  talents: [], relics: [], threat: 0, runs: 1, lastLevel: 2, tutorialDone: true,
};

async function main() {
  // 4.1 无桥环境：不可用，且不抛错
  assert(cloud.cloudSaveAvailable() === false, '无桥时 cloudSaveAvailable 为 false（降级不报错）');

  // 4.2 注入 mock 桥后视为可用
  const bridge = makeBridge();
  window.__PM_CLOUD_SAVE_BRIDGE__ = bridge;
  assert(cloud.cloudSaveAvailable() === true, '注入桥后 cloudSaveAvailable 为 true');

  // 4.3 启动对齐：本机无档、云端无档、尚未登录 → 以 anonymous 降级完成，不阻断进游戏
  const boot = await cloud.initCloudSave({ timeoutMs: 2000 });
  assert(boot && (boot.ok !== false || boot.reason === 'anonymous'),
    'initCloudSave 在未登录空环境下正常完成（anonymous 降级，不阻断进入游戏）');

  // 4.4 登录授权
  const login = await cloud.loginCloud();
  assert(login.ok === true && login.uid === 'u1', 'loginCloud 授权成功并写入本地登录缓存');

  // 4.5 本地写入一份进度，手动触发上传
  const saved = save.saveJson('campaignSave', SAMPLE);
  assert(saved === true, 'saveJson 写入本地战役进度成功');
  const up = await cloud.uploadCloudNow();
  assert(up.ok === true, 'uploadCloudNow 上传云端成功');

  const raw = bridge._archive.get('auto_save');
  assert(typeof raw === 'string' && raw.length > 0, '云端存档条目已生成');
  const payload = JSON.parse(raw);
  assert(payload.game === 'tieguanzhixia' && payload.savedAt > 0, '存档包含版本标识与保存时间戳');
  assert(payload.data.campaignSave && JSON.parse(payload.data.campaignSave).cleared[0] === 1,
    '上传包内 campaignSave 内容完整');
  // 死键不应出现在云清单：军需余额由平台账户保管，不打包
  assert(!('tapCommerce' in payload.data), '云清单不含本地不存在的 tapCommerce 死键');

  // 4.6 清掉本地，模拟换设备/清缓存
  save.removeSave('campaignSave');
  assert(save.readSaveText('campaignSave') === null, '本地战役进度已清空（待云端恢复）');

  // 4.7 从云端强制恢复，本地应被回写
  const rest = await cloud.restoreCloud();
  assert(rest.ok === true, 'restoreCloud 读取云端成功');
  const restored = JSON.parse(save.readSaveText('campaignSave'));
  assert(restored.cleared[0] === 1 && restored.medals === 12, '云端进度已回写本地且内容一致');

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
