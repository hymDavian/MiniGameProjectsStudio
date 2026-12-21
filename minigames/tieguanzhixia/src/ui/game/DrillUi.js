import { UiComponent } from '../componentBase.js';
import { CharacterSampleViewer } from './CharacterSampleViewer.js';
import { applyUiId } from '../uiId.js';
import { SKILL_IDS, SKILL_NAMES } from '../../systems/drillSystem.js';
import { gearDefinition, gearPower, gearSellPrice, SLOT_NAMES } from '../../config/campaignExpansion.js';
import { skillIconUrl } from '../../world/skillIcons.js';
import { publicAsset } from '../publicAsset.js';

// 交互/拾取没有单独生成图片，用同色描线的手袋矢量图补齐，避免按钮出现裸符号。
// 用命名空间接口逐个建节点：直写 innerHTML 含 SVG 会被平台兼容脚本接管并在启动阶段报错。
const SVG_NS = 'http://www.w3.org/2000/svg';
const INTERACT_PATH = 'M8 9V8a4 4 0 018 0v1h1.6c.8 0 1.5.6 1.6 1.4l.7 8.2c.1 1-.7 1.9-1.7 1.9H5.8c-1 0-1.8-.9-1.7-1.9l.7-8.2C4.9 9.6 5.6 9 6.4 9H8zm1.6 0h4.8V8a2.4 2.4 0 10-4.8 0v1z';
const POINT_NAMES = { mine: '矿点', lumberCamp: '林场', pass: '关隘' };
function buildInteractIcon(holder) {
    if (!holder || typeof document.createElementNS !== 'function') return;
    holder.textContent = '';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'ic-skill-svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', INTERACT_PATH);
    svg.appendChild(path);
    holder.appendChild(svg);
}

