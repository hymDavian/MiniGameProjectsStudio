// 王城征募页签：招募入口、保底进度与记录。TapTap 渠道券从本机军需扣除；233 渠道券由服务器扣除。
import { loadJson, saveJson } from '../../core/save.js';
import { normalizeMeta } from '../../config/campaignExpansion.js';
import { saveProgress } from '../../systems/progress.js';
import { GACHA_POOL, applyResult, pityInfo, rollOne, heroName } from '../../systems/gacha.js';
import { metaWhitelistOf } from '../../config/factions/registry.js';
import { showGachaStage } from './GachaStage.js';

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isTaptap = () => typeof window !== 'undefined' && window.__PM_PLATFORM__ === 'taptap';
// shared/platform commerce 成功返回 {ok:true,...原结果}；能力缺失/未绑定返回 {ok:false,reason}。
// 后者按明确失败抛出，避免把“没有扣券”的结果当成成功去发招募奖励。
function requireOk(result, fallback = 'commerce_unavailable') {
    if (!result || result.ok === false) {
        const error = new Error((result && result.reason) || fallback);
        error.code = (result && result.reason) || fallback;
        error.outcomeUnknown = false;
        throw error;
    }
    return result;
}
const drawRequestId = () => 'crown_draw_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12) + '_op';
const DRAW_CODES = [GACHA_POOL.single.code, GACHA_POOL.ten.code];

