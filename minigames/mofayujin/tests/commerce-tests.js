// Pure exported test suite. Importing it performs no tests, SDK calls, payments or network I/O.
// Run explicitly with await runCommerceTests(). SDK doubles exist only in this test module.
import { Commerce, projectPaidAssets, purchaseOutcome, orderLabel } from '../src/app/commerce.js';
import { PlatformServices } from '../src/app/platformServices.js';
import { TrustedClock, dayUTC, dailySeed } from '../src/app/trustedClock.js';

const assert = (value, message) => { if (!value) throw new Error(message); };
const eq = (actual, expected, message) => assert(JSON.stringify(actual) === JSON.stringify(expected), message);
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
const assets = (revision, n = 1) => ({ revision, items: [{ kind: 'item', key: 'insurance_card', amount: n }] });
const order = (extra = {}) => ({ cpOrderId: 'order-1', productCode: 'insurance_card', productName: '服务器商品名',
  productPrice: 123, status: 'pending', paymentStarted: false, canStartPayment: true, createdAt: 20, ...extra });
const sdkDouble = (extra = {}) => ({
  StartAsync: async () => {},
  GetCatalogAsync: async () => ({ items: [{ kind: 'sku', code: 'insurance_card', name: '服务器商品名', price: 123, version: 7 }] }),
  GetAssetsAsync: async () => assets(0),
  GetOrdersAsync: async () => ({ items: [] }),
  Disconnect: () => {},
  ...extra,
});
const fixtureClock = ({ header = 'Wed, 16 Dec 2026 12:00:00 GMT', fail = false } = {}) => {
  let tick = 100;
  let calls = 0;
  const listeners = new Map();
  const doc = { visibilityState: 'visible', addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name) };
  const clock = new TrustedClock({
    url: 'https://game.example/src/runtime/project-meta.json', origin: 'https://game.example',
    documentRef: doc, windowRef: null, performanceRef: { now: () => tick },
    fetchImpl: async (_url, options) => {
      calls += 1;
      assert(options.cache === 'no-store' && options.redirect === 'error', 'date must not use cached/cross-origin requests');
      if (fail) throw new Error('network');
      return { ok: true, headers: { get: name => name === 'Date' ? header : null },
        json: () => { throw new Error('must not read config body'); } };
    },
  });
  return { clock, doc, listeners, calls: () => calls, advance: ms => { tick += ms; } };
};

