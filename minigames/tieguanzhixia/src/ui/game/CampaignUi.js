// 战役界面：大厅（选关/英雄/天赋/圣物）、战场指标面板与结算报告。
import { UiComponent } from '../componentBase.js';
import { LEVELS, HERO_ARCHETYPES, MIX_KINDS, MIX_LEVELS, TALENT_TREE, RELICS, DEVELOP_PLANS, DEVELOP_RULES, POINT_GUARD_RULES, UNIT_TYPES, UNIT_UPGRADE_RULES, KEEP_TOWER_RULES, ENEMY_SIGHT_RULES, pointBuildChoice } from '../../config/campaign.js';
import { RANDOM_BATTLE } from '../../config/randomBattle.js';
import { campaignEnemyVisible } from '../../systems/campaignOrders.js';
import { getSharedProgress, levelUnlocked, heroUnlocked, unlockedRelics, talentState, buyTalent, equipRelic, selectHero, resetProgress } from '../../systems/progress.js';
import { metaAction } from '../../systems/campaignRoster.js';
import { getCampaignTargets, canCampaignCommand, defaultCampaignCommandTarget, getFollowAttackTarget, chooseTrainKind, pointGuardLimit, localRecruitSeconds, TUTORIAL_STEPS } from '../../systems/campaign.js';
import { campaignMarkup } from './campaignLayout.js';
import { publicAsset } from '../publicAsset.js';
import { createPager } from './panelPager.js';
import { drawLevelThumb } from './campaignMapThumb.js';
import { gearDefinition, gearSellPrice, rankName } from '../../config/campaignExpansion.js';

// 强引导：每一步指向新版界面上真实存在的控件；drawer/chip 由引导先替玩家打开对应面板。
const GUIDE_VIEW = {
    move: { target: '#drill-stick', title: '移动英雄', tip: '拖住摇杆，或按 WASD／方向键' },
    quota: { target: '#cc-vitals', title: '调整守备', tip: '拖左上角兵力条改守备与出战人数' },
    order: { target: '[data-hud-page="order"]', title: '下达军令', drawer: 'order', tip: '先选目标，再点进攻' },
    follow: { target: '#cc-follow-btn', title: '跟随英雄', tip: '点左上角「跟随英雄」' },
    more: { target: '#campaign-more', title: '更多功能', tip: '点右侧「更多」' },
    dev: { target: '[data-hud-page="more"]', title: '发展', drawer: 'more', tip: '在更多里点「发展」' },
    ledger: { target: '[data-hud-page="dev"]', title: '查看台账', tip: '点「台账」小页签' },
    fight: { target: '.ic-skills', title: '清兵开路', tip: '靠近野怪自动普攻，按「盾击」清兵' },
};
const putText = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };
// 英雄立绘：三张已有透明底 Q 版；缺图的原型用盾徽占位。
const HERO_PORTRAIT = {
    guard: 'images/heroes/hero_guard.webp',
    ranger: 'images/heroes/hero_ranger.webp',
    mage: 'images/heroes/hero_mage.webp',
};
const HERO_FALLBACK_ICON = 'images/icon/generated_20261215_171841_ab0253.webp';
const heroPortrait = id => publicAsset(HERO_PORTRAIT[id] || HERO_FALLBACK_ICON);