export class CampaignGacha {
    constructor(owner) {
        this.owner = owner;
        this.busy = false;
        this.note = '';
        this.sig = '';
        this.reloadPending();
    }
    /** 云恢复/备份导入后重新读取待确认招募请求；pendingDraw 不进云档，只保留在本机。 */
    reloadPending() {
        this.pending = loadJson('pendingDraw', null);
        if (this.pending && (!/^[A-Za-z0-9_-]{16,80}$/.test(this.pending.requestId) || DRAW_CODES.indexOf(this.pending.code) === -1)) this.pending = null;
    }
    say(text) { this.note = text || ''; this.owner.note = this.note; }
    handles(type, b) {
        if (type === 'gacha-draw-1') { this.draw(GACHA_POOL.single); return true; }
        if (type === 'gacha-draw-10') { this.draw(GACHA_POOL.ten); return true; }
        if (type === 'gacha-recover') { this.recover(); return true; }
        return false;
    }
    tickets() {
        const items = this.owner.wallet && Array.isArray(this.owner.wallet.items) ? this.owner.wallet.items : [];
        const item = items.find(x => x.kind === 'item' && x.key === 'draw_ticket');
        return item ? Math.max(0, Math.floor(Number(item.amount) || 0)) : 0;
    }
    ruleVersion(code) {
        const rules = this.owner.catalog && Array.isArray(this.owner.catalog.rules) ? this.owner.catalog.rules : [];
        const rule = rules.find(x => x.code === code && x.kind === 'consume');
        return rule ? Number(rule.version) || 1 : 1;
    }
    draw(option) {
        const owner = this.owner;
        if (this.busy || owner.busy) return;
        if (!owner.assets || !owner.catalog) { this.say('军需尚未连接：先点「资产」页签的连接军需，再回来招募。'); owner.render(); return; }
        if (this.pending) { this.say('上次招募扣券结果待确认，请先点「查询上次招募」。'); owner.render(); return; }
        const have = this.tickets();
        if (have < option.tickets) { this.say('招募券不足：需要 ' + option.tickets + ' 张，当前 ' + have + ' 张。可在「商品」页签用宝石兑换。'); owner.render(); return; }
        const tap = isTaptap();
        owner.confirm(option.count === 1 ? '招募 1 次' : '招募 10 次',
            '消耗 ' + option.tickets + ' 张招募券，立即招募 ' + option.count + ' 次。'
                + (tap ? '券从本机军需扣除，取消不扣券。' : '券由服务器扣除，取消不扣券。'),
            () => this.run(option));
    }
    async run(option) {
        const owner = this.owner;
        const pending = { requestId: drawRequestId(), code: option.code };
        if (!saveJson('pendingDraw', pending)) { this.say('无法保存招募请求，没有提交扣券。'); owner.render(); return; }
        this.pending = pending;
        this.busy = true; owner.busy = true; owner.render();
        try {
            const receipt = requireOk(await owner.assets.consume(option.code, pending.requestId, this.ruleVersion(option.code)));
            this.pending = null; saveJson('pendingDraw', null);
            const results = this.settle(option.count, receipt && receipt.operationId);
            try { owner.wallet = requireOk(await owner.assets.wallet()); } catch (_) { /* 余额刷新失败不改已完成的招募 */ }
            if (!results.length) { this.say('这次扣券回执已经结算过，不重复发放结果。'); return; }
            this.say('招募完成：' + results.map(r => r.name + (r.amount > 1 ? '×' + r.amount : '')).join('、') + '。');
            showGachaStage(owner.root, results, { pool: GACHA_POOL.name });
        } catch (error) {
            if (error && error.outcomeUnknown === false) {
                this.pending = null; saveJson('pendingDraw', null);
                this.say('招募未完成：券没有扣，检查券数后可重试。');
            } else this.say('招募结果待确认：请点「查询上次招募」，不会重复扣券。');
        } finally { this.busy = false; owner.busy = false; owner.render(); }
    }
    settle(count, operationId) {
        const progress = this.owner.app.progress;
        const meta = progress.meta = normalizeMeta(progress.meta, metaWhitelistOf(progress.factionId));
        const gacha = meta.gacha;
        if (operationId && gacha.ops.indexOf(operationId) !== -1) return [];
        if (operationId) { gacha.ops.push(operationId); if (gacha.ops.length > 50) gacha.ops.shift(); }
        const results = [];
        for (let i = 0; i < count; i++) results.push(applyResult(progress, rollOne(progress)));
        saveProgress(progress);
        return results;
    }
    async recover() {
        const owner = this.owner;
        if (!owner.assets || !this.pending || this.busy) return;
        this.busy = true; owner.busy = true; owner.render();
        try {
            const result = requireOk(await owner.assets.operation(this.pending.requestId));
            if (result && result.completed && result.result) {
                const count = this.pending.code === GACHA_POOL.ten.code ? GACHA_POOL.ten.count : GACHA_POOL.single.count;
                const opId = result.result.operationId || this.pending.requestId;
                this.pending = null; saveJson('pendingDraw', null);
                const results = this.settle(count, opId);
                try { owner.wallet = requireOk(await owner.assets.wallet()); } catch (_) { /* 原回执已确认 */ }
                if (results.length) {
                    this.say('上次招募已确认完成，结果已结算。');
                    showGachaStage(owner.root, results, { pool: GACHA_POOL.name });
                } else this.say('上次招募的结果已经结算过，不重复发放。');
            } else this.say('原招募请求暂未确认，保留同一请求号，不会重复扣券。');
        } catch (_) { this.say('查询暂未成功，原招募请求已保留。'); } finally { this.busy = false; owner.busy = false; owner.render(); }
    }
    render(host) {
        if (!host || this.owner.destroyed) return;
        const owner = this.owner;
        const progress = owner.app.progress;
        const meta = normalizeMeta(progress.meta, metaWhitelistOf(progress.factionId));
        const info = pityInfo(progress);
        const tickets = this.tickets();
        const history = meta.gacha.history.slice().reverse().slice(0, 6);
        const busy = this.busy || owner.busy;
        // 卡池英雄名按当前阵营取，不写死铁冠的枪骑·赛琳。
        const featured = heroName('', progress.factionId);
        const html = `<div class="cc-line" data-gacha-tickets>招募券 ${tickets} 张 · 距离保底还差 ${info.left} 抽（第 ${info.pulls} 抽已累计）</div>
            <p class="cc-hint">${esc(GACHA_POOL.name)}：史诗英雄池「${esc(featured)}」基础 2%（优先抽未拥有的英雄），第 ${GACHA_POOL.pity.softStart + 1} 抽起每抽 +2%，第 ${GACHA_POOL.pity.hard} 抽必出，保底计数跨期保留。</p>
            <p class="cc-hint">没抽到英雄时按下面的权重给一项（合计 100%）：${GACHA_POOL.fillers.map(f => (f.tier === 'rare' ? '精良 ' : '') + esc(f.name) + ' ×' + f.amount + '（' + f.weight + '%）').join('、')}。</p>
            <p class="cc-hint">所得战勋、材料、熟练都进「成长」页继续强化，不进单局。</p>
            <div class="cc-actions">
                <button type="button" data-commerce="gacha-draw-1" ${busy || this.pending ? 'disabled' : ''}>招募 1 次（1 张券）</button>
                <button type="button" data-commerce="gacha-draw-10" ${busy || this.pending ? 'disabled' : ''}>招募 10 次（10 张券）</button>
            </div>
            ${this.pending ? '<div class="cc-actions"><button type="button" data-commerce="gacha-recover">查询上次招募</button></div>' : ''}
            <p class="cc-hint" data-gacha-note role="status"></p>
            <p class="cc-line">最近招募记录</p>
            <div class="cc-list">${history.map(h => `<p class="cc-card"><b>${esc(h.name)}</b><span>${h.amount > 1 ? '×' + h.amount : ''}</span></p>`).join('') || '<p class="cc-hint">还没有招募记录。</p>'}</div>
            <p class="cc-hint">${isTaptap() ? '招募券保存在本机军需并随云存档同步（整份存档取较新一份）；保底进度、结果与记录在本机结算。' : '招募券由服务器保管与扣除；保底进度、结果与记录在本机结算；'}英雄加入后可在大厅英雄页签选择出战。</p>`;
        if (this.sig !== html) { host.innerHTML = html; this.sig = html; }
        const noteEl = host.querySelector('[data-gacha-note]');
        if (noteEl) noteEl.textContent = this.note;
    }
}
