import { type AssetOptions } from './AssetClient.mjs';
export * from './AssetClient.mjs';
export declare function getAssetService(options?: AssetOptions): {
    StartAsync(): Promise<{
        uid: string;
        environment: "sandbox" | "live";
    }>;
    GetCatalogAsync(): Promise<{
        definitions: Array<{
            kind: import("./AssetClient.mjs").AssetKind;
            key: string;
            name: string;
            transferable: boolean;
            maxTransfer: number;
            version: number;
        }>;
        rules: Array<{
            kind: "activity" | "consume";
            code: string;
            name: string;
            version: number;
            rewards: import("./AssetClient.mjs").AssetAmount[];
            costs: import("./AssetClient.mjs").AssetAmount[];
        }>;
    }>;
    GetAssetsAsync(): Promise<import("./AssetClient.mjs").Wallet>;
    ClaimActivityAsync(code: string, requestId: string, redemptionCode?: string): Promise<import("./AssetClient.mjs").Receipt>;
    ConsumeAsync(code: string, requestId: string, expectedVersion: number): Promise<import("./AssetClient.mjs").Receipt>;
    GetOperationAsync(requestId: string): Promise<{
        completed: boolean;
        result?: import("./AssetClient.mjs").Receipt | import("./AssetClient.mjs").Wallet;
    }>;
    CreateTradeAsync(uid: string, offered: import("./AssetClient.mjs").Transfer[], requested: import("./AssetClient.mjs").Transfer[], requestId: string, durationSeconds?: number): Promise<import("./AssetClient.mjs").Trade>;
    GetTradesAsync(cursor?: string): Promise<{
        items: import("./AssetClient.mjs").Trade[];
        nextCursor: string | null;
    }>;
    GetTradeAsync(id: string): Promise<import("./AssetClient.mjs").Trade>;
    WaitForTradeAsync(id: string, waitMs?: number): Promise<{
        trade: import("./AssetClient.mjs").Trade;
        pending: boolean;
        assets?: import("./AssetClient.mjs").Wallet;
    }>;
    AcceptTradeAsync(id: string, requestId: string, expectedVersion: number): Promise<import("./AssetClient.mjs").Receipt | {
        trade: import("./AssetClient.mjs").Trade;
        assets: import("./AssetClient.mjs").Wallet;
    }>;
    CancelTradeAsync(id: string, requestId: string, expectedVersion: number): Promise<{
        trade: import("./AssetClient.mjs").Trade;
        assets?: import("./AssetClient.mjs").Wallet;
    }>;
    GetMarketCapabilitiesAsync(): Promise<{
        apiMajor: number;
        modes: import("./AssetClient.mjs").MarketMode[];
        policy: import("./AssetClient.mjs").MarketPolicy;
    }>;
    CreateMarketOrderAsync(order: import("./AssetClient.mjs").MarketCreate, requestId: string): Promise<import("./AssetClient.mjs").MarketReceipt>;
    GetMarketOrdersAsync(query?: import("./AssetClient.mjs").MarketQuery): Promise<import("./AssetClient.mjs").MarketPage<import("./AssetClient.mjs").MarketOrder>>;
    GetMarketOrderAsync(id: string): Promise<import("./AssetClient.mjs").MarketOrder>;
    FillMarketOrderAsync(id: string, requestId: string, expectedVersion: number, lots?: number): Promise<import("./AssetClient.mjs").MarketReceipt>;
    BidMarketOrderAsync(id: string, requestId: string, expectedVersion: number, bidAmount: number): Promise<import("./AssetClient.mjs").MarketReceipt>;
    CancelMarketOrderAsync(id: string, requestId: string, expectedVersion: number): Promise<import("./AssetClient.mjs").MarketReceipt>;
    RejectMarketMailAsync(id: string, requestId: string, expectedVersion: number): Promise<import("./AssetClient.mjs").MarketReceipt>;
    GetMarketInboxAsync(query?: {
        cursor?: string;
        limit?: number;
        status?: "pending" | "claimed" | "all";
    }): Promise<import("./AssetClient.mjs").MarketPage<import("./AssetClient.mjs").MarketDelivery>>;
    ClaimMarketDeliveryAsync(id: string, requestId: string): Promise<{
        assets: import("./AssetClient.mjs").Wallet;
        delivery: import("./AssetClient.mjs").MarketDelivery;
        operationId?: string;
    }>;
    GetInstancesAsync(cursor?: string): Promise<import("./AssetClient.mjs").MarketPage<import("./AssetClient.mjs").MarketInstance>>;
    GetMarketEventsAsync(query?: {
        cursor?: string;
        limit?: number;
        view?: "mine" | "public";
    }): Promise<import("./AssetClient.mjs").MarketPage<import("./AssetClient.mjs").MarketEvent>>;
    Disconnect(): void;
};
export declare const AssetService: Readonly<{
    readonly Instance: {
        StartAsync(): Promise<{
            uid: string;
            environment: "sandbox" | "live";
        }>;
        GetCatalogAsync(): Promise<{
            definitions: Array<{
                kind: import("./AssetClient.mjs").AssetKind;
                key: string;
                name: string;
                transferable: boolean;
                maxTransfer: number;
                version: number;
            }>;
            rules: Array<{
                kind: "activity" | "consume";
                code: string;
                name: string;
                version: number;
                rewards: import("./AssetClient.mjs").AssetAmount[];
                costs: import("./AssetClient.mjs").AssetAmount[];
            }>;
        }>;
        GetAssetsAsync(): Promise<import("./AssetClient.mjs").Wallet>;
        ClaimActivityAsync(code: string, requestId: string, redemptionCode?: string): Promise<import("./AssetClient.mjs").Receipt>;
        ConsumeAsync(code: string, requestId: string, expectedVersion: number): Promise<import("./AssetClient.mjs").Receipt>;
        GetOperationAsync(requestId: string): Promise<{
            completed: boolean;
            result?: import("./AssetClient.mjs").Receipt | import("./AssetClient.mjs").Wallet;
        }>;
        CreateTradeAsync(uid: string, offered: import("./AssetClient.mjs").Transfer[], requested: import("./AssetClient.mjs").Transfer[], requestId: string, durationSeconds?: number): Promise<import("./AssetClient.mjs").Trade>;
        GetTradesAsync(cursor?: string): Promise<{
            items: import("./AssetClient.mjs").Trade[];
            nextCursor: string | null;
        }>;
        GetTradeAsync(id: string): Promise<import("./AssetClient.mjs").Trade>;
        WaitForTradeAsync(id: string, waitMs?: number): Promise<{
            trade: import("./AssetClient.mjs").Trade;
            pending: boolean;
            assets?: import("./AssetClient.mjs").Wallet;
        }>;
        AcceptTradeAsync(id: string, requestId: string, expectedVersion: number): Promise<import("./AssetClient.mjs").Receipt | {
            trade: import("./AssetClient.mjs").Trade;
            assets: import("./AssetClient.mjs").Wallet;
        }>;
        CancelTradeAsync(id: string, requestId: string, expectedVersion: number): Promise<{
            trade: import("./AssetClient.mjs").Trade;
            assets?: import("./AssetClient.mjs").Wallet;
        }>;
        GetMarketCapabilitiesAsync(): Promise<{
            apiMajor: number;
            modes: import("./AssetClient.mjs").MarketMode[];
            policy: import("./AssetClient.mjs").MarketPolicy;
        }>;
        CreateMarketOrderAsync(order: import("./AssetClient.mjs").MarketCreate, requestId: string): Promise<import("./AssetClient.mjs").MarketReceipt>;
        GetMarketOrdersAsync(query?: import("./AssetClient.mjs").MarketQuery): Promise<import("./AssetClient.mjs").MarketPage<import("./AssetClient.mjs").MarketOrder>>;
        GetMarketOrderAsync(id: string): Promise<import("./AssetClient.mjs").MarketOrder>;
        FillMarketOrderAsync(id: string, requestId: string, expectedVersion: number, lots?: number): Promise<import("./AssetClient.mjs").MarketReceipt>;
        BidMarketOrderAsync(id: string, requestId: string, expectedVersion: number, bidAmount: number): Promise<import("./AssetClient.mjs").MarketReceipt>;
        CancelMarketOrderAsync(id: string, requestId: string, expectedVersion: number): Promise<import("./AssetClient.mjs").MarketReceipt>;
        RejectMarketMailAsync(id: string, requestId: string, expectedVersion: number): Promise<import("./AssetClient.mjs").MarketReceipt>;
        GetMarketInboxAsync(query?: {
            cursor?: string;
            limit?: number;
            status?: "pending" | "claimed" | "all";
        }): Promise<import("./AssetClient.mjs").MarketPage<import("./AssetClient.mjs").MarketDelivery>>;
        ClaimMarketDeliveryAsync(id: string, requestId: string): Promise<{
            assets: import("./AssetClient.mjs").Wallet;
            delivery: import("./AssetClient.mjs").MarketDelivery;
            operationId?: string;
        }>;
        GetInstancesAsync(cursor?: string): Promise<import("./AssetClient.mjs").MarketPage<import("./AssetClient.mjs").MarketInstance>>;
        GetMarketEventsAsync(query?: {
            cursor?: string;
            limit?: number;
            view?: "mine" | "public";
        }): Promise<import("./AssetClient.mjs").MarketPage<import("./AssetClient.mjs").MarketEvent>>;
        Disconnect(): void;
    };
}>;
