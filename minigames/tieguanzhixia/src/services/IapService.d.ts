/**
 * 233 乐园 IAP（内购）封装 —— 直接复制到项目 src/services/ 使用。
 *
 * 严格的前置门控流程（游戏打开时由 iap.start() 自动触发，串行执行，后续节点等待前置完成）：
 *   环境判断 → 初始化(init) → 登录(login) → 就绪 → 购买(pay)
 * - 任一后续节点被触发时，若前置仍在进行，会自动等待（loading 由业务在 UI 上体现）。
 * - 前置任一节点失败：点击购买时通过抛出错误把对应问题暴露给业务（配合 getBlockReason() 区分引导/重试）。
 *
 * 配置来源：读取 src/config/game.json 的 iap 分类（字段为配置契约的 title/type/value 包装对象）：
 * - iap.appKey / iap.cpId：乐园后台分配的凭据。
 * - iap.hasServer：是否有服务端发货。
 * 商品信息（code / name / price）在调用 pay(product) 时由业务侧传入，不在 game.json 配置。
 *
 * 其它要点：
 * - 支付结果只看 result（SDK 返回的 data/onPayResult：0 成功 / 8 失败 / 9 超时 / 10 取消），不要用 SDK 顶层 code。
 * - SDK 缺失时加载官方 module，同页复用已有脚本与加载任务；加载完成后才进行 init/login。
 * - mock 仅供开发期（PC 调试）；正式环境的非乐园会判定 unsupported，引导去乐园 App。
 */
/** 支付结果码（来自 SDK 返回的 data 字段） */
export declare const PAY_RESULT: {
    readonly SUCCESS: 0;
    readonly FAILED: 8;
    readonly TIMEOUT: 9;
    readonly CANCEL: 10;
};
export interface IapProduct {
    code: string;
    name: string;
    /** 价格，单位：分；派对币与人民币 100:1，所以数值也等同派对币数量，最低 1。 */
    price: number;
}
export interface IapUserInfo {
    uid: string;
    /** 会话 ID，传给自己的服务端做校验 */
    sid: string;
    userName: string;
    userIcon: string;
    isAdult: boolean;
    isRealName: boolean;
}
export interface PayOptions {
    /** 自定义订单号，不传则自动生成。建议有服务端时由服务端预生成。 */
    cpOrderId?: string;
    /** 扩展字段，最多 128 字符 */
    cpExtra?: string;
}
export interface PayOutcome {
    /** 是否支付成功（result === 0） */
    ok: boolean;
    /** 支付结果码：0 成功 / 8 失败 / 9 超时 / 10 取消 / null 未拿到结果 */
    result: number | null;
    /** 是否用户主动取消 */
    cancelled: boolean;
    /** 本次订单号，发货幂等时使用 */
    cpOrderId: string;
    /** 是否为开发期 mock 结果（非真实支付） */
    mocked: boolean;
    /** SDK 原始返回，排障用 */
    raw: unknown;
}
/** 准备阶段。 */
export type IapPhase = 'idle' | 'checking' | 'initializing' | 'logging_in' | 'ready' | 'failed';
/** 准备失败原因。 */
export type IapFailReason = 'unsupported' | 'config_missing' | 'init_failed' | 'login_failed';
/** 单条诊断日志（供 IAP 诊断入口展示）。 */
export interface IapDiagnostic {
    time: string;
    phase: IapPhase | 'mock' | 'pay';
    event: string;
    detail: string;
    raw?: unknown;
}
type BuildProfile = 'fast' | 'release';
export declare function getBuildProfile(): BuildProfile | null;
/** 只有后端明确注入 fast 才是预览环境；未注入/未知绝不能当预览。 */
export declare function isPreviewBuild(): boolean;
/** 是否显示 IAP 诊断入口（与 mock 无关）。默认不显示；?iapDebug=1 仅强制入口，不代表预览。 */
export declare function shouldShowIapDebugPanel(): boolean;
/** @deprecated 请用 isPreviewBuild() 判断预览；请用 shouldShowIapDebugPanel() 判断是否显示诊断入口。 */
export declare function isPreviewOrDebugMode(): boolean;
/**
 * 同步启发式：是否可能在 233 乐园 App WebView 内。
 * 最终以 init 探测成功（leyuanVerified）为准；init 失败时用于区分「真机配置问题」与「PC 预览 mock」。
 */
export declare function isLikelyLeyuanApp(): boolean;
/**
 * 只有明确的 fast 预览构建，且不是疑似乐园真机，init/login 失败才允许自动 mock。
 * 非乐园环境不能反推为预览；URL 参数也不能把发布/未注入构建变成 mock。
 */
