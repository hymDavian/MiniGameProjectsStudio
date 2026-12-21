import { type IapDeliveryOptions, type IapOrder } from './IapDelivery.mjs';
export * from './IapDelivery.mjs';
export declare function getIapDeliveryService(options?: IapDeliveryOptions): {
    StartAsync(): Promise<unknown>;
    GetCatalogAsync(): Promise<{
        items: import("./IapDelivery.mjs").IapCatalog[];
    }>;
    GetAssetsAsync(): Promise<{
        revision: number;
        items: import("./IapDelivery.mjs").IapAsset[];
    }>;
    GetOrdersAsync(): Promise<{
        items: IapOrder[];
    }>;
    GetOrderAsync(id: string): Promise<IapOrder>;
    ReconcileAsync(id: string): Promise<IapOrder>;
    WaitForDeliveryAsync(id: string): Promise<import("./IapDelivery.mjs").PurchaseResult>;
    RecoverPurchaseAsync(id: string, options?: {
        waitForDelivery?: boolean;
    }): Promise<import("./IapDelivery.mjs").PurchaseResult>;
    PurchaseAsync(code: string, args?: {
        requestId?: string;
        newPurchase?: boolean;
    }): Promise<import("./IapDelivery.mjs").PurchaseResult>;
    ExchangeAsync(code: string, requestId: string): Promise<{
        revision: number;
        items: import("./IapDelivery.mjs").IapAsset[];
    }>;
    Disconnect(): void;
};
export declare const IapDeliveryService: Readonly<{
    readonly Instance: {
        StartAsync(): Promise<unknown>;
        GetCatalogAsync(): Promise<{
            items: import("./IapDelivery.mjs").IapCatalog[];
        }>;
        GetAssetsAsync(): Promise<{
            revision: number;
            items: import("./IapDelivery.mjs").IapAsset[];
        }>;
        GetOrdersAsync(): Promise<{
            items: IapOrder[];
        }>;
        GetOrderAsync(id: string): Promise<IapOrder>;
        ReconcileAsync(id: string): Promise<IapOrder>;
        WaitForDeliveryAsync(id: string): Promise<import("./IapDelivery.mjs").PurchaseResult>;
        RecoverPurchaseAsync(id: string, options?: {
            waitForDelivery?: boolean;
        }): Promise<import("./IapDelivery.mjs").PurchaseResult>;
        PurchaseAsync(code: string, args?: {
            requestId?: string;
            newPurchase?: boolean;
        }): Promise<import("./IapDelivery.mjs").PurchaseResult>;
        ExchangeAsync(code: string, requestId: string): Promise<{
            revision: number;
            items: import("./IapDelivery.mjs").IapAsset[];
        }>;
        Disconnect(): void;
    };
}>;