export class DrillUi extends UiComponent {
    constructor(app, config, camera) {
        super('iron-crown.interface', {});
        this.app = app;
        this.config = config;
        this.camera = camera;
    }
    createElement() {
        const element = document.createElement('div');
        element.className = 'ic-safe';
        element.innerHTML = `
            <section class="ic-menu ic-panel" id="drill-menu" data-ui-id="drill.menu">
                <div class="ic-menu-bg" aria-hidden="true"></div>
                <div class="ic-menu-head">
                    <div class="ic-menu-title">
                        <span class="ic-eyebrow">王城边境 · 铁卫清野</span>
                        <h1>铁冠之下</h1>
                        <p class="ic-motto">你当英雄，AI 当城主</p>
                        <p class="ic-intro">英雄清野，城主补给；下令调兵，按本关目标取胜。</p>
                    </div>
                    <button class="ic-menu-settings" id="campaign-settings" data-command="settings" type="button" aria-label="设置" title="设置">⚙</button>
                </div>
                <div class="ic-menu-actions">
                    <button class="ic-primary ic-menu-campaign" id="campaign-open" data-command="campaign" type="button">战役模式 <span>›</span></button>
                    <div class="ic-menu-subs">
                        <button class="ic-secondary" id="random-open" data-command="random" type="button">随机遭遇战 <span>›</span></button>
                        <button class="ic-secondary" id="drill-start" data-command="start" type="button">练习</button>
                    </div>
                </div>
                <p class="ic-device">摇杆 / WASD 移动 · 倒地10秒后回城复活</p>
                <p id="drill-load-error" class="ic-load-error" role="alert"></p>
            </section>
            <div class="ic-game" id="drill-game" hidden>
                <header class="ic-top">
                    <div class="ic-panel ic-heading">
                        <span class="ic-avatar" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.4c-3.6 0-6.2 2.4-6.2 6v1.4H4.6v1.8h2.1v2.6c0 1.4 1.1 2.5 2.5 2.5h5.6c1.4 0 2.5-1.1 2.5-2.5v-2.6h2.1v-1.8h-1.2V9.4c0-3.6-2.6-6-6.2-6zm0 2.2c2.3 0 4 1.6 4 3.8v1.4h-8V9.4c0-2.2 1.7-3.8 4-3.8zm-2 12.6h4l-.6 2.4h-2.8z"/></svg></span>
                        <div class="ic-vitals">
                            <span class="ic-bar ic-bar-hp" role="img" aria-label="生命值"><i id="hero-hp-fill"></i></span>
                            <span class="ic-bar ic-bar-mp" role="img" aria-label="主技能冷却"><i id="hero-mp-fill"></i></span>
                            <span class="ic-eyebrow" id="hero-health">生命 —</span>
                            <h2 id="hero-name">铁卫·赫兰</h2>
                            <span class="ic-phase" id="map-location">地图与镜头演练</span>
                        </div>
                    </div>
                    <button class="ic-small" id="drill-pause" data-command="pause" aria-label="暂停演练" title="暂停演练">Ⅱ</button>
                </header>
                <div class="ic-camera-tools">
                    <button id="map-zoom" class="ic-small" data-map-command="zoom" aria-label="切换地图缩放">视野 1.0</button>
                    <button id="map-follow" class="ic-small" data-map-command="follow">回到英雄</button>
                </div>
                <section class="ic-map-box ic-panel" aria-label="小地图">
                    <canvas id="map-mini" width="264" height="164" aria-label="点击小地图查看对应区域"></canvas>
                    <span id="map-mode">跟随英雄</span>
                </section>
                <section class="ic-objective ic-panel" aria-label="演练目标">
                    <p class="ic-eyebrow" id="drill-progress">清野 0/0</p>
                    <p id="drill-objective">向右靠近野怪，近战范围内会自动普攻。</p>
                    <span class="ic-combat-counter" id="combat-counter">盾击命中 0 · 突进 0 · 补给 0</span>
                </section>
                <div class="ic-complete ic-panel" id="drill-complete-box" hidden>
                    <strong id="drill-complete">清野演练完成</strong>
                    <p>商路野怪已清除，可继续练习回城补给或返回大厅。</p>
                    <button class="ic-small" id="drill-finish" data-command="menu">返回大厅</button>
                </div>
                <p class="ic-feedback" id="drill-feedback" aria-live="polite"></p>
                <p class="ic-state-banner ic-panel" id="hero-state" aria-live="polite" hidden></p>
                <div class="ic-bottom">
                    <div class="ic-stick-group">
                        <div id="drill-stick" class="ic-stick" role="group" aria-label="移动摇杆">
                            <span class="ic-stick-cross" aria-hidden="true">＋</span><span id="drill-thumb" class="ic-thumb"></span>
                        </div>
                        <span class="ic-control-hint">移动 · WASD / 方向键</span>
                    </div>
                    <div class="ic-skills" aria-label="铁卫技能与回城">
                        <button id="drill-shield" class="ic-skill ic-arc-1" aria-label="盾击"><span class="ic-skill-icon" id="primary-skill-icon">◇</span><span id="primary-skill-name">盾击</span><small id="cooldown-shield">可用 · J</small></button>
                        <button id="drill-dash" class="ic-skill ic-arc-2" aria-label="突进"><span class="ic-skill-icon" id="dash-skill-icon">➶</span><span>突进</span><small id="cooldown-dash">可用 · K</small></button>
                        <button id="drill-recall" class="ic-skill ic-arc-3" aria-label="回城补给"><span class="ic-skill-icon" id="recall-skill-icon">⌂</span><span>回城</span><small id="cooldown-recall">可用 · L</small></button>
                        <button id="drill-interact" class="ic-interact" type="button" aria-label="交互"><span class="ic-skill-icon" id="interact-icon">✋</span><span id="interact-name">交互</span><small id="interact-hint">附近无物</small></button>
                    </div>
                </div>
                <div class="ic-equip" id="interact-equip" role="dialog" aria-label="装备确认" hidden>
                    <p class="ic-equip-title" id="interact-equip-text">是否装备？</p>
                    <p class="ic-equip-note" id="interact-equip-note"></p>
                    <div class="ic-equip-bar" aria-hidden="true"><i id="interact-equip-progress"></i></div>
                    <div class="ic-equip-actions">
                        <button type="button" class="ic-equip-btn" id="interact-equip-yes">是</button>
                        <button type="button" class="ic-equip-btn" id="interact-equip-no">否</button>
                        <button type="button" class="ic-equip-btn is-sell" id="interact-equip-sell">卖出</button>
                    </div>
                </div>
                <p class="ic-portrait">横屏可获得更开阔的战场视野</p>
            </div>
            <section class="ic-menu ic-panel" id="map-loading" hidden>
                <span class="ic-eyebrow">王城边境</span><h2>正在展开地图</h2>
                <p class="ic-intro">正在读取当前场景，准备地图与镜头。</p>
                <button class="ic-small" id="map-load-return" data-command="menu">返回大厅</button>
            </section>
            <section class="ic-pause ic-panel" id="drill-pause-menu" hidden>
                <span class="ic-eyebrow">王城演练</span><h2>演练已暂停</h2><p>英雄移动与技能冷却均已暂停。</p>
                <button class="ic-primary" id="drill-resume" data-command="resume">继续演练</button>
                <button class="ic-small" id="drill-restart" data-command="start">重新演练</button>
                <button class="ic-small" id="drill-return" data-command="menu">返回大厅</button>
            </section>`;
        return element;
    }
    mount(parent) {
        super.mount(parent);
        this.wireSkillIcons();
        const menuBg = this.el.querySelector('.ic-menu-bg');
        if (menuBg) menuBg.style.backgroundImage = 'url("' + publicAsset('images/bg/generated_20261220_112024_c7b601.webp') + '")';
        this.sampleViewer = new CharacterSampleViewer(() => this.render()).mount(this.el);
        const sampleButton = this.el.querySelector('#sample-open');
        // 主界面已去掉「动作检视」入口：按钮不存在时不绑事件，检视面板仍可正常销毁。
        if (sampleButton) {
            const openSample = () => { if (this.app.state.is('menu')) this.sampleViewer.open(); };
            sampleButton.addEventListener('click', openSample);
            this.disposers.push(() => sampleButton.removeEventListener('click', openSample));
        }
        this.disposers.push(() => this.sampleViewer.destroy());
        const targets = { 'drill.start':'drill-start', 'drill.pause':'drill-pause', 'drill.resume':'drill-resume', 'drill.restart':'drill-restart', 'drill.return':'drill-return', 'drill.finish':'drill-finish', 'drill.stick':'drill-stick', 'drill.shield':'drill-shield', 'drill.dash':'drill-dash', 'drill.recall':'drill-recall', 'map.zoom':'map-zoom', 'map.follow':'map-follow', 'map.mini':'map-mini', 'map.load_return':'map-load-return' };
        Object.keys(targets).forEach(id => applyUiId(this.el.querySelector('#' + targets[id]), id));
        const onClick = event => {
            const button = event.target.closest('[data-command],[data-map-command]');
            if (!button || !this.el.contains(button)) return;
            if (button.dataset.mapCommand) {
                this.app.events.emit('map:' + button.dataset.mapCommand);
                return;
            }
            const command = button.dataset.command;
            const mode = this.app.store.get().mode;
            if (command === 'settings') { this.app.events.emit('campaign:open-hall', { tab: 'system' }); return; }
            if (command === 'campaign') { this.app.events.emit('campaign:open-hall'); return; }
            if (command === 'random') { this.app.events.emit('random:open-hall'); return; }
            if (mode === 'campaign' && command === 'start') { this.app.events.emit('campaign:retry'); return; }
            if (mode === 'campaign' && command === 'menu') { this.app.events.emit('campaign:menu'); return; }
            if (mode === 'random' && command === 'start') { this.app.events.emit('random:restart'); return; }
            if (mode === 'random' && command === 'menu') { this.app.events.emit('random:menu'); return; }
            this.app.events.emit('drill:' + command);
        };
        this.el.addEventListener('click', onClick);
        this.disposers.push(() => this.el.removeEventListener('click', onClick));
        this.disposers.push(this.app.store.subscribe(() => this.render()));
        this.disposers.push(this.app.state.subscribe(() => this.render()));
        this.disposers.push(this.app.events.on('map:changed', () => this.renderCamera()));
        this.mini = this.el.querySelector('#map-mini');
        const lookAtMap = event => {
            const rect = this.mini.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            this.app.events.emit('map:look', { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height });
        };
        this.mini.addEventListener('click', lookAtMap);
        this.disposers.push(() => this.mini.removeEventListener('click', lookAtMap));
        // 右下角交互按钮与右侧的装备确认框：事件只读当前世界，不另建一套拾取规则。
        const interactButton = this.el.querySelector('#drill-interact');
        const onInteract = () => {
            const world = this.app.store.get();
            if (this.nearestLoot(world)) { this.pickUpNearest(); return; }
            // 没有可拾取装备时，交互按钮负责开合已占领点位的操作面板。
            if (this.nearestOwnedPoint(world)) this.app.events.emit('campaign:point-toggle');
        };
        interactButton.addEventListener('click', onInteract);
        this.disposers.push(() => interactButton.removeEventListener('click', onInteract));
        const equipYes = this.el.querySelector('#interact-equip-yes');
        const equipNo = this.el.querySelector('#interact-equip-no');
        const equipSell = this.el.querySelector('#interact-equip-sell');
        const onEquipYes = () => this.resolveEquip(true);
        const onEquipNo = () => this.resolveEquip(false);
        const onEquipSell = () => this.resolveEquip('sell');
        equipYes.addEventListener('click', onEquipYes);
        equipNo.addEventListener('click', onEquipNo);
        equipSell.addEventListener('click', onEquipSell);
        this.disposers.push(() => { equipYes.removeEventListener('click', onEquipYes); equipNo.removeEventListener('click', onEquipNo); equipSell.removeEventListener('click', onEquipSell); });
        return this;
    }
    updateFrame(deltaMs) {
        if (this.el && this.sampleViewer && this.app.state.is('menu')) this.sampleViewer.update(deltaMs);
        this.tickEquipDialog(deltaMs);
        this.updateSkillPulses(deltaMs || 0);
    }
    // 单张静态图标：把生成的技能图标挂进按钮，施放时的闪光与冷却反馈仍由程序驱动。
    wireSkillIcons() {
        const attach = (id, key) => {
            const holder = this.el.querySelector('#' + id);
            if (!holder) return;
            const img = document.createElement('img');
            img.className = 'ic-skill-img';
            img.alt = '';
            img.draggable = false;
            img.dataset.key = key;
            img.src = skillIconUrl(key);
            holder.textContent = '';
            holder.appendChild(img);
        };
        attach('primary-skill-icon', 'shield');
        attach('dash-skill-icon', 'dash');
        attach('recall-skill-icon', 'recall');
        const interact = this.el.querySelector('#interact-icon');
        if (interact) buildInteractIcon(interact);
    }
    // 施放脉冲：每个技能真正放出时给按钮打一次光，计时结束后自动收掉。
    updateSkillPulses(deltaMs) {
        const timers = this.castTimers;
        if (!timers || !this.el) return;
        for (let i = 0; i < timers.length; i++) {
            if (!(timers[i] > 0)) continue;
            timers[i] = Math.max(0, timers[i] - deltaMs);
            if (timers[i] > 0) continue;
            const button = this.el.querySelector('#drill-' + SKILL_IDS[i]);
            if (button) button.classList.remove('is-cast');
        }
    }
    // ---- 交互按钮：拾取脚下可拾取的装备，随即弹出最多 3 秒的装备确认 ----
    lootItemName(item) {
        const d = gearDefinition(item && item.definition);
        return d ? d.name : '未知装备';
    }
    nearestLoot(world) {
        const roster = world.mode === 'campaign' ? world.roster : null;
        if (!roster || !Array.isArray(roster.loot) || world.outcome) return null;
        const hero = world.hero;
        let best = null, bestD = 110;
        for (const item of roster.loot) {
            const d = Math.hypot(item.x - hero.x, item.y - hero.y);
            if (d <= bestD) { bestD = d; best = item; }
        }
        return best;
    }
    // 附近已占领、可打开操作面板的点位（矿点/林场/关隘）。
    nearestOwnedPoint(world) {
        const hero = world.hero;
        if (!hero) return null;
        const kinds = ['mine', 'lumberCamp', 'pass'];
        let best = null, bestD = 220;
        for (const item of world.structures || []) {
            if (!item.alive || item.team !== 'player' || kinds.indexOf(item.kind) === -1) continue;
            const d = Math.hypot(item.x - hero.x, item.y - hero.y);
            if (d <= bestD) { bestD = d; best = item; }
        }
        return best;
    }
    pickUpNearest() {
        const world = this.app.store.get();
        const roster = world.roster;
        const item = this.nearestLoot(world);
        if (!item) return;
        const id = item.id;
        const before = (roster.inventory || []).length;
        // 距离、背包上限等规则仍在 rosterAction 里，这里只读结果（emit 是同步的）。
        this.app.events.emit('campaign:extension', { action: 'pickup', id });
        const picked = (roster.inventory || []).length > before && !(roster.loot || []).some(x => x.id === id);
        if (picked) this.openEquipDialog(id);
    }
    openEquipDialog(itemId) {
        const world = this.app.store.get();
        const roster = world.roster;
        const item = roster && (roster.inventory || []).find(x => x.id === itemId);
        if (!item) return;
        const definition = gearDefinition(item.definition);
        const slot = definition ? definition.slot : 'weapon';
        const worn = roster.entries[roster.active] && roster.entries[roster.active].equipment[slot];
        const box = this.el.querySelector('#interact-equip');
        if (!box) return;
        // 再拾一件时，上一个弹窗按「否」结束（不装备），新弹窗顶替重新计时。
        this.pendingEquip = { id: itemId, remaining: 3000, total: 3000 };
        const text = this.el.querySelector('#interact-equip-text');
        if (text) text.textContent = '是否装备 ' + this.lootItemName(item) + '？';
        // 对应栏位已有装备时直接给出战力对比；栏位空着则写出这件新装备的战力。
        const nextPower = gearPower(item), wornPower = worn ? gearPower(worn) : 0;
        const delta = nextPower - wornPower;
        const note = this.el.querySelector('#interact-equip-note');
        if (note) note.textContent = worn
            ? '替换' + (SLOT_NAMES[slot] || '装备') + '：' + this.lootItemName(worn) + ' · 战力 ' + wornPower + ' → ' + nextPower + '（' + (delta > 0 ? '+' : '') + delta + '）'
            : (SLOT_NAMES[slot] || '装备') + '栏空着 · 战力 +' + nextPower;
        // 卖出按钮直接标出这一件能换到的金币，与局内出售走同一公式。
        const sell = this.el.querySelector('#interact-equip-sell');
        if (sell) sell.textContent = '卖出(+' + gearSellPrice(item, world.bonus || {}) + ')';
        box.hidden = false;
        this.tickEquipDialog(0);
    }
    resolveEquip(accept) {
        const pending = this.pendingEquip;
        if (!pending) return;
        const world = this.app.store.get();
        const id = pending.id;
        const hero = world.roster && world.roster.active;
        this.closeEquipDialog();
        // 确认立即生效并关窗：装备交换与卖出都仍走 rosterAction，不另立一套规则。
        if (accept === 'sell') this.app.events.emit('campaign:extension', { action: 'sell', id });
        else if (accept && hero) this.app.events.emit('campaign:extension', { action: 'equip', id, hero });
    }
    tickEquipDialog(deltaMs) {
        const box = this.el && this.el.querySelector('#interact-equip');
        if (!this.pendingEquip || !box) return;
        this.pendingEquip.remaining -= Math.max(0, Number(deltaMs) || 0);
        if (this.pendingEquip.remaining <= 0) { this.closeEquipDialog(); return; }
        const bar = this.el.querySelector('#interact-equip-progress');
        if (bar) bar.style.width = Math.round(this.pendingEquip.remaining / this.pendingEquip.total * 100) + '%';
    }
    closeEquipDialog() {
        this.pendingEquip = null;
        const box = this.el && this.el.querySelector('#interact-equip');
        if (box) box.hidden = true;
    }
    renderCamera() {
        if (!this.el || !this.mini) return;
        const world = this.app.store.get(), map = world.map;
        if (!map) return;
        const c = this.camera.snapshot();
        const setText = (id, value) => { const el = this.el.querySelector('#' + id); if (el.textContent !== value) el.textContent = value; };
        setText('map-zoom', '视野 ' + c.zoom.toFixed(2).replace(/0$/, ''));
        setText('map-mode', c.mode === 'follow' ? '跟随英雄' : '自由查看');
        setText('map-location', '位置 ' + Math.round(world.hero.x) + ', ' + Math.round(world.hero.y));
        const d = this.el.dataset;
        d.sceneId = map.document.sceneId; d.sceneRevision = String(map.document.revision); d.nodeCount = String(map.document.nodes.length);
        d.sourceSceneId = map.source.sceneId; d.sourceSceneRevision = String(map.source.sceneRevision); d.sourceNodeCount = String(map.source.nodeCount);
        d.cameraMode = c.mode; d.cameraZoom = String(c.zoom); d.cameraX = String(c.x); d.cameraY = String(c.y);
        d.cameraLeft = String(c.bounds.left); d.cameraTop = String(c.bounds.top); d.cameraRight = String(c.bounds.right); d.cameraBottom = String(c.bounds.bottom);
        d.mapWidth = String(map.width); d.mapHeight = String(map.height);
        const ctx = this.mini.getContext('2d'), w = this.mini.width, h = this.mini.height;
        if (!ctx) return;
        ctx.fillStyle = '#557c72'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#b8ad84'; ctx.lineWidth = 3;
        map.ground.filter(node => node.editorPreview && node.editorPreview.presetId === 'road').forEach(node => {
            const t = node.transform, angle = t.rotation * Math.PI / 180;
            ctx.beginPath(); ctx.moveTo((t.x - Math.cos(angle) * t.width / 2) / map.width * w, (t.y - Math.sin(angle) * t.width / 2) / map.height * h);
            ctx.lineTo((t.x + Math.cos(angle) * t.width / 2) / map.width * w, (t.y + Math.sin(angle) * t.width / 2) / map.height * h); ctx.stroke();
        });
        map.landmarks.forEach(node => {
            const tags = node.gameplay.tags;
            ctx.fillStyle = tags.indexOf('enemy') !== -1 ? '#c47b79' : tags.indexOf('friendly') !== -1 ? '#b8e4f6' : '#f0cd7c';
            ctx.fillRect(node.transform.x / map.width * w - 5, node.transform.y / map.height * h - 5, 10, 10);
        });
        world.enemies.forEach(enemy => {
            if (!enemy.alive) return;
            ctx.fillStyle = enemy.stunRemaining > 0 ? '#f5de8d' : '#eaa194';
            ctx.beginPath(); ctx.arc(enemy.x / map.width * w, enemy.y / map.height * h, 3.5, 0, Math.PI * 2); ctx.fill();
        });
        ctx.strokeStyle = '#eff5de'; ctx.lineWidth = 2;
        ctx.strokeRect(c.bounds.left / map.width * w, c.bounds.top / map.height * h, (c.bounds.right - c.bounds.left) / map.width * w, (c.bounds.bottom - c.bounds.top) / map.height * h);
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(world.hero.x / map.width * w, world.hero.y / map.height * h, 5, 0, Math.PI * 2); ctx.fill();
    }
    render() {
        if (!this.el) return;
        const find = id => this.el.querySelector('#' + id);
        const state = this.app.state.state;
        if (state !== 'menu' && this.sampleViewer && this.sampleViewer.isOpen) this.sampleViewer.close(false, false);
        const world = this.app.store.get();
        const pauseTitle = find('drill-pause-menu').querySelector('h2');
        if (pauseTitle) pauseTitle.textContent = world.mode === 'random' ? '随机对战已暂停' : '演练已暂停';
        find('drill-menu').hidden = state !== 'menu' || Boolean(this.sampleViewer && this.sampleViewer.isOpen);
        find('drill-game').hidden = state !== 'playing';
        find('drill-pause-menu').hidden = state !== 'paused';
        find('map-loading').hidden = state !== 'loading';
        this.el.dataset.phase = state;
        const text = (id, value) => { const node=find(id); if (node.textContent !== value) node.textContent=value; };
        const combat = world.combat, hero = world.hero;
        const primary = hero.primarySkill || { kind: 'shield', name: '盾击', rangeMul: 1 };
        const skillName = primary.name;
        const skillHits = primary.kind === 'piercing-arrow' ? combat.arrowHits : primary.kind === 'ash-curse' ? combat.ashHits : combat.shieldHits;
        text('hero-name', hero.name || world.heroName || '铁卫·赫兰');
        text('hero-health', '生命 ' + Math.ceil(hero.health) + '/' + Math.ceil(hero.maxHealth));
        const hpFill = find('hero-hp-fill');
        if (hpFill) {
            const hpRatio = hero.maxHealth > 0 ? Math.max(0, Math.min(1, hero.health / hero.maxHealth)) : 0;
            const hpWidth = Math.round(hpRatio * 100) + '%';
            if (hpFill.style.width !== hpWidth) hpFill.style.width = hpWidth;
        }
        const mpFill = find('hero-mp-fill');
        if (mpFill) {
            const cdMax = this.config && Array.isArray(this.config.skillCooldowns) && this.config.skillCooldowns[0] > 0 ? this.config.skillCooldowns[0] : 0;
            const cd = world.cooldowns && world.cooldowns[0] > 0 ? world.cooldowns[0] : 0;
            const mpWidth = Math.round((cdMax > 0 ? Math.max(0, 1 - cd / cdMax) : (cd > 0 ? 0 : 1)) * 100) + '%';
            if (mpFill.style.width !== mpWidth) mpFill.style.width = mpWidth;
        }
        text('primary-skill-name', skillName);
        const primaryKey = primary.kind === 'piercing-arrow' ? 'arrow' : primary.kind === 'ash-curse' ? 'curse' : 'shield';
        const primaryButton = find('drill-shield');
        const primaryImg = primaryButton.querySelector('#primary-skill-icon .ic-skill-img');
        if (primaryImg && primaryImg.dataset.key !== primaryKey) {
            primaryImg.dataset.key = primaryKey;
            primaryImg.src = skillIconUrl(primaryKey);
        }
        // 真实施放才闪：按 casts 计数变化打一次程序化脉冲，不伪造命中或冷却。
        const casts = world.casts || [0, 0, 0];
        if (!this.castSeen) { this.castSeen = [casts[0] || 0, casts[1] || 0, casts[2] || 0]; this.castTimers = [0, 0, 0]; }
        SKILL_IDS.forEach((id, index) => {
            const value = casts[index] || 0;
            if (value > this.castSeen[index]) {
                this.castSeen[index] = value;
                this.castTimers[index] = 460;
                const button = find('drill-' + id);
                if (button) { button.classList.remove('is-cast'); void button.offsetWidth; button.classList.add('is-cast'); }
            } else if (value < this.castSeen[index]) {
                this.castSeen[index] = value;
            }
        });
        find('drill-shield').title = primary.kind === 'piercing-arrow' ? '沿朝向穿透一线敌人，墙体会挡箭 · J' : primary.kind === 'ash-curse' ? '锁定射程内最近敌人，落点圆形爆发 · J' : '近身前方扇形，眩晕并击退 · J';
        find('drill-shield').parentElement.setAttribute('aria-label', (hero.name || '铁卫') + '技能与回城');
        text('drill-progress', '清野 ' + combat.kills + '/' + combat.goalKills);
        text('drill-objective', world.feedback);
        text('combat-counter', skillName + '命中 ' + (skillHits || 0) + ' · 突进 ' + world.casts[1] + ' · 补给 ' + combat.recalls);
        const stateText = hero.down ? '倒地 · ' + Math.ceil(hero.respawnRemaining) + '秒后回城复活' : hero.recallRemaining > 0 ? '回城引导 · ' + hero.recallRemaining.toFixed(1) + '秒 · 移动可打断' : '';
        text('hero-state', stateText);
        find('hero-state').hidden = !stateText;
        const d = this.el.dataset;
        d.worldTime = String(world.elapsed);
        d.heroId = hero.id || 'guard'; d.heroName = hero.name || '铁卫·赫兰';
        d.heroHealth = String(hero.health); d.heroMaxHealth = String(hero.maxHealth); d.heroDown = String(hero.down); d.heroX = String(hero.x); d.heroY = String(hero.y);
        d.skillName = skillName; d.skillKind = primary.kind; d.skillHits = String(combat.skillHits || 0);
        d.arrowHits = String(combat.arrowHits || 0); d.ashHits = String(combat.ashHits || 0);
        d.skillCasts = String(world.casts[0]); d.skillCooldown = String(world.cooldowns[0]);
        d.kills = String(combat.kills); d.aliveEnemies = String(world.enemies.filter(enemy => enemy.alive).length);
        d.normalHits = String(combat.normalHits); d.shieldHits = String(combat.shieldHits); d.damageDealt = String(combat.damageDealt); d.damageTaken = String(combat.damageTaken);
        d.deaths = String(combat.deaths); d.revives = String(combat.revives); d.recalls = String(combat.recalls);
        d.recallRemaining = String(hero.recallRemaining); d.dashRemaining = String(hero.dashRemaining); d.disengageRemaining = String(hero.disengageRemaining);
        d.shieldCasts = String(world.casts[0]); d.dashCasts = String(world.casts[1]); d.recallCasts = String(world.casts[2]);
        d.shieldCooldown = String(world.cooldowns[0]); d.dashCooldown = String(world.cooldowns[1]); d.recallCooldown = String(world.cooldowns[2]);
        d.enemyHealthTotal = String(world.enemies.reduce((sum, enemy) => sum + enemy.health, 0));
        d.firstEnemyHealth = String(world.enemies[0] ? world.enemies[0].health : 0);
        d.firstEnemyStun = String(world.enemies[0] ? world.enemies[0].stunRemaining : 0);
        text('drill-feedback', world.feedback);
        text('drill-load-error', world.startError || '');
        // 有可拾取装备，或靠近已占领点位时，交互按钮才激活；其余置灰并写明原因。
        const interact = find('drill-interact');
        if (interact) {
            const loot = this.nearestLoot(world);
            const point = this.nearestOwnedPoint(world);
            const roster = world.mode === 'campaign' ? world.roster : null;
            const anyLoot = Boolean(roster && Array.isArray(roster.loot) && roster.loot.length);
            const full = Boolean(roster && (roster.inventory || []).length >= 24);
            const ready = (Boolean(loot) && !full) || Boolean(point);
            interact.disabled = !ready;
            interact.classList.toggle('is-ready', ready);
            text('interact-name', loot ? '拾取' : '交互');
            const pointName = point ? (POINT_NAMES[point.kind] || '点位') : '';
            text('interact-hint', loot ? (full ? '背包已满' : this.lootItemName(loot)) : pointName ? '操作' + pointName : anyLoot ? '走近才能拾取' : '附近无物');
            interact.setAttribute('aria-label', loot ? '拾取 ' + this.lootItemName(loot) : pointName ? '操作' + pointName : '交互（附近没有可交互的对象）');
        }
        if (state !== 'playing') this.closeEquipDialog();
        find('drill-complete-box').hidden = !world.complete;
        find('drill-progress').parentElement.hidden = world.complete;
        SKILL_IDS.forEach((id, index) => {
            const remaining = Math.ceil(world.cooldowns[index]);
            text('cooldown-' + id, remaining > 0 ? remaining + ' 秒' : '可用 · ' + ['J','K','L'][index]);
            const button = find('drill-' + id);
            const cooling = remaining > 0;
            button.classList.toggle('is-cooling', cooling);
            button.disabled = hero.down;
            if (id === 'recall' && hero.recallRemaining > 0) text('cooldown-recall', '引导中');
            else if (id === 'recall' && !cooling && hero.disengageRemaining > 0) text('cooldown-recall', '脱战 ' + Math.ceil(hero.disengageRemaining) + '秒');
            button.setAttribute('aria-label', (index === 0 ? skillName : SKILL_NAMES[index]) + (cooling ? '，冷却中' : ''));
            // 不禁用真实按钮：冷却中的再次输入由玩法系统解释，不产生第二次施放。
        });
    }
}
