export type AssetKind = 'currency' | 'item' | 'entitlement'
export interface AssetAmount { kind: AssetKind; key: string; amount: number; expiresAt?: number | null }
export interface Transfer { kind: 'currency' | 'item'; key: string; amount: number }
export interface Wallet { revision: number; items: AssetAmount[] }
export interface Receipt { operationId: string; assets: Wallet; claimId?: string; activityCode?: string; cycle?: string; ruleCode?: string; ruleVersion?: number; trade?: Trade }
export interface Trade { tradeId: string; senderUid: string; recipientUid: string; role: 'sender' | 'receiver'; offered: Transfer[]; requested: Transfer[]; status: 'pending' | 'completed' | 'cancelled' | 'expired'; version: number; createdAt: number; expiresAt: number; completedAt: number | null }
export interface AssetOptions {
  configUrl?: string; sdkConfigUrl?: string; timeoutMs?: number; sandboxUid?: string;
  fetchImpl?: typeof fetch; document?: Document; cryptoProvider?: Crypto; storage?: Storage;
  getIdentity?: (auth: { appKey: string; cpId: string }) => Promise<{ uid: string; sid: string; mocked?: boolean }>;
  nowMs?: () => number; delayImpl?: (ms: number) => Promise<void>;
}
export class AssetError extends Error { code: string; requestId: string; outcomeUnknown: boolean }
export function createAssetService(options?: AssetOptions): {
  StartAsync(): Promise<{ uid: string; environment: 'sandbox' | 'live' }>;
  GetFunctionScopeAsync(): Promise<{projectId:string;environment:'sandbox'|'live';deployment:string}>;
  InvokeFunctionAsync(name:string,input:unknown,requestId:string,releaseId?:string):Promise<{state:string;executionId:string;result?:unknown;code?:string}>;
  GetFunctionOperationAsync(requestId:string):Promise<{state:string;executionId:string;result?:unknown;code?:string}>;
  GetCatalogAsync(): Promise<{ definitions: Array<{ kind: AssetKind; key: string; name: string; transferable: boolean; maxTransfer: number; version: number }>; rules: Array<{ kind: 'activity' | 'consume'; code: string; name: string; version: number; rewards: AssetAmount[]; costs: AssetAmount[] }> }>;
  GetAssetsAsync(): Promise<Wallet>;
  ClaimActivityAsync(code: string, requestId: string, redemptionCode?: string): Promise<Receipt>;
  ConsumeAsync(code: string, requestId: string, expectedVersion: number): Promise<Receipt>;
  GetOperationAsync(requestId: string): Promise<{ completed: boolean; result?: Receipt | Wallet }>;
  CreateTradeAsync(uid: string, offered: Transfer[], requested: Transfer[], requestId: string, durationSeconds?: number): Promise<Trade>;
  GetTradesAsync(cursor?: string): Promise<{ items: Trade[]; nextCursor: string | null }>;
  GetTradeAsync(id: string): Promise<Trade>;
  WaitForTradeAsync(id: string, waitMs?: number): Promise<{ trade: Trade; pending: boolean; assets?: Wallet }>;
  AcceptTradeAsync(id: string, requestId: string, expectedVersion: number): Promise<Receipt | { trade: Trade; assets: Wallet }>;
  CancelTradeAsync(id: string, requestId: string, expectedVersion: number): Promise<{ trade: Trade; assets?: Wallet }>;
  GetMarketCapabilitiesAsync(): Promise<{ apiMajor: number; modes: MarketMode[]; policy: MarketPolicy }>;
  CreateMarketOrderAsync(order: MarketCreate, requestId: string): Promise<MarketReceipt>;
  GetMarketOrdersAsync(query?: MarketQuery): Promise<MarketPage<MarketOrder>>;
  GetMarketOrderAsync(id: string): Promise<MarketOrder>;
  FillMarketOrderAsync(id: string, requestId: string, expectedVersion: number, lots?: number): Promise<MarketReceipt>;
  BidMarketOrderAsync(id: string, requestId: string, expectedVersion: number, bidAmount: number): Promise<MarketReceipt>;
  CancelMarketOrderAsync(id: string, requestId: string, expectedVersion: number): Promise<MarketReceipt>;
  RejectMarketMailAsync(id: string, requestId: string, expectedVersion: number): Promise<MarketReceipt>;
  GetMarketInboxAsync(query?: { cursor?: string; limit?: number; status?: 'pending' | 'claimed' | 'all' }): Promise<MarketPage<MarketDelivery>>;
  ClaimMarketDeliveryAsync(id: string, requestId: string): Promise<{ assets: Wallet; delivery: MarketDelivery; operationId?: string }>;
  GetInstancesAsync(cursor?: string): Promise<MarketPage<MarketInstance>>;
  GetMarketEventsAsync(query?: { cursor?: string; limit?: number; view?: 'mine' | 'public' }): Promise<MarketPage<MarketEvent>>;
  Disconnect(): void;
};

export type MarketMode = 'sale' | 'auction' | 'buy' | 'exchange' | 'mail';
export interface MarketUnit { kind: 'currency' | 'item' | 'instance'; key: string; amount: number; instanceId?: string; attributes?: Record<string, unknown> }
export interface MarketCreate { mode: MarketMode; give: MarketUnit[]; want?: MarketUnit[]; lots?: number; durationSeconds?: number; recipientUid?: string }
export interface MarketOrder { id: string; scope: string; ownerUid: string; mode: MarketMode; status: 'open' | 'completed' | 'cancelled' | 'expired'; version: number; give: MarketUnit[]; want: MarketUnit[]; remaining: number; total: number; bidAmount: number; createdAt: number; expiresAt: number; feeBps: number; minBidIncrement: number }
export interface MarketReceipt { operationId: string; assets: Wallet; order: MarketOrder }
export interface MarketPolicy { version: number; enabled: boolean; scope: string; feeBps: number; maxActiveOrders: number; maxDurationSeconds: number; minPrice: number; maxPrice: number; minBidIncrement: number; antiSnipeSeconds: number; maxExtensions: number }
export interface MarketQuery { view?: 'public' | 'mine' | 'mail'; mode?: Exclude<MarketMode, 'mail'>; cursor?: string; limit?: number; key?: string; currency?: string; sort?: 'recent' | 'price_asc' | 'price_desc' }
export interface MarketDelivery { id: string; orderId: string; items: MarketUnit[]; reason: string; status: 'pending' | 'claimed'; createdAt: number }
export interface MarketInstance { id: string; key: string; attributes: Record<string, unknown>; bound: boolean; held: boolean; version: number }
export interface MarketEvent { id: string; orderId: string; kind: string; data: Record<string, unknown>; createdAt: number }
export interface MarketPage<T> { items: T[]; nextCursor: string | null }
