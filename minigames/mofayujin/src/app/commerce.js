// Business adapter only. Managed pm-iap entries and server assets remain authoritative.
export const SHOP_CODES = Object.freeze(['ring_quality', 'insurance_card', 'monthly_greenhouse']);
export const INSURANCE_RECIPE = 'consume_insurance';
// Sandbox planning defaults are 600 / 100 / 1800. Never use them as runtime prices.
export const PAYMENT_SETUP = Object.freeze({
  paymentConfigReady: false,
  setupIssues: ['IAP_CREDENTIALS_UNAVAILABLE'],
  formalPaymentLabel: '正式购置待关联',
});

const validId = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(value);
const secondsToMs = value => Number.isFinite(value) && value > 0 ? value * 1000 : null;
const count = value => Number.isSafeInteger(value) && value > 0 ? value : 0;

export function projectPaidAssets(assets) {
  const items = Array.isArray(assets?.items) ? assets.items : [];
  const ring = items.find(x => x.kind === 'entitlement' && x.key === 'ring_quality');
  const insurance = items.find(x => x.kind === 'item' && x.key === 'insurance_card');
  const monthly = items.find(x => x.kind === 'entitlement' && x.key === 'greenhouse_month');
  return {
    capacityBonus: count(ring?.amount) > 0 && !ring.expiresAt ? 2 : 0,
    insuranceCards: count(insurance?.amount),
    // SDK expiresAt is Unix seconds. Consumers compare this millisecond value ONLY to trustedTime().now.
    monthlyUntil: count(monthly?.amount) > 0 ? secondsToMs(monthly?.expiresAt) : null,
  };
}

export function publicOrder(order) {
  if (!order || typeof order.cpOrderId !== 'string') return null;
  return {
    orderId: order.cpOrderId,
    cpOrderId: order.cpOrderId,
    code: order.productCode,
    name: order.productName,
    price: order.productPrice,
    status: order.status,
    paymentStarted: order.paymentStarted === true,
    canStartPayment: order.canStartPayment === true,
    paymentExpired: order.paymentExpired === true,
    confirmationStatus: order.confirmationStatus,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    checkedAt: order.checkedAt,
    confirmedAt: order.confirmedAt,
    label: orderLabel(order),
  };
}

export function orderLabel(order) {
  if (order.status === 'delivered') return '已生效';
  if (order.status === 'review') return '文书待核验，请查询旧契';
  if (order.status === 'unpaid' || order.paymentExpired) return '购置有效期已结束，可查询旧契';
  if (order.confirmationError) return '文书查询暂不可用，请稍后查询旧契';
  if (order.confirmationStatus === 'paid') return '已付款，信物到账处理中';
  if (order.paymentStarted === false && order.canStartPayment !== false) return '未购置，可继续购买';
  if (order.confirmationStatus === 'not_found') return '暂未查到相关文书，请查询旧契';
  if (order.confirmationStatus === 'not_paid') return '尚未确认付款，请查询旧契';
  return '购置状态待确认，请查询旧契';
}

export function purchaseOutcome(result) {
  const delivered = result?.delivered === true && result?.order?.status === 'delivered';
  const cancelled = !delivered && result?.cancelled === true;
  const resumable = !delivered && !result?.deliveryError && result?.order?.paymentStarted === false &&
    result?.order?.canStartPayment !== false && result?.order?.paymentExpired !== true &&
    result?.order?.status === 'pending' &&
    (result?.canResumePayment === true || (cancelled && result?.pending === false));
  return {
    ok: delivered,
    pending: !delivered && !resumable,
    cancelled,
    canResumePayment: resumable,
    orderId: result?.order?.cpOrderId || null,
    mocked: result?.mocked === true,
    message: delivered ? '购置已生效' : cancelled && resumable ?
      (result?.mocked === true ? '已取消预览试购，未发起支付' : '已取消购置，未发起支付') :
      result?.order ? orderLabel(result.order) : '购置状态待确认，请稍后查询旧契',
  };
}

export class Commerce {
  constructor({ sdk, onChange = () => {} }) {
    this.sdk = sdk;
    this.onChange = onChange;
    this.destroyed = false;
    this.ready = false;
    this.busy = false;
    this.message = '';
    this.items = [];
    this.assets = { revision: -1, items: [] };
    this.assetsAvailable = false;
    this.assetReadSequence = 0;
    this.orders = new Map();
    this.orderVersions = new Map();
    this.sequence = 0;
    this.exchangeFlights = new Map();
    this.recoverFlights = new Map();
    this.exchangeReceipts = new Map();
    this.exchangeUncertain = new Set();
    this.startFlight = null;
    this.purchaseFlight = null;
  }

  emit() {
    if (this.destroyed) return;
    try { this.onChange(this.snapshot()); } catch { /* UI observers never change server outcomes. */ }
  }

