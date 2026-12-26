import { UiComponent } from '../componentBase.js';
import { CharacterSampleViewer } from './CharacterSampleViewer.js';
import { PartAtlasEditor } from './PartAtlasEditor.js';
import { applyUiId } from '../uiId.js';
import { selectedFactionId } from '../../systems/progressService.js';
import { activeFactionId, factionDef, factionList, factionLockLabel, isFactionSelectable } from './factionData.js';
import { SKILL_IDS, SKILL_NAMES } from '../../systems/drillSystem.js';
import { isUltimateUnlocked, ultimateUnlockLevel, isUltimateCharged, ultimateCharge, ULTIMATE_CHARGE_MAX } from '../../config/shared/combat.js';
import { findHeroObstacle, resolveHeroInteract } from '../../systems/heroCombat.js';
import { gearDefinition, gearPower, gearSellPrice, SLOT_NAMES } from '../../config/campaignExpansion.js';
import { skillIconUrl } from '../../world/skillIcons.js';
import { publicAsset } from '../publicAsset.js';

// 交互/拾取没有单独生成图片，用同色描线的手袋矢量图补齐，避免按钮出现裸符号。
// 用命名空间接口逐个建节点：直写 innerHTML 含 SVG 会被平台兼容脚本接管并在启动阶段报错。
const SVG_NS = 'http://www.w3.org/2000/svg';
const INTERACT_PATH = 'M8 9V8a4 4 0 018 0v1h1.6c.8 0 1.5.6 1.6 1.4l.7 8.2c.1 1-.7 1.9-1.7 1.9H5.8c-1 0-1.8-.9-1.7-1.9l.7-8.2C4.9 9.6 5.6 9 6.4 9H8zm1.6 0h4.8V8a2.4 2.4 0 10-4.8 0v1z';
const POINT_NAMES = { mine: '矿点', lumberCamp: '林场', pass: '关隘', market: '商店', mercenaryCamp: '雇佣兵营地' };
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 技能图标缺失（新族技能 kind 尚未登记图标）时退回文字符号，不贴人族技能图，也不留坏图。
function applySkillIcon(img, key, glyph) {
    if (!img) return;
    const url = skillIconUrl(key);
    if (img.dataset.key !== key) {
        img.dataset.key = key;
        img.src = url || '';
        img.hidden = !url;
        const holder = img.parentElement;
        if (holder) {
            let fallback = holder.querySelector('.ic-skill-glyph');
            if (!url) {
                if (!fallback) {
                    fallback = document.createElement('span');
                    fallback.className = 'ic-skill-glyph';
                    holder.appendChild(fallback);
                }
                fallback.textContent = glyph;
            } else if (fallback && fallback.parentNode) {
                fallback.parentNode.removeChild(fallback);
            }
        }
    }
}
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
        this.factionId = activeFactionId((this.app && this.app.factionId) || selectedFactionId());
    }
    createElement() {
        const element = document.createElement('div');
        element.className = 'ic-safe';
        element.innerHTML = `
            <section class="ic-menu ic-panel" id="drill-menu" data-ui-id="drill.menu">
                <div class="ic-menu-bg" aria-hidden="true"></div>
                <div class="ic-menu-head">
                    <div class="ic-menu-title">
                        <span class="ic-eyebrow">阵营大厅</span>
                        <h1>铁冠之下</h1>
                        <p class="ic-motto">你当英雄，AI 当城主</p>
                        <p class="ic-intro">英雄清野，城主补给；下令调兵，按本关目标取胜。</p>
                    </div>
                    <button class="ic-menu-settings" id="campaign-settings" data-command="settings" type="button" aria-label="设置" title="设置">⚙</button>
                </div>
                <div class="ic-menu-faction-row">
                    <div class="ic-menu-factions" id="menu-factions" role="group" aria-label="选择阵营"></div>
                </div>
                <div class="ic-menu-actions">
                    <button class="ic-primary ic-menu-campaign" id="campaign-open" data-command="campaign" type="button">战役模式 <span>›</span></button>
                    <div class="ic-menu-subs">
                        <button class="ic-secondary" id="random-open" data-command="random" type="button">随机遭遇战 <span>›</span></button>
                        <button class="ic-secondary" id="drill-start" data-command="start" type="button">练习</button>
                        <button class="ic-secondary" id="meta-open" data-command="meta" type="button">图鉴 · 周常</button>
                        <button class="ic-secondary" id="test-fixture-open" data-command="test-fixture" type="button">功能验证</button>
                        <button class="ic-secondary" id="part-atlas-open" type="button">部位图集</button>
                    </div>
                </div>
                <p class="ic-device">摇杆 / WASD 移动 · 倒地10秒后回城复活</p>
            </section>
            <p id="drill-load-error" class="ic-load-error" role="alert"></p>
            <div class="ic-game" id="drill-game" hidden>
                <header class="ic-top">
                    <div class="ic-panel ic-heading" id="drill-heading" role="button" tabindex="0" aria-label="回到英雄" title="点信息板回到英雄">
                        <span class="ic-avatar" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.4c-3.6 0-6.2 2.4-6.2 6v1.4H4.6v1.8h2.1v2.6c0 1.4 1.1 2.5 2.5 2.5h5.6c1.4 0 2.5-1.1 2.5-2.5v-2.6h2.1v-1.8h-1.2V9.4c0-3.6-2.6-6-6.2-6zm0 2.2c2.3 0 4 1.6 4 3.8v1.4h-8V9.4c0-2.2 1.7-3.8 4-3.8zm-2 12.6h4l-.6 2.4h-2.8z"/></svg></span>
                        <div class="ic-vitals">
                            <div class="ic-vital-line">
                                <span class="ic-bar ic-bar-hp" role="img" aria-label="生命值"><i id="hero-hp-fill"></i></span>
                                <span class="ic-eyebrow" id="hero-health">生命 —</span>
                            </div>
                            <div class="ic-vital-line">
                                <span class="ic-bar ic-bar-mp" role="img" aria-label="主技能冷却"><i id="hero-mp-fill"></i></span>
                            </div>
                            <h2 id="hero-name">英雄</h2>
                            <span class="ic-phase" id="map-location">地图与镜头演练</span>
                            <span class="ic-phase" id="corpse-stock" hidden></span>
                            <!-- 战役等级/经验在 CampaignUi 挂载时搬到这里，与英雄状态合成一张卡；演练/随机战保持为空。 -->
                            <div class="ic-level-slot" id="hero-level-slot"></div>
                        </div>
                    </div>
                    <button class="ic-small" id="drill-pause" data-command="pause" aria-label="暂停演练" title="暂停演练">Ⅱ</button>
                </header>
                <div class="ic-camera-tools">
                    <button id="campaign-camera-follow" class="ic-small" type="button" aria-label="回到英雄（跟随镜头）" title="回到英雄：镜头重新跟随英雄（不是部队跟随）">回英雄</button>
                    <button id="map-zoom" class="ic-small" data-map-command="zoom" aria-label="切换地图缩放">视野 1.0</button>
                </div>
                <section class="ic-map-box ic-panel" aria-label="小地图">
                    <canvas id="map-mini" width="264" height="164" aria-label="点击小地图查看对应区域"></canvas>
                    <span id="map-mode">跟随英雄</span>
                </section>
                <section class="ic-objective ic-panel" aria-label="演练目标">
                    <p class="ic-eyebrow" id="drill-progress">清野 0/0</p>
                    <p id="drill-objective">向右靠近野怪，近战范围内会自动普攻。</p>
                    <span class="ic-combat-counter" id="combat-counter">主技能命中 0 · 副技能 0 · 专属技能 0 · 回城 0</span>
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
                        <div id="drill-stick" class="ic-move-zone" role="group" aria-label="左下移动区：按下拖动移动英雄">
                            <span class="ic-stick-cross" aria-hidden="true">＋</span><span id="drill-thumb" class="ic-thumb"></span>
                        </div>
                        <span class="ic-control-hint">左下区域拖动移动 · 其余拖动镜头 · WASD / 方向键</span>
                    </div>
                    <div class="ic-funcs">
                        <button id="drill-recall" class="ic-func-btn" type="button" aria-label="回城补给"><span class="ic-skill-icon" id="recall-skill-icon">⌂</span><span>回城</span><small id="cooldown-recall">可用 · L</small></button>
                        <button id="drill-place-totem" class="ic-func-btn" type="button" hidden aria-label="插图腾"><span class="ic-skill-icon">⛯</span><span>图腾</span><small id="cooldown-totem">可用</small></button>
                        <button id="drill-toggle-root" class="ic-func-btn" type="button" hidden aria-label="扎根"><span class="ic-skill-icon">🌿</span><span>扎根</span><small id="cooldown-root">可用</small></button>
                    </div>
                    <div class="ic-skills" aria-label="英雄技能">
                        <button id="drill-shield" class="ic-skill ic-arc-1" aria-label="盾击"><span class="ic-skill-icon" id="primary-skill-icon">◇</span><span id="primary-skill-name">盾击</span><small id="cooldown-shield">可用 · J</small></button>
                        <button id="drill-skill2" class="ic-skill ic-arc-2" aria-label="副技能"><span class="ic-skill-icon" id="skill2-skill-icon">◆</span><span id="skill2-skill-name">副技能</span><small id="cooldown-skill2">可用 · K</small></button>
                        <button id="drill-skill3" class="ic-skill ic-arc-3" aria-label="大招"><span class="ic-skill-icon" id="skill3-skill-icon">✦</span><span id="skill3-skill-name">专属技能</span><small id="cooldown-skill3">可用 · U</small><i class="ic-ultimate-tag" aria-hidden="true">大招</i></button>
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
                <h2>游戏已暂停</h2>
                <div class="ic-pause-settings" id="drill-pause-settings" role="group" aria-label="游戏设置">
                    <div class="ic-pause-settings-head"><b>设置</b></div>
                    <label class="ic-pause-set"><span>声音开关</span><input type="checkbox" id="drill-pause-sound" aria-label="声音开关"></label>
                    <label class="ic-pause-set" id="drill-pause-fog-row"><span>迷雾过渡效果</span><input type="checkbox" id="drill-pause-fog" aria-label="迷雾过渡效果"></label>
                    <label class="ic-pause-set is-wide" id="drill-pause-fog-speed-row"><span>迷雾过渡速度</span><input type="range" id="drill-pause-fog-speed" min="50" max="200" step="10" aria-label="迷雾过渡速度（0.5 到 2 倍）"><b id="drill-pause-fog-speed-value">1.0×</b></label>
                    <label class="ic-pause-set"><span>配乐音量</span><input type="range" id="drill-pause-music" min="0" max="100" step="1" aria-label="配乐音量"><b id="drill-pause-music-value">25%</b></label>
                    <label class="ic-pause-set"><span>音效音量</span><input type="range" id="drill-pause-sfx" min="0" max="100" step="1" aria-label="音效音量"><b id="drill-pause-sfx-value">50%</b></label>
                </div>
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
        this.partAtlasEditor = new PartAtlasEditor(() => this.render()).mount(this.el);
        const sampleButton = this.el.querySelector('#sample-open');
        // 主界面已去掉「动作检视」入口：按钮不存在时不绑事件，检视面板仍可正常销毁。
        if (sampleButton) {
            const openSample = () => { if (this.app.state.is('menu')) this.sampleViewer.open(); };
            sampleButton.addEventListener('click', openSample);
            this.disposers.push(() => sampleButton.removeEventListener('click', openSample));
        }
        this.disposers.push(() => this.sampleViewer.destroy());
        const partAtlasButton = this.el.querySelector('#part-atlas-open');
        if (partAtlasButton) {
            const openPartAtlas = () => { if (this.app.state.is('menu')) this.partAtlasEditor.open(); };
            partAtlasButton.addEventListener('click', openPartAtlas);
            this.disposers.push(() => partAtlasButton.removeEventListener('click', openPartAtlas));
        }
        this.disposers.push(() => this.partAtlasEditor.destroy());
        const targets = { 'drill.start':'drill-start', 'drill.pause':'drill-pause', 'drill.resume':'drill-resume', 'drill.restart':'drill-restart', 'drill.return':'drill-return', 'drill.finish':'drill-finish', 'drill.stick':'drill-stick', 'drill.shield':'drill-shield', 'drill.skill2':'drill-skill2', 'drill.skill3':'drill-skill3', 'drill.recall':'drill-recall', 'map.zoom':'map-zoom', 'map.follow':'drill-heading', 'map.mini':'map-mini', 'map.load_return':'map-load-return' };
        Object.keys(targets).forEach(id => applyUiId(this.el.querySelector('#' + targets[id]), id));
        const factionBox = this.el.querySelector('#menu-factions');
        if (factionBox) {
            const onFactionClick = (e) => {
                const card = e.target.closest('[data-faction]');
                if (!card || card.disabled) return;
                const id = card.getAttribute('data-faction');
                // 锁定/不可玩阵营与未知 id 一律不切换；切族不改存档内容（非破坏性），无需二次确认。
                if (!isFactionSelectable(id)) return;
                if (id === activeFactionId(this.app.factionId || this.factionId)) return;
                this.app.events.emit('faction:select', { factionId: id });
                // ironCrown 同步处理事件；以事件处理后的 app.factionId 为准，不预先写脏本地状态。
                this.factionId = activeFactionId(this.app.factionId || this.factionId);
                this.factionsDirty = true;
                this.render();
            };
            factionBox.addEventListener('click', onFactionClick);
            this.disposers.push(() => factionBox.removeEventListener('click', onFactionClick));
        }
        this.disposers.push(this.app.events.on('faction:changed', ({ factionId } = {}) => {
            this.factionId = activeFactionId(factionId || this.app.factionId || this.factionId);
            this.factionsDirty = true;
            this.render();
        }));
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
            if (command === 'meta') { this.app.events.emit('meta:open'); return; }
            if (command === 'test-fixture') { this.app.events.emit('campaign:test-fixture'); return; }
            if (mode === 'campaign' && command === 'start') { this.app.events.emit('campaign:retry'); return; }
            if (mode === 'campaign' && command === 'menu') { this.app.events.emit('campaign:menu'); return; }
            if (mode === 'random' && command === 'start') { this.app.events.emit('random:restart'); return; }
            if (mode === 'random' && command === 'menu') { this.app.events.emit('random:menu'); return; }
            this.app.events.emit('drill:' + command);
        };
        this.el.addEventListener('click', onClick);
        this.disposers.push(() => this.el.removeEventListener('click', onClick));
        // 镜头回英雄：显式按钮 + 英雄信息板都发 map:follow；引导 camera 步另记一次 guide-action。
        const followCamera = () => {
            if (!this.app.state.is('playing')) return;
            this.app.events.emit('map:follow');
            const world = this.app.store.get();
            // 只在镜头引导步（第 2 步，index 1）记 guide-action，避免在移动步/其它步提前预记。
            if (world && world.tutorial && !world.tutorial.done && world.tutorial.step === 1) this.app.events.emit('campaign:guide-action', { step: 'camera' });
        };
        const cameraFollowButton = this.el.querySelector('#campaign-camera-follow');
        if (cameraFollowButton) {
            cameraFollowButton.addEventListener('click', followCamera);
            this.disposers.push(() => cameraFollowButton.removeEventListener('click', followCamera));
        }
        // 英雄信息板整块可点：保留快捷回镜头（显式按钮是主入口，信息板是补充）。
        const heading = this.el.querySelector('#drill-heading');
        if (heading) {
            const onKey = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); followCamera(); } };
            heading.addEventListener('click', followCamera);
            heading.addEventListener('keydown', onKey);
            this.disposers.push(() => { heading.removeEventListener('click', followCamera); heading.removeEventListener('keydown', onKey); });
        }
        // 回城补给移入功能按钮：点击发军令事件，冷却显示挂在按钮上。
        const recallButton = this.el.querySelector('#drill-recall');
        if (recallButton) {
            const recall = () => { if (this.app.state.is('playing')) this.app.events.emit('hero:recall'); };
            recallButton.addEventListener('click', recall);
            this.disposers.push(() => recallButton.removeEventListener('click', recall));
        }
        const totemButton = this.el.querySelector('#drill-place-totem');
        if (totemButton) {
            const placeTotem = () => { if (this.app.state.is('playing')) this.app.events.emit('hero:place-totem'); };
            totemButton.addEventListener('click', placeTotem);
            this.disposers.push(() => totemButton.removeEventListener('click', placeTotem));
        }
        const rootButton = this.el.querySelector('#drill-toggle-root');
        if (rootButton) {
            const toggleRoot = () => { if (this.app.state.is('playing')) this.app.events.emit('hero:toggle-root'); };
            rootButton.addEventListener('click', toggleRoot);
            this.disposers.push(() => rootButton.removeEventListener('click', toggleRoot));
        }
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
        // 交互按下即响应（pointerdown），不再等 click 抬起；判定与 runtime 共用 resolveHeroInteract。
        const interactButton = this.el.querySelector('#drill-interact');
        const onInteract = () => {
            const world = this.app.store.get();
            const context = this.interactContext(world);
            if (context.type === 'loot') { this.pickUpNearest(); return; }
            // 没有拾取目标/可操作点位时，交互按钮负责开合已占领点位的操作面板。
            if (context.type === 'point') { this.app.events.emit('campaign:point-toggle'); return; }
            if (context.type === 'enemy' || context.type === 'obstacle' || context.type === 'forward') {
                // 统一走 hero:interact：迎战/岩石/空挥的优先级与冷却由 heroCombat 重新判定。
                // 旧事件 hero:attack-obstacle 仍由两套 system 监听兼容（外部脚本/旧入口）。
                const payload = { type: context.type };
                if (context.type === 'obstacle') payload.obstacleId = context.obstacle.id;
                if (context.type === 'enemy') payload.enemyId = context.enemyId || (context.enemy && context.enemy.id) || '';
                this.app.events.emit('hero:interact', payload);
            }
        };
        const onInteractPointerDown = event => {
            if (event.button !== 0) return;
            event.preventDefault();
            onInteract();
        };
        const onInteractClick = event => {
            // 键盘/辅助技术触发的 click（detail=0）兜底；指针 click 已在按下时处理，避免双发。
            if (event.detail === 0) onInteract();
        };
        interactButton.addEventListener('pointerdown', onInteractPointerDown);
        interactButton.addEventListener('click', onInteractClick);
        this.disposers.push(() => {
            interactButton.removeEventListener('pointerdown', onInteractPointerDown);
            interactButton.removeEventListener('click', onInteractClick);
        });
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
        // 暂停设置：声音开关 / 配乐音量 / 音效音量 / 迷雾过渡效果。写入 CampaignAudio.settings 并持久化。
        const pauseAudio = () => (this.app.audio && typeof this.app.audio.configure === 'function') ? this.app.audio : null;
        const bindPause = (id, eventName, handler) => {
            const node = this.el.querySelector('#' + id);
            if (!node) return;
            node.addEventListener(eventName, handler);
            this.disposers.push(() => node.removeEventListener(eventName, handler));
        };
        bindPause('drill-pause-sound', 'change', event => {
            const audio = pauseAudio();
            if (audio) audio.configure('muted', !event.currentTarget.checked);
        });
        bindPause('drill-pause-fog', 'change', event => {
            const audio = pauseAudio();
            if (audio) audio.configure('fogTransition', event.currentTarget.checked);
            if (this.app.renderer) this.app.renderer.fogTransitionEnabled = event.currentTarget.checked;
            const speed = this.el.querySelector('#drill-pause-fog-speed');
            if (speed) speed.disabled = !event.currentTarget.checked;
        });
        bindPause('drill-pause-fog-speed', 'input', event => {
            const percent = Math.max(50, Math.min(200, Number(event.currentTarget.value) || 100));
            const label = this.el.querySelector('#drill-pause-fog-speed-value');
            if (label) label.textContent = (percent / 100).toFixed(1) + '×';
            const audio = pauseAudio();
            if (audio) audio.configure('fogSpeed', percent / 100);
            if (this.app.renderer) this.app.renderer.fogSpeed = percent / 100;
        });
        const bindPauseVolume = (id, key, labelId) => {
            bindPause(id, 'input', event => {
                const percent = Math.max(0, Math.min(100, Number(event.currentTarget.value) || 0));
                const label = this.el.querySelector('#' + labelId);
                if (label) label.textContent = Math.round(percent) + '%';
                const audio = pauseAudio();
                if (audio) audio.configure(key, percent / 100);
            });
        };
        bindPauseVolume('drill-pause-music', 'music', 'drill-pause-music-value');
        bindPauseVolume('drill-pause-sfx', 'sfx', 'drill-pause-sfx-value');
        return this;
    }
    updateFrame(deltaMs) {
        if (this.el && this.sampleViewer && this.app.state.is('menu')) this.sampleViewer.update(deltaMs);
        this.tickEquipDialog(deltaMs);
        this.updateSkillPulses(deltaMs || 0);
    }
    // 暂停设置的显示值从 CampaignAudio.settings 读取；只在进入暂停/重绘时同步，拖动中的滑块不回写。
    syncPauseSettings() {
        const audio = this.app.audio && this.app.audio.settings;
        if (!audio) return;
        const query = id => this.el.querySelector('#' + id);
        const sound = query('drill-pause-sound');
        if (sound) sound.checked = !audio.muted;
        const fog = query('drill-pause-fog');
        if (fog) fog.checked = audio.fogTransition !== false;
        const world = this.app.store.get();
        const hasFog = Boolean(world && world.fog);
        const fogRow = query('drill-pause-fog-row');
        if (fogRow) fogRow.hidden = !hasFog;
        const fogSpeedRow = query('drill-pause-fog-speed-row');
        if (fogSpeedRow) fogSpeedRow.hidden = !hasFog;
        const fogSpeed = query('drill-pause-fog-speed');
        if (fogSpeed) {
            if (document.activeElement !== fogSpeed) fogSpeed.value = String(Math.round((Number(audio.fogSpeed) || 1) * 100));
            fogSpeed.disabled = !hasFog || audio.fogTransition === false;
        }
        const fogSpeedLabel = query('drill-pause-fog-speed-value');
        if (fogSpeedLabel) fogSpeedLabel.textContent = (Number(audio.fogSpeed) || 1).toFixed(1) + '×';
        [['drill-pause-music', 'music', 'drill-pause-music-value'], ['drill-pause-sfx', 'sfx', 'drill-pause-sfx-value']].forEach(item => {
            const input = query(item[0]);
            const percent = Math.round((Number(audio[item[1]]) || 0) * 100);
            if (input && document.activeElement !== input) input.value = String(percent);
            const label = query(item[2]);
            if (label) label.textContent = percent + '%';
        });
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
        attach('skill2-skill-icon', 'guarding-stance');
        attach('skill3-skill-icon', 'iron-quake');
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
        const kinds = ['mine', 'lumberCamp', 'pass', 'market', 'mercenaryCamp'];
        let best = null, bestD = 220;
        for (const item of world.structures || []) {
            if (!item.alive || item.team !== 'player' || kinds.indexOf(item.kind) === -1) continue;
            const d = Math.hypot(item.x - hero.x, item.y - hero.y);
            if (d <= bestD) { bestD = d; best = item; }
        }
        return best;
    }
    // 可交互的岩石/路障（runtime 的 findHeroObstacle 只在英雄可攻击、目标存活且在普攻距离内时返回）。
    nearestObstacle(world) {
        if (!world || !world.hero) return null;
        const found = findHeroObstacle(world);
        return found && found.id ? found : null;
    }
    obstacleLabel(obstacle) {
        const kind = obstacle && obstacle.kind === 'barricade' ? '路障' : '岩石';
        const target = (obstacle && (obstacle.name || (obstacle.node && obstacle.node.name))) || kind;
        return { kind, target };
    }
    /**
     * 交互判定的唯一来源：heroCombat.resolveHeroInteract（UI 显示、按下响应、runtime 执行共用同一份）。
     * 优先级：普攻范围内有可打敌人（迎战）> 可拾取装备（背包未满）> 可攻击岩石/路障 > 已占领点位
     * > 背包满提示 > 空挥。倒地/结算时只保留拾取/点位/提示，不迎战也不空挥。
     */
    interactContext(world) {
        return resolveHeroInteract(world, (world && world.combatConfig) || this.config);
    }
    pickUpNearest() {
        const world = this.app.store.get();
        const roster = world.roster;
        const item = this.nearestLoot(world);
        if (!item) return;
        const id = item.id;
        const before = (roster.inventory || []).length;
        const beforeIds = new Set((roster.inventory || []).map(entry => entry.id));
        // 距离、背包上限等规则仍在 rosterAction 里，这里只读结果（emit 是同步的）。
        this.app.events.emit('campaign:extension', { action: 'pickup', id });
        // 拾取时系统会把本局 loot:id 换成持久 item:<n>；确认框必须用新入库的 item id，不能用旧掉落 id。
        const added = (roster.inventory || []).find(entry => !beforeIds.has(entry.id));
        const picked = Boolean(added) && (roster.inventory || []).length > before && !(roster.loot || []).some(x => x.id === id);
        if (picked && added) this.openEquipDialog(added.id);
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
        const follow = this.el.querySelector('#campaign-camera-follow');
        if (follow) {
            follow.classList.toggle('is-free', c.mode === 'free');
            follow.dataset.cameraMode = c.mode;
            follow.setAttribute('aria-label', c.mode === 'free' ? '回到英雄（当前自由查看，点击跟随）' : '回到英雄（跟随镜头）');
        }
        // 战役/随机隐藏 .ic-map-box，小地图不可见；只在演练对局里重画，省掉每帧无用的 264×164 绘制。
        if (world.mode !== 'drill' || !this.app.state.is('playing')) return;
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
    renderFactions() {
        const box = this.el.querySelector('#menu-factions');
        if (!box) return;
        const factions = factionList();
        box.innerHTML = factions.map(f => {
            const active = f.id === this.factionId;
            const locked = !isFactionSelectable(f.id);
            const lockLabel = factionLockLabel(f);
            const brief = [f.brief, lockLabel].filter(Boolean).join(' · ');
            return `<button type="button" class="ic-menu-faction ${active ? 'active' : ''} ${locked ? 'locked' : ''}" data-faction="${esc(f.id)}"${locked ? ' disabled aria-disabled="true"' : ''} title="${esc(brief)}">
                <span class="ic-menu-faction-name">${esc(f.name || f.id)}</span>
                <span class="ic-menu-faction-brief">${esc(brief)}</span>
            </button>`;
        }).join('');
        // 标题与眉标也跟随当前阵营，避免切到新族后仍显示铁冠标题/口号。
        const current = factionDef(this.factionId);
        // 名称兜底也要随阵营走：标题缺失时用 id/通用词，绝不保留上一族的标题。
        const title = current ? (current.title || current.name || current.id || '阵营') : '阵营';
        const h1 = this.el.querySelector('.ic-menu-title h1');
        if (h1) h1.textContent = title;
        const eyebrow = this.el.querySelector('.ic-menu-title .ic-eyebrow');
        if (eyebrow) {
            const signature = current && current.signature && current.signature.name;
            eyebrow.textContent = current ? [current.name || current.id, signature].filter(Boolean).join(' · ') : '';
        }
    }

    render() {
        if (!this.el) return;
        const find = id => this.el.querySelector('#' + id);
        const state = this.app.state.state;
        if (state !== 'menu' && this.sampleViewer && this.sampleViewer.isOpen) this.sampleViewer.close(false, false);
        if (state !== 'menu' && this.partAtlasEditor && this.partAtlasEditor.isOpen) this.partAtlasEditor.close();
        const world = this.app.store.get();
        const pauseTitle = find('drill-pause-menu').querySelector('h2');
        if (pauseTitle) pauseTitle.textContent = '游戏已暂停';
        const editorOpen = Boolean(this.partAtlasEditor && this.partAtlasEditor.isOpen);
        find('drill-menu').hidden = state !== 'menu' || Boolean(this.sampleViewer && this.sampleViewer.isOpen) || editorOpen;
        // 阵营菜单只在菜单页/阵营变化时重建 innerHTML；对局中每次 store mutate 不再重排隐藏菜单。
        if (state === 'menu') {
            if (this.factionsDirty !== false || this.factionsBuilt !== true) {
                this.renderFactions();
                this.factionsDirty = false;
                this.factionsBuilt = true;
            }
        } else {
            this.factionsDirty = true;
        }
        find('drill-game').hidden = state !== 'playing';
        find('drill-pause-menu').hidden = state !== 'paused';
        if (state === 'paused') this.syncPauseSettings();
        find('map-loading').hidden = state !== 'loading';
        this.el.dataset.phase = state;
        const text = (id, value) => { const node=find(id); if (node.textContent !== value) node.textContent=value; };
        const combat = world.combat, hero = world.hero;
        const primary = hero.primarySkill || { kind: 'shield', name: '盾击', rangeMul: 1 };
        const skillName = primary.name;
        const skillHits = primary.kind === 'piercing-arrow' ? combat.arrowHits : primary.kind === 'ash-curse' ? combat.ashHits : combat.shieldHits;
        text('hero-name', hero.name || world.heroName || '英雄');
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
        const primaryKey = primary.kind === 'piercing-arrow' ? 'arrow' : primary.kind === 'ash-curse' ? 'curse' : primary.kind === 'shield' ? 'shield' : primary.kind;
        const primaryButton = find('drill-shield');
        applySkillIcon(primaryButton.querySelector('#primary-skill-icon .ic-skill-img'), primaryKey, '◇');
        const skill2 = hero.skill2 || null;
        const skill2Name = skill2 ? skill2.name : '副技能未解锁';
        text('skill2-skill-name', skill2Name);
        const skill2Key = skill2 ? skill2.kind : 'guarding-stance';
        const skill2Button = find('drill-skill2');
        applySkillIcon(skill2Button.querySelector('#skill2-skill-icon .ic-skill-img'), skill2Key, '◆');
        skill2Button.hidden = !skill2;
        const skill3 = hero.skill3 || null;
        const skill3Locked = skill3 ? !isUltimateUnlocked(world, hero) : false;
        const skill3Charged = skill3 && !skill3Locked ? isUltimateCharged(world) : false;
        const skill3Name = !skill3 ? '专属技能未解锁' : (skill3Locked ? '专属技能未解锁' : (skill3Charged ? skill3.name : '专属技能充能中'));
        text('skill3-skill-name', skill3Name);
        const skill3Key = skill3 ? skill3.kind : 'iron-quake';
        const skill3Button = find('drill-skill3');
        applySkillIcon(skill3Button.querySelector('#skill3-skill-icon .ic-skill-img'), skill3Key, '✦');
        skill3Button.hidden = !skill3;
        skill3Button.classList.toggle('is-locked', Boolean(skill3Locked));
        skill3Button.classList.toggle('is-charging', Boolean(skill3 && !skill3Locked && !skill3Charged));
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
        find('drill-shield').title = (primary.kind === 'piercing-arrow' ? '沿朝向穿透一线敌人，墙体会挡箭' : primary.kind === 'ash-curse' ? '锁定射程内最近敌人，落点圆形爆发' : '近身前方扇形，眩晕并击退') + ' · 按住拖动瞄准，松开释放 · J';
        find('drill-shield').parentElement.setAttribute('aria-label', (hero.name || '英雄') + '英雄技能');
        if (skill2) {
            skill2Button.title = (skill2.brief || skill2Name) + ' · 按住拖动瞄准，松开释放 · K';
            skill2Button.setAttribute('aria-label', skill2Name);
        }
        if (skill3) {
            if (skill3Locked) {
                skill3Button.title = `专属技能未解锁：队伍达到 ${ultimateUnlockLevel(hero)} 级后可用`;
                skill3Button.setAttribute('aria-label', '专属技能未解锁');
            } else if (!skill3Charged) {
                skill3Button.title = `专属技能充能中（${ultimateCharge(world)}/${ULTIMATE_CHARGE_MAX}）`;
                skill3Button.setAttribute('aria-label', '专属技能充能中');
            } else {
                skill3Button.title = '专属技能 · ' + (skill3.brief || skill3Name) + ' · 按住拖动瞄准，松开释放 · U';
                skill3Button.setAttribute('aria-label', '专属技能 · ' + skill3Name);
            }
        }
        text('drill-progress', '清野 ' + combat.kills + '/' + combat.goalKills);
        text('drill-objective', world.feedback);
        text('combat-counter', skillName + '命中 ' + (skillHits || 0) + ' · ' + skill2Name + ' ' + ((combat.skill2Hits || 0) + (world.casts[1] || 0)) + (skill3 ? ' · ' + skill3Name + ' ' + ((combat.skill3Hits || 0) + (world.casts[2] || 0)) : '') + ' · 回城 ' + combat.recalls);
        const stateText = hero.down ? '倒地 · ' + Math.ceil(hero.respawnRemaining) + '秒后回城复活' : hero.recallRemaining > 0 ? '回城引导 · ' + hero.recallRemaining.toFixed(1) + '秒 · 移动可打断' : '';
        text('hero-state', stateText);
        find('hero-state').hidden = !stateText;
        const d = this.el.dataset;
        d.worldTime = String(world.elapsed);
        d.heroId = hero.id || ''; d.heroName = hero.name || world.heroName || '英雄';
        d.heroHealth = String(hero.health); d.heroMaxHealth = String(hero.maxHealth); d.heroDown = String(hero.down); d.heroX = String(hero.x); d.heroY = String(hero.y);
        d.skillName = skillName; d.skillKind = primary.kind; d.skillHits = String(combat.skillHits || 0);
        d.arrowHits = String(combat.arrowHits || 0); d.ashHits = String(combat.ashHits || 0);
        d.skillCasts = String(world.casts[0]); d.skillCooldown = String(world.cooldowns[0]);
        d.kills = String(combat.kills); d.aliveEnemies = String(world.enemies.filter(enemy => enemy.alive).length);
        d.normalHits = String(combat.normalHits); d.shieldHits = String(combat.shieldHits); d.damageDealt = String(combat.damageDealt); d.damageTaken = String(combat.damageTaken);
        d.deaths = String(combat.deaths); d.revives = String(combat.revives); d.recalls = String(combat.recalls);
        d.recallRemaining = String(hero.recallRemaining); d.stanceRemaining = String(hero.stanceRemaining || 0); d.disengageRemaining = String(hero.disengageRemaining);
        d.skill2Name = skill2Name; d.skill2Kind = skill2 ? skill2.kind : '';
        d.skill3Name = skill3Name; d.skill3Kind = skill3 ? skill3.kind : ''; d.skill3Hits = String(combat.skill3Hits || 0);
        d.shieldCasts = String(world.casts[0]); d.skill2Casts = String(world.casts[1]); d.skill3Casts = String(world.casts[2]); d.recallCasts = String(combat.castsRecall || 0);
        d.shieldCooldown = String(world.cooldowns[0]); d.skill2Cooldown = String(world.cooldowns[1]); d.skill3Cooldown = String(world.cooldowns[2] || 0); d.recallCooldown = String(world.recallCooldown || 0);
        d.enemyHealthTotal = String(world.enemies.reduce((sum, enemy) => sum + enemy.health, 0));
        d.firstEnemyHealth = String(world.enemies[0] ? world.enemies[0].health : 0);
        d.firstEnemyStun = String(world.enemies[0] ? world.enemies[0].stunRemaining : 0);
        text('drill-feedback', world.feedback);
        text('drill-load-error', world.startError || '');
        // 交互按钮与按下/runtime 共用 interactContext：有敌/岩石/掉落/点位或空地空挥时都可按；按下即响应。
        const interact = find('drill-interact');
        if (interact) {
            const context = this.interactContext(world);
            const type = context.type;
            const ready = type === 'loot' || type === 'obstacle' || type === 'point' || type === 'enemy' || type === 'forward';
            interact.disabled = !ready;
            interact.classList.toggle('is-ready', ready);
            interact.dataset.interact = type;
            interact.dataset.obstacleId = type === 'obstacle' ? context.obstacle.id : '';
            interact.dataset.enemyId = type === 'enemy' ? (context.enemyId || '') : '';
            let name = '交互';
            let hint = '附近无物';
            let aria = '交互（附近没有可交互的对象）';
            let title = '';
            if (type === 'loot') {
                const itemName = this.lootItemName(context.loot);
                name = '拾取'; hint = itemName;
                aria = '拾取 ' + itemName; title = '拾取 ' + itemName;
            } else if (type === 'enemy') {
                const enemyName = (context.enemy && (context.enemy.name || context.enemy.kindName)) || '敌人';
                name = '攻击'; hint = enemyName;
                aria = '攻击敌人 ' + enemyName + '（按下即迎战）';
                title = '攻击敌人 ' + enemyName + ' · 按下即迎战；自动普攻仍会优先打敌人';
            } else if (type === 'obstacle') {
                const label = this.obstacleLabel(context.obstacle);
                name = '攻击'; hint = label.target;
                aria = '攻击' + label.kind + ' ' + label.target + '（不会自动攻击，需要点击或按交互键）';
                title = '攻击' + label.kind + ' ' + label.target + ' · 不会自动攻击；按下即响应，交战或冷却中由系统提示';
            } else if (type === 'point') {
                const pointName = POINT_NAMES[context.point.kind] || '点位';
                name = '交互'; hint = '操作' + pointName;
                aria = '操作' + pointName; title = '操作' + pointName;
            } else if (type === 'loot-blocked') {
                const itemName = this.lootItemName(context.loot);
                name = '拾取'; hint = '背包已满';
                aria = '拾取 ' + itemName + '（背包已满）'; title = '背包已满，先腾出空位或出售装备';
            } else if (type === 'forward') {
                name = '攻击'; hint = '空挥';
                aria = '朝前攻击一次（空挥，不伤建筑和岩石）';
                title = '朝前挥击一次 · 不伤建筑/岩石；岩石蓄力中敌人进普攻范围会优先改打敌人';
            } else if (context.anyLoot) {
                hint = '走近才能拾取'; aria = '交互（附近有掉落物，走近才能拾取）'; title = '走近掉落物才能拾取';
            }
            text('interact-name', name);
            text('interact-hint', hint);
            interact.setAttribute('aria-label', aria);
            interact.title = title;
        }
        if (state !== 'playing') this.closeEquipDialog();
        find('drill-complete-box').hidden = !world.complete;
        find('drill-progress').parentElement.hidden = world.complete;
        const aim = hero.aim || null;
        d.aiming = aim ? aim.id : '';
        SKILL_IDS.forEach((id, index) => {
            const remaining = Math.ceil(world.cooldowns[index] || 0);
            const button = find('drill-' + id);
            const cooling = remaining > 0;
            const aiming = Boolean(aim && aim.id === id);
            button.classList.toggle('is-cooling', cooling);
            button.classList.toggle('is-aiming', aiming);
            button.dataset.aiming = aiming ? 'true' : 'false';
            if (index === 2) {
                // 大招：等级未解锁 / 充能未满 / 倒地 / 无技能 都置灰；冷却期间仍可继续攒充能。
                const blocked = hero.down || !skill3 || skill3Locked || !skill3Charged;
                button.disabled = blocked;
                if (skill3Locked) text('cooldown-skill3', 'Lv.' + ultimateUnlockLevel(hero) + ' 解锁');
                else if (!skill3Charged) text('cooldown-skill3', '充能 ' + ultimateCharge(world) + '/' + ULTIMATE_CHARGE_MAX);
                else text('cooldown-skill3', remaining > 0 ? remaining + ' 秒' : '可用 · U');
            } else {
                button.disabled = hero.down || (index === 1 && !skill2);
                text('cooldown-' + id, remaining > 0 ? remaining + ' 秒' : '可用 · ' + ['J', 'K', 'U'][index]);
                if (index === 1 && skill2 && skill2.kind === 'guarding-stance' && hero.stanceRemaining > 0) text('cooldown-skill2', '格挡中');
            }
            button.setAttribute('aria-label', [skillName, skill2Name, skill3Name][index] + (cooling ? '，冷却中' : '') + (aiming ? '，瞄准中' : ''));
            // 不禁用真实按钮：冷却中的再次输入由玩法系统解释，不产生第二次施放。
        });
        // 回城补给按钮（军令入口）：冷却与引导状态挂在按钮上。
        const recallCooling = Math.ceil(world.recallCooldown || 0);
        const recallButton = find('drill-recall');
        if (recallButton) {
            recallButton.classList.toggle('is-cooling', recallCooling > 0);
            recallButton.disabled = Boolean(hero.down);
            if (hero.recallRemaining > 0) text('cooldown-recall', '引导中');
            else if (recallCooling > 0) text('cooldown-recall', recallCooling + ' 秒');
            else if (hero.disengageRemaining > 0) text('cooldown-recall', '脱战 ' + Math.ceil(hero.disengageRemaining) + '秒');
            else text('cooldown-recall', '可用 · L');
        }
        const totemButton = find('drill-place-totem');
        const inBattle = this.app.state.is('playing') && (world.mode === 'campaign' || world.mode === 'random') && !world.outcome;
        const boneLegion = world.faction && world.faction.id === 'bone-legion';
        const corpseEl = find('corpse-stock');
        if (corpseEl) {
            corpseEl.hidden = !(boneLegion && inBattle);
            if (boneLegion && inBattle) text('corpse-stock', '尸体储备 ' + Math.floor(Number(world.corpseStock) || 0));
        }
        const wildClan = world.faction && world.faction.id === 'wild-clan';
        if (totemButton) {
            totemButton.hidden = !(wildClan && inBattle);
            if (wildClan && inBattle) {
                const totemCd = Math.ceil(Number(world.totemPlaceCooldown) || 0);
                totemButton.classList.toggle('is-cooling', totemCd > 0);
                totemButton.disabled = Boolean(hero.down) || totemCd > 0;
                text('cooldown-totem', totemCd > 0 ? totemCd + ' 秒' : '可用');
            }
        }
        const rootButton = find('drill-toggle-root');
        const wildwood = world.faction && world.faction.id === 'wildwood';
        if (rootButton) {
            rootButton.hidden = !(wildwood && inBattle);
            if (wildwood && inBattle) {
                rootButton.disabled = Boolean(hero.down);
                const rooted = Boolean(hero.rooted);
                text('cooldown-root', rooted ? '拔根' : '可用');
            }
        }
    }
}
