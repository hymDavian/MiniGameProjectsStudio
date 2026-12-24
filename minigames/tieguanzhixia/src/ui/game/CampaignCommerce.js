// 军需与广告：进大厅军需页签与战场军需抽屉，分「资产 / 商品 / 订单」小页签，长订单翻页，不滚动。
import { loadJson, readSaveText, saveJson } from '../../core/save.js';
import { platform } from '../../platformHost.js';
import { CampaignShop } from './CampaignShop.js';
import { saveProgress, talentNode } from '../../systems/progress.js';
import { AD_DAILY_LIMIT, AD_PLACEMENTS, adBlockReason, commitAdReward, loadQuota, placementLeft, refreshQuota } from '../../systems/adRewards.js';
import { SHOP_TITLES } from '../../systems/campaignCollection.js';
import { CampaignGacha } from './CampaignGacha.js';
const isTaptap = () => typeof window !== 'undefined' && window.__PM_PLATFORM__ === 'taptap';
// shared/platform commerce 成功时是 {ok:true,...原结果}；未绑定/能力缺失是 {ok:false,reason}。
// 后者按“明确失败”处理（outcomeUnknown:false），避免待确认请求被锁住或把不可用当成功。
function requireOk(result, fallback = 'commerce_unavailable') {
    if (!result || result.ok === false) {
        const error = new Error((result && result.reason) || fallback);
        error.code = (result && result.reason) || fallback;
        error.outcomeUnknown = false;
        throw error;
    }
    return result;
}
const requestId = () => 'crown_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2) + '_op';
// 广告宝石：233 服务器 / TapTap 本地军需按每日周期各限领 1 次的 3 个活动位，客户端只提交活动编号与稳定请求号。
const AD_GEM_CODES = ['crown_ad_gem_1', 'crown_ad_gem_2', 'crown_ad_gem_3'];
const AD_GEM_FALLBACK = 10;
const gemRequestId = () => 'crown_adgem_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2) + '_op';
// 与活动规则的每日周期对齐（233 服务器 / TapTap 本地军需）：按东八区（UTC+8）日期判定今天，不用设备本地时区。
const gemDay = now => { const d = new Date((now || Date.now()) + 8 * 3600000); const pad = n => (n < 10 ? '0' : '') + n; return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
// 宝石补国王令：消耗规则只扣固定宝石，效果（本局国王令 +1）由游戏按回执一次性发放。
const ORDER_RULE = 'crown_buy_order';
const ORDER_PRICE_FALLBACK = 47;
const ORDER_PER_RUN = 2;
const orderRequestId = () => 'crown_order_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2) + '_op';
const chips = list => '<div class="cc-chips" data-chip-group>' + list.map((item, i) => `<button type="button" class="cc-chip${i === 0 ? ' is-active' : ''}" data-chip="${item[0]}">${item[1]}</button>`).join('') + '</div>';
const chipBody = (key, html, open) => `<div class="cc-chip-body${open ? ' is-open' : ''}" data-chip-body="${key}">${html}</div>`;

// ── 进度备份格式（导出/导入）──
// 新格式把“进度”和“TapTap 本机军需”放进同一个可识别 wrapper；旧备份仍是裸 progress 对象。
// 本机军需由渠道 adapter 的 tapCommerce 状态承担，不是服务端钱包；导入时整份替换本机军需，
// 不做逐笔合并。云存档同样按整份存档 savedAt last-write-wins（见 services/cloudSave.js）。
export const PROGRESS_BACKUP_FORMAT = 'tieguanzhixia.progress-backup';
export const PROGRESS_BACKUP_VERSION = 1;

/** tapCommerce 备份的最小结构校验；字段细节由 channels/taptap/adapter/tap-commerce.js 读档时再归一。 */
export function isValidTapCommerceBackup(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    if (value.version !== 1) return false;
    if (typeof value.uid !== 'string' || !value.uid) return false;
    if (!Array.isArray(value.items) || !Array.isArray(value.orders)) return false;
    for (const item of value.items) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
        if (typeof item.kind !== 'string' || typeof item.key !== 'string') return false;
        if (typeof item.amount !== 'number' || !Number.isFinite(item.amount) || item.amount < 0) return false;
    }
    for (const order of value.orders) {
        if (!order || typeof order !== 'object' || Array.isArray(order)) return false;
    }
    if (!value.operations || typeof value.operations !== 'object' || Array.isArray(value.operations)) return false;
    if (!Array.isArray(value.operationOrder)) return false;
    if (!value.exchangeResults || typeof value.exchangeResults !== 'object' || Array.isArray(value.exchangeResults)) return false;
    if (!value.activity || typeof value.activity !== 'object' || !Array.isArray(value.activity.codes)) return false;
    if (!value.adProgress || typeof value.adProgress !== 'object' || !value.adProgress.items || typeof value.adProgress.items !== 'object') return false;
    return true;
}

/** 生成带格式标记的进度备份；TapTap 有本机军需时一并导出。 */
export function createProgressBackup(progress, tapCommerce) {
    const backup = {
        format: PROGRESS_BACKUP_FORMAT,
        version: PROGRESS_BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        progress,
    };
    if (tapCommerce && isValidTapCommerceBackup(tapCommerce)) backup.tapCommerce = tapCommerce;
    return backup;
}

