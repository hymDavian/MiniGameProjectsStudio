import { Commerce, PAYMENT_SETUP } from './commerce.js';
import { TrustedClock } from './trustedClock.js';

const emptyPaid = () => ({ capacityBonus: 0, insuranceCards: 0, monthlyUntil: null });
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(value);

/**
 * Platform boundary only; no game/UI/profile ownership and no local paid-asset persistence.
 * Caller contract:
 * - call start() on startup; it NEVER shows an ad or starts a purchase;
 * - showAd() ONLY from an explicit player click labelled “广告 + 奖励”; caller owns daily/run limits;
 * - purchase() ONLY after showing the CURRENT catalog name/price and player confirmation;
 * - caller MUST durably record an insurance logical requestId in ordinary run metadata BEFORE
 *   calling consumeInsurance; after reload resume that SAME ID, never invent a replacement ID;
 * - use requestId/operationId + duplicate and a caller effect ledger to apply gameplay once.
 *   Server exchange replay protects inventory, but cannot atomically commit a local revive;
 * - onPause represents ONLY this service's pause reason. Compose it with visibility/menu reasons;
 * - daily/idle require trustedTime().available. monthlyUntil and trusted now are milliseconds.
 * SDK owns all preview mock dialogs. No business mock, SDK edits or release bypass exists here.
 */
export class PlatformServices {
  constructor({ onChange = () => {}, onPause = () => {} } = {}) {
    this.onChange = onChange;
    this.onPause = onPause;
    this.destroyed = false;
    this.started = false;
    this.startFlight = null;
    this.commerce = null;
    this.ad = null;
    this.adReady = false;
    // Only the platform's explicit fast profile denotes preview, never host detection.
    this.preview = globalThis.window?.__PM_BUILD_PROFILE__ === 'fast';
    this.message = '';
    this.pauseReasons = new Set();
    this.pauseSequence = 0;
    this.adFlights = new Map();
    this.adReceipts = new Map();
    this.adBusy = false;
    this.clock = new TrustedClock({ onChange: () => this.emit() });
  }

  snapshot() {
    const commerce = this.commerce?.snapshot() || {
      shopReady: false, shopItems: [], paid: emptyPaid(), pendingOrders: [],
      assetsAvailable: false, assetRevision: -1, busy: false, ...PAYMENT_SETUP,
      setupIssues: [...PAYMENT_SETUP.setupIssues],
    };
    const trusted = this.clock.snapshot();
    return {
      ...commerce,
      adReady: this.adReady && !this.destroyed,
      shopReady: commerce.shopReady && !this.destroyed,
      shopLabel: this.preview ? '预览商店' : '商店',
      environment: this.preview ? 'sandbox' : 'runtime',
      formalPaymentLabel: '正式购置待关联',
      adBusy: this.adBusy,
      commerceBusy: commerce.busy,
      paused: this.pauseReasons.size > 0,
      trusted,
      dailyAvailable: trusted.available,
      idleAvailable: trusted.available,
      message: this.message || commerce.message || (!trusted.available ? '营地历书暂不可用，每日裂隙与离塔产出暂不可用，普通远行可玩' : ''),
    };
  }

  emit() {
    if (this.destroyed) return;
    try { this.onChange(this.snapshot()); } catch { /* UI errors cannot change commerce outcomes. */ }
  }

