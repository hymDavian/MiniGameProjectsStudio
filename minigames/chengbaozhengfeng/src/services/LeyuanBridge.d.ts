/**
 * 233 乐园 H5 JSBridge 薄封装 —— 直接复制到项目 src/services/ 使用。
 *
 * mta-h5-api.js 的 H5MetaApi 仅提供 init / login / pay（联运内购），
 * 不含 getUserInfo / getCommonParams 等接口。
 * 本模块复用同一套 MetaX 桥，按原生方法名异步调用。
 */
export interface BridgeResponse<T = unknown> {
    code: number;
    msg?: string;
    message?: string;
    data?: T;
}
/** 无参原生方法的 param 须为 {}，不能为 []（否则会 502: params is not JSONObject）。 */
export declare const BRIDGE_EMPTY_PARAM: Record<string, never>;
/** 是否在 233 乐园客户端 WebView 内（MetaX 桥可用）。 */
export declare function isLeyuanBridgeAvailable(): boolean;
/** 调用原生 JSBridge 方法（与 mta-h5-api.js 内部 babel 同源）。 */
export declare function execBridgeAsync<T = unknown>(method: string, param?: unknown): Promise<BridgeResponse<T>>;
