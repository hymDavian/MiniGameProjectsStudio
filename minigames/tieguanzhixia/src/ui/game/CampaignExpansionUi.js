// 成长与队伍界面：全部收进大厅与战场抽屉的分区卡片，长列表分页显示，不使用滚动容器。
import { HERO_ARCHETYPES, TECH_LINES, UNIT_TYPES } from '../../config/campaign.js';
import { SLOT_NAMES, SKILL_NAMES, gearDefinition, normalizeMeta, RANK_RULES, rankName, SMELT_RULES, OVERFLOW_RULES, SLOT_UPGRADE_RULES, slotUpgradeCost } from '../../config/campaignExpansion.js';
import { metaAction, nearOwnedPoint, heroEngaged, forgeBlockers } from '../../systems/campaignRoster.js';
import { heroUnlocked, saveProgress, importProgressBackup, rankState, buyRank, smeltMaterials } from '../../systems/progress.js';
import { getSaveStatus } from '../../core/save.js';
import { collectionSummary } from '../../systems/campaignCollection.js';
import { createPager } from './panelPager.js';

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const button = (text, action, attrs = '', disabled = false) => `<button type="button" data-ce-action="${action}" ${attrs} ${disabled ? 'disabled' : ''}>${esc(text)}</button>`;
const name = id => HERO_ARCHETYPES[id] ? HERO_ARCHETYPES[id].name : '无';
const itemName = item => { const d = gearDefinition(item.definition); return d ? d.name : '未知装备'; };
const setText = (el, text) => { if (el && el.textContent !== String(text)) el.textContent = String(text); };
const chips = list => '<div class="cc-chips" data-chip-group>' + list.map((item, i) => `<button type="button" class="cc-chip${i === 0 ? ' is-active' : ''}" data-chip="${item[0]}">${item[1]}</button>`).join('') + '</div>';
const chipBody = (key, html, open) => `<div class="cc-chip-body${open ? ' is-open' : ''}" data-chip-body="${key}">${html}</div>`;

