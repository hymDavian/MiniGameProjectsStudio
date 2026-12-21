/**
 * 233 乐园 H5 用户与游戏基础信息封装 —— 直接复制到项目 src/services/ 使用。
 *
 * 前置流程（游戏打开时由 leyuanProfile.start() 自动触发，串行执行，后续接口等待前置完成）：
 *   环境判断（等待 MetaX JSBridge 就绪） → 探测拉取（getCommonParams / getUserInfo） → 就绪
 *
 * 注意：mta-h5-api.js 的 H5MetaApi 只有 init/login/pay，不含下列接口。
 * 本模块通过 LeyuanBridge 调用原生 JSBridge 方法名：
 * - getUserInfo()       → userName、avatar、gender
 * - getCommonParams()   → gameId、gamePackageName、uuid（游戏维度用户 id）
 * - getDeviceId()       → 设备唯一标识
 * - getAuthorization()  → 登录授权 token（须在 T 台配置白名单，否则 null）
 *
 * 与 IAP login 的区别：
 * - login（IapService / H5MetaApi）返回平台 uid/sid，用于支付验单；
 * - getCommonParams.uuid 为游戏维度用户 id，跨游戏会变；
 * - getUserInfo 含 gender，头像字段为 avatar（login 为 userIcon）。
 */
/** 性别（来自 getUserInfo.gender） */
export declare const GENDER: {
    readonly UNKNOWN: 0;
    readonly MALE: 1;
    readonly FEMALE: 2;
};
export interface LeyuanUserInfo {
    userName: string | null;
    avatar: string | null;
    /** 1=男 2=女 0=未知 */
    gender: number | null;
}
export interface LeyuanCommonParams {
    gameId: string;
    gamePackageName: string;
    /** 用户 id（游戏维度，跨游戏会变） */
    uuid: string;
}
export interface LeyuanProfileBundle {
    user: LeyuanUserInfo | null;
    common: LeyuanCommonParams | null;
    deviceId: string | null;
    authorization: string | null;
    mocked: boolean;
}
export type ProfilePhase = 'idle' | 'checking' | 'fetching' | 'ready' | 'failed';
export type ProfileFailReason = 'unsupported' | 'sdk_unready' | 'fetch_failed';
type BuildProfile = 'fast' | 'release';
export declare function getBuildProfile(): BuildProfile | null;
/** 只有后端明确注入 fast 才是预览环境；未注入/未知绝不能当预览。 */
export declare function isPreviewBuild(): boolean;
export declare function isLikelyLeyuanApp(): boolean;
/** 只有 fast 预览构建，且不是疑似乐园真机，探测失败才允许自动 mock。 */
export declare function shouldAutoMockOnFailure(): boolean;
declare class UserInfoService {
    private phase;
    private preparing;
    private envSupported;
    private failReason;
    private failMessage;
    private lastRawError;
    private mockEnabled;
    /** 探测拉取成功：已在乐园 App 内拿到真实数据，禁止自动 mock 降级。 */
    private leyuanVerified;
    private cache;
    /** MetaX JSBridge 是否可用（与 mta-h5-api.js 是否加载无关）。 */
    isBridgeAvailable(): boolean;
    /** @deprecated 请用 isBridgeAvailable() */
    isSdkLoaded(): boolean;
    unsupportedHint(): string;
    getPhase(): ProfilePhase;
    isReady(): boolean;
    isPreparing(): boolean;
    getBlockReason(): {
        reason: ProfileFailReason;
        message: string;
        phase: ProfilePhase;
        raw?: unknown;
    } | null;
    isMockMode(): boolean;
    private logDiag;
    private fail;
    private enableMockMode;
    private waitForBridge;
    private callBridge;
    private bridgeErrorMessage;
    private assertBridgeOk;
    private parseUser;
    private parseCommon;
    private parseDeviceId;
    /**
     * 游戏打开时调用一次：自动执行 环境判断 → 探测拉取。
     * 可重复调用，内部串行去重；失败后下次调用会重试。
     */
    start(): Promise<void>;
    private runPrepare;
    private ensureReady;
    getUserInfo(): Promise<LeyuanUserInfo | null>;
    getCommonParams(): Promise<LeyuanCommonParams | null>;
    getDeviceId(): Promise<string | null>;
    /**
     * 获取用户登录授权 token。
     * 须在 T 台配置白名单才可调用；未配置时返回 null，不抛错。
     */
    getAuthorization(): Promise<string | null>;
    /** 一次性拉取全部基础信息；authorization 每次单独请求。 */
    fetchAll(): Promise<LeyuanProfileBundle>;
    /** 读取 start() 已缓存的 bundle（须先 start 成功）。 */
    getCached(): Pick<LeyuanProfileBundle, 'user' | 'common' | 'deviceId' | 'mocked'>;
}
/** 全局单例。业务侧 import { leyuanProfile } from '.../FunctionsDependencyUserInfoService' 后直接使用。 */
export declare const leyuanProfile: UserInfoService;
export {};
