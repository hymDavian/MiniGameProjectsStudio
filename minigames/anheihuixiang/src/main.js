// APM 监控最先导入：抢在游戏引擎与业务逻辑之前启动错误/崩溃/性能采集。
import { trackStage } from './runtime/apm.js';
import gameConfig from './config/game.js';
import { registerAssetsFromManifest } from './utils/registerManifestAssets.js';
import { assetsReady } from './utils/renderAsset.js';
import { registerProjectSelfTestContract } from './self-test/projectSelfTestContract.js';
import { createGame } from './game/createGame.js';
import {
    setLoadingStage, startLoadingTask, finishLoadingTask, failLoadingTask,
} from './game/loading.js';
import { preloadStartupArt } from './game/artAssets.js';

// 预览桥存在时尽早登记契约；夹具自己等待游戏实例，避免首屏加载窗口内找不到能力。
if (window.__PM_SELF_TEST_ENABLED__) {
    try { registerProjectSelfTestContract(); } catch (error) { console.warn('[PM-SelfTest] early registration skipped', error); }
}
// 移动端长按技能/摇杆时，阻止浏览器默认的文字选择、图片放大预览与系统菜单。
function installTouchGuards(doc = document) {
    const editableTarget = (target) => target instanceof Element
        && Boolean(target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'));
    const block = (event) => {
        if (editableTarget(event.target)) return;
        event.preventDefault();
    };
    for (const type of ['contextmenu', 'selectstart', 'dragstart']) {
        doc.addEventListener(type, block, { capture: true, passive: false });
    }
    doc.addEventListener('gesturestart', (event) => event.preventDefault(), { passive: false });
}
installTouchGuards();

const rawGameName = gameConfig.gameplay?.gameName;
const gameName = typeof rawGameName === 'string' ? rawGameName : rawGameName?.value || '暗黑回响';
document.title = gameName;
console.info(`[游戏] ${gameName} 已加载配置`);
trackStage('boot');
const manifestToken = startLoadingTask('manifest', '读取与注册资源清单', 'assets', false);
let manifestTimer;
const manifestReady = Promise.race([
    registerAssetsFromManifest(),
    new Promise((resolve) => { manifestTimer = setTimeout(() => resolve({ ok: false }), 15000); }),
]).then((result) => {
    clearTimeout(manifestTimer);
    if (result?.ok) finishLoadingTask(manifestToken);
    else failLoadingTask(manifestToken, '清单读取失败或超时，保留项目内直接资源引用');
});
void assetsReady.then(() => {
    console.info('[游戏] 资源清单注册流程已结束（不代表文件下载完成）');
});

async function boot() {
    const host = document.getElementById('app');
    if (!host) throw new Error('缺少 #app 挂载点');
    window.__DARK_ECHO_READY__ = false;
    setLoadingStage('assets');
    const firstFrame = startLoadingTask('menu-first-frame', '首屏实际绘制', 'first_frame', true);
    const engine = startLoadingTask('engine', '初始化场景与操作入口', 'engine', true);
    const artReady = preloadStartupArt();
    let game;
    let failureStage = 'engine';
    try {
        setLoadingStage('engine');
        game = await createGame({ host });
        // 预览自测契约在游戏实例建立后立即可用；夹具内部自行等待首屏就绪。
        if (window.__PM_SELF_TEST_ENABLED__) registerProjectSelfTestContract();
        finishLoadingTask(engine);
        failureStage = 'assets';
        setLoadingStage('assets');
        await Promise.all([artReady, manifestReady]);
        failureStage = 'first_frame';
        setLoadingStage('first_frame');
        await game.app.renderer.whenFrameReady();
        finishLoadingTask(firstFrame);
    } catch (error) {
        const info = window.__DE_DIAG__?.record(failureStage === 'first_frame' ? 'first_frame_error' : 'initialization_error', error);
        const message = info ? info.name + ': ' + info.message : '初始化或首屏绘制失败';
        failLoadingTask(failureStage === 'engine' ? engine : firstFrame, message);
        throw error;
    }
}

// boot.js 等待实际初始化和资源处理，不把模块求值完成当成游戏就绪。
export const ready = boot();
window.__DE_MAIN_READY__ = ready;
ready.catch((error) => {
    console.error('[游戏] 启动失败', error);
});