export class CampaignUi extends UiComponent {
    constructor(app, camera) {
        super('iron-crown.campaign-ui', {});
        this.app = app;
        this.camera = camera || null;
        this.progress = app.progress || getSharedProgress();
        this.selectedLevel = Math.min(this.progress.unlocked, this.progress.lastLevel || 1);
        this.hallOpen = false;
        this.resetArmed = false;
        this.lastLevelId = null;
        this.commandObjective = null;
        this.selectedCommandTarget = '';
        this.commandTargetManual = false;
        this.observedWorkerTrees = new WeakMap();
        // 已占领点位的操作面板默认不自动弹出：靠近后由右下角「交互」按钮开合。
        this.pointMenuOpen = false;
        this.pointInteractable = null;
    }
    createElement() {
        const element = document.createElement('div');
        element.className = 'cc-layer';
        element.innerHTML = campaignMarkup();
        return element;
    }
    mount(parent) {
        super.mount(parent);
        const q = id => this.el.querySelector('#' + id);
        this.els = {
            hall: q('campaign-hall'), summary: q('campaign-summary'), levels: q('campaign-levels'),
            levelTip: q('campaign-level-tip'), levelDetailName: q('campaign-level-detail-name'),
            levelParams: q('campaign-level-params'), levelMapNo: q('campaign-level-map-no'), levelMapCanvas: q('campaign-level-map-canvas'), relicPager: q('campaign-relic-pager'),
            heroes: q('campaign-heroes'), relics: q('campaign-relics'),
            heroActiveImg: q('campaign-hero-active-img'), heroActiveName: q('campaign-hero-active-name'), heroActiveRole: q('campaign-hero-active-role'),
            heroStandbyImg: q('campaign-hero-standby-img'), heroStandbyName: q('campaign-hero-standby-name'), heroStandbyRole: q('campaign-hero-standby-role'),
            roleActions: q('campaign-role-actions'),
            talents: q('campaign-talents'), talentNote: q('campaign-talent-note'), begin: q('campaign-begin'), reset: q('campaign-reset'),
            hallNote: q('campaign-hall-note'), hallClose: q('campaign-hall-close'),
            hud: q('campaign-hud'), gold: q('campaign-gold'), wood: q('campaign-wood'),
            stone: q('campaign-stone'), food: q('campaign-food'),
            cargoGold: q('campaign-cargo-gold'), cargoWood: q('campaign-cargo-wood'),
            cargoStone: q('campaign-cargo-stone'), cargoFood: q('campaign-cargo-food'),
            dispatchWood: q('campaign-dispatch-wood'), dispatchHome: q('campaign-dispatch-home'),
            dispatchOuter: q('campaign-dispatch-outer'), dispatchStone: q('campaign-dispatch-stone'),
            dispatchFood: q('campaign-dispatch-food'), dispatchNote: q('campaign-dispatch-note'),
            dispatchIncome: q('campaign-dispatch-outer-income'),
            deliveredGold: q('campaign-economy-gold-delivered'), deliveredWood: q('campaign-economy-wood-delivered'),
            deliveredStone: q('campaign-economy-stone-delivered'), deliveredFood: q('campaign-economy-food-delivered'),
            economyLoss: q('campaign-economy-loss'), lostGold: q('campaign-economy-gold-lost'), lostWood: q('campaign-economy-wood-lost'),
            pop: q('campaign-pop'), worker: q('campaign-worker'), keep: q('campaign-keep'),
            objective: q('campaign-objective'), wave: q('campaign-wave-status'), contact: q('campaign-contact'), levelName: q('campaign-level-name'), terrain: q('campaign-terrain'),
            mineState: q('campaign-mine-state'),
            ruins: q('campaign-ruins'),
            lumber: q('campaign-lumber'),
            pass: q('campaign-pass'),
            rocks: q('campaign-rocks'),
            demolitionName: q('campaign-demolition-name'), demolitionState: q('campaign-demolition-state'),
            minimap: q('campaign-minimap'), minimapNote: q('campaign-minimap-note'),
            scout: q('campaign-scout'), growth: q('campaign-growth'),
            officer: q('campaign-officer'), officerRow: q('campaign-officer-row'),
            officerFollow: q('campaign-officer-follow'), officerHold: q('campaign-officer-hold'),
            gearLine: q('campaign-gear'), gearActions: q('campaign-gear-actions'),
            plans: q('campaign-plans'), develop: q('campaign-develop'), subbase: q('campaign-subbase'), lanes: q('campaign-lanes'),
            quota: q('campaign-quota'), quotaSlider: q('campaign-quota-slider'),
            roles: q('campaign-roles'), conversion: q('campaign-conversion'),
            priority: q('campaign-priority'), order: q('campaign-order'), build: q('campaign-build'), rush: q('campaign-rush'),
            buildKeep: q('campaign-build-keep'), buildKeepRow: q('campaign-build-keep-row'), towerNote: q('campaign-tower-note'),
            cancel: q('campaign-cancel'), cancelTrain: q('campaign-cancel-train'),
            training: q('campaign-training'),
            coach: q('campaign-coach'), coachStep: q('campaign-coach-step'), coachText: q('campaign-coach-text'),
            coachSkip: q('campaign-coach-skip'), coachTitle: q('campaign-coach-title'), coachTip: q('campaign-coach-tip'),
            guide: q('campaign-guide'), guideRing: q('campaign-guide-ring'), guideArrow: q('campaign-guide-arrow'),
            guideMasks: Array.prototype.slice.call(this.el.querySelectorAll('[data-guide-mask]')),
            surrender: q('campaign-surrender'),
            recruitShield: q('campaign-recruit-shield'), recruitArcher: q('campaign-recruit-archer'),
            recruitRider: q('campaign-recruit-rider'), recruitWader: q('campaign-recruit-wader'),
            recruitMedic: q('campaign-recruit-medic'), recruitFlyer: q('campaign-recruit-flyer'),
            recruitNote: q('campaign-recruit-note'),
            commandTarget: q('campaign-command-target'), commandState: q('campaign-command-state'),
            commandHint: q('campaign-command-hint'),
            commandFollow: q('campaign-command-follow'), commandAttack: q('campaign-command-attack'),
            commandDefend: q('campaign-command-defend'), commandRegroup: q('campaign-command-regroup'),
            action: q('campaign-action'), blocker: q('campaign-blocker'), next: q('campaign-next'),
            eta: q('campaign-eta'), recent: q('campaign-recent'),
            feedback: q('campaign-feedback'), result: q('campaign-result'),
            alarmEdge: q('campaign-alarm-edge'), alarmBanner: q('campaign-home-alarm'),
            resultTitle: q('campaign-result-title'), resultCause: q('campaign-result-cause'),
            resultList: q('campaign-result-list'),
            resultLedger: q('campaign-result-ledger'),
            drawer: q('campaign-drawer'),
            dock: q('campaign-dock'), more: q('campaign-more'),
            // 主界面常驻块：兵力条、兵种配比弹窗、装备栏与点位浮动菜单。
            vitals: q('cc-vitals'), forceSlider: q('cc-force-slider'), forceCount: q('cc-force-count'),
            mixOpen: q('cc-mix-open'), mixModal: q('cc-mix-modal'), mixClose: q('cc-mix-close'),
            followBtn: q('cc-follow-btn'), regroupBtn: q('cc-regroup-btn'),
            gear: q('cc-gear'),
            gearNames: { weapon: q('cc-gear-weapon'), armor: q('cc-gear-armor'), trinket: q('cc-gear-trinket') },
            gearDrops: Array.prototype.slice.call(this.el.querySelectorAll('[data-gear-drop]')),
            pointMenu: q('cc-point-menu'), pointTitle: q('cc-point-title'), pointActions: q('cc-point-actions'),
            accelerate: q('campaign-accelerate'), accelerateNote: q('campaign-accelerate-note'),
        };
        // R5-3 分点守备：每个分点一行额度滑块＋两个手段按钮，元素按分点种类命名。
        this.pointRefs = POINT_GUARD_RULES.posts.map(post => ({
            post,
            row: q('campaign-post-' + post.kind + '-row'),
            quota: q('campaign-post-' + post.kind + '-quota'),
            slider: q('campaign-post-' + post.kind + '-quota-slider'),
            modeRow: q('campaign-post-' + post.kind + '-mode-row'),
            modeSupport: q('campaign-post-' + post.kind + '-mode-support'),
            modeHold: q('campaign-post-' + post.kind + '-mode-hold'),
            note: q('campaign-post-' + post.kind + '-mode-note'),
            recruitRow: q('campaign-post-' + post.kind + '-recruit-row'),
            recruit: q('campaign-post-' + post.kind + '-recruit'),
            recruitNote: q('campaign-post-' + post.kind + '-recruit-note'),
            buildRow: q('campaign-post-' + post.kind + '-build-row'),
            buildTower: q('campaign-post-' + post.kind + '-build-tower'),
            buildBarracks: q('campaign-post-' + post.kind + '-build-barracks'),
            buildBarricade: q('campaign-post-' + post.kind + '-build-barricade'),
            buildNote: q('campaign-post-' + post.kind + '-build-note'),
        }));
        if (this.els.hall) this.els.hall.style.backgroundImage = 'url("' + publicAsset('images/bg/generated_20261220_113716_45ef49.webp') + '")';
        this.buildLevels();
        this.buildHeroes();
        this.buildTalents();
        this.buildRelics();
        this.buildPriority();
        this.buildMix();
        this.buildPlans();
        const relicPager = createPager(this.els.relics, { size: 12, label: '圣物' });
        if (this.els.relicPager && relicPager.nav) this.els.relicPager.appendChild(relicPager.nav);
        this.pagers = {
            relics: relicPager,
            talents: createPager(this.els.talents, { size: 9, label: '天赋' }),
            result: createPager(this.els.resultLedger, { size: 3, label: '战报' }),
        };
        this.hallTab = 'levels';
        this.hudTab = '';
        this.bindShell();
        this.showHallTab('levels');
        this.bind();
        this.disposers.push(this.app.store.subscribe(() => this.renderHud()));
        this.disposers.push(this.app.state.subscribe(() => this.render()));
        this.disposers.push(this.app.events.on('campaign:settled', report => this.showResult(report)));
        this.disposers.push(this.app.events.on('campaign:open-hall', payload => this.openHall(payload && payload.tab)));
        this.disposers.push(this.app.events.on('campaign:point-toggle', () => this.togglePointMenu()));
        this.render();
        return this;
    }
    // 版式外壳：大厅分区页签、战场图标坞抽屉、面板内小页签，全靠点按切换，不再滚动。
    bindShell() {
        this.on(this.els.hall, 'click', event => {
            const chip = event.target.closest('[data-chip]');
            if (chip) { this.selectChip(chip); return; }
            const parent = event.target.closest('[data-nav-parent]');
            if (parent) { this.toggleNavGroup(parent.dataset.navParent); return; }
            const tab = event.target.closest('[data-hall-tab]');
            if (tab) this.showHallTab(tab.dataset.hallTab);
        });
        this.on(this.els.dock, 'click', event => {
            const tab = event.target.closest('[data-hud-tab]');
            if (tab) this.openDrawer(tab.dataset.hudTab);
        });
        if (this.els.more) this.on(this.els.more, 'click', () => {
            this.openDrawer('more');
            this.app.events.emit('campaign:guide-action', { step: 'more' });
        });
        this.on(this.els.drawer, 'click', event => {
            const chip = event.target.closest('[data-chip]');
            if (chip) { this.selectChip(chip); return; }
            const jump = event.target.closest('[data-hud-more]');
            if (jump) {
                this.openDrawer(jump.dataset.hudMore);
                if (jump.dataset.hudMore === 'dev') this.app.events.emit('campaign:guide-action', { step: 'dev' });
            }
        });
        // 强引导遮罩：点到被挡住的区域时轻推提示卡，提醒先完成当前这一步。
        this.els.guideMasks.forEach(mask => this.on(mask, 'click', () => this.nudgeGuide()));
        // 小地图只保留右上角这一块：点它把镜头切到对应位置（同一张全图，坐标按 0~1 归一化）。
        if (this.els.minimap) this.on(this.els.minimap, 'click', event => {
            const rect = this.els.minimap.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            this.app.events.emit('map:look', {
                x: (event.clientX - rect.left) / rect.width,
                y: (event.clientY - rect.top) / rect.height
            });
        });
        const close = this.el.querySelector('[data-hud-close]');
        if (close) this.on(close, 'click', () => this.closeDrawer());
    }
    selectChip(button) {
        const group = button.closest('[data-chip-group]');
        const scope = group && group.parentElement;
        if (!group || !scope) return;
        const key = button.dataset.chip;
        group.querySelectorAll('[data-chip]').forEach(item => item.classList.toggle('is-active', item === button));
        // 小页签与内容块是同级兄弟：内容块可能不在按钮容器里，统一在共同的父容器内切换。
        Array.prototype.forEach.call(scope.querySelectorAll('[data-chip-body]'), body => {
            body.classList.toggle('is-open', body.dataset.chipBody === key);
        });
        if (key === 'ledger' && button.closest('[data-hud-page="dev"]')) {
            this.app.events.emit('campaign:guide-action', { step: 'ledger' });
        }
    }
    showHallTab(name) {
        this.hallTab = name || 'levels';
        this.els.hall.querySelectorAll('[data-hall-tab]').forEach(tab => tab.classList.toggle('is-active', tab.dataset.hallTab === this.hallTab));
        this.els.hall.querySelectorAll('[data-hall-page]').forEach(page => page.classList.toggle('is-open', page.dataset.hallPage === this.hallTab));
        // 选中出战准备的子项时父级保持展开；父级展开态与箭头同步。
        const prepareChildren = ['hero', 'relic', 'talent', 'growth', 'archive'];
        const prepareGroup = this.els.hall.querySelector('[data-nav-group="prepare"]');
        if (prepareGroup) {
            const open = prepareChildren.indexOf(this.hallTab) !== -1 || prepareGroup.classList.contains('is-open');
            prepareGroup.classList.toggle('is-open', open);
            const parent = prepareGroup.querySelector('[data-nav-parent]');
            if (parent) parent.setAttribute('aria-expanded', String(open));
        }
    }
    toggleNavGroup(key) {
        const group = this.els.hall.querySelector('[data-nav-group="' + key + '"]');
        if (!group) return;
        const open = !group.classList.contains('is-open');
        group.classList.toggle('is-open', open);
        const parent = group.querySelector('[data-nav-parent]');
        if (parent) parent.setAttribute('aria-expanded', String(open));
    }
    openDrawer(name) {
        if (!this.els.drawer) return;
        if (this.hudTab === name) { this.closeDrawer(); return; }
        this.hudTab = name;
        this.els.drawer.hidden = false;
        this.el.classList.add('cc-drawer-open');
        this.els.dock.querySelectorAll('[data-hud-tab]').forEach(tab => tab.classList.toggle('is-active', tab.dataset.hudTab === name));
        const dockTab = this.els.dock.querySelector('[data-hud-tab="' + name + '"]');
        if (this.els.more) this.els.more.classList.toggle('is-active', !dockTab);
        this.els.drawer.querySelectorAll('[data-hud-page]').forEach(page => page.classList.toggle('is-open', page.dataset.hudPage === name));
        const moreTab = this.els.drawer.querySelector('[data-hud-more="' + name + '"]');
        const label = dockTab ? dockTab.querySelector('span') : moreTab ? moreTab.querySelector('span') : null;
        const heading = this.el.querySelector('#campaign-drawer-title');
        if (heading) heading.textContent = label ? label.textContent : (name === 'more' ? '更多' : '');
    }
    closeDrawer() {
        this.hudTab = '';
        if (this.els.drawer) this.els.drawer.hidden = true;
        this.el.classList.remove('cc-drawer-open');
        if (this.els.dock) this.els.dock.querySelectorAll('[data-hud-tab]').forEach(tab => tab.classList.remove('is-active'));
        if (this.els.more) this.els.more.classList.remove('is-active');
    }
    hideGuide() {
        const guide = this.els.guide;
        if (guide && !guide.hidden) guide.hidden = true;
        this.guideKey = '';
    }
    forceChip(page, chip) {
        const button = this.el.querySelector('[data-hud-page="' + page + '"] [data-chip="' + chip + '"]');
        if (!button || button.classList.contains('is-active')) return;
        this.selectChip(button);
    }
    nudgeGuide() {
        const card = this.els.coach;
        if (!card || !this.els.guide || this.els.guide.hidden) return;
        card.classList.remove('is-nudge');
        void card.offsetWidth;
        card.classList.add('is-nudge');
    }
    updateGuide(step, index, state) {
        const guide = this.els.guide;
        if (!guide) return;
        const resultOpen = this.els.result && !this.els.result.hidden;
        if (!step || state !== 'playing' || this.hallOpen || resultOpen) { this.hideGuide(); return; }
        const view = GUIDE_VIEW[step.id] || {};
        if (guide.hidden) guide.hidden = false;
        const key = step.id + ':' + index;
        if (this.guideKey !== key) {
            this.guideKey = key;
            putText(this.els.coachStep, '引导 ' + (index + 1) + '/' + TUTORIAL_STEPS.length);
            putText(this.els.coachText, step.text);
            putText(this.els.coachTitle, view.title || '');
            putText(this.els.coachTip, view.tip || '按高亮处操作，完成后自动进入下一步');
            // 需要面板的步骤先替玩家把抽屉与对应小页打开；其余步骤收起抽屉露出战场。
            if (view.drawer) {
                if (this.hudTab !== view.drawer) this.openDrawer(view.drawer);
                if (view.chip) this.forceChip(view.drawer, view.chip);
            } else if (this.hudTab) {
                this.closeDrawer();
            }
            this.layoutGuide(view.target);
            return;
        }
        this.guideFrame = (this.guideFrame || 0) + 1;
        if (this.guideFrame % 12 === 1) this.layoutGuide(view.target);
    }
    // 遮罩按目标矩形挖洞：只有高亮区域可点，其余界面被挡住，形成强引导。
    layoutGuide(selector) {
        const guide = this.els.guide;
        if (!guide || guide.hidden) return;
        const vw = window.innerWidth, vh = window.innerHeight;
        const target = selector ? document.querySelector(selector) : null;
        let rect = target ? target.getBoundingClientRect() : null;
        if (rect && (rect.width < 4 || rect.height < 4)) rect = null;
        const pad = 6;
        const hole = rect
            ? {
                left: Math.max(0, rect.left - pad), top: Math.max(0, rect.top - pad),
                right: Math.min(vw, rect.right + pad), bottom: Math.min(vh, rect.bottom + pad)
            }
            : { left: vw / 2 - 1, top: vh / 2 - 1, right: vw / 2 + 1, bottom: vh / 2 + 1 };
        const place = (el, left, top, width, height) => {
            if (!el) return;
            el.style.left = left + 'px'; el.style.top = top + 'px';
            el.style.width = Math.max(0, width) + 'px'; el.style.height = Math.max(0, height) + 'px';
        };
        const masks = this.els.guideMasks || [];
        if (masks.length === 4) {
            place(masks[0], 0, 0, vw, hole.top);
            place(masks[1], 0, hole.bottom, vw, vh - hole.bottom);
            place(masks[2], 0, hole.top, hole.left, hole.bottom - hole.top);
            place(masks[3], hole.right, hole.top, vw - hole.right, hole.bottom - hole.top);
        }
        const ring = this.els.guideRing;
        if (ring) {
            place(ring, hole.left, hole.top, hole.right - hole.left, hole.bottom - hole.top);
            ring.style.display = rect ? 'block' : 'none';
        }
        const card = this.els.coach;
        if (!card) return;
        const cw = card.offsetWidth || 256, ch = card.offsetHeight || 120;
        const centerX = (hole.left + hole.right) / 2;
        const centerY = (hole.top + hole.bottom) / 2;
        const gap = 16;
        let left, top, side;
        if (hole.left - cw - gap >= 8) {
            side = 'right';
            left = hole.left - cw - gap;
            top = Math.min(Math.max(8, centerY - ch / 2), Math.max(8, vh - ch - 8));
        } else if (hole.right + gap + cw <= vw - 8) {
            side = 'left';
            left = hole.right + gap;
            top = Math.min(Math.max(8, centerY - ch / 2), Math.max(8, vh - ch - 8));
        } else if (hole.top - ch - gap >= 8) {
            side = 'below';
            left = Math.min(Math.max(8, centerX - cw / 2), Math.max(8, vw - cw - 8));
            top = hole.top - ch - gap;
        } else if (hole.bottom + gap + ch <= vh - 8) {
            side = 'above';
            left = Math.min(Math.max(8, centerX - cw / 2), Math.max(8, vw - cw - 8));
            top = hole.bottom + gap;
        } else {
            side = 'below';
            left = Math.min(Math.max(8, centerX - cw / 2), Math.max(8, vw - cw - 8));
            top = Math.max(8, vh - ch - 8);
        }
        card.style.left = Math.round(left) + 'px';
        card.style.top = Math.round(top) + 'px';
        card.classList.toggle('is-right', side === 'right');
        card.classList.toggle('is-left', side === 'left');
        card.classList.toggle('is-above', side === 'above');
        card.classList.toggle('is-below', side === 'below');
        const arrow = this.els.guideArrow;
        if (arrow) {
            arrow.style.display = rect ? 'block' : 'none';
            if (side === 'right') {
                arrow.style.left = Math.round(left + cw - 4) + 'px';
                arrow.style.top = Math.round(Math.min(Math.max(top + 12, centerY), top + ch - 12) - 4) + 'px';
            } else if (side === 'left') {
                arrow.style.left = Math.round(left - 5) + 'px';
                arrow.style.top = Math.round(Math.min(Math.max(top + 12, centerY), top + ch - 12) - 4) + 'px';
            } else if (side === 'below') {
                arrow.style.left = Math.round(Math.min(Math.max(left + 16, centerX), left + cw - 16) - 4) + 'px';
                arrow.style.top = Math.round(top + ch - 5) + 'px';
            } else {
                arrow.style.left = Math.round(Math.min(Math.max(left + 16, centerX), left + cw - 16) - 4) + 'px';
                arrow.style.top = Math.round(top - 4) + 'px';
            }
        }
    }
    bind() {
        const emit = (name, payload) => this.app.events.emit(name, payload);
        this.on(this.els.begin, 'click', () => {
            if (!levelUnlocked(this.progress, this.selectedLevel)) return;
            this.closeHall();
            emit('campaign:start', { levelId: this.selectedLevel });
        });
        this.on(this.els.hallClose, 'click', () => this.closeHall());
        this.on(this.els.reset, 'click', () => {
            if (!this.resetArmed) {
                this.resetArmed = true;
                this.els.hallNote.textContent = '再点一次「重置进度」确认清空战勋与通关。';
                return;
            }
            this.progress = resetProgress();
            this.resetArmed = false;
            this.els.hallNote.textContent = '进度已重置。';
            this.selectedLevel = 1;
            this.renderHall();
        });
        this.on(this.els.commandTarget, 'change', event => {
            // 目标只是本地选择，点击命令按钮后才交给战役系统验证并发令。
            this.selectedCommandTarget = event.target.value;
            this.commandTargetManual = true;
            this.renderHud();
        });
        const commands = {
            follow: this.els.commandFollow, attack: this.els.commandAttack,
            defend: this.els.commandDefend, regroup: this.els.commandRegroup,
        };
        // 同一套按钮服务两种战斗：随机对战走 random:* 事件，战役走 campaign:* 事件。
        const route = (campaignName, randomName, payload) => {
            const mode = this.app.store.get().mode;
            emit(mode === 'random' && randomName ? randomName : campaignName, payload);
        };
        Object.keys(commands).forEach(type => {
            this.on(commands[type], 'click', () => route('campaign:command', 'random:command', {
                type, targetId: this.selectedCommandTarget,
            }));
        });
        // 主界面常驻入口：兵力条拖动、兵种配比弹窗、两个常用命令、装备丢弃与点位浮动菜单。
        if (this.els.forceSlider) this.on(this.els.forceSlider, 'input', event => route('campaign:quota', 'random:quota', { value: Number(event.target.value) }));
        if (this.els.mixOpen) this.on(this.els.mixOpen, 'click', () => this.toggleMixModal());
        if (this.els.mixClose) this.on(this.els.mixClose, 'click', () => this.toggleMixModal(false));
        if (this.els.followBtn) this.on(this.els.followBtn, 'click', () => route('campaign:command', 'random:command', { type: 'follow', targetId: this.selectedCommandTarget }));
        if (this.els.regroupBtn) this.on(this.els.regroupBtn, 'click', () => route('campaign:command', 'random:command', { type: 'regroup', targetId: this.selectedCommandTarget }));
        if (this.els.gear) this.on(this.els.gear, 'click', event => {
            const button = event.target.closest('[data-gear-drop]');
            if (!button || button.disabled) return;
            emit('campaign:extension', { action: 'discard', slot: button.dataset.gearDrop });
        });
        if (this.els.pointMenu) this.on(this.els.pointMenu, 'click', event => {
            const button = event.target.closest('[data-point-action]');
            if (!button || button.disabled) return;
            const kind = button.dataset.pointKind, action = button.dataset.pointAction;
            if (action === 'recruit') emit('campaign:post-recruit', { kind });
            else if (action === 'build') emit('campaign:post-build', { kind, choice: button.dataset.pointChoice });
            else if (action === 'attack') emit('campaign:command', { type: 'attack', targetId: kind });
            // 随机战场：这一键是把机动部队开进点位占领（待在里面就累积占领进度）。
            else if (action === 'occupy') emit('random:command', { type: 'defend', targetId: button.dataset.pointId });
            // 随机战场：在占下的点位旁修箭塔（分点工事只搬箭塔这一种）。
            else if (action === 'point-tower') emit('random:point-tower', { pointId: button.dataset.pointId });
            else if (action === 'garrison-step') {
                // 给这个点位分配具体驻守兵（0～5 名），而不是把整支机动部队派过去。
                const world = this.app.store.get();
                const now = Math.max(0, Math.round(Number(world && world.quotas ? world.quotas[kind] : 0) || 0));
                route('campaign:post-quota', 'random:post-quota', { kind, value: now + Number(button.dataset.pointStep || 0) });
            }
            else if (action === 'garrison-recall') route('campaign:post-recall', 'random:post-recall', { kind });
        });
        this.on(this.els.quotaSlider, 'input', event => route('campaign:quota', 'random:quota', { value: Number(event.target.value) }));
        // R5-3 分点守备：每个分点的守备额度与死守 / 就近支援两种手段。
        this.pointRefs.forEach(ref => {
            this.on(ref.slider, 'input', event => emit('campaign:post-quota', { kind: ref.post.kind, value: Number(event.target.value) }));
            this.on(ref.modeSupport, 'click', () => emit('campaign:post-mode', { kind: ref.post.kind, mode: 'support' }));
            this.on(ref.modeHold, 'click', () => emit('campaign:post-mode', { kind: ref.post.kind, mode: 'hold' }));
            this.on(ref.recruit, 'click', () => emit('campaign:post-recruit', { kind: ref.post.kind }));
            // R5-3 分点建筑偏好：三选一（箭塔 / 兵营 / 拒马），只选类型，真正动工由城主排。
            this.on(ref.buildTower, 'click', () => emit('campaign:post-build', { kind: ref.post.kind, choice: 'tower' }));
            this.on(ref.buildBarracks, 'click', () => emit('campaign:post-build', { kind: ref.post.kind, choice: 'barracks' }));
            this.on(ref.buildBarricade, 'click', () => emit('campaign:post-build', { kind: ref.post.kind, choice: 'barricade' }));
        });
        this.on(this.els.order, 'click', () => route('campaign:order', 'random:order'));
        this.on(this.els.build, 'click', () => route('campaign:build', 'random:build'));
        // 发展面板里同一个「修箭塔」：玩家找主城防务时最先看的是建造那页，两个入口发同一个事件。
        if (this.els.buildKeep) this.on(this.els.buildKeep, 'click', () => route('campaign:build', 'random:build'));
        this.on(this.els.rush, 'click', () => route('campaign:rush', 'random:rush'));
        this.on(this.els.cancel, 'click', () => route('campaign:cancel', 'random:cancel-develop'));
        // 随机战场专用的「花金币加速」：战役由城主自己排工期，没有这个按钮。
        if (this.els.accelerate) this.on(this.els.accelerate, 'click', () => emit('random:accelerate'));
        this.on(this.els.cancelTrain, 'click', () => route('campaign:cancel-training', 'random:cancel-train'));
        this.on(this.els.surrender, 'click', () => emit('campaign:surrender'));
        // 招募按钮只在随机对战出现；战役里由城主自己排产。
        if (this.els.recruitShield) this.on(this.els.recruitShield, 'click', () => emit('random:recruit', { kind: 'shield' }));
        if (this.els.recruitArcher) this.on(this.els.recruitArcher, 'click', () => emit('random:recruit', { kind: 'archer' }));
        if (this.els.recruitRider) this.on(this.els.recruitRider, 'click', () => emit('random:recruit', { kind: 'rider' }));
        if (this.els.recruitWader) this.on(this.els.recruitWader, 'click', () => emit('random:recruit', { kind: 'wader' }));
        if (this.els.recruitMedic) this.on(this.els.recruitMedic, 'click', () => emit('random:recruit', { kind: 'medic' }));
        if (this.els.recruitFlyer) this.on(this.els.recruitFlyer, 'click', () => emit('random:recruit', { kind: 'flyer' }));
        // 英雄队伍与装备：带队官换岗，以及装备的装卸与丢弃（按钮是动态生成的，用容器托管）。
        if (this.els.officerFollow) this.on(this.els.officerFollow, 'click', () => emit('random:officer-mode', { mode: 'follow' }));
        if (this.els.officerHold) this.on(this.els.officerHold, 'click', () => emit('random:officer-mode', { mode: 'hold' }));
        if (this.els.gearActions) this.on(this.els.gearActions, 'click', event => {
            const button = event.target && event.target.closest ? event.target.closest('button[data-gear]') : null;
            if (!button) return;
            const action = button.dataset.gear, id = button.dataset.gearId;
            if (action === 'scrap') emit('random:gear-scrap', { id });
            else emit('random:gear-equip', { id, target: action });
        });
        this.on(this.els.coachSkip, 'click', () => emit('campaign:tutorial-skip'));
        this.on(this.els.result, 'click', event => {
            const button = event.target.closest('button');
            if (!button) return;
            if (button.id === 'campaign-result-next') {
                const world = this.app.store.get();
                this.progress = this.app.progress || getSharedProgress();
                const clearedTop = this.progress.cleared.length ? Math.max.apply(null, this.progress.cleared) : 0;
                const base = Math.max(Number(world.levelId) || 0, clearedTop, Number(this.selectedLevel) || 1);
                const next = Math.min(LEVELS.length, base + 1);
                if (!levelUnlocked(this.progress, next)) {
                    this.els.hallNote.textContent = '下一关还没解锁。';
                    return;
                }
                this.selectedLevel = next;
                this.hideResult();
                // 结算后统一回大厅选关：大厅也是点天赋、戴圣物的地方。
                this.hallOpen = true;
                emit('campaign:menu');
                this.openHall();
            } else if (button.id === 'campaign-result-retry') {
                this.hideResult();
                emit('campaign:retry');
            } else if (button.id === 'campaign-result-hall') {
                this.hideResult();
                emit('campaign:menu');
                this.openHall();
            }
        });
        this.disposers.push(() => this.el.remove());
    }
    on(element, type, handler) {
        element.addEventListener(type, handler);
        this.disposers.push(() => element.removeEventListener(type, handler));
    }
    buildLevels() {
        this.els.levels.innerHTML = LEVELS.map(level => `
            <button class="cc-level" data-level="${level.id}" id="campaign-level-${level.id}">
                <span class="cc-level-no">${level.id}</span>
                <span class="cc-level-name">${level.name}</span>
                <span class="cc-level-tag">${level.variant}</span>
            </button>`).join('');
        this.els.levels.querySelectorAll('[data-level]').forEach(button => {
            this.on(button, 'click', () => {
                const id = Number(button.dataset.level);
                if (!levelUnlocked(this.progress, id)) {
                    this.els.hallNote.textContent = '这一关还没解锁，先打完前面一关。';
                    return;
                }
                this.selectedLevel = id;
                this.renderHall();
            });
        });
    }
    buildHeroes() {
        this.els.heroes.innerHTML = Object.keys(HERO_ARCHETYPES).map(id => {
            const hero = HERO_ARCHETYPES[id];
            return `<div class="cc-hero-card" data-hero="${id}" id="campaign-hero-${id}">
                <div class="cc-hero-portrait-sm"><img src="${heroPortrait(id)}" alt="${hero.name}" draggable="false"></div>
                <div class="cc-hero-card-info"><b>${hero.name}</b><span>${hero.title}</span><small>${hero.brief}</small></div>
                <div class="cc-hero-card-actions">
                    <button type="button" data-hero-role="active">出战</button>
                    <button type="button" data-hero-role="standby">副官</button>
                </div>
            </div>`;
        }).join('');
        this.els.heroes.querySelectorAll('[data-hero]').forEach(card => {
            const id = card.dataset.hero;
            this.on(card.querySelector('[data-hero-role="active"]'), 'click', () => {
                const result = selectHero(this.progress, id);
                this.els.hallNote.textContent = result.ok ? '出战英雄已更换。' : result.reason;
                this.renderHall();
            });
            this.on(card.querySelector('[data-hero-role="standby"]'), 'click', () => {
                this.els.hallNote.textContent = metaAction(this.progress, 'standby', { hero: id });
                this.renderHall();
            });
        });
        this.els.roleActions.innerHTML = '<button type="button" data-hero-role="guard">守备副官</button><button type="button" data-hero-role="mobile">机动副官</button>';
        this.els.roleActions.querySelectorAll('button').forEach(btn => {
            this.on(btn, 'click', () => {
                this.els.hallNote.textContent = metaAction(this.progress, 'default-role', { role: btn.dataset.heroRole });
                this.renderHall();
            });
        });
    }
    buildTalents() {
        this.els.talents.innerHTML = TALENT_TREE.map(line => line.nodes.map(node => `
            <button class="cc-node" data-node="${node.id}" data-line="${line.name}" id="campaign-node-${node.id}">
                <em class="cc-node-line">${line.name}</em><b>${node.name}</b><small>${node.brief}</small><i>${node.cost} 战勋</i>
            </button>`).join('')).join('');
        this.els.talents.querySelectorAll('[data-node]').forEach(button => {
            this.on(button, 'click', () => {
                const result = buyTalent(this.progress, button.dataset.node);
                this.els.hallNote.textContent = result.ok ? `已点出「${result.node.name}」。` : result.reason;
                this.renderHall();
            });
        });
    }
    buildRelics() {
        this.els.relics.innerHTML = RELICS.map(relic => `
            <button class="cc-relic" data-relic="${relic.id}" id="campaign-relic-${relic.id}">
                <span class="cc-relic-icon" aria-hidden="true"></span>
                <b>${relic.name}</b><small>${relic.brief}</small>
            </button>`).join('');
        this.els.relics.querySelectorAll('[data-relic]').forEach(button => {
            this.on(button, 'click', () => {
                const result = equipRelic(this.progress, button.dataset.relic);
                this.els.hallNote.textContent = result.ok ? '圣物佩戴已更新。' : result.reason;
                this.renderHall();
            });
        });
    }
    buildPlans() {
        // 玩家只选发展纲领，具体点哪条科技、升主城还是建建筑由城主自己排。
        this.els.plans.innerHTML = DEVELOP_PLANS.map(plan => `
            <button class="cc-plan" type="button" data-plan="${plan.id}" id="campaign-plan-${plan.id}" title="${plan.brief}">${plan.name}</button>`).join('');
        this.els.plans.querySelectorAll('[data-plan]').forEach(button => {
            // 随机战场只改纲领、不动战役那套城主排程，所以两种模式各走自己的事件。
            this.on(button, 'click', () => {
                const mode = this.app.store.get().mode;
                this.app.events.emit(mode === 'random' ? 'random:plan' : 'campaign:plan', { planId: button.dataset.plan });
            });
        });
        this.planButtons = Array.prototype.slice.call(this.els.plans.querySelectorAll('[data-plan]'));
    }
    buildMix() {
        // 每兵种独立四档：点哪个档位就只改这个兵种的目标占比。
        this.els.priority.innerHTML = MIX_KINDS.map(kind => `
            <div class="cc-mix-row" data-kind="${kind.id}">
                <span class="cc-mix-name">${kind.name}</span>
                <span class="cc-mix-levels">${MIX_LEVELS.map(level => `
                    <button class="cc-mix-btn" type="button" data-kind="${kind.id}" data-level="${level.level}" id="campaign-mix-${kind.id}-${level.level}">${level.label}</button>`).join('')}</span>
            </div>`).join('');
        this.els.priority.querySelectorAll('[data-level]').forEach(button => {
            this.on(button, 'click', () => this.app.events.emit(this.app.store.get().mode === 'random' ? 'random:mix' : 'campaign:mix', { kind: button.dataset.kind, level: Number(button.dataset.level) }));
        });
        this.mixCache = {};
        MIX_KINDS.forEach(kind => {
            this.mixCache[kind.id] = {
                buttons: Array.prototype.slice.call(this.els.priority.querySelectorAll('[data-kind="' + kind.id + '"][data-level]')),
                label: this.els.priority.querySelector('[data-kind="' + kind.id + '"] .cc-mix-name'),
            };
        });
    }
    buildPriority() {
        // 旧的四个预设按钮已由每兵种四档取代，保留空实现避免旧调用报错。
    }
    openHall(tab) {
        this.hallOpen = true;
        this.progress = this.app.progress || getSharedProgress();
        this.selectedLevel = Math.max(1, Math.min(LEVELS.length, Number(this.selectedLevel) || 1));
        document.documentElement.classList.add('ic-hall-open');
        this.els.hall.hidden = false;
        if (tab) this.showHallTab(tab);
        try {
            this.renderHall();
            this.el.dataset.hallError = '';
        } catch (err) {
            // 渲染出错也要把大厅摆出来，并把原因写到玩家看得见的位置，不静默吞掉。
            console.error('[campaign] 大厅渲染失败', err);
            const message = String((err && err.message) || err);
            this.el.dataset.hallError = message;
            this.els.hallNote.textContent = '大厅刷新失败：' + message;
        }
        this.render();
    }
    closeHall() {
        this.hallOpen = false;
        document.documentElement.classList.remove('ic-hall-open');
        this.render();
    }
    renderHall() {
        const progress = this.progress;
        const rank = Math.max(0, Math.floor(Number(progress.meta && progress.meta.rank) || 0));
        this.els.summary.textContent = `战勋 ${progress.medals} · 军功 ${rank} 阶（${rankName(rank)}）· 已通关 ${progress.cleared.length} 关 · 已解锁 ${progress.unlocked} 关 · 威胁等级 ${progress.threat}`;
        // 天赋页也点明战勋的去向：点满 21 项后仍能在成长 → 军功继续升阶，不是白板货币。
        if (this.els.talentNote) {
            const total = TALENT_TREE.reduce((n, line) => n + line.nodes.length, 0);
            this.els.talentNote.textContent = '天赋共 ' + total + ' 项，已点 ' + progress.talents.length + ' 项；'
                + (progress.talents.length >= total ? '已全部点满，剩余战勋还能在「成长 → 军功」无限升阶。' : '点满后剩余战勋可在「成长 → 军功」继续升阶。')
                + '每阶全体部队与英雄攻击、生命 +0.5%，消耗逐阶递增、不封顶。';
        }
        this.els.levels.querySelectorAll('[data-level]').forEach(button => {
            const id = Number(button.dataset.level);
            const cleared = progress.cleared.indexOf(id) !== -1;
            const open = levelUnlocked(progress, id);
            button.classList.toggle('is-selected', id === this.selectedLevel);
            button.classList.toggle('is-locked', !open);
            button.classList.toggle('is-cleared', cleared);
            button.querySelector('.cc-level-tag').textContent = cleared ? '已通关 · ' + LEVELS[id - 1].variant : open ? LEVELS[id - 1].variant : '未解锁';
        });
        const level = LEVELS[this.selectedLevel - 1];
        const objLabel = { destroy: level.objective.target === 'nest' ? '摧毁敌主寨' : '摧毁敌军前哨', capture: '占领矿点并坚守', survive: '坚守王城' }[level.objective.type] || '取胜';
        const waveLabel = level.waves ? level.waves.sizes.length + ' 波来袭' : '常规遭遇';
        this.els.levelDetailName.textContent = level.name;
        this.els.levelMapNo.textContent = String(level.id).padStart(2, '0');
        if (this.els.levelMapCanvas) drawLevelThumb(this.els.levelMapCanvas, level.id);
        this.els.levelParams.textContent = `目标：${objLabel} · ${waveLabel}${level.start ? ' · 开局金币 ' + level.start.gold : ''}`;
        this.els.levelTip.textContent = `${level.brief} ${level.tip || ''}`;
        this.els.heroes.querySelectorAll('[data-hero]').forEach(card => {
            const id = card.dataset.hero;
            const arc = HERO_ARCHETYPES[id];
            const open = heroUnlocked(progress, id);
            card.classList.toggle('is-locked', !open);
            card.classList.toggle('is-active', progress.hero === id);
            card.classList.toggle('is-standby', progress.standby === id);
            card.querySelector('span').textContent = open ? arc.title : (arc.gacha ? '卡池招募获得' : '第 ' + arc.unlockLevel + ' 关解锁');
            const activeBtn = card.querySelector('[data-hero-role="active"]');
            const standbyBtn = card.querySelector('[data-hero-role="standby"]');
            activeBtn.classList.toggle('is-on', progress.hero === id);
            standbyBtn.classList.toggle('is-on', progress.standby === id);
            activeBtn.disabled = !open;
            standbyBtn.disabled = !open || progress.hero === id;
        });
        const activeId = progress.hero;
        this.els.heroActiveImg.innerHTML = `<img src="${heroPortrait(activeId)}" alt="">`;
        this.els.heroActiveName.textContent = HERO_ARCHETYPES[activeId].name;
        this.els.heroActiveRole.textContent = '当前出战英雄';
        const standbyId = progress.standby;
        const standbyOpen = Boolean(standbyId) && heroUnlocked(progress, standbyId);
        if (standbyOpen) {
            this.els.heroStandbyImg.innerHTML = `<img src="${heroPortrait(standbyId)}" alt="">`;
            this.els.heroStandbyName.textContent = HERO_ARCHETYPES[standbyId].name;
            this.els.heroStandbyRole.textContent = progress.officerRole === 'mobile' ? '机动副官' : '守备副官';
            this.els.heroStandbyImg.parentElement.classList.remove('is-empty');
        } else {
            this.els.heroStandbyImg.innerHTML = '';
            this.els.heroStandbyName.textContent = '未指派副官';
            this.els.heroStandbyRole.textContent = '解锁第二名英雄后可设为待命';
            this.els.heroStandbyImg.parentElement.classList.add('is-empty');
        }
        this.els.roleActions.querySelectorAll('button').forEach(btn => {
            btn.classList.toggle('is-on', (progress.officerRole === 'mobile' ? 'mobile' : 'guard') === btn.dataset.heroRole);
        });
        this.els.talents.querySelectorAll('[data-node]').forEach(button => {
            const state = talentState(progress, button.dataset.node);
            button.className = 'cc-node is-' + state;
        });
        this.els.relics.querySelectorAll('[data-relic]').forEach(button => {
            const unlocked = unlockedRelics(progress).some(relic => relic.id === button.dataset.relic);
            button.classList.toggle('is-locked', !unlocked);
            button.classList.toggle('is-equipped', progress.relics.indexOf(button.dataset.relic) !== -1);
            const relic = RELICS.find(item => item.id === button.dataset.relic);
            button.querySelector('small').textContent = unlocked ? relic.brief : '第 ' + relic.unlockLevel + ' 关后解锁';
        });
        this.els.begin.textContent = '开始第 ' + this.selectedLevel + ' 关 · ' + level.name;
        this.els.begin.disabled = !levelUnlocked(progress, this.selectedLevel);
    }
    // R5-6 小地图：底色直接来自真实迷雾三态（未探索/已探索/当前可见），
    // 己方与已探明的点位保留标识，敌军只在当前视野内才画点，视野外不凭空出现。
    // 小地图读数：直接引用迷雾三态计数（每次迷雾重算时算好），不再每帧扫描整张表。
    minimapStats(world) {
        const fog = world && world.fog;
        if (!fog) return null;
        const cells = fog.cols * fog.rows || 1;
        const seen = fog.seenCells !== undefined ? fog.seenCells : 0;
        const visible = fog.visibleCells || 0;
        let enemyDots = 0;
        const enemies = world.enemies || [];
        for (let i = 0; i < enemies.length; i++) {
            const enemy = enemies[i];
            if (enemy.alive && campaignEnemyVisible(world, enemy)) enemyDots++;
        }
        return { seenPct: Math.round(seen / cells * 100), visiblePct: Math.round(visible / cells * 100), enemyDots, blocked: fog.blocked || 0 };
    }
    drawMinimap(world) {
        const stats = this.minimapStats(world);
        if (!stats) return null;
        const canvas = this.els.minimap;
        const fog = world.fog;
        if (!canvas || typeof canvas.getContext !== 'function') return null;
        // 小地图画面最多每 160 毫秒重画一次；迷雾版本一变则立即重画。读数仍然每帧精确。
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (this.minimapPaintedAt && now - this.minimapPaintedAt < 160 && this.minimapPaintWorld === world && this.minimapPaintedVersion === fog.version) return stats;
        this.minimapPaintedAt = now;
        this.minimapPaintWorld = world;
        this.minimapPaintedVersion = fog.version;
        this.paintMinimap(world);
        return stats;
    }
    paintMinimap(world) {
        const canvas = this.els.minimap;
        const fog = world && world.fog;
        if (!canvas || !fog || typeof canvas.getContext !== 'function') return;
        if (canvas.width !== fog.cols || canvas.height !== fog.rows) { canvas.width = fog.cols; canvas.height = fog.rows; }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const image = ctx.createImageData(fog.cols, fog.rows);
        const data = image.data;
        for (let i = 0; i < fog.state.length; i++) {
            const state = fog.state[i];
            const o = i * 4;
            if (state === 0) { data[o] = 13; data[o + 1] = 24; data[o + 2] = 29; }
            else if (state === 1) { data[o] = 44; data[o + 1] = 66; data[o + 2] = 74; }
            else { data[o] = 118; data[o + 1] = 150; data[o + 2] = 122; }
            data[o + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
        const cellState = (x, y) => {
            const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
            if (cx < 0 || cy < 0 || cx >= fog.cols || cy >= fog.rows) return 0;
            return fog.state[cy * fog.cols + cx];
        };
        const dot = (x, y, color, size) => {
            const cx = Math.max(0, Math.min(fog.cols - 1, Math.floor(x / fog.cell)));
            const cy = Math.max(0, Math.min(fog.rows - 1, Math.floor(y / fog.cell)));
            ctx.fillStyle = color;
            ctx.fillRect(cx - size, cy - size, size * 2 + 1, size * 2 + 1);
        };
        (world.structures || []).forEach(item => {
            if (!item.alive) return;
            const own = item.team === 'player';
            if (!own && cellState(item.x, item.y) === 0) return; // 未探明的敌方/中立点位不画
            dot(item.x, item.y - (item.h || 0) * 0.35, own ? '#8fd9a4' : (item.team === 'enemy' ? '#f0a072' : '#e2ca83'), 1);
        });
        if (world.ruins && world.ruins.explored) dot(world.ruins.x, world.ruins.y - 30, '#e2ca83', 1);
        (world.enemies || []).forEach(enemy => {
            if (!enemy.alive || !campaignEnemyVisible(world, enemy)) return;
            dot(enemy.x, enemy.y, '#f08a7a', 1);
        });
        if (world.hero) dot(world.hero.x, world.hero.y, '#f6f2e4', 1);
    }
    render() {
        if (!this.el || !this.els) return;
        const state = this.app.state.state;
        const world = this.app.store.get();
        document.documentElement.classList.toggle('ic-campaign-mode', world.mode === 'campaign');
        // 随机战场的专属样式挂在 html.rb-mode 下；不挂这个类，随机模式的隐藏清单与 HUD 排布规则都不会生效。
        document.documentElement.classList.toggle('rb-mode', world.mode === 'random');
        // 大厅是模态面板：不在局内对战中就允许盖在上面（菜单/加载/结算都算）。
        const inBattle = state === 'playing' || state === 'paused';
        this.els.hall.hidden = !(this.hallOpen && !inBattle);
        this.els.hud.hidden = state !== 'playing' && state !== 'paused';
        if ((world.mode !== 'campaign' && world.mode !== 'random') || this.els.hud.hidden) this.closeDrawer();
        if (inBattle && this.hallOpen) {
            this.hallOpen = false;
            document.documentElement.classList.remove('ic-hall-open');
            this.els.hall.hidden = true;
        }
        this.renderHud();
    }
    renderHud() {
        if (!this.el || !this.els) return;
        const world = this.app.store.get();
        // 告警只在战役模式出现：随机对战 / 非战场状态先收起，避免残留上一局提示。
        if (world.mode !== 'campaign') {
            if (this.els.alarmEdge) this.els.alarmEdge.hidden = true;
            if (this.els.alarmBanner) this.els.alarmBanner.hidden = true;
        }
        // 随机对战与战役共用同一套战场 HUD，只是读数来自随机战场。
        if (world.mode === 'random') { this.renderRandomHud(world); return; }
        this.renderEconomy(world);
        if (world.mode !== 'campaign') {
            this.els.hud.hidden = true;
            this.hideGuide();
            return;
        }
        const state = this.app.state.state;
        this.els.hud.hidden = state !== 'playing' && state !== 'paused';
        // 招募按钮与说明只在随机对战出现；回到战役时收起，避免残留随机入口。
        if (this.els.recruitShield) this.els.recruitShield.hidden = true;
        if (this.els.recruitArcher) this.els.recruitArcher.hidden = true;
        if (this.els.recruitRider) this.els.recruitRider.hidden = true;
        if (this.els.recruitWader) this.els.recruitWader.hidden = true;
        if (this.els.recruitMedic) this.els.recruitMedic.hidden = true;
        if (this.els.recruitFlyer) this.els.recruitFlyer.hidden = true;
        if (this.els.recruitNote) this.els.recruitNote.hidden = true;
        const allies = (world.allies || []).filter(unit => unit.alive);
        // 一次遍历算好兵种与岗位计数，后面各读数直接引用，不再重复过滤整支队伍。
        let soldiers = 0, workers = 0, guardCount = 0, mobileCount = 0, waderCount = 0, riderCount = 0;
        const roleCounts = {};
        for (let i = 0; i < allies.length; i++) {
            const unit = allies[i];
            if (unit.kind === 'worker') { workers++; continue; }
            soldiers++;
            if (unit.role) roleCounts[unit.role] = (roleCounts[unit.role] || 0) + 1;
            if (unit.role === 'guard') guardCount++;
            if (unit.role === 'mobile') mobileCount++;
            if (unit.kind === 'wader') waderCount++;
            if (unit.kind === 'rider') riderCount++;
        }
        const keep = (world.structures || []).find(item => item.kind === 'keep');
        const set = (el, value) => { if (el.textContent !== value) el.textContent = value; };
        set(this.els.gold, String(Math.floor(world.resources.gold)));
        set(this.els.wood, String(Math.floor(world.resources.wood)));
        set(this.els.stone, String(Math.floor(Number(world.resources.stone) || 0)));
        set(this.els.food, String(Math.floor(Number(world.resources.food) || 0)));
        set(this.els.pop, soldiers + '/' + world.cap);
        set(this.els.worker, workers + '/' + world.workerCap);
        set(this.els.keep, keep ? Math.round(keep.hp / keep.maxHp * 100) + '%' : '—');
        set(this.els.levelName, '第 ' + world.levelId + ' 关 · ' + (world.level ? world.level.name : ''));
        set(this.els.objective, world.objective.text || '目标：—');
        // R3-2：占矿关多一行矿点状态，说清有几个人守、为何计时停。
        const mineInfo = world.mineInfo || null;
        if (this.els.mineState) {
            this.els.mineState.hidden = !mineInfo;
            if (mineInfo) set(this.els.mineState, mineInfo.text);
        }
        // R5-1 遗迹：地图上的商路遗迹探没探明、得没得手，直接写真实状态。
        const ruinsInfo = world.ruinsInfo || null;
        if (this.els.ruins) {
            this.els.ruins.hidden = !ruinsInfo;
            if (ruinsInfo) set(this.els.ruins, ruinsInfo.text);
        }
        // R5-1 林场：占没占、占到几成，直接报真实进度。
        const lumberInfo = world.lumberInfo || null;
        if (this.els.lumber) {
            this.els.lumber.hidden = !lumberInfo;
            if (lumberInfo) set(this.els.lumber, lumberInfo.text);
        }
        // R5-1 关隘：占没占、占到几成。R5-6 起敌军行军速度只报视野内的，看不见就写敌情不明（文案在系统层生成）。
        const passInfo = world.passInfo || null;
        if (this.els.pass) {
            this.els.pass.hidden = !passInfo;
            if (passInfo) set(this.els.pass, passInfo.text);
        }
        // R5-6 岩石路障：哪块还挡着、能不能砸开、有没有试砸过，直接报真实状态。
        const rockInfo = world.rockInfo || null;
        if (this.els.rocks) {
            this.els.rocks.hidden = !rockInfo;
            if (rockInfo) set(this.els.rocks, rockInfo.text);
        }
        // 只报告真实可见命中的最后目击，不从隐藏任务或当前隐藏耐久反推敌情。
        const demolitionRecord = world.visibleDemolitionRecord || { sequence: 0 };
        set(this.els.demolitionName, demolitionRecord.sequence > 0 ? '上次目击 ' + demolitionRecord.name : '暂无');
        set(this.els.demolitionState, demolitionRecord.sequence <= 0 ? '尚未观察到敌军拆路'
            : demolitionRecord.result === 'felled' ? '已伐倒，剩余木材待采运'
            : demolitionRecord.result === 'broken' ? '已砸开，通路恢复'
            : (demolitionRecord.kind === 'tree' ? '敌军伐木' : '敌军拆岩') + ' · 目击时剩余耐久 ' + demolitionRecord.after);
        // R5-6 小地图：未探索/已探索/当前可见三态与图上标识（敌军点只在当前视野内画）。
        const mapInfo = this.drawMinimap(world);
        if (this.els.minimapNote) {
            // 小地图说明压成一行三数，完整口径放到 title，避免长句压住战场。
            const fullNote = mapInfo
                ? '小地图：已探明 ' + mapInfo.seenPct + '% · 当前看得见 ' + mapInfo.visiblePct + '% · 视野内敌军 ' + mapInfo.enemyDots + ' 个（视野外不标） · 遮挡视野 ' + (mapInfo.blocked || 0) + ' 格'
                : '小地图：—';
            set(this.els.minimapNote, mapInfo
                ? '已探明 ' + mapInfo.seenPct + '% · 可见 ' + mapInfo.visiblePct + '% · 敌军 ' + mapInfo.enemyDots
                : '小地图：—');
            if (this.els.minimap && this.els.minimap.title !== fullNote) this.els.minimap.title = fullNote;
        }
        // R3-3 侦察：只有夜袭这种浓雾关才显示；先报真实状态，发现前不给点位命令。
        const scout = world.scoutInfo || null;
        // 分基地读数由 renderDevelop 计算，这里直接取同一份战场快照，避免每帧取值越权报错。
        const subInfo = world.subbaseInfo || null;
        if (this.els.scout) {
            this.els.scout.hidden = !scout;
            if (scout) set(this.els.scout, scout.text);
        }
        const wave = world.waves;
        const nextIn = Number.isFinite(wave.nextAt) ? Math.max(0, Math.ceil(wave.nextAt - world.elapsed)) : null;
        const totalWaves = world.level && world.level.waves ? world.level.waves.at.length : 0;
        const waveStatus = wave.pending ? `第 ${wave.pending.index + 1} 波仍有援军待入场` : wave.startedAt === null ? '占矿后触发反扑' : nextIn === null ? '全部波次已出动' : `第 ${wave.index + 1} 波还有 ${nextIn} 秒`;
        // R5-6 情报边界：只报视野内看见的敌兵，其余写敌情不明，不把全图敌军数量摊给玩家。
        const intelWave = world.enemyIntel || { spotted: 0 };
        set(this.els.wave, `敌军：${waveStatus} · 已击退 ${wave.cleared || 0}/${totalWaves} 波 · 视野内 ${intelWave.spotted} 名` + '（视野外敌情不明）' + (intelWave.chasing > 0 ? ' · 视野内 ' + intelWave.chasing + ' 名敌军追击英雄' : '') + (intelWave.chasingAllies > 0 ? ' · 视野内 ' + intelWave.chasingAllies + ' 名敌军与友军接敌' : '') + (intelWave.cover ? ' · 附近树冠可遮挡视线（不代表已脱战）' : ''));
        set(this.els.contact, intelWave.chasing > 0 ? '视野内敌军正在追击英雄' : '当前未观察到敌军追击英雄');
        const selectedTarget = this.renderCommands(world, state);
        this.els.quotaSlider.max = String(world.cap);
        if (document.activeElement !== this.els.quotaSlider) this.els.quotaSlider.value = String(world.quotas.guard);
        set(this.els.quota, String(world.quotas.guard));
        // R5-3 分点守备：分点占下才显示该点的额度滑块与死守/就近支援，额度上限与真实规则同一份。
        const postStates = POINT_GUARD_RULES.posts.map(post => {
            const owned = Boolean(world.structures && world.structures.some(item => item.kind === post.kind && item.alive && item.team === 'player'));
            const quota = owned ? Number(world.quotas[post.kind] || 0) : 0;
            const mode = (world.pointGuard && world.pointGuard[post.kind]) || POINT_GUARD_RULES.defaultMode;
            const count = roleCounts[post.role] || 0;
            return { post, owned, quota, mode, count };
        });
        this.pointRefs.forEach(ref => {
            const stateItem = postStates.find(item => item.post.kind === ref.post.kind);
            if (!stateItem) return;
            if (ref.row) ref.row.hidden = !stateItem.owned;
            if (ref.modeRow) ref.modeRow.hidden = !stateItem.owned;
            if (ref.recruitRow) ref.recruitRow.hidden = !stateItem.owned;
            if (ref.buildRow) ref.buildRow.hidden = !stateItem.owned;
            if (!stateItem.owned) return;
            const limit = pointGuardLimit(world, ref.post.kind);
            if (ref.slider) {
                ref.slider.max = String(limit);
                if (document.activeElement !== ref.slider) ref.slider.value = String(stateItem.quota);
            }
            if (ref.quota) set(ref.quota, String(stateItem.quota));
            POINT_GUARD_RULES.modes.forEach(rule => {
                const button = rule.id === 'hold' ? ref.modeHold : ref.modeSupport;
                if (!button) return;
                button.classList.toggle('is-active', stateItem.mode === rule.id);
                button.setAttribute('aria-pressed', String(stateItem.mode === rule.id));
            });
            const modeRule = POINT_GUARD_RULES.modes.find(item => item.id === stateItem.mode) || POINT_GUARD_RULES.modes[0];
            if (ref.note) set(ref.note, ref.post.name + '：' + modeRule.name + ' — ' + modeRule.brief);
            // R5-3 当地招募：占下的分点用自己的本地队列招兵，不占主城兵营队列。
            const recruiting = (world.localRecruit || []).find(item => item.post === ref.post.kind) || null;
            const troop = UNIT_TYPES[ref.post.localTroop] || {};
            const costNames = { gold: '金', wood: '木', food: '粮' };
            const troopCost = ['gold', 'wood', 'food'].filter(key => troop.cost && troop.cost[key]).map(key => troop.cost[key] + costNames[key]).join('/');
            const troopSeconds = Math.ceil(localRecruitSeconds(world, ref.post.localTroop, ref.post.kind));
            if (ref.recruit) {
                ref.recruit.disabled = Boolean(recruiting) || Boolean(world.outcome);
                set(ref.recruit, '本地招兵（' + (troop.name || '兵') + '）');
            }
            if (ref.recruitNote) {
                set(ref.recruitNote, recruiting
                    ? '本地招兵：正在招' + ((UNIT_TYPES[recruiting.kind] || {}).name || recruiting.kind) + '，还剩 ' + Math.max(0, Math.ceil(recruiting.remaining)) + ' 秒到岗'
                    : '本地招兵：' + (troop.name || '兵') + ' ' + troopCost + '，约 ' + troopSeconds + ' 秒到岗（不占主城队列，占编制 1 名）');
            }
            // R5-3 分点工事：选中高亮；在建或已建成时锁住三种按钮，一处只建一座。
            const buildPart = (world.pointBuildInfo && world.pointBuildInfo.parts && world.pointBuildInfo.parts[ref.post.kind]) || null;
            const chosenBuild = buildPart ? buildPart.choice : '';
            const lockBuild = Boolean(world.outcome) || Boolean(buildPart && (buildPart.done || buildPart.building));
            [['tower', ref.buildTower], ['barracks', ref.buildBarracks], ['barricade', ref.buildBarricade]].forEach(pair => {
                const button = pair[1];
                if (!button) return;
                const active = chosenBuild === pair[0];
                button.classList.toggle('is-active', active);
                button.setAttribute('aria-pressed', String(active));
                button.disabled = lockBuild;
            });
            if (ref.buildNote && buildPart) set(ref.buildNote, buildPart.text || (ref.post.short + '工事未选'));
        });
        // 实编显示真实岗位：换额度后逐批转编，数字追上额度才算转完。
        const postRoleText = postStates.filter(item => item.owned).map(item => ' · ' + item.post.name + ' ' + item.count).join('');
        // R5-5 两栖：涉水佣兵单独报一名，真的泅渡过深水后把次数写出来。
        const waderSwims = (world.stats && world.stats.waderSwims) || 0;
        set(this.els.roles, '实编：守备 ' + guardCount + postRoleText + ' · 机动 ' + mobileCount + (world.develop && world.develop.stable ? ' · 游骑 ' + riderCount : '') + (waderCount ? ' · 涉水佣兵 ' + waderCount + (waderSwims ? '（泅渡 ' + waderSwims + ' 次）' : '') : ''));
        const conversion = world.conversion;
        const conversionText = conversion && conversion.blocked
            ? '待转编 ' + (conversion.toGuard > 0 ? conversion.toGuard + ' 名→守备' : conversion.toMobile + ' 名→机动') + '（' + conversion.reason + '）'
            : '';
        if (this.els.conversion.textContent !== conversionText) this.els.conversion.textContent = conversionText;
        this.els.conversion.hidden = !conversionText;
        this.renderVitals(world, guardCount, mobileCount);
        this.renderGear(world);
        this.renderPointMenu(world, state);
        MIX_KINDS.forEach(kind => {
            const fallback = kind.id === 'shield' || kind.id === 'archer' ? 2 : 0;
            const raw = world.mix ? world.mix[kind.id] : undefined;
            const value = raw === undefined || raw === null ? fallback : Number(raw);
            // 游骑要马廐、涉水佣兵要船坞，没解锁时按钮置灰并写明缺什么。
            const doneTech = (world.develop && world.develop.done) || [];
            const locked = Boolean(kind.unlock) && doneTech.indexOf(kind.unlock) === -1;
            // 按钮与标签在构建时缓存，不再每帧重新查选择器。
            const mix = this.mixCache && this.mixCache[kind.id];
            if (mix) {
                for (let i = 0; i < mix.buttons.length; i++) {
                    const button = mix.buttons[i];
                    button.classList.toggle('is-active', Number(button.dataset.level) === value);
                    button.disabled = locked;
                }
                if (mix.label && kind.unlock) set(mix.label, locked ? kind.name + '（需' + (kind.unlockLabel || '前置科技') + '）' : kind.name);
            }
        });
        // 训练预告：下一批是什么、占多少编制、还要几秒；队列空时也说明下一批。
        const queue = world.training || [];
        const head = queue[0] || null;
        const queued = queue.filter(item => item.kind !== 'worker').length;
        const usedCap = soldiers + queued;
        const nextKind = chooseTrainKind(world);
        const kindName = id => id === 'worker' ? '工人' : ((MIX_KINDS.find(kind => kind.id === id) || {}).name || '—');
        const headName = head ? kindName(head.kind) : (nextKind ? kindName(nextKind) : '暂停训练');
        const seconds = head ? '，还剩 ' + Math.max(0, Math.ceil(head.remaining)) + ' 秒' : '';
        set(this.els.training, '下一批：' + headName + '（占编制 ' + usedCap + '/' + world.cap + seconds + '）' + ((world.stats || {}).cancelTraining ? ' · 已退单 ' + world.stats.cancelTraining + ' 次' : ''));
        const orderHtml = '国王令 <b>' + world.kingOrders + '</b>';
        if (this.orderHtml !== orderHtml) { this.orderHtml = orderHtml; this.els.order.innerHTML = orderHtml; }
        // 第一关强引导：高亮目标控件、遮罩挡住其他入口，完成当前动作自动进入下一步。
        const tutorial = world.tutorial;
        const tutorialStep = tutorial && !tutorial.done ? TUTORIAL_STEPS[tutorial.step] : null;
        this.updateGuide(tutorialStep, tutorial ? tutorial.step : -1, state);
        this.els.order.disabled = world.kingOrders <= 0 || Boolean(world.outcome);
        const rushable = Boolean(world.kingOrders > 0 && world.develop && (world.develop.projects || []).length) && !world.outcome;
        this.els.rush.disabled = !rushable;
        // 手动退单按钮：有在建工程 / 有训练订单才能点。
        if (this.els.cancel) this.els.cancel.disabled = !(world.develop && (world.develop.projects || []).length) || Boolean(world.outcome);
        if (this.els.cancelTrain) this.els.cancelTrain.disabled = !(world.training || []).length || Boolean(world.outcome);
        // 王城箭塔：按钮上写清成本与状态，修与未修都能一眼看出下一步做什么。
        const tower = (world.structures || []).some(item => item.kind === 'tower' && item.alive);
        const towerCost = '金 ' + KEEP_TOWER_RULES.cost.gold + ' 木 ' + KEEP_TOWER_RULES.cost.wood;
        const towerLabel = tower ? '箭塔已建' : '修箭塔（' + towerCost + '）';
        set(this.els.build, towerLabel);
        this.els.build.disabled = tower || Boolean(world.outcome);
        if (this.els.buildKeep) {
            set(this.els.buildKeep, towerLabel);
            this.els.buildKeep.disabled = tower || Boolean(world.outcome);
        }
        if (this.els.buildKeepRow) this.els.buildKeepRow.hidden = false;
        if (this.els.towerNote) {
            const res = world.resources || {};
            const short = [];
            const needGold = KEEP_TOWER_RULES.cost.gold - (Number(res.gold) || 0);
            const needWood = KEEP_TOWER_RULES.cost.wood - (Number(res.wood) || 0);
            if (needGold > 0) short.push('缺金 ' + Math.ceil(needGold));
            if (needWood > 0) short.push('缺木 ' + Math.ceil(needWood));
            set(this.els.towerNote, tower
                ? '主城箭塔：已落成 · ' + KEEP_TOWER_RULES.brief
                : '主城箭塔：未建 · ' + (short.length ? '还' + short.join(' / ') : '资源已够，点「修箭塔」立刻落成') + '（城防科技「箭塔」建成后也会落它）');
        }
        set(this.els.action, world.ai.action);
        set(this.els.blocker, world.ai.blocker);
        set(this.els.next, world.ai.next);
        set(this.els.eta, world.ai.eta || '—');
        // 最近一条真实事件：让玩家看到“为什么变了”，而不是只有结果数字。
        const eventLog = world.log || [];
        const lastEvent = eventLog[eventLog.length - 1];
        set(this.els.recent, lastEvent ? lastEvent.t + ' 秒 · ' + lastEvent.text : '—');
        set(this.els.feedback, world.feedback || '');
        // 王城遇袭告警：仅边缘暗红闪烁 + 顶部红色提示，机动部队不回防。
        const alarm = Boolean(world.ai && world.ai.homeAlarm);
        if (this.els.alarmEdge) this.els.alarmEdge.hidden = !alarm;
        if (this.els.alarmBanner) this.els.alarmBanner.hidden = !alarm;
        const info = world.terrainInfo || null;
        if (info) {
            const ground = info.ramp ? '斜坡（速度 ' + Math.round(info.speedMul * 100) + '%）' : info.mud ? '泥沼（速度 ' + Math.round(info.speedMul * 100) + '%）' : info.speedMul < 0.9 ? '浅滩（速度 ' + Math.round(info.speedMul * 100) + '%）' : '平地（速度 100%）';
            const high = info.heroHigh ? '高地，出手伤害 ×1.2' : '出手伤害 ×1.0';
            // R5-6 高度修正视野：把当前真实视野格数与高地加成摊开写，站上去能直接看到变多。
            const vision = info.heroVision ? '，视野 ' + info.heroVision + ' 格' + (info.heroVisionBonus ? '（高地 +' + info.heroVisionBonus + '）' : '') : '';
            const bridge = info.bridge ? (info.bridge.broken ? '，木桥已断，只能绕浅滩' : '，木桥 ' + info.bridge.hp + '/' + info.bridge.maxHp) : '';
            const hits = info.highBonus > 0 ? '，高地命中 ' + info.highBonus + ' 次' : '';
            // R5-5：有水域的关卡直接写清深水规则，有悬崖的关卡写清只能走斜坡。
            const deep = info.hasWater ? '，深水不可通行，只能走浅滩或木桥' : '';
            const cliff = info.hasCliff ? '，悬崖只能走斜坡' : '';
            // R5-5：急流是绝对阻挡水域，会水的兵种也过不去。
            const rush = info.hasRush ? '，急流谁都过不去' : '';
            // 泥沼：本关有没有泥沼、现在是不是踩在泥里分开写。
            const mud = info.mud ? '，踩在泥沼里（速度 ' + Math.round(info.speedMul * 100) + '%）' : info.hasMud ? '，泥沼会拖慢行军' : '';
            set(this.els.terrain, '地形：' + ground + ' · ' + high + vision + deep + cliff + rush + mud + ((info.hasTree ? '，树干挡路（砍光才不挡）' : '') + (info.treeBlocked ? '，被树干挡住（绕开或砍光它）' : '')) + bridge + hits);
        } else {
            set(this.els.terrain, '地形：—');
        }
        // 成长：把已点天赋与佩戴圣物的真实加成摊开写，不只存在存档里。
        const prog = this.progress || {};
        const bonus = world.bonus || {};
        const pct = value => Math.round((Number(value) || 0) * 100);
        if (this.els.growth) {
            // 圣物给的是部队加成，单独摊开写，玩家戴完能看到实际多了多少攻击。
            const unitAttack = bonus.unitAttackMul ? ' · 部队攻击 ' + (100 + pct(bonus.unitAttackMul)) + '%' : '';
            set(this.els.growth, '成长：战勋 ' + (prog.medals || 0) + ' · 军功 ' + Math.max(0, Math.floor(Number(prog.meta && prog.meta.rank) || 0)) + ' 阶 · 天赋 ' + ((prog.talents || []).length) + ' 项 · 圣物 ' + ((prog.relics || []).length) + ' 件' + unitAttack + ' · 英雄攻击 ' + (100 + pct(bonus.heroAttackMul)) + '% / 生命 ' + (100 + pct(bonus.heroHealthMul)) + '%');
        }
        this.renderDevelop(world);
        const d = this.el.dataset;
        // 同值不重写：数据属性只在读数真的变化时才落到 DOM，避免每帧上百次属性写入。
        const dCache = this.dCache || (this.dCache = {});
        const put = (key, value) => { if (dCache[key] === value) return; dCache[key] = value; d[key] = value; };
        put('mode', world.mode);
        put('heroX', String(Math.round(world.hero.x)));
        put('heroY', String(Math.round(world.hero.y)));
        put('scoutSeen', scout ? String(scout.outpostSeen) : '');
        put('ruinsState', String((ruinsInfo && ruinsInfo.state) || ''));
        put('ruinsSoldiers', String((ruinsInfo && ruinsInfo.soldiers) || 0));
        put('ruinsGold', String((world.economy && world.economy.treasureGold) || 0));
        put('ruinsStone', String((world.economy && world.economy.treasureStone) || 0));
        put('lumberState', String((lumberInfo && lumberInfo.state) || ''));
        put('lumberProgress', String((lumberInfo && lumberInfo.progress) || 0));
        put('woodTripLoad', String(((world.dispatch && world.dispatch.woodLoad) || 0)));
        put('passState', String((passInfo && passInfo.state) || ''));
        put('passProgress', String((passInfo && passInfo.progress) || 0));
        put('rockIntact', String((rockInfo && rockInfo.intact) || 0));
        put('rockBroken', String((rockInfo && rockInfo.broken) || 0));
        // 统计与面板同源，只含已知状态；未侦察到不以全图耐久泄露路障或隐蔽拆除。
        put('rockHp', String((rockInfo && rockInfo.hp) || 0));
        put('rockVisible', String((rockInfo && rockInfo.visible) || 0));
        put('rockRemembered', String((rockInfo && rockInfo.remembered) || 0));
        put('visibleRocks', JSON.stringify((world.rockObstacles || []).filter(item => campaignEnemyVisible(world, item)).map(item => ({ id: item.id, alive: item.alive, hp: item.destructible ? item.hp : null }))));
        put('knownRocks', JSON.stringify((world.rockObstacles || []).filter(item => item.knownSeen).map(item => ({ id: item.id, alive: item.knownAlive, hp: item.destructible ? item.knownHp : null }))));
        put('minimapSeen', String((mapInfo && mapInfo.seenPct) || 0));
        put('minimapVisible', String((mapInfo && mapInfo.visiblePct) || 0));
        put('minimapEnemies', String((mapInfo && mapInfo.enemyDots) || 0));
        put('minimapBlocked', String((mapInfo && mapInfo.blocked) || 0));
        // 只汇总最后已知的树木外观，隐藏敌军伐倒不会经调试计数提前泄露。
        put('treeBlocking', String((world.trees || []).filter(tree => !tree.knownChopped).length));
        put('treeChopped', String((world.stats && world.stats.chopped) || 0));
        put('treeBlocked', world.terrainInfo && world.terrainInfo.treeBlocked ? '1' : '0');
        // R5-6 高度修正视野：把当前真实视野格数写进读数，面板与实测读同一份。
        const terrainNow = world.terrainInfo || null;
        put('heroVision', String((terrainNow && terrainNow.heroVision) || (world.fog ? world.fog.heroRadius : 0)));
        put('heroHigh', terrainNow && terrainNow.heroHigh ? '1' : '0');
        put('heroRamp', terrainNow && terrainNow.ramp ? '1' : '0');
        put('heroSpeed', String(Math.round(((terrainNow && terrainNow.speedMul) || 1) * 100)));
        const wadersNow = allies.filter(unit => unit.kind === 'wader');
        put('waders', String(wadersNow.length));
        put('waderSwims', String(((world.stats || {}).waderSwims) || 0));
        put('waderPos', wadersNow.map(unit => Math.round(unit.x) + ',' + Math.round(unit.y) + (unit.swimming ? '~' : '')).join('|'));
        // R5-5：急流里不应该有任何单位；越崖次数也写进读数。
        const rushZones = (world.terrain && world.terrain.rush) || [];
        const inRush = unit => rushZones.some(zone => Math.abs(unit.x - zone.x) <= zone.w / 2 && Math.abs(unit.y - zone.y) <= zone.h / 2);
        put('wadersInRush', String(wadersNow.filter(inRush).length));
        put('vaults', String(((world.stats || {}).vaults) || 0));
        // R5-6：只把视野内敌情写进读数，视野外的数量和行军速度不对外暴露。
        const intelNow = world.enemyIntel || { spotted: 0, hidden: 0, slowest: 0 };
        put('spottedEnemies', String(intelNow.spotted || 0));
        delete d.hiddenEnemies;
        delete d.enemyBlind;
        put('treeCover', String(Boolean(intelNow.cover)));
        // 环境读数只含当前可见树木；不从隐藏伐木或寻路修订泄露地图变化。
        // 树干碰撞与在途木材先各算一次，避免每棵树都重扫碰撞表与整支队伍。
        const trunkIds = new Set();
        ((world.map && world.map.colliders) || []).forEach(node => { trunkIds.add(node.id); });
        const woodByTree = {};
        (world.allies || []).forEach(unit => { if (unit.alive && unit.kind === 'worker' && unit.carryKind === 'wood' && unit.carryOriginId) woodByTree[unit.carryOriginId] = (woodByTree[unit.carryOriginId] || 0) + (unit.carry || 0); });
        put('visibleTrees', JSON.stringify((world.trees || []).filter(tree => campaignEnemyVisible(world, tree)).map(tree => ({ id: tree.id, x: tree.x, y: tree.y, chopped: tree.chopped, felled: tree.felled, wood: tree.woodRemaining, hp: tree.breakHp, blocking: trunkIds.has(tree.id + ':trunk'), delivered: tree.deliveredWood || 0, lost: tree.lostWood || 0, carrying: woodByTree[tree.id] || 0 }))));
        put('woodCargo', JSON.stringify((world.allies || []).filter(unit => unit.alive && unit.kind === 'worker' && unit.carryKind === 'wood' && unit.carry > 0).map(unit => ({ source: unit.carryOriginId || '', amount: unit.carry, state: unit.state }))));
        // 已入库的己方货物可按真实来源核对，不把其它树的交付混进本树在途账。
        const woodDeliveredBySource = {};
        (world.trees || []).forEach(tree => { if (tree.deliveredWood > 0) woodDeliveredBySource[tree.id] = tree.deliveredWood; });
        put('woodDeliveredBySource', JSON.stringify(woodDeliveredBySource));
        // 只读观察当前可见的真实单位，不暴露视野外敌情，也不改其任务或位置。
        put('visibleEnemies', JSON.stringify((world.enemies || []).filter(enemy => enemy.alive && campaignEnemyVisible(world, enemy)).map(enemy => ({ id: enemy.id, x: Math.round(enemy.x), y: Math.round(enemy.y), wave: enemy.waveId, mission: enemy.mission, chasing: Boolean(enemy.chasing), target: enemy.targetKind || '', demolition: enemy.demolitionTarget || '' }))));
        put('visibleDemolition', String((world.enemies || []).filter(enemy => enemy.alive && enemy.demolitionTarget && campaignEnemyVisible(world, enemy)).length));
        put('lastDemolitionTarget', String(demolitionRecord.target || ''));
        put('lastDemolitionKind', String(demolitionRecord.kind || ''));
        put('lastDemolitionResult', String(demolitionRecord.result || ''));
        put('lastDemolitionHp', String(demolitionRecord.after || 0));
        put('lastDemolitionBefore', String(demolitionRecord.before || 0));
        put('lastDemolitionDamage', String(demolitionRecord.damage || 0));
        put('lastDemolitionSequence', String(demolitionRecord.sequence || 0));
        put('lastDemolitionWave', String(demolitionRecord.wave || 0));
        put('lastDemolitionWood', String(demolitionRecord.wood || 0));
        let terrainRegions = 0;
        ['high', 'cliff', 'ramp', 'water', 'ford', 'rush'].forEach(kind => { const zones = world.terrain[kind] || []; for (let i = 0; i < zones.length; i++) if (zones[i].id) terrainRegions++; });
        put('terrainRegions', String(terrainRegions));
        put('foeChasingAllies', String(intelNow.chasingAllies || 0));
        put('enemySightBase', String(ENEMY_SIGHT_RULES.base * (world.level.fog === 'dense' ? ENEMY_SIGHT_RULES.denseFogMul : 1)));
        put('lastHitSource', world.lastTerrainHit ? String(world.lastTerrainHit.source) : '');
        put('lastHitScale', world.lastTerrainHit ? String(world.lastTerrainHit.scale) : '');
        put('lastHitBase', world.lastTerrainHit ? String(world.lastTerrainHit.base) : '');
        put('lastHitDamage', world.lastTerrainHit ? String(world.lastTerrainHit.damage) : '');
        put('foeChasing', String(intelNow.chasing || 0));
        put('foeSpeed', intelNow.slowest ? String(intelNow.slowest) : '');
        put('growthMedals', String((this.progress || {}).medals || 0));
        put('growthTalents', String(((this.progress || {}).talents || []).length));
        put('growthRelics', String(((this.progress || {}).relics || []).length));
        const devState = world.develop || {};
        put('keepLevel', String(devState.keepLevel || 1));
        put('devPlan', String(devState.plan || ''));
        // R4 余项 兵种升级Ⅰ：读到的是同一份阵容加成，面板与实测读同一份。
        put('devUpgrade', String(devState.unitUpgrade || 0));
        put('unitAttackPct', String(Math.round(((world.bonus && world.bonus.unitAttackMul) || 0) * 100)));
        put('unitHealthPct', String(Math.round(((world.bonus && world.bonus.unitHealthMul) || 0) * 100)));
        put('devDone', String((devState.done || []).length));
        const devProjects = devState.projects || [];
        put('devProject', String(devProjects.map(item => item.name).join('、')));
        put('devProjects', String(devProjects.length));
        const slotTable = DEVELOP_RULES.buildSlots || [1];
        put('devSlots', String(Math.max(1, slotTable[Math.max(0, Math.min(slotTable.length - 1, Number(devState.keepLevel || 1) - 1))] || 1)));
        put('devPending', String(devState.pending ? devState.pending.name : ''));
        put('devTier', String(devState.tier || ''));
        put('devPaused', String(devState.paused ? 1 : 0));
        put('devCancelled', String(((world.stats || {}).cancelled) || 0));
        put('devRefundGold', String((((world.stats || {}).refunded) || {}).gold || 0));
        put('devSpentGold', String((((world.stats || {}).spent) || {}).gold || 0));
        put('subBaseState', String((subInfo && subInfo.state) || ''));
        put('subBaseDone', String(subInfo && subInfo.done ? 1 : 0));
        put('subBaseEta', String(subInfo && subInfo.etaSeconds ? subInfo.etaSeconds : ''));
        put('subBasePayback', String(subInfo && subInfo.payback ? subInfo.payback.seconds : ''));
        // R5-2 第二片：每个分点自己的工程状态单独写进读数，面板与实测读同一份。
        const subParts = (subInfo && subInfo.parts) || {};
        const subState = kind => {
            const item = subParts[kind];
            if (!item || !item.owned) return 'none';
            return item.done ? 'done' : item.building ? 'building' : 'owned';
        };
        put('subLumberState', subState('lumberCamp'));
        put('subLumberDone', String(Boolean(subParts.lumberCamp && subParts.lumberCamp.done)));
        put('subPassState', subState('pass'));
        put('subPassDone', String(Boolean(subParts.pass && subParts.pass.done)));
        put('lumberBonus', String((world.economy && world.economy.config && world.economy.config.lumberBonus) || 0));
        put('workerCap', String(world.workerCap || 0));
        put('riderCount', String(riderCount));
        // R5-4：船坞是否已落成（涉水佣兵解锁），供面板与验收读数。
        put('waderUnlocked', String(Boolean(world.develop && world.develop.dock) ? 1 : 0));
        put('dispatchStuck', String((world.dispatch && world.dispatch.stuck) || 0));
        const workerTrace = ((world.allies || []).filter(unit => unit.alive && unit.kind === 'worker')
            .map(unit => (String(unit.id).split(':')[1] || '') + (unit.workKind || '-') + '/' + (unit.state || '-') + (unit.carry > 0 ? '#' + Math.round(unit.carry) : '') + (unit.stallTime > 0.3 ? '!' + Math.round(unit.stallTime * 10) / 10 : ''))
            .join(' ')).slice(0, 120);
        put('workerTrace', workerTrace);
        // 队友卡住排查：只报每个兵的真实状态、被挡/被挤标记、路线进度和累计没挪动的时间。
        const allyTrace = ((world.allies || []).filter(unit => unit.alive && unit.kind !== 'worker')
            .map(unit => (String(unit.id).split(':')[1] || '') + unit.kind.charAt(0) + (unit.state || '-').charAt(0)
                + (unit.navigationBlocked ? 'B' : '') + (unit.navigationCrowded ? 'C' : '')
                + (unit.stallTime > 0.2 ? '!' + Math.round(unit.stallTime * 10) / 10 : '')
                + '@' + Math.round(unit.x) + ',' + Math.round(unit.y)
                + '/' + (unit.navigationRoute ? (unit.navigationRoute.cursor + ':' + unit.navigationRoute.points.length) : '-'))
            .join(' ')).slice(0, 240);
        put('allyTrace', allyTrace);
        put('levelId', String(world.levelId || ''));
        put('unlocked', String(this.progress.unlocked));
        put('cleared', String(this.progress.cleared.length));
        put('medals', String(this.progress.medals));
        put('outcome', world.outcome || '');
        put('gold', String(Math.floor(world.resources.gold)));
        put('wood', String(Math.floor(world.resources.wood)));
        put('stone', String(Math.floor(Number(world.resources.stone) || 0)));
        put('food', String(Math.floor(Number(world.resources.food) || 0)));
        put('soldiers', String(soldiers));
        put('workers', String(workers));
        put('cap', String(world.cap));
        put('keepHp', keep ? String(Math.round(keep.hp)) : '0');
        put('keepMax', keep ? String(Math.round(keep.maxHp)) : '0');
        put('guardQuota', String(world.quotas.guard));
        // R5-3 分点守备：额度、真实到岗人数、手段与出手范围都写进读数，面板与实测读同一份。
        postStates.forEach(item => {
            const kind = item.post.kind;
            put(kind + 'Owned', String(item.owned));
            put(kind + 'Quota', String(item.quota));
            put(kind + 'GuardMode', item.mode);
            put(kind + 'GuardCount', String(item.count));
            put(kind + 'GuardLeash', String(item.mode === 'hold' ? POINT_GUARD_RULES.holdLeash : POINT_GUARD_RULES.supportLeash));
            const postRef = (world.structures || []).find(entry => entry.kind === kind);
            put(kind + 'GuardsAtPost', String(postRef ? allies.filter(unit => unit.kind !== 'worker' && unit.role === item.post.role && Math.hypot(unit.x - postRef.x, unit.y - postRef.y) < 220).length : 0));
            const recruiting = (world.localRecruit || []).find(entry => entry.post === kind) || null;
            put(kind + 'Recruit', recruiting ? recruiting.kind : '');
            put(kind + 'RecruitLeft', String(recruiting ? Math.max(0, Math.ceil(recruiting.remaining)) : 0));
            put(kind + 'LocalTroop', String(item.post.localTroop || ''));
            const buildPart = (world.pointBuildInfo && world.pointBuildInfo.parts && world.pointBuildInfo.parts[kind]) || null;
            put(kind + 'Build', buildPart ? buildPart.choice : '');
            put(kind + 'BuildDone', String(Boolean(buildPart && buildPart.done)));
            put(kind + 'BuildBuilding', String(Boolean(buildPart && buildPart.building)));
            put(kind + 'BuildNote', buildPart ? buildPart.text : '');
            put(kind + 'GuardMax', String(pointGuardLimit(world, kind)));
        });
        put('guardCount', String(guardCount));
        put('mobileRoleCount', String(mobileCount));
        put('conversionToGuard', String(world.conversion ? world.conversion.toGuard : 0));
        put('conversionToMobile', String(world.conversion ? world.conversion.toMobile : 0));
        put('conversionBlocked', String(Boolean(world.conversion && world.conversion.blocked)));
        put('eta', String(world.ai.eta || ''));
        put('tutorialStep', String(world.tutorial ? world.tutorial.step : 0));
        put('tutorialDone', String(Boolean(!world.tutorial || world.tutorial.done)));
        put('logCount', String((world.log || []).length));
        put('lastEvent', String(((world.log || [])[(world.log || []).length - 1] || {}).text || ''));
        put('mixShield', String(world.mix ? world.mix.shield : 2));
        put('mixArcher', String(world.mix ? world.mix.archer : 2));
        put('trainingQueue', String((world.training || []).length));
        put('trainingKind', String(((world.training || [])[0] || {}).kind || ''));
        put('nextTrainKind', String(chooseTrainKind(world) || ''));
        put('kingOrders', String(world.kingOrders));
        put('trained', String(world.stats.trained));
        put('localRecruited', String(world.stats.localRecruited || 0));
        put('localRefunded', String(world.stats.localRefunded || 0));
        put('localRecruitQueue', String((world.localRecruit || []).length));
        put('pointTowerShots', String((world.stats && world.stats.pointTowerShots) || 0));
        put('pointBuildSlowed', String((world.pointBuildInfo && world.pointBuildInfo.slowed) || 0));
        put('pointBuildText', String((world.pointBuildInfo && world.pointBuildInfo.text) || ''));
        put('kills', String(world.combat.kills));
        put('quotaChanges', String(world.stats.quotaChanges));
        put('waveIndex', String(world.waves.index));
        put('mobileCount', String(mobileCount));
        put('mobileOutOfLeash', String(allies.filter(unit => unit.role === 'mobile' && Math.hypot(unit.x - world.hero.x, unit.y - world.hero.y) > 300).length));
        const assist = getFollowAttackTarget(world);
        put('assistTarget', assist ? assist.kind : '');
        put('orderType', world.command ? world.command.type : '');
        put('orderTarget', world.command ? world.command.targetId || '' : '');
        put('selectedTarget', this.selectedCommandTarget);
        put('selectedTargetVisible', String(Boolean(selectedTarget && selectedTarget.visible)));
        const outpost = (world.structures || []).find(item => item.kind === 'outpost');
        const nest = (world.structures || []).find(item => item.kind === 'nest');
        const mine = (world.structures || []).find(item => item.kind === 'mine');
        put('outpostHp', String(outpost ? outpost.hp : 0));
        put('nestHp', String(nest ? nest.hp : 0));
        put('mineTeam', mine ? mine.team : '');
        put('mineState', mineInfo ? mineInfo.state : '');
        put('mineGarrison', String(mineInfo ? mineInfo.garrison : 0));
        put('mineContestedEnemies', String(mineInfo ? mineInfo.enemies : 0));
        put('mineHeldSeconds', String(mineInfo ? mineInfo.held : 0));
        put('mineCapture', String(mine ? mine.capture : 0));
        put('mineHeld', String(world.objective.heldSeconds || 0));
        put('wavesCleared', String(world.waves.cleared || 0));
        put('objectiveDone', String(Boolean(world.objective.done)));
        put('elapsed', String(world.elapsed || 0));
        put('allies', String(allies.length));
        put('fogUnknown', String(world.fog ? (world.fog.unknown || 0) : 0));
        put('bridgeBroken', String(Boolean(world.terrain.bridge && world.terrain.bridge.broken)));
        put('bridgeHp', String(world.terrain.bridge ? Math.round(world.terrain.bridge.hp) : 0));
        put('allyCrossings', String(world.stats.allyCrossings || 0));
        put('enemyCrossings', String(world.stats.enemyCrossings || 0));
        put('allyFordCrossings', String(world.stats.allyFordCrossings || 0));
        put('enemyFordCrossings', String(world.stats.enemyFordCrossings || 0));
        put('navigationBlocked', String(allies.filter(unit => unit.navigationBlocked).length));
        const crowd = world.crowd || { bodies: 0, corrections: 0, overlaps: 0, maxPenetration: 0, invalidBodies: 0 };
        put('crowdBodies', String(crowd.bodies));
        put('crowdCorrections', String(crowd.corrections));
        put('crowdOverlaps', String(crowd.overlaps));
        put('crowdPenetration', String(Math.round(crowd.maxPenetration * 1000) / 1000));
        put('crowdInvalidBodies', String(crowd.invalidBodies));
    }
    // ── 随机对战：同一套战场 HUD（顶部资源与目标、底部图标坞、指挥与部队抽屉）────────────
    renderRandomHud(world) {
        const state = this.app.state.state;
        const hidden = state !== 'playing' && state !== 'paused';
        this.els.hud.hidden = hidden;
        // 装备栏仍只属战役（英雄装备还没搬进随机战场）；点位浮动菜单在随机战场里照常工作。
        if (this.els.gear) this.els.gear.hidden = true;
        // 随机对战靠军令页的「修箭塔」，发展页那块是战役专用的，不在这里露出。
        if (this.els.buildKeepRow) this.els.buildKeepRow.hidden = true;
        this.hideGuide();
        if (hidden) { this.closeDrawer(); return; }
        // 暂停时收起抽屉，暂停菜单的按钮才不会被抽屉压住。
        if (state !== 'playing' && this.hudTab) this.closeDrawer();
        const info = world.randomInfo || {};
        const set = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };
        const supply = info.supply || { gold: 0, wood: 0, stone: 0, food: 0 };
        // 工人不进编制：编制只算战斗单位。
        const squad = (world.allies || []).filter(unit => unit.alive && unit.kind !== 'worker' && unit.kind !== 'officer' && unit.team === 'player');
        const keep = (world.structures || []).find(item => item.team === 'player' && item.kind === 'keep');
        const guard = squad.filter(unit => unit.role === 'guard').length;
        const cap = world.cap || 0;
        const towerLimit = RANDOM_BATTLE.tower.limit;
        set(this.els.gold, String(Math.floor(supply.gold)));
        set(this.els.wood, String(Math.floor(supply.wood)));
        set(this.els.stone, String(Math.floor(Number(supply.stone) || 0)));
        set(this.els.food, String(Math.floor(supply.food)));
        set(this.els.pop, squad.length + '/' + cap);
        set(this.els.worker, (info.workers || 0) + '/' + (info.workerCap || 0));
        set(this.els.keep, keep ? Math.round(keep.hp / keep.maxHp * 100) + '%' : '—');
        set(this.els.levelName, '随机战场 · 敌 ' + (info.enemies || 0) + ' 营 / 友 ' + (info.allies || 0) + ' 营');
        set(this.els.objective, world.objective && world.objective.text ? world.objective.text : '目标：摧毁敌方全部建筑');
        this.paintRandomMinimap(world);
        set(this.els.minimapNote, '敌兵 ' + (info.enemyUnits || 0) + ' · 我方 ' + (info.playerUnits || 0) + ' · 盟友 ' + (info.allyUnits || 0));
        // 战况页：野外点位（矿点 / 林场 / 关隘）与遗迹、岩石路障的读数都直接取汇总。
        if (this.els.scout) this.els.scout.hidden = true;
        if (this.els.ruins) {
            this.els.ruins.hidden = !info.ruinsText;
            if (info.ruinsText) set(this.els.ruins, info.ruinsText);
        }
        if (this.els.rocks) {
            this.els.rocks.hidden = !info.rockText;
            if (info.rockText) set(this.els.rocks, info.rockText);
        }
        const points = info.points || [];
        [['mineState', 'mine'], ['lumber', 'lumberCamp'], ['pass', 'pass']].forEach(pair => {
            const el = this.els[pair[0]];
            if (!el) return;
            const row = points.find(item => item.kind === pair[1]) || null;
            el.hidden = !row;
            if (row) set(el, row.text);
        });
        const enemyKinds = info.enemyKinds || {};
        const enemyMix = Object.keys(RANDOM_BATTLE.enemyKinds || {})
            .map(kind => ((RANDOM_BATTLE.enemyKinds[kind] || {}).name || kind) + ' ' + (enemyKinds[kind] || 0)).join(' · ');
        const playerKinds = info.playerKinds || {};
        const playerMix = ['shield', 'archer', 'rider', 'wader', 'medic', 'flyer']
            .filter(kind => (playerKinds[kind] || 0) > 0)
            .map(kind => ((UNIT_TYPES[kind] || {}).name || kind) + ' ' + playerKinds[kind]).join(' · ') || '无';
        set(this.els.wave, '敌军：' + (info.enemyUnits || 0) + ' 名（' + enemyMix + '）· 守备 ' + (info.enemyGuards || 0)
            + ' / 进攻 ' + (info.enemyAssault || 0) + ' · 我方 ' + (info.playerUnits || 0) + ' 名（' + playerMix + '）· 盟友 ' + (info.allyUnits || 0) + ' 名 · 箭塔 ' + (info.towers || 0) + ' 座'
            + (info.waveNextIn === null || info.waveNextIn === undefined ? '' : ' · 第 ' + ((info.waveIndex || 0) + 1) + ' 波反扑还有 ' + info.waveNextIn + ' 秒'
                + (info.waveIndex ? '（目标 ' + (info.waveTarget || '我方王城') + '）' : '')));
        set(this.els.contact, '王城 ' + (keep ? Math.round(keep.hp / keep.maxHp * 100) : 0) + '% · 用时 ' + Math.round(world.elapsed || 0) + ' 秒');
        set(this.els.terrain, info.terrainText || '地形：—');
        const logs = info.log || [];
        const lastLog = logs[logs.length - 1];
        set(this.els.demolitionName, lastLog ? lastLog.t + ' 秒' : '暂无');
        set(this.els.demolitionState, lastLog ? lastLog.text : '尚无战报');
        const economy = info.economy || null;
        set(this.els.growth, '军需 金 ' + supply.gold + ' 木 ' + supply.wood + ' 石 ' + (supply.stone || 0) + ' 粮 ' + supply.food
            + ' · 工人 ' + (info.workers || 0) + '/' + (info.workerCap || 0)
            + ' · 编制 ' + squad.length + '/' + cap + ' · 国王令 ' + (world.kingOrders || 0) + ' 次'
            + (economy ? ' · 已入库 金 ' + economy.deliveredGold + ' 木 ' + economy.deliveredWood + ' 粮 ' + economy.deliveredFood : ''));
        this.renderRandomCommands(world, state);
        this.els.quotaSlider.max = String(cap);
        const quota = world.quotas ? world.quotas.guard : 0;
        if (document.activeElement !== this.els.quotaSlider) this.els.quotaSlider.value = String(quota);
        set(this.els.quota, String(quota));
        const postGuards = info.postGuards || 0;
        const mobileNow = Math.max(0, squad.length - guard - postGuards);
        set(this.els.roles, '实编：守备 ' + guard + (postGuards ? ' · 分点驻守 ' + postGuards : '') + ' · 机动 ' + mobileNow);
        this.renderVitals(world, guard, mobileNow);
        if (this.els.conversion) this.els.conversion.hidden = true;
        MIX_KINDS.forEach(kind => {
            const mix = this.mixCache && this.mixCache[kind.id];
            if (!mix) return;
            const raw = world.mix ? world.mix[kind.id] : undefined;
            const fallback = kind.id === 'shield' || kind.id === 'archer' ? 2 : 0;
            const value = raw === undefined || raw === null ? fallback : Number(raw);
            // 随机战场没有科技建筑，游骑与涉水佣兵和盾兵弓手一样直接可调。
            for (let i = 0; i < mix.buttons.length; i++) {
                const button = mix.buttons[i];
                button.classList.toggle('is-active', Number(button.dataset.level) === value);
                button.disabled = false;
            }
            if (mix.label) set(mix.label, kind.name);
        });
        const jobs = (info.training || []).map(job => '训练' + ((UNIT_TYPES[job.kind] || {}).name || job.kind) + ' ' + job.remaining + ' 秒')
            .concat((info.builds || []).map(job => (job.kind === 'pointTower' ? '分点箭塔施工 ' : '箭塔施工 ') + job.remaining + ' 秒'));
        set(this.els.training, jobs.length ? jobs.join(' · ') : '训练队列：空');
        const kingText = '国王令 <b>' + (world.kingOrders || 0) + '</b>';
        if (this.orderHtml !== kingText) { this.orderHtml = kingText; this.els.order.innerHTML = kingText; }
        this.els.order.disabled = (world.kingOrders || 0) <= 0 || Boolean(world.outcome);
        // 王城箭塔的「已建满」与施工中只看王城自己的塔，分点箭塔不占这两个名额。
        const towers = (world.structures || []).filter(item => item.alive && item.built && item.kind === 'tower').length;
        const building = (info.builds || []).some(job => job.kind === 'tower');
        set(this.els.build, building ? '箭塔施工中' : towers >= towerLimit ? '箭塔已建满' : '修箭塔');
        this.els.build.disabled = building || towers >= towerLimit || Boolean(world.outcome);
        this.els.cancelTrain.disabled = !(info.training || []).length || Boolean(world.outcome);
        // 招募按钮只在随机对战出现，花费与编制占用直接写在按钮上。
        [['shield', this.els.recruitShield], ['archer', this.els.recruitArcher], ['rider', this.els.recruitRider], ['wader', this.els.recruitWader],
            ['medic', this.els.recruitMedic], ['flyer', this.els.recruitFlyer]].forEach(pair => {
            const button = pair[1];
            if (!button) return;
            const type = UNIT_TYPES[pair[0]] || {};
            button.hidden = false;
            button.disabled = Boolean(world.outcome);
            set(button, '招' + (type.name || '兵') + ' ' + ((type.cost && type.cost.gold) || 0) + '金');
        });
        if (this.els.recruitNote) {
            this.els.recruitNote.hidden = false;
            set(this.els.recruitNote, '编制 ' + squad.length + '/' + cap + '：招兵与营寨补兵共用同一份编制。飞行兵只有远程兵、箭塔与英雄打得到，医疗兵给身边受伤的同伴与英雄回血。');
        }
        set(this.els.feedback, world.feedback || '');
        // 王城遇袭告警：仅边缘暗红闪烁 + 顶部红色提示，机动部队不回防。
        const alarm = Boolean(world.ai && world.ai.homeAlarm);
        if (this.els.alarmEdge) this.els.alarmEdge.hidden = !alarm;
        if (this.els.alarmBanner) this.els.alarmBanner.hidden = !alarm;
        // 采运页：工人派工、在途货物、已入库与损耗都直接读同一份经济台账。
        this.renderEconomy(world);
        // 发展页：三线科技的在建工程、纲领与下一个科技都读同一份发展状态。
        this.renderDevelop(world);
        const developing = Boolean(world.develop && (world.develop.projects || []).length);
        if (this.els.cancel) this.els.cancel.disabled = !developing || Boolean(world.outcome);
        if (this.els.rush) this.els.rush.disabled = !developing || (world.kingOrders || 0) <= 0 || Boolean(world.outcome);
        if (this.els.accelerate) this.els.accelerate.disabled = !developing || Boolean(world.outcome);
        if (this.els.accelerateNote) {
            const cost = RANDOM_BATTLE.develop.accelerate;
            set(this.els.accelerateNote, developing
                ? '花 ' + cost.gold + ' 金把最慢的一件工程工期砍半（最快到 ' + cost.minSeconds + ' 秒），国王令插一票直接完工'
                : '现在没有在建工程：等城主开工后再加速或插一票');
        }
        // 英雄队伍与装备：带队官状态、岗位切换与装备清单。
        this.renderHeroTeam(world, info);
        // 点位浮动菜单：英雄走到点位旁边就冒出来，随机战场同样可用。
        this.renderPointMenu(world, state);        if (this.el.dataset.mode !== 'random') this.el.dataset.mode = 'random';
    }
    // 英雄队伍与装备：带队官血量与岗位、装备清单按钮都只读同一份 summary。
    renderHeroTeam(world, info) {
        const hero = info && info.hero ? info.hero : null;
        if (!hero) return;
        const set = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };
        const officer = hero.officer;
        if (this.els.officerRow) this.els.officerRow.hidden = !officer;
        if (officer && this.els.officer) {
            set(this.els.officer, '带队官：' + (officer.down
                ? '倒下 · ' + officer.retreat + ' 秒后回城归队'
                : '生命 ' + officer.hp + '/' + officer.maxHp + ' · 攻击 ' + officer.attack + ' · 岗位 ' + officer.modeName)
                + '（不占编制）');
        }
        if (this.els.officerFollow) this.els.officerFollow.classList.toggle('is-active', Boolean(officer) && officer.mode === 'follow');
        if (this.els.officerHold) this.els.officerHold.classList.toggle('is-active', Boolean(officer) && officer.mode === 'hold');
        if (officer && this.els.officerFollow) this.els.officerFollow.disabled = Boolean(world.outcome);
        if (officer && this.els.officerHold) this.els.officerHold.disabled = Boolean(world.outcome);
        if (this.els.gearLine) {
            this.els.gearLine.hidden = false;
            set(this.els.gearLine, '装备：' + hero.gear.count + '/' + hero.gear.max + ' 件 · 英雄 ' + hero.gear.hero
                + ' · 带队官 ' + hero.gear.officer + ' · 击杀 ' + hero.kills + '（每 ' + hero.dropEvery + ' 个掉一件，地上还有 ' + hero.loot + ' 件）');
        }
        const actions = this.els.gearActions;
        if (!actions) return;
        // 只在装备清单真的变了时重建按钮，避免每帧重写 DOM。
        const key = hero.gear.items.map(item => item.id + ':' + item.equippedBy).join('|') + '|' + (world.outcome || '');
        if (this.gearKey === key) return;
        this.gearKey = key;
        const dead = Boolean(world.outcome);
        if (!hero.gear.items.length) {
            actions.innerHTML = '<p class="cc-hint">还没捡到装备：击杀敌兵会掉落，带英雄或带队官走过去自动拾取。</p>';
            return;
        }
        actions.innerHTML = hero.gear.items.map(item => {
            const buttons = [];
            const attr = ' data-gear-id="' + item.id + '"' + (dead ? ' disabled' : '');
            buttons.push('<button class="cc-order' + (item.equippedBy === 'hero' ? ' is-active' : '') + '" type="button" data-gear="hero"' + attr + '>'
                + (item.equippedBy === 'hero' ? '英雄已装备' : '装给英雄') + '</button>');
            buttons.push('<button class="cc-order' + (item.equippedBy === 'officer' ? ' is-active' : '') + '" type="button" data-gear="officer"' + attr + '>'
                + (item.equippedBy === 'officer' ? '带队官已装备' : '装给带队官') + '</button>');
            buttons.push('<button class="cc-order cc-danger" type="button" data-gear="scrap"' + attr + '>丢掉</button>');
            return '<p class="cc-line"><b>' + item.name + '</b>'
                + (item.attack ? ' 攻 +' + item.attack + '%' : '')
                + (item.health ? ' 命 ' + (item.health > 0 ? '+' : '') + item.health + '%' : '')
                + '</p><div class="cc-actions">' + buttons.join('') + '</div>';
        }).join('');
    }
    renderRandomCommands(world, state) {
        const targets = (world.randomInfo && world.randomInfo.targets) || [];
        const select = this.els.commandTarget;
        const set = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };
        const playing = state === 'playing' && !world.outcome;
        // 目标列表随建筑增减变化：只在真的变化时重建下拉项，避免每帧重写选项。
        const key = targets.map(item => item.id + ':' + item.team).join('|');
        if (this.randomTargetKey !== key) {
            this.randomTargetKey = key;
            select.innerHTML = targets.length
                ? targets.map(item => '<option value="' + item.id + '">' + item.name
                    + (item.team === 'enemy' ? '（敌方）'
                        : item.team === 'ally' ? '（盟友可驻守）'
                            : item.kind === 'mine' || item.kind === 'lumberCamp' || item.kind === 'pass'
                                ? (item.team === 'player' ? '（我方点位）' : '（野外点位）')
                                : item.kind === 'ruins' ? '（商路遗迹：派兵去探）' : '（可驻守）') + '</option>').join('')
                : '<option value="">暂无目标</option>';
            if (!targets.some(item => item.id === this.selectedCommandTarget)) {
                const firstEnemy = targets.find(item => item.team === 'enemy');
                this.selectedCommandTarget = firstEnemy ? firstEnemy.id : (targets[0] ? targets[0].id : '');
                this.commandTargetManual = false;
            }
        }
        const selected = targets.find(item => item.id === this.selectedCommandTarget) || null;
        if (selected && select.value !== selected.id) select.value = selected.id;
        select.disabled = !playing;
        const command = world.command || { type: 'follow', label: '跟随英雄' };
        const buttons = {
            follow: this.els.commandFollow, attack: this.els.commandAttack,
            defend: this.els.commandDefend, regroup: this.els.commandRegroup,
        };
        const attackOk = playing && Boolean(selected && selected.team === 'enemy');
        const defendOk = playing && Boolean(selected && selected.team !== 'enemy');
        Object.keys(buttons).forEach(type => {
            const button = buttons[type];
            if (!button) return;
            const ok = type === 'attack' ? attackOk : type === 'defend' ? defendOk : playing;
            button.disabled = !ok;
            const active = command.type === type;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        set(this.els.commandAttack, selected && selected.team === 'enemy' ? '进攻' + selected.name : '进攻目标');
        set(this.els.commandDefend, selected && selected.team !== 'enemy' ? '驻守' + selected.name : '驻守目标');
        set(this.els.commandState, '当前命令：' + (command.label || '—'));
        set(this.els.commandHint, '进攻只打所选敌方建筑，驻守只守所选己方、盟友或野外点位；选中野外点位再点驻守，机动部队会开进去占领。守备额度内的兵始终留守王城。');
    }
    paintRandomMinimap(world) {
        const canvas = this.els.minimap;
        const map = world.map;
        if (!canvas || !map || typeof canvas.getContext !== 'function') return;
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (this.minimapPaintedAt && now - this.minimapPaintedAt < 160 && this.minimapPaintWorld === world) return;
        this.minimapPaintedAt = now;
        this.minimapPaintWorld = world;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        if (canvas.width !== 80 || canvas.height !== 50) { canvas.width = 80; canvas.height = 50; }
        // 随机战场也有战争迷雾：底图按三态上色（未探索压暗、已探明半暗、当前可见亮），敌情只在看得见时标出来。
        const fog = world.fog;
        if (fog) {
            const fogCanvas = this.minimapFogCanvas || (this.minimapFogCanvas = document.createElement('canvas'));
            if (fogCanvas.width !== fog.cols || fogCanvas.height !== fog.rows) { fogCanvas.width = fog.cols; fogCanvas.height = fog.rows; this.minimapFogImage = null; }
            const fctx = fogCanvas.getContext('2d');
            if (fctx) {
                if (!this.minimapFogImage || this.minimapFogVersion !== fog.version) {
                    const img = fctx.createImageData(fog.cols, fog.rows);
                    const data = img.data;
                    for (let i = 0; i < fog.state.length; i++) {
                        const value = fog.state[i], o = i * 4;
                        if (value === 0) { data[o] = 13; data[o + 1] = 24; data[o + 2] = 29; }
                        else if (value === 1) { data[o] = 44; data[o + 1] = 66; data[o + 2] = 74; }
                        else { data[o] = 118; data[o + 1] = 150; data[o + 2] = 122; }
                        data[o + 3] = 255;
                    }
                    fctx.putImageData(img, 0, 0);
                    this.minimapFogImage = img;
                    this.minimapFogVersion = fog.version;
                }
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(fogCanvas, 0, 0, 80, 50);
            }
        } else {
            ctx.fillStyle = '#5d7f6a';
            ctx.fillRect(0, 0, 80, 50);
        }
        const fogAt = (x, y) => {
            if (!fog) return 2;
            const cx = Math.floor(x / fog.cell), cy = Math.floor(y / fog.cell);
            if (cx < 0 || cy < 0 || cx >= fog.cols || cy >= fog.rows) return 0;
            return fog.state[cy * fog.cols + cx];
        };
        const dot = (x, y, color, size) => {
            ctx.fillStyle = color;
            ctx.fillRect(Math.round(x / map.width * 80) - size, Math.round(y / map.height * 50) - size, size * 2 + 1, size * 2 + 1);
        };
        (world.structures || []).forEach(item => {
            if (!item.alive) return;
            const point = item.kind === 'mine' || item.kind === 'lumberCamp' || item.kind === 'pass'
                || item.kind === 'ruins' || item.kind === 'barricade';
            // 敌方建筑与还没探明的野外点位都不画在小地图上；己方、盟友与已探明的点位照常显示。
            if ((item.team === 'enemy' || (point && item.team !== 'player')) && fogAt(item.x, item.y) === 0) return;
            const color = item.team === 'enemy' ? '#f0a072'
                : item.team === 'ally' ? '#a8d8ee'
                    : point && item.team !== 'player' ? '#d8c98a' : '#8fd9a4';
            dot(item.x, item.y, color, 1);
        });
        (world.enemies || []).forEach(enemy => { if (enemy.alive && fogAt(enemy.x, enemy.y) === 2) dot(enemy.x, enemy.y, '#f08a7a', 0); });
        (world.allies || []).forEach(unit => { if (unit.alive && unit.team === 'player') dot(unit.x, unit.y, '#cfe8f4', 0); });
        if (world.hero) dot(world.hero.x, world.hero.y, '#f6f2e4', 1);
    }
    renderEconomy(world) {
        const number = value => Number.isFinite(value) ? value : 0;
        const economy = world.economy;
        const workers = (world.allies || []).filter(unit => unit.alive && unit.kind === 'worker');
        const cargo = { gold: 0, wood: 0, stone: 0, food: 0 };
        workers.forEach(unit => {
            if (cargo[unit.carryKind] !== undefined) cargo[unit.carryKind] += Math.max(0, number(unit.carry));
        });
        const deliveredGold = economy ? number(economy.deliveredGold) : 0;
        const deliveredWood = economy ? number(economy.deliveredWood) : 0;
        const deliveredStone = economy ? number(economy.deliveredStone) : 0;
        const deliveredFood = economy ? number(economy.deliveredFood) : 0;
        const goldTrips = economy ? number(economy.goldTrips) : 0;
        const woodTrips = economy ? number(economy.woodTrips) : 0;
        const stoneTrips = economy ? number(economy.stoneTrips) : 0;
        const foodTrips = economy ? number(economy.foodTrips) : 0;
        const set = (el, value) => { const text = String(value); if (el.textContent !== text) el.textContent = text; };
        set(this.els.cargoGold, cargo.gold);
        set(this.els.cargoWood, cargo.wood);
        set(this.els.cargoStone, cargo.stone);
        set(this.els.cargoFood, cargo.food);
        set(this.els.deliveredGold, deliveredGold);
        set(this.els.deliveredWood, deliveredWood);
        set(this.els.deliveredStone, deliveredStone);
        set(this.els.deliveredFood, deliveredFood);
        // 损耗只统计倒下工人背上的货，未采出的储量仍在来源处。
        const lostGold = Math.floor(economy ? number(economy.lostGold) : 0);
        const lostWood = Math.floor(economy ? number(economy.lostWood) : 0);
        set(this.els.lostGold, lostGold);
        set(this.els.lostWood, lostWood);
        this.els.economyLoss.hidden = !(lostGold > 0 || lostWood > 0);
        const dispatch = world.dispatch || null;
        if (dispatch) {
            set(this.els.dispatchWood, dispatch.wood);
            set(this.els.dispatchHome, dispatch.home + '/' + dispatch.homeSlots);
            set(this.els.dispatchOuter, dispatch.outer + '/' + dispatch.outerSlots);
            set(this.els.dispatchStone, dispatch.stone || 0);
            set(this.els.dispatchFood, dispatch.food || 0);
            set(this.els.dispatchNote, dispatch.note || '');
            // 外矿入库真正发生后才显示累计，避免把计划派工当成已收益。
            const outerGold = Math.floor(economy ? number(economy.deliveredOuterGold) : 0);
            set(this.els.dispatchIncome, '外矿已运回 ' + outerGold + ' 金');
            this.els.dispatchIncome.hidden = !(outerGold > 0);
        }
        // 仅镜像经济账本与存活工人，不能在UI中补钱、推进岗位状态或伪造交货。
        const d = this.el.dataset;
        d.economyGoldDeposited = String(deliveredGold);
        d.economyWoodDeposited = String(deliveredWood);
        d.economyStoneDeposited = String(deliveredStone);
        d.economyFoodDeposited = String(deliveredFood);
        d.economyGoldCarried = String(cargo.gold);
        d.economyWoodCarried = String(cargo.wood);
        d.economyStoneCarried = String(cargo.stone);
        d.economyFoodCarried = String(cargo.food);
        d.goldTrips = String(goldTrips);
        d.woodTrips = String(woodTrips);
        d.stoneTrips = String(stoneTrips);
        d.foodTrips = String(foodTrips);
        d.spentStone = String(economy ? number(economy.spentStone) : 0);
        d.spentFood = String(economy ? number(economy.spentFood) : 0);
        d.dispatchStoneWorkers = String(dispatch ? dispatch.stone || 0 : 0);
        d.dispatchFoodWorkers = String(dispatch ? dispatch.food || 0 : 0);
        d.workerStonePhase = String((workers.find(unit => unit.workKind === 'stone') || {}).state || '');
        d.workerFoodPhase = String((workers.find(unit => unit.workKind === 'food') || {}).state || '');
        d.rockStoneRemaining = String((world.rocks || []).reduce((sum, rock) => sum + Math.max(0, number(rock.stoneRemaining)), 0));
        const farmRef = (world.structures || []).find(item => item.kind === 'farm');
        d.farmFoodRemaining = farmRef ? String(Math.round(number(farmRef.foodRemaining))) : '';
        d.stoneBalanceError = economy ? String(number(world.resources && world.resources.stone) - number(economy.initialStone) - deliveredStone - number(economy.bonusStone) - number(economy.treasureStone) + number(economy.spentStone) - number(world.stats && world.stats.refunded && world.stats.refunded.stone)) : '';
        d.foodBalanceError = economy ? String(number(world.resources && world.resources.food) - number(economy.initialFood) - deliveredFood - number(economy.bonusFood) + number(economy.spentFood) - number(world.stats && world.stats.refunded && world.stats.refunded.food)) : '';
        d.dispatchWoodWorkers = String(dispatch ? dispatch.wood : 0);
        d.dispatchHomeWorkers = String(dispatch ? dispatch.home : 0);
        d.dispatchOuterWorkers = String(dispatch ? dispatch.outer : 0);
        d.dispatchIdleWorkers = String(dispatch ? dispatch.idle : 0);
        d.dispatchTarget = String(dispatch ? dispatch.target : 0);
        d.dispatchNote = dispatch ? dispatch.note || '' : '';
        d.outerMineOwned = String(Boolean(dispatch && dispatch.outerOwned));
        d.outerMineSafe = String(Boolean(dispatch && dispatch.outerSafe));
        d.deliveredOuterGold = String(economy ? number(economy.deliveredOuterGold) : 0);
        d.depositCount = String(goldTrips + woodTrips);
        d.economyGoldLost = String(economy ? number(economy.lostGold) : 0);
        d.economyWoodLost = String(economy ? number(economy.lostWood) : 0);
        d.workerLosses = String(economy ? number(economy.workerLosses) : 0);
        d.blockedTrips = String(economy ? number(economy.blockedTrips) : 0);
        d.blockedSourceCount = String(dispatch && dispatch.blockedSources ? Object.keys(dispatch.blockedSources).filter(id => dispatch.blockedSources[id] > (world.elapsed || 0)).length : 0);
        d.goldBalanceError = economy ? String(number(world.resources && world.resources.gold) - number(economy.initialGold) - deliveredGold - number(economy.bonusGold) - number(economy.treasureGold) + number(economy.spentGold) - number(world.stats && world.stats.refunded && world.stats.refunded.gold)) : '';
        d.woodBalanceError = economy ? String(number(world.resources && world.resources.wood) - number(economy.initialWood) - deliveredWood - number(economy.bonusWood) + number(economy.spentWood) - number(world.stats && world.stats.refunded && world.stats.refunded.wood)) : '';
        const goldWorker = workers.find(unit => unit.workKind === 'gold');
        const woodWorker = workers.find(unit => unit.workKind === 'wood');
        const mines = (world.structures || []).filter(item => item.kind === 'mine' || item.kind === 'homeMine');
        const homeMine = mines.find(item => item.kind === 'homeMine');
        const boundMiners = workers.map(unit => ({ unit, mine: mines.find(item => item.id === unit.mineId) }));
        d.homeMineTeam = homeMine ? homeMine.team : '';
        d.homeMineX = homeMine ? String(homeMine.x) : '';
        d.homeMineY = homeMine ? String(homeMine.y) : '';
        d.homeGoldWorkers = String(boundMiners.filter(item => item.mine && item.mine.kind === 'homeMine').length);
        d.externalGoldWorkers = String(boundMiners.filter(item => item.mine && item.mine.kind === 'mine').length);
        d.neutralGoldWorkers = String(boundMiners.filter(item => item.mine && item.mine.team !== 'player' && (item.unit.state === 'toGold' || item.unit.state === 'gatherGold')).length);
        d.goldWorkerMineId = goldWorker && goldWorker.mineId != null ? String(goldWorker.mineId) : '';
        // UI仅记住这个工人最近观察到的树引用，后续仍读取真实剩余木材，不推进采集状态。
        const workerTree = woodWorker && ((world.trees || []).find(item => item.id === woodWorker.treeId) || this.observedWorkerTrees.get(woodWorker));
        if (workerTree) this.observedWorkerTrees.set(woodWorker, workerTree);
        d.workerTreeId = workerTree ? String(workerTree.id) : '';
        d.workerTreeRemaining = workerTree ? String(number(workerTree.woodRemaining)) : '';
        d.workerTreeInitial = workerTree ? String(number(workerTree.initialWood)) : '';
        d.goldWorkerPhase = goldWorker ? goldWorker.state || '' : '';
        d.goldWorkerCarry = String(goldWorker ? number(goldWorker.carry) : 0);
        d.goldWorkerX = goldWorker ? String(goldWorker.x) : '';
        d.goldWorkerY = goldWorker ? String(goldWorker.y) : '';
        d.woodWorkerPhase = woodWorker ? woodWorker.state || '' : '';
        d.woodWorkerCarry = String(woodWorker ? number(woodWorker.carry) : 0);
        d.workerUnloading = String(workers.filter(unit => unit.state === 'unload').length);
    }
    // 发展页读数：战役与随机战场共用同一套字段（world.develop）；随机战场没有城主 AI，台账用发展队列自己填。
    renderDevelop(world) {
        const dev = world.develop;
        if (!dev) return;
        const set = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };
        const random = world.mode === 'random';
        const plan = DEVELOP_PLANS.find(item => item.id === dev.plan);
        const projects = dev.projects || [];
        const doing = projects.length
            ? '正在做 ' + projects.map(item => item.name + '（还 ' + Math.max(1, Math.ceil(item.remaining)) + ' 秒）').join('、') + (projects.length > 1 ? '（' + projects.length + ' 件并行）' : '')
            : dev.note;
        if (this.els.develop) {
            if (random) {
                // 随机战场没有主城等级与兵种升级：只报纲领、已完成、在建与下一个。
                set(this.els.develop, '发展：纲领 ' + (plan ? plan.name : dev.plan) + ' · 已完成 ' + ((dev.done || []).length) + ' 项 · ' + doing
                    + (dev.nextName ? ' · 下一个 ' + dev.nextName : ''));
            } else {
                // R4 余项：兵种升级Ⅰ 的状态直接写进「发展」行：没升时写主城几级开启，升完写真实加成。
                const upgDone = Number(dev.unitUpgrade || 0) > 0;
                const upgHealthPct = Math.round(((world.bonus && world.bonus.unitHealthMul) || 0) * 100);
                const upgText = upgDone
                    ? UNIT_UPGRADE_RULES.name + ' 已完成（部队生命 +' + upgHealthPct + '%）'
                    : (Number(dev.keepLevel || 1) < UNIT_UPGRADE_RULES.minKeepLevel
                        ? UNIT_UPGRADE_RULES.name + ' 主城 ' + UNIT_UPGRADE_RULES.minKeepLevel + ' 级后开启'
                        : UNIT_UPGRADE_RULES.name + ' 等精修位');
                set(this.els.develop, '发展：主城 ' + dev.keepLevel + ' 级 · 编制 ' + world.cap + ' 名 · 纲领 ' + (plan ? plan.name : dev.plan) + ' · 已完成 ' + ((dev.done || []).length) + ' 项 · ' + doing + ' · ' + upgText);
            }
        }
        if (this.planButtons) {
            for (let i = 0; i < this.planButtons.length; i++) {
                const button = this.planButtons[i];
                const active = button.dataset.plan === dev.plan;
                button.classList.toggle('is-active', active);
                button.setAttribute('aria-pressed', String(active));
            }
        }
        // 建造位：主城营建与工匠区各写正在做什么或空闲；还没开的写主城几级开；退单也写在这里。
        if (this.els.lanes) {
            const lanes = dev.lanes || [];
            const locked = dev.lanesLocked || [];
            const parts = lanes.map(lane => {
                const item = projects.find(entry => (entry.lane || 'keep-0') === lane.key);
                return lane.name + ' ' + (item ? item.name + '（还 ' + Math.max(1, Math.ceil(item.remaining)) + ' 秒）' : '空闲');
            });
            locked.forEach(text => { if (parts.indexOf(text) === -1) parts.push(text); });
            if (dev.paused && projects.length) parts.push('王城遇袭，工程暂停，进度保留');
            else if (dev.lastPause && dev.lastPause.seconds) parts.push('上次遇袭暂停 ' + dev.lastPause.seconds + ' 秒，' + dev.lastPause.name + ' 进度保留');
            const stats = world.stats || {};
            const refund = stats.refunded || {};
            const back = [['gold', '金'], ['wood', '木'], ['stone', '石'], ['food', '粮']]
                .filter(pair => refund[pair[0]]).map(pair => refund[pair[0]] + ' ' + pair[1]).join(' ');
            if (stats.cancelled) parts.push('已退单 ' + stats.cancelled + ' 件' + (back ? '（退回 ' + back + '）' : ''));
            if (parts.length) { this.els.lanes.hidden = false; set(this.els.lanes, '建造位：' + parts.join(' · ')); }
            else { this.els.lanes.hidden = true; }
        }
        // 分基地：只报城主的真实判断——占没占矿点、扩建还差多少、多久开工、多久回本。
        const subInfo = world.subbaseInfo;
        if (this.els.subbase) {
            if (subInfo && subInfo.text) { this.els.subbase.hidden = false; set(this.els.subbase, subInfo.text); }
            else { this.els.subbase.hidden = true; }
        }
        // 随机战场没有城主 AI：台账用发展队列与最近战报自己填，不写空话。
        if (!world.ai) {
            set(this.els.action, projects.length ? projects.map(item => item.name).join('、') : '—');
            set(this.els.blocker, dev.note || '—');
            set(this.els.eta, projects.length ? Math.max(1, Math.ceil(Math.min.apply(null, projects.map(item => item.remaining)))) + ' 秒' : '—');
            set(this.els.next, dev.nextName || '—');
            const logs = world.log || [];
            const last = logs[logs.length - 1];
            set(this.els.recent, last ? last.t + ' 秒 · ' + last.text : '—');
        }
    }
    renderCommands(world, state) {
        const targets = getCampaignTargets(world);
        // 开局会原地替换store内容；objective引用比store引用或关卡号更能识别同关重开。
        if (this.commandObjective !== world.objective) {
            this.commandObjective = world.objective;
            this.selectedCommandTarget = defaultCampaignCommandTarget(world);
            this.commandTargetManual = false;
        }
        // 自动默认只用于尚未手动选择的点位，不覆盖玩家明确选中的主寨/矿点。
        const assist = getFollowAttackTarget(world);
        const current = targets.find(item => item.id === this.selectedCommandTarget);
        if (!this.commandTargetManual && state === 'playing' && !world.outcome) {
            if (world.objective.type === 'destroy' && assist) this.selectedCommandTarget = assist.kind;
            else if (!current || !current.alive) this.selectedCommandTarget = defaultCampaignCommandTarget(world);
        }
        const names = { keep: '王城', mine: '银脉矿点', outpost: '敌军前哨', nest: '敌方主寨' };
        if (!Object.prototype.hasOwnProperty.call(names, this.selectedCommandTarget)) this.selectedCommandTarget = 'keep';
        const select = this.els.commandTarget;
        // 随机对战用同一只下拉装随机战场的建筑；回到战役时先把四个固定点位恢复回来。
        if (Array.prototype.map.call(select.options, option => option.value).join(',') !== 'keep,mine,outpost,nest') {
            select.innerHTML = '<option value="keep">王城</option><option value="mine">银脉矿点</option><option value="outpost">敌军前哨</option><option value="nest">敌方主寨</option>';
        }
        Array.from(select.options).forEach(option => {
            const target = targets.find(item => item.id === option.value);
            const status = !target ? '（不可用）' : !target.visible ? '（未侦察）' : !target.alive ? '（已摧毁）' : '';
            const text = (target ? target.name : names[option.value]) + status;
            if (option.textContent !== text) option.textContent = text;
        });
        if (select.value !== this.selectedCommandTarget) select.value = this.selectedCommandTarget;
        const selected = targets.find(item => item.id === this.selectedCommandTarget);
        const playing = state === 'playing' && !world.outcome;
        const attack = canCampaignCommand(world, 'attack', this.selectedCommandTarget);
        const defend = canCampaignCommand(world, 'defend', this.selectedCommandTarget);
        const buttons = {
            follow: this.els.commandFollow, attack: this.els.commandAttack,
            defend: this.els.commandDefend, regroup: this.els.commandRegroup,
        };
        const command = world.command;
        const inactiveReason = world.outcome ? '战役已结束，不能继续发令。' : '继续战役后才能发令。';
        Object.keys(buttons).forEach(type => {
            const button = buttons[type];
            const result = type === 'attack' ? attack : type === 'defend' ? defend : null;
            const reason = !playing ? inactiveReason : result && !result.ok ? result.message : '';
            button.disabled = !playing || Boolean(result && !result.ok);
            button.title = reason || '';
            const active = Boolean(command && command.type === type);
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        select.disabled = !playing;
        const attackLabel = !selected ? '选择进攻目标' : !selected.alive ? selected.name + '已摧毁' : selected.id === 'mine' ? (selected.team === 'player' ? '增援矿点' : '占领矿点') : selected.id === 'keep' ? '王城不可进攻' : '进攻' + selected.name;
        if (this.els.commandAttack.textContent !== attackLabel) this.els.commandAttack.textContent = attackLabel;
        const assistName = assist ? targets.find(item => item.id === assist.kind) : null;
        const label = '当前命令：' + (command ? command.label : '—') + (assistName ? ' · 协攻' + assistName.name : '');
        if (this.els.commandState.textContent !== label) this.els.commandState.textContent = label;
        const hints = ['进攻只打按钮所示目标；跟随会先清敌兵，再协攻英雄附近已发现的敌建筑，离开接敌范围就收队。'];
        if (!world.allies.some(unit => unit.alive && unit.role === 'mobile' && unit.hp > 0)) hints.push('暂无机动兵：请调低守备额度或等待补兵，工人不参战。');
        if (!playing) hints.push(inactiveReason);
        else {
            if (!attack.ok && attack.message) hints.push('进攻：' + attack.message);
            if (!defend.ok && defend.message) hints.push('驻守：' + defend.message);
        }
        const hint = hints.join(' ');
        if (this.els.commandHint.textContent !== hint) this.els.commandHint.textContent = hint;
        return selected;
    }
    // 兵种配比弹窗：原来压在「部队」抽屉里的配比表，改成点左上角「兵种」才展开的浮层。
    toggleMixModal(force) {
        const modal = this.els.mixModal;
        if (!modal) return;
        const next = typeof force === 'boolean' ? force : modal.hidden;
        modal.hidden = !next;
        if (this.els.mixOpen) {
            this.els.mixOpen.classList.toggle('is-active', next);
            this.els.mixOpen.setAttribute('aria-expanded', String(next));
        }
    }
    // 左上角兵力条与两个常用命令：读的是同一份守备额度与当前命令，只是常驻在战场上。
    renderVitals(world, guardCount, mobileCount) {
        const quotas = world.quotas || {};
        const cap = Number.isFinite(world.cap) && world.cap > 0 ? world.cap : 12;
        if (this.els.forceSlider) {
            this.els.forceSlider.max = String(cap);
            const guardQuota = Number.isFinite(quotas.guard) ? quotas.guard : 0;
            if (document.activeElement !== this.els.forceSlider) this.els.forceSlider.value = String(guardQuota);
        }
        if (this.els.forceCount) putText(this.els.forceCount, guardCount + '/' + mobileCount);
        const command = world.command;
        [['follow', this.els.followBtn], ['regroup', this.els.regroupBtn]].forEach(pair => {
            const button = pair[1];
            if (!button) return;
            const active = Boolean(command && command.type === pair[0]);
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-pressed', String(active));
            button.disabled = Boolean(world.outcome);
        });
    }
    // 底部装备栏：三个栏位直接显示当前英雄身上的装备，空栏位禁用丢弃。
    renderGear(world) {
        const box = this.els.gear;
        if (!box) return;
        const roster = world.roster;
        const entry = roster && roster.entries ? roster.entries[roster.active] : null;
        box.hidden = !entry;
        if (!entry) return;
        ['weapon', 'armor', 'trinket'].forEach(slot => {
            const item = entry.equipment ? entry.equipment[slot] : null;
            const definition = item ? gearDefinition(item.definition) : null;
            const label = this.els.gearNames && this.els.gearNames[slot];
            if (label) putText(label, definition ? definition.name : '空');
            const button = (this.els.gearDrops || []).find(btn => btn.dataset.gearDrop === slot);
            if (!button) return;
            const price = item ? gearSellPrice(item, world.bonus || {}) : 0;
            button.disabled = !item || Boolean(world.outcome);
            putText(button, item ? '丢弃+' + price : '丢弃');
            const tip = item ? '丢掉这件装备，换回 ' + price + ' 金币' : '这个栏位空着';
            if (button.title !== tip) button.title = tip;
        });
    }
    // 点位浮动菜单：英雄靠近矿点／林场／关隘时才出现，按钮只做这一个点位能做的事。
    togglePointMenu() {
        // 只有站在已占领点位旁时，交互按钮才能开合这个操作面板。
        if (this.pointInteractable) this.pointMenuOpen = !this.pointMenuOpen;
    }
    renderPointMenu(world, state) {
        const box = this.els.pointMenu;
        if (!box) return;
        const playing = state === 'playing' && !world.outcome;
        const hero = world.hero;
        const reset = () => {
            this.pointInteractable = null;
            this.pointMenuOpen = false;
            this.pointTarget = null;
            this.pointKey = null;
            if (!box.hidden) box.hidden = true;
        };
        if (!hero || !playing) { reset(); return; }
        const points = (world.structures || []).filter(item => item && item.alive && ['mine', 'lumberCamp', 'pass'].indexOf(item.kind) !== -1);
        let nearest = null, gap = Infinity;
        points.forEach(item => {
            const d = Math.hypot(item.x - hero.x, item.y - hero.y);
            if (d < gap) { gap = d; nearest = item; }
        });
        if (!nearest || gap > 220) { reset(); return; }
        const owned = nearest.team === 'player';
        // 中立点位不弹操作菜单：英雄靠近或士兵在场即自动推进占领进度。
        if (!owned) { reset(); return; }
        const random = world.mode === 'random';
        const post = POINT_GUARD_RULES.posts.find(item => item.kind === nearest.kind) || null;
        const name = post ? (post.short || post.name) : nearest.kind === 'mine' ? '矿点' : '点位';
        this.pointInteractable = nearest;
        // 切到另一个已占领点位时，先收起面板，等交互按钮再开。
        if (this.pointTarget && this.pointTarget.id !== nearest.id) this.pointMenuOpen = false;
        // 随机战场的分点箭塔：未修 / 施工中 / 已建三种状态直接决定按钮文案，所以进缓存键。
        let pointTower = '';
        let pointTowerLeft = 0;
        if (random && owned) {
            if ((world.structures || []).some(item => item.alive && item.kind === 'pointTower' && item.postId === nearest.id)) pointTower = 'built';
            else {
                const job = (world.builds || []).find(item => item.kind === 'pointTower' && item.pointId === nearest.id);
                if (job) { pointTower = 'building'; pointTowerLeft = Math.max(0, Math.ceil(job.remaining)); }
            }
        }
        const key = world.mode + ':' + nearest.kind + ':' + (owned ? 'own' : 'neutral')
            + (pointTower ? ':' + pointTower + (pointTower === 'building' ? pointTowerLeft : '') : '');
        if (this.pointKey !== key) {
            this.pointKey = key;
            const troop = post ? (UNIT_TYPES[post.localTroop] || {}) : {};
            const actions = [];
            if (post && owned) {
                // 驻守兵力分配：这个点最多驻 5 名，按 ＋/− 逐名分配；有驻军时才多出「回归机动部队」。
                actions.push('<span class="cc-point-garrison">'
                    + '<button class="cc-point-step" type="button" data-point-action="garrison-step" data-point-step="-1" data-point-kind="' + nearest.kind + '" aria-label="减少驻守">−</button>'
                    + '<span class="cc-point-garrison-text" data-point-garrison-text>驻守 0/5</span>'
                    + '<button class="cc-point-step" type="button" data-point-action="garrison-step" data-point-step="1" data-point-kind="' + nearest.kind + '" aria-label="增加驻守">＋</button>'
                    + '<button class="cc-point-btn cc-point-recall" type="button" data-point-action="garrison-recall" data-point-kind="' + nearest.kind + '" data-point-recall disabled>回归机动部队</button>'
                    + '</span>');
                // 本地招兵由战役城主排程，随机战场不做；分点工事随机战场只搬箭塔这一种。
                if (!random) {
                    actions.push('<button class="cc-point-btn" type="button" data-point-action="recruit" data-point-kind="' + nearest.kind + '">本地招兵（' + (troop.name || '兵') + '）</button>');
                    actions.push('<button class="cc-point-btn" type="button" data-point-action="build" data-point-kind="' + nearest.kind + '" data-point-choice="tower">箭塔</button>');
                    actions.push('<button class="cc-point-btn" type="button" data-point-action="build" data-point-kind="' + nearest.kind + '" data-point-choice="barracks">兵营</button>');
                    actions.push('<button class="cc-point-btn" type="button" data-point-action="build" data-point-kind="' + nearest.kind + '" data-point-choice="barricade">拒马</button>');
                }
                // 随机战场的分点箭塔：未修就能开工，施工中报剩余秒数，建好了置灰；成本沿用战役那份箭塔工事。
                if (random) {
                    const choice = pointBuildChoice('tower');
                    const cost = choice ? choice.cost : { gold: 25, wood: 60, stone: 25 };
                    const label = pointTower === 'built' ? '箭塔已建'
                        : pointTower === 'building' ? '箭塔施工中 ' + pointTowerLeft + ' 秒'
                        : '修箭塔（金 ' + (cost.gold || 0) + ' 木 ' + (cost.wood || 0) + (cost.stone ? ' 石 ' + cost.stone : '') + '）';
                    actions.push('<button class="cc-point-btn" type="button" data-point-action="point-tower" data-point-id="' + nearest.id + '"'
                        + (pointTower ? ' disabled' : '') + '>' + label + '</button>');
                }
            }
            // 只有已占领矿点可增援；中立点位不显示占领按钮，靠近即自动占领。
            if (owned && nearest.kind === 'mine') {
                actions.push('<button class="cc-point-btn" type="button" data-point-action="attack" data-point-kind="' + nearest.kind + '">增援' + name + '</button>');
            }
            if (this.els.pointActions) this.els.pointActions.innerHTML = actions.join('');
            this.pointLive = null;
        }
        const capturePercent = Math.round(Math.max(0, Math.min(1, Number(nearest.capture) || 0)) * 100);
        if (this.els.pointTitle) putText(this.els.pointTitle, name + ' · 已占领' + (random && capturePercent > 0 ? ' · 占领 ' + capturePercent + '%' : ''));
        if (post && owned) {
            const live = this.pointLive || (this.pointLive = {
                text: box.querySelector('[data-point-garrison-text]'),
                recall: box.querySelector('[data-point-recall]'),
            });
            const quota = Math.max(0, Math.round(Number(world.quotas && world.quotas[post.kind]) || 0));
            const limit = pointGuardLimit(world, post.kind);
            const actual = (world.allies || []).filter(unit => unit.alive && unit.kind !== 'worker' && unit.role === post.role).length;
            if (live.text) putText(live.text, '驻守 ' + actual + '/' + limit + (quota > actual ? '(+' + (quota - actual) + ')' : ''));
            // 回归按钮常显、位置大小固定；这个点没有驻守兵时置灰不可点。
            if (live.recall) {
                const none = !(quota > 0 || actual > 0);
                if (live.recall.disabled !== none) live.recall.disabled = none;
                const tip = none ? '这个点位没有驻守兵' : '把这 ' + Math.max(actual, 0) + ' 名驻守放回机动部队';
                if (live.recall.title !== tip) live.recall.title = tip;
            }
        }
        box.hidden = !this.pointMenuOpen;
        this.pointTarget = nearest;
        this.positionPointMenu();
    }
    // 浮动菜单跟着镜头：世界坐标按当前镜头换算成屏幕坐标，贴在点位上方。
    positionPointMenu() {
        const box = this.els.pointMenu, target = this.pointTarget;
        if (!box || box.hidden || !target || !this.camera) return;
        const canvas = this.canvasEl || (this.canvasEl = document.querySelector('#iron-crown-world canvas'));
        const rect = canvas && canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
        const c = this.camera.snapshot();
        const w = rect ? rect.width : window.innerWidth;
        const h = rect ? rect.height : window.innerHeight;
        const left = (rect ? rect.left : 0) + w / 2 + (target.x - c.x) * c.scale;
        const top = (rect ? rect.top : 0) + h / 2 + (target.y - c.y) * c.scale;
        box.style.left = Math.round(left) + 'px';
        box.style.top = Math.round(top - 24) + 'px';
    }
    showResult(report) {
        if (!this.el || !this.els) return;
        this.progress = this.app.progress || getSharedProgress();
        this.selectedLevel = Math.max(1, Math.min(LEVELS.length, Number(this.selectedLevel) || 1));
        this.renderHall();
        this.els.result.hidden = false;
        document.documentElement.classList.add('ic-result-open');
        this.els.resultTitle.textContent = report.result === 'victory' ? '战役胜利' : '战役失败';
        this.els.resultCause.textContent = report.cause;
        const world = this.app.store.get();
        const currentLevel = Number(world.levelId || this.selectedLevel || 1);
        const nextOpen = currentLevel < LEVELS.length && levelUnlocked(this.progress, currentLevel + 1);
        const rows = [
            `用时 ${report.seconds} 秒 · 击杀 ${report.kills} · 训练 ${report.trained} 名`,
            `王城剩余 ${report.keepRate}% · 阵亡 ${report.lost} 名 · 改指标 ${report.quotaChanges} 次`,
            `国王令 ${report.orders} 次 · 指挥 ${world.stats.commandChanges || 0} 次 · 卡点 ${report.blocked} 次 · 获得战勋 ${report.medals}`,
            `进度：已解锁 ${this.progress.unlocked} 关 · 已通关 ${this.progress.cleared.length} 关`,
        ].map(text => `<li>${text}</li>`);
        this.els.resultList.innerHTML = rows.join('');
        // 日报不猜因果：本局真实事件进战报分页，一屏三条翻页看全，不再滚动。
        this.els.resultLedger.innerHTML = (report.ledger || []).map(item => `<p class="cc-ledger-row"><b>${item.t} 秒</b><span>${item.text}</span></p>`).join('') || '<p class="cc-hint">本局没有额外记录。</p>';
        if (this.pagers && this.pagers.result) this.pagers.result.refresh();
        const nextButton = this.el.querySelector('#campaign-result-next');
        nextButton.disabled = !nextOpen;
        nextButton.textContent = nextOpen ? '回大厅选下一关' : currentLevel >= LEVELS.length ? '已是最后一关' : '先完成本关';
    }
    hideResult() {
        if (this.els && this.els.result) this.els.result.hidden = true;
        document.documentElement.classList.remove('ic-result-open');
    }
    updateFrame() {
        this.renderHud();
        // 浮动点位菜单跟着镜头走，每帧按当前镜头重算位置。
        this.positionPointMenu();
    }
}