export const commerceTests = [
  ['paid projection uses server keys, seconds and capacity cap', async () => {
    const paid = projectPaidAssets({ items: [
      { kind: 'entitlement', key: 'ring_quality', amount: 8 },
      { kind: 'item', key: 'insurance_card', amount: 3 },
      { kind: 'entitlement', key: 'greenhouse_month', amount: 1, expiresAt: 1800000000 },
    ] });
    eq(paid, { capacityBonus: 2, insuranceCards: 3, monthlyUntil: 1800000000000 }, 'paid projection');
  }],
  ['startup reads real catalog without purchase or exchange', async () => {
    const c = new Commerce({ sdk: sdkDouble({ PurchaseAsync: () => { throw new Error('startup payment'); },
      ExchangeAsync: () => { throw new Error('startup consumption'); } }) });
    await c.start();
    const s = c.snapshot();
    assert(s.shopReady && s.shopItems[0].name === '服务器商品名' && s.shopItems[0].price === 123, 'catalog name/price not hard-coded');
    assert(s.paymentConfigReady === false && s.setupIssues.includes('IAP_CREDENTIALS_UNAVAILABLE'), 'formal payment gap retained');
    c.destroy();
  }],
  ['stale asset receipt cannot roll back newer revision', async () => {
    const c = new Commerce({ sdk: sdkDouble() });
    c.acceptAssets(assets(5, 3));
    c.acceptAssets(assets(4, 8));
    assert(c.snapshot().paid.insuranceCards === 3 && c.snapshot().assetRevision === 5, 'revision regression');
    c.destroy();
  }],
  ['native cancellation is not proof of non-payment', async () => {
    const result = purchaseOutcome({ order: order({ paymentStarted: true }), cancelled: true, pending: true });
    assert(!result.ok && result.cancelled && result.pending, 'native cancellation must preserve pending');
    const beforePay = purchaseOutcome({ order: order(), cancelled: true, pending: false, canResumePayment: true });
    assert(!beforePay.pending && beforePay.canResumePayment, 'sandbox pre-payment cancel must not lock purchase');
    const expired = purchaseOutcome({ order: order({ canStartPayment: false, paymentExpired: true }),
      cancelled: true, pending: false, canResumePayment: true });
    assert(expired.pending && !expired.canResumePayment, 'expired order cannot resume payment');
    assert(!purchaseOutcome({ order: order(), delivered: false, paymentResult: 0 }).ok, 'bridge success is not delivery');
  }],
  ['delivered result wins over older cancellation flags', async () => {
    const result = purchaseOutcome({ delivered: true, cancelled: true, order: order({ status: 'delivered' }) });
    assert(result.ok && !result.cancelled && !result.pending, 'delivery priority');
  }],
  ['rapid purchase calls share one SDK request and never request newPurchase', async () => {
    const d = deferred();
    let calls = 0;
    const c = new Commerce({ sdk: sdkDouble({ PurchaseAsync: (code, args) => {
      calls += 1; assert(code === 'insurance_card' && args === undefined, 'do not bypass SDK intent confirmation');
      return d.promise;
    } }) });
    await c.start();
    const a = c.purchase('insurance_card');
    const b = c.purchase('insurance_card');
    await Promise.resolve();
    assert(calls === 1, 'duplicate payment');
    d.resolve({ delivered: false, cancelled: true, pending: false, canResumePayment: true, order: order() });
    await Promise.all([a, b]);
    assert(!c.snapshot().busy, 'cancel must clear transient busy');
    c.destroy();
  }],
  ['synchronous SDK exception clears purchase busy and preserves order', async () => {
    const c = new Commerce({ sdk: sdkDouble({ PurchaseAsync: () => {
      const error = new Error('private payload'); error.orderId = 'order-1'; throw error;
    } }) });
    await c.start();
    const result = await c.purchase('insurance_card');
    assert(result.pending && result.orderId === 'order-1' && !c.snapshot().busy, 'pending order lost');
    assert(!JSON.stringify(c.snapshot()).includes('private payload'), 'raw exception leak');
    c.destroy();
  }],
  ['recovery only queries the original order once', async () => {
    let calls = 0;
    const c = new Commerce({ sdk: sdkDouble({ RecoverPurchaseAsync: async (id, options) => {
      calls += 1; assert(id === 'order-1' && options.waitForDelivery === false, 'recovery options');
      return { order: order({ status: 'delivered' }), delivered: true, assets: assets(2, 4) };
    }, PurchaseAsync: () => { throw new Error('recovery must not pay'); } }) });
    const result = await c.recover('order-1');
    assert(result.ok && calls === 1 && c.snapshot().paid.insuranceCards === 4, 'recovery uses server assets');
    c.destroy();
  }],
  ['delivered order plus asset read failure remains delivered', async () => {
    const c = new Commerce({ sdk: sdkDouble({ GetAssetsAsync: async () => { throw new Error('unavailable'); } }) });
    const result = await c.applyPurchaseResult({ order: order({ status: 'delivered' }), delivered: true });
    assert(result.ok && !result.pending && result.assetsPending, 'refresh error misreported as payment failure');
    c.destroy();
  }],
  ['concurrent insurance retry has one commit and one primary receipt', async () => {
    const d = deferred();
    let calls = 0;
    const c = new Commerce({ sdk: sdkDouble({ ExchangeAsync: (code, id) => {
      calls += 1; assert(code === 'consume_insurance' && id === 'run-1:insurance', 'server recipe only'); return d.promise;
    } }) });
    c.acceptAssets(assets(1, 2));
    const a = c.consumeInsurance('run-1:insurance');
    const b = c.consumeInsurance('run-1:insurance');
    await Promise.resolve();
    assert(c.snapshot().paid.insuranceCards === 2 && calls === 1, 'no optimistic local decrement');
    d.resolve(assets(2, 1));
    const [first, repeated] = await Promise.all([a, b]);
    assert(first.ok && !first.duplicate && repeated.ok && repeated.duplicate, 'effect must be deduplicatable');
    assert((await c.consumeInsurance('run-1:insurance')).duplicate && calls === 1, 'receipt replay');
    c.destroy();
  }],
  ['uncertain consumption requires original request ID', async () => {
    let calls = 0;
    const c = new Commerce({ sdk: sdkDouble({ ExchangeAsync: async () => { calls += 1; throw new Error('lost reply'); } }) });
    assert((await c.consumeInsurance('consume-1')).pending, 'uncertainty retained');
    assert((await c.consumeInsurance('consume-2')).pending && calls === 1, 'new ID must not double spend');
    await c.consumeInsurance('consume-1');
    assert(calls === 2, 'original request can be reconciled by idempotent retry');
    c.destroy();
  }],
  ['UI observer exceptions cannot change delivered commerce result', async () => {
    const c = new Commerce({ sdk: sdkDouble(), onChange: () => { throw new Error('UI'); } });
    const result = await c.applyPurchaseResult({ order: order({ status: 'delivered' }), delivered: true, assets: assets(1) });
    assert(result.ok, 'observer changed payment outcome');
    c.destroy();
  }],
  ['order labels distinguish unpaid review and paid', async () => {
    assert(orderLabel(order({ status: 'review' })).includes('核验'), 'review label');
    assert(orderLabel(order({ status: 'unpaid' })).includes('有效期'), 'unpaid label');
    assert(orderLabel(order({ confirmationStatus: 'paid' })).includes('到账处理中'), 'paid label');
    assert(orderLabel(order()).includes('继续购买'), 'prepayment label');
  }],
  ['ad SDK terminal result status4 only and duplicate IDs only reward once', async () => {
    const pauses = [];
    const p = new PlatformServices({ onPause: value => pauses.push(value) });
    let calls = 0;
    const d = deferred();
    p.ad = { showRewardVideoAd: options => { calls += 1; assert(options.timeoutMs >= 120000, 'premature timeout'); return d.promise; } };
    p.adReady = true;
    const first = p.showAd('revive', 'ad-1');
    const second = p.showAd('revive', 'ad-1');
    await Promise.resolve();
    d.resolve({ success: true, status: 4, mocked: false });
    const [a, b] = await Promise.all([first, second]);
    assert(a.ok && !a.duplicate && b.duplicate && calls === 1, 'ad duplicate');
    eq(pauses, [true, false], 'ad pause release');
    p.ad = { showRewardVideoAd: async () => ({ success: true, status: 0 }) };
    assert(!(await p.showAd('revive', 'ad-2')).ok, 'shown status cannot reward');
    p.ad = { showRewardVideoAd: async () => ({ success: true, status: 3 }) };
    assert(!(await p.showAd('revive', 'ad-3')).ok, 'clicked status cannot reward');
    p.destroy();
  }],
  ['orthogonal service pause reasons do not resume each other', async () => {
    const pauses = [];
    const p = new PlatformServices({ onPause: value => pauses.push(value) });
    const a = p.pause('ad');
    const b = p.pause('purchase');
    a(); eq(pauses, [true], 'another service reason still active');
    b(); eq(pauses, [true, false], 'all service reasons released');
    b(); eq(pauses, [true, false], 'idempotent pause release');
    p.destroy();
  }],
  ['destroy before queued workers prevents ad purchase recovery and exchange SDK calls', async () => {
    let sdkCalls = 0;
    const c = new Commerce({ sdk: sdkDouble({
      PurchaseAsync: async () => { sdkCalls += 1; },
      RecoverPurchaseAsync: async () => { sdkCalls += 1; },
      ExchangeAsync: async () => { sdkCalls += 1; },
    }) });
    c.ready = true;
    c.items = [{ code: 'insurance_card' }];
    const buy = c.purchase('insurance_card');
    const recover = c.recover('order-1');
    const consume = c.consumeInsurance('consume-1');
    c.destroy();
    const results = await Promise.all([buy, recover, consume]);
    assert(sdkCalls === 0 && results.every(x => !x.ok), 'destroyed queued commerce must not call SDK');
    assert(c.purchaseFlight === null && c.recoverFlights.size === 0 && c.exchangeFlights.size === 0 && !c.busy, 'destroyed worker cleanup');
    const pauses = [];
    const p = new PlatformServices({ onPause: value => pauses.push(value) });
    p.adReady = true;
    p.ad = { showRewardVideoAd: async () => { sdkCalls += 1; } };
    const ad = p.showAd('rescue', 'ad-destroyed');
    p.destroy();
    assert(!(await ad).ok && sdkCalls === 0 && pauses.length === 0, 'queued ad must not pause or call SDK after destroy');
    assert(!p.adBusy && p.adFlights.size === 0, 'destroyed ad cleanup');
  }],
  ['destroy from onPause callback cannot open ad SDK', async () => {
    let calls = 0;
    let p;
    p = new PlatformServices({ onPause: paused => { if (paused) p.destroy(); } });
    p.adReady = true;
    p.ad = { showRewardVideoAd: async () => { calls += 1; } };
    const result = await p.showAd('rescue', 'pause-destroyed');
    assert(!result.ok && calls === 0 && !p.adBusy && p.adFlights.size === 0, 'pause observer teardown must prevent SDK call');
  }],
  ['HTTP Date clock uses monotonic elapsed and never parses config body', async () => {
    const f = fixtureClock();
    try {
      const start = await f.clock.time();
      assert(start.available && start.day === '2026-12-16', 'server date sample');
      f.advance(2500);
      assert((await f.clock.time()).now === start.now + 2500 && f.calls() === 1, 'monotonic foreground session');
      eq(dayUTC(Date.parse('2026-12-16T00:00:00Z')), '2026-12-16', 'UTC boundary');
      assert(dailySeed('2026-12-16') === dailySeed('2026-12-16') && dailySeed('2026-12-17') !== dailySeed('2026-12-16'), 'fixed day seed');
    } finally { f.clock.destroy(); }
  }],
  ['foreground explicit sync reuses anchor instead of rewinding coarse Date', async () => {
    const f = fixtureClock();
    try {
      const first = await f.clock.time();
      f.advance(5000);
      const next = await f.clock.sync();
      assert(next.now === first.now + 5000 && f.calls() === 1, 'resampling must not rewind');
    } finally { f.clock.destroy(); }
  }],
  ['missing HTTP Date fails closed with no local date fallback', async () => {
    const f = fixtureClock({ header: null });
    try { eq(await f.clock.time(), { now: null, day: null, seed: null, available: false }, 'missing Date'); }
    finally { f.clock.destroy(); }
  }],
  ['backgrounding invalidates trusted clock until a new sample', async () => {
    const f = fixtureClock();
    try {
      await f.clock.time();
      f.doc.visibilityState = 'hidden'; f.listeners.get('visibilitychange')();
      f.advance(600000);
      assert(!(await f.clock.time()).available && f.calls() === 1, 'background not trusted');
      f.doc.visibilityState = 'visible';
      assert((await f.clock.time()).available && f.calls() === 2, 'foreground needs resample');
    } finally { f.clock.destroy(); }
  }],
];

export async function runCommerceTests() {
  const results = [];
  for (const [name, test] of commerceTests) {
    try { await test(); results.push({ name, ok: true }); }
    catch (error) { results.push({ name, ok: false, error: error.message }); }
  }
  return { ok: results.every(x => x.ok), total: results.length, results };
}