/** 解析备份：新 wrapper 或旧裸 progress 都接受；格式错误时明确拒绝，不触碰现有进度。 */
export function parseProgressBackup(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { ok: false, reason: '备份格式不正确，原进度未改动。' };
    }
    // 旧备份：直接就是 progress 对象（没有 format 字段），保持兼容。
    if (raw.format === undefined) {
        return { ok: true, legacy: true, progress: raw, tapCommerce: null };
    }
    if (raw.format !== PROGRESS_BACKUP_FORMAT) {
        return { ok: false, reason: '不是可识别的进度备份，原进度未改动。' };
    }
    if (raw.version !== PROGRESS_BACKUP_VERSION) {
        return { ok: false, reason: '备份版本不受支持，原进度未改动。' };
    }
    if (!raw.progress || typeof raw.progress !== 'object' || Array.isArray(raw.progress)) {
        return { ok: false, reason: '备份缺少进度数据，原进度未改动。' };
    }
    let tapCommerce = null;
    if (raw.tapCommerce !== undefined && raw.tapCommerce !== null) {
        if (!isValidTapCommerceBackup(raw.tapCommerce)) {
            return { ok: false, reason: '备份中的本机军需格式不正确，原进度未改动。' };
        }
        tapCommerce = raw.tapCommerce;
    }
    return { ok: true, legacy: false, progress: raw.progress, tapCommerce };
}

