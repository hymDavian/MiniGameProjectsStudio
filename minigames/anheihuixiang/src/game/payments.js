/**
 * 暗黑回响 · 余烬币内购与受保护权益
 *
 * 只在这里接触 233 乐园内购 SDK：
 * - 启动时 StartAsync 一次；
 * - 玩家主动点击商品后才 PurchaseAsync；
 * - 到账以服务器 delivered / 资产钱包为准；
 * - 付费货币消耗走 ExchangeAsync 的稳定 requestId。
 */

import gameConfig from '../config/game.js';
import { commerceFailure } from './commerceErrors.js';
import { loadJson, saveJson } from '../core/save.js';
import { isLeyuanChannel } from './platformLabels.js';
import { PAID_SERVICE, lowRuneOptions } from './paidServices.js';

export const TEST_EMBER_PRODUCT_CODE = 'ember_test_10000';

/**
 * 非 233 渠道（TapTap / 虎扑等）没有 233 资产服务器与内购：
 * 余烬币与权益走本地钱包（localStorage 持久化），目录在本机兜底。
 * 注意：本地余额可被改档，仅用于真机测试与无后端渠道，233 服务端路径不受影响。
 */
export function isLocalCommerceChannel() {
    return !isLeyuanChannel();
}

const LOCAL_WALLET_KEY = 'localEmberWallet';
const LOCAL_BLESSING_MS = 3600 * 1000;

/**
 * 本地兑换目录。价格沿用测试环境档位：
 * 余烬祝福 30（1 小时 MF +50%）、仓库扩容 120（+30 格）、角色槽 200（+1 槽凭证）、
 * 额外祝福 20（一次性，不发持久权益）。
 */
const LOCAL_EXCHANGES = Object.freeze([
    {
        kind: 'exchange', code: 'ember_blessing', name: '余烬祝福', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 30 }],
        rewards: [{ kind: 'entitlement', key: 'ember_blessing', amount: 1 }],
        localTimed: 'blessing',
    },
    {
        kind: 'exchange', code: 'stash_expansion', name: '仓库扩容（+30 格）', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 120 }],
        rewards: [{ kind: 'entitlement', key: 'stash_plus', amount: 1 }],
    },
    {
        kind: 'exchange', code: 'character_slot', name: '角色槽 +1', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 200 }],
        rewards: [{ kind: 'currency', key: 'character_slot_token', amount: 1 }],
    },
    {
        kind: 'exchange', code: 'blessing_extra_draw', name: '额外祝福（余烬）', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 20 }],
        rewards: [],
    },
    {
        kind: 'exchange', code: 'subattr_respec', name: '副属性洗点', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 50 }],
        rewards: [],
    },
]);

/**
 * 本地余烬服务目录。服务生成物由客户端按现有本地玩法体系发放，
 * 这里只登记扣费档位（价格沿用测试环境：高阶符文 80、固定低阶符文各 10、
 * 随机打孔 30、满孔 90、铸造 60），rewards 为空。
 */
const LOCAL_SERVICES = Object.freeze([
    {
        kind: 'exchange', code: PAID_SERVICE.RUNE_RANDOM_HIGH, name: '随机高阶符文（15～25号）', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 80 }],
        rewards: [], localService: true,
    },
    ...lowRuneOptions().map((option) => ({
        kind: 'exchange', code: option.code, name: option.label, version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 10 }],
        rewards: [], localService: true,
    })),
    {
        kind: 'exchange', code: PAID_SERVICE.SOCKET_RANDOM, name: '随机打孔（1～最大孔）', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 30 }],
        rewards: [], localService: true,
    },
    {
        kind: 'exchange', code: PAID_SERVICE.SOCKET_MAX, name: '满孔打孔', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 90 }],
        rewards: [], localService: true,
    },
    {
        kind: 'exchange', code: PAID_SERVICE.CRAFT_EQUIPMENT, name: '随机词条装备铸造', version: 1,
        costs: [{ kind: 'currency', key: 'ember', amount: 60 }],
        rewards: [], localService: true,
    },
]);

const LOCAL_CATALOG = Object.freeze([...LOCAL_EXCHANGES, ...LOCAL_SERVICES]);

export function isProductAvailable(product) {
    return !!product && product.enabled !== false
        && (product.code !== TEST_EMBER_PRODUCT_CODE || gameConfig?.iap?.enableTestEmberProduct?.value === true);
}

let service = null;
let startPromise = null;
let pendingExchange = null;

const state = {
    ready: false,
    starting: false,
    error: '',
    catalog: [],
    wallet: { revision: 0, items: [] },
    orders: [],
    pendingOrder: null,
    busy: false,
    mock: false,
};

