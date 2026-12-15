export type IapOrder = { cpOrderId: string; productCode: string; productName: string; productPrice: number; count: 1; status: 'pending' | 'delivered' | 'review' | 'unpaid'; paymentStarted: boolean; canStartPayment?: boolean; expiresAt?: number; paymentExpired?: boolean; confirmationStatus?: 'not_checked' | 'not_found' | 'not_paid' | 'paid' | 'unknown'; checkedAt?: number | null; confirmedAt?: number | null; confirmationError?: string | null; errorCode: string | null; createdAt: number; deliveredAt: number | null }
export type IapAsset = { kind: 'currency' | 'item' | 'entitlement'; key: string; amount: number; expiresAt?: number }
export type IapCatalog = { kind: 'sku' | 'exchange'; code: string; name: string; price: number; version: number; rewards: IapAsset[]; costs: IapAsset[] }
export type PurchaseResult = { order: IapOrder; delivered: boolean; assets?: { revision: number; items: IapAsset[] }; pending?: boolean; cancelled?: boolean; canResumePayment?: boolean; mocked?: boolean; paymentResult?: number | null; deliveryError?: string; paymentError?: string }
export class IapDeliveryError extends Error { code: string; orderId: string; constructor(code: string, orderId?: string) }
export type NewPurchasePreparation = PurchaseResult & { canCreateNewPurchase: boolean }
export type PendingPurchaseContext = { order: IapOrder; product: IapCatalog | null; query: () => Promise<PurchaseResult>; prepareNewPurchase?: () => Promise<NewPurchasePreparation>; onDisconnect: (close: () => void) => () => void }
export type IapDeliveryOptions = { configUrl?: string; sdkConfigUrl?: string; fetchImpl?: typeof fetch; cryptoProvider?: Crypto; storage?: Storage; timeoutMs?: number; deliveryWaitMs?: number; getIdentity?: () => Promise<{ uid: string; sid: string; mocked?: boolean }>; pay?: (product: { code: string; name: string; price: number }, options: { cpOrderId: string }) => Promise<{ result: number | null }>; confirmSandboxPurchase?: (order: IapOrder) => Promise<boolean>; onPendingPurchase?: (context: PendingPurchaseContext) => Promise<'return' | 'new-purchase'> }
export function createIapDeliveryService(options?: IapDeliveryOptions): {
  StartAsync(): Promise<unknown>; GetCatalogAsync(): Promise<{ items: IapCatalog[] }>; GetAssetsAsync(): Promise<{ revision: number; items: IapAsset[] }>;
  GetOrdersAsync(): Promise<{ items: IapOrder[] }>; GetOrderAsync(id: string): Promise<IapOrder>; ReconcileAsync(id: string): Promise<IapOrder>;
  WaitForDeliveryAsync(id: string): Promise<PurchaseResult>;
  /** Query the original order once; opt in to delivery polling. Never creates an order or opens payment. */
  RecoverPurchaseAsync(id: string, options?: { waitForDelivery?: boolean }): Promise<PurchaseResult>;
  PurchaseAsync(code: string, args?: { requestId?: string; newPurchase?: boolean }): Promise<PurchaseResult>;
  ExchangeAsync(code: string, requestId: string): Promise<{ revision: number; items: IapAsset[] }>; Disconnect(): void;
}
