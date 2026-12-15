/**
 * IAP 诊断入口 —— 应用内轻量按钮（非独立页面，符合「唯一运行时入口」契约）。
 *
 * 购买 mock 不在这里操作：业务真正调用 iap.pay(product) 时，IapService 会弹出支付结果选择框。
 * 本文件只负责启动前置链；诊断入口默认不展示，仅在 ?iapDebug=1 或 force=true 时显示。
 */
export interface DebugPanelOptions {
    force?: boolean;
}
/** 游戏启动时调用：触发前置链；诊断入口仅在显式调试时显示。mock 支付弹框由 iap.pay() 触发。 */
export declare function bootstrapIapDebug(options?: DebugPanelOptions): void;
export declare function mountIapDebugPanel(options?: DebugPanelOptions): void;
