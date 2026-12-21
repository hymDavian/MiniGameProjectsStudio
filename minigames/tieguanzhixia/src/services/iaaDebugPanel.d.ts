/**
 * IAA 诊断入口 —— 应用内轻量按钮（非独立页面）。
 *
 * 诊断入口默认不展示，仅在 ?iaaDebug=1 或 force=true 时显示。
 * mock 广告结果弹框由业务实际调用 rewardAd.showRewardVideoAd() 时触发。
 */
export interface IaaDebugOptions {
    force?: boolean;
}
/** 游戏启动时调用：可选注册诊断入口；不会主动拉起广告。 */
export declare function bootstrapIaaDebug(options?: IaaDebugOptions): void;
export declare function mountIaaDebugPanel(options?: IaaDebugOptions): void;