export class CampaignExpansionUi {
    constructor(app, config) {
        this.app = app;
        this.config = config;
        this.timer = 0;
        this.signatures = {};
        this.note = '';
        this.heroChoice = '';
        this.techChoice = 'arms-1';
        this.replace = -1;
        this.disposers = [];
    }
    mount(root) {
        this.root = root;
        const slot = sel => root.querySelector(sel);
        const box = (cls, id, parent) => { const el = document.createElement('div'); el.className = cls; if (id) el.id = id; if (parent) parent.appendChild(el); return el; };

        // 大厅：每块内容进对应分区，不再拼成一张长卡片。
        this.hallHero = box('ce-block', 'campaign-hall-hero', slot('[data-hall-slot="hero"]'));
        this.hallGrowth = box('ce-block', 'campaign-hall-growth', slot('[data-hall-slot="growth"]'));
        this.hallArchive = box('ce-block', 'campaign-hall-archive', slot('[data-hall-slot="archive"]'));
        this.hallSystem = box('ce-block', 'campaign-hall-system', slot('[data-hall-slot="system"]'));
        // 战场：英雄抽屉
        this.battle = box('ce-battle', 'campaign-expansion', slot('[data-hud-slot="hero"]'));

        this.refs = {};
        this.pagers = {};
        this.buildBattleShell();
        this.buildHallShells();
        this.noteEl = root.querySelector('#campaign-action-note');

        this.onClick = e => {
            const b = e.target.closest('[data-ce-action]');
            if (!b || b.disabled) return;
            const action = b.dataset.ceAction;
            if (action === 'save') { saveProgress(this.app.progress); this.setNote(getSaveStatus().message || '进度已保存。'); return; }
            if (action === 'export') {
                const blob = new Blob([JSON.stringify(this.app.progress, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob), a = document.createElement('a');
                a.href = url; a.download = '铁冠之下-进度备份.json'; a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                this.setNote('已导出免费进度备份；不含付费资产或凭据。');
                return;
            }
            if (action === 'tech-priority') { this.app.events.emit('campaign:tech-priority', { id: this.techChoice }); return; }
            if (action === 'rank-up') {
                const result = buyRank(this.app.progress);
                this.setNote(result.ok ? '军功升到第 ' + result.rank + ' 阶「' + rankName(result.rank) + '」，消耗 ' + result.cost + ' 战勋；全体部队与英雄攻击、生命再 +' + Math.round(RANK_RULES.perRank * 1000) / 10 + '%，下一局出征生效。' : result.reason);
                this.signatures = {};
                return;
            }
            if (action === 'smelt') {
                const result = smeltMaterials(this.app.progress, b.dataset.value === 'all' ? 'all' : 1);
                this.setNote(result.ok ? '熔炼 ' + result.used + ' 份锻造材料，换得 ' + result.gained + ' 战勋。' : result.reason);
                this.signatures = {};
                return;
            }
            const data = { id: b.dataset.id, hero: b.dataset.hero || this.heroChoice || this.app.store.get().heroId, key: b.dataset.key, slot: b.dataset.slot, role: b.dataset.role, value: b.dataset.value, replace: this.replace };
            if (['study', 'engrave', 'threat', 'standby', 'default-role', 'title', 'slot-upgrade'].indexOf(action) !== -1) { this.setNote(metaAction(this.app.progress, action, data)); this.signatures = {}; return; }
            this.app.events.emit('campaign:extension', Object.assign({ action }, data));
            this.signatures = {};
        };
        this.onChange = e => {
            if (e.target.dataset.ceAudio) { this.app.audio.configure(e.target.dataset.ceAudio, e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value) / 100); return; }
            if (e.target.dataset.ceImport) {
                const file = e.target.files && e.target.files[0];
                if (!file) return;
                if (file.size > 2097152) { this.setNote('备份文件过大，未导入。'); return; }
                const reader = new FileReader();
                reader.onload = () => {
                    try {
                        const result = importProgressBackup(JSON.parse(reader.result));
                        this.setNote(result.ok ? '备份已导入，关卡与成长已恢复；不导入任何付费余额。' : result.reason);
                        this.signatures = {};
                        this.app.events.emit('campaign:menu');
                    } catch (_) { this.setNote('不是可读取的游戏备份，原进度未改动。'); }
                };
                reader.onerror = () => { this.setNote('备份文件读取失败，原进度未改动。'); };
                reader.readAsText(file);
                return;
            }
            if (e.target.dataset.ceSelect === 'hero') this.heroChoice = e.target.value;
            if (e.target.dataset.ceSelect === 'tech') this.techChoice = e.target.value;
            if (e.target.dataset.ceSelect === 'replace') this.replace = Number(e.target.value);
            this.signatures = {};
        };
        root.addEventListener('click', this.onClick);
        root.addEventListener('change', this.onChange);
        this.disposers.push(this.app.events.on('campaign:settled', () => { this.signatures = {}; }));
        return this;
    }
    // 固定骨架只建一次，之后只改文字与列表，避免每帧重建控件导致操作中断。
    buildBattleShell() {
        const el = this.battle;
        el.innerHTML = chips([['team', '队伍'], ['gear', '技能装备'], ['bag', '背包'], ['camp', '营地'], ['forge', '锻造']])
            + chipBody('team', `<p class="cc-line" id="campaign-stage-state">阶段：部署</p>
                <p class="cc-hint" id="campaign-stage-brief"></p>
                <p class="cc-line" id="campaign-chapter"></p>
                <p class="cc-line" id="campaign-roster-line"></p>
                <p class="cc-line" id="campaign-officer-line"></p>
                <p class="cc-line" id="campaign-aura-line"></p>
                <div class="cc-actions" id="campaign-swap-actions"></div>`, true)
            + chipBody('gear', `<p class="cc-line" id="campaign-skill-line"></p>
                <label class="cc-field">操作英雄<select data-ce-select="hero" id="campaign-roster-hero"></select></label>
                <div class="cc-actions" id="campaign-skill-actions"></div>
                <div class="cc-list" id="campaign-equipment-rows"></div>`)
            + chipBody('bag', `<p class="cc-line" id="campaign-bag-title"></p>
                <div class="cc-list" id="campaign-bag-list"></div>
                <div class="cc-actions" id="campaign-drop-actions"></div>
                <p class="cc-hint" id="campaign-bag-note"></p>`)
            + chipBody('camp', `<p class="cc-line" id="campaign-camp-state"></p>
                <p class="cc-hint" id="campaign-camp-note"></p>
                <div class="cc-actions" id="campaign-camp-actions"></div>`)
            + chipBody('forge', `<p class="cc-line" id="campaign-forge-state"></p>
                <div class="cc-list" id="campaign-blueprint-list"></div>
                <label class="cc-field">优先研究<select data-ce-select="tech" id="campaign-tech-choice"></select></label>
                <div class="cc-actions" id="campaign-forge-actions"></div>
                <p class="cc-hint">只调整后续排程，先满足前置与材料，不吞在建工程。</p>`);
        el.querySelectorAll('[id]').forEach(node => { this.refs[node.id] = node; });
        this.pagers.bag = createPager(this.refs['campaign-bag-list'], { size: 2, label: '背包' });
        this.pagers.blueprints = createPager(this.refs['campaign-blueprint-list'], { size: 6, label: '图纸' });
    }
    buildHallShells() {
        // 大厅英雄页的出战/副官/岗位选择已由 CampaignUi 的卡片与右侧立绘位承接，这里不再重复渲染。
        this.hallHero.innerHTML = '';
        this.hallGrowth.innerHTML = chips([['mastery', '熟练'], ['study', '进修'], ['engrave', '铭刻'], ['slot', '装备强化'], ['rank', '军功'], ['threat', '周目']])
            + chipBody('mastery', '<p class="cc-hint">英雄：打赢一关 +1 熟练（满级 10 级，每级攻击与生命 +1.5%）。兵种：参战取胜后按击杀与存活单位累计熟练，每 20 点升 1 星（满级 5 星，每星攻防 +3%）。</p>'
                + '<p class="cc-hint">满级/满星后继续拿到的熟练自动折成战勋，可去「军功」页升阶，不作废。</p>'
                + '<div class="cc-grid" id="campaign-mastery-grid"></div>', true)
            + chipBody('study', '<div class="cc-list" id="campaign-study-list"></div>')
            + chipBody('engrave', `<div id="campaign-replace-box"></div>
                <div class="cc-list" id="campaign-engrave-list"></div>
                <div class="cc-list" id="campaign-hall-blueprints"></div>
                <p class="cc-hint" id="campaign-material-note"></p>`)
            + chipBody('slot', `<p class="cc-hint">在大厅提前强化武器/护甲/饰品三个槽位：局内捡到对应槽位装备自动套用该等级，每档攻击/生命 +${Math.round(SLOT_UPGRADE_RULES.step * 100)}%（移速不吃加成），不设档位上限，材料足够即可一直强化。</p>
                <div class="cc-list" id="campaign-slot-list"></div>`)
            + chipBody('rank', `<p class="cc-line" id="campaign-rank-state"></p>
                <p class="cc-hint">天赋共 18 项，点满以后战勋继续用在这里：升一阶全体部队与英雄攻击、生命各 +0.5%，消耗逐阶递增、没有封顶。</p>
                <div class="cc-actions" id="campaign-rank-actions"></div>
                <p class="cc-line" id="campaign-smelt-state"></p>
                <div class="cc-actions" id="campaign-smelt-actions"></div>
                <p class="cc-hint" id="campaign-rank-note"></p>`)
            + chipBody('threat', `<p class="cc-line" id="campaign-threat-note"></p>
                <div class="cc-actions" id="campaign-threat-actions"></div>
                <p class="cc-hint" id="campaign-threat-progress"></p>`);
        this.hallArchive.innerHTML = chips([['titles', '称号'], ['records', '战绩'], ['history', '战史']])
            + chipBody('titles', `<p class="cc-line" id="campaign-next-unlock"></p>
                <p class="cc-line" id="campaign-collection-summary"></p>
                <p class="cc-line" id="campaign-title-state"></p>
                <p class="cc-hint">称号只供展示，不加战力、不影响通关；其中 3 个可在军需用宝石兑换，其余靠战役成就解锁。</p>
                <div class="cc-list" id="campaign-title-list"></div>
                <div class="cc-actions" id="campaign-title-actions"></div>`, true)
            + chipBody('records', '<p class="cc-hint" id="campaign-total-line"></p><div class="cc-list" id="campaign-record-list"></div>')
            + chipBody('history', '<div class="cc-list" id="campaign-history-list"></div>');
        this.hallSystem.innerHTML = `<div class="cc-grid cc-audio">
                <label class="cc-field"><input type="checkbox" data-ce-audio="muted"> 静音</label>
                <label class="cc-field">配乐音量<input type="range" min="0" max="100" data-ce-audio="music"></label>
                <label class="cc-field">音效音量<input type="range" min="0" max="100" data-ce-audio="sfx"></label>
            </div>
            <p class="cc-hint">首次触摸后启用，切后台暂停；不支持音频时不影响战役。</p>
            <p class="cc-hint" id="campaign-save-note"></p>
            <div class="cc-actions">${button('重试保存当前进度', 'save')}${button('导出免费进度备份', 'export')}</div>
            <label class="cc-field">导入此前导出的进度备份<input type="file" accept=".json,application/json" data-ce-import="true"></label>
            <p class="cc-hint">只恢复免费战役与成长，付费资产始终从服务器读取。</p>`;
        [this.hallHero, this.hallGrowth, this.hallArchive, this.hallSystem].forEach(node => node.querySelectorAll('[id]').forEach(child => { this.refs[child.id] = child; }));
        this.pagers.study = createPager(this.refs['campaign-study-list'], { size: 1, label: '进修' });
        this.pagers.engrave = createPager(this.refs['campaign-engrave-list'], { size: 2, label: '铭刻' });
        this.pagers.hallBlueprints = createPager(this.refs['campaign-hall-blueprints'], { size: 6, label: '图纸' });
        this.pagers.title = createPager(this.refs['campaign-title-list'], { size: 6, label: '称号' });
        this.pagers.record = createPager(this.refs['campaign-record-list'], { size: 4, label: '战绩' });
        this.pagers.history = createPager(this.refs['campaign-history-list'], { size: 2, label: '战史' });
        const audio = (this.app.audio && this.app.audio.settings) || { muted: false, music: 0.5, sfx: 0.5 };
        const muted = this.hallSystem.querySelector('[data-ce-audio="muted"]');
        if (muted) muted.checked = Boolean(audio.muted);
        ['music', 'sfx'].forEach(key => {
            const input = this.hallSystem.querySelector('[data-ce-audio="' + key + '"]');
            if (input) input.value = String(Math.round((audio[key] || 0) * 100));
        });
    }
    write(el, html, key) {
        if (!el) return;
        if (this.signatures[key] === html) return;
        if (el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
        el.innerHTML = html;
        this.signatures[key] = html;
    }
    setNote(text) {
        this.note = text || '';
        if (this.noteEl) this.noteEl.textContent = this.note;
    }
    updateFrame(ms) {
        this.timer += ms;
        if (this.timer < 250) return;
        this.timer = 0;
        const w = this.app.store.get(), p = this.app.progress, m = normalizeMeta(p.meta), r = w.roster;
        this.battle.hidden = w.mode !== 'campaign';
        if (w.mode === 'campaign' && r) this.renderBattle(w, r, m);
        if (!this.root.querySelector('#campaign-hall').hidden) this.renderHall(p, m);
    }
    renderBattle(w, r, m) {
        const hero = r.owned.indexOf(this.heroChoice) !== -1 ? this.heroChoice : r.active;
        const e = r.entries[hero];
        const used = Object.keys(e.skills).reduce((n, k) => n + e.skills[k], 0);
        const near = nearOwnedPoint(w) && !heroEngaged(w);
        const marker = w.chapter && w.chapter.marker, dx = marker ? marker.x - w.hero.x : 0, dy = marker ? marker.y - w.hero.y : 0;
        const markerHint = marker && !w.chapter.done ? ' · 地标 ' + marker.name + '，' + ((Math.abs(dx) > 80 ? (dx > 0 ? '东' : '西') : '') + (Math.abs(dy) > 80 ? (dy > 0 ? '南' : '北') : '') || '附近') + '，距离' + Math.round(Math.hypot(dx, dy)) : '';
        setText(this.refs['campaign-stage-state'], w.tactics ? w.tactics.text : '阶段：部署');
        setText(this.refs['campaign-stage-brief'], w.tactics ? w.tactics.brief : '');
        setText(this.refs['campaign-chapter'], '支线：' + (w.chapter ? w.chapter.brief : '—') + markerHint + (w.chapter && w.chapter.done ? '（已完成）' : w.chapter && w.chapter.held ? ' · 已驻守' + Math.floor(w.chapter.held) + '秒' : ''));
        setText(this.refs['campaign-roster-line'], '英雄队伍 · ' + r.level + '级 · 共享经验 ' + r.xp + ' · 出战 ' + name(r.active) + '（射程 ' + Math.round(Number(w.combatConfig && w.combatConfig.heroAttackRange) || 90) + '）');
        setText(this.refs['campaign-officer-line'], '待命 ' + name(r.standby) + ' · ' + (r.role === 'mobile' ? '机动官' : '守备官') + (r.officer && r.officer.down ? '（倒地后撤）' : ''));
        // 换不了人时把卡在哪一条写出来，不再只摆一排置灰的按钮。
        const swapBlock = !r.standby ? '没有待命英雄（解锁或在营地招募一名）' : !nearOwnedPoint(w) ? '要站到己方点位里' : heroEngaged(w) ? '射程内有敌兵正在交手' : '';
        setText(this.refs['campaign-aura-line'], (r.swap ? '换人还需 ' + Math.ceil(r.swap.remaining) + ' 秒' : swapBlock ? '暂时不能换人：' + swapBlock : '可以换人：15 秒或花 1 次国王令') + ' · 光环' + Math.round(Math.min(1, r.fade / 20) * 100) + '%');
        this.write(this.refs['campaign-swap-actions'],
            button('15秒换人', 'swap', '', !near || !r.standby || Boolean(r.swap))
            + button('国王令立即换人', 'swap-instant', '', !near || !r.standby || w.kingOrders <= 0)
            + (r.swap ? button('取消换人', 'cancel-swap') : '')
            + button('带队官守城', 'officer-role', 'data-role="guard"', !r.standby)
            + button('带队官机动', 'officer-role', 'data-role="mobile"', !r.standby), 'swap');

        this.write(this.refs['campaign-roster-hero'], r.owned.map(id => `<option value="${id}" ${hero === id ? 'selected' : ''}>${esc(name(id))}</option>`).join(''), 'heroSelect');
        const select = this.refs['campaign-roster-hero'];
        if (select && !select.contains(document.activeElement)) select.value = hero;
        setText(this.refs['campaign-skill-line'], '可用技能点 ' + Math.max(0, r.level - 1 - used) + ' · 每升一级得 1 点');
        this.write(this.refs['campaign-skill-actions'], Object.keys(SKILL_NAMES).map(key => button(SKILL_NAMES[key] + ' ' + e.skills[key], 'skill', `data-key="${key}" data-hero="${hero}"`, used >= r.level - 1)).join(''), 'skills');
        this.write(this.refs['campaign-equipment-rows'], Object.keys(SLOT_NAMES).map(slot => `<p class="cc-line">${SLOT_NAMES[slot]}：${e.equipment[slot] ? esc(itemName(e.equipment[slot])) : '空'} ${e.equipment[slot] ? button('卸下', 'unequip', `data-slot="${slot}" data-hero="${hero}"`) : ''}</p>`).join(''), 'equipment');

        setText(this.refs['campaign-bag-title'], '本局背包 ' + r.inventory.length + '/24');
        this.write(this.refs['campaign-bag-list'], r.inventory.map(item => {
            const d = gearDefinition(item.definition);
            return `<div class="ce-item"><b>${esc(itemName(item))}</b><small>攻击${Math.round(d.attack * 100)}% · 生命${Math.round(d.health * 100)}% · 移速${Math.round(d.speed * 100)}%</small>`
                + `<div class="cc-actions">${button('装备', 'equip', `data-id="${item.id}" data-hero="${hero}"`)}${button('出售', 'sell', `data-id="${item.id}"`)}</div></div>`;
        }).join('') || '<p class="cc-hint">击败敌兵有机会掉落装备，靠近拾取；本局装备不带入下一局，强度按局外对应槽位的强化等级加成。</p>', 'bag');
        this.write(this.refs['campaign-drop-actions'], r.loot.filter(item => Math.hypot(item.x - w.hero.x, item.y - w.hero.y) <= 110).map(item => button('拾取 ' + itemName(item), 'pickup', `data-id="${item.id}"`)).join(''), 'drops');
        setText(this.refs['campaign-bag-note'], '地上待拾取 ' + r.loot.length + ' 件 · 锻造材料 ' + m.materials + ' 份（用于大厅「装备强化」提前升级槽位）');

        const camp = r.camp ? `${r.camp.cleared ? '营地已清理' : '需部队清理营地'}${r.trial ? ' · ' + (r.trial.won ? '试炼胜利，可招募' : `试炼 ${r.trial.defeated}/3 · 余${Math.max(0, Math.ceil(60 - r.trial.elapsed))}秒`) : ''}` : '第二关起开放招募营地';
        setText(this.refs['campaign-camp-state'], camp);
        setText(this.refs['campaign-camp-note'], '营地位置：' + (r.camp ? Math.round(r.camp.x) + ',' + Math.round(r.camp.y) : '—') + '；靠近营地后操作。');
        this.write(this.refs['campaign-camp-actions'],
            button('开始60秒试炼', 'trial', '', !r.camp || !r.camp.cleared || Boolean(r.trial))
            + button('120金招募胜利英雄', 'recruit', '', !r.trial || !r.trial.won)
            + button('待命英雄退队', 'retire', '', !r.standby)
            + button('免费重新招募离队英雄', 'rejoin'), 'camp');

        const forgeBlock = forgeBlockers(w);
        const forgeQueued = r.forgePreference ? m.blueprints.find(b => b.id === r.forgePreference) : null;
        setText(this.refs['campaign-forge-state'], r.forge
            ? (r.forge.remaining <= 0 ? '锻造已完成，背包已满；腾出空位后自动领取' : '正在锻造 ' + itemName(r.forge.item) + ' · 余' + Math.ceil(r.forge.remaining) + '秒')
            : r.forgePreference
                ? ('已排队 ' + (forgeQueued ? itemName(forgeQueued) : '图纸') + '：' + (forgeBlock.length ? '还等 ' + forgeBlock.join('、') : '条件已齐，城主下一拍开工（40金30木20石、25秒）'))
                : ('永久图纸可交城主锻造：40金30木20石、25秒；' + (forgeBlock.length ? '现在缺 ' + forgeBlock.join('、') : '主城与物资都齐，选中图纸就能排队')));
        this.write(this.refs['campaign-blueprint-list'], m.blueprints.map(bp => button('安排锻造 ' + itemName(bp), 'forge', `data-id="${bp.id}"`, Boolean(r.forge))).join('') || '<p class="cc-hint">胜利后从本局装备中铭刻一张图纸。</p>', 'forge');
        const options = TECH_LINES.map(line => `<optgroup label="${line.name}">${line.nodes.map(n => `<option value="${n.id}" ${this.techChoice === n.id ? 'selected' : ''}>${n.name}${w.develop.done.includes(n.id) ? '（完成）' : ''}</option>`).join('')}</optgroup>`).join('');
        this.write(this.refs['campaign-tech-choice'], options, 'tech');
        const techSelect = this.refs['campaign-tech-choice'];
        if (techSelect && !techSelect.contains(document.activeElement)) techSelect.value = this.techChoice;
        this.write(this.refs['campaign-forge-actions'], button('花1次国王令优先安排', 'tech-priority', '', w.kingOrders <= 0) + (r.forgePreference ? button('取消锻造排队', 'forge-cancel') : ''), 'techAction');
        this.pagers.bag.refresh();
        this.pagers.blueprints.refresh();
    }
    renderHall(p, m) {
        const unlocked = Object.keys(HERO_ARCHETYPES).filter(id => heroUnlocked(p, id));
        const d = m.debrief, max = Math.max(p.cleared.length === 9 ? 1 : 0, m.highestThreat);
        const save = getSaveStatus(), collection = collectionSummary(p);
        if (this.noteEl) this.noteEl.textContent = this.note || save.message || '';

        // 英雄页签：出战/副官/岗位已由 CampaignUi 承接，这里不再写待命列表。

        // 成长：熟练
        const heroPct = lv => Math.round(lv * 15) / 10;
        const mastery = unlocked.map(id => {
            const lv = Math.min(10, Number(m.heroMastery[id]) || 0);
            const next = lv >= 10 ? '已满级，再得 1 级折 ' + OVERFLOW_RULES.heroLevelMedals + ' 战勋' : '再胜 1 关 +1 级';
            return `<p class="cc-card"><b>${esc(name(id))}</b><span>熟练 ${lv}/10</span><small>当前 攻击与生命 +${heroPct(lv)}%（每级 +1.5%）</small><small>${next}</small></p>`;
        }).join('')
            + ['shield', 'archer', 'rider', 'wader', 'medic', 'flyer'].map(id => {
                const pts = Math.min(100, Math.round(Number(m.unitMastery[id]) || 0));
                const stars = Math.floor(pts / 20);
                const next = stars >= 5 ? '已满星，每 ' + OVERFLOW_RULES.unitPointsPerMedal + ' 点熟练折 1 战勋' : '下一星还差 ' + ((stars + 1) * 20 - pts) + ' 点熟练';
                return `<p class="cc-card"><b>${UNIT_TYPES[id].name}</b><span>${stars}/5 星 · 熟练 ${pts}/100</span><small>当前 攻防 +${stars * 3}%（每星 +3%）</small><small>${next}</small></p>`;
            }).join('');
        this.write(this.refs['campaign-mastery-grid'], mastery, 'mastery');
        // 成长：进修
        const studies = d && !d.studyDone
            ? unlocked.map(id => `<div class="ce-item"><b>${esc(name(id))}</b><div class="cc-actions">${Object.keys(SKILL_NAMES).map(key => button('进修 ' + SKILL_NAMES[key], 'study', `data-hero="${id}" data-key="${key}"`, ((m.studies[id] || {})[key] || 0) >= 2)).join('')}</div></div>`).join('')
            : '<p class="cc-hint">当前没有待选进修；每次胜利可选一名已解锁英雄，提升一项技能上限。</p>';
        this.write(this.refs['campaign-study-list'], studies, 'study');
        // 成长：铭刻与图纸
        const engravings = d && !d.engravingDone ? d.items.map(item => button('铭刻 ' + itemName(item), 'engrave', `data-id="${item.id}"`)).join('') : '<p class="cc-hint">当前没有待选铭刻；胜利后可将一件本局装备转为永久锻造图纸。</p>';
        this.write(this.refs['campaign-engrave-list'], engravings, 'engrave');
        this.write(this.refs['campaign-replace-box'], m.blueprints.length >= 24
            ? `<label class="cc-field">图鉴已满，明确选择替换项<select data-ce-select="replace"><option value="-1">请选择，不会自动覆盖</option>${m.blueprints.map((bp, i) => `<option value="${i}" ${this.replace === i ? 'selected' : ''}>${esc(itemName(bp))}</option>`).join('')}</select></label>`
            : '', 'replace');
        this.write(this.refs['campaign-hall-blueprints'], m.blueprints.map(bp => `<p class="cc-card"><b>${esc(itemName(bp))}</b></p>`).join('') || '<p class="cc-hint">暂无图纸。</p>', 'hallBlueprints');
        setText(this.refs['campaign-material-note'], '锻造材料 ' + m.materials + ' 份：在「装备强化」页提前升级武器/护甲/饰品槽位；用不完可到「军功」页熔成战勋。');
        // 成长：装备槽位强化（局外永久等级，局内装备自动套用）
        const slotList = ['weapon', 'armor', 'trinket'].map(slot => {
            const lv = m.slotUpgrades[slot] || 0;
            const cost = slotUpgradeCost(lv);
            const blocked = m.materials < cost;
            const cur = Math.round(lv * SLOT_UPGRADE_RULES.step * 100);
            return `<p class="cc-card"><b>${SLOT_NAMES[slot]}</b><span>强化 +${lv}</span><small>当前 攻击/生命 +${cur}%</small><small>下一档需 ${cost} 材料（现有 ${m.materials} 份）</small><div class="cc-actions">${button('强化 +' + (lv + 1) + '（' + cost + ' 材料）', 'slot-upgrade', `data-slot="${slot}"`, blocked)}</div></p>`;
        }).join('');
        this.write(this.refs['campaign-slot-list'], slotList, 'slot');
        // 成长：军功阶（战勋的无限去向）与材料熔炼
        const rank = rankState(p);
        const rankPct = Math.round(rank.rank * RANK_RULES.perRank * 1000) / 10;
        setText(this.refs['campaign-rank-state'], '军功阶 ' + rank.rank + ' 阶 · ' + rankName(rank.rank) + ' · 当前全体部队与英雄攻击、生命 +' + rankPct + '%（每阶 +' + (Math.round(RANK_RULES.perRank * 1000) / 10) + '%）');
        this.write(this.refs['campaign-rank-actions'], button('升到第 ' + (rank.rank + 1) + ' 阶（' + rank.cost + ' 战勋）', 'rank-up', '', !rank.ready), 'rank');
        const smeltBatches = Math.floor(m.materials / SMELT_RULES.materialPer);
        setText(this.refs['campaign-smelt-state'], '锻造材料 ' + m.materials + ' 份 · 每 ' + SMELT_RULES.materialPer + ' 份可熔成 ' + SMELT_RULES.medals + ' 战勋（材料先留着升级槽位，多余再熔炼）。');
        this.write(this.refs['campaign-smelt-actions'],
            button('熔 ' + SMELT_RULES.materialPer + ' 份 → ' + SMELT_RULES.medals + ' 战勋', 'smelt', 'data-value="1"', smeltBatches < 1)
            + button('全部熔炼 → ' + (smeltBatches * SMELT_RULES.medals) + ' 战勋', 'smelt', 'data-value="all"', smeltBatches < 1), 'smelt');
        setText(this.refs['campaign-rank-note'], '持有战勋 ' + (p.medals || 0) + '。天赋点满、熟练满级后的战勋与材料都汇到这里：升阶没有封顶，抽卡和通关拿到的战勋一直有用。');
        // 成长：周目
        setText(this.refs['campaign-threat-note'], '当前选择：威胁 ' + p.threat + '；已开放最高：' + max + '。同一威胁下九关全部完成才开放下一级。');
        this.write(this.refs['campaign-threat-actions'], Array.from({ length: max + 1 }, (_, i) => button('威胁 ' + i, 'threat', `data-value="${i}"`, p.threat === i)).join(''), 'threat');
        setText(this.refs['campaign-threat-progress'], '本周目进度：' + (Object.keys(m.threatBest).map(id => '第' + id + '关 ≥' + m.threatBest[id]).join(' · ') || '暂无'));

        // 收藏：称号
        setText(this.refs['campaign-next-unlock'], collection.next);
        setText(this.refs['campaign-collection-summary'], '英雄 ' + collection.heroes + '/' + collection.heroTotal + ' · 圣物 ' + collection.relics + '/20 · 图纸 ' + m.blueprints.length + '/24');
        setText(this.refs['campaign-title-state'], '称号：' + collection.selected);
        this.write(this.refs['campaign-title-list'], collection.titles.map(t => `<div class="ce-item"><b>${esc(t.name)}</b><small>${esc(t.brief)}</small>${t.unlocked ? button(m.collection.title === t.id ? '已展示' : '展示称号', 'title', `data-id="${t.id}"`, m.collection.title === t.id) : `<small>${t.price ? '宝石 ' + t.price + ' · 军需 → 商品 兑换' : '（未完成）'}</small>`}</div>`).join(''), 'titles');
        this.write(this.refs['campaign-title-actions'], button('不展示称号', 'title', '', !m.collection.title), 'titleAction');
        // 收藏：逐关战绩与战史
        setText(this.refs['campaign-total-line'], '从本版起记录：' + (m.collection.totals.wins || 0) + '胜/' + (m.collection.totals.defeats || 0) + '负 · 累计击败 ' + (m.collection.totals.kills || 0) + ' 名；旧通关照常保留，不伪造旧战史。');
        this.write(this.refs['campaign-record-list'], Object.keys(m.collection.levels).sort((a, b) => Number(a) - Number(b)).map(id => {
            const rec = m.collection.levels[id];
            return `<p class="cc-card"><b>第 ${id} 关</b><span>${rec.wins}胜/${rec.defeats}负</span><small>${rec.bestSeconds ? '最快 ' + rec.bestSeconds + ' 秒 · 王城 ' + rec.bestKeep + '%' : '尚无最佳记录'}${rec.sideDone ? ' · 支线已完成' : ''}</small></p>`;
        }).join('') || '<p class="cc-hint">还没有本版结算记录。</p>', 'records');
        this.write(this.refs['campaign-history-list'], m.collection.history.slice().reverse().map(rec => `<p class="cc-card"><b>第 ${rec.levelId} 关 · ${rec.outcome === 'victory' ? '胜利' : '撤军/战败'}</b><span>${esc(name(rec.hero))} · 威胁${rec.threat} · ${rec.seconds}秒</span><small>王城${rec.keepRate}% · 击败${rec.kills} · 训练${rec.trained} · 损失${rec.lost} · 战勋+${rec.medals}${rec.sideDone ? ' · 支线完成' : ''}</small></p>`).join('') || '<p class="cc-hint">战役结算后自动留存，最多 20 场。</p>', 'history');
        // 设置：存档状态
        setText(this.refs['campaign-save-note'], save.message || '本地存档使用项目隔离，自动保留上一份健康备份。');
        ['study', 'engrave', 'hallBlueprints', 'title', 'record', 'history'].forEach(key => { if (this.pagers[key]) this.pagers[key].refresh(); });
    }
    teardown() {
        this.disposers.splice(0).forEach(fn => fn());
        if (this.root) { this.root.removeEventListener('click', this.onClick); this.root.removeEventListener('change', this.onChange); }
        [this.battle, this.hallHero, this.hallGrowth, this.hallArchive, this.hallSystem].forEach(el => { if (el) el.remove(); });
        Object.keys(this.pagers).forEach(key => { const pager = this.pagers[key]; if (pager && pager.destroy) pager.destroy(); });
    }
}