  snapshot() {
    return {
      shopReady: this.ready && !this.destroyed,
      shopItems: this.items.map(item => ({ ...item })),
      paid: projectPaidAssets(this.assets),
      assetsAvailable: this.assetsAvailable,
      assetRevision: this.assets.revision,
      pendingOrders: [...this.orders.values()].filter(x => x.status !== 'delivered')
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map(publicOrder),
      busy: this.busy,
      message: this.message,
      ...PAYMENT_SETUP,
      setupIssues: [...PAYMENT_SETUP.setupIssues],
    };
  }

  acceptAssets(assets) {
    if (this.destroyed || !Number.isSafeInteger(assets?.revision) || !Array.isArray(assets.items)) return false;
    // Late reads / old exchange receipts must not roll back a newer server revision.
    if (assets.revision < this.assets.revision) return false;
    this.assets = { revision: assets.revision, items: assets.items.map(x => ({ ...x })) };
    this.assetReadSequence += 1;
    this.assetsAvailable = true;
    return true;
  }

  rememberOrder(order, scanVersion = Infinity) {
    if (this.destroyed || !order?.cpOrderId) return;
    if ((this.orderVersions.get(order.cpOrderId) || 0) > scanVersion) return;
    if (this.orders.get(order.cpOrderId)?.status === 'delivered' && order.status !== 'delivered') return;
    // Whitelist fields; no sid, payment payload, confirmationError or signatures in snapshots.
    const safe = publicOrder(order);
    this.orders.set(order.cpOrderId, {
      ...safe, productCode: safe.code, productName: safe.name, productPrice: safe.price,
      confirmationError: Boolean(order.confirmationError),
    });
    this.orderVersions.set(order.cpOrderId, ++this.sequence);
  }

  async start() {
    if (this.destroyed) return this.snapshot();
    if (this.startFlight) return this.startFlight;
    this.startFlight = this.initialize();
    try { return await this.startFlight; }
    finally { this.startFlight = null; }
  }

  async initialize() {
    try {
      if (this.destroyed) return this.snapshot();
      await this.sdk.StartAsync();
      if (this.destroyed) return this.snapshot();
      const catalog = await this.sdk.GetCatalogAsync();
      if (this.destroyed) return this.snapshot();
      this.items = (catalog.items || []).filter(item => item.kind === 'sku' && SHOP_CODES.includes(item.code) && item.enabled !== false)
        .map(item => ({ kind: 'sku', code: item.code, name: item.name, price: item.price, version: item.version }));
      this.ready = this.items.length > 0;
      this.message = this.ready ? '商店已就绪；正式购置待关联' : '信物暂不可用，普通远行不受影响';
      // Asset/order read failure does not disable catalog or make a purchase look unpaid.
      await this.refreshAssets();
      await this.refreshOrders();
    } catch {
      if (!this.destroyed) {
        this.ready = false;
        this.message = '商店暂不可用，普通远行不受影响；正式购置待关联';
      }
    }
    this.emit();
    return this.snapshot();
  }

  async refreshAssets() {
    if (this.destroyed) return { ok: false, unavailable: true };
    const readSequence = ++this.assetReadSequence;
    try {
      const assets = await this.sdk.GetAssetsAsync();
      if (this.destroyed) return { ok: false, unavailable: true };
      if (!this.acceptAssets(assets) && !this.assetsAvailable) throw new Error('ASSETS_UNAVAILABLE');
      this.emit();
      return { ok: true, paid: projectPaidAssets(this.assets), revision: this.assets.revision };
    } catch {
      if (!this.destroyed && readSequence === this.assetReadSequence) {
        this.assetsAvailable = false;
        this.message = '信物查询暂不可用，请刷新；不会从本地纪事推演恢复付费信物';
        this.emit();
      }
      return { ok: false, unavailable: true, message: '信物查询暂不可用，请稍后刷新' };
    }
  }

  async refreshOrders() {
    if (this.destroyed) return;
    const scanVersion = this.sequence;
    try {
      const response = await this.sdk.GetOrdersAsync();
      if (this.destroyed) return;
      for (const order of response.items || []) this.rememberOrder(order, scanVersion);
      this.emit();
    } catch {
      if (!this.destroyed) {
        this.message = '文书列表查询暂不可用，已知旧契仍可查询';
        this.emit();
      }
    }
  }

  purchase(code) {
    if (this.destroyed) return Promise.resolve({ ok: false, pending: false, unavailable: true });
    if (this.purchaseFlight) return this.purchaseFlight;
    if (!this.ready || !this.items.some(item => item.code === code)) {
      return Promise.resolve({ ok: false, pending: false, message: '信物暂不可用，普通远行不受影响' });
    }
    // Only called from an explicit player's purchase confirmation. SDK owns the purchase intent,
    // confirmation modal and any explicit new-purchase decision. Never set newPurchase:true here.
    this.purchaseFlight = Promise.resolve().then(() => this.performPurchase(code));
    return this.purchaseFlight;
  }

