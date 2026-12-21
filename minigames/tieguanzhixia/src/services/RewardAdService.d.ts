/**
 * 233 乐园 IAA 激励视频广告封装 —— 直接复制到项目 src/services/ 使用。
 *
 * 关键规则：
 * - code === 0 只表示 SDK 调用成功，不代表奖励成功。
 * - status=0（展示成功）/ status=3（点击广告）是过程态，必须继续等待。
 * - 只有 status=4 才是奖励完成，可发放奖励。
 * - fast 预览 + PC/浏览器不支持广告时，业务调用 showRewardVideoAd() 才弹出 mock 结果选择框。
 */
export declare const AD_TYPE: {
    readonly REWARD_VIDEO: 1;
};
export declare const AD_STATUS: {
    readonly FAILED: -1;
    readonly SHOWN: 0;
    readonly CLOSED: 1;
    readonly SKIPPED: 2;
    readonly CLICKED: 3;
    readonly REWARDED: 4;
};
export type RewardAdFailReason = 'sdk_missing' | 'unsupported' | 'failed' | 'closed' | 'skipped' | 'timeout' | 'exception';
export type RewardAdResult = {
    success: true;
    status: 4;
    reason: 'rewarded';
    mocked: boolean;
    raw: unknown;
} | {
    success: false;
    status: number | null;
    reason: RewardAdFailReason;
    mocked: boolean;
    raw?: unknown;
    error?: unknown;
};
export interface RewardAdDiagnostic {
    time: string;
    event: string;
    detail: string;
    raw?: unknown;
}
type BuildProfile = 'fast' | 'release';
export declare function getBuildProfile(): BuildProfile | null;
/** 只有后端明确注入 fast 才是预览；未注入/未知不算预览。 */
export declare function isPreviewBuild(): boolean;
/** 诊断入口默认不显示；?iaaDebug=1 仅强制显示入口，不代表预览。 */
export declare function shouldShowIaaDebugPanel(): boolean;
export declare function isLikelyLeyuanApp(): boolean;
export declare function shouldAutoMockOnFailure(): boolean;
declare class RewardAdService {
    private diagnostics;
    private mockEnabled;
    private log;
    getDiagnostics(): RewardAdDiagnostic[];
    isMockMode(): boolean;
    enableMockMode(): void;
    isSdkLoaded(): boolean;
    isAdSupported(adType?: number, timeoutMs?: number): Promise<boolean>;
    showRewardVideoAd(options?: {
        timeoutMs?: number;
        sdkTimeoutMs?: number;
        supportTimeoutMs?: number;
    }): Promise<RewardAdResult>;
    private performRewardVideoAd;
    private pendingShow;
    private showMockRewardAdModal;
}
export declare const rewardAd: RewardAdService;
export {};