  pause(reason) {
    const key = reason + ':' + (++this.pauseSequence);
    const wasPaused = this.pauseReasons.size > 0;
    this.pauseReasons.add(key);
    if (!wasPaused) {
      try { this.onPause(true); } catch { /* Independent from the SDK lifecycle. */ }
    }
    this.emit();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (this.pauseReasons.delete(key) && this.pauseReasons.size === 0) {
        try { this.onPause(false); } catch { /* Do not alter SDK result. */ }
      }
      this.emit();
    };
  }

  start() {
    if (this.destroyed || (this.started && this.adReady && this.commerce?.ready)) return Promise.resolve(this.snapshot());
    if (this.startFlight) return this.startFlight;
    this.startFlight = Promise.resolve().then(() => this.initialize());
    return this.startFlight;
  }

  async initialize() {
    if (this.destroyed) {
      this.startFlight = null;
      return this.snapshot();
    }
    // Lazy managed-entry imports: SDK/config load failures cannot crash the base game import.
    const initializeAd = async () => {
      if (this.adReady) return;
      try {
        const sdk = await import('../services/RewardAdService.js');
        if (this.destroyed) return;
        this.ad = sdk.rewardAd;
        this.preview = sdk.isPreviewBuild() === true;
        this.adReady = this.preview || await this.ad.isAdSupported();
      } catch {
        this.adReady = false;
      }
    };
    const initializeShop = async () => {
      if (this.commerce?.ready) return;
      try {
        if (!this.commerce) {
          const sdk = await import('../services/IapDeliveryService.js');
          if (this.destroyed) return;
          this.commerce = new Commerce({ sdk: sdk.getIapDeliveryService(), onChange: () => this.emit() });
        }
        await this.commerce.start();
        this.message = '';
      } catch {
        this.message = '商店暂不可用，普通远行不受影响；正式购置待关联';
      }
    };
    try {
      await Promise.all([initializeAd(), initializeShop(), this.clock.time()]);
      if (!this.destroyed) this.started = true;
      this.emit();
      return this.snapshot();
    } finally {
      this.startFlight = null;
    }
  }

  showAd(scene, requestId) {
    if (this.destroyed || !validId(requestId) || typeof scene !== 'string' || !scene.trim() || scene.length > 128) {
      return Promise.resolve({ ok: false, requestId, reason: 'invalid_request', message: '幻象请求无效' });
    }
    const previous = this.adReceipts.get(requestId);
    if (previous) return Promise.resolve({ ...previous, duplicate: true });
    const flight = this.adFlights.get(requestId);
    if (flight) return flight.then(result => ({ ...result, duplicate: true }));
    if (this.adBusy) return Promise.resolve({ ok: false, requestId, reason: 'busy', message: '幻象正在显现' });
    // No automatic start/show/retry. The explicit caller click is the only ad trigger.
    if (!this.ad || !this.adReady) {
      return Promise.resolve({ ok: false, requestId, reason: 'unavailable', message: '显影法阵暂不可用，普通远行不受影响' });
    }
    this.adBusy = true;
    const promise = Promise.resolve().then(() => this.performAd(scene, requestId));
    this.adFlights.set(requestId, promise);
    return promise;
  }

  async performAd(scene, requestId) {
    if (this.destroyed) {
      this.adBusy = false;
      this.adFlights.delete(requestId);
      return { ok: false, requestId, scene, reason: 'destroyed', unavailable: true };
    }
    const release = this.pause('ad');
    let outcome;
    try {
      if (this.destroyed) return { ok: false, requestId, scene, reason: 'destroyed', unavailable: true };
      // Let the SDK wait through SHOWN/CLICKED; no shorter Promise.race or local timer.
      const result = await this.ad.showRewardVideoAd({ timeoutMs: 120000 });
      const ok = !this.destroyed && result?.success === true && result?.status === 4;
      outcome = { ok, requestId, scene, duplicate: false, mocked: result?.mocked === true,
        reason: ok ? 'rewarded' : this.destroyed ? 'destroyed' : result?.reason || 'failed',
        message: ok ? '幻象已显现' : '幻象未显现，不发放奖励，也不扣除资源' };
    } catch {
      outcome = { ok: false, requestId, scene, duplicate: false, reason: 'exception',
        message: '显影法阵暂不可用，普通远行不受影响' };
    } finally {
      this.adBusy = false;
      release();
      this.adFlights.delete(requestId);
    }
    this.adReceipts.set(requestId, outcome);
    this.message = outcome.message;
    this.emit();
    return outcome;
  }

  async purchase(code) {
    if (this.destroyed || !this.commerce) return { ok: false, pending: false, unavailable: true, message: '商店暂不可用' };
    const release = this.pause('purchase');
    this.message = '';
    try { return await this.commerce.purchase(code); }
    finally { release(); }
  }

  async recover(orderId) {
    if (this.destroyed || !this.commerce) return { ok: false, pending: true, orderId, unavailable: true };
    this.message = '';
    return this.commerce.recover(orderId);
  }

  async refreshAssets() {
    if (this.destroyed || !this.commerce) return { ok: false, unavailable: true };
    this.message = '';
    return this.commerce.refreshAssets();
  }

  async consumeInsurance(requestId) {
    if (this.destroyed || !this.commerce) return { ok: false, pending: false, requestId, unavailable: true };
    this.message = '';
    return this.commerce.consumeInsurance(requestId);
  }

  async trustedTime() { return this.clock.time(); }

  async getShareInfo() {
    const time = await this.trustedTime();
    // Public seed only. No account, UID, session, order, config URL or automatic publishing/QR.
    return time.available ? { available: true, day: time.day, seed: time.seed, text: String(time.seed) } :
      { available: false, day: null, seed: null, text: '' };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.adReady = false;
    this.clock.destroy();
    this.commerce?.destroy();
    if (this.pauseReasons.size) {
      this.pauseReasons.clear();
      try { this.onPause(false); } catch { /* Unmount cleanup only. */ }
    }
    this.onChange = () => {};
    this.onPause = () => {};
  }
}