  async performPurchase(code) {
    this.busy = true;
    this.emit();
    try {
      if (this.destroyed) return { ok: false, pending: false, unavailable: true };
      const result = await this.sdk.PurchaseAsync(code);
      return await this.applyPurchaseResult(result);
    } catch (error) {
      // This error may occur after payment. Never call it a payment failure or retry payment.
      const orderId = typeof error?.orderId === 'string' ? error.orderId : null;
      if (orderId && !this.destroyed && !this.orders.has(orderId)) {
        const product = this.items.find(item => item.code === code);
        this.rememberOrder({ cpOrderId: orderId, productCode: code, productName: product?.name,
          productPrice: product?.price, status: 'pending', paymentStarted: true });
      }
      this.message = '购置结果待确认，请查询旧契，不要重复付款';
      return { ok: false, pending: true, cancelled: false, orderId, message: this.message };
    } finally {
      this.busy = false;
      this.purchaseFlight = null;
      this.emit();
    }
  }

  async applyPurchaseResult(result) {
    if (this.destroyed) return { ok: false, pending: true, unavailable: true, orderId: result?.order?.cpOrderId || null };
    this.rememberOrder(result?.order);
    const outcome = purchaseOutcome(result);
    if (outcome.ok) {
      const accepted = this.acceptAssets(result.assets);
      if (!accepted && !this.assetsAvailable) {
        const refreshed = await this.refreshAssets();
        if (!refreshed.ok) outcome.assetsPending = true;
      } else if (!result.assets) {
        const refreshed = await this.refreshAssets();
        if (!refreshed.ok) outcome.assetsPending = true;
      }
      if (outcome.assetsPending) outcome.message = '信物已生效，资产刷新暂不可用，请稍后刷新';
    }
    this.message = outcome.message;
    this.emit();
    return outcome;
  }

  recover(orderId) {
    if (this.destroyed || typeof orderId !== 'string' || !orderId.trim()) {
      return Promise.resolve({ ok: false, pending: false, message: '请提供旧契编号' });
    }
    if (this.recoverFlights.has(orderId)) return this.recoverFlights.get(orderId);
    const promise = Promise.resolve().then(() => this.performRecovery(orderId));
    this.recoverFlights.set(orderId, promise);
    return promise;
  }

  async performRecovery(orderId) {
    try {
      if (this.destroyed) return { ok: false, pending: true, orderId, unavailable: true };
      // One original-order query; never starts payment or creates a new order.
      const result = await this.sdk.RecoverPurchaseAsync(orderId, { waitForDelivery: false });
      return await this.applyPurchaseResult(result);
    } catch {
      this.message = '旧契查询暂不可用，请稍后重试，不要重复付款';
      this.emit();
      return { ok: false, pending: true, orderId, message: this.message };
    } finally {
      this.recoverFlights.delete(orderId);
    }
  }

  consumeInsurance(requestId) {
    if (this.destroyed || !validId(requestId)) {
      return Promise.resolve({ ok: false, pending: false, message: '消耗需要稳定且有效的凭据编号' });
    }
    if (this.exchangeReceipts.has(requestId)) {
      return Promise.resolve({ ...this.exchangeReceipts.get(requestId),
        paid: projectPaidAssets(this.assets), duplicate: true });
    }
    if (this.exchangeFlights.has(requestId)) {
      return this.exchangeFlights.get(requestId).then(result => ({ ...result, duplicate: result.ok === true }));
    }
    // Serialize different requests as well: two UI clicks must not consume two cards concurrently.
    if (this.exchangeFlights.size || (this.exchangeUncertain.size && !this.exchangeUncertain.has(requestId))) {
      return Promise.resolve({ ok: false, pending: true, message: '请先用原凭据编号确认上次归魂护符消耗' });
    }
    const promise = Promise.resolve().then(() => this.performExchange(requestId));
    this.exchangeFlights.set(requestId, promise);
    return promise;
  }

  async performExchange(requestId) {
    try {
      if (this.destroyed) return { ok: false, pending: false, requestId, unavailable: true };
      const assets = await this.sdk.ExchangeAsync(INSURANCE_RECIPE, requestId);
      if (this.destroyed) return { ok: false, pending: true, requestId, unavailable: true };
      // Success means the server atomically committed this request; never locally decrement.
      if (!Number.isSafeInteger(assets?.revision) || !Array.isArray(assets?.items)) {
        throw new Error('EXCHANGE_RECEIPT_UNAVAILABLE');
      }
      this.acceptAssets(assets);
      const receipt = { ok: true, pending: false, requestId, operationId: requestId,
        revision: assets.revision, paid: projectPaidAssets(this.assets), duplicate: false };
      this.exchangeUncertain.delete(requestId);
      this.exchangeReceipts.set(requestId, receipt);
      this.message = '归魂护符已由圣所核验消耗；玩法效果按凭据去重';
      this.emit();
      return receipt;
    } catch {
      if (!this.destroyed) this.exchangeUncertain.add(requestId);
      this.message = '归魂护符消耗未确认，请用原凭据编号重试查询，不要再次消耗';
      this.emit();
      return { ok: false, pending: true, requestId, operationId: requestId, message: this.message };
    } finally {
      this.exchangeFlights.delete(requestId);
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.ready = false;
    try { this.sdk.Disconnect(); } catch { /* Still release app observers on teardown. */ }
    this.onChange = () => {};
  }
}
