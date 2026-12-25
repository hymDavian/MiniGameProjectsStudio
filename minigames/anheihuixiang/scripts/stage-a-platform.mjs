/**
 * 阶段 A：node scripts/stage-a-platform.mjs [--strict]
 * 仅运行本机 JS；不启动页面、不加载 233 SDK。每个渠道独立线程，避免模块缓存串场。
 * 断言失败始终非零；已知边界另列 FINDING，--strict 下也要求这些边界通过。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as tick } from 'node:timers/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const channels = ['missing', '233', 'taptap', 'hupu'];
if (isMainThread) {
    let total = 0;
    let findings = 0;
    for (const channel of channels) {
        const worker = new Worker(new URL(import.meta.url), { workerData: channel, env: {} });
        await new Promise((resolve, reject) => {
            let reported = false;
            worker.on('message', (report) => {
                reported = true;
                total += report.passed;
                findings += report.findings;
            });
            worker.once('error', reject);
            worker.once('exit', (code) => {
                if (code || !reported) reject(new Error(`${channel}: 测试未完成，退出码 ${code}`));
                else resolve();
            });
        });
    }
    console.log(`离线：${total} 组断言通过，${findings} 项待修复；真机/服务端未测。`);
    if (findings && process.argv.includes('--strict')) process.exitCode = 1;
} else {
    await run(workerData);
}

function deferred() {
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    return { promise, resolve };
}

async function run(channel) {
    let passed = 0;
    let findings = 0;
    function pass(name) {
        passed++;
        console.log(`[${channel}] PASS ${name}`);
    }
    function probe(id, condition, label) {
        if (condition) pass(`${id} ${label}`);
        else {
            findings++;
            console.log(`[${channel}] FINDING ${id} 未满足：${label}`);
        }
    }

    // 只有内存存储；不给宿主、文件系统、网络或页面脚本加载入口。
    const data = new Map();
    let rejectKey = '';
    const prefix = 'pm:offline:';
    const slotsKey = prefix + 'darkEchoProfiles';
    const read = (key) => JSON.parse(data.get(prefix + key) ?? 'null');
    const storage = {
        get length() { return data.size; },
        key: (index) => [...data.keys()][index] ?? null,
        getItem: (key) => data.get(key) ?? null,
        setItem(key, value) {
            if (key === rejectKey) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
            data.set(key, String(value));
        },
        removeItem: (key) => data.delete(key),
    };
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
    const config = JSON.parse(readFileSync(new URL('../src/config/game.json', import.meta.url), 'utf8'));
    globalThis.window = {
        __PROJECT_ID__: 'offline',
        __PM_PROJECT_CONFIGS__: { 'src/config/game.json': config },
        __PM_PLATFORM__: ['hupu', 'taptap'].includes(channel) ? channel : '',
        localStorage: storage,
    };
    const unexpected = [];
    globalThis.document = { baseURI: 'https://offline.invalid/' };
    globalThis.fetch = async (url) => {
        if (String(url) !== 'https://offline.invalid/iap-runtime.json') unexpected.push('fetch');
        return { ok: false }; // 不读实际支付配置
    };
    globalThis.WebSocket = globalThis.XMLHttpRequest = undefined;
    // 以精确的延迟触发超时并排空微任务，不实际等 8 / 120 秒。
    const timers = new Map();
    let serial = 0;
    globalThis.setTimeout = (fn, ms) => {
        timers.set(++serial, { fn, ms });
        return serial;
    };
    globalThis.clearTimeout = (id) => timers.delete(id);
    async function fire(ms) {
        const entry = [...timers].find(([, timer]) => timer.ms === ms);
        assert.ok(entry, `缺少 ${ms} ms 计时器`);
        timers.delete(entry[0]);
        entry[1].fn();
        await tick();
    }

    const ad = { isSdkLoaded: () => true, isAdSupported: () => true };
    const asset = { StartAsync: async () => ({ uid: 'fixture' }) };
    const iap = {};
    if (channel === '233') {
        window.__PM_SDK_REQUIRE__ = () => ({
            rewardAd: ad, AssetService: { Instance: asset }, getIapDeliveryService: () => iap,
        });
    } else if (channel === 'taptap') {
        (await import('../channels/taptap/adapter/sdk-runtime.js')).installSdkRuntime();
        (await import('../channels/taptap/adapter/cloud-save.js')).installTapCloudBridge();
    } else if (channel === 'hupu') {
        (await import('../channels/hupu/game/adapter/sdk-runtime.js')).installSdkRuntime();
    }

    const { WorldSystem, createInitialWorld } = await import('../src/game/world.js');
    const { GameUI } = await import('../src/game/ui.js');
    const { createProfile, sanitizeProfile, markMilestoneClaimed, hasMilestoneClaim } = await import('../src/game/player.js');
    const payments = await import('../src/game/payments.js');
    const ads = await import('../src/game/adRewards.js');
    const cloud = await import('../src/services/CloudSaveService.js');
    function setup() {
        const sys = new WorldSystem();
        sys.world = createInitialWorld();
        const events = [];
        sys.events = { emit: (name, payload) => events.push({ name, payload }) };
        sys.store = { get: () => sys.world, mutate: (fn) => fn(sys.world) };
        sys.state = { is: (name) => name === 'menu' };
        const ui = new GameUI({ world: sys, store: sys.store, events: sys.events });
        ui.renderConfirm = () => {};
        const nodes = {};
        ui.el = { querySelector: (sel) => nodes[sel] ??= { style: {} } };
        function status() {
            ui.renderCloudStatus();
            return nodes['#de-cloud-status'].textContent;
        }
        return {
            sys, ui, events, nodes, status,
            shop: () => ui.campEmberHTML(sys.world),
            paid: sys.world.ui.paid, video: sys.world.ui.ads,
            balance: () => payments.walletAmount(sys.world.ui.paid.wallet, 'currency', 'ember'),
        };
    }
    const { sys, ui, events, nodes, status, shop, paid, video, balance } = setup();
    const adDisabled = /data-action="watchRewardAd"[^>]*disabled/;
    const purchase = /data-action="buyPaid"/;
    const confirmed = { success: true, status: 4 };
    const wallet = (amount) => ({ revision: 1, items: [{ kind: 'currency', key: 'ember', amount }] });
    const error = (message) => () => { throw new Error(message); };
    const run = { missing, '233': leyuan, taptap, hupu };
    await run[channel]();
    assert.deepEqual(unexpected, [], '有意外网络请求（已拦截）');
    parentPort.postMessage({ passed, findings });

    async function missing() {
        await Promise.all([sys.initPayments(), sys.initAds()]);
        assert.ok(!paid.ready && paid.error && !video.supported && video.error);
        assert.doesNotMatch(shop(), purchase);
        assert.match(shop(), adDisabled);
        assert.match(shop(), /重试连接/);
        assert.equal((await payments.buyProduct('fixture')).ok, false);
        assert.equal((await ads.watchAdAndClaimEmber()).ok, false);
        pass('无运行时仍可导入，购买/广告不可用且可重试');
        assert.equal(status(), '');
        for (const id of ['login', 'upload']) assert.equal(nodes[`#de-cloud-${id}-btn`].style.display, 'none');
        assert.equal((await sys.loginCloud()).ok, false);
        assert.equal((await cloud.cloudLoadProfile('fixture')).reason, 'sdk_missing');
        assert.equal((await cloud.cloudSaveProfile('fixture', '{}')).reason, 'sdk_missing');
        sys.world.profile = createProfile('druid');
        assert.ok(sys.persistNow(true).ok);
        const restored = setup().sys;
        await restored.loadSavedProfile();
        assert.equal(restored.savedProfile.classId, 'druid');
        pass('无云桥隐藏入口，真实本地写入与重读');
        const profile = createProfile('druid');
        markMilestoneClaimed(profile, 15);
        assert.ok(hasMilestoneClaim(profile, 15));
        probe('S1', hasMilestoneClaim(sanitizeProfile(JSON.parse(JSON.stringify(profile))), 15),
            '已领取的 d15 里程碑重读后仍去重');
    }

    async function leyuan() {
        const sku = { kind: 'sku', code: 'fixture', name: '离线样品', price: 12, rewards: wallet(12).items };
        const order = { cpOrderId: 'example', productCode: sku.code, paymentStarted: true, status: 'pending' };
        const delivered = { delivered: true, assets: wallet(17), order: { ...order, status: 'delivered' } };
        const buys = [];
        const queries = [];
        let buy;
        let recover;
        let starts = 0;
        let reads = 0;
        Object.assign(iap, {
            StartAsync: async () => { starts++; },
            GetCatalogAsync: async () => ({ items: [sku, { ...sku, code: 'disabled', enabled: false }] }),
            GetAssetsAsync: async () => { reads++; return wallet(5); },
            GetOrdersAsync: async () => ({ items: [] }),
            PurchaseAsync(code) { buys.push(code); return buy(); },
            RecoverPurchaseAsync(id) { queries.push(id); return recover(); },
        });
        await Promise.all([sys.initPayments(), sys.initPayments()]);
        assert.ok(paid.ready && starts === 1 && balance() === 5);
        assert.match(shop(), purchase);
        assert.doesNotMatch(shop(), /data-code="disabled"/);
        await sys.buyPaid('disabled');
        ui.runAction({ dataset: { action: 'buyPaid', code: sku.code } });
        assert.match(ui.local.confirm.message, /离线样品.*数量：1.*12派对币/);
        ui.runAction({ dataset: { action: 'confirmNo' } });
        assert.equal(ui.local.confirm, null);
        assert.equal(buys.length, 0);
        assert.ok(!events.some((e) => e.name === 'game:buyPaid'));
        pass('启动去重、下架拒购、二次确认取消不触发支付');
        const payment = deferred();
        buy = () => payment.promise;
        const first = sys.buyPaid(sku.code);
        assert.ok(paid.busy);
        assert.match(shop(), /data-action="buyPaid"[^>]*disabled/);
        await sys.buyPaid(sku.code);
        payment.resolve(delivered);
        payment.resolve({ ...delivered, assets: wallet(29) });
        await first;
        assert.deepEqual(buys, [sku.code]);
        assert.equal(balance(), 17);
        assert.equal(events.filter((e) => e.name === 'game.bought').length, 1);
        assert.equal(read('localEmberWallet'), null);
        pass('连点及重复结算只处理一次，以返回的资产快照为准');

        for (const [label, fields, expected] of [
            ['支付前取消', { cancelled: true, order: { ...order, paymentStarted: false } }, 'cancelled'],
            ['关闭支付界面', { cancelled: true, paymentResult: 10 }, 'cancelled'],
            ['支付失败', { paymentResult: 8 }, 'error'],
            ['支付超时', { paymentResult: 9 }, 'pending'],
            ['支付确认但未发货', { paymentResult: 0 }, 'pending'],
            ['待核验', { order: { ...order, status: 'review' } }, 'pending'],
            ['发货异常', { deliveryError: 'timeout' }, 'error'],
            ['支付组件异常', { paymentError: 'unsupported' }, 'error'],
        ]) {
            await sys.initPayments(true);
            buy = () => ({ order, delivered: false, ...fields });
            await sys.buyPaid(sku.code);
            assert.equal(paid.last.status, expected);
            assert.equal(balance(), 5);
            assert.equal(paid.pendingOrder, fields.order?.paymentStarted === false ? null : order.cpOrderId);
            assert.ok(paid.last.message && !paid.busy);
            pass(`${label}：无本地加币，原单入口符合支付阶段`);
        }
        await sys.initPayments(true);
        buy = () => { throw Object.assign(new Error('timeout'), { orderId: 'original' }); };
        await sys.buyPaid(sku.code);
        assert.equal(paid.pendingOrder, 'original');
        assert.match(shop(), /data-action="recoverPaid"/);
        const count = buys.length;
        recover = error('network');
        await sys.recoverPaid();
        assert.equal(paid.pendingOrder, 'original');
        assert.equal(paid.last.status, 'error');
        recover = () => ({ order: { ...order, cpOrderId: 'original' }, delivered: false });
        await sys.recoverPaid();
        assert.equal(paid.last.status, 'pending');
        assert.equal(balance(), 5);
        recover = () => ({ ...delivered, order: { ...delivered.order, cpOrderId: 'original' } });
        await Promise.all([sys.recoverPaid(), sys.recoverPaid()]);
        assert.deepEqual(queries, ['original', 'original', 'original']);
        assert.equal(paid.pendingOrder, null);
        assert.equal(balance(), 17);
        assert.equal(buys.length, count);
        await payments.recoverPurchase('original');
        assert.equal(payments.walletAmount(payments.paymentState().wallet, 'currency', 'ember'), 17);
        pass('抛错保留原单，查询失败→待确认→到账，重查不下单、不叠加');
        iap.GetOrdersAsync = async () => ({ items: [
            { ...order, createdAt: 2 }, { ...delivered.order, createdAt: 3, cpOrderId: 'done' },
        ] });
        await sys.initPayments(true);
        assert.equal(paid.pendingOrder, 'example');
        assert.match(shop(), /查询原订单/);
        pass('重连从订单历史恢复待确认入口');
        buy = () => ({ order, delivered: false, pending: true });
        const before = buys.length;
        await sys.buyPaid(sku.code);
        probe('P1', buys.length === before, '原单待确认时业务层不再调用购买接口');
        const beforeRead = reads;
        recover = () => ({ delivered: true, order: delivered.order });
        await sys.recoverPaid();
        probe('P2', reads > beforeRead || /刷新/.test(paid.last.message),
            '发货结果缺少可选资产快照时刷新余额或标明待刷新');
        iap.GetOrdersAsync = error('timeout');
        await sys.initPayments(true);
        assert.ok(paid.ready && paid.error.includes('勿重复购买'));
        assert.match(shop(), /原订单状态未确认/);
        pass('订单历史读取失败有提示');
        const ids = [];
        iap.ExchangeAsync = (code, id) => {
            ids.push(id);
            if (ids.length === 1) throw new Error('timeout');
            return wallet(3);
        };
        assert.ok((await payments.exchangeProduct('fixture-exchange')).pending);
        assert.ok((await payments.exchangeProduct('fixture-exchange')).ok);
        assert.ok(ids[0] && ids[0] === ids[1]);
        pass('同一兑换超时后立即重试复用请求编号');
        iap.StartAsync = error('capability_unavailable');
        await sys.initPayments(true);
        assert.ok(!paid.ready && paid.error);
        assert.match(shop(), /data-action="buyPaid"[^>]*disabled/);
        assert.equal((await payments.buyProduct(sku.code)).ok, false);
        pass('重连不可用：旧目录禁购并显示失败');

        const claims = [];
        let play;
        let claim = () => ({ completed: true });
        asset.ClaimActivityAsync = (code, id) => { claims.push({ code, id }); return claim(code); };
        asset.GetAssetsAsync = () => wallet(35);
        ad.showRewardVideoAd = (options) => play(options);
        ad.isAdSupported = () => new Promise(() => {});
        const check = sys.initAds(true);
        await tick();
        await fire(8000);
        await check;
        assert.ok(!video.supported && video.error && !video.starting);
        assert.match(shop(), adDisabled);
        ad.isAdSupported = () => true;
        await sys.initAds(true);
        assert.ok(video.supported);
        ui.runAction({ dataset: { action: 'watchRewardAd' } });
        assert.match(ui.local.confirm.message, /关闭、跳过或播放失败不发放/);
        ui.runAction({ dataset: { action: 'confirmNo' } });
        assert.ok(!events.some((e) => e.name === 'game:watchAd'));
        assert.equal(claims.length, 0);
        pass('广告能力检测超时、禁用、重试与确认提示');
        sys.world.profile = createProfile('paladin');
        const { draft } = sys.openBlessingDraft();
        sys.selectBlessingDraft(draft.options[0].uid);
        const initial = [draft.adRerollsLeft, draft.adRerollsPerRunLeft, draft.drawSeq];
        for (const [reason, response] of [
            ['closed', { reason: 'closed' }], ['skipped', { reason: 'skipped' }],
            ['timeout', { reason: 'timeout' }], ['failed', { reason: 'failed' }],
            ['sdk_missing', { reason: 'sdk_missing' }], ['unsupported', { reason: 'unsupported' }],
            ['success=false', { success: false, status: 4 }], ['status!=4', { success: true, status: 1 }],
            ['抛异常', null],
        ]) {
            play = response ? () => response : error('network');
            await sys.watchRewardAd();
            assert.equal(video.last.status, ['closed', 'skipped'].includes(reason) ? 'cancelled' : 'error');
            assert.ok(video.last.message && !video.busy);
            if (['sdk_missing', 'unsupported'].includes(reason)) assert.match(shop(), adDisabled);
            assert.equal((await sys.rerollBlessingDraft('ad')).reason, 'ad_failed');
            assert.equal((await sys.extraBlessingDraft('ad')).reason, 'ad_failed');
            assert.deepEqual([draft.adRerollsLeft, draft.adRerollsPerRunLeft, draft.drawSeq], initial);
            assert.ok(!draft.busy && !draft.extraAdUsed && !draft.extras.length);
            assert.equal(claims.length, 0);
            assert.equal(read('adRewardDaily'), null);
            assert.equal(read('blessingAdDaily'), null);
            pass(`余烬、重随、额外祝福 ${reason} 均不发奖、不扣次数`);
        }
        let timeout;
        const pending = deferred();
        play = (options) => { timeout = options.timeoutMs; return pending.promise; };
        const watching = sys.watchRewardAd();
        await sys.watchRewardAd();
        assert.equal(timeout, 120000);
        assert.ok(video.busy && !claims.length);
        pending.resolve(confirmed);
        pending.resolve(confirmed);
        await watching;
        assert.deepEqual(claims.map((c) => c.code), ['ad_ember_01']);
        assert.equal(read('adRewardDaily').count, 1);
        assert.equal(balance(), 35);
        assert.equal(events.filter((e) => e.name === 'game.adreward').length, 1);
        pass('完播前零申领；双击与重复成功只申领一次');
        play = () => confirmed;
        assert.ok((await sys.rerollBlessingDraft('ad')).ok);
        assert.equal(draft.adRerollsLeft, initial[0] - 1);
        sys.selectBlessingDraft(draft.options[0].uid);
        assert.ok((await sys.extraBlessingDraft('ad')).ok);
        assert.equal((await sys.extraBlessingDraft('ad')).reason, 'ad_used');
        assert.equal(draft.extras.length, 1);
        assert.equal(read('blessingAdDaily').count, 2);
        assert.equal(read('adRewardDaily').count, 1);
        assert.equal(claims.length, 1);
        pass('重随与额外祝福独立计数，额外祝福不可重复领取');
        const remaining = ads.blessingAdState().limit - 2;
        for (let i = 0; i < remaining; i++) assert.ok((await ads.watchRewardAdOnly()).ok);
        assert.equal((await ads.watchRewardAdOnly()).limit, true);
        assert.equal(read('blessingAdDaily').count, ads.blessingAdState().limit);
        assert.equal(claims.length, 1);
        pass('祝福广告日限独立封顶');
        claim = (code) => {
            if (code === 'ad_ember_02') throw new Error('already claimed');
            throw Object.assign(new Error('timeout'), { outcomeUnknown: true });
        };
        let queried;
        asset.GetOperationAsync = (id) => { queried = id; return { completed: false }; };
        const unknown = await ads.watchAdAndClaimEmber();
        assert.ok(!unknown.ok && unknown.error.includes('待确认'));
        assert.equal(read('adRewardDaily').count, 2);
        assert.deepEqual(claims.slice(-2).map((c) => c.code), ['ad_ember_02', 'ad_ember_03']);
        assert.equal(queried, claims.at(-1).id);
        pass('跳过服务端已领档，未知结果按原请求查询，未确认不报成功');
        asset.GetOperationAsync = () => ({ completed: true, result: { completed: true } });
        asset.GetAssetsAsync = error('network');
        const received = await ads.watchAdAndClaimEmber();
        assert.ok(received.ok && received.warning && !received.wallet);
        assert.equal(received.count, 3);
        assert.equal(claims.length, 4);
        pass('原请求查到回执后余额刷新失败，提示刷新、不重发');
        claim = () => ({ completed: true });
        play = () => ({ success: 'false', status: 4 });
        const previous = claims.length;
        await ads.watchAdAndClaimEmber();
        probe('A1', claims.length === previous, '非布尔 success 不触发申领');
        play = () => confirmed;
        claim = error('already claimed');
        assert.ok((await ads.watchAdAndClaimEmber()).limit);
        const full = claims.length;
        assert.ok((await ads.watchAdAndClaimEmber()).limit);
        assert.equal(claims.length, full);
        assert.equal(read('adRewardDaily').count, 10);
        pass('活动全部已领，日限封顶后不再申领');
    }

    async function localChannel() {
        await sys.initPayments();
        await sys.initAds();
        assert.ok(paid.ready && !video.supported);
        assert.match(shop(), adDisabled);
        assert.doesNotMatch(shop(), purchase);
        assert.doesNotMatch(shop(), /data-action="recoverPaid"/);
        assert.equal((await payments.buyProduct('fixture')).ok, false);
        assert.equal((await payments.recoverPurchase('fixture')).ok, false);
        pass('本地渠道隐藏充值与订单，直接调用亦拒绝；无广告宿主时禁用');
    }

    async function hupu() {
        await localChannel();
        let response;
        window.ColorboxAI = { vatask: { completeRewardVideo: () => response() } };
        await sys.initAds(true);
        assert.ok(video.supported);
        const slow = deferred();
        response = () => slow.promise;
        const watching = sys.watchRewardAd();
        await tick();
        await fire(120000);
        await watching;
        slow.resolve({ code: 200, data: { rewarded: true } });
        await tick();
        assert.match(video.last.message, /超时/);
        assert.ok(!video.busy && balance() === 0);
        pass('虎扑真实超时分支，迟到完播不发奖');
        for (const reason of ['NOT_REWARDED', 'APP_REQUIRED', 'LOGIN_REQUIRED', 'UNAVAILABLE', 'TIMEOUT']) {
            response = () => ({ code: 200, data: { reason } });
            await sys.watchRewardAd();
            assert.equal(video.last.status, reason === 'NOT_REWARDED' ? 'cancelled' : 'error');
            assert.equal(balance(), 0);
            assert.equal(read('adRewardDaily'), null);
            pass(`虎扑 ${reason} 不发奖`);
        }
        response = () => ({ code: 500, data: { rewarded: true } });
        await sys.watchRewardAd();
        assert.equal(balance(), 0);
        response = () => ({ code: 200, data: { rewarded: true } });
        await sys.watchRewardAd();
        assert.equal(balance(), 30);
        assert.equal(read('localEmberWallet').items[0].amount, 30);
        assert.equal(read('adRewardDaily').count, 1);
        pass('虎扑须状态 200 且 rewarded=true 才发本地奖励');
        rejectKey = prefix + 'localEmberWallet';
        await sys.watchRewardAd();
        const displayed = balance();
        await sys.refreshPaidWallet();
        assert.equal(balance(), 30);
        probe('A2', displayed === balance() && video.last.status !== 'delivered' && read('adRewardDaily').count === 1,
            '钱包写入失败不应显示已到账且消耗广告次数');
    }

    async function taptap() {
        await localChannel();
        let close;
        let fail;
        let show = async () => {};
        globalThis.tap = {
            createRewardedVideoAd: () => ({
                onClose(fn) { close = fn; }, onError(fn) { fail = fn; },
                load: async () => {}, show: () => show(),
            }),
        };
        await sys.initAds(true);
        assert.ok(video.supported);
        async function play(callback) {
            const task = sys.watchRewardAd();
            await tick();
            assert.ok(video.busy);
            callback();
            await task;
            assert.ok(!video.busy);
        }
        const complete = () => close({ isEnded: true });
        await play(() => { close({ isEnded: false }); complete(); });
        assert.equal(video.last.status, 'cancelled');
        await play(() => { fail({}); complete(); });
        assert.equal(video.last.status, 'error');
        assert.equal(balance(), 0);
        await play(() => { complete(); complete(); fail({}); });
        assert.equal(balance(), 30);
        assert.equal(read('adRewardDaily').count, 1);
        pass('真实广告桥：关闭/失败后迟到成功不发奖；双成功只发一次');
        const timeout = sys.watchRewardAd();
        await tick();
        const oldClose = close;
        await fire(120000);
        await timeout;
        assert.equal(balance(), 30);
        assert.match(video.last.message, /超时/);
        pass('真实广告桥：超时不发奖并解除忙态');
        await play(() => { oldClose({ isEnded: true }); close({ isEnded: false }); });
        probe('A3', balance() === 30, '上一轮超时后的迟到成功不能结算下一轮已取消的请求');
        const earlier = balance();
        show = async () => complete();
        await sys.watchRewardAd();
        probe('A4', balance() === earlier + 30, 'show 返回前的同步完播回调也能正确结算');
        const slow = deferred();
        show = () => slow.promise;
        const delayed = sys.watchRewardAd();
        await tick();
        await fire(120000);
        probe('A5', !video.busy, '展示接口本身不返回时，120 秒超时也能解除忙态');
        slow.resolve();
        await delayed;
        await cloudCases();
    }

    async function cloudCases() {
        const records = [];
        const files = new Map();
        const fs = {
            writeFile({ filePath, data, success }) { files.set(filePath, data); success({}); },
            readFile: async ({ filePath }) => ({ data: files.get(filePath) }),
        };
        const archives = [];
        const manager = {
            getArchiveList: async () => ({ saves: archives }),
            getArchiveData({ targetFilePath, archiveUUID, success }) {
                files.set(targetFilePath, files.get(archiveUUID));
                success({});
            },
            createArchive({ archiveMetaData, archiveFilePath, success }) {
                records.push('create');
                archives.push({ uuid: 'fixture', name: archiveMetaData.name });
                files.set('fixture', files.get(archiveFilePath));
                success({});
            },
            updateArchive({ archiveFilePath, archiveUUID, success }) {
                records.push('update');
                files.set(archiveUUID, files.get(archiveFilePath));
                success({});
            },
        };
        Object.assign(tap, {
            env: { USER_DATA_PATH: 'memory' },
            getCloudSaveManager: () => manager, getFileSystemManager: () => fs,
            login: ({ fail }) => fail({ errMsg: '取消授权' }),
        });
        const { sys: world, status, nodes } = setup();
        const local = createProfile('paladin');
        local.level = 7;
        world.savedProfiles[0] = local;
        assert.ok(world.saveSlots(true).ok);
        const original = data.get(slotsKey);
        assert.ok(!(await world.loginCloud()).ok);
        assert.match(status(), /取消授权/);
        assert.equal(nodes['#de-cloud-upload-btn'].style.display, 'none');
        assert.equal(cloud.cachedAuth(), null);
        tap.login = ({ success, fail }) => { success({ code: 'fixture' }); fail({}); };
        archives.push({ name: 'unrelated', uuid: 'other' });
        assert.ok((await world.loginCloud()).ok);
        assert.equal(cloud.cachedAuth().uid, 'fixture');
        assert.match(status(), /暂无存档/);
        assert.equal(data.get(slotsKey), original);
        pass('登录取消与双回调，只有异名云档视为空，保留本地');
        const list = manager.getArchiveList;
        manager.getArchiveList = ({ fail }) => fail({ errCode: 503 });
        await world.syncCloudOnBoot();
        assert.match(status(), /读取失败.*503.*本地/);
        assert.equal(data.get(slotsKey), original);
        assert.equal(world.savedProfiles[0].level, 7);
        assert.equal((await world.uploadCloudProfile('manual')).reason, 'sync_blocked');
        const reload = setup().sys;
        await reload.loadSavedProfile();
        assert.equal(reload.savedProfile.level, 7);
        pass('拉档失败阻止未知状态回写，本地仍可重读');
        manager.getArchiveList = list;
        await world.syncCloudOnBoot();
        manager.getArchiveList = ({ fail }) => fail({ errCode: 503 });
        assert.equal((await world.uploadCloudProfile('manual')).ok, false);
        assert.match(status(), /保存失败/);
        assert.equal(world.cloud.lastUploadAt, 0);
        assert.equal(world.cloud.pendingUpload, false);
        assert.deepEqual(records, []);
        manager.getArchiveList = list;
        await fire(30500);
        assert.deepEqual(records, ['create']);
        assert.equal(archives[1].name, 'dark_echo_auto_save');
        const remote = JSON.parse(files.get('fixture'));
        assert.equal(remote.version, 3);
        assert.equal(remote.slots[0].level, 7);
        assert.deepEqual(Object.keys(remote).sort(), ['activeSlot', 'savedAt', 'sharedStash', 'slots', 'version']);
        assert.equal(world.cloud.retryCount, 0);
        pass('真实云桥读写 503：菜单提示、本地不变、定时重试新建指定云档');
        const uploaded = world.cloud.lastUploadAt;
        assert.ok(uploaded);
        const limited = await world.uploadCloudProfile('manual');
        assert.equal(limited.reason, 'rate_limited');
        assert.equal(world.cloud.lastUploadAt, uploaded);
        assert.match(status(), /冷却/);
        assert.deepEqual(records, ['create']);
        clearTimeout(world.cloud.retryTimer);
        const now = Date.now;
        try {
            Date.now = () => now() + 61000;
            assert.ok((await world.uploadCloudProfile('manual')).ok);
            assert.deepEqual(records, ['create', 'update']);
        } finally {
            Date.now = now;
        }
        pass('云端冷却不更新上传时间，冷却后更新同名档');
        files.set('fixture', '{');
        await world.syncCloudOnBoot();
        assert.equal(data.get(slotsKey), original);
        assert.equal((await world.uploadCloudProfile()).reason, 'sync_blocked');
        assert.match(status(), /损坏|解析失败|无效|格式异常/);
        pass('云端损坏与空档提示可区分，暂停覆盖');
        remote.slots[0].level = 9;
        remote.savedAt = world.localSavedAt + 100;
        files.set('fixture', JSON.stringify(remote));
        world.world.profile = local;
        await world.syncCloudOnBoot();
        assert.match(status(), /暂停同步|主菜单/);
        assert.equal(data.get(slotsKey), original);
        world.world.profile = null;
        pass('拉档返回前已进入角色，不覆盖进行中的游戏');
        await world.syncCloudOnBoot();
        assert.equal(read('darkEchoProfiles').slots[0].level, 9);
        assert.equal(world.savedProfile.level, 9);
        assert.match(status(), /已恢复/);
        pass('较新云档通过业务清洗并落地');
        remote.slots[0].level = 11;
        remote.savedAt = world.localSavedAt + 200;
        files.set('fixture', JSON.stringify(remote));
        rejectKey = slotsKey;
        await world.syncCloudOnBoot();
        rejectKey = '';
        assert.equal(read('darkEchoProfiles').slots[0].level, 9);
        assert.match(status(), /失败|空间/);
        assert.equal(world.savedProfile.level, 9);
        pass('拉档后本地写失败保留内存、旧档与失败提示');
        tap.checkSession = ({ fail }) => fail({ errMsg: 'session expired' });
        await world.bootCloud();
        assert.match(status(), /已过期/);
        assert.ok(!world.cloud.authed && !cloud.cachedAuth());
        pass('会话过期清登录缓存，回到匿名');
        delete tap.checkSession;
        await cloud.cloudLogin();
        const uploads = [];
        window.__PM_CLOUD_SAVE_BRIDGE__ = {
            load: async () => ({ ok: true, code: 200, data: JSON.stringify({ ...remote, savedAt: 1 }) }),
            save: async (key, value) => { uploads.push({ key, value }); return { ok: true, code: 200 }; },
        };
        const { sys: menu, events: menuEvents } = setup();
        await menu.loadSavedProfile();
        menu.savedProfiles[0].settings.autoCloudUpload = false;
        assert.ok(menu.saveSlots().ok);
        await menu.loadSavedProfile();
        await menu.bootCloud();
        assert.equal(menu.savedProfile.level, 9);
        assert.equal(uploads.length, 0);
        pass('菜单启动时尊重已存角色的自动上传关闭设置');
        menu.world.profile = menu.savedProfile;
        uploads.length = 0;
        assert.ok(menu.persistNow(true).ok);
        await tick();
        assert.equal(uploads.length, 0);
        assert.ok((await menu.uploadCloudProfile('manual')).ok);
        assert.equal(uploads[0].key, 'darkEchoProfiles');
        pass('角色已载入时自动上传关闭，仍可手动上传');
        const hold = deferred();
        window.__PM_CLOUD_SAVE_BRIDGE__.save = (key, value) => {
            uploads.push({ key, value });
            return hold.promise;
        };
        uploads.length = 0;
        const sending = menu.uploadCloudProfile('manual');
        assert.equal((await menu.uploadCloudProfile('manual')).reason, 'pending');
        assert.equal(uploads.length, 1);
        menu.world.profile = null;
        menu.deleteSlot(0);
        hold.resolve({ ok: true, code: 200 });
        await sending;
        await tick();
        assert.equal(read('darkEchoProfiles').slots[0], null);
        assert.ok(menuEvents.some((e) => e.name === 'ui:toast' && /云端存档未能同步/.test(e.payload.text))
            || !JSON.parse(uploads.at(-1).value).slots[0]);
        pass('上传并发去重，删槽未同步时有警告');
        probe('C4', !JSON.parse(uploads.at(-1).value).slots[0] || !!menu.cloud.retryTimer,
            '上传中删槽必须排队补传，避免旧档恢复');
        window.__PM_CLOUD_SAVE_BRIDGE__.save = async () => undefined;
        const empty = await cloud.cloudSaveProfile('fixture', '{}');
        window.__PM_CLOUD_SAVE_BRIDGE__.save = async () => ({ ok: true, code: 429 });
        const bare429 = await cloud.cloudSaveProfile('fixture', '{}');
        probe('C5', !empty.ok && (!bare429.ok || bare429.reason === 'rate_limited'),
            '云端空响应、缺少原因的 429 均不能当作上传成功');
        window.__PM_CLOUD_SAVE_BRIDGE__.load = error('offline');
        window.__PM_CLOUD_SAVE_BRIDGE__.save = error('offline');
        assert.equal((await cloud.cloudLoadProfile('fixture')).reason, 'load_exception');
        assert.equal((await cloud.cloudSaveProfile('fixture', '{}')).reason, 'save_exception');
        await cloud.cloudLogout();
        assert.equal(cloud.cachedAuth(), null);
        pass('云桥抛错转成失败，退出清理缓存');
    }
}
