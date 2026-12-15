import type { PendingPurchaseContext } from './IapDelivery.mjs'
export function showPendingPurchase(context: PendingPurchaseContext, document?: Document): Promise<'return' | 'new-purchase'>