async function loadService() {
    const mod = await import('../services/IapDeliveryService.js');
    // 沙箱支付必须显式确认；业务层已经在购买前弹出了商品/名称/数量/价格/取消
    // 确认，所以这里确认的是同一个已确认意图。该回调只会在 environment=sandbox
    // 时被调用；正式 live 支付不会经过它，仍走真实 233 乐园支付桥。
    // 使用业务服务入口：它会装配 iap.start/getUser 身份、真实支付桥和原订单卡片。
    // createIapDeliveryService 是底层工厂，不能只传沙箱确认而省略这些运行依赖。
    return mod.getIapDeliveryService({ confirmSandboxPurchase: async () => true });
}

async function detectSandbox() {
    try {
        const url = new URL('./iap-runtime.json', document.baseURI);
        const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
        if (!response.ok) return false;
        const config = await response.json();
        return config?.environment === 'sandbox';
    } catch {
        return false;
    }
}

function newRequestId(prefix = 'ex') {
    try {
        if (globalThis.crypto?.randomUUID) {
            return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, '')}`;
        }
    } catch {
        // ignore and fall back
    }
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
}

export function paymentState() {
    return state;
}

/* ---------------- 本地钱包（非 233 渠道） ---------------- */

function loadLocalWallet() {
    const raw = loadJson(LOCAL_WALLET_KEY, null);
    const items = Array.isArray(raw?.items) ? raw.items : [];
    return { revision: 0, items };
}

function persistLocalWallet() {
    return saveJson(LOCAL_WALLET_KEY, state.wallet);
}

function localItem(kind, key) {
    return state.wallet.items.find((item) => item.kind === kind && item.key === key);
}

function addLocalItem(kind, key, amount, expiresAt) {
    const amountN = Math.max(0, Math.round(Number(amount) || 0));
    if (!amountN) return;
    if (kind === 'currency') {
        const item = localItem(kind, key);
        if (item) item.amount = (Number(item.amount) || 0) + amountN;
        else state.wallet.items.push({ kind, key, amount: amountN });
    } else if (expiresAt) {
        // 限时权益（余烬祝福）单独成条，便于续期时叠加最晚到期时间。
        state.wallet.items.push({ kind, key, amount: amountN, expiresAt });
    } else {
        const item = localItem(kind, key);
        if (item) item.amount = (Number(item.amount) || 0) + amountN;
        else state.wallet.items.push({ kind, key, amount: amountN });
    }
}

function spendLocalEmber(amount) {
    const item = localItem('currency', 'ember');
    const have = Number(item?.amount) || 0;
    if (have < amount) return false;
    // amount 为 0 且钱包里还没有余烬条目时无需扣减，也不能解引用不存在的条目。
    if (!item) return true;
    item.amount = have - amount;
    return true;
}

/** 广告完播后在副本上加币，避免保存失败时污染界面持有的钱包。 */
export function awardLocalEmber(amount) {
    const previous = state.wallet;
    state.wallet = { ...previous, items: previous.items.map((item) => ({ ...item })) };
    addLocalItem('currency', 'ember', amount);
    if (!persistLocalWallet().ok) {
        state.wallet = previous;
        return null;
    }
    return state.wallet;
}

export function walletAmount(wallet, kind, key) {
    return (wallet?.items || [])
        .filter((item) => item.kind === kind && item.key === key)
        .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
}

/**
 * 读取权益；expiresAt 兼容 Unix 秒与毫秒。
 * 同一权益可能有多条，取最晚到期的一条。
 */
export function walletEntitlement(wallet, key) {
    const items = (wallet?.items || []).filter((item) => item.kind === 'entitlement' && item.key === key);
    if (!items.length) return { owned: false, until: 0, amount: 0 };
    let until = 0;
    let amount = 0;
    for (const item of items) {
        amount += Number(item.amount) || 0;
        const raw = Number(item.expiresAt) || 0;
        if (!raw) {
            until = Number.POSITIVE_INFINITY;
        } else {
            const ms = raw < 1e12 ? raw * 1000 : raw;
            if (ms > until) until = ms;
        }
    }
    return { owned: amount > 0, until, amount };
}

export async function startPayments(reconnect = false) {
    if (startPromise) return startPromise;
    if (state.ready && !reconnect) return state;
    state.ready = false;
    state.starting = true;
    state.error = '';
    const pending = (async () => {
        if (isLocalCommerceChannel()) {
            state.catalog = LOCAL_CATALOG.map((product) => ({ ...product, costs: (product.costs || []).map((c) => ({ ...c })), rewards: (product.rewards || []).map((r) => ({ ...r })) }));
            state.wallet = loadLocalWallet();
            state.orders = [];
            state.pendingOrder = null;
            state.error = '';
            state.mock = false;
            state.ready = true;
            return state;
        }
        let stage = '加载内购组件';
        try {
            // 重连先断开旧会话，再从平台已装配的业务入口重新启动认证。
            service?.Disconnect?.();
            service = await loadService();
            state.mock = await detectSandbox();
            stage = '连接乐园账户';
            await service.StartAsync();
            stage = '读取商品目录';
            const catalog = await service.GetCatalogAsync();
            stage = '读取资产余额';
            const wallet = await service.GetAssetsAsync();
            state.catalog = Array.isArray(catalog?.items) ? catalog.items : [];
            state.wallet = wallet || { revision: 0, items: [] };
            // 订单列表失败不禁用已就绪的商店，但必须明确显示查询失败。
            try {
                const orders = await service.GetOrdersAsync();
                state.orders = Array.isArray(orders?.items) ? orders.items : [];
                const active = state.orders.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
                    .find((order) => order && !['delivered', 'cancelled', 'unpaid'].includes(order.status));
                state.pendingOrder = active?.cpOrderId || null;
            } catch (error) {
                state.error = `${commerceFailure('查询历史订单', error)}；原订单状态未确认，请勿重复购买`;
            }
            state.ready = true;
            return state;
        } catch (error) {
            state.ready = false;
            state.error = commerceFailure(stage, error);
            return state;
        }
    })();
    startPromise = pending;
    try {
        return await pending;
    } finally {
        if (startPromise === pending) startPromise = null;
        state.starting = false;
    }
}

export async function refreshWallet() {
    if (!state.ready) return { ok: false, error: state.error || '内购服务未就绪' };
    if (isLocalCommerceChannel()) {
        state.wallet = loadLocalWallet();
        state.error = '';
        return { ok: true, wallet: state.wallet };
    }
    if (!service) return { ok: false, error: state.error || '内购服务未就绪' };
    try {
        const wallet = await service.GetAssetsAsync();
        if (!Array.isArray(wallet?.items)) throw new Error('资产快照无效');
        state.wallet = wallet;
        state.error = '';
        return { ok: true, wallet: state.wallet };
    } catch (error) {
        state.ready = false;
        state.error = commerceFailure('刷新资产余额', error);
        return { ok: false, error: state.error };
    }
}

function purchaseStatusMessage(result) {
    if (result?.delivered) return '服务器已确认到账';
    if (result?.deliveryError) return `${commerceFailure('确认到账', { message: result.deliveryError })}；如已付款，请查询原订单，勿重复购买`;
    if (result?.paymentError) return `${commerceFailure('调用支付组件', { message: result.paymentError })}；请先查询原订单`;
    if (result?.paymentResult === 8) return '支付返回失败；未发放商品，如已扣款请查询原订单';
    if (result?.paymentResult === 9) return '支付结果超时，状态待确认，请查询原订单，勿重复购买';
    if (result?.cancelled || result?.paymentResult === 10) return result?.order?.paymentStarted === false
        ? '已取消，尚未发起支付；可重新点击购买' : '已关闭支付界面；原订单仍可查询，请勿重复购买';
    if (result?.order?.status === 'review') return '订单需要核验，请保留原订单，勿重复购买';
    if (result?.order?.status === 'unpaid' || result?.order?.paymentExpired) return '支付有效期已结束；可查询原订单，是否重新购买由订单提示确认';
    if (result?.order?.confirmationError) return '查询付款状态失败，请稍后查询原订单，勿重复购买';
    if (result?.order?.confirmationStatus === 'paid' || result?.paymentResult === 0) return '支付已确认，服务器到账处理中，请查询原订单，勿重复购买';
    if (result?.canResumePayment) return '本单尚未发起支付，可继续购买；不会重复创建支付意图';
    return '支付结果待确认，请查询原订单，勿重复购买';
}

async function confirmedDelivery(result) {
    state.pendingOrder = null;
    // 发货已确认，缺快照只查余额，不能把旧钱包当成本单到账结果。
    if (Array.isArray(result.assets?.items)) {
        state.wallet = result.assets;
    } else {
        const refreshed = await refreshWallet();
        if (!refreshed.ok) {
            return { ok: true, delivered: true, wallet: null, result,
                warning: '服务器已确认发货，余额待刷新，请重试连接，勿重复购买' };
        }
    }
    return { ok: true, delivered: true, wallet: state.wallet, result };
}

export async function buyProduct(code) {
    if (!state.ready) return { ok: false, error: state.error || '内购服务未就绪' };
    if (isLocalCommerceChannel()) {
        return { ok: false, error: '当前渠道不支持充值购买余烬币，可通过观看激励广告获取' };
    }
    if (!service) return { ok: false, error: state.error || '内购服务未就绪' };
    if (state.pendingOrder) {
        return { ok: false, pendingOrder: state.pendingOrder, error: '请先查询原订单，勿重复购买' };
    }
    if (!isProductAvailable(state.catalog.find((item) => item.kind === 'sku' && item.code === code))) {
        return { ok: false, error: '该商品已关闭或不可购买' };
    }
    try {
        const result = await service.PurchaseAsync(code);
        if (result?.delivered) return confirmedDelivery(result);
        if (result?.assets) state.wallet = result.assets;
        if (result?.cancelled && result?.order?.paymentStarted === false) {
            if (state.pendingOrder === result.order.cpOrderId) state.pendingOrder = null;
        } else if (result?.order?.cpOrderId) state.pendingOrder = result.order.cpOrderId;
        return {
            ok: true,
            delivered: false,
            cancelled: !!result?.cancelled,
            failed: result?.paymentResult === 8 || !!result?.paymentError || !!result?.deliveryError,
            pending: !!result?.pending,
            message: purchaseStatusMessage(result),
            pendingOrder: state.pendingOrder,
            order: result?.order || null,
            result,
        };
    } catch (error) {
        // 领取支付权/桥接结果异常可能已创建订单，保留原订单入口。
        if (error?.orderId) state.pendingOrder = error.orderId;
        return { ok: false, error: `${commerceFailure('购买或确认到账', error)}；如已操作支付，请查询原订单，勿重复购买`, pendingOrder: state.pendingOrder };
    }
}

export async function recoverPurchase(orderId) {
    if (!state.ready) return { ok: false, error: state.error || '内购服务未就绪' };
    if (isLocalCommerceChannel()) return { ok: false, error: '当前渠道没有待确认订单' };
    if (!service) return { ok: false, error: state.error || '内购服务未就绪' };
    if (!orderId) return { ok: false, error: '没有待确认订单' };
    try {
        const result = await service.RecoverPurchaseAsync(orderId);
        if (result?.delivered) return confirmedDelivery(result);
        if (result?.assets) state.wallet = result.assets;
        // 仅在原单明确未付款、已取消或尚未发起且允许续付时解除购买拦截。
        if (result?.order?.status === 'unpaid' || result?.order?.status === 'cancelled'
            || (result?.order?.paymentStarted === false && (result.cancelled || result.canResumePayment))) {
            state.pendingOrder = null;
            return { ok: true, delivered: false, cancelled: true, message: '原订单未付款，可重新选择购买', result };
        }
        return { ok: true, delivered: false, message: purchaseStatusMessage(result), order: result?.order || null, result };
    } catch (error) {
        return { ok: false, error: `${commerceFailure('查询原订单', error)}；订单状态待确认，勿重复购买` };
    }
}

export async function exchangeProduct(code) {
    if (!state.ready) return { ok: false, error: state.error || '内购服务未就绪' };
    if (isLocalCommerceChannel()) {
        const product = state.catalog.find((item) => item.kind === 'exchange' && item.code === code);
        if (!product) return { ok: false, error: '兑换项目不存在或已下架' };
        const cost = (product.costs || [])
            .filter((item) => item.kind === 'currency' && item.key === 'ember')
            .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        if (walletAmount(state.wallet, 'currency', 'ember') < cost || !spendLocalEmber(cost)) {
            return { ok: false, error: `余烬币不足，需要 ${cost}` };
        }
        for (const reward of (product.rewards || [])) {
            const expiresAt = product.localTimed === 'blessing' ? Date.now() + LOCAL_BLESSING_MS : reward.expiresAt;
            addLocalItem(reward.kind, reward.key, reward.amount, expiresAt);
        }
        persistLocalWallet();
        pendingExchange = null;
        return { ok: true, wallet: state.wallet };
    }
    if (!service) return { ok: false, error: state.error || '内购服务未就绪' };
    // 同一商品的重试复用 requestId，避免网络超时后重复扣款。
    if (!pendingExchange || pendingExchange.code !== code) {
        pendingExchange = { code, requestId: newRequestId('ex') };
    }
    try {
        state.wallet = await service.ExchangeAsync(code, pendingExchange.requestId);
        pendingExchange = null;
        return { ok: true, wallet: state.wallet };
    } catch (error) {
        return { ok: false, error: `${commerceFailure('兑换确认', error)}；将保留本次请求，请刷新资产后再操作`, pending: true };
    }
}

export function disconnectPayments() {
    try { service?.Disconnect?.(); } catch { /* ignore */ }
    service = null;
    startPromise = null;
    state.ready = false;
}
