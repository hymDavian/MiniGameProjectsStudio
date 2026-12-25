// 主菜单：图鉴 + 周常挑战（V4+ 长线容器 UI）
import { UiComponent } from '../componentBase.js';
import { loadGlobalMeta, saveGlobalMeta, loadFactionProgress } from '../../systems/progressService.js';
import {
    backfillCodex, codexTotals, weeklyChallengePayload, touchWeeklyWeek, weekIdOf,
} from '../../systems/metaContainers.js';
import { listFactions } from '../../config/factions/registry.js';
import { MAP_ARCHETYPES } from '../../config/randomBattleMapPool.js';
import { listBiomes, listPaceOptions } from '../../config/randomBattleMapPool.js';
import { publicAsset } from '../publicAsset.js';

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class MetaContainersUi extends UiComponent {
    constructor(app) {
        super('iron-crown.meta-containers', {});
        this.app = app;
        this.open = false;
        this.tab = 'codex';
    }
    createElement() {
        const el = document.createElement('div');
        el.className = 'meta-layer';
        el.innerHTML = `
            <section class="cc-hall" id="meta-hall" data-ui-id="meta.hall" hidden>
                <header class="cc-hall-top">
                    <span class="cc-crest" aria-hidden="true">&#9878;</span>
                    <b class="cc-hall-name">图鉴 · 周常</b>
                    <p class="cc-hall-summary" id="meta-hall-summary">收集进度与本周挑战</p>
                    <button class="cc-close" id="meta-hall-close" type="button" aria-label="返回主菜单">\u2715</button>
                </header>
                <div class="meta-hall-tabs" role="tablist" aria-label="档案分页">
                    <button type="button" class="meta-tab is-active" data-meta-tab="codex" role="tab">图鉴</button>
                    <button type="button" class="meta-tab" data-meta-tab="weekly" role="tab">周常</button>
                </div>
                <div class="meta-hall-body" id="meta-hall-body"></div>
                <footer class="cc-hall-foot" id="meta-hall-foot">
                    <button class="cc-primary" id="meta-weekly-start" type="button" data-ui-id="meta.weekly_start" hidden>开始本周挑战</button>
                </footer>
            </section>`;
        return el;
    }
    mount(parent) {
        super.mount(parent);
        const hall = this.el.querySelector('#meta-hall');
        if (hall) hall.style.backgroundImage = 'url("' + publicAsset('images/bg/generated_20261220_113716_45ef49.webp') + '")';
        this.els = {
            hall,
            body: this.el.querySelector('#meta-hall-body'),
            summary: this.el.querySelector('#meta-hall-summary'),
            foot: this.el.querySelector('#meta-hall-foot'),
            weeklyStart: this.el.querySelector('#meta-weekly-start'),
        };
        const onClick = event => {
            const button = event.target.closest('button');
            if (!button || !this.el.contains(button)) return;
            if (button.id === 'meta-hall-close') {
                this.open = false;
                this.render();
                return;
            }
            if (button.dataset.metaTab) {
                this.tab = button.dataset.metaTab;
                this.render();
                return;
            }
            if (button.id === 'meta-weekly-start') {
                const global = loadGlobalMeta();
                touchWeeklyWeek(global);
                saveGlobalMeta(global);
                const payload = weeklyChallengePayload(global);
                this.open = false;
                this.render();
                this.app.events.emit('random:start', payload);
                return;
            }
        };
        this.el.addEventListener('click', onClick);
        this.disposers.push(() => this.el.removeEventListener('click', onClick));
        this.disposers.push(this.app.events.on('meta:open', () => {
            this.open = true;
            this.syncCodex();
            this.render();
        }));
        this.disposers.push(this.app.events.on('faction:changed', () => { if (this.open) this.render(); }));
        this.disposers.push(this.app.state.subscribe(() => this.render()));
        return this;
    }
    factionRows() {
        return listFactions().filter(f => f.playable !== false).map(f => ({
            id: f.id,
            name: f.name || f.id,
            config: f.config || {},
            progress: loadFactionProgress(f.id),
        }));
    }
    syncCodex() {
        const global = loadGlobalMeta();
        backfillCodex(global, this.factionRows());
        saveGlobalMeta(global);
    }
    renderCodex(global, rows, totals) {
        const lines = [];
        lines.push('<div class="meta-summary-card">'
            + '<b class="meta-summary-title">全族收集进度</b>'
            + '<div class="meta-summary-grid">'
            + '<div class="meta-stat-pill"><span>关卡</span><b>' + totals.levelsUnlocked + '/' + totals.levelsTotal + '</b></div>'
            + '<div class="meta-stat-pill"><span>英雄</span><b>' + totals.heroesUnlocked + '/' + totals.heroesTotal + '</b></div>'
            + '<div class="meta-stat-pill"><span>兵种</span><b>' + totals.unitsUnlocked + '/' + totals.unitsTotal + '</b></div>'
            + '</div></div><div class="meta-faction-grid">');
        rows.forEach(row => {
            const chapters = row.config.campaign && Array.isArray(row.config.campaign.chapters) ? row.config.campaign.chapters : [];
            const heroes = row.config.heroes && typeof row.config.heroes === 'object' ? Object.entries(row.config.heroes) : [];
            const units = row.config.units && typeof row.config.units === 'object' ? Object.entries(row.config.units).filter(([id]) => id !== 'worker') : [];
            lines.push('<section class="meta-faction meta-faction-card"><h3 class="meta-faction-name">' + esc(row.name) + '</h3>');
            if (chapters.length) {
                lines.push('<p class="cc-eyebrow">关卡</p><ul class="meta-list">');
                chapters.forEach(l => {
                    const on = global.codex.levels[row.id + ':' + l.id];
                    lines.push('<li class="' + (on ? 'is-on' : 'is-off') + '">' + esc(l.name || ('第 ' + l.id + ' 关')) + '</li>');
                });
                lines.push('</ul>');
            }
            if (heroes.length) {
                lines.push('<p class="cc-eyebrow">英雄</p><ul class="meta-list meta-list-compact">');
                heroes.forEach(([id, def]) => {
                    const on = global.codex.heroes[row.id + ':' + id];
                    lines.push('<li class="' + (on ? 'is-on' : 'is-off') + '">' + esc((def && def.name) || id) + '</li>');
                });
                lines.push('</ul>');
            }
            if (units.length) {
                lines.push('<p class="cc-eyebrow">兵种</p><ul class="meta-list meta-list-compact">');
                units.forEach(([id, def]) => {
                    const on = global.codex.units[row.id + ':' + id];
                    lines.push('<li class="' + (on ? 'is-on' : 'is-off') + '">' + esc((def && def.name) || id) + '</li>');
                });
                lines.push('</ul>');
            }
            lines.push('</section>');
        });
        lines.push('</div>');
        return lines.join('');
    }
    renderWeekly(global) {
        const w = global.weekly || {};
        const payload = weeklyChallengePayload(global);
        const arch = MAP_ARCHETYPES[payload.mapArchetype] || MAP_ARCHETYPES.standard;
        const biomeName = (listBiomes().find(b => b.id === payload.biome) || { name: payload.biome }).name;
        const paceName = (listPaceOptions().find(p => p.id === payload.pace) || { name: payload.pace }).name;
        return ''
            + '<div class="meta-weekly-card">'
            + '<b class="meta-summary-title">本周挑战</b>'
            + '<div class="meta-summary-line"><span>周标识</span><b>' + esc(w.weekId || weekIdOf()) + '</b></div>'
            + '<p class="cc-hint meta-weekly-hint">固定种子随机对战；敌方 2 营、龟守性格；胜利后按击杀/拆建筑/用时计分，本周内可重复刷最高分。</p>'
            + '<div class="meta-summary-line"><span>地图组合</span><b>' + esc(arch.name) + ' · ' + esc(biomeName) + '</b></div>'
            + '<div class="meta-summary-line"><span>节奏 / 种子</span><b>' + esc(paceName) + ' · #' + payload.seed + '</b></div>'
            + '<div class="meta-summary-line meta-stats"><span>得分</span><b>最高 ' + (Number(w.bestScore) || 0)
            + (w.lastScore ? ' · 上局 ' + w.lastScore : '') + '</b></div>'
            + '</div>';
    }
    render() {
        if (!this.els || !this.els.hall) return;
        const menu = this.app.state.is('menu');
        this.els.hall.hidden = !(this.open && menu);
        document.documentElement.classList.toggle('meta-hall-open', this.open && menu);
        if (!this.open || !menu) return;
        const global = loadGlobalMeta();
        touchWeeklyWeek(global);
        const rows = this.factionRows();
        const totals = codexTotals(global, rows);
        Array.prototype.forEach.call(this.el.querySelectorAll('.meta-tab'), tab => {
            tab.classList.toggle('is-active', tab.dataset.metaTab === this.tab);
        });
        if (this.tab === 'weekly') {
            this.els.body.innerHTML = this.renderWeekly(global);
            this.els.weeklyStart.hidden = false;
            putText(this.els.summary, '周常挑战 · 本周最高 ' + (Number(global.weekly && global.weekly.bestScore) || 0));
        } else {
            this.els.body.innerHTML = this.renderCodex(global, rows, totals);
            this.els.weeklyStart.hidden = true;
            putText(this.els.summary, '图鉴收集 · 关卡 ' + totals.levelsUnlocked + '/' + totals.levelsTotal);
        }
    }
}

function putText(el, value) {
    if (el && el.textContent !== value) el.textContent = value;
}