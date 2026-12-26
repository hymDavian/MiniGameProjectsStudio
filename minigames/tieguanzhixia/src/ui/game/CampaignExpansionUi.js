// 成长与队伍界面：全部收进大厅与战场抽屉的分区卡片，长列表分页显示，不使用滚动容器。
import { SLOT_NAMES, SKILL_NAMES, gearDefinition, normalizeMeta, RANK_RULES, rankName, SMELT_RULES, OVERFLOW_RULES, SLOT_UPGRADE_RULES, slotUpgradeCost, slotUpgradeMul, INVENTORY_LIMIT, EQUIPMENT_SLOTS, recipesUsingEquipment, recipeById, matchEquipmentRecipe, gearPower, countOwnedEquipment } from '../../config/campaignExpansion.js';
import { resolveHero, heroIdsOf, unitsOf, metaWhitelistOf } from '../../config/factions/registry.js';
import { activeFactionId, factionContent } from './factionData.js';
import { metaAction, nearOwnedPoint, heroEngaged } from '../../systems/campaignRoster.js';
import { heroUnlocked, saveProgress, importProgressBackup, rankState, buyRank, smeltMaterials } from '../../systems/progress.js';
import { getSaveStatus } from '../../core/save.js';
import { createProgressBackup, parseProgressBackup } from './CampaignCommerce.js';
import { collectionSummary } from '../../systems/campaignCollection.js';
import { createPager } from './panelPager.js';
import { gearIconUrl } from './gearIcons.js';
import { rosterLevelSummary, skillPointsLeft } from './rosterXp.js';
import { treasureSummary } from '../../systems/battleTreasureCore.js';

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 导出/导入文案按渠道区分：TapTap 本机军需随备份/云存档；233 付费资产在服务端，不随本机备份。
const isTapPlatform = () => typeof window !== 'undefined' && window.__PM_PLATFORM__ === 'taptap';
const button = (text, action, attrs = '', disabled = false) => `<button type="button" data-ce-action="${action}" ${attrs} ${disabled ? 'disabled' : ''}>${esc(text)}</button>`;
const name = (factionId, id) => (resolveHero(activeFactionId(factionId), id) || {}).name || '无';
// V1.1 局内宝物 loot 带 name（不是 EQUIPMENT 定义），优先读它；持久装备仍走 gearDefinition。
const itemName = item => { if (item && item.name) return item.name; const d = item && gearDefinition(item.definition); return d ? d.name : '未知装备'; };
const itemIcon = item => {
    const d = item ? gearDefinition(item.definition) : null;
    const url = d ? gearIconUrl(d.icon) : '';
    return url ? `<img class="ce-item-ico" src="${esc(url)}" alt="">` : '';
};
const setText = (el, text) => { if (el && el.textContent !== String(text)) el.textContent = String(text); };
const pctText = v => (Number(v) >= 0 ? '+' : '') + Math.round((Number(v) || 0) * 100) + '%';
const gearAttrText = d => '攻击 ' + pctText(d && d.attack) + ' · 生命 ' + pctText(d && d.health) + ' · 移速 ' + pctText(d && d.speed);
const tierOf = value => {
    const d = typeof value === 'string' ? gearDefinition(value) : gearDefinition(value && value.definition);
    return Math.max(1, Number(d && d.tier) || 1);
};
const tierBadge = value => { const tier = tierOf(value); return `<span class="ce-tier ce-tier-${tier}">T${tier}</span>`; };
const countBy = (list, get) => {
    const map = new Map();
    (list || []).forEach(entry => { const key = get(entry); if (key != null) map.set(key, (map.get(key) || 0) + 1); });
    return map;
};
const equippedDefCounts = m => {
    const map = new Map();
    Object.values((m && m.equipment) || {}).forEach(slots => {
        if (!slots) return;
        EQUIPMENT_SLOTS.forEach(slot => { const item = slots[slot]; if (item) map.set(item.definition, (map.get(item.definition) || 0) + 1); });
    });
    return map;
};
// 按持久 id 找已穿戴物品（跨全部英雄）；供槽位点击详情与“已穿戴”状态使用。
const findEquippedItem = (m, itemId) => {
    if (!m || !itemId) return null;
    for (const heroId of Object.keys(m.equipment || {})) {
        const slots = m.equipment[heroId];
        if (!slots) continue;
        for (const slot of EQUIPMENT_SLOTS) {
            const item = slots[slot];
            if (item && item.id === itemId) return { hero: heroId, slot, item };
        }
    }
    return null;
};
// 英雄三槽的实际属性/战力：攻击与生命吃对应槽位的永久强化倍率，移速不吃（与 campaignRoster 结算一致）。
const gearStatsFor = (slots, m) => {
    let attack = 0, health = 0, speed = 0;
    EQUIPMENT_SLOTS.forEach(slot => {
        const item = slots && slots[slot];
        const d = item ? gearDefinition(item.definition) : null;
        if (!d) return;
        const mul = slotUpgradeMul(m && m.slotUpgrades ? m.slotUpgrades[slot] : 0);
        attack += d.attack * mul;
        health += d.health * mul;
        speed += d.speed;
    });
    return { attack, health, speed, power: Math.round(attack * 600 + health * 500 + speed * 400) };
};
// 向上配方：原料状态（背包有/已穿戴/缺少）与能否从背包一键取齐；顺序无关，支持重复原料。
const recipeInfo = (recipe, m) => {
    const inventory = Array.isArray(m && m.inventory) ? m.inventory : [];
    const bagCounts = countBy(inventory, item => item.definition);
    const equipped = equippedDefCounts(m);
    const needCounts = countBy(recipe.ingredients, def => def);
    const rows = Array.from(needCounts.entries()).map(([def, need]) => {
        const d = gearDefinition(def);
        const bagN = bagCounts.get(def) || 0;
        const eqN = equipped.get(def) || 0;
        let state = 'bag', text = '背包有 ×' + bagN;
        if (bagN < need) {
            if (bagN + eqN >= need) { state = 'equipped'; text = '已穿戴 ×' + eqN + '（背包 ' + bagN + '，需先卸下）'; }
            else { state = 'missing'; text = '缺少 ×' + (need - bagN - eqN) + '（背包 ' + bagN + (eqN ? '，已穿戴 ' + eqN : '') + '）'; }
        }
        return { def, name: (d && d.name) || def, need, bagN, eqN, state, text };
    });
    const used = new Set();
    recipe.ingredients.forEach(def => {
        const item = inventory.find(it => it.definition === def && !used.has(it.id));
        if (item) used.add(item.id);
    });
    const lack = [];
    needCounts.forEach((need, def) => {
        const bagN = bagCounts.get(def) || 0;
        if (bagN < need) lack.push(((gearDefinition(def) || {}).name || def) + '×' + (need - bagN));
    });
    return { rows, ids: Array.from(used), ok: lack.length === 0, reason: lack.length ? '背包里缺少原料：' + lack.join('、') + '（已穿戴的需先卸下）' : '' };
};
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
        // 大厅「装备」页的本地状态：选中英雄、选中背包装备、4 个合成槽与提示。
        // 切页签/翻页时保留，只有切族或进度导入才清空；背包数据每帧从 meta 重新读取。
        this.equipHero = '';
        this.equipSelected = '';
        this.battleBagSelected = '';
        this.synthSlots = [];
        this.equipNote = '';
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
            if (action === 'select-battle-bag') { this.battleBagSelected = b.dataset.id || ''; this.signatures = {}; return; }
            if (action === 'save') { saveProgress(this.app.progress); this.setNote(getSaveStatus().message || '进度已保存。'); return; }
            if (action === 'export') {
                // TapTap：把本机军需（宝石/券/称号/广告进度）放进 wrapper 一起导出；233：本机无钱包，只导进度。
                const tapCommerce = isTapPlatform() && this.app.commerce && typeof this.app.commerce.exportLocalBackup === 'function'
                    ? this.app.commerce.exportLocalBackup()
                    : null;
                const backup = createProgressBackup(this.app.progress, tapCommerce);
                const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob), a = document.createElement('a');
                // 备份文件名随当前阵营标题，避免新族导出时仍写铁冠之下。
                const title = factionContent(this.app.progress).title || '进度';
                a.href = url; a.download = title + '-进度备份.json'; a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                this.setNote(tapCommerce
                    ? '已导出进度备份（含 TapTap 本机军需：宝石/券/称号/广告进度）；不含平台凭据。'
                    : (isTapPlatform() ? '已导出进度备份；本机军需暂无数据可导出，不含平台凭据。' : '已导出进度备份；不含服务器宝石/券余额与凭据。'));
                return;
            }
            if (action === 'rank-up') {
                const result = buyRank(this.app.progress);
                this.setNote(result.ok ? '军功升到第 ' + result.rank + ' 阶「' + rankName(result.rank) + '」，消耗 ' + result.cost + ' 战勋；全体部队与英雄攻击、生命再 +' + Math.round(RANK_RULES.perRank * 1000) / 10 + '%，下一局出征生效。' : result.reason);
                this.signatures = {};
                return;
            }
            if (action === 'smelt') {
                const result = smeltMaterials(this.app.progress, b.dataset.value === 'all' ? 'all' : 1);
                this.setNote(result.ok ? '熔炼 ' + result.used + ' 份强化材料，换得 ' + result.gained + ' 战勋。' : result.reason);
                this.signatures = {};
                return;
            }
            // 大厅「装备」页：本地选装/合成槽与 metaAction 写回；战斗内同名 equip/unequip 仍走 campaign:extension。
            if (this.handleEquipmentClick(action, b)) return;
            const data = { id: b.dataset.id, hero: b.dataset.hero || this.heroChoice || this.app.store.get().heroId, key: b.dataset.key, slot: b.dataset.slot, role: b.dataset.role, value: b.dataset.value };
            if (['study', 'threat', 'standby', 'default-role', 'title', 'slot-upgrade'].indexOf(action) !== -1) { this.setNote(metaAction(this.app.progress, action, data)); this.signatures = {}; return; }
            this.app.events.emit('campaign:extension', Object.assign({ action }, data));
            this.signatures = {};
        };
        this.onKeydown = e => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const target = e.target && e.target.matches && e.target.matches('[data-ce-action][role="button"]') ? e.target : null;
            if (!target || target.disabled) return;
            e.preventDefault();
            target.click();
        };
        this.onChange = e => {
            if (e.target.dataset.ceAudio) { this.app.audio.configure(e.target.dataset.ceAudio, e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value) / 100); return; }
            if (e.target.dataset.ceImport) {
                const file = e.target.files && e.target.files[0];
                if (!file) return;
                if (file.size > 2097152) { this.setNote('备份文件过大，未导入。'); return; }
                const reader = new FileReader();
                reader.onload = () => {
                    let raw;
                    try {
                        raw = JSON.parse(reader.result);
                    } catch (_) {
                        this.setNote('不是可读取的游戏备份，原进度未改动。');
                        return;
                    }
                    const parsed = parseProgressBackup(raw);
                    if (!parsed.ok) { this.setNote(parsed.reason); return; }
                    const result = importProgressBackup(parsed.progress);
                    if (!result.ok) {
                        this.setNote(result.reason);
                        this.signatures = {};
                        this.app.events.emit('campaign:menu');
                        return;
                    }
                    // 先恢复进度，再恢复 TapTap 本机军需（233 忽略；其钱包在服务端）。
                    // 整份替换，不逐笔合并；导入成功后会由 progress:imported 触发军需刷新。
                    let commerceNote = '';
                    let restoredTapCommerce = false;
                    if (parsed.tapCommerce) {
                        const commerce = this.app.commerce;
                        if (commerce && typeof commerce.restoreLocalBackup === 'function') {
                            const restored = commerce.restoreLocalBackup(parsed.tapCommerce);
                            if (restored.ok && !restored.ignored) restoredTapCommerce = true;
                            else if (!restored.ok) commerceNote = '；本机军需恢复失败：' + restored.reason;
                            else commerceNote = '；本机军需属于 TapTap 渠道，当前渠道未导入保存。';
                        } else {
                            commerceNote = '；当前渠道不支持恢复本机军需。';
                        }
                    }
                    let note = '备份已导入，关卡与成长已恢复';
                    if (isTapPlatform()) {
                        if (parsed.tapCommerce) note += restoredTapCommerce ? '；TapTap 本机军需已一并恢复。' : (commerceNote || '；TapTap 本机军需未导入。');
                        else note += '；备份不含本机军需，现有余额保持不变。';
                    } else {
                        note += '；服务器宝石/券余额不在此备份内。';
                        if (commerceNote) note += commerceNote;
                    }
                    this.setNote(note);
                    this.signatures = {};
                    // 备份可能属于其他阵营且已切换 selectedFaction：由启动链原地同步 app.progress/系统引用并通知界面重建。
                    this.app.events.emit('progress:imported', { factionId: result.factionId });
                    this.app.events.emit('campaign:menu');
                };
                reader.onerror = () => { this.setNote('备份文件读取失败，原进度未改动。'); };
                reader.readAsText(file);
                return;
            }
            if (e.target.dataset.ceSelect === 'hero') this.heroChoice = e.target.value;
            if (e.target.dataset.ceSelect === 'equipHero') { this.equipHero = e.target.value; this.equipNote = ''; }
            this.signatures = {};
        };
        root.addEventListener('click', this.onClick);
        root.addEventListener('change', this.onChange);
        root.addEventListener('keydown', this.onKeydown);
        this.disposers.push(this.app.events.on('campaign:settled', () => { this.signatures = {}; }));
        // 切族/云存档恢复/备份导入后清掉与旧族相关的前端缓存，下一帧按新 faction.config 重绘。
        this.disposers.push(this.app.events.on('faction:changed', () => {
            this.signatures = {};
            this.heroChoice = '';
            this.equipHero = '';
            this.equipSelected = '';
            this.battleBagSelected = '';
            this.synthSlots = [];
            this.equipNote = '';
        }));
        return this;
    }
    currentMeta() {
        const p = this.app.progress;
        return normalizeMeta(p.meta, metaWhitelistOf(activeFactionId(p)));
    }
    // 大厅「装备」页的本地操作与 metaAction 穿脱/合成。返回 true 表示已处理（战斗内同名动作不进来）。
    handleEquipmentClick(action, b) {
        if (!b.closest('#campaign-hall-growth')) return false;
        const p = this.app.progress;
        const refresh = () => { this.signatures = {}; };
        if (action === 'select-item') {
            const id = b.dataset.id;
            const m = this.currentMeta();
            const inBag = m.inventory.some(item => item.id === id);
            const equipped = findEquippedItem(m, id);
            if (!inBag && !equipped) {
                this.equipNote = '这件装备已不在背包或装备槽，可能已被消耗。';
            } else {
                this.equipSelected = id;
                this.equipNote = '';
            }
            refresh();
            return true;
        }
        if (action === 'recipe-fill') {
            const recipe = recipeById(b.dataset.recipe);
            if (!recipe) { this.equipNote = '没有这个合成配方。'; refresh(); return true; }
            const info = recipeInfo(recipe, this.currentMeta());
            if (!info.ok) { this.equipNote = info.reason; refresh(); return true; }
            this.synthSlots = info.ids.slice(0, 4);
            this.equipNote = '已把「' + itemName({ definition: recipe.result }) + '」的原料放入合成槽（' + this.synthSlots.length + '/4）；点「合成」即可。';
            refresh();
            return true;
        }
        if (action === 'synth-add') {
            const id = b.dataset.id;
            const m = this.currentMeta();
            const item = m.inventory.find(it => it.id === id);
            if (!item) { this.equipNote = '只能把背包中未装备的装备放入合成槽；已穿戴的请先卸下。'; refresh(); return true; }
            if (this.synthSlots.indexOf(id) !== -1) { this.equipNote = '这件装备已在合成槽里。'; refresh(); return true; }
            if (this.synthSlots.length >= 4) { this.equipNote = '合成槽最多 4 格，已满；请先移除或清空。'; refresh(); return true; }
            this.synthSlots.push(id);
            this.equipNote = '已把 ' + itemName(item) + ' 加入合成槽（' + this.synthSlots.length + '/4）。';
            refresh();
            return true;
        }
        if (action === 'synth-remove') {
            const id = b.dataset.id;
            const item = this.currentMeta().inventory.find(it => it.id === id);
            this.synthSlots = this.synthSlots.filter(x => x !== id);
            this.equipNote = item ? '已从合成槽移除 ' + itemName(item) + '。' : '已从合成槽移除。';
            refresh();
            return true;
        }
        if (action === 'synth-clear') {
            this.synthSlots = [];
            this.equipNote = '合成槽已清空。';
            refresh();
            return true;
        }
        if (action === 'synth-confirm') {
            const m = this.currentMeta();
            this.synthSlots = this.synthSlots.filter(id => m.inventory.some(item => item.id === id));
            if (!this.synthSlots.length) { this.equipNote = '合成槽为空：先放入原料。'; refresh(); return true; }
            const defs = this.synthSlots.map(id => { const item = m.inventory.find(it => it.id === id); return item ? item.definition : ''; });
            const recipe = matchEquipmentRecipe(defs);
            if (!recipe) {
                this.equipNote = '当前合成槽组合未匹配任何向上配方；请按配方放入原料，或点配方的「放入合成槽」。';
                refresh();
                return true;
            }
            const beforeIds = new Set(m.inventory.map(item => item.id));
            const message = metaAction(p, 'synthesize', { itemIds: this.synthSlots.slice() });
            const after = this.currentMeta();
            const consumed = this.synthSlots.every(id => !after.inventory.some(item => item.id === id));
            if (consumed) {
                const resultName = itemName({ definition: recipe.result });
                this.synthSlots = [];
                const resultItem = after.inventory.find(item => item.definition === recipe.result && !beforeIds.has(item.id));
                if (resultItem) this.equipSelected = resultItem.id;
                this.equipNote = (message || '合成成功。') + ((message && message.indexOf(resultName) !== -1) ? '' : ' 产物：' + resultName);
            } else {
                this.equipNote = message || '合成失败，请检查背包容量与原料。';
            }
            refresh();
            return true;
        }
        if (action === 'equip') {
            const hero = b.dataset.hero || this.equipHero;
            const itemId = b.dataset.id;
            const before = this.currentMeta();
            const source = before.inventory.find(item => item.id === itemId);
            const sourceDef = source ? gearDefinition(source.definition) : null;
            const oldItem = sourceDef && before.equipment && before.equipment[hero] ? before.equipment[hero][sourceDef.slot] : null;
            this.equipNote = metaAction(p, 'equip', { hero, itemId }) || '已装备。';
            const after = this.currentMeta();
            if (this.equipSelected === itemId && !after.inventory.some(item => item.id === itemId)) this.equipSelected = '';
            // 旧装备自动回背包时把它选中，玩家可立刻查看旧装备或继续替换。
            if (oldItem && after.inventory.some(item => item.id === oldItem.id)) this.equipSelected = oldItem.id;
            refresh();
            return true;
        }
        if (action === 'unequip') {
            const hero = b.dataset.hero || this.equipHero;
            const slot = b.dataset.slot;
            const before = this.currentMeta();
            const beforeItem = before.equipment && before.equipment[hero] ? before.equipment[hero][slot] : null;
            this.equipNote = metaAction(p, 'unequip', { hero, slot }) || '已卸下。';
            const after = this.currentMeta();
            if (beforeItem && after.inventory.some(item => item.id === beforeItem.id)) this.equipSelected = beforeItem.id;
            refresh();
            return true;
        }
        return false;
    }
    // 固定骨架只建一次，之后只改文字与列表，避免每帧重建控件导致操作中断。
    buildBattleShell() {
        const el = this.battle;
        el.innerHTML = chips([['team', '队伍'], ['gear', '技能装备'], ['bag', '背包'], ['camp', '营地']])
            + chipBody('team', `<p class="cc-line" id="campaign-stage-state">阶段：部署</p>
                <p class="cc-hint" id="campaign-stage-brief"></p>
                <p class="cc-line" id="campaign-chapter"></p>
                <p class="cc-line" id="campaign-roster-line"></p>
                <p class="cc-hint" id="campaign-level-note">队伍等级/经验全队共享、每局重置；升级获得 1 点技能点，在「技能装备」里分配。</p>
                <p class="cc-line" id="campaign-officer-line"></p>
                <p class="cc-line" id="campaign-aura-line"></p>
                <div class="cc-actions" id="campaign-swap-actions"></div>`, true)
            + chipBody('gear', `<p class="cc-line" id="campaign-skill-line"></p>
                <label class="cc-field">操作英雄<select data-ce-select="hero" id="campaign-roster-hero"></select></label>
                <div class="cc-actions" id="campaign-skill-actions"></div>
                <div class="cc-list" id="campaign-equipment-rows"></div>`)
            + chipBody('bag', `<p class="cc-line" id="campaign-bag-title"></p>
                <p class="cc-hint cc-persist-note" id="campaign-bag-persist-note">胜利结算后本局拾取/调整会保留；失败不结算本局装备变化。</p>
                <div class="ce-bag-layout ce-bag-layout--battle">
                    <div class="ce-bag-board-wrap"><div class="ce-bag-board" id="campaign-bag-list"></div></div>
                    <aside class="ce-bag-side" id="campaign-bag-detail" aria-label="所选装备详情"></aside>
                </div>
                <div class="cc-actions" id="campaign-drop-actions"></div>
                <p class="cc-hint" id="campaign-bag-note"></p>`)
            + chipBody('camp', `<p class="cc-line" id="campaign-camp-state"></p>
                <p class="cc-hint" id="campaign-camp-note"></p>
                <div class="cc-actions" id="campaign-camp-actions"></div>`);
        el.querySelectorAll('[id]').forEach(node => { this.refs[node.id] = node; });
        this.pagers.bag = createPager(this.refs['campaign-bag-list'], { size: 6, label: '背包' });
    }
    buildHallShells() {
        // 大厅英雄页的出战/副官/岗位选择已由 CampaignUi 的卡片与右侧立绘位承接，这里不再重复渲染。
        this.hallHero.innerHTML = '';
        this.hallGrowth.innerHTML = chips([['mastery', '熟练'], ['study', '进修'], ['equipment', '装备'], ['slot', '槽位强化'], ['rank', '军功'], ['threat', '周目']])
            + chipBody('mastery', '<p class="cc-hint">英雄：打赢一关 +1 熟练（满级 10 级，每级攻击与生命 +1.5%）。兵种：参战取胜后按击杀与存活单位累计熟练，每 20 点升 1 星（满级 5 星，每星攻防 +3%）。</p>'
                + '<p class="cc-hint">满级/满星后继续拿到的熟练自动折成战勋，可去「军功」页升阶，不作废。</p>'
                + '<div class="cc-grid" id="campaign-mastery-grid"></div>', true)
            + chipBody('study', '<div class="cc-list" id="campaign-study-list"></div>')
            + chipBody('equipment', `<p class="cc-hint"><b>装备与背包跨局保留</b>：本页穿脱、合成立即保存；战斗内拾取、穿脱与出售在胜利结算后保留，失败不结算本局装备变化。合成只消耗背包中未装备的物品，已穿戴的需先卸下。</p>
                <label class="cc-field">操作英雄<select data-ce-select="equipHero" id="campaign-equip-hero"></select></label>
                <p class="cc-line" id="campaign-equip-summary"></p>
                <div class="ce-equip-slots" id="campaign-equip-slots"></div>
                <p class="cc-section-title">持久背包 <span class="ce-section-count" id="campaign-equip-count"></span></p>
                <div class="ce-bag-layout">
                    <div class="ce-bag-board-wrap"><div class="ce-bag-board" id="campaign-equip-bag"></div></div>
                    <aside class="ce-bag-side" id="campaign-equip-detail" aria-label="所选装备详情"></aside>
                </div>
                <p class="cc-section-title">合成槽 <span class="ce-section-count" id="campaign-synth-count">0/4</span></p>
                <div class="ce-synth-slots" id="campaign-synth-slots"></div>
                <p class="cc-hint" id="campaign-synth-status"></p>
                <div class="cc-actions" id="campaign-synth-actions"></div>
                <p class="cc-hint ce-equip-note" id="campaign-equip-note" role="status" aria-live="polite"></p>`)
            + chipBody('slot', `<p class="cc-hint">在大厅用材料强化武器/护甲/饰品三个槽位：已装备的该槽位装备自动套用该等级，每档攻击/生命 +${Math.round(SLOT_UPGRADE_RULES.step * 100)}%（移速不吃加成）；它只提升槽位倍率，不替代「装备」页的穿脱与合成。材料足够即可一直强化。</p>
                <div class="cc-list" id="campaign-slot-list"></div>`)
            + chipBody('rank', `<p class="cc-line" id="campaign-rank-state"></p>
                <p class="cc-hint">天赋共 24 项，点满以后战勋继续用在这里：升一阶全体部队与英雄攻击、生命各 +0.5%，消耗逐阶递增、没有封顶。</p>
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
                <label class="cc-field"><input type="checkbox" data-ce-audio="fogTransition"> 迷雾过渡效果</label>
                <label class="cc-field">迷雾过渡速度<input type="range" min="50" max="200" step="10" data-ce-audio="fogSpeed"></label>
            </div>
            <p class="cc-hint">首次触摸后启用，切后台暂停；不支持音频时不影响战役。</p>
            <p class="cc-hint" id="campaign-save-note"></p>
            <div class="cc-actions">${button('重试保存当前进度', 'save')}${button(isTapPlatform() ? '导出进度备份（含本机军需）' : '导出免费进度备份', 'export')}</div>
            <label class="cc-field">导入此前导出的进度备份<input type="file" accept=".json,application/json" data-ce-import="true"></label>
            <p class="cc-hint">${isTapPlatform() ? '只恢复战役、成长与 TapTap 本机军需（广告宝石/券/称号）；本机军需随云存档同步（整份存档取较新一份），不是服务端钱包。' : '只恢复免费战役与成长，付费资产始终从服务器读取。'}</p>`;
        [this.hallHero, this.hallGrowth, this.hallArchive, this.hallSystem].forEach(node => node.querySelectorAll('[id]').forEach(child => { this.refs[child.id] = child; }));
        this.pagers.study = createPager(this.refs['campaign-study-list'], { size: 1, label: '进修' });
        this.pagers.equipBag = createPager(this.refs['campaign-equip-bag'], { size: 8, label: '背包' });
        this.pagers.title = createPager(this.refs['campaign-title-list'], { size: 6, label: '称号' });
        this.pagers.record = createPager(this.refs['campaign-record-list'], { size: 4, label: '战绩' });
        this.pagers.history = createPager(this.refs['campaign-history-list'], { size: 2, label: '战史' });
        this.syncHallAudio();
    }
    // 大厅系统页与暂停页共用 audioSettings：从暂停返回大厅时也要把滑块/开关刷新到最新值。
    syncHallAudio() {
        const audio = (this.app.audio && this.app.audio.settings) || { muted: false, music: 0.5, sfx: 0.5, fogTransition: true, fogSpeed: 1 };
        const muted = this.hallSystem.querySelector('[data-ce-audio="muted"]');
        if (muted) muted.checked = Boolean(audio.muted);
        const fog = this.hallSystem.querySelector('[data-ce-audio="fogTransition"]');
        if (fog) fog.checked = audio.fogTransition !== false;
        const fogSpeed = this.hallSystem.querySelector('[data-ce-audio="fogSpeed"]');
        if (fogSpeed) {
            if (document.activeElement !== fogSpeed) fogSpeed.value = String(Math.round((Number(audio.fogSpeed) || 1) * 100));
            fogSpeed.disabled = audio.fogTransition === false;
        }
        ['music', 'sfx'].forEach(key => {
            const input = this.hallSystem.querySelector('[data-ce-audio="' + key + '"]');
            if (input && document.activeElement !== input) input.value = String(Math.round((audio[key] || 0) * 100));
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
        const w = this.app.store.get(), p = this.app.progress, r = w.roster;
        // 与 runtime 对齐：按当前阵营白名单清洗 meta，避免跨族熟练/招募/进修键混入。
        const m = normalizeMeta(p.meta, metaWhitelistOf(activeFactionId(p)));
        this.battle.hidden = w.mode !== 'campaign';
        if (w.mode === 'campaign' && r) this.renderBattle(w, r, m);
        if (!this.root.querySelector('#campaign-hall').hidden) this.renderHall(p, m);
    }
    renderBattle(w, r, m) {
        const factionId = activeFactionId(this.app.progress);
        const hero = r.owned.indexOf(this.heroChoice) !== -1 ? this.heroChoice : r.active;
        const e = r.entries[hero];
        const used = Object.keys(e.skills).reduce((n, k) => n + e.skills[k], 0);
        const near = nearOwnedPoint(w) && !heroEngaged(w);
        const marker = w.chapter && w.chapter.marker, dx = marker ? marker.x - w.hero.x : 0, dy = marker ? marker.y - w.hero.y : 0;
        const markerHint = marker && !w.chapter.done ? ' · 地标 ' + marker.name + '，' + ((Math.abs(dx) > 80 ? (dx > 0 ? '东' : '西') : '') + (Math.abs(dy) > 80 ? (dy > 0 ? '南' : '北') : '') || '附近') + '，距离' + Math.round(Math.hypot(dx, dy)) : '';
        setText(this.refs['campaign-stage-state'], w.tactics ? w.tactics.text : '阶段：部署');
        setText(this.refs['campaign-stage-brief'], w.tactics ? w.tactics.brief : '');
        setText(this.refs['campaign-chapter'], '支线：' + (w.chapter ? w.chapter.brief : '—') + markerHint + (w.chapter && w.chapter.done ? '（已完成）' : w.chapter && w.chapter.held ? ' · 已驻守' + Math.floor(w.chapter.held) + '秒' : ''));
        setText(this.refs['campaign-roster-line'], '英雄队伍 · ' + rosterLevelSummary(r, r.active) + ' · 出战 ' + name(factionId, r.active) + '（射程 ' + Math.round(Number(w.combatConfig && w.combatConfig.heroAttackRange) || 90) + '）');
        setText(this.refs['campaign-officer-line'], '待命 ' + name(factionId, r.standby) + ' · ' + (r.role === 'mobile' ? '机动官' : '守备官') + (r.officer && r.officer.down ? '（倒地后撤）' : ''));
        // 换不了人时把卡在哪一条写出来，不再只摆一排置灰的按钮。
        const swapBlock = !r.standby ? '没有待命英雄（解锁或在营地招募一名）' : !nearOwnedPoint(w) ? '要站到己方点位里' : heroEngaged(w) ? '射程内有敌兵正在交手' : '';
        setText(this.refs['campaign-aura-line'], (r.swap ? '换人还需 ' + Math.ceil(r.swap.remaining) + ' 秒' : swapBlock ? '暂时不能换人：' + swapBlock : '可以换人：15 秒或花 1 次国王令') + ' · 光环' + Math.round(Math.min(1, r.fade / 20) * 100) + '%');
        this.write(this.refs['campaign-swap-actions'],
            button('15秒换人', 'swap', '', !near || !r.standby || Boolean(r.swap))
            + button('国王令立即换人', 'swap-instant', '', !near || !r.standby || w.kingOrders <= 0)
            + (r.swap ? button('取消换人', 'cancel-swap') : '')
            + button('带队官守城', 'officer-role', 'data-role="guard"', !r.standby)
            + button('带队官机动', 'officer-role', 'data-role="mobile"', !r.standby), 'swap');

        this.write(this.refs['campaign-roster-hero'], r.owned.map(id => `<option value="${id}" ${hero === id ? 'selected' : ''}>${esc(name(factionId, id))}</option>`).join(''), 'heroSelect');
        const select = this.refs['campaign-roster-hero'];
        if (select && !select.contains(document.activeElement)) select.value = hero;
        setText(this.refs['campaign-skill-line'], name(factionId, hero) + ' · Lv.' + r.level + ' · 可用技能点 ' + skillPointsLeft(r, hero) + ' · 每升一级得 1 点（等级每局重置）');
        this.write(this.refs['campaign-skill-actions'], Object.keys(SKILL_NAMES).map(key => button(SKILL_NAMES[key] + ' ' + e.skills[key], 'skill', `data-key="${key}" data-hero="${hero}"`, used >= r.level - 1)).join(''), 'skills');
        this.write(this.refs['campaign-equipment-rows'], Object.keys(SLOT_NAMES).map(slot => `<p class="cc-line cc-equip-row">${SLOT_NAMES[slot]}：${e.equipment[slot] ? itemIcon(e.equipment[slot]) + esc(itemName(e.equipment[slot])) : '空'} ${e.equipment[slot] ? button('卸下', 'unequip', `data-slot="${slot}" data-hero="${hero}"`) : ''}</p>`).join(''), 'equipment');

        setText(this.refs['campaign-bag-title'], '持久背包 ' + r.inventory.length + '/' + INVENTORY_LIMIT);
        // 战斗内背包：左图标棋盘，右所选详情；穿脱/出售动作在右侧详情里确认。
        if (this.battleBagSelected && !r.inventory.some(item => item.id === this.battleBagSelected)) this.battleBagSelected = '';
        if (!this.battleBagSelected && r.inventory.length) this.battleBagSelected = r.inventory[0].id;
        this.write(this.refs['campaign-bag-list'], r.inventory.map(item => {
            const d = gearDefinition(item.definition);
            if (!d) return '';
            const selected = item.id === this.battleBagSelected;
            return `<button type="button" class="ce-bag-tile${selected ? ' is-selected' : ''}" data-ce-action="select-battle-bag" data-id="${esc(item.id)}" aria-pressed="${selected}" aria-label="${esc(itemName(item))} · ${esc(SLOT_NAMES[d.slot] || d.slot)} · ${esc(gearAttrText(d))} · 战力 ${gearPower(item)}" title="${esc(itemName(item))} · ${esc(SLOT_NAMES[d.slot] || d.slot)}">
                ${itemIcon(item)}
                <span class="ce-bag-tile-name">${esc(itemName(item))}</span>
                ${tierBadge(item)}
            </button>`;
        }).join('') || '<p class="cc-hint">击败敌兵有机会掉落装备，靠近拾取；本局拾取与穿脱在胜利结算后保留到持久背包/装备槽，失败不结算本局装备变化。</p>', 'bag');
        const battleBagItem = r.inventory.find(item => item.id === this.battleBagSelected) || null;
        let battleBagDetail = '<p class="cc-hint">选择左侧装备查看属性，再决定装备或出售。</p>';
        if (battleBagItem) {
            const bd = gearDefinition(battleBagItem.definition);
            if (bd) battleBagDetail = `<div class="ce-equip-detail ce-bag-detail" data-selected-item="${esc(battleBagItem.id)}">
                <div class="ce-equip-detail-head"><b>${itemIcon(battleBagItem)}${esc(itemName(battleBagItem))} ${tierBadge(battleBagItem)}</b><small>${esc(SLOT_NAMES[bd.slot] || bd.slot)} · ${esc(gearAttrText(bd))} · 战力 ${gearPower(battleBagItem)}</small></div>
                <div class="cc-actions">${button('装备', 'equip', `data-id="${esc(battleBagItem.id)}" data-hero="${hero}"`)}${button('出售', 'sell', `data-id="${esc(battleBagItem.id)}"`)}</div>
            </div>`;
        }
        this.write(this.refs['campaign-bag-detail'], battleBagDetail, 'bagDetail');
        this.write(this.refs['campaign-drop-actions'], r.loot.filter(item => Math.hypot(item.x - w.hero.x, item.y - w.hero.y) <= 110).map(item => button('拾取 ' + itemName(item), 'pickup', `data-id="${item.id}"`)).join(''), 'drops');
        // V1.1 局内宝物读数：本局生效、不进持久背包，和持久装备分开说明。
        const treasureText = treasureSummary(w);
        const treasureNote = treasureText.owned.length
            ? ' · 本局宝物 ' + treasureText.owned.length + ' 件：' + treasureText.owned.map(item => item.name + '（' + item.brief + '）').join('、') + '（只在本局生效）'
            : (treasureText.onGround ? ' · 地上有本局宝物待拾取' : '');
        setText(this.refs['campaign-bag-note'], '地上待拾取 ' + r.loot.length + ' 件 · 强化材料 ' + m.materials + ' 份（用于大厅「槽位强化」升级武器/护甲/饰品槽位）' + treasureNote);

        const camp = r.camp ? `${r.camp.cleared ? '营地已清理' : '需部队清理营地'}${r.trial ? ' · ' + (r.trial.won ? '试炼胜利，可招募' : `试炼 ${r.trial.defeated}/3 · 余${Math.max(0, Math.ceil(60 - r.trial.elapsed))}秒`) : ''}` : '第二关起开放招募营地';
        setText(this.refs['campaign-camp-state'], camp);
        setText(this.refs['campaign-camp-note'], '营地位置：' + (r.camp ? Math.round(r.camp.x) + ',' + Math.round(r.camp.y) : '—') + '；靠近营地后操作。');
        this.write(this.refs['campaign-camp-actions'],
            button('开始60秒试炼', 'trial', '', !r.camp || !r.camp.cleared || Boolean(r.trial))
            + button('120金招募胜利英雄', 'recruit', '', !r.trial || !r.trial.won)
            + button('待命英雄退队', 'retire', '', !r.standby)
            + button('免费重新招募离队英雄', 'rejoin'), 'camp');

        this.pagers.bag.refresh();
    }
    renderHallEquipment(p, m, factionId, unlocked) {
        const heroes = unlocked || [];
        if (!this.equipHero || heroes.indexOf(this.equipHero) === -1) {
            this.equipHero = heroes.indexOf(p.hero) !== -1 ? p.hero : (heroes[0] || '');
        }
        const hero = this.equipHero;
        const slots = (m.equipment && m.equipment[hero]) || { weapon: null, armor: null, trinket: null };
        const bag = Array.isArray(m.inventory) ? m.inventory : [];
        const bagIds = new Set(bag.map(item => item.id));
        // 选中/合成槽的清理：合成槽只认背包；选中物品可在背包或任意英雄的装备槽里。
        const ownedIds = new Set(bagIds);
        Object.values(m.equipment || {}).forEach(slotsOfHero => {
            if (!slotsOfHero) return;
            EQUIPMENT_SLOTS.forEach(slot => { if (slotsOfHero[slot]) ownedIds.add(slotsOfHero[slot].id); });
        });
        this.synthSlots = (this.synthSlots || []).filter(id => bagIds.has(id));
        if (this.equipSelected && !ownedIds.has(this.equipSelected)) this.equipSelected = '';
        // 右侧详情始终有内容：没有选中时默认展示背包第一件（已穿戴的选中仍保留）。
        if (!this.equipSelected && bag.length) this.equipSelected = bag[0].id;
        this.write(this.refs['campaign-equip-hero'], heroes.map(id => `<option value="${esc(id)}" ${id === hero ? 'selected' : ''}>${esc(name(factionId, id))}${id === p.hero ? '（出战）' : id === p.standby ? '（待命）' : ''}</option>`).join(''), 'equipHeroOptions');
        const heroSelect = this.refs['campaign-equip-hero'];
        if (heroSelect && !heroSelect.contains(document.activeElement)) heroSelect.value = hero;

        const stats = gearStatsFor(slots, m);
        setText(this.refs['campaign-equip-summary'], '三槽战力 ' + stats.power + ' · 攻击 ' + pctText(stats.attack) + ' · 生命 ' + pctText(stats.health) + ' · 移速 ' + pctText(stats.speed) + ' · 已穿戴 ' + EQUIPMENT_SLOTS.filter(slot => slots[slot]).length + '/3（总战力含槽位强化）');
        const slotHtml = EQUIPMENT_SLOTS.map(slot => {
            const item = slots[slot];
            const d = item ? gearDefinition(item.definition) : null;
            if (!item || !d) {
                return `<div class="ce-equip-slot is-empty" data-slot="${slot}" data-slot-card="${slot}"><div class="ce-equip-slot-head"><span>${SLOT_NAMES[slot]}</span><span class="ce-slot-empty">空</span></div><p class="cc-hint">从下方背包选一件「${SLOT_NAMES[slot]}」装备。</p></div>`;
            }
            const selectedSlot = this.equipSelected === item.id;
            return `<div class="ce-equip-slot${selectedSlot ? ' is-selected' : ''}" data-slot="${slot}" data-slot-card="${slot}" role="button" tabindex="0" aria-pressed="${selectedSlot}" data-ce-action="select-item" data-id="${esc(item.id)}" title="点击查看该装备详情与向上配方"><div class="ce-equip-slot-head"><span>${SLOT_NAMES[slot]}</span>${tierBadge(item)}</div><div class="ce-equip-slot-item"><b>${itemIcon(item)}${esc(itemName(item))}</b><small>${gearAttrText(d)} · 战力 ${gearPower(item)}</small></div><div class="cc-actions">${button('卸下', 'unequip', `data-slot="${slot}" data-hero="${hero}"`)}</div></div>`;
        }).join('');
        this.write(this.refs['campaign-equip-slots'], slotHtml, 'equipSlots');

        setText(this.refs['campaign-equip-count'], bag.length + '/' + INVENTORY_LIMIT + ' · 已穿戴 ' + EQUIPMENT_SLOTS.filter(slot => slots[slot]).length + ' 件');
        // 左：图标棋盘（选中只改右侧详情）；穿脱/合成动作统一在右侧详情里。
        const bagHtml = bag.map(item => {
            const d = gearDefinition(item.definition);
            if (!d) return '';
            const selected = item.id === this.equipSelected;
            return `<button type="button" class="ce-bag-tile${selected ? ' is-selected' : ''}" data-ce-action="select-item" data-id="${esc(item.id)}" aria-pressed="${selected}" aria-label="${esc(itemName(item))} · ${esc(SLOT_NAMES[d.slot] || d.slot)} · ${esc(gearAttrText(d))} · 战力 ${gearPower(item)}" title="${esc(itemName(item))} · ${esc(SLOT_NAMES[d.slot] || d.slot)}">
                ${itemIcon(item)}
                <span class="ce-bag-tile-name">${esc(itemName(item))}</span>
                ${tierBadge(item)}
            </button>`;
        }).join('');
        this.write(this.refs['campaign-equip-bag'], bagHtml || '<p class="cc-hint">持久背包为空：战斗内击败敌兵会掉落装备，胜利结算后进入这里；也可用配方合成。</p>', 'equipBag');

        // 详情可来自背包或已穿戴槽位；已穿戴物品仍显示向上配方，但原料不在背包时禁放入合成槽。
        const selectedBag = bag.find(item => item.id === this.equipSelected) || null;
        const equippedAt = selectedBag ? null : findEquippedItem(m, this.equipSelected);
        const selected = selectedBag || (equippedAt && equippedAt.item) || null;
        const selectedEquipped = Boolean(selected && !selectedBag);
        let detailHtml;
        if (!selected) {
            detailHtml = '<p class="cc-hint">选择一件背包装备，或点击已穿戴的槽位，查看属性与「向上合成」配方。合成槽最多 4 格；合成只消耗背包内未装备的物品。</p>';
        } else {
            const d = gearDefinition(selected.definition);
            const recipes = recipesUsingEquipment(selected.definition);
            const inSlots = this.synthSlots.indexOf(selected.id) !== -1;
            const addDisabled = inSlots || this.synthSlots.length >= 4 || selectedEquipped;
            const addReason = selectedEquipped ? '已穿戴，需先卸下才能加入合成槽' : inSlots ? '已在合成槽' : this.synthSlots.length >= 4 ? '合成槽已满（4/4）' : '';
            const equippedWhere = selectedEquipped && equippedAt ? '已穿戴（' + name(factionId, equippedAt.hero) + ' · ' + (SLOT_NAMES[equippedAt.slot] || equippedAt.slot) + '）' : '';
            const recipeHtml = recipes.map(recipe => {
                const resultDef = gearDefinition(recipe.result);
                const info = recipeInfo(recipe, m);
                return `<div class="ce-recipe" data-recipe="${esc(recipe.id)}">
                    <p class="cc-line"><b>${esc(resultDef ? resultDef.name : recipe.result)}</b> ${tierBadge(recipe.result)} <span class="ce-recipe-power">战力 ${resultDef ? gearPower({ definition: recipe.result }) : '—'}</span></p>
                    <p class="cc-hint">${resultDef ? esc(gearAttrText(resultDef)) : ''}</p>
                    <div class="ce-recipe-ingredients">${info.rows.map(row => `<span class="ce-ingredient is-${row.state}">${esc(row.name)} ×${row.need} · ${esc(row.text)}</span>`).join('')}</div>
                    <div class="cc-actions">${button('放入合成槽', 'recipe-fill', `data-recipe="${esc(recipe.id)}"`, !info.ok)}</div>
                    ${info.ok ? '' : `<p class="cc-hint ce-recipe-why">${esc(info.reason)}</p>`}
                </div>`;
            }).join('');
            detailHtml = `<div class="ce-equip-detail${selectedEquipped ? ' is-equipped' : ''}" data-selected-item="${esc(selected.id)}" data-selected-equipped="${selectedEquipped ? '1' : '0'}">
                <div class="ce-equip-detail-head"><b>${itemIcon(selected)}${esc(itemName(selected))} ${tierBadge(selected)}</b><small>${equippedWhere ? esc(equippedWhere) + ' · ' : ''}${esc(SLOT_NAMES[d.slot] || d.slot)} · ${gearAttrText(d)} · 战力 ${gearPower(selected)}</small></div>
                <div class="cc-actions">${selectedEquipped ? '' : button('装备', 'equip', `data-id="${esc(selected.id)}" data-hero="${hero}"`)}${button('加入合成槽', 'synth-add', `data-id="${esc(selected.id)}"`, addDisabled)}${addReason ? `<span class="cc-hint">${esc(addReason)}</span>` : ''}</div>
                ${selectedEquipped ? `<p class="cc-hint ce-equipped-note">该装备已穿戴${equippedAt ? '在 ' + esc(name(factionId, equippedAt.hero)) + ' 的' + (SLOT_NAMES[equippedAt.slot] || equippedAt.slot) + '槽' : ''}；若要把它作为合成原料，请先在该槽位点「卸下」，回背包后再放入合成槽。</p>` : ''}
                <p class="cc-section-title">向上合成</p>
                ${recipes.length ? recipeHtml : '<p class="cc-hint">已是最高阶/暂无向上配方；' + (selectedEquipped ? '卸下后' : '') + '仍可手动加入合成槽，与其它装备拼成配方。</p>'}
            </div>`;
        }
        this.write(this.refs['campaign-equip-detail'], detailHtml, 'equipDetail');

        setText(this.refs['campaign-synth-count'], this.synthSlots.length + '/4');
        const synthHtml = [0, 1, 2, 3].map(index => {
            const id = this.synthSlots[index];
            const item = id ? bag.find(entry => entry.id === id) : null;
            if (!item) return `<div class="ce-synth-slot is-empty"><span class="ce-synth-slot-no">${index + 1}</span><small>空</small></div>`;
            return `<button type="button" class="ce-synth-slot is-filled" data-ce-action="synth-remove" data-id="${esc(item.id)}" aria-label="移除合成槽 ${index + 1}：${esc(itemName(item))}" title="点击移除">
                <span class="ce-synth-slot-no">${index + 1}</span><span class="ce-synth-slot-name">${itemIcon(item)}${esc(itemName(item))} ${tierBadge(item)}</span><small>点击移除</small>
            </button>`;
        }).join('');
        this.write(this.refs['campaign-synth-slots'], synthHtml, 'synthSlots');

        const slotDefs = this.synthSlots.map(id => { const item = bag.find(entry => entry.id === id); return item ? item.definition : ''; }).filter(Boolean);
        const matched = matchEquipmentRecipe(slotDefs);
        const synthStatus = !this.synthSlots.length
            ? '合成槽为空：点击背包装备的「加入合成槽」，或点配方的「放入合成槽」。'
            : matched
                ? '当前组合可合成：' + itemName({ definition: matched.result }) + '（点「合成」）。'
                : '当前合成槽组合未匹配配方；可点配方「放入合成槽」，或手动调整到原料齐备。';
        setText(this.refs['campaign-synth-status'], synthStatus);
        this.write(this.refs['campaign-synth-actions'], button('清空', 'synth-clear', '', !this.synthSlots.length) + button('合成', 'synth-confirm', '', !this.synthSlots.length), 'synthActions');
        setText(this.refs['campaign-equip-note'], this.equipNote || '');
        if (this.pagers.equipBag) this.pagers.equipBag.refresh();
    }
    renderHall(p, m) {
        const factionId = activeFactionId(p);
        const units = unitsOf(factionId);
        const unlocked = heroIdsOf(factionId).filter(id => heroUnlocked(p, id));
        // 周目上限按本族关卡总数判定，不写死 9 关。
        const levelCount = factionContent(p).levels.length;
        const d = m.debrief, max = Math.max(levelCount > 0 && p.cleared.length >= levelCount ? 1 : 0, m.highestThreat);
        const save = getSaveStatus(), collection = collectionSummary(p);
        if (this.noteEl) this.noteEl.textContent = this.note || save.message || '';
        this.syncHallAudio();

        // 英雄页签：出战/副官/岗位已由 CampaignUi 承接，这里不再写待命列表。

        // 成长：熟练
        const heroPct = lv => Math.round(lv * 15) / 10;
        const mastery = unlocked.map(id => {
            const lv = Math.min(10, Number(m.heroMastery[id]) || 0);
            const next = lv >= 10 ? '已满级，再得 1 级折 ' + OVERFLOW_RULES.heroLevelMedals + ' 战勋' : '再胜 1 关 +1 级';
            return `<p class="cc-card"><b>${esc(name(factionId, id))}</b><span>熟练 ${lv}/10</span><small>当前 攻击与生命 +${heroPct(lv)}%（每级 +1.5%）</small><small>${next}</small></p>`;
        }).join('')
            + Object.keys(units).filter(id => id !== 'worker').map(id => {
                const pts = Math.min(100, Math.round(Number(m.unitMastery[id]) || 0));
                const stars = Math.floor(pts / 20);
                const next = stars >= 5 ? '已满星，每 ' + OVERFLOW_RULES.unitPointsPerMedal + ' 点熟练折 1 战勋' : '下一星还差 ' + ((stars + 1) * 20 - pts) + ' 点熟练';
                const unitName = (units[id] || {}).name || '部队';
                return `<p class="cc-card"><b>${unitName}</b><span>${stars}/5 星 · 熟练 ${pts}/100</span><small>当前 攻防 +${stars * 3}%（每星 +3%）</small><small>${next}</small></p>`;
            }).join('');
        this.write(this.refs['campaign-mastery-grid'], mastery, 'mastery');
        // 成长：进修
        const studies = d && !d.studyDone
            ? unlocked.map(id => `<div class="ce-item"><b>${esc(name(factionId, id))}</b><div class="cc-actions">${Object.keys(SKILL_NAMES).map(key => button('进修 ' + SKILL_NAMES[key], 'study', `data-hero="${id}" data-key="${key}"`, ((m.studies[id] || {})[key] || 0) >= 2)).join('')}</div></div>`).join('')
            : '<p class="cc-hint">当前没有待选进修；每次胜利可选一名已解锁英雄，提升一项技能上限。</p>';
        this.write(this.refs['campaign-study-list'], studies, 'study');
        // 成长：装备（选中英雄三槽 + 持久背包 + 向上配方/合成槽），全部直接写持久 meta。
        this.renderHallEquipment(p, m, factionId, unlocked);
        // 成长：槽位强化（局外永久倍率；只影响已装备的该槽位装备，不替代穿脱/合成）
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
        setText(this.refs['campaign-smelt-state'], '强化材料 ' + m.materials + ' 份 · 每 ' + SMELT_RULES.materialPer + ' 份可熔成 ' + SMELT_RULES.medals + ' 战勋（材料先留着升级槽位，多余再熔炼）。');
        this.write(this.refs['campaign-smelt-actions'],
            button('熔 ' + SMELT_RULES.materialPer + ' 份 → ' + SMELT_RULES.medals + ' 战勋', 'smelt', 'data-value="1"', smeltBatches < 1)
            + button('全部熔炼 → ' + (smeltBatches * SMELT_RULES.medals) + ' 战勋', 'smelt', 'data-value="all"', smeltBatches < 1), 'smelt');
        setText(this.refs['campaign-rank-note'], '持有战勋 ' + (p.medals || 0) + '。天赋点满、熟练满级后的战勋与材料都汇到这里：升阶没有封顶，抽卡和通关拿到的战勋一直有用。');
        // 成长：周目
        setText(this.refs['campaign-threat-note'], '当前选择：威胁 ' + p.threat + '；已开放最高：' + max + '。'
            + (levelCount > 0 ? '同一威胁下' + levelCount + '关全部完成才开放下一级。' : '本族暂无战役章节，暂不开放更高威胁。'));
        this.write(this.refs['campaign-threat-actions'], Array.from({ length: max + 1 }, (_, i) => button('威胁 ' + i, 'threat', `data-value="${i}"`, p.threat === i)).join(''), 'threat');
        setText(this.refs['campaign-threat-progress'], '本周目进度：' + (Object.keys(m.threatBest).map(id => '第' + id + '关 ≥' + m.threatBest[id]).join(' · ') || '暂无'));

        // 收藏：称号
        setText(this.refs['campaign-next-unlock'], collection.next);
        setText(this.refs['campaign-collection-summary'], '英雄 ' + collection.heroes + '/' + collection.heroTotal + ' · 圣物 ' + collection.relics + '/' + factionContent(p).relics.length + ' · 装备 ' + countOwnedEquipment(m) + ' 件（背包 ' + m.inventory.length + '/' + INVENTORY_LIMIT + '）');
        setText(this.refs['campaign-title-state'], '称号：' + collection.selected);
        this.write(this.refs['campaign-title-list'], collection.titles.map(t => `<div class="ce-item"><b>${esc(t.name)}</b><small>${esc(t.brief)}</small>${t.unlocked ? button(m.collection.title === t.id ? '已展示' : '展示称号', 'title', `data-id="${t.id}"`, m.collection.title === t.id) : `<small>${t.price ? '宝石 ' + t.price + ' · 军需 → 商品 兑换' : '（未完成）'}</small>`}</div>`).join(''), 'titles');
        this.write(this.refs['campaign-title-actions'], button('不展示称号', 'title', '', !m.collection.title), 'titleAction');
        // 收藏：逐关战绩与战史
        setText(this.refs['campaign-total-line'], '从本版起记录：' + (m.collection.totals.wins || 0) + '胜/' + (m.collection.totals.defeats || 0) + '负 · 累计击败 ' + (m.collection.totals.kills || 0) + ' 名；旧通关照常保留，不伪造旧战史。');
        this.write(this.refs['campaign-record-list'], Object.keys(m.collection.levels).sort((a, b) => Number(a) - Number(b)).map(id => {
            const rec = m.collection.levels[id];
            return `<p class="cc-card"><b>第 ${id} 关</b><span>${rec.wins}胜/${rec.defeats}负</span><small>${rec.bestSeconds ? '最快 ' + rec.bestSeconds + ' 秒 · 王城 ' + rec.bestKeep + '%' : '尚无最佳记录'}${rec.sideDone ? ' · 支线已完成' : ''}</small></p>`;
        }).join('') || '<p class="cc-hint">还没有本版结算记录。</p>', 'records');
        this.write(this.refs['campaign-history-list'], m.collection.history.slice().reverse().map(rec => `<p class="cc-card"><b>第 ${rec.levelId} 关 · ${rec.outcome === 'victory' ? '胜利' : '撤军/战败'}</b><span>${esc(name(rec.factionId || factionId, rec.hero))} · 威胁${rec.threat} · ${rec.seconds}秒</span><small>王城${rec.keepRate}% · 击败${rec.kills} · 训练${rec.trained} · 损失${rec.lost} · 战勋+${rec.medals}${rec.sideDone ? ' · 支线完成' : ''}</small></p>`).join('') || '<p class="cc-hint">战役结算后自动留存，最多 20 场。</p>', 'history');
        // 设置：存档状态
        setText(this.refs['campaign-save-note'], save.message || '本地存档使用项目隔离，自动保留上一份健康备份。');
        ['study', 'equipBag', 'title', 'record', 'history'].forEach(key => { if (this.pagers[key]) this.pagers[key].refresh(); });
    }
    teardown() {
        this.disposers.splice(0).forEach(fn => fn());
        if (this.root) { this.root.removeEventListener('click', this.onClick); this.root.removeEventListener('change', this.onChange); this.root.removeEventListener('keydown', this.onKeydown); }
        [this.battle, this.hallHero, this.hallGrowth, this.hallArchive, this.hallSystem].forEach(el => { if (el) el.remove(); });
        Object.keys(this.pagers).forEach(key => { const pager = this.pagers[key]; if (pager && pager.destroy) pager.destroy(); });
    }
}