export declare function shouldAutoMockOnFailure(): boolean;
/** 是否有服务端发货（来自 game.json 的 iap.hasServer）。 */
export declare function iapHasServer(): boolean;
declare class IapService {
    private phase;
    private user;
    private preparing;
    private payingCodes;
    private envSupported;
    private failReason;
    private failMessage;
    private lastRawError;
    private diagnostics;
    private mock;
    /** init 探测成功：已在乐园 App 内，禁止任何自动 mock 降级。 */
    private leyuanVerified;
    /**
     * SDK 脚本是否已就绪（window.H5MetaApi 已挂载）。
     * 注意：mta-h5-api.js 在普通浏览器也会挂载 H5MetaApi，所以本方法**不能**作为
     * 「是否在乐园 App 内可支付」的判据——真实可用性以 init 探测（start()/pay()）的结果为准。
     */
    isSdkLoaded(): boolean;
    /** @deprecated 语义同 isSdkLoaded()：仅表示 SDK 脚本就绪，不代表在乐园 App 内。判断真实环境请用 start()/pay() 结果或 getBlockReason()。 */
    isSupported(): boolean;
    /** 非乐园环境的引导文案，业务可直接展示。 */
    unsupportedHint(): string;
    /** 当前准备阶段。 */
    getPhase(): IapPhase;
    /** 是否已就绪可购买。 */
    isReady(): boolean;
    /** 前置链是否正在进行（环境判断 / 初始化 / 登录中）。业务可据此显示 loading。 */
    isPreparing(): boolean;
    /** 前置失败原因；含 phase / 原始错误供调试。 */
    getBlockReason(): {
        reason: IapFailReason;
        message: string;
        phase: IapPhase;
        raw?: unknown;
    } | null;
    /** 诊断日志（诊断入口读取；最多保留 50 条）。 */
    getDiagnostics(): IapDiagnostic[];
    private logDiag;
    /** PC 预览下 init/login 失败：自动 mock 并就绪（auto=true 时真机乐园会 fail 而非 mock）。 */
    private applyMockReady;
    /** 当前已登录用户信息（未登录返回 null）。 */
    getUser(): IapUserInfo | null;
    /** 生成全局唯一订单号。 */
    generateOrderId(): string;
    /** 开启开发期 mock 模式（仅供开发 / PC 预览，发布环境勿调用）。 */
    enableMockMode(result?: number): void;
    /** 设置 mock 模式下下一次支付返回的结果码。 */
    setMockResult(result: number): void;
    isMockMode(): boolean;
    /**
     * 游戏打开时调用一次：自动执行 环境判断 → 初始化 → 登录。
     * 可重复调用，内部串行去重；失败后下次调用会重试（环境不支持会快速失败，不重复等待）。
     */
    start(): Promise<void>;
    private runPrepare;
    private fail;
    /**
     * 发起支付。商品信息（编码 / 名称 / 价格）在调用时传入。
     * 会先等待前置链（环境 → 初始化 → 登录）：
     * - 前置进行中 → 自动等待；
     * - 前置失败 → 抛出对应中文提示（业务可读 getBlockReason() 区分引导/重试）；
     * 防连点：同一商品支付中再次调用直接拦截。
     */
    pay(product: IapProduct, options?: PayOptions): Promise<PayOutcome>;
    /** 复用或加载官方 module；脚本就绪后仍须真实 init/login 验证。 */
    private waitForSdk;
    private fallbackMockChoice;
    /**
     * PC 预览 mock 支付：只在业务真正调用 iap.pay(product) 时弹出，不再用常驻调试购买面板。
     */
    private showMockPayModal;
    /** login 在原生 SDK 中是回调模型；这里兼容 H5 桥的回调 / Promise / 同步返回。 */
    private callLoginSdk;
    /** pay 在原生 SDK 中是回调模型；这里兼容 H5 桥的回调 / Promise / 同步返回。 */
    private callPaySdk;
    /** 统一调用 SDK 方法，兼容同步返回与 Promise 返回。 */
    private callSdk;
    private normalizeLoginResult;
    private extractLoginPayload;
    /** 解析登录返回；data 通常是对象，少数实现返回字符串则兜底解析。 */
    private parseUser;
    /** 从 SDK 返回中取真正的支付结果码（在 data 字段，不是顶层 code）。 */
    private toResultCode;
}
/** 全局单例。业务侧 import { iap } from '.../IapService' 后直接使用。 */
export declare const iap: IapService;
export {};
