/**
 * APM 监控接入（mta-apm-aig / @ai-game-apm/sdk ^0.1.7）。
 *
 * 该模块以「副作用导入」方式在游戏入口最早期自动启动监控，确保：
 *   - 抢在游戏引擎创建 WebGL 上下文之前完成 init（崩溃截图依赖 preserveDrawingBuffer）；
 *   - 抢在业务逻辑之前挂上全局错误 / 崩溃 / 卡死 / 健康探针采集。
 * 监控的第一原则是「宁可自己不工作，也绝不弄挂宿主游戏」：init 与各采集器
 * 逐个隔离安装；所有 init / 埋点 API 在 SDK 内已全程 try/catch 兜底，这里再包一层。
 *
 * SDK `appVersion`（集成项目版本）= 本工程 package.json 的 version（模板版本号）。
 * 构建时由 gameApmReleasePlugin + 平台写入 index.html 注入
 * `globalThis.__GAME_APM_APP_VERSION__`；init 未显式传入时 SDK 自动读取。
 * 游戏代码不要再调用 init，只需从本模块导入便捷埋点 API
 * （trackLevelStart / trackLevelComplete / trackLevelFail / trackStage / track /
 *  markContentReady）。就绪信号三选一：trackStage('game_ready')、
 *  trackStage('content_ready')、markContentReady()。
 */
import {
    init, setUser, track, trackLevelStart, trackLevelComplete, trackLevelFail,
    trackStage as sdkTrackStage, markContentReady as sdkMarkContentReady,
} from 'mta-apm-aig';
import gameConfig from "../config/game.js";
import { getProjectId } from "./projectId.js";
/** 线上上报地址（origin）。SDK 自动拼接上报路径 `/api/ingest`（dsn 优先级更高，模板不用）。 */
const APM_API_HOST = 'https://w-api-apm-aig.233leyuan.com';
/** 把游戏名等任意文本规整为可用作 appId 的 slug。 */
function slugify(text) {
    const slug = String(text)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug || 'partymaker-game';
}
/**
 * 解析 appId：优先使用注入的真实项目 ID（最稳定、跨改名不变），
 * 其次回退到游戏名 slug，保证每个模板实例都有可用的 appId。
 */
function resolveAppId() {
    const projectId = getProjectId();
    if (projectId)
        return projectId;
    const gameName = gameConfig?.gameplay?.gameName?.value ||
        gameConfig?.gameplay?.gameName ||
        'partymaker-game';
    return slugify(gameName);
}
let started = false;
/**
 * 启动监控（单例，重复调用安全）。模板已在本模块导入时自动调用一次，
 * 一般无需手动调用；仅当需要覆盖默认配置时可传 overrides 再调一次（首调生效）。
 */
export function initAPM(overrides = {}) {
    if (started)
        return;
    started = true;
    try {
        init({
            apiHost: APM_API_HOST,
            appId: resolveAppId(),
            sampleRate: 1,
            // 白屏根容器：不显式配置 whiteScreenSelectors，SDK 自动从 body 直子节点
            // 探测主容器（视口面积最大，兼容 #app / #game）；有 canvas 时只采样 canvas 像素
            // （不把 body 背景当白屏）；连续空白且 FPS < lowFpsThreshold（默认 10）才上报。
            // 加载期不误报：须 trackStage('game_ready'|'content_ready') 或 markContentReady() 后
            // 才开始白屏检测；超时 whiteScreenMaxWaitForReady（SDK 默认 20s）后仍会启动。
            whiteScreenWaitForReady: true,
            // 崩溃 / 不可玩时抓画面：canvas 优先；无 canvas 时 domScreenshot（SDK 默认 true）
            // 回退 DOM 截图（纯 HTML 加载页可用）；screenshotSelector 留空则自动探测主容器
            // 或取面积最大 canvas（含同源 iframe）；JPEG 直传 OSS，路径含 appVersion。
            captureScreenshot: true,
            // 多数生成的游戏是 Canvas/WebGL（Phaser / Three.js 等），
            // 开启后 SDK 劫持 getContext 强制 preserveDrawingBuffer，使 WebGL 可截图。
            // 依赖「SDK 先于引擎加载」，本模块作为入口首个导入已满足；destroy 时会还原劫持。
            webglScreenshot: true,
            // FPS 心跳兼作会话存活信号；healthProbe 每 probeEvalInterval（默认 5s）
            // 综合帧率/卡死/错误/长任务/白屏/内存裁决 playable|degraded|unplayable，
            // 命中 unplayable 附带截图，30s 冷却；页面 hidden 时暂停判定。
            fpsHeartbeatInterval: 10000,
            healthProbe: true,
            // 上报失败写 localStorage 离线重试；页面 hide/unload 时 sendBeacon 兜底。
            enableOfflineCache: true,
            ...overrides,
        });
    }
    catch {
        /* SDK 已内部兜底，这里再保险一层，绝不向游戏抛出异常 */
    }
}
// 入口最早期自动启动监控。
initAPM();

let contentReady = false;
function notifyContentReady() {
    if (contentReady)
        return;
    contentReady = true;
    try {
        window.dispatchEvent(new Event('pm:content-ready'));
    }
    catch {
        // 上报和游戏逻辑可以独立于本地观测运行。
    }
}

export function trackStage(stage, ...args) {
    if (stage === 'game_ready' || stage === 'content_ready')
        notifyContentReady();
    return sdkTrackStage(stage, ...args);
}

export function markContentReady(...args) {
    notifyContentReady();
    return sdkMarkContentReady(...args);
}

export { setUser, track, trackLevelStart, trackLevelComplete, trackLevelFail };
