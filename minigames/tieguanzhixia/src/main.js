// APM 监控必须最先导入：抢在游戏引擎与业务逻辑之前启动错误/崩溃/性能采集。
// 快速接入信息见根 README.md；其它模块按需查 docs/project-index.json，无需开工前通读模板。
// （apm 内部已导入 ./runtime/projectId，会在最早期注入 window.__PROJECT_ID__）
//
// 【架构骨架】正式实现游戏时按平台架构约定组装：
//   GameApp(src/core/gameApp.js) + 状态机/store/事件总线(src/core/) +
//   玩法系统(src/systems/, 实现 SystemPort) + 渲染适配器(src/adapters/, 实现 RendererPort) +
//   UI 组件(src/ui/, 继承 UiComponent 并携带 uiId)。
// 本文件当前仅为模板落地页；开工后请改为 GameApp 启动流程，不要在 main.js 堆业务逻辑。
import { trackStage, markContentReady } from "./runtime/apm.js";
import gameConfig from "./config/game.js";
import { registerAssetsFromManifest } from "./utils/registerManifestAssets.js";
import { assetsReady } from "./utils/renderAsset.js";
import { registerProjectSelfTestContract } from "./self-test/projectSelfTestContract.js";
import { startIronCrown } from "./ironCrown.js";
// 从配置文件读取游戏名并动态设置（优先读取字段对象 value，兼容旧版纯字符串配置）
const rawGameName = gameConfig.gameplay?.gameName;
const gameName = typeof rawGameName === 'string'
    ? rawGameName
    : rawGameName?.value || '未命名游戏';
// 设置页面标题
document.title = gameName;
console.log(`[游戏] ${gameName} 已加载配置`);
// 启动阶段漏斗埋点：标记模板已完成首屏引导。
trackStage('boot');
void registerAssetsFromManifest();
void assetsReady.then(() => {
    console.info('[游戏] 资源清单已注册');
});
if (window.__PM_SELF_TEST_ENABLED__) {
    registerProjectSelfTestContract();
}
// 只有这份落地页还停在骨架上时才显示占位文案。游戏换掉本文件后，文案保持透明。
const previewPlaceholder = document.querySelector('[data-pm-preview-placeholder="true"]');
const previewRoot = document.getElementById('app');
if (previewPlaceholder && previewRoot && previewRoot.children.length === 1 && previewRoot.children[0] === previewPlaceholder) {
    document.documentElement.setAttribute('data-pm-preview-placeholder-visible', '');
}
// 玩法独立组装，保留上方模板的平台初始化、资源登记与监控链。
void assetsReady.then(async () => {
    // 本地测试台（无场景宿主）动态装入最小场景运行时；平台注入真实运行时后自动退场。
    const { installLocalSceneRuntime } = await import('./local/partySceneRuntime.js');
    installLocalSceneRuntime();
    await startIronCrown();
    // 首屏已真正可操作：结束 APM 的加载期保护，开始白屏/卡死判定。
    markContentReady();
}).catch(error => {
    console.error('[游戏] 演练场启动失败', error);
    console.error('[游戏] 启动堆栈追踪', String((error && error.stack) || error));
    const root = document.getElementById('app');
    if (!root) return;
    root.innerHTML = '<div class="ic-safe"><section class="ic-menu ic-panel"><h1>启动未完成</h1><p>请重新进入王城演练场。</p><button class="ic-primary" id="drill-reload">重新进入</button></section></div>';
    root.querySelector('#drill-reload').addEventListener('click', () => window.location.reload());
});