export class CampaignCommerce {
    constructor(app) {
        this.app = app;
        this.assets = null;
        this.wallet = null;
        this.catalog = null;
        this.busy = false;
        this.note = '正在连接军需服务；连接失败不影响单机战役。';
        this.timer = 0;
        this.tap = isTaptap();
        this.shop = new CampaignShop(this);
        this.gacha = new CampaignGacha(this);
        this.assetSession = null;
        this.assetAccountMatches = true;
        this.adTick = 0;
        this.refreshTimer = 0;
        this.reloadLocalState();
    }
    /** 重新从本地存储读取会随云存档/备份恢复改变的军需与广告状态（不触碰平台服务端钱包）。 */
    reloadLocalState() {
        this.pending = loadJson('pendingCommerce', null);
        if (this.pending && (!/^[A-Za-z0-9_-]{16,80}$/.test(this.pending.requestId) || this.pending.code !== 'respec_talents')) this.pending = null;
        this.adQuota = loadQuota();
        this.gemClaims = loadJson('adGemClaims', null);
        if (!this.gemClaims || typeof this.gemClaims !== 'object' || !Array.isArray(this.gemClaims.codes)) this.gemClaims = { day: '', codes: [] };
        this.gemPending = loadJson('pendingAdGem', null);
        if (this.gemPending && (!/^[A-Za-z0-9_-]{16,80}$/.test(this.gemPending.requestId) || AD_GEM_CODES.indexOf(this.gemPending.code) === -1)) this.gemPending = null;
        this.orderPending = loadJson('pendingOrderBuy', null);
        if (this.orderPending && (!/^[A-Za-z0-9_-]{16,80}$/.test(this.orderPending.requestId) || this.orderPending.code !== ORDER_RULE)) this.orderPending = null;
        if (this.gacha && typeof this.gacha.reloadPending === 'function') this.gacha.reloadPending();
    }
    mount(root) {
        this.root = root;
        this.hall = document.createElement('section'); this.hall.className = 'ce-hall'; this.hall.id = 'campaign-commerce';
        root.querySelector('[data-hall-slot="shop"]').appendChild(this.hall);
        this.battle = document.createElement('section'); this.battle.className = 'ce-battle'; this.battle.id = 'campaign-ad';
        root.querySelector('[data-hud-slot="market"]').appendChild(this.battle);
        this.dialog = document.createElement('div'); this.dialog.className = 'ce-confirm'; this.dialog.hidden = true;
        this.dialog.setAttribute('role', 'dialog'); this.dialog.setAttribute('aria-modal', 'true');
        root.appendChild(this.dialog);
        this.hall.innerHTML = chips([['gacha', '招募'], ['wallet', '资产'], ['catalog', '商品'], ['orders', '订单'], ['ad', '广告']])
            + chipBody('gacha', '<div data-gacha-host></div>', true)
            + chipBody('wallet', `<p class="cc-line" data-wallet></p><p class="cc-hint" data-note role="status"></p>
                <div class="cc-actions"><button type="button" data-commerce="connect">连接／刷新军需</button>
                <button type="button" data-commerce="respec">宝石天赋洗点</button>
                <button type="button" data-commerce="recover">查询上次操作</button></div>
                <p class="cc-hint">${this.tap ? '宝石与道具保存在本机军需并随 TapTap 云存档同步；招募见「招募」页签，商品与兑换见「商品」页签。' : '付费余额不写本地存档；招募见「招募」页签，商品与兑换见「商品」页签；月卡与未完成的礼包仍待供给接入。'}</p>`, false)
            + chipBody('catalog', '<div data-shop-catalog></div>')
            + chipBody('orders', '<div data-shop-orders></div>')
            + chipBody('ad', `<p class="cc-line" data-ad-quota-hall></p>
                <div class="cc-actions"><button type="button" data-commerce="ad-gem">观看广告 · 宝石+10（每日3次）</button>
                <button type="button" data-commerce="ad-hall-supply">观看广告 · 强化材料+3</button></div>
                <div class="cc-actions"><button type="button" data-commerce="ad-gem-recover">查询上次宝石领取</button></div>
                <p class="cc-hint" data-ad-hall-note role="status"></p>
                <p class="cc-hint">${this.tap ? '广告宝石每日 3 次，每次 +10，用来补足买券或洗点的缺口；宝石包可看广告领取；材料每日 3 次用于大厅「槽位强化」。不看广告也能正常通关。' : '广告宝石由服务器按每日次数发放，用来补足买券或洗点的缺口；材料每日 3 次用于大厅「槽位强化」。不看广告也能正常通关。'}</p>`);
        this.battle.innerHTML = `<div class="cc-actions">
                <button type="button" data-commerce="ad-supply">观看广告 · 战场补给（+80金 +40木 +20石 +15粮）</button>
                <button type="button" data-commerce="ad-revive">观看广告 · 王城满血复活</button>
                <button type="button" data-commerce="ad-research">观看广告 · 工程加速30秒</button>
            </div>
            <div class="cc-actions"><button type="button" data-commerce="gem-order">花 47 宝石 · 国王令 +1</button>
                <button type="button" data-commerce="gem-order-recover">查询上次扣款</button></div>
            <p class="cc-hint" data-ad-quota-battle></p>
            <p class="cc-hint" data-ad-note></p>
            <p class="cc-hint">${this.tap ? '广告与宝石消费都自愿：广告完整观看才发奖励，宝石扣款由本机军需确认并随云存档同步；不看广告、不花宝石也能正常通关。' : '广告与宝石消费都自愿：广告完整观看才发奖励，宝石扣款由服务器确认；不看广告、不花宝石也能正常通关。'}</p>`;
        this.walletEl = this.hall.querySelector('[data-wallet]');
        this.noteEl = this.hall.querySelector('[data-note]');
        this.adNote = this.battle.querySelector('[data-ad-note]');
        this.adQuotaBattle = this.battle.querySelector('[data-ad-quota-battle]');
        this.adQuotaHall = this.hall.querySelector('[data-ad-quota-hall]');
        this.adHallNote = this.hall.querySelector('[data-ad-hall-note]');
        this.catalogHost = this.hall.querySelector('[data-shop-catalog]');
        this.ordersHost = this.hall.querySelector('[data-shop-orders]');
        this.gachaHost = this.hall.querySelector('[data-gacha-host]');
        this.click = e => {
            const b = e.target.closest('[data-commerce]');
            if (!b || this.busy || this.shop.busy || !this.dialog.hidden) return;
            const type = b.dataset.commerce;
            if (this.shop.handles(type, b)) return;
            if (this.gacha.handles(type, b)) return;
            if (type === 'connect') { this.start(); this.shop.start(); return; }
            if (type === 'recover') {
                if (!this.assetAccountMatches) { this.note = '账户尚未对齐，请刷新军需后查询原操作。'; this.render(); return; }
                this.recover(); return;
            }
            if (type === 'respec') {
                if (!this.assetAccountMatches) { this.note = '账户尚未对齐，请刷新军需后再洗点；未提交扣款。'; this.render(); return; }
                if (this.pending) { this.note = '先查询上次洗点操作，不能重复扣款。'; this.render(); return; }
                this.confirm('天赋洗点', '消耗 ' + this.respecCost() + ' 宝石，退回已购买天赋的实际战勋。取消不扣费。', () => this.respec());
                return;
            }
            if (type === 'ad-gem-recover') { this.recoverGem(); return; }
            if (type === 'ad-gem') {
                if (this.gemPending) { this.note = '上次领取结果待确认，请先点「查询上次宝石领取」。'; this.render(); return; }
                if (!this.assets) { this.note = '军需尚未连接：先连接军需，再观看广告领取宝石。'; this.render(); return; }
                const left = this.gemLeft();
                if (left <= 0) { this.note = '今天的广告宝石已领完（每日 ' + AD_GEM_CODES.length + ' 次），明天再来。'; this.render(); return; }
                const reward = this.gemReward();
                this.confirm('观看广告 · 每日宝石 +' + reward,
                    '完整观看激励视频后，' + (this.tap ? '发放 ' + reward + ' 宝石并保存到本机军需' : '由服务器发放 ' + reward + ' 宝石') + '（今日第 ' + (AD_GEM_CODES.length - left + 1) + ' 次，每日 ' + AD_GEM_CODES.length + ' 次）。取消不播放广告，也不发奖励。',
                    () => this.adGem());
                return;
            }
            const quota = refreshQuota(this.adQuota, Date.now());
            if (type === 'ad-hall-supply') {
                const blocked = adBlockReason('material', null, quota);
                if (blocked) { this.note = blocked; this.render(); return; }
                const spec = AD_PLACEMENTS.material;
                this.confirm('观看广告 · ' + spec.label,
                    '完整观看激励视频后，' + spec.reward + '，写入永久成长。每日限 ' + spec.daily + ' 次；取消不播放广告，也不发奖励。',
                    () => this.ad('material', null));
                return;
            }
            const w = this.app.store.get();
            if (type === 'gem-order') {
                const blocked = this.orderBlockReason(w);
                if (blocked) { this.note = blocked; this.render(); return; }
                this.confirm('花 ' + this.orderPrice() + ' 宝石 · 国王令 +1',
                    '扣 ' + this.orderPrice() + ' 宝石，本局国王令 +1（每局最多用宝石补 ' + ORDER_PER_RUN + ' 次），可用来立即完工或立即换人。取消不扣款。',
                    () => this.buyOrder());
                return;
            }
            if (type === 'gem-order-recover') { this.recoverOrderBuy(); return; }
            if (w.mode !== 'campaign' || w.outcome) return;
            const placement = type === 'ad-supply' ? 'supply' : type === 'ad-revive' ? 'revive' : type === 'ad-research' ? 'research' : '';
            if (!placement) return;
            const blocked = adBlockReason(placement, w, quota);
            if (blocked) { this.note = blocked; this.render(); return; }
            const spec = AD_PLACEMENTS[placement];
            const projects = (w.develop && w.develop.projects) || [];
            const project = projects.find(x => x.kind === 'tech') || projects[0];
            const run = w.roster && w.roster.runId;
            this.confirm('观看广告 · ' + spec.label,
                '完整观看激励视频后，' + spec.reward + '。取消不播放广告，也不发奖励；不观看也能正常游玩。',
                () => this.ad(placement, { run: run, projectId: project && project.id }));
        };
        [this.hall, this.battle].forEach(el => el.addEventListener('click', this.click));
        this.render();
        this.start(); this.shop.start();
        return this;
    }
    confirm(title, text, action) {
        if (this.busy) return;
        this.before = this.app.state.state;
        if (this.before === 'playing') this.app.state.setState('paused');
        this.dialog.innerHTML = '<div class="ce-confirm-card"><h3></h3><p></p><div class="ce-actions"><button type="button" data-cancel>取消</button><button type="button" data-confirm>确认</button></div></div>';
        this.dialog.querySelector('h3').textContent = title;
        this.dialog.querySelector('p').textContent = text;
        this.dialog.hidden = false;
        const close = () => { this.dialog.hidden = true; if (this.before === 'playing' && this.app.state.state === 'paused' && !this.app.store.get().outcome) this.app.state.setState('playing'); };
        this.dialog.querySelector('[data-cancel]').onclick = close;
        this.dialog.querySelector('[data-confirm]').onclick = async () => { this.dialog.hidden = true; try { await action(); } finally { if (this.before === 'playing' && this.app.state.state === 'paused' && !this.app.store.get().outcome) this.app.state.setState('playing'); } };
        this.dialog.onkeydown = e => {
            if (e.key === 'Escape') { e.preventDefault(); close(); }
            if (e.key === 'Tab') {
                const buttons = this.dialog.querySelectorAll('button'), first = buttons[0], last = buttons[buttons.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        };
        this.dialog.querySelector('[data-cancel]').focus();
    }
    async start() {
        if (this.busy) return;
        this.busy = true; this.render();
        try {
            this.assets = platform.commerce && platform.commerce.assets;
            if (!this.assets) throw new Error('commerce_assets_unavailable');
            this.assetSession = requireOk(await this.assets.start());
            this.shop.syncAccount();
            if (this.destroyed) { void this.assets.disconnect().catch(() => {}); return; }
            const [wallet, catalog] = await Promise.all([this.assets.wallet(), this.assets.catalog()]);
            requireOk(wallet, 'assets_wallet_unavailable');
            requireOk(catalog, 'assets_catalog_unavailable');
            this.catalog = catalog;
            if (!this.shop.ready || this.assetAccountMatches) this.wallet = wallet;
            this.note = this.pending ? '军需已连接，请先查询上次待确认操作。' : (this.tap ? '军需已连接，宝石、券和权益保存在本机并随云存档同步。' : '军需已连接，宝石、券和权益均由服务器保管。');
        } catch (_) {
            this.assets = null;
            this.note = '军需服务暂未连接，可重试；单机关卡、装备与免费成长仍可正常游玩。';
        } finally { this.busy = false; this.render(); }
    }
    async applyRespec(receipt) {
        const p = this.app.progress, m = p.meta, ids = m.respecOperations || (m.respecOperations = []);
        if (!receipt || !receipt.operationId) throw new Error('receipt');
        if (!ids.includes(receipt.operationId)) {
            let refund = 0;
            // 按本进度所属阵营的天赋表核算退款（跨族切换后也不会用错族表）。
            Array.from(new Set(p.talents)).forEach(id => { const found = talentNode(id, p); if (found) refund += found.node.cost; });
            p.talents = []; p.medals += refund; ids.push(receipt.operationId);
            if (ids.length > 100) ids.shift();
        }
        // 洗点结果必须走统一进度路由：阵营层（天赋/战勋/回执去重）写 faction:<id>，全局字段写 metaGlobal。
        // 旧写法直接写单键旧档已不在读取链上，会导致宝石已扣但刷新后天赋仍在/战勋未退。
        saveProgress(p);
        this.pending = null; saveJson('pendingCommerce', null);
        try { this.wallet = requireOk(await this.assets.wallet()); } catch (_) { /* 余额刷新失败不改已完成的洗点 */ }
        this.note = this.tap ? '洗点完成：宝石已扣除，天赋战勋已退回；相同回执不会重复退款。' : '洗点完成：宝石由服务器扣除，天赋战勋已退回；相同回执不会重复退款。';
    }
    async respec() {
        if (!this.assets || !this.catalog) { this.note = '请先连接军需服务。'; this.render(); return; }
        const rule = this.catalog.rules.find(x => x.code === 'respec_talents' && x.kind === 'consume');
        if (!rule) { this.note = '洗点规则尚未就绪，没有扣款。'; this.render(); return; }
        if (!this.app.progress.talents.length) { this.note = '没有已购买的天赋，不消耗宝石。'; this.render(); return; }
        this.pending = { requestId: requestId(), code: 'respec_talents' };
        if (!saveJson('pendingCommerce', this.pending)) { this.pending = null; this.note = '无法保存待确认操作，已停止洗点，没有扣款。'; this.render(); return; }
        this.busy = true; this.render();
        try {
            const receipt = requireOk(await this.assets.consume(this.pending.code, this.pending.requestId, rule.version));
            await this.applyRespec(receipt);
        } catch (error) {
            if (error && error.outcomeUnknown === false) { this.pending = null; saveJson('pendingCommerce', null); this.note = this.tap ? '洗点未完成，请检查宝石余额后重试。' : '洗点未完成，请检查服务器宝石余额后重试。'; }
            else this.note = '洗点结果待确认，请查询上次操作；不要再次支付。';
        } finally { this.busy = false; this.render(); }
    }
    async recover() {
        if (!this.assets || !this.pending) return;
        this.busy = true; this.render();
        try {
            const result = requireOk(await this.assets.operation(this.pending.requestId));
            if (result.completed && result.result) await this.applyRespec(result.result);
            else this.note = '原操作暂未确认，保留同一请求，不重复扣款。';
        } catch (_) { this.note = '查询暂未成功，原待确认操作已保留。'; } finally { this.busy = false; this.render(); }
    }
    // ── 宝石消费：TapTap 读本机军需，233 读服务器钱包；宝石补国王令按回执一次性发放 ──
    // 钱包里出现兑换到的称号道具，就在本地记下拥有资格（TapTap 从本机军需、233 可从服务器重新同步，仅作展示缓存）。
    syncTitles() {
        const p = this.app.progress;
        if (!p || !this.wallet || !Array.isArray(this.wallet.items)) return;
        const m = p.meta || (p.meta = {});
        const c = m.collection || (m.collection = {});
        const owned = Array.isArray(c.owned) ? c.owned : (c.owned = []);
        let changed = false;
        SHOP_TITLES.forEach(title => {
            const item = this.wallet.items.find(x => x.key === title.asset && (Number(x.amount) || 0) > 0);
            if (item && owned.indexOf(title.id) === -1) { owned.push(title.id); changed = true; }
        });
        if (changed) saveProgress(p);
    }
    gemBalance() {
        const items = this.wallet && Array.isArray(this.wallet.items) ? this.wallet.items : null;
        if (!items) return 0;
        const item = items.find(x => x.kind === 'currency' && x.key === 'gem');
        return item ? Math.max(0, Number(item.amount) || 0) : 0;
    }
    orderPrice() {
        const rule = this.catalog && Array.isArray(this.catalog.rules) ? this.catalog.rules.find(x => x.code === ORDER_RULE && x.kind === 'consume') : null;
        const item = rule && Array.isArray(rule.costs) ? rule.costs.find(x => x.key === 'gem') : null;
        return item ? Math.max(1, Math.floor(Number(item.amount) || ORDER_PRICE_FALLBACK)) : ORDER_PRICE_FALLBACK;
    }
    orderRuleVersion() {
        const rule = this.catalog && Array.isArray(this.catalog.rules) ? this.catalog.rules.find(x => x.code === ORDER_RULE && x.kind === 'consume') : null;
        return rule ? Number(rule.version) || 1 : 0;
    }
    orderRunState(world) {
        if (!world || typeof world !== 'object') return { count: 0 };
        if (!world.paidOrders || typeof world.paidOrders !== 'object') world.paidOrders = { count: 0 };
        return world.paidOrders;
    }
    orderBlockReason(world) {
        if (!this.assets || !this.catalog) return '军需尚未连接：先连接军需再用宝石。';
        if (!world || world.mode !== 'campaign' || world.outcome) return '当前不在进行中的战役里，不扣款。';
        if (this.orderPending) return '上次扣款结果待确认，请先点「查询上次扣款」。';
        if ((this.orderRunState(world).count || 0) >= ORDER_PER_RUN) return '本局用宝石补国王令的次数已用完（每局 ' + ORDER_PER_RUN + ' 次）。';
        const price = this.orderPrice();
        if (this.wallet && this.gemBalance() < price) return '宝石不足：还差 ' + (price - this.gemBalance()) + ' 宝石；可以先看广告领每日宝石。';
        return '';
    }
    // 先发国王令再扣款：扣款明确失败就退回，避免扣了宝石却因为对局已结束拿不到效果。
    async buyOrder() {
        const world = this.app.store.get();
        const blocked = this.orderBlockReason(world);
        if (blocked) { this.note = blocked; this.render(); return; }
        const pending = { requestId: orderRequestId(), code: ORDER_RULE };
        if (!saveJson('pendingOrderBuy', pending)) { this.note = '无法保存扣款请求，没有提交扣款，也没有发国王令。'; this.render(); return; }
        const run = world.roster && world.roster.runId;
        this.orderPending = pending;
        this.busy = true;
        world.kingOrders = (Number(world.kingOrders) || 0) + 1;
        const state = this.orderRunState(world); state.count = (state.count || 0) + 1;
        this.note = this.tap ? '宝石补国王令：已发 1 次，正在扣除宝石…' : '宝石补国王令：已发 1 次，正在向服务器确认扣款…';
        this.render();
        try {
            const receipt = requireOk(await this.assets.consume(ORDER_RULE, pending.requestId, this.orderRuleVersion()));
            this.orderPending = null; saveJson('pendingOrderBuy', null);
            try { this.wallet = requireOk(await this.assets.wallet()); } catch (_) { /* 余额刷新失败不改扣款结论 */ }
            this.note = (this.tap ? '已扣 ' : '服务器已扣 ') + this.orderPrice() + ' 宝石，国王令 +1（回执 ' + String((receipt && receipt.operationId) || '').slice(-6) + '）。';
        } catch (error) {
            if (error && error.outcomeUnknown === false) {
                this.orderPending = null; saveJson('pendingOrderBuy', null);
                const now = this.app.store.get();
                if (now && now.roster && now.roster.runId === run && !now.outcome) {
                    now.kingOrders = Math.max(0, (Number(now.kingOrders) || 0) - 1);
                    const st = this.orderRunState(now); st.count = Math.max(0, (st.count || 0) - 1);
                }
                this.note = '扣款未完成：宝石没有扣，刚发的国王令已退回。';
            } else this.note = '扣款结果待确认：国王令已先发放，请点「查询上次扣款」，不会重复扣。';
        } finally { this.busy = false; this.render(); }
    }
    async recoverOrderBuy() {
        if (!this.assets || !this.orderPending || this.busy) return;
        this.busy = true; this.render();
        try {
            const result = requireOk(await this.assets.operation(this.orderPending.requestId));
            if (result && result.completed && result.result) {
                this.orderPending = null; saveJson('pendingOrderBuy', null);
                try { this.wallet = requireOk(await this.assets.wallet()); } catch (_) { /* 原回执已确认 */ }
                this.note = '上次扣款已确认完成：国王令此前已发放，不会重复扣，也不会重复发。';
            } else this.note = '原扣款请求暂未确认，保留同一请求号，不会重复扣。';
        } catch (_) { this.note = '查询暂未成功，原扣款请求已保留。'; } finally { this.busy = false; this.render(); }
    }
    // ── 广告宝石：233 服务器 / TapTap 本地军需按每日周期限额发放，客户端只提交活动编号与稳定请求号 ──
    refreshGemClaims(now) {
        const today = gemDay(now || Date.now());
        if (!this.gemClaims || typeof this.gemClaims !== 'object' || this.gemClaims.day !== today || !Array.isArray(this.gemClaims.codes)) {
            this.gemClaims = { day: today, codes: [] };
            saveJson('adGemClaims', this.gemClaims);
        }
        return this.gemClaims;
    }
    gemLeft(now) { return Math.max(0, AD_GEM_CODES.length - this.refreshGemClaims(now).codes.length); }
    gemReward() {
        const rule = this.catalog && Array.isArray(this.catalog.rules) ? this.catalog.rules.find(x => x.kind === 'activity' && AD_GEM_CODES.indexOf(x.code) !== -1) : null;
        const item = rule && Array.isArray(rule.rewards) ? rule.rewards.find(x => x.key === 'gem') : null;
        return item ? Math.max(1, Math.floor(Number(item.amount) || AD_GEM_FALLBACK)) : AD_GEM_FALLBACK;
    }
    // 洗点价格只读当前渠道规则（233 服务器 / TapTap 本地军需）；未连接时用与当前规则一致的数字占位。
    respecCost() {
        const rule = this.catalog && Array.isArray(this.catalog.rules) ? this.catalog.rules.find(x => x.code === 'respec_talents' && x.kind === 'consume') : null;
        const item = rule && Array.isArray(rule.costs) ? rule.costs.find(x => x.key === 'gem') : null;
        return item ? Math.max(1, Math.floor(Number(item.amount) || 77)) : 77;
    }
    markGemClaimed(code) {
        const claims = this.refreshGemClaims();
        if (claims.codes.indexOf(code) === -1) claims.codes.push(code);
        saveJson('adGemClaims', claims);
    }
    // 先看广告，完整观看（status=4）后才向当前渠道军需提交领取；取消、关闭、跳过、失败、超时都不提交。
    async adGem() {
        if (this.busy || this.gemPending || !this.assets) return;
        if (this.gemLeft() <= 0) { this.note = '今天的广告宝石已领完（每日 ' + AD_GEM_CODES.length + ' 次），明天再来。'; this.render(); return; }
        this.busy = true; this.render();
        let watched = false;
        let mocked = false;
        try {
            const result = await platform.ads.showRewarded({ placement: 'adGem' });
            watched = Boolean(result && result.ok);
            mocked = Boolean(result && result.mocked);
            if (!watched) {
                const why = result && result.reason === 'cooldown'
                    ? '广告冷却中，请稍后再试'
                    : ((result && result.msg) || '广告未完整观看或暂不可用');
                this.note = why + '，没有发放宝石。';
            }
        } catch (_) { this.note = '广告调用暂未成功，没有发放宝石。'; } finally { this.busy = false; }
        if (watched) await this.claimGem(mocked);
        else this.render();
    }
    async claimGem(mocked = false) {
        if (!this.assets) { this.note = '军需尚未连接，广告已完成但没有领取宝石；连接军需后可再试。'; this.render(); return; }
        this.busy = true; this.render();
        let lastError = null;
        try {
            for (let attempt = 0; attempt < AD_GEM_CODES.length; attempt++) {
                const claims = this.refreshGemClaims();
                const code = AD_GEM_CODES[claims.codes.length];
                if (!code) break;
                const pending = { requestId: gemRequestId(), code: code, day: claims.day };
                if (!saveJson('pendingAdGem', pending)) { this.note = '无法保存领取请求，未提交领取，也没有发放宝石。'; return; }
                this.gemPending = pending;
                try {
                    await requireOk(await this.assets.claimActivity(code, pending.requestId));
                    this.gemPending = null; saveJson('pendingAdGem', null);
                    this.markGemClaimed(code);
                    try { this.wallet = requireOk(await this.assets.wallet()); } catch (_) { /* 余额刷新失败不改领取结论 */ }
                    this.note = (mocked ? '预览模拟（不代表真实广告）：' : '')
                        + (this.tap ? '广告完成，已发放 ' + this.gemReward() + ' 宝石并保存到本机军需；今日还可领 ' + this.gemLeft() + ' 次。' : '广告完成，服务器已发放 ' + this.gemReward() + ' 宝石；今日还可领 ' + this.gemLeft() + ' 次。');
                    return;
                } catch (error) {
                    if (error && error.outcomeUnknown === false) {
                        this.gemPending = null; saveJson('pendingAdGem', null);
                        lastError = error;
                        // 这个位置在当前渠道今天已用过（例如换设备领过）：换下一个位置，不再多看一次广告。
                        if (/ALREADY|CLAIM|USED|LIMIT|CYCLE|EXHAUST|EXPIRED/i.test(String((error && (error.code || error.message)) || ''))) { this.markGemClaimed(code); continue; }
                        break;
                    }
                    this.note = '广告已完成，领取结果待确认：请点「查询上次宝石领取」，不要重复观看广告。';
                    return;
                }
            }
            this.note = '这次没有领到宝石：' + ((lastError && (lastError.message || lastError.code)) || '今日次数可能已用完') + '。';
        } catch (_) { this.note = '领取请求暂未成功，没有发放宝石。'; }
        finally { this.busy = false; this.render(); }
    }
    async recoverGem() {
        if (!this.assets || !this.gemPending || this.busy) return;
        this.busy = true; this.render();
        try {
            const result = requireOk(await this.assets.operation(this.gemPending.requestId));
            if (result && result.completed && result.result) {
                const code = this.gemPending.code;
                this.gemPending = null; saveJson('pendingAdGem', null);
                this.markGemClaimed(code);
                try { this.wallet = requireOk(await this.assets.wallet()); } catch (_) { /* 原回执已确认 */ }
                this.note = this.tap ? '上次广告的宝石已确认发放，余额已刷新。' : '上次广告的宝石已确认发放，余额已按服务器刷新。';
            } else this.note = '原领取请求暂未确认，保留同一请求号，不会重复领取。';
        } catch (_) { this.note = '查询暂未成功，原领取请求已保留。'; } finally { this.busy = false; this.render(); }
    }
    // 广告奖励只在完整观看（status=4）后结算一次；取消、关闭、跳过、失败与超时都不发奖也不扣资源。
    async ad(placement, target) {
        const before = this.app.store.get();
        const run = target && target.run;
        if (placement !== 'material' && (!before.roster || before.roster.runId !== run)) return;
        this.busy = true; this.render();
        try {
            // shared/platform 已统一做 3 秒冷却/并发拒绝，且只有完整观看才返回 ok:true。
            const result = await platform.ads.showRewarded({ placement });
            const current = this.app.store.get();
            if (!result || !result.ok) {
                const why = result && result.reason === 'cooldown'
                    ? '广告冷却中，请稍后再试'
                    : ((result && result.msg) || '广告未完整观看或暂不可用');
                this.note = why + '，没有发放奖励，也没有扣除资源。';
                return;
            }
            if (placement !== 'material' && (!current.roster || current.roster.runId !== run || current.outcome)) { this.note = '本局已改变，没有将奖励错误发到另一局。'; return; }
            const applied = commitAdReward(placement, { world: current, progress: this.app.progress, quota: this.adQuota, projectId: target && target.projectId, now: Date.now() });
            this.note = (result.mocked ? '预览模拟（不代表真实广告）：' : '') + applied.message;
        } catch (_) { this.note = '广告调用暂未成功，没有发放奖励。'; } finally { this.busy = false; this.render(); }
    }
    update(w) {
        this.timer++;
        if (this.timer % 30 === 0 && this.hall && !this.dialog.hidden) return;
        this.adTick++;
        if (this.adTick % 15 === 0) this.renderAd(w);
        const flag = [w.mode, w.hero && w.hero.down, w.outcome, Boolean(w.develop && w.develop.projects && w.develop.projects.length), this.busy].join(':');
        if (flag !== this.flag) { this.flag = flag; this.render(); }
    }
    render() {
        if (!this.hall || this.destroyed) return;
        const values = { gem: 0, draw_ticket: 0, hero_fragment: 0 };
        if (this.wallet && Array.isArray(this.wallet.items)) {
            this.wallet.items.forEach(x => { if (Object.prototype.hasOwnProperty.call(values, x.key)) values[x.key] = Math.max(0, Number(x.amount) || 0); });
        }
        this.walletEl.textContent = this.wallet
            ? '宝石 ' + values.gem + ' · 招募券 ' + values.draw_ticket + ' · 熟悉碎片 ' + values.hero_fragment
            : '余额尚未取得，未使用本地数字代替。';
        this.noteEl.textContent = this.note;
        this.syncTitles();
        if (this.adHallNote) this.adHallNote.textContent = this.note;
        this.hall.querySelectorAll('button').forEach(b => {
            b.disabled = this.busy || this.shop.busy
                || (b.dataset.commerce === 'respec' && (!this.assets || Boolean(this.pending)))
                || (b.dataset.commerce === 'recover' && (!this.pending || !this.assets));
        });
        this.shop.render(this.catalogHost, this.ordersHost);
        this.gacha.render(this.gachaHost);
        const w = this.app.store.get();
        this.battle.hidden = w.mode !== 'campaign';
        this.adNote.textContent = this.note;
        this.renderAd(w);
    }
    // 广告位的剩余次数与可用状态：同一份规则既管按钮禁用，也在发奖前复核。
    renderAd(w) {
        if (!this.hall || this.destroyed) return;
        const world = w || this.app.store.get();
        const quota = refreshQuota(this.adQuota, Date.now());
        if (this.adQuotaHall) {
            this.adQuotaHall.textContent = '今日广告奖励 ' + (quota.total || 0) + '/' + AD_DAILY_LIMIT + ' 次 · 强化材料补给今日剩余 ' + placementLeft('material', null, quota) + ' 次 · 广告宝石今日剩余 ' + this.gemLeft() + ' 次';
        }
        if (this.adQuotaBattle) {
            this.adQuotaBattle.textContent = world.mode === 'campaign'
                ? '今日广告奖励 ' + (quota.total || 0) + '/' + AD_DAILY_LIMIT + ' 次 · 本局剩余：补给 ' + placementLeft('supply', world, quota) + '、复活 ' + placementLeft('revive', world, quota) + '、加速 ' + placementLeft('research', world, quota) + ' · 宝石 ' + this.gemBalance()
                : '进入战役后可在战场军需看广告领补给、复活与加速；当前没有进行中的战役。';
        }
        ['supply', 'revive', 'research'].forEach(id => {
            const button = this.battle.querySelector('[data-commerce="ad-' + id + '"]');
            if (button) button.disabled = this.busy || adBlockReason(id, world, quota) !== '';
        });
        const hallButton = this.hall.querySelector('[data-commerce="ad-hall-supply"]');
        if (hallButton) hallButton.disabled = this.busy || this.shop.busy || adBlockReason('material', null, quota) !== '';
        const gemLeft = this.gemLeft();
        const gemButton = this.hall.querySelector('[data-commerce="ad-gem"]');
        if (gemButton) {
            gemButton.textContent = '观看广告 · 宝石+' + this.gemReward() + '（今日剩 ' + gemLeft + ' 次）';
            gemButton.disabled = this.busy || this.shop.busy || !this.assets || Boolean(this.gemPending) || gemLeft <= 0;
        }
        const gemRecover = this.hall.querySelector('[data-commerce="ad-gem-recover"]');
        if (gemRecover) gemRecover.disabled = this.busy || !this.assets || !this.gemPending;
        const respecButton = this.hall.querySelector('[data-commerce="respec"]');
        if (respecButton) respecButton.textContent = '消耗 ' + this.respecCost() + ' 宝石洗点';
        const orderButton = this.battle.querySelector('[data-commerce="gem-order"]');
        if (orderButton) {
            const left = Math.max(0, ORDER_PER_RUN - (world.mode === 'campaign' ? (this.orderRunState(world).count || 0) : 0));
            orderButton.textContent = '花 ' + this.orderPrice() + ' 宝石 · 国王令 +1（本局剩 ' + left + ' 次）';
            orderButton.disabled = this.busy || this.orderBlockReason(world) !== '';
        }
        const orderRecover = this.battle.querySelector('[data-commerce="gem-order-recover"]');
        if (orderRecover) orderRecover.disabled = this.busy || !this.assets || !this.orderPending;
    }
    /** 导出当前 TapTap 本机军需状态；233 没有本机钱包，返回 null。 */
    exportLocalBackup() {
        if (!this.tap) return null;
        try {
            const text = readSaveText('tapCommerce');
            if (typeof text !== 'string' || !text) return null;
            const state = JSON.parse(text);
            return isValidTapCommerceBackup(state) ? state : null;
        } catch (_) {
            return null;
        }
    }
    /** 导入整份 TapTap 本机军需；233 忽略（其钱包在服务端）。成功保存会触发云同步。 */
    restoreLocalBackup(state) {
        if (!this.tap) return { ok: true, ignored: true };
        if (!isValidTapCommerceBackup(state)) return { ok: false, reason: '本机军需格式不正确，原数据未改动。' };
        if (!saveJson('tapCommerce', state)) return { ok: false, reason: '本机军需保存失败，请释放存储空间后重试。' };
        return { ok: true };
    }
    // 手动/延迟云存档恢复、或备份导入后：重读本地军需/广告额度/pending 与钱包目录，避免继续显示旧余额。
    // 云档是整份 last-write-wins；这里只负责刷新当前会话的缓存，不参与服务端钱包对账。
    refreshAfterCloudRestore() {
        if (this.destroyed) return;
        // 正在播放广告/请求中时不抢跑；等当前操作收尾后重试一次。
        if (this.busy || (this.shop && this.shop.busy)) {
            if (!this.refreshTimer) {
                this.refreshTimer = setTimeout(() => { this.refreshTimer = 0; this.refreshAfterCloudRestore(); }, 500);
            }
            return;
        }
        this.reloadLocalState();
        // 先清空本会话快照，防止用户看到/操作恢复前的旧钱包与旧目录；随后重新连接。
        this.assets = null;
        this.wallet = null;
        this.catalog = null;
        this.assetSession = null;
        this.assetAccountMatches = true;
        if (this.shop) this.shop.ready = false;
        this.note = '云存档或备份已恢复，正在重新读取军需…';
        void this.start();
        void this.shop.start();
        if (this.hall) this.render();
    }
    destroy() {
        this.destroyed = true;
        if (this.refreshTimer) { clearTimeout(this.refreshTimer); this.refreshTimer = 0; }
        this.shop.destroy();
        [this.hall, this.battle].forEach(el => { if (el) { el.removeEventListener('click', this.click); el.remove(); } });
        if (this.dialog) this.dialog.remove();
        if (this.assets && typeof this.assets.disconnect === 'function') {
            try { void this.assets.disconnect().catch(() => {}); } catch (_) { /* 渠道断开失败不影响销毁 */ }
        }
    }
}
