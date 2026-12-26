/**
 * 暗黑回响 · DOM 界面
 * 菜单、HUD、单格背包、角色、营地、秘法熔炉、死亡结算。
 */

import { CLASSES, getClass } from './data/classes.js';
import { DEFAULT_BRANCH_ID, getBranchDef, skillAimable, skillBranches, skillHasBranches } from './skillBranches.js';
import { platformKicker, platformName, isLeyuanChannel } from './platformLabels.js';
import {
    EQUIP_SLOTS, PERCENT_STATS, RARITIES, SLOT_LABELS, SLOT_ICONS, STAT_NAMES, formatStat, clamp,
} from './data/core.js';
import { BASE_BY_KEY, GEM_BY_KEY, GEM_TIER_NAMES, RUNES, RUNE_BY_KEY, RUNE_INDEX, UNIQUES, SETS, SET_BY_KEY } from './data/items.js';
import {
    activeSetBonuses, bearSlotForItem, countSetPieces, currentAura, deriveStats, effectiveSkillRank, expToNext, setSummary,
    stashCapacity, STASH_SIZE, itemCodexMods, itemCodexTotal, setAwakeNeed, SET_AWAKE_MAX_TIER,
} from './player.js';
import { BOSS_SPECIAL_DROPS } from './data/bossLoot.js';
import {
    canEquip, canRepairItem, diffItemStats, durabilityStatus, isItemBroken, itemRarityColor, itemStats,
    repairCost, sellPrice, canRerollAffixes, affixRerollCost,
} from './itemFactory.js';
import { getItemEffect } from './itemEffects.js';
import { formatDeathDuration, describeDeathCause } from './worldUtils.js';
import { materialUnit, resolveCubeItems, stackEntries } from './stackInventory.js';
import {
    hasWorldstoneInvestment, worldstoneCycleCount, worldstoneSkillBonus, worldstoneStatSuffix, WORLDSTONE_KEY,
} from './worldstone.js';
import { isProductAvailable, TEST_EMBER_PRODUCT_CODE, walletAmount, walletEntitlement } from './payments.js';
import {
    CRAFT_SLOTS, PAID_SERVICE, basesForSlot, eligibleSocketItems, fixedRuneByCode,
    isPaidServiceCode, lowRuneOptions,
} from './paidServices.js';
import {
    affixBadgeKeys, artUrl, heroAvatarKey, heroPortraitKey, itemArtKey,
    passiveBadgeKey, preloadArt, qualityFrameKey, skillIconKey,
} from './artAssets.js';
import { describeSkillDetail, describeSkillText } from './skillDetail.js';
import {
    SUB_ATTR_RESPEC_CODE, SUB_ATTR_RESPEC_FALLBACK_COST, SUB_ATTRIBUTES, SUB_ATTRIBUTE_GROUPS,
    allocatedSubAttrPoints, availableSubAttrPoints, subAttrEffectText, subAttrStartLevel, totalSubAttrPoints,
} from './subAttributes.js';
import { sharedStashCapacity } from './sharedStash.js';
import { FLOATING_CATEGORIES } from './floatingCategories.js';
import { SELL_RARITY_GROUPS, sanitizeSellSettings } from './sellFilter.js';
import { installStyles } from './styles.js';
import { TILE } from './dungeon.js';
import { floorQuestSnapshot, findMainTarget } from './quests.js';
import { chapterForDepth } from './data/quests.js';
import { bossSpecialDropForDepth } from './data/bossLoot.js';
import {
    chapterTimeline, sealSlots, recommendNext, deathAdvice, pendingEntryLabel,
} from './guidance.js';
import { RADAR_RANGE, RADAR_SIZE, projectRadar } from './radar.js';
import { TUNING } from '../config/tuning.js';
import { blessingConfig, blessingSnapshot } from './blessings.js';
import { emberModsText, emberProgress } from './ember.js';
import { WEEKLY_GOALS, weeklyRemainingMs, weeklyTheme } from './weeklyRift.js';
import { isChallengeDepth } from './challengeAffixes.js';
import {
    ECHO_COSMETICS, ECHO_RULES, ECHO_TYPES, echoFrameClass, echoSummary, echoTitle,
} from './echoHandbook.js';
import {
    CHALLENGE_BOARDS, formatBoardScore, formatClearTime, localChallengeRecords,
} from './challengeBoards.js';

const KIND_LABELS = {
    weapon: '武器', armor: '胸甲', helm: '头盔', shield: '盾牌', gloves: '手套',
    boots: '靴子', belt: '腰带', amulet: '项链', ring: '戒指', rune: '符文', gem: '宝石',
};
const WEAPON_LABELS = { staff: '法杖', sword: '剑', axe: '斧', mace: '钉锤', polearm: '长柄' };
const SLOT_ORDER = ['helm', 'amulet', 'armor', 'weapon', 'shield', 'gloves', 'belt', 'boots', 'ring1', 'ring2'];
const OBJECT_MARKER_LABELS = {
    brazier: '引路火盆', root: '腐化根须', soul_lamp: '魂灯',
    seal_anchor: '烬印锚点', rift_spire: '裂隙尖塔',
    echo_fragment: '回响残片', side_object: '支线目标',
};
const OBJECT_MARKER_GLYPHS = { ritual: '◆', boss: '☠', final: '✦', side: '!' };
const OBJECT_MARKER_COLORS = { ritual: '#f2d45c', boss: '#ff6a55', final: '#83c7bb', side: '#8adfa5' };

function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
}

/** 把技能明细行渲染成「标签—数值」网格；加成倍率行单独高亮。 */
function skillDetailHTML(rows) {
    if (!rows || !rows.length) return '';
    const items = rows.map((r) => {
        const bonus = /^\+|\×|上限|归零/.test(r.value);
        return `<div class="de-skill-detail__item${bonus ? ' is-bonus' : ''}"><span class="de-skill-detail__k">${esc(r.label)}</span><span class="de-skill-detail__v">${esc(r.value)}</span></div>`;
    }).join('');
    return `<div class="de-skill-detail">${items}</div>`;
}

function formatShortTime(ts) {
    const date = new Date(Number(ts) || 0);
    if (!Number.isFinite(date.getTime())) return '';
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function romanRank(n) {
    const rank = clamp(Math.round(Number(n) || 1), 1, 5);
    return ['I', 'II', 'III', 'IV', 'V'][rank - 1] || String(rank);
}

function glyph(item) {
    if (!item) return '';
    if (item.kind === 'weapon') return { staff: '杖', sword: '剑', axe: '斧', mace: '锤', polearm: '戟' }[item.weaponType] || '刃';
    if (item.kind === 'shard') return '石';
    if (item.kind === 'rune') return '文';
    if (item.kind === 'gem') return '晶';
    return { armor: '甲', helm: '盔', shield: '盾', gloves: '手', boots: '靴', belt: '带', amulet: '符', ring: '戒' }[item.kind] || '物';
}

function itemArtHTML(item, extraClass = '') {
    if (!item) return '';
    const url = artUrl(itemArtKey(item));
    const frame = artUrl(qualityFrameKey(item));
    const style = frame ? ` style="background-image:url('${frame}')"` : '';
    const fallback = url ? '' : `<span class="de-item-art__glyph" style="color:${itemRarityColor(item)}">${glyph(item)}</span>`;
    return `<span class="de-item-art ${extraClass}"${style}>${url ? `<img class="de-item-art__img" src="${url}" alt="" draggable="false">` : fallback}</span>`;
}

function skillArtHTML(classId, skill, size = 'normal') {
    const url = artUrl(skillIconKey(classId, skill.id));
    if (!url) return `<span class="de-skill-art__glyph">${esc(skill.icon)}</span>`;
    return `<img class="de-skill-art__img de-skill-art__img--${size}" src="${url}" alt="" draggable="false">`;
}

function portraitStyle(classId) {
    const url = artUrl(heroPortraitKey(classId));
    return url ? ` style="background-image:url('${url}')"` : '';
}

function avatarHTML(classId, cls, extraClass = '') {
    const url = artUrl(heroAvatarKey(classId));
    if (!url) return `<span class="${extraClass}" style="color:${cls.color}">${esc(cls.glyph)}</span>`;
    return `<img class="${extraClass}" src="${url}" alt="" draggable="false">`;
}

function passiveBadgeHTML(classId) {
    const url = passiveBadgeKey(classId) ? artUrl(passiveBadgeKey(classId)) : '';
    if (!url) return '<span class="de-passive-row__badge">✦</span>';
    return `<img class="de-passive-row__badge" src="${url}" alt="" draggable="false">`;
}

function kindLine(item) {
    if (!item) return '';
    if (item.kind === 'weapon') return `武器 · ${WEAPON_LABELS[item.weaponType] || '近战'} · 物等 ${item.ilvl}`;
    if (item.kind === 'shard') return '世界之石 · 堆叠材料';
    if (item.kind === 'rune') return `符文 · ${RUNE_BY_KEY[item.runeKey]?.name || ''}`;
    if (item.kind === 'gem') return `宝石 · ${GEM_TIER_NAMES[item.tier] || ''}`;
    const base = BASE_BY_KEY[item.baseKey];
    return `${KIND_LABELS[item.kind] || '装备'} · ${base?.name || ''} · 物等 ${item.ilvl}`;
}

function itemStatLines(item) {
    if (!item) return [];
    const lines = [];
    if (item.kind === 'rune') {
        const def = RUNE_BY_KEY[item.runeKey];
        if (def) for (const k of Object.keys(def.stat)) lines.push({ text: formatStat(k, def.stat[k]), cls: 'good' });
        return lines;
    }
    if (item.kind === 'gem') {
        const def = GEM_BY_KEY[item.gemKey];
        if (def) {
            const mods = def.tiers[clamp(item.tier, 0, 4)].mods;
            for (const k of Object.keys(mods)) lines.push({ text: formatStat(k, mods[k]), cls: 'good' });
        }
        return lines;
    }
    if (item.baseDamage) {
        lines.push({ text: `伤害 ${item.baseDamage[0]}-${item.baseDamage[1]}${worldstoneStatSuffix(item, 'damage')}`, cls: 'muted' });
    }
    if (item.baseDefense) lines.push({ text: `基础防御 ${item.baseDefense}${worldstoneStatSuffix(item, 'defense')}`, cls: 'muted' });
    if ((item.worldstoneTier || 0) > 0) lines.push({ text: `世界之石强化 +${item.worldstoneTier}`, cls: 'gold' });
    if (item.ethereal) lines.push({ text: '无形：基础伤害/防御提高，无法修理', cls: 'gold' });
    const dur = durabilityStatus(item);
    if (dur) {
        if (dur.broken) {
            lines.push({ text: `耐久 0/${dur.max} · 已损坏，装备属性失效${item.ethereal ? '（无法修理）' : ''}`, cls: 'bad' });
        } else {
            lines.push({
                text: `耐久 ${dur.current}/${dur.max}${dur.low ? ' · 即将损坏' : ''}${item.ethereal ? ' · 无法修理' : ''}`,
                cls: dur.low ? 'gold' : 'muted',
            });
        }
    }
    // 同一属性可能同时来自词缀、固定词条或套装；合并成一个总值，避免重复占行。
    const merged = new Map();
    const mergedOrder = [];
    const addMerged = (stat, value) => {
        if (!stat || typeof value !== 'number' || !isFinite(value)) return;
        if (!merged.has(stat)) mergedOrder.push(stat);
        merged.set(stat, (merged.get(stat) || 0) + value);
    };
    for (const a of item.affixes || []) addMerged(a.stat, a.value);
    for (const m of item.mods || []) addMerged(m.stat, m.value);
    for (const stat of mergedOrder) {
        const total = merged.get(stat);
        if (!total) continue;
        lines.push({ text: formatStat(stat, total), cls: 'good' });
    }
    for (const s of item.sockets || []) {
        if (!s) continue;
        if (s.kind === 'rune') {
            const def = RUNE_BY_KEY[s.key];
            if (def) for (const k of Object.keys(def.stat)) lines.push({ text: `〔${s.name}〕${formatStat(k, def.stat[k])}`, cls: 'gold' });
        } else {
            const def = GEM_BY_KEY[s.key];
            if (def) {
                const tier = GEM_TIER_NAMES.findIndex((n) => s.name.startsWith(n));
                const mods = def.tiers[clamp(tier, 0, 4)].mods;
                for (const k of Object.keys(mods)) lines.push({ text: `〔${s.name}〕${formatStat(k, mods[k])}`, cls: 'gold' });
            }
        }
    }
    for (const m of item.runeword?.mods || []) lines.push({ text: `符文之语：${formatStat(m.stat, m.value)}`, cls: 'gold' });
    return lines;
}

/** 镶嵌材料按钮上的短效果文案；与装备详情共用同一份属性格式化。 */
function socketableEffectText(item) {
    return itemStatLines(item).map((line) => line.text).join(' · ');
}

function itemSummary(item) {
    const s = itemStats(item);
    const out = {
        damage: item.baseDamage ? (item.baseDamage[0] + item.baseDamage[1]) / 2 : 0,
        defense: item.baseDefense || 0,
        life: s.life || 0,
        mana: s.mana || 0,
        allRes: s.allRes || 0,
        mf: s.magicFind || 0,
        ias: s.attackSpeed || 0,
        fcr: s.castSpeed || 0,
        skills: (s.allSkills || 0) + (s.classSkills || 0),
        block: s.blockChance || 0,
        reveal: Math.min(2, (s.revealBonus || 0) + (s.lightRadius ? 2 : 0)),
    };
    if (s.enhancedDamage) out.damage *= 1 + s.enhancedDamage / 100;
    if (s.enhancedDefense) out.defense *= 1 + s.enhancedDefense / 100;
    return out;
}

/** 面板展示用有效技能等级：未学习的技能仍显示 0，不会被装备加成直接解锁。 */
export function skillShownRank(profile, skill, stats) {
    const base = profile.skills?.[skill.id] || 0;
    return base > 0 ? effectiveSkillRank(profile, stats || {}, skill.id) : 0;
}

function compareLine(label, a, b, suffix = '') {
    const d = a - b;
    if (Math.abs(d) < 0.6) return '';
    const cls = d > 0 ? 'good' : 'bad';
    return `<div class="de-item-line de-item-line--${cls}">${label} ${d > 0 ? '+' : ''}${Math.round(d * 10) / 10}${suffix}</div>`;
}

export class GameUI {
    constructor({ root, events, store, state, input, audio = null, projectScreen = null, frame = null, world = null }) {
        this.root = root;
        this.worldSystem = world;
        this.events = events;
        this.store = store;
        this.state = state;
        this.input = input;
        this.audio = audio;
        this.projectScreen = typeof projectScreen === 'function' ? projectScreen : null;
        this.frame = frame && typeof frame.add === 'function' ? frame : null;
        this.tickOff = null;
        this.tickFrame = 0;
        this.uiPress = null;
        this.uiPointerDown = (e) => this.onUiPointerDown(e);
        this.uiPointerUp = (e) => this.onUiPointerUp(e);
        this.uiPointerCancel = () => this.onUiPointerCancel();
        this.el = null;
        this.unsubs = [];
        this.timers = [];
        this.builtClass = null;
        this.local = {
            campTab: 'expedition',
            stashTab: 'general',
            attrPopOpen: false,
            sellPopOpen: false,
            selectedItemId: null,
            selectedSlot: null,
            socketTargetId: null,
            confirm: null,
            panelSig: '',
            scrollRestoreSeq: 0,
            menuSig: '',
            selectedSlot: 0,
            deathSig: '',
            lastPanel: null,
            menuStructureBuilt: false,
            paidService: {
                lowRuneCode: 'rune_fixed_01',
                craftSlot: 'weapon',
                craftBase: 'staff0',
            },
            emberTab: 'shop',
            claimFeedback: null,
            markerNodes: new Map(),
            markerSnapshot: null,
            lastRenderAt: 0,
            pendingRender: false,
            markerAt: 0,
            safeInsets: { left: 0, right: 0, top: 0, bottom: 0 },
            questCardCollapsed: false,
            questCardTouched: false,
            // 最近一次由 pointerup 直接分发 UI 动作的时间戳（全局，不随节点重建丢失）。
            lastUiPointerActionAt: 0,
        };
        this.refs = {};
    }

    mount() {
        installStyles();
        preloadArt(['hero_portrait_sorceress', 'hero_portrait_paladin', 'hero_portrait_berserker', 'hero_portrait_druid',
            'hero_avatar_sorceress', 'hero_avatar_paladin', 'hero_avatar_berserker', 'hero_avatar_druid',
            'ui_panel_bg', 'ui_button_primary', 'ui_button_secondary', 'ui_skill_slot', 'ui_inventory_cell',
            'ui_section_header', 'ui_currency_badge', 'ui_frame_sheet', 'key_icon_rune']);
        // 首屏由启动流程等待；其它美术只按界面需要加载，避免开场同时解码整库。
        this.root.style.position = 'relative';
        this.root.style.overflow = 'hidden';
        const artVars = {
            '--ui-button-primary': 'ui_button_primary',
            '--ui-button-secondary': 'ui_button_secondary',
            '--ui-tab-active': 'ui_tab_active',
            '--ui-tab-idle': 'ui_tab_idle',
            '--ui-skill-slot': 'ui_skill_slot',
            '--ui-inventory-cell': 'ui_inventory_cell',
            '--ui-xp-bar': 'ui_xp_bar',
            '--ui-section-header': 'ui_section_header',
            '--ui-orb-life': 'ui_orb_life',
            '--ui-orb-mana': 'ui_orb_mana',
            '--ui-currency-badge': 'ui_currency_badge',
            '--ui-frame-sheet': 'ui_frame_sheet',
            '--ui-rune-icon': 'key_icon_rune',
        };
        for (const [name, key] of Object.entries(artVars)) {
            const url = artUrl(key);
            if (url) this.root.style.setProperty(name, `url('${url}')`);
        }
        const el = document.createElement('div');
        el.id = 'de-root';
        el.innerHTML = this.skeleton();
        this.root.appendChild(el);
        this.el = el;
        this.refs.menu = el.querySelector('#de-menu');
        const keyArt = artUrl('key_art_main');
        if (keyArt) {
            this.refs.menu.style.backgroundImage = `linear-gradient(180deg, rgba(5,6,9,0.28), rgba(5,6,9,0.78) 58%, rgba(5,6,9,0.96)), radial-gradient(circle at 50% 18%, rgba(201,162,39,0.10), transparent 46%), url('${keyArt}')`;
            this.refs.menu.style.backgroundSize = 'cover, auto, cover';
            this.refs.menu.style.backgroundPosition = 'center, center, center top';
        }
        this.refs.hud = el.querySelector('#de-hud');
        this.refs.radar = el.querySelector('[data-ui-id="hud.radar"]');
        this.refs.radarCanvas = this.refs.radar?.querySelector('canvas') || null;
        this.refs.radarCtx = this.refs.radarCanvas?.getContext('2d') || null;
        this.refs.markers = el.querySelector('#de-target-markers');
        this.refs.panelLayer = el.querySelector('#de-panel-layer');
        this.refs.skillPop = el.querySelector('#de-skill-pop');
        this.refs.skillPopCard = el.querySelector('#de-skill-pop-card');
        this.refs.attrPop = el.querySelector('#de-attr-pop');
        this.refs.attrPopCard = el.querySelector('#de-attr-pop-card');
        this.refs.sellPop = el.querySelector('#de-sell-pop');
        this.refs.sellPopCard = el.querySelector('#de-sell-pop-card');
        this.refs.death = el.querySelector('#de-death');
        this.refs.blessing = el.querySelector('#de-blessing');
        this.refs.blessingCard = el.querySelector('#de-blessing-card');
        this.refs.blessingBar = el.querySelector('#de-blessing-bar');
        this.refs.campBtn = el.querySelector('#de-camp-btn');
        this.refs.blessingBtn = el.querySelector('#de-blessing-btn');
        this.refs.confirm = el.querySelector('#de-confirm');
        this.refs.toast = el.querySelector('#de-toast-stack');
        this.refs.compactToast = el.querySelector('#de-compact-toast-stack');
        this.refs.movePad = el.querySelector('#de-move-pad');
        this.refs.moveZone = el.querySelector('#de-move-zone');
        this.refs.moveThumb = el.querySelector('#de-move-thumb');
        this.refs.aimZone = el.querySelector('#de-aim-zone');
        this.refs.aimThumb = el.querySelector('#de-aim-thumb');
        this.refs.skillBtns = Array.from(el.querySelectorAll('[data-mobile-skill]'));
        this.refs.potionBtns = Array.from(el.querySelectorAll('[data-mobile-potion]'));
        this.refs.interactBtn = el.querySelector('#de-pickup-btn');
        this.refs.skillBar = el.querySelector('#de-skillbar');
        this.refs.mobileSkills = el.querySelector('#de-mobile-skills');
        this.refs.orientation = el.querySelector('#de-orientation');
        this.refs.orientationNote = el.querySelector('#de-orientation-note');
        this.orientationHandler = () => this.syncOrientation();
        window.addEventListener('resize', this.orientationHandler);
        window.addEventListener('orientationchange', this.orientationHandler);
        this.buildMenu();
        this.syncOrientation();

        el.addEventListener('click', (e) => this.onClick(e));
        el.addEventListener('pointerdown', this.uiPointerDown);
        el.addEventListener('pointerup', this.uiPointerUp);
        el.addEventListener('pointercancel', this.uiPointerCancel);
        el.addEventListener('change', (e) => this.onChange(e));
        this.refs.panelLayer.addEventListener('click', (e) => {
            if (this.isGhostClick()) return;
            if (e.target === this.refs.panelLayer) this.events.emit('game:closePanel');
        });
        // 技能详情悬浮窗：点遮罩/关闭按钮关闭；点卡片内空白处透传给全局关闭。
        this.refs.skillPop.addEventListener('click', (e) => {
            if (this.isGhostClick()) return;
            if (e.target.closest('[data-skill-pop-close]')) {
                this.hideSkillPop();
                return;
            }
            if (e.target === this.refs.skillPopCard) this.hideSkillPop();
        });
        this.unsubs.push(this.events.on('ui:skillPopClose', () => this.hideSkillPop()));
        // 副属性加点悬浮窗：点遮罩/关闭按钮/卡片空白处关闭；点 +、洗点按钮透传全局动作。
        this.refs.attrPop.addEventListener('click', (e) => {
            if (this.isGhostClick()) return;
            if (e.target.closest('[data-attr-pop-close]')) {
                this.hideAttrPop();
                return;
            }
            if (e.target === this.refs.attrPopCard) this.hideAttrPop();
        });
        this.unsubs.push(this.events.on('ui:attrPopClose', () => this.hideAttrPop()));
        // 出售设定悬浮窗：点遮罩/关闭按钮/卡片空白处关闭；点开关透传全局动作。
        this.refs.sellPop.addEventListener('click', (e) => {
            if (this.isGhostClick()) return;
            if (e.target.closest('[data-sell-pop-close]')) {
                this.hideSellPop();
                return;
            }
            if (e.target === this.refs.sellPopCard) this.hideSellPop();
        });
        this.unsubs.push(this.events.on('ui:sellPopClose', () => this.hideSellPop()));
        this.skillPopKeyHandler = (e) => {
            if (e.key !== 'Escape') return;
            if (this.refs.sellPop?.style.display !== 'none' && this.local.sellPopOpen) {
                this.hideSellPop();
                return;
            }
            if (this.refs.attrPop?.style.display !== 'none' && this.local.attrPopOpen) {
                this.hideAttrPop();
                return;
            }
            if (this.refs.skillPop?.style.display !== 'none') this.hideSkillPop();
        };
        window.addEventListener('keydown', this.skillPopKeyHandler);
        this.unsubs.push(() => window.removeEventListener('keydown', this.skillPopKeyHandler));
        if (this.refs.blessing) {
            this.refs.blessing.addEventListener('click', (e) => {
                if (this.isGhostClick()) return;
                if (e.target === this.refs.blessing) this.events.emit('game:blessingClose');
            });
        }

        this.unsubs.push(this.store.subscribe(() => this.onStore()));
        this.unsubs.push(this.state.subscribe(() => this.renderAll()));
        this.unsubs.push(this.events.on('ui:toast', (p) => this.showToast(p)));
        // 世界侧（快捷键/触屏/按钮共用入口）需要弹确认框时，走与 toast 相同的事件桥。
        this.unsubs.push(this.events.on('ui:confirm', (p) => this.showConfirm(p)));
        this.unsubs.push(this.events.on('audio:changed', () => this.renderAudioStatus()));
        this.unsubs.push(this.events.on('ui:openCamp', () => this.events.emit('game:openPanel', { panel: 'camp' })));
        // 营地站点打开服务页时指定初始分页；状态仍由 world 打开面板。
        this.unsubs.push(this.events.on('ui:campTab', (p) => {
            const tab = p?.tab;
            if (!tab) return;
            this.local.campTab = tab;
            this.local.panelSig = '';
        }));
        // 领取成功/失败都在当前面板留一行可观察反馈，不依赖短暂 Toast。
        this.unsubs.push(this.events.on('game.questclaim', (p) => this.onClaimFeedback(p)));
        this.bindControls();
        const canvas = this.root.querySelector('canvas');
        if (canvas && this.input) this.input.attachCanvas(canvas);
        this.renderAll();
        this.startUiTick();
        return this;
    }

    bindControls() {
        if (!this.input) return;
        this.input.bindElements({
            movePad: this.refs.movePad,
            moveZone: this.refs.moveZone,
            moveThumb: this.refs.moveThumb,
            aimZone: this.refs.aimZone,
            aimThumb: this.refs.aimThumb,
            potionBtns: this.refs.potionBtns,
            interactBtn: this.refs.interactBtn,
        });
    }

    destroy() {
        if (this.tickOff) {
            try { this.tickOff(); } catch { /* ignore */ }
            this.tickOff = null;
        }
        if (this.tickFrame) {
            cancelAnimationFrame(this.tickFrame);
            this.tickFrame = 0;
        }
        for (const u of this.unsubs.splice(0)) {
            try { u(); } catch { /* ignore */ }
        }
        for (const t of this.timers.splice(0)) clearTimeout(t);
        if (this.orientationHandler) {
            window.removeEventListener('resize', this.orientationHandler);
            window.removeEventListener('orientationchange', this.orientationHandler);
        }
        if (this.el) {
            this.el.removeEventListener('pointerdown', this.uiPointerDown);
            this.el.removeEventListener('pointerup', this.uiPointerUp);
            this.el.removeEventListener('pointercancel', this.uiPointerCancel);
        }
        if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
        this.el = null;
    }

    /** 复用平台安全区变量；旧内核无变量或非法值时回退为 0。 */
    readSafeInsets() {
        const read = (name) => {
            try {
                const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
                return Number.isFinite(value) && value > 0 ? value : 0;
            } catch {
                return 0;
            }
        };
        return {
            left: read('--pm-safe-left'),
            right: read('--pm-safe-right'),
            top: read('--pm-safe-top'),
            bottom: read('--pm-safe-bottom'),
        };
    }

    syncOrientation() {
        const portrait = window.innerHeight > window.innerWidth + 8;
        this.local.safeInsets = this.readSafeInsets();
        if (this.input) {
            this.input.setPaused(portrait || this.state.state !== 'playing');
        }
    }

    async requestLandscape() {
        const note = this.refs.orientationNote;
        try {
            if (document.documentElement.requestFullscreen) {
                await document.documentElement.requestFullscreen();
            }
            if (screen.orientation && screen.orientation.lock) {
                await screen.orientation.lock('landscape');
            }
            if (note) note.textContent = '已请求横屏。若画面未旋转，请使用设备或预览的横屏开关。';
        } catch {
            if (note) note.textContent = '当前环境不支持自动横屏，请旋转设备，或使用预览的横屏开关。';
        }
    }

    skeleton() {
        return `
<div class="de-menu" id="de-menu" data-ui-id="menu.screen">
  <div class="de-menu__inner">
    <div class="de-kicker" style="text-transform:none">${esc(platformKicker())} · 暗黑刷宝 ARPG</div>
    <h1 class="de-title" data-ui-id="menu.title">暗黑回响</h1>
    <p class="de-subtitle">低语在墓穴深处回荡。四职远征，随机地牢，词缀与符文之语。好东西不会频繁掉落——但值得等。</p>
    <div class="de-menu__actions">
      <button class="de-btn de-btn--primary" data-action="continue" data-ui-id="menu.continueBtn">继续远征</button>
      <button class="de-btn" data-action="newGame" data-ui-id="menu.newBtn">新建角色</button>
      <button class="de-btn de-btn--ghost" data-action="toggleSound" data-ui-id="menu.soundBtn" aria-pressed="false" style="min-height:44px" title="首次点击后开启音乐、技能音效和商店语音">开启声音</button>
      <button class="de-btn de-btn--ghost" data-action="cloudLogin" data-ui-id="menu.cloudLoginBtn" id="de-cloud-login-btn">TapTap 登录同步存档</button>
      <button class="de-btn de-btn--ghost" data-action="cloudUpload" data-ui-id="menu.cloudUploadBtn" id="de-cloud-upload-btn" style="display:none">上传云端存档</button>
      <div class="de-cloud-status" id="de-cloud-status" data-ui-id="menu.cloudStatus"></div>
      <div class="de-cloud-status" id="de-save-status" data-ui-id="menu.saveStatus"></div>
      <button class="de-btn de-btn--ghost" data-action="retrySave" style="display:none">重新读取存档</button>
      <button class="de-btn" data-action="restoreBackup" style="display:none">恢复本地副本</button>
      <button class="de-btn de-btn--ghost de-btn--danger" data-action="resetSave" data-ui-id="menu.resetBtn">清空全部角色</button>
    </div>
    <div class="de-slot-grid" id="de-slot-grid" data-ui-id="menu.slotGrid"></div>
    <div class="de-class-hint" id="de-class-hint" data-ui-id="menu.classHint"></div>
    <button class="de-continue" data-action="continue" id="de-continue-card" data-ui-id="menu.continueCard">
      <span class="de-continue__glyph" id="de-continue-glyph">法</span>
      <span class="de-continue__main">
        <span class="de-continue__name" id="de-continue-name">继续远征</span>
        <span class="de-continue__meta" id="de-continue-meta"></span>
      </span>
      <span class="de-continue__arrow">›</span>
    </button>
    <div class="de-class-grid" id="de-class-grid" data-ui-id="menu.classGrid"></div>
    <div class="de-menu__hint">
      每个角色槽独立保存装备、仓库、金币与进度。默认 3 个角色槽，可用余烬币扩充到最多 6 个。<br>
      横屏操作：WASD 移动 · 鼠标瞄准 · 按住左键/空格手动指定方向并普攻 · 1/2/3/4 技能 · Z/X 药水 · F 交互 · I 背包 · C 角色 · O 目标 · V 本局祝福<br>
      单程远征：进入地牢后无法返回营地，直到倒下；初始三选一祝福跨层保留，死亡后清空。<br>
      手机横屏：左摇杆移动 · 按住攻击球手动指定方向并普攻 · 按住技能图标拖拽瞄准，松开释放；拖拽技能时自动普攻不抢朝向。<br>
      自动普攻：近战自动朝向并攻击进入原普攻范围的最近无遮挡敌人；法师自动朝向并普攻当前屏幕内已照亮且无遮挡的最近敌人。移动与主动技能仍手动，没有自动寻路。
    </div>
    <div class="de-menu__trade">余烬币可通过内购或激励广告获得；玩家间交易仍未开放。</div>
  </div>
</div>

<div class="de-hud" id="de-hud">
  <div class="de-camp-banner" id="de-camp-banner" data-ui-id="camp.banner">
    <div class="de-camp-banner__title">灰烬营地</div>
    <div class="de-camp-banner__sub">安全区 · 和平区域</div>
    <div class="de-camp-banner__hint">WASD / 左摇杆移动 · 靠近站点按 F 或点交互</div>
  </div>
  <div class="de-camp-next" id="de-camp-next" data-ui-id="camp.nextStep">
    <div class="de-camp-next__main">
      <div class="de-camp-next__label">推荐下一步</div>
      <div class="de-camp-next__title" id="de-camp-next-title"></div>
      <div class="de-camp-next__text" id="de-camp-next-text"></div>
    </div>
    <button class="de-btn de-btn--small de-btn--primary de-camp-next__btn" data-action="guideNext" id="de-camp-next-btn" data-ui-id="camp.nextBtn">前往</button>
  </div>
  <div class="de-hud__top">
    <div class="de-location"><span class="de-depth" id="de-depth">第 1 层</span><span class="de-theme" id="de-theme">遗忘墓穴</span><span class="de-challenge-badge" id="de-challenge-badge" data-ui-id="hud.challengeBadge" title=""></span><span class="de-mobile-gold" id="de-mobile-gold"></span><span class="de-kills" id="de-kills" data-ui-id="hud.killText">击杀 0</span><span class="de-title-badge" id="de-title-badge" data-ui-id="hud.titleBadge"></span></div>
    <div class="de-resources">
      <span>金币 <b id="de-gold">0</b></span>
      <span>MF <b id="de-mf">0%</b></span>
      <span id="de-seed" class="de-seed">种子 —</span>
    </div>
    <div class="de-hud__right">
      <div class="de-hud__buttons">
        <button class="de-hud-btn" data-action="openPanel" data-panel="inventory" data-ui-id="hud.inventoryBtn"><span>背包</span> I</button>
        <button class="de-hud-btn" data-action="openPanel" data-panel="character" data-ui-id="hud.characterBtn"><span>角色</span> C</button>
        <button class="de-hud-btn" data-action="openPanel" data-panel="quest" data-ui-id="hud.questBtn"><span>目标</span> O</button>
        <button class="de-hud-btn" data-action="openPanel" data-panel="camp" id="de-camp-btn" data-ui-id="hud.campBtn"><span>营地</span> B</button>
        <button class="de-hud-btn is-hidden" data-action="blessingPanel" id="de-blessing-btn" data-ui-id="hud.blessingBtn"><span>祝福</span> V</button>
        <button class="de-hud-btn" data-action="openPanel" data-panel="settings" data-ui-id="hud.settingsBtn"><span>设置</span> S</button>
      </div>
      <div class="de-hud__radar" id="de-hud-radar" data-ui-id="hud.radar">
        <canvas width="96" height="96" aria-label="Boss 雷达"></canvas>
        <button class="de-radar-town" data-mobile-potion="town" id="de-mobile-town" data-ui-id="controls.townScroll" title="回程卷轴：保留进度返回营地">城<span class="de-mobile-small__count" id="de-mobile-town-count"></span></button>
      </div>
    </div>
    <div class="de-blessing-bar" id="de-blessing-bar" data-ui-id="hud.blessingBar"></div>
  </div>
  <div class="de-quest-card" id="de-quest-card" data-ui-id="hud.questCard">
    <div class="de-quest-card__head">
      <span id="de-quest-title">本层目标</span>
      <span class="de-quest-card__progress" id="de-quest-progress"></span>
      <button class="de-quest-card__btn de-quest-card__toggle" data-action="questCardToggle" data-ui-id="hud.questCardToggle" aria-expanded="true" aria-label="收起任务面板" title="收起任务面板">▾</button>
      <button class="de-quest-card__btn" data-action="openPanel" data-panel="quest" data-ui-id="hud.questCardBtn">详情 O</button>
    </div>
    <div class="de-quest-card__rows" id="de-quest-rows" data-ui-id="hud.questCardRows"></div>
  </div>
  <div class="de-voice" id="de-voice" data-ui-id="hud.voice" role="status" aria-live="polite">
    <div class="de-voice__head">
      <span class="de-voice__title" id="de-voice-title">余烬之声</span>
      <button class="de-voice__close" data-action="voiceDismiss" data-ui-id="hud.voiceClose" aria-label="关闭余烬之声">×</button>
    </div>
    <div class="de-voice__text" id="de-voice-text"></div>
  </div>
  <div class="de-mobile-bars">
    <div class="de-mobile-bar de-mobile-bar--life" data-ui-id="controls.lifeBar"><div class="de-mobile-bar__fill" id="de-mobile-life-fill"></div><div class="de-mobile-bar__text" id="de-mobile-life-text"></div></div>
    <div class="de-mobile-bar de-mobile-bar--mana" data-ui-id="controls.manaBar"><div class="de-mobile-bar__fill" id="de-mobile-mana-fill"></div><div class="de-mobile-bar__text" id="de-mobile-mana-text"></div></div>
    <div class="de-mobile-bar de-mobile-bar--stamina" data-ui-id="controls.staminaBar"><div class="de-mobile-bar__fill" id="de-mobile-stamina-fill"></div><div class="de-mobile-bar__text" id="de-mobile-stamina-text">体力</div></div>
  </div>
  <div class="de-orbs">
    <div class="de-orb de-orb--life" data-ui-id="hud.lifeOrb">
      <div class="de-orb__fill" id="de-life-fill"></div>
      <div class="de-orb__text"><b id="de-life-text">0 / 0</b><span>生命</span></div>
    </div>
    <div class="de-orb de-orb--stamina" data-ui-id="hud.staminaOrb">
      <div class="de-orb__fill" id="de-life-stamina-fill"></div>
      <div class="de-orb__text"><b id="de-life-stamina-text">0 / 0</b><span>体力</span></div>
    </div>
    <div class="de-orb de-orb--mana" data-ui-id="hud.manaOrb">
      <div class="de-orb__fill" id="de-mana-fill"></div>
      <div class="de-orb__text"><b id="de-mana-text">0 / 0</b><span>法力</span></div>
    </div>
  </div>
  <div class="de-xpbar" data-ui-id="hud.xpBar"><div class="de-xpbar__fill" id="de-xp-fill"></div><div class="de-xpbar__text" id="de-xp-text">Lv 1</div></div>
  <div class="de-aura-badge" id="de-aura-badge"></div>
  <div class="de-buffs" id="de-buffs"></div>
  <div class="de-skillbar" id="de-skillbar" data-ui-id="hud.skillBar"></div>
  <div class="de-mobile-controls">
    <div class="de-move-pad" id="de-move-pad" data-ui-id="controls.movePad"></div>
    <div class="de-joystick" id="de-move-zone" data-ui-id="controls.moveStick"><div class="de-joystick__thumb" id="de-move-thumb"></div></div>
    <div class="de-aim" id="de-aim-zone" data-ui-id="controls.aimStick"><div class="de-aim__thumb" id="de-aim-thumb"></div></div>
    <div class="de-mobile-skills" id="de-mobile-skills" data-ui-id="controls.skills"></div>
    <div class="de-mobile-potions">
      <button class="de-mobile-small" data-mobile-potion="hp" id="de-mobile-hp" data-ui-id="controls.hpPotion">红<span class="de-mobile-small__count" id="de-mobile-hp-count"></span></button>
      <button class="de-mobile-small" data-mobile-potion="mp" id="de-mobile-mp" data-ui-id="controls.mpPotion">蓝<span class="de-mobile-small__count" id="de-mobile-mp-count"></span></button>
    </div>
    <button class="de-pickup-btn" id="de-pickup-btn" data-ui-id="controls.pickupBtn">拾取</button>
  </div>
</div>

<div class="de-target-markers" id="de-target-markers" data-ui-id="hud.objectiveMarkers" aria-hidden="true"></div>

<div class="de-skill-drag" id="de-skill-drag" aria-hidden="true">
  <div class="de-skill-drag__ring"></div>
  <div class="de-skill-drag__arrow"></div>
  <div class="de-skill-drag__thumb"></div>
  <div class="de-skill-drag__label">轻触辅助 · 拖拽瞄准 · 松开释放</div>
</div>

<div class="de-panel-layer" id="de-panel-layer" data-ui-id="panel.layer"></div>

<div class="de-skill-pop" id="de-skill-pop" data-ui-id="skill.pop" style="display:none">
  <div class="de-skill-pop__scrim" data-skill-pop-close></div>
  <div class="de-skill-pop__card" id="de-skill-pop-card" role="dialog" aria-modal="true"></div>
</div>

<div class="de-attr-pop" id="de-attr-pop" data-ui-id="subattr.pop" style="display:none">
  <div class="de-attr-pop__scrim" data-attr-pop-close></div>
  <div class="de-attr-pop__card" id="de-attr-pop-card" role="dialog" aria-modal="true"></div>
</div>

<div class="de-sell-pop" id="de-sell-pop" data-ui-id="sell.pop" style="display:none">
  <div class="de-sell-pop__scrim" data-sell-pop-close></div>
  <div class="de-sell-pop__card" id="de-sell-pop-card" role="dialog" aria-modal="true"></div>
</div>

<div class="de-blessing" id="de-blessing" data-ui-id="blessing.overlay">
  <div class="de-blessing__card" id="de-blessing-card"></div>
</div>

<div class="de-death" id="de-death" data-ui-id="death.screen">
  <div class="de-death__card">
    <div class="de-death__title">你倒下了</div>
    <div class="de-death__sub" id="de-death-sub"></div>
    <div class="de-death__stats" id="de-death-stats"></div>
    <div class="de-death__best" id="de-death-best"></div>
    <div class="de-death__drops" id="de-death-drops"></div>
    <div class="de-death__loadout" id="de-death-loadout"></div>
    <div class="de-death__blessings" id="de-death-blessings"></div>
    <div class="de-death__advice" id="de-death-advice" data-ui-id="death.advice"></div>
    <div class="de-death__revive" id="de-death-revive">
      <button class="de-btn de-btn--revive" data-action="reviveGold" data-ui-id="death.reviveGoldBtn">余烬复燃</button>
      <div class="de-death__revive-note" id="de-death-revive-note" data-ui-id="death.reviveNote"></div>
    </div>
    <div class="de-panel__row" style="justify-content:center">
      <button class="de-btn de-btn--primary" data-action="retryRun" data-ui-id="death.retryBtn">立即再来一局</button>
      <button class="de-btn" data-action="deathAdvice" data-ui-id="death.adviceBtn">下一步建议</button>
      <button class="de-btn" data-action="revive" data-ui-id="death.reviveBtn">返回营地</button>
      <button class="de-btn de-btn--ghost" data-action="toMenu">主菜单</button>
    </div>
  </div>
</div>

<div class="de-confirm" id="de-confirm" style="display:none"></div>
<div class="de-toast-stack de-toast-stack--important" id="de-toast-stack" data-ui-id="toast.stack"></div>
<div class="de-toast-stack de-toast-stack--compact" id="de-compact-toast-stack" data-ui-id="toast.compactStack"></div>

<div class="de-orientation" id="de-orientation" data-ui-id="orientation.gate">
  <div class="de-orientation__icon">↻</div>
  <div class="de-orientation__title">请横屏游玩</div>
  <div class="de-orientation__text" id="de-orientation-note">《暗黑回响》采用横屏操作。请旋转设备，或将预览切换为横屏。横屏后左摇杆移动，按住攻击球可手动指定普攻方向。</div>
  <button class="de-btn de-btn--primary de-orientation__btn" data-action="requestLandscape" data-ui-id="orientation.rotateBtn">尝试横屏</button>
</div>`;
    }

    /* ------------------------------------------------------------------ */
    /* 菜单                                                               */
    /* ------------------------------------------------------------------ */

    buildMenu() {
        const grid = this.el.querySelector('#de-class-grid');
        grid.innerHTML = CLASSES.map((cls) => `
<button class="de-class-card" data-action="start" data-class="${cls.id}" data-ui-id="menu.classCard.${cls.id}" style="border-color:${cls.color}33">
  <div class="de-class-card__portrait"${portraitStyle(cls.id)} aria-hidden="true"></div>
  <div class="de-class-card__shade" aria-hidden="true"></div>
  <div class="de-class-card__head">
    <span class="de-class-card__glyph" style="color:${cls.color}">${avatarHTML(cls.id, cls, 'de-class-card__avatar')}</span>
    <span>
      <span class="de-class-card__name" style="color:${cls.color}">${esc(cls.name)}</span>
      <span class="de-class-card__title">${esc(cls.title)}</span>
    </span>
  </div>
  <div class="de-class-card__role">${esc(cls.role)}</div>
  <div class="de-class-card__desc">${esc(cls.desc)}</div>
  <div class="de-class-card__meta">
    <span>生命 ${cls.base.life}</span><span>法力 ${cls.base.mana}</span><span>${profileClassMeta(cls)}</span>
  </div>
  <div class="de-class-card__skills">
    ${cls.skills.map((s) => `<span class="de-skill-chip" title="${esc(s.name)}：${esc(s.desc)}">${skillArtHTML(cls.id, s, 'chip')}</span>`).join('')}
  </div>
  <div class="de-class-card__footer">
    <span class="de-class-card__demo" data-action="demo" data-class="${cls.id}" data-ui-id="menu.classDemo.${cls.id}" role="button" tabindex="0" aria-label="试玩${esc(cls.name)}15秒">试玩 15 秒</span>
  </div>
</button>`).join('');
        this.local.menuStructureBuilt = true;
    }

    renderAudioStatus() {
        if (!this.el) return;
        const sound = this.audio?.snapshot?.() || {};
        const muted = this.audio ? !!sound.muted : this.store.get().profile?.settings?.sound === false;
        const unlocked = !!sound.unlocked;
        const menuButton = this.el.querySelector('[data-ui-id="menu.soundBtn"]');
        if (menuButton) {
            menuButton.textContent = sound.supported === false ? '声音不可用' : muted ? '声音：静音' : !unlocked ? '开启声音' : '声音：已开启';
            menuButton.setAttribute('aria-pressed', !muted && unlocked ? 'true' : 'false');
            menuButton.setAttribute('data-audio-status', muted ? 'muted' : !unlocked ? 'locked' : sound.musicRunning ? 'playing' : 'loading');
            menuButton.title = sound.supported === false ? '当前浏览器不支持音频播放，游戏仍可正常运行' : '统一控制背景音乐、技能音效和商店语音；首次点击解锁声音';
        }
        const settingsButton = this.el.querySelector('[data-ui-id="settings.soundBtn"]');
        if (settingsButton) {
            const label = sound.supported === false ? '不可用' : muted ? '已静音' : !unlocked ? '未开启' : '已开启';
            settingsButton.textContent = label;
            settingsButton.classList.toggle('is-on', !muted);
            settingsButton.setAttribute('aria-pressed', !muted ? 'true' : 'false');
        }
        const hudButton = this.el.querySelector('[data-ui-id="hud.soundBtn"]');
        if (hudButton) {
            hudButton.textContent = muted ? '静音' : '声音';
            hudButton.setAttribute('aria-pressed', !muted ? 'true' : 'false');
            hudButton.title = '背景音乐、技能音效与商店语音总开关';
            hudButton.setAttribute('data-audio-music', sound.musicRunning ? sound.playingMusic : '');
            hudButton.setAttribute('data-audio-voice', sound.voiceActive ? 'playing' : sound.voicePending ? 'loading' : 'idle');
        }
    }

    onClaimFeedback(payload) {
        if (!payload) return;
        const reasonText = {
            potions_full: '药水已满，奖励仍保留在待领取',
            inventory_full: '背包已满，奖励仍保留在待领取',
            not_found: '该奖励已被领取或记录不存在',
        }[payload.reason] || '领取失败，奖励仍保留在待领取';
        this.local.claimFeedback = {
            ok: payload.ok === true,
            text: payload.ok === true ? `已领取：${payload.label || '奖励'}` : reasonText,
            pendingCount: payload.pendingCount ?? -1,
            at: Date.now(),
        };
        this.local.panelSig = '';
        const panel = this.store.get().ui.openPanel;
        if (panel === 'quest' || panel === 'camp') this.renderPanel(true);
    }

    renderMenu() {
        const w = this.store.get();
        const visible = this.state.is('menu');
        const wasVisible = this.local.menuVisible === true;
        this.local.menuVisible = visible;
        this.refs.menu.classList.toggle('is-visible', visible);
        if (visible && !wasVisible) this.clearToasts();
        if (!visible) return;
        const slots = this.slotList(w);
        let selected = slots[this.local.selectedSlot];
        if (!selected || !selected.unlocked) {
            const fallback = slots.find((slot) => slot.unlocked && slot.empty) || slots.find((slot) => slot.unlocked);
            if (fallback) this.local.selectedSlot = fallback.slot;
            selected = slots[this.local.selectedSlot];
        }
        const profileInfo = slots[this.local.selectedSlot];
        const sp = profileInfo && !profileInfo.empty ? profileInfo : null;
        const anySaved = slots.some((slot) => !slot.empty);
        const firstSaved = slots.find((slot) => !slot.empty) || null;
        const cont = sp || firstSaved;
        const sig = JSON.stringify({
            slots: slots.map((slot) => [slot.slot, slot.unlocked, slot.empty, slot.classId, slot.level, slot.maxDepth, slot.gold, slot.deaths]),
            active: w.meta.activeSlot,
            max: w.meta.maxSlots,
            selected: this.local.selectedSlot,
            anySaved,
            saveError: w.meta.saveError || '',
            saveNotice: w.meta.saveNotice || '',
            cloud: [this.worldSystem?.cloud?.status, this.worldSystem?.cloud?.message, this.worldSystem?.cloud?.pendingUpload],
        });
        if (sig === this.local.menuSig) return;
        this.local.menuSig = sig;
        this.renderSlotGrid(slots, w);
        this.renderClassHint(selected, w);
        const card = this.el.querySelector('#de-continue-card');
        const glyphEl = this.el.querySelector('#de-continue-glyph');
        const nameEl = this.el.querySelector('#de-continue-name');
        const metaEl = this.el.querySelector('#de-continue-meta');
        this.renderCloudStatus();
        this.renderSaveStatus(w);
        const contBtn = this.el.querySelector('[data-action="continue"]');
        if (cont && anySaved) {
            const cls = getClass(cont.classId);
            card.style.display = 'flex';
            const avatar = artUrl(heroAvatarKey(cont.classId));
            glyphEl.innerHTML = avatar
                ? `<img class="de-continue__avatar" src="${avatar}" alt="" draggable="false">`
                : esc(cls.glyph);
            glyphEl.style.color = cls.color;
            nameEl.textContent = `${cls.name} · 角色槽 ${cont.slot + 1}`;
            metaEl.textContent = `Lv.${cont.level} · 已解锁第 ${cont.maxDepth} 层 · ${cont.gold} 金币 · ${cont.deaths || 0} 次倒下`;
            if (contBtn) contBtn.style.display = 'inline-block';
        } else {
            card.style.display = 'none';
            if (contBtn) contBtn.style.display = 'none';
        }
    }

    renderCloudStatus() {
        const btn = this.el.querySelector('#de-cloud-login-btn');
        const uploadBtn = this.el.querySelector('#de-cloud-upload-btn');
        const status = this.el.querySelector('#de-cloud-status');
        if (!btn || !status) return;
        const cloud = this.worldSystem?.cloud;
        if (!cloud || cloud.status === 'unsupported') {
            btn.style.display = 'none';
            if (uploadBtn) uploadBtn.style.display = 'none';
            status.textContent = '';
            status.className = 'de-cloud-status';
            return;
        }
        const busy = cloud.status === 'logging' || cloud.status === 'loading';
        btn.style.display = 'inline-flex';
        btn.disabled = busy || !!this.worldSystem.saveBlocked;
        // 已登录时这个按钮是"重新登录 + 下载云端"，不是上传；上传走独立按钮，避免文案误导。
        btn.textContent = cloud.authed ? '重新登录同步云端存档' : 'TapTap 登录同步存档';
        if (uploadBtn) {
            uploadBtn.style.display = cloud.authed ? 'inline-flex' : 'none';
            uploadBtn.disabled = busy || cloud.pendingUpload || !!cloud.uploadBlocked || !!this.worldSystem.saveBlocked;
        }
        status.className = `de-cloud-status de-cloud-status--${cloud.status}`;
        const statusText = cloud.message || (cloud.authed ? `已登录${cloud.name ? `：${cloud.name}` : ''}，进度将自动同步云端` : '登录后进度可跨设备保存');
        status.textContent = statusText;
    }

    /** 本地存档健康提示：存储失败必须常驻可见，损坏备份 / 旧档恢复也要留在菜单上。 */
    renderSaveStatus(w) {
        const el = this.el.querySelector('#de-save-status');
        if (!el) return;
        const meta = w?.meta || {};
        this.el.querySelector('[data-action="retrySave"]').style.display = meta.saveBlocked ? 'inline-flex' : 'none';
        this.el.querySelector('[data-action="restoreBackup"]').style.display = this.worldSystem?.recovery ? 'inline-flex' : 'none';
        for (const name of ['continue', 'newGame']) {
            for (const btn of this.el.querySelectorAll(`[data-action="${name}"]`)) btn.disabled = !!meta.saveBlocked;
        }
        const error = meta.saveError || '';
        const notice = meta.saveNotice || '';
        let text = '';
        let tone = '';
        if (error) {
            text = error === 'quota_exceeded' ? '本地存储已满，进度无法保存' : '本地存储不可用，进度无法保存';
            tone = 'offline';
        } else if (notice) {
            text = notice;
            tone = meta.saveBlocked ? 'offline' : 'ready';
        }
        el.textContent = text;
        el.className = tone ? `de-cloud-status de-cloud-status--${tone}` : 'de-cloud-status';
    }

    slotList(w) {
        const maxSlots = w.meta.maxSlots || w.meta.baseSlots || 3;
        const source = Array.isArray(w.meta.slots) && w.meta.slots.length ? w.meta.slots : [];
        const slots = [];
        for (let i = 0; i < 6; i++) {
            const info = source[i];
            slots.push({
                slot: i,
                unlocked: info ? info.unlocked !== false : i < maxSlots,
                empty: info ? info.empty !== false : true,
                classId: info?.classId || '',
                level: info?.level || 0,
                maxDepth: info?.maxDepth || 0,
                gold: info?.gold || 0,
                deaths: info?.deaths || 0,
            });
        }
        return slots;
    }

    renderSlotGrid(slots, w) {
        const grid = this.el.querySelector('#de-slot-grid');
        if (!grid) return;
        grid.innerHTML = slots.map((slot) => {
            const cls = slot.classId ? getClass(slot.classId) : null;
            const color = cls?.color || '#777164';
            const classes = ['de-slot-card'];
            if (!slot.unlocked) classes.push('is-locked');
            if (slot.empty) classes.push('is-empty');
            if (this.local.selectedSlot === slot.slot) classes.push('is-selected');
            const body = !slot.unlocked
                ? `<div class="de-slot-card__locked">角色槽未解锁<br><span>在余烬商店购买角色槽</span></div>`
                : slot.empty
                    ? `<div class="de-slot-card__empty">选择此槽位<br><span>再从下方挑选职业</span></div>`
                    : `<div class="de-slot-card__body">
  <span class="de-slot-card__avatar">${avatarHTML(slot.classId, cls, 'de-slot-card__avatar-img')}</span>
  <span class="de-slot-card__text">
    <span class="de-slot-card__name" style="color:${color}">${esc(cls.name)}</span>
    <span class="de-slot-card__meta">Lv.${slot.level} · 最深层 ${slot.maxDepth} · ${slot.gold} 金币</span>
  </span>
  <span class="de-slot-card__actions">
    <button class="de-btn de-btn--small de-btn--primary" data-action="continueSlot" data-slot="${slot.slot}" data-ui-id="menu.slot.continue.${slot.slot}">进入</button>
    <button class="de-btn de-btn--small de-btn--ghost" data-action="deleteSlot" data-slot="${slot.slot}" data-ui-id="menu.slot.delete.${slot.slot}">清空</button>
  </span>
</div>`;
            return `<div class="${classes.join(' ')}" data-action="selectSlot" data-slot="${slot.slot}" data-ui-id="menu.slot.${slot.slot}" style="--slot-color:${color}">
  <div class="de-slot-card__top"><span>角色槽 ${slot.slot + 1}</span><span>${!slot.unlocked ? '未解锁' : slot.empty ? '空槽位' : `Lv.${slot.level}`}</span></div>
  ${body}
</div>`;
        }).join('');
    }

    renderClassHint(selected, w) {
        const hint = this.el.querySelector('#de-class-hint');
        if (!hint) return;
        const maxSlots = w.meta.maxSlots || 3;
        if (!selected || !selected.unlocked) {
            hint.className = 'de-class-hint is-warn';
            hint.textContent = `角色槽 ${(selected?.slot ?? 0) + 1} 尚未解锁；默认 3 个，可在余烬商店扩充到最多 6 个。`;
            return;
        }
        if (!selected.empty) {
            hint.className = 'de-class-hint is-warn';
            hint.textContent = `角色槽 ${selected.slot + 1} 已有角色；请选择一个空槽位，再从下方挑选职业。`;
            return;
        }
        hint.className = 'de-class-hint';
        hint.textContent = `正在为角色槽 ${selected.slot + 1} 创建新角色（已解锁 ${maxSlots} 个槽位）。`;
    }

    /* ------------------------------------------------------------------ */
    /* HUD                                                                */
    /* ------------------------------------------------------------------ */

    nowMs() {
        return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    }

    onStore() {
        // 世界系统约每 90ms 通知一次：间隔足够时立即重绘，否则挂起给主循环 tick 合并，
        // 避免一次战斗更新触发多轮全量菜单/HUD/面板渲染。
        const now = this.nowMs();
        if (now - (this.local.lastRenderAt || 0) >= 90) {
            this.renderAll();
            return;
        }
        this.local.pendingRender = true;
    }

    renderAll() {
        this.local.lastRenderAt = this.nowMs();
        this.local.pendingRender = false;
        const panel = this.store.get().ui.openPanel;
        if (panel && panel !== this.local.lastPanel) this.clearToasts();
        this.local.lastPanel = panel;
        this.renderMenu();
        this.renderHud();
        this.renderPanel();
        this.renderBlessing();
        this.renderDeath();
        this.renderConfirm();
        this.renderAudioStatus();
    }

    clearToasts() {
        if (this.refs.toast) this.refs.toast.innerHTML = '';
        if (this.refs.compactToast) this.refs.compactToast.innerHTML = '';
    }

    /**
     * 只读 HUD 节点懒缓存：同一选择器只在首次出现时 querySelector 一次。
     * HUD 每 90ms 刷新，避免重复扫描 DOM；骨架在 mount 时一次性建好，节点不会中途替换。
     */
    hudRef(selector) {
        const key = `el:${selector}`;
        let node = this.refs[key];
        if (node === undefined) {
            node = this.el ? this.el.querySelector(selector) : null;
            this.refs[key] = node;
        }
        return node;
    }

    renderHud() {
        const w = this.store.get();
        const run = w.run;
        const profile = w.profile;
        this.renderVoice(w);
        const camp = !!profile && w.area === 'camp'
            && (this.state.is('playing') || this.state.is('paused'));
        const visible = camp
            || (!!run && !!profile && this.state.is('playing'))
            || (!!run && !!profile && this.state.is('paused'));
        this.refs.hud.classList.toggle('is-visible', visible);
        this.refs.hud.classList.toggle('is-camp', camp);
        if (!visible) return;
        // 面板打开时玩法已暂停，HUD 被面板遮住；跳过整套 HUD 查询与画布重绘，
        // 把主线程留给面板点击响应（尤其是连续加点）。
        if (w.ui.openPanel) return;
        // 单程远征：地牢内隐藏营地入口，替换为本局祝福入口。
        if (this.refs.campBtn) this.refs.campBtn.classList.toggle('is-hidden', !camp);
        if (this.refs.blessingBtn) this.refs.blessingBtn.classList.toggle('is-hidden', camp || !run);
        if (camp) {
            this.renderCampHud(w, profile);
            return;
        }
        const stats = run.stats;
        const p = run.player;
        const campBanner = this.hudRef('#de-camp-banner');
        if (campBanner) campBanner.classList.remove('is-visible');
        const campNext = this.hudRef('#de-camp-next');
        if (campNext) campNext.classList.remove('is-visible');
        if (this.refs.interactBtn) this.refs.interactBtn.textContent = '拾取';
        this.hudRef('#de-depth').textContent = `第 ${run.depth} 层`;
        const challengeBadge = this.hudRef('#de-challenge-badge');
        if (challengeBadge) {
            if (run.challenge) {
                challengeBadge.textContent = run.challenge.name;
                challengeBadge.title = run.challenge.desc || '';
                challengeBadge.classList.add('is-visible');
            } else {
                challengeBadge.textContent = '';
                challengeBadge.title = '';
                challengeBadge.classList.remove('is-visible');
            }
        }
        this.hudRef('#de-theme').textContent = run.map.theme.name;
        this.hudRef('#de-kills').textContent = `击杀 ${run.kills}`;
        const titleBadge = this.hudRef('#de-title-badge');
        if (titleBadge) {
            const echoName = echoTitle(profile);
            titleBadge.textContent = echoName ? `「${echoName}」` : '';
            titleBadge.classList.toggle('is-visible', !!echoName);
        }
        this.hudRef('#de-gold').textContent = profile.gold;
        const mobileGold = this.hudRef('#de-mobile-gold');
        if (mobileGold) mobileGold.textContent = `${profile.gold} 金币`;
        this.hudRef('#de-mf').textContent = `${Math.round(stats.magicFind || 0)}%`;
        this.hudRef('#de-seed').textContent = `种子 ${run.seed.toString(16).slice(-6)}`;
        const hpRatio = clamp(p.hp / Math.max(1, stats.maxLife), 0, 1);
        const mpRatio = clamp(p.mana / Math.max(1, stats.maxMana), 0, 1);
        const grayblood = p.deathSave?.active === true;
        const grayBg = '#7e2620';
        const lifeFill = this.hudRef('#de-life-fill');
        const lifeFillM = this.hudRef('#de-mobile-life-fill');
        if (lifeFill) lifeFill.style.background = grayblood ? grayBg : '';
        if (lifeFillM) lifeFillM.style.background = grayblood ? grayBg : '';
        lifeFill.style.height = `${hpRatio * 100}%`;
        this.hudRef('#de-mana-fill').style.height = `${mpRatio * 100}%`;
        this.hudRef('#de-life-text').textContent = grayblood ? `濒死 ${Math.ceil(p.hp)} / ${stats.maxLife}` : `${Math.ceil(p.hp)} / ${stats.maxLife}`;
        this.hudRef('#de-mana-text').textContent = `${Math.ceil(p.mana)} / ${stats.maxMana}`;
        lifeFillM.style.width = `${hpRatio * 100}%`;
        this.hudRef('#de-mobile-mana-fill').style.width = `${mpRatio * 100}%`;
        const staminaMax = Math.max(1, stats.maxLife * TUNING.player.sprintStaminaMaxLifeRatio);
        const staminaRatio = clamp((p.stamina || 0) / staminaMax, 0, 1);
        const staminaFill = this.hudRef('#de-mobile-stamina-fill');
        if (staminaFill) staminaFill.style.width = `${staminaRatio * 100}%`;
        const staminaText = this.hudRef('#de-mobile-stamina-text');
        if (staminaText) staminaText.textContent = p.sprinting ? '跑动中' : '体力';
        const staminaOrbFill = this.hudRef('#de-life-stamina-fill');
        if (staminaOrbFill) staminaOrbFill.style.height = `${staminaRatio * 100}%`;
        const staminaOrbText = this.hudRef('#de-life-stamina-text');
        if (staminaOrbText) staminaOrbText.textContent = `${Math.ceil(p.stamina || 0)} / ${Math.ceil(staminaMax)}`;
        this.hudRef('#de-mobile-life-text').textContent = grayblood ? `濒死 ${Math.ceil(p.hp)} / ${stats.maxLife}` : `${Math.ceil(p.hp)} / ${stats.maxLife}`;
        this.hudRef('#de-mobile-mana-text').textContent = `${Math.ceil(p.mana)} / ${stats.maxMana}`;
        const need = expToNext(profile.level);
        const xpRatio = clamp(profile.xp / Math.max(1, need), 0, 1);
        this.hudRef('#de-xp-fill').style.width = `${xpRatio * 100}%`;
        this.hudRef('#de-xp-text').textContent = `Lv ${profile.level} · ${profile.xp}/${need} · 技能点 ${profile.skillPoints}`;
        const auraEl = this.hudRef('#de-aura-badge');
        // 元素光环（圣火/圣冰/圣电）使用独立名称与主题色，不再回退到旧的威能/坚壁/净界描述。
        const elementalMap = {
            fire: { name: '圣火光环', color: '#ffaf50' },
            cold: { name: '圣冰光环', color: '#7cc8ff' },
            light: { name: '圣电光环', color: '#ffe36e' },
        };
        // 已装配元素分支但档案尚未释放过（auraId 仍是旧威能 id）时，按圣火兜底，不露出旧描述。
        const elementalBranch = (profile.skills?.aura || 0) > 0 && profile.skillBranches?.aura === 'elemental_aura';
        const elementalAura = elementalMap[profile.auraId] || (elementalBranch ? elementalMap.fire : null);
        if (elementalAura && profile.classId === 'paladin') {
            auraEl.classList.add('is-visible');
            auraEl.textContent = `光环 · ${elementalAura.name}`;
            auraEl.style.color = elementalAura.color;
        } else {
            const aura = currentAura(profile, stats.skillBonus || 0);
            if (aura && profile.classId === 'paladin') {
                auraEl.classList.add('is-visible');
                auraEl.textContent = `光环 · ${aura.name}${aura.desc ? ' — ' + aura.desc : ''}`;
                auraEl.style.color = aura.color || '#f2d45c';
            } else {
                auraEl.classList.remove('is-visible');
            }
        }
        const buffs = run.player.buffs;
        const buffEl = this.hudRef('#de-buffs');
        const buffChips = buffs.map((b) => {
            const infinite = !isFinite(b.until) || b.duration === Number.POSITIVE_INFINITY;
            if (infinite) {
                return `<span class="de-buff" style="color:${b.color || '#f2d45c'}">${esc(b.name)}</span>`;
            }
            const left = Math.max(0, Math.ceil((b.until - w.view.time) / 1000));
            return `<span class="de-buff" style="color:${b.color || '#f2d45c'}">${esc(b.name)} ${left}s</span>`;
        });
        const emberLeft = Math.max(0, (profile.benefits?.emberBlessingUntil || 0) - Date.now());
        if (emberLeft > 0) {
            buffChips.push(`<span class="de-buff" style="color:#f2d45c">余烬祝福 +50% MF ${Math.ceil(emberLeft / 60000)}m</span>`);
        }
        const buffHTML = buffChips.join('');
        if (buffHTML !== this.local.buffHTML) {
            this.local.buffHTML = buffHTML;
            buffEl.innerHTML = buffHTML;
        }
        this.renderSkillBar(profile, run, w);
        this.renderMobileControls(profile, run, w);
        if (this.refs.interactBtn) {
            this.refs.interactBtn.classList.toggle('is-visible', !!w.view.canPickup);
        }
        this.hudRef('#de-mobile-hp-count').textContent = profile.potions.hp || 0;
        this.hudRef('#de-mobile-mp-count').textContent = profile.potions.mp || 0;
        const townCount = this.hudRef('#de-mobile-town-count');
        if (townCount) townCount.textContent = profile.townScrolls || 0;
        this.renderQuestHud(run, profile);
        const nowMs = typeof performance !== 'undefined' && performance.now
            ? performance.now() : Date.now();
        if (!this.local.radarAt || nowMs - this.local.radarAt >= 160) {
            this.local.radarAt = nowMs;
            this.renderRadar(run);
        }
    }

    /** 余烬之声：不暂停、不抢焦点；面板打开或离开地牢立即隐藏。 */
    renderVoice(w) {
        const el = this.el?.querySelector('#de-voice');
        if (!el) return;
        const voice = w.ui?.voice;
        const visible = !!voice && w.area === 'dungeon' && this.state.is('playing')
            && !w.ui.openPanel && !!w.profile;
        el.classList.toggle('is-visible', visible);
        if (!visible) return;
        const title = el.querySelector('#de-voice-title');
        const text = el.querySelector('#de-voice-text');
        if (title) title.textContent = voice.title || '余烬之声';
        if (text) text.textContent = voice.text || '';
        el.dataset.voiceKey = voice.key || '';
    }

    /** 营地推荐下一步：只读档案与挂起远征，按钮进入真实入口。 */
    renderCampNext(w, profile) {
        const el = this.el?.querySelector('#de-camp-next');
        if (!el) return;
        const show = w.area === 'camp' && !!profile && !w.ui.openPanel
            && (this.state.is('playing') || this.state.is('paused'));
        el.classList.toggle('is-visible', show);
        if (!show) return;
        const rec = recommendNext({ profile, run: w.run, area: w.area });
        // 仅强阻塞项（待领奖、技能点未分配）自动展开；其余同类建议本次折叠。
        const blocking = ['pending', 'skills'].includes(rec.key);
        el.classList.toggle('is-collapsed', !blocking);
        const title = el.querySelector('#de-camp-next-title');
        const text = el.querySelector('#de-camp-next-text');
        const btn = el.querySelector('#de-camp-next-btn');
        if (title) title.textContent = rec.title;
        if (text) text.textContent = rec.text;
        if (btn) {
            btn.textContent = rec.label;
            btn.dataset.recAction = rec.action;
            btn.dataset.recPanel = rec.panel || '';
            btn.dataset.recDepth = rec.depth || '';
            btn.hidden = false;
        }
        el.dataset.recKey = rec.key;
    }

    /** 营地 HUD：只显示区域、金币、MF、快捷入口与站点交互提示。 */
    renderCampHud(w, profile) {
        const banner = this.hudRef('#de-camp-banner');
        if (banner) banner.classList.add('is-visible');
        this.renderCampNext(w, profile);
        const camp = w.camp;
        const stats = deriveStats(profile, { buffs: [] });
        this.hudRef('#de-depth').textContent = '营地';
        this.hudRef('#de-theme').textContent = '灰烬营地 · 安全区';
        const kills = this.hudRef('#de-kills');
        if (kills) kills.textContent = camp?.nearStation ? '站点交互' : '和平区域';
        const titleBadge = this.hudRef('#de-title-badge');
        if (titleBadge) {
            const echoName = echoTitle(profile);
            titleBadge.textContent = echoName ? `「${echoName}」` : '';
            titleBadge.classList.toggle('is-visible', !!echoName);
        }
        const campChallengeBadge = this.hudRef('#de-challenge-badge');
        if (campChallengeBadge) {
            campChallengeBadge.textContent = '';
            campChallengeBadge.title = '';
            campChallengeBadge.classList.remove('is-visible');
        }
        this.hudRef('#de-gold').textContent = profile.gold;
        const mobileGold = this.hudRef('#de-mobile-gold');
        if (mobileGold) mobileGold.textContent = `${profile.gold} 金币`;
        this.hudRef('#de-mf').textContent = `${Math.round(stats.magicFind || 0)}%`;
        this.hudRef('#de-seed').textContent = w.run ? '远征已挂起' : '篝火旁';
        const questCard = this.hudRef('#de-quest-card');
        if (questCard) questCard.classList.remove('is-visible');
        if (this.refs.interactBtn) {
            this.refs.interactBtn.textContent = '交互';
            this.refs.interactBtn.classList.toggle('is-visible', !!w.view.canPickup);
        }
        this.renderAudioStatus();
    }

    /* ------------------------------------------------------------------ */
    /* 回响祝福                                                           */
    /* ------------------------------------------------------------------ */

    renderBlessing() {
        const w = this.store.get();
        const draft = w.ui.blessingDraft;
        const panelOpen = w.ui.blessingPanel === true && !!w.run;
        const active = this.state.is('playing') || this.state.is('paused');
        const show = active && (!!draft || panelOpen);
        const layer = this.refs.blessing;
        if (!layer) return;
        layer.classList.toggle('is-visible', show);
        if (!show) {
            if (this.local.blessingSig !== '') {
                this.local.blessingSig = '';
                if (this.refs.blessingCard) this.refs.blessingCard.innerHTML = '';
            }
        } else {
            const sig = draft
                ? JSON.stringify({
                    m: 'draft', source: draft.source, depth: draft.depth, selected: draft.selectedId,
                    busy: draft.busy, error: draft.error, free: draft.rerollsLeft, ad: draft.adRerollsLeft,
                    extraAd: draft.extraAdUsed, extraEmber: draft.extraEmberUsed,
                    opts: draft.options.map((opt) => opt.uid), extras: draft.extras.map((opt) => opt.uid),
                })
                : JSON.stringify({
                    m: 'panel', runId: w.run?.runId || '', rev: w.run?.blessings?.revision || 0,
                    depth: w.run?.depth || 0,
                });
            if (sig !== this.local.blessingSig) {
                this.local.blessingSig = sig;
                this.refs.blessingCard.innerHTML = draft
                    ? this.blessingDraftHTML(draft, w)
                    : this.blessingPanelHTML(w);
            }
        }
        this.renderBlessingBar(w);
    }

    renderBlessingBar(w) {
        const bar = this.refs.blessingBar;
        if (!bar) return;
        const run = w.run;
        const show = !!run?.blessings && w.area === 'dungeon'
            && (this.state.is('playing') || this.state.is('paused'))
            && !w.ui.blessingDraft && !w.ui.blessingPanel;
        bar.classList.toggle('is-visible', show);
        if (!show) {
            if (this.local.blessingBarSig !== '') {
                this.local.blessingBarSig = '';
                bar.innerHTML = '';
            }
            return;
        }
        const sig = `${run.runId}:${run.blessings.revision}:${this.state.state}`;
        if (sig === this.local.blessingBarSig) return;
        this.local.blessingBarSig = sig;
        const snap = blessingSnapshot(run.blessings);
        if (!snap.count) {
            bar.innerHTML = '<span class="de-blessing-bar__label">回响祝福</span><span class="de-blessing-bar__empty">尚未获得 · 每层留意金色神殿</span>';
            return;
        }
        const chips = snap.list.slice(0, 6).map((entry) => {
            const title = entry.atoms.join(' / ');
            return `<button class="de-blessing-chip" data-action="blessingPanel" style="--rarity:${entry.color}" title="${esc(title)}">`
                + `<b>${esc(entry.name.slice(0, 1))}</b><span>${esc(entry.name)} ${romanRank(entry.rank)}</span></button>`;
        }).join('');
        const more = snap.count > 6 ? `<span class="de-blessing-chip de-blessing-chip--more">+${snap.count - 6}</span>` : '';
        const resonance = snap.resonances.length
            ? snap.resonances.map((r) => `<span class="de-blessing-resonance" style="color:${r.color}">${esc(r.name)} ${r.count}</span>`).join('')
            : '';
        bar.innerHTML = `<span class="de-blessing-bar__label">回响祝福</span>${chips}${more}${resonance}`;
    }

    blessingOptionCardHTML(opt, selected) {
        const rarity = esc(opt.rarityName || '');
        const tags = (opt.tags || []).map((tag) => `<span class="de-blessing-tag" style="color:${tag.color}">${esc(tag.name)}</span>`).join('');
        const atoms = (opt.atoms || []).map((line) => `<div class="de-blessing-card__atom">${esc(line)}</div>`).join('');
        const rankLine = opt.kind === 'upgrade'
            ? `升级 ${romanRank(opt.currentRank)} → ${romanRank(opt.rank)}`
            : `等级 ${romanRank(opt.rank)}`;
        return `<button class="de-blessing-card${selected ? ' is-selected' : ''}${opt.kind === 'upgrade' ? ' is-upgrade' : ''}" `
            + `data-action="blessingSelect" data-blessing-id="${esc(opt.uid)}" style="--rarity:${opt.color}">`
            + `<span class="de-blessing-card__rarity">${rarity}${opt.kind === 'upgrade' ? ' · 升级' : ''}</span>`
            + `<span class="de-blessing-card__name">${esc(opt.name)}</span>`
            + `<span class="de-blessing-card__tags">${tags}</span>`
            + `<span class="de-blessing-card__atoms">${atoms}</span>`
            + `<span class="de-blessing-card__rank">${rankLine}</span>`
            + `<span class="de-blessing-card__flavor">${esc(opt.flavor || '')}</span>`
            + '</button>';
    }

    blessingDraftHTML(draft, w) {
        const selected = draft.options.find((opt) => opt.uid === draft.selectedId);
        const busy = draft.busy === true;
        const camp = draft.source === 'camp';
        const paladin = draft.source === 'paladin';
        const noReroll = draft.noReroll === true;
        const ember = walletAmount(w.ui.paid?.wallet, 'currency', 'ember');
        const title = camp ? '选择一份回响祝福' : paladin ? '信仰牧歌 · 祝福祭坛' : '祝福神殿';
        const sub = camp
            ? `第 ${draft.depth} 层 · 本次远征的构筑起点`
            : paladin
                ? `第 ${draft.depth} 层 · 圣骑士祝福，选择后不可替换`
                : `第 ${draft.depth} 层 · 获取新祝福，或升级已有祝福`;
        const cards = draft.options.map((opt) => this.blessingOptionCardHTML(opt, opt.uid === draft.selectedId)).join('');
        const extras = draft.extras.length
            ? draft.extras.map((opt) => `<span class="de-blessing-extra__chip" style="color:${opt.color}">${esc(opt.name)}</span>`).join('')
            : '<span class="de-blessing-extra__empty">无</span>';
        const extraButtons = camp ? `
      <span class="de-blessing-extra__label">选中后可追加 · 余烬 ${ember}</span>
      <button class="de-btn de-btn--small" data-action="blessingExtraAd" ${busy || !selected || draft.extraAdUsed || draft.extraAdLimit <= 0 ? 'disabled' : ''}>看广告 +1${draft.extraAdUsed ? '（已领取）' : ''}</button>
      <button class="de-btn de-btn--small" data-action="blessingExtraEmber" ${busy || !selected || draft.extraEmberUsed || draft.extraEmberLimit <= 0 || draft.extraEmberAvailable === false ? 'disabled' : ''}>${draft.extraEmberAvailable === false ? '服务未配置' : `${draft.extraEmberCost ?? draft.cfg.extraEmberCost} 余烬 +1`}${draft.extraEmberUsed ? '（已领取）' : ''}</button>
      <span class="de-blessing-extra__chips">额外祝福：${extras}</span>` : '';
        const skip = camp
            ? `<button class="de-btn de-btn--ghost" data-action="blessingSkip" ${busy || draft.extraAdUsed || draft.extraEmberUsed ? 'disabled' : ''}>跳过</button>`
            : paladin
                ? ''
                : `<button class="de-btn de-btn--ghost" data-action="blessingClose" ${busy ? 'disabled' : ''}>稍后再来</button>`;
        const rerollButtons = noReroll ? '' : `
    <button class="de-btn de-btn--small" data-action="blessingRerollFree" ${busy || draft.rerollsLeft <= 0 ? 'disabled' : ''}>免费重随 ${draft.rerollsLeft}</button>
    <button class="de-btn de-btn--small" data-action="blessingRerollAd" ${busy || draft.adRerollsLeft <= 0 ? 'disabled' : ''}>广告重随 ${draft.adRerollsLeft}</button>`;
        const error = draft.error ? `<div class="de-blessing__error">${esc(draft.error)}</div>` : '';
        return `<div class="de-panel de-blessing-panel">
  <div class="de-panel__head">
    <div><div class="de-panel__title">${title}</div><div class="de-panel__sub">${esc(sub)}</div></div>
    ${camp || paladin ? '' : '<button class="de-panel__close" data-action="blessingClose" aria-label="关闭">×</button>'}
  </div>
  <div class="de-blessing-cards">${cards}</div>
  ${error}
  <div class="de-blessing-actions">
    ${rerollButtons}
    ${skip}
    <span class="de-panel__spacer"></span>
    <button class="de-btn de-btn--primary" data-action="blessingConfirm" ${busy || !selected ? 'disabled' : ''}>${camp ? '进入地牢' : '取得祝福'}</button>
  </div>
  <div class="de-blessing-extra">${extraButtons}</div>
  ${busy ? '<div class="de-blessing__busy">广告处理中，请稍候…</div>' : ''}
</div>`;
    }

    blessingPanelHTML(w) {
        const snap = blessingSnapshot(w.run?.blessings);
        const rows = snap.list.length
            ? snap.list.map((entry) => `<div class="de-blessing-row" style="--rarity:${entry.color}">
  <span class="de-blessing-row__name" style="color:${entry.color}">${esc(entry.name)} ${romanRank(entry.rank)}</span>
  <span class="de-blessing-row__rarity">${esc(entry.rarityName)} · 第 ${entry.acquiredDepth} 层获得</span>
  <span class="de-blessing-row__atoms">${entry.atoms.map((line) => `<span>${esc(line)}</span>`).join('')}</span>
</div>`).join('')
            : '<div class="de-panel__hint">本局尚未获得祝福。进入地牢前可选择一份，之后每层留意祝福神殿。</div>';
        const tagRows = Object.values(snap.tags || {}).map((tag) => {
            const next = tag.tier >= 2 ? '已满' : `${tag.count}/6`;
            return `<div class="de-blessing-tagrow"><span style="color:${tag.color}">${esc(tag.name)}</span><b>${next}</b></div>`;
        }).join('') || '<div class="de-panel__hint">还没有形成标签。</div>';
        const resonance = snap.resonances.length
            ? snap.resonances.map((r) => `<span class="de-blessing-resonance" style="color:${r.color}">${esc(r.name)} ${r.count}</span>`).join('')
            : '<span class="de-panel__hint">集齐 3 个同标签祝福即可共鸣。</span>';
        return `<div class="de-panel de-blessing-panel">
  <div class="de-panel__head">
    <div><div class="de-panel__title">本局构筑</div><div class="de-panel__sub">第 ${w.run?.depth || 0} 层 · 共 ${snap.count} 个回响祝福</div></div>
    <button class="de-panel__close" data-action="closeBlessingPanel" aria-label="关闭">×</button>
  </div>
  <div class="de-panel__grid">
    <div><div class="de-panel__section"><div class="de-panel__section-title">回响祝福</div>${rows}</div></div>
    <div>
      <div class="de-panel__section"><div class="de-panel__section-title">标签与共鸣</div>${tagRows}<div class="de-blessing-resonance-row">${resonance}</div></div>
      <div class="de-panel__section"><div class="de-panel__section-title">远征规则</div>
        <div class="de-panel__hint">祝福只在本次远征内生效，跨层保留。<br>地牢内无法返回营地；倒下后所有祝福消散。<br>金色祝福神殿可获取新祝福或升级已有祝福。</div>
      </div>
    </div>
  </div>
</div>`;
    }

    /** 简版目标卡：只读任务快照；教学未结束或 legacy 层不显示。 */
    renderQuestHud(run, profile) {
        const card = this.el.querySelector('#de-quest-card');
        if (!card) return;
        const snap = floorQuestSnapshot(run, profile);
        const show = snap.mode === 'full' && !!snap.main && snap.mainActive === true;
        card.classList.toggle('is-visible', show);
        if (!show) return;
        // 新玩家首局展开；已有存档默认折叠；玩家手动切换后以本次选择为准。
        const returning = (Number(profile?.level) || 1) > 1 || (Number(profile?.kills) || 0) > 0
            || (Number(profile?.maxDepth) || 1) > 1
            || (profile?.quest?.firstClears?.length || 0) > 0;
        const collapsed = this.local.questCardTouched === true
            ? this.local.questCardCollapsed === true
            : returning;
        card.classList.toggle('is-collapsed', collapsed);
        const toggle = this.el.querySelector('[data-ui-id="hud.questCardToggle"]');
        if (toggle) {
            const label = collapsed ? '展开任务面板' : '收起任务面板';
            toggle.textContent = collapsed ? '▸' : '▾';
            toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
            toggle.setAttribute('aria-label', label);
            toggle.title = label;
        }
        const steps = snap.main.steps || [];
        const done = steps.filter((step) => step.done === true).length;
        const progress = this.el.querySelector('#de-quest-progress');
        if (progress) progress.textContent = steps.length ? `${done}/${steps.length}` : '';
        const title = this.el.querySelector('#de-quest-title');
        if (title) title.textContent = snap.cleared ? `${snap.main.title} · 已通关` : snap.main.title;
        const rows = [];
        for (const step of snap.main.steps) {
            const value = step.required > 1 ? `${step.progress}/${step.required}` : (step.done ? '完成' : '');
            rows.push(`<div class="de-quest-row${step.done ? ' is-done' : ''}${step.locked ? ' is-locked' : ''}"><span class="de-quest-row__mark">${step.done ? '◆' : (step.locked ? '·' : '◇')}</span><span class="de-quest-row__label">${esc(step.label)}</span><span class="de-quest-row__value">${esc(value)}</span></div>`);
        }
        const acceptedSides = (snap.sides || []).filter((side) => side.accepted);
        for (const side of acceptedSides.slice(0, 2)) {
            const timer = this.sideTimerText(side);
            const v = side.done ? '完成' : (timer || `${side.progress}/${side.required}`);
            rows.push(`<div class="de-quest-row de-quest-row--side${side.done ? ' is-done' : ''}${side.dangerous ? ' is-danger' : ''}"><span class="de-quest-row__mark">${side.done ? '◆' : (side.dangerous ? '!' : '·')}</span><span class="de-quest-row__label">${side.dangerous ? '危险' : '支线'} · ${esc(side.title)}</span><span class="de-quest-row__value">${esc(v)}</span></div>`);
        }
        const offers = (snap.sides || []).filter((side) => side.offered || side.abandoned).length;
        if (offers > 0) {
            const dangerOffers = (snap.sides || []).filter((side) => (side.offered || side.abandoned) && side.dangerous).length;
            rows.push(`<div class="de-quest-row de-quest-row--side${dangerOffers ? ' is-danger' : ''}"><span class="de-quest-row__mark">${dangerOffers ? '!' : '·'}</span><span class="de-quest-row__label">${offers} 项支线可接${dangerOffers ? `（含 ${dangerOffers} 危险）` : ''}</span><span class="de-quest-row__value">按 O</span></div>`);
        }
        if (snap.pending.length) {
            rows.push(`<div class="de-quest-row de-quest-row--pending"><span class="de-quest-row__mark">◆</span><span class="de-quest-row__label">待领取奖励</span><span class="de-quest-row__value">${snap.pending.length} 项</span></div>`);
        }
        const list = this.el.querySelector('#de-quest-rows');
        const html = rows.join('');
        if (list && html !== this.local.questRowsHTML) {
            this.local.questRowsHTML = html;
            list.innerHTML = html;
        }
    }

    renderRadar(run) {
        const canvas = this.refs.radarCanvas;
        const ctx = this.refs.radarCtx;
        if (!canvas || !ctx || !run) return;
        const size = RADAR_SIZE;
        const dpr = Math.min(2, Math.max(1, Number(window.devicePixelRatio) || 1));
        const pixels = Math.round(size * dpr);
        if (canvas.width !== pixels || canvas.height !== pixels) {
            canvas.width = pixels;
            canvas.height = pixels;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size, size);
        const cx = size / 2;
        const cy = size / 2;
        const radius = size / 2 - 5;
        const player = run.player;
        const map = run.map;
        const scale = radius / RADAR_RANGE;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.clip();

        const bg = ctx.createRadialGradient(cx, cy, 3, cx, cy, radius);
        bg.addColorStop(0, 'rgba(12, 30, 24, 0.94)');
        bg.addColorStop(0.7, 'rgba(5, 14, 15, 0.92)');
        bg.addColorStop(1, 'rgba(2, 6, 9, 0.96)');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, size, size);

        if (map?.explored && map?.tiles) {
            const ptx = Math.floor(player.x / TILE);
            const pty = Math.floor(player.y / TILE);
            const reach = Math.ceil(RADAR_RANGE / TILE);
            const dot = Math.max(1.2, TILE * scale * 0.55);
            ctx.fillStyle = 'rgba(124, 166, 142, 0.24)';
            for (let ty = pty - reach; ty <= pty + reach; ty++) {
                if (ty < 0 || ty >= map.height) continue;
                for (let tx = ptx - reach; tx <= ptx + reach; tx++) {
                    if (tx < 0 || tx >= map.width) continue;
                    const index = ty * map.width + tx;
                    if (!map.explored[index] || map.tiles[index] !== 1) continue;
                    const wx = (tx + 0.5) * TILE;
                    const wy = (ty + 0.5) * TILE;
                    const rx = cx + (wx - player.x) * scale;
                    const ry = cy + (wy - player.y) * scale;
                    if (Math.hypot(rx - cx, ry - cy) > radius - 1) continue;
                    ctx.fillRect(rx - dot / 2, ry - dot / 2, dot, dot);
                }
            }
        }

        ctx.strokeStyle = 'rgba(201, 162, 39, 0.18)';
        ctx.lineWidth = 1;
        for (const ratio of [0.34, 0.67, 1]) {
            ctx.beginPath();
            ctx.arc(cx, cy, radius * ratio, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(201, 162, 39, 0.12)';
        ctx.beginPath();
        ctx.moveTo(cx - radius, cy);
        ctx.lineTo(cx + radius, cy);
        ctx.moveTo(cx, cy - radius);
        ctx.lineTo(cx, cy + radius);
        ctx.stroke();

        const sweep = ((run.elapsed || 0) * 0.0018) % (Math.PI * 2);
        const sweepGradient = ctx.createLinearGradient(
            cx, cy,
            cx + Math.cos(sweep) * radius,
            cy + Math.sin(sweep) * radius,
        );
        sweepGradient.addColorStop(0, 'rgba(138, 216, 255, 0)');
        sweepGradient.addColorStop(1, 'rgba(138, 216, 255, 0.30)');
        ctx.strokeStyle = sweepGradient;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(sweep) * radius, cy + Math.sin(sweep) * radius);
        ctx.stroke();

        const boss = run.boss;
        if (boss && !boss.dead && !run.bossKilled) {
            const markerRadius = radius - 9;
            const projection = projectRadar(player, boss, RADAR_RANGE, markerRadius);
            const bx = cx + projection.x;
            const by = cy + projection.y;
            const pulse = 1 + Math.sin((run.elapsed || 0) * 0.006) * 0.16;
            ctx.strokeStyle = 'rgba(255, 90, 75, 0.62)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(bx, by, 7.5 * pulse, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(255, 90, 75, 0.24)';
            ctx.beginPath();
            ctx.arc(bx, by, 6 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ff4f3f';
            ctx.save();
            ctx.translate(bx, by);
            ctx.rotate(projection.inside ? Math.PI / 4 : projection.angle);
            ctx.beginPath();
            if (projection.inside) {
                ctx.moveTo(0, -4.5);
                ctx.lineTo(4.5, 0);
                ctx.lineTo(0, 4.5);
                ctx.lineTo(-4.5, 0);
            } else {
                ctx.moveTo(8, 0);
                ctx.lineTo(0, -5);
                ctx.lineTo(-4, 0);
                ctx.lineTo(0, 5);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = '#ffd0c8';
            ctx.beginPath();
            ctx.arc(bx, by, 1.4, 0, Math.PI * 2);
            ctx.fill();
            const labelX = projection.inside ? bx : bx - Math.cos(projection.angle) * 10;
            const labelY = projection.inside ? by - 9 : by - Math.sin(projection.angle) * 10;
            ctx.fillStyle = '#ffb0a0';
            ctx.font = '8px "PingFang SC", "Microsoft YaHei", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText('BOSS', labelX, labelY);
        }

        ctx.save();
        ctx.translate(cx, cy);
        const facing = player.facing || { x: 0, y: 1 };
        ctx.rotate(Math.atan2(facing.y, facing.x));
        ctx.fillStyle = '#8ad8ff';
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-3, -3);
        ctx.lineTo(-3, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.restore();

        ctx.strokeStyle = 'rgba(201, 162, 39, 0.58)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(201, 162, 39, 0.82)';
        ctx.font = '8px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText('BOSS 雷达', cx, size - 3);
    }

    /* ------------------------------------------------------------------ */
    /* 目标实体指引：屏幕内贴头顶，屏幕外钉边缘并显示方向箭头              */
    /* ------------------------------------------------------------------ */

    /**
     * UI 低频刷新并入 GameApp 唯一主循环：目标指引 10Hz，挂起的 HUD 重绘按 90ms 合并。
     * 没有主循环端口时保留一条 10Hz 兜底 rAF，避免宿主差异导致 UI 不刷新。
     */
    startUiTick() {
        if (this.tickOff || this.tickFrame) return;
        const tick = () => {
            // 间隔统一用 performance.now；GameApp 传入的 (deltaMs, ts) 中 deltaMs 不能当时钟。
            const now = this.nowMs();
            if (this.local.pendingRender && now - (this.local.lastRenderAt || 0) >= 90) {
                this.renderAll();
            }
            if (now - (this.local.markerAt || 0) >= 50) {
                this.local.markerAt = now;
                this.updateTargetMarkers();
            }
        };
        if (this.frame) {
            this.tickOff = this.frame.add(tick);
            return;
        }
        const loop = (ts) => {
            this.tickFrame = requestAnimationFrame(loop);
            if (typeof document !== 'undefined' && document.hidden) return;
            tick();
        };
        this.tickFrame = requestAnimationFrame(loop);
    }

    /** 只收集当前需要玩家发现的本层实体；不读隐藏数据，也不改玩法。 */
    markerTargets(world) {
        const run = world.run;
        const profile = world.profile;
        if (!run || !profile || world.area !== 'dungeon') return [];
        const snap = floorQuestSnapshot(run, profile);
        // 与任务简卡一致：主线已激活才投影；不再单独挡进阶教学，避免「有目标卡无箭头」。
        if (snap.mode !== 'full' || snap.mainActive !== true) return [];
        const objects = run.interactables || [];
        const out = [];
        // 快照步骤只用于 UI 投影，不带 targetUid；真实对象身份从主目标读取。
        const mainTarget = findMainTarget(run);
        const finalSnap = (snap.main.steps || []).find((entry) => entry.key === 'final');
        let ritualIndex = 0;
        for (const step of mainTarget?.steps || []) {
            if (!step.targetUid || step.done) continue;
            if (step.key === 'boss' || step.group === 'boss') continue;
            const object = objects.find((entry) => entry.uid === step.targetUid);
            if (!object) continue;
            // 已交互完成不再指引；不可用但仍 idle 时仍显示方向（例如尚未探索到火盆格）。
            if (object.state === 'done') continue;
            if (step.key === 'final' || step.group === 'final') {
                if (finalSnap?.locked) continue;
                out.push({
                    id: 'final', kind: 'final', label: OBJECT_MARKER_LABELS[object.kind] || '回响残片',
                    x: object.x, y: object.y, height: 1.6,
                });
                continue;
            }
            out.push({
                id: `ritual${ritualIndex++}`, kind: 'ritual',
                label: OBJECT_MARKER_LABELS[object.kind] || '仪式目标',
                x: object.x, y: object.y, height: 1.9,
            });
        }
        if (run.boss && !run.boss.dead && !run.bossKilled) {
            out.push({
                id: 'boss', kind: 'boss', label: run.boss.name || '守门者',
                x: run.boss.x, y: run.boss.y, height: 2.5,
            });
        }
        const accepted = (snap.sides || []).filter((side) => side.accepted && !side.done);
        let sideIndex = 0;
        for (const side of accepted) {
            if (sideIndex >= 3) break;
            const object = objects.find((entry) => entry.role === 'side'
                && entry.ownerQuestUid === side.uid && entry.available === true && entry.state === 'idle');
            if (!object) continue;
            out.push({
                id: `side${sideIndex++}`, kind: 'side', label: side.title || '支线目标',
                x: object.x, y: object.y, height: 1.7,
            });
        }
        return out.slice(0, 8);
    }

    clearTargetMarkers() {
        if (!this.refs.markers) return;
        for (const node of this.local.markerNodes.values()) node.remove();
        this.local.markerNodes.clear();
        this.refs.markers.classList.remove('is-visible');
        this.local.markerSnapshot = {
            visible: false, count: 0, edge: 0, onscreen: 0,
            ritual: 0, boss: 0, final: 0, side: 0,
            hasEdge: false, hasOnscreen: false, labels: '',
        };
    }

    /** 世界坐标 → 屏幕坐标；3D 投影失败时用 run 相机做 2D 回退。 */
    projectMarkerScreen(run, x, y, height) {
        if (typeof this.projectScreen === 'function') {
            const point = this.projectScreen(run, x, y, height);
            if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) return point;
        }
        const cam = run?.camera || run?.player;
        if (!run || !cam) return null;
        const width = Math.max(1, this.el.clientWidth || window.innerWidth || 1);
        const heightPx = Math.max(1, this.el.clientHeight || window.innerHeight || 1);
        return {
            x: width / 2 + x - cam.x,
            y: heightPx / 2 + y - cam.y,
            visible: true,
            width,
            height: heightPx,
        };
    }

    /** 每帧只更新少量绝对定位节点；不参与玩法，不写任务/奖励。 */
    updateTargetMarkers() {
        if (!this.refs.markers) return;
        const world = this.store.get();
        const run = world.run;
        const canShow = !!run && !!world.profile && world.area === 'dungeon'
            && (this.state.is('playing') || this.state.is('paused')) && !world.ui.openPanel
            && !(run.player && (run.player.dead || run.player.hp <= 0));
        const targets = canShow ? this.markerTargets(world) : [];
        if (!targets.length) {
            this.clearTargetMarkers();
            return;
        }
        const width = Math.max(1, this.el.clientWidth || window.innerWidth || 1);
        const heightPx = Math.max(1, this.el.clientHeight || window.innerHeight || 1);
        const compact = heightPx < 520;
        const safe = this.local.safeInsets || {};
        const bounds = {
            left: 20 + (safe.left || 0),
            right: width - 20 - (safe.right || 0),
            top: compact ? 96 : 92,
            // 避开底部生命/法力与经验条；安全区有值时再抬高手势区。
            bottom: heightPx - (compact ? 82 : 28) - (safe.bottom || 0),
        };
        const cx = width / 2;
        const cy = heightPx / 2;
        const player = run.player;
        const seen = new Set();
        let edgeCount = 0;
        let onscreenCount = 0;
        let ritualCount = 0;
        let bossCount = 0;
        let finalCount = 0;
        let sideCount = 0;
        const labels = [];
        for (const target of targets) {
            const nodeId = target.id;
            if (seen.has(nodeId)) continue;
            seen.add(nodeId);
            let node = this.local.markerNodes.get(nodeId);
            if (!node) {
                node = document.createElement('div');
                node.className = 'de-target-marker';
                node.dataset.uiId = `hud.objectiveMarker.${nodeId}`;
                node.innerHTML = '<span class="de-target-marker__arrow" aria-hidden="true"></span>'
                    + '<span class="de-target-marker__glyph" aria-hidden="true"></span>'
                    + '<span class="de-target-marker__label"></span>'
                    + '<span class="de-target-marker__dist"></span>';
                this.refs.markers.appendChild(node);
                this.local.markerNodes.set(nodeId, node);
            }
            const projected = this.projectMarkerScreen(run, target.x, target.y, target.height);
            const inside = !!projected && projected.visible
                && projected.x >= bounds.left && projected.x <= bounds.right
                && projected.y >= bounds.top && projected.y <= bounds.bottom;
            let screenX;
            let screenY;
            let angle = 0;
            if (inside) {
                screenX = projected.x;
                screenY = projected.y;
                onscreenCount++;
            } else {
                let dx = 0;
                let dy = 0;
                // 相机后方的点会被透视投影镜像到屏幕另一侧；只有真实位于相机深度内的投影
                // 才可用于屏幕方向，否则改用玩家到目标的世界方向（与固定镜头轴向一致）。
                if (projected && projected.visible && Number.isFinite(projected.x) && Number.isFinite(projected.y)) {
                    dx = projected.x - cx;
                    dy = projected.y - cy;
                }
                if (!dx && !dy && player) {
                    dx = target.x - player.x;
                    dy = target.y - player.y;
                }
                if (!dx && !dy) dy = 1;
                const len = Math.hypot(dx, dy) || 1;
                dx /= len;
                dy /= len;
                // 从画面中心向目标方向射出，与安全边界求交；不把 3D 深度当入屏。
                const tx = dx > 0 ? (bounds.right - cx) / dx : dx < 0 ? (bounds.left - cx) / dx : Infinity;
                const ty = dy > 0 ? (bounds.bottom - cy) / dy : dy < 0 ? (bounds.top - cy) / dy : Infinity;
                const t = Math.min(tx, ty);
                screenX = cx + dx * (Number.isFinite(t) ? t : 0);
                screenY = cy + dy * (Number.isFinite(t) ? t : 0);
                angle = Math.atan2(dy, dx);
                edgeCount++;
            }
            const color = OBJECT_MARKER_COLORS[target.kind] || '#f2d45c';
            const glyph = node.querySelector('.de-target-marker__glyph');
            const label = node.querySelector('.de-target-marker__label');
            const dist = node.querySelector('.de-target-marker__dist');
            if (glyph.textContent !== OBJECT_MARKER_GLYPHS[target.kind]) {
                glyph.textContent = OBJECT_MARKER_GLYPHS[target.kind] || '◆';
            }
            if (label.textContent !== target.label) label.textContent = target.label;
            const tiles = player ? Math.max(1, Math.round(Math.hypot(target.x - player.x, target.y - player.y) / TILE)) : 0;
            const distText = tiles ? `${tiles} 格` : '';
            if (dist.textContent !== distText) dist.textContent = distText;
            node.style.color = color;
            node.style.left = `${Math.round(screenX)}px`;
            node.style.top = `${Math.round(screenY)}px`;
            node.style.setProperty('--marker-angle', `${angle}rad`);
            node.classList.toggle('is-edge', !inside);
            node.dataset.markerKind = target.kind;
            node.dataset.markerLabel = target.label;
            labels.push(`${target.kind}:${target.label}`);
            if (target.kind === 'ritual') ritualCount++;
            else if (target.kind === 'boss') bossCount++;
            else if (target.kind === 'final') finalCount++;
            else if (target.kind === 'side') sideCount++;
        }
        for (const [id, node] of this.local.markerNodes) {
            if (seen.has(id)) continue;
            node.remove();
            this.local.markerNodes.delete(id);
        }
        this.refs.markers.classList.add('is-visible');
        this.local.markerSnapshot = {
            visible: true,
            count: targets.length,
            edge: edgeCount,
            onscreen: onscreenCount,
            ritual: ritualCount,
            boss: bossCount,
            final: finalCount,
            side: sideCount,
            hasEdge: edgeCount > 0,
            hasOnscreen: onscreenCount > 0,
            labels: labels.join('|').slice(0, 240),
        };
    }

    markerSnapshot() {
        return this.local.markerSnapshot || {
            visible: false, count: 0, edge: 0, onscreen: 0,
            ritual: 0, boss: 0, final: 0, side: 0,
            hasEdge: false, hasOnscreen: false, labels: '',
        };
    }

    renderSkillBar(profile, run, w) {
        const cls = getClass(profile.classId);
        const shownRank = (skill) => skillShownRank(profile, skill, run.stats);
        const scrollIcon = artUrl('consumable_town_portal');
        if (this.builtClass !== profile.classId) {
            this.builtClass = profile.classId;
            const keys = ['1', '2', '3', '4'];
            const branchIdFor = (skill) => (run.skillBranches && run.skillBranches[skill.id]) || DEFAULT_BRANCH_ID;
            const aimable = (skill) => skillAimable(skill, branchIdFor(skill));
            // 学习按钮与施法按钮是兄弟节点，不进入技能拖拽/松手施法路径。
            const upgradeButton = (s, i, prefix) => `<button type="button" class="de-skill-upgrade" data-action="spendSkill" data-skill-id="${s.id}" data-upgrade-index="${i}" data-ui-id="${prefix}.skillUpgrade.${i}" hidden aria-label="学习${esc(s.name)}"><span aria-hidden="true">+</span></button>`;
            const buildBranch = (s) => getBranchDef(s, (run.skillBranches && run.skillBranches[s.id]) || DEFAULT_BRANCH_ID);
            const buildDetail = (s) => describeSkillText(s, buildBranch(s), shownRank(s), run.stats, profile.level);
            this.refs.skillBar.innerHTML = cls.skills.map((s, i) => `
<div class="de-skill-control">
${upgradeButton(s, i, 'hud')}
<button class="de-skill-slot" data-action="cast" data-index="${i}" data-skill-trigger data-skill-index="${i}" data-skill-aim="${aimable(s)}" data-skill-name="${esc(s.name)}" data-ui-id="hud.skill.${i}" title="${esc(buildBranch(s).name || s.name)}\n${esc(buildDetail(s))}">
  <span class="de-skill-slot__key">${keys[i]}</span>
  <span class="de-skill-slot__icon">${skillArtHTML(profile.classId, s)}</span>
  <span class="de-skill-slot__rank">${shownRank(s)}</span>
  <span class="de-skill-slot__cd" data-cd="${s.id}"></span>
</button></div>`).join('') + `
  <div class="de-potions">
    <button class="de-potion-slot" data-action="usePotion" data-kind="hp" data-ui-id="hud.potionHp" title="治疗药水（Z）"><span class="de-potion-slot__key">Z</span><span class="de-potion-slot__icon" style="color:#ef5b4e">♥</span><span class="de-potion-slot__count" id="de-hp-count"></span></button>
    <button class="de-potion-slot" data-action="usePotion" data-kind="mp" data-ui-id="hud.potionMp" title="法力药水（X）"><span class="de-potion-slot__key">X</span><span class="de-potion-slot__icon" style="color:#5b9bff">◆</span><span class="de-potion-slot__count" id="de-mp-count"></span></button>
    <button class="de-potion-slot" data-action="useTownScroll" data-ui-id="hud.townScroll" title="回程卷轴（T）：保留进度返回营地"><span class="de-potion-slot__key">T</span>${scrollIcon ? `<img class="de-potion-slot__icon" src="${scrollIcon}" alt="" draggable="false">` : '<span class="de-potion-slot__icon" style="color:#b68cff">⌂</span>'}<span class="de-potion-slot__count" id="de-scroll-count"></span></button>
  </div>`;
            this.refs.mobileSkills.innerHTML = cls.skills.map((s, i) => `
<button class="de-mobile-skill" data-action="cast" data-index="${i}" data-skill-trigger data-skill-index="${i}" data-skill-aim="${aimable(s)}" data-skill-name="${esc(s.name)}" data-mobile-skill="${i}" data-ui-id="controls.skill.${i}" title="${esc(s.name)}"><span class="de-mobile-skill__icon">${skillArtHTML(profile.classId, s)}</span><span class="de-mobile-skill__rank">${shownRank(s)}</span><span class="de-skill-slot__cd de-mobile-skill__cd" data-cd="${s.id}"></span></button>`).join('')
                + cls.skills.map((s, i) => upgradeButton(s, i, 'controls')).join('');
            this.refs.skillBtns = Array.from(this.refs.mobileSkills.querySelectorAll('[data-mobile-skill]'));
        }
        // 更新冷却、等级及即时学习/升级入口；冷却不影响加点。
        const now = w.view.time || 0;
        let hasUpgrades = false;
        cls.skills.forEach((s, i) => {
            const rank = profile.skills[s.id] || 0;
            const shown = shownRank(s);
            const canAdd = profile.skillPoints > 0 && profile.level >= s.unlock && rank < s.maxRank;
            hasUpgrades = hasUpgrades || canAdd;
            const label = `${rank > 0 ? '升级' : '学习'}${s.name}（${rank} → ${rank + 1}，消耗 1 技能点）`;
            [this.refs.skillBar, this.refs.mobileSkills].forEach((bar) => {
                const plus = bar.querySelector(`[data-upgrade-index="${i}"]`);
                if (!plus) return;
                plus.hidden = !canAdd;
                plus.disabled = !canAdd;
                plus.title = label;
                plus.setAttribute('aria-label', label);
            });
            const left = Math.max(0, (run.player.skillCd[s.id] || 0) - now);
            const slot = this.refs.skillBar.querySelector(`[data-ui-id="hud.skill.${i}"]`);
            if (slot) {
                slot.classList.toggle('is-locked', rank <= 0 || profile.level < s.unlock);
                slot.querySelector('.de-skill-slot__rank').textContent = shown;
                const hudBranchId = (run.skillBranches && run.skillBranches[s.id]) || DEFAULT_BRANCH_ID;
                const hudBranch = getBranchDef(s, hudBranchId);
                const detail = describeSkillText(s, hudBranch, shown, run.stats, profile.level);
                slot.title = `${hudBranch.name || s.name}${rank > 0 && shown > rank ? `（基础 ${rank} + 装备 ${shown - rank} 级）` : ''}\n${detail}`;
                slot.dataset.skillAim = skillAimable(s, hudBranchId) ? 'true' : 'false';
                this.renderSkillCooldown(slot, s, left);
            }
            const mSlot = this.refs.mobileSkills.querySelector(`[data-ui-id="controls.skill.${i}"]`);
            if (mSlot) {
                mSlot.classList.toggle('is-locked', rank <= 0 || profile.level < s.unlock);
                const r = mSlot.querySelector('.de-mobile-skill__rank');
                if (r) r.textContent = shown;
                mSlot.dataset.skillAim = skillAimable(s, (run.skillBranches && run.skillBranches[s.id]) || DEFAULT_BRANCH_ID) ? 'true' : 'false';
                this.renderSkillCooldown(mSlot, s, left);
            }
        });
        this.refs.mobileSkills.classList.toggle('has-upgrades', hasUpgrades);
        const hp = this.el.querySelector('#de-hp-count');
        if (hp) hp.textContent = profile.potions.hp || 0;
        const mp = this.el.querySelector('#de-mp-count');
        if (mp) mp.textContent = profile.potions.mp || 0;
        const scroll = this.el.querySelector('#de-scroll-count');
        if (scroll) scroll.textContent = profile.townScrolls || 0;
    }

    renderSkillCooldown(slot, skill, left) {
        const cd = slot.querySelector('[data-cd]');
        if (!cd) return;
        const cooling = left > 0;
        const seconds = (Math.ceil(left / 100) / 10).toFixed(1);
        slot.classList.toggle('is-cooling', cooling);
        slot.setAttribute('aria-disabled', cooling || slot.classList.contains('is-locked') ? 'true' : 'false');
        slot.setAttribute('aria-label', cooling ? `${skill.name}，冷却剩余 ${seconds} 秒` : skill.name);
        cd.classList.toggle('is-visible', cooling);
        cd.textContent = cooling ? seconds : '';
    }

    renderMobileControls(profile, run, w) {
        const cls = getClass(profile.classId);
        this.refs.skillBtns.forEach((btn, i) => {
            const s = cls.skills[i];
            if (!s) return;
            const rank = profile.skills[s.id] || 0;
            btn.classList.toggle('is-locked', rank <= 0 || profile.level < s.unlock);
            const icon = btn.querySelector('.de-mobile-skill__icon');
            if (icon && !icon.querySelector('img')) icon.textContent = s.icon;
            const r = btn.querySelector('.de-mobile-skill__rank');
            if (r) r.textContent = skillShownRank(profile, s, run.stats);
        });
    }

    /* ------------------------------------------------------------------ */
    /* 面板                                                               */
    /* ------------------------------------------------------------------ */

    panelSignature(panel, w) {
        const p = w.profile;
        if (!p) return panel;
        const inv = p.inventory.map((i) => `${i.id}:${i.stack || 1}:${i.durability || 0}`).join(',');
        const equip = EQUIP_SLOTS.map((s) => {
            const item = p.equipment[s];
            return item ? `${item.id}:${item.durability || 0}` : '';
        }).join(',');
        const bear = Object.values(p.bearEquipment || {}).map((item) => item ? `${item.id}:${item.durability || 0}` : '').join(',');
        const stash = p.stash.map((i) => i.id).join(',');
        const stock = (w.ui.shopStock || []).map((i) => i?.id || '').join(',');
        const paid = w.ui.paid || {};
        const ads = w.ui.ads || {};
        const lb = w.ui.leaderboard || {};
        // 平台分页对象可能包含头像等大字段，签名只保留本页展示所需值。
        const lbScores = CHALLENGE_BOARDS.map((board) => {
            const entry = lb.myScores?.[board.id] || null;
            const score = entry?.score || null;
            return `${board.id}:${entry?.ok === true ? 1 : 0}:${score?.score ?? ''}:${score?.scoreDisplay || ''}:${entry?.message || ''}`;
        }).join(',');
        const paidItems = (paid.wallet?.items || []).map((i) => `${i.kind}:${i.key}:${i.amount}:${i.expiresAt || ''}`).join(',');
        const paidCatalog = (paid.catalog || []).map((i) => `${i.kind}:${i.code}:${i.version}`).join(',');
        // 只有目标/营地面板需要逐层任务快照；角色/背包等面板不必为签名序列化整份任务。
        const floor = w.run && (panel === 'quest' || panel === 'camp')
            ? JSON.stringify(floorQuestSnapshot(w.run, p)) : '';
        return [
            panel, w.ui.panelRev, this.local.selectedItemId, this.local.selectedSlot, this.local.campTab,
            this.local.socketTargetId, p.level, p.gold, p.skillPoints, p.maxDepth, p.selectedDepth,
            w.meta.maxSlots || 3, w.meta.characterSlotBonus || 0,
            inv, equip, bear, stash, stock, JSON.stringify(w.ui.cube || []), w.ui.cubeRecipe?.type || '',
            JSON.stringify(p.stackInventory || {}), this.local.stashTab,
            (p.itemCodex?.uniques || []).length, (p.itemCodex?.sets || []).length, p.ember?.xp || 0,
            p.weekly?.cycleStart || 0, JSON.stringify(p.weekly?.progress || {}), (p.weekly?.claimed || []).join(','),
            w.area || '', w.camp?.nearStation || '', w.ui.panelReturn || '',
            w.ui.codexPage || 0, w.ui.codexHistoryPage || 0, w.ui.codexReturn || '',
            this.local.claimFeedback?.text || '', this.local.claimFeedback?.ok === true ? 1 : 0,
            w.run?.depth || 0, w.run?.runId || '', w.ui.campAccess ? 1 : 0,
            w.runCheckpoint?.depth || 0, w.runCheckpoint?.savedAt || 0,
            lb.loading ? 1 : 0, lb.loadedAt || 0, lb.error || '', lb.opening || '',
            lbScores,
            lb.lastSubmit?.at || 0, lb.lastSubmit?.status || '', lb.lastSubmit?.message || '',
            JSON.stringify(w.ui.finale || null),
            paid.ready ? 1 : 0, paid.starting ? 1 : 0, paid.busy ? 1 : 0, paid.error || '',
            paid.pendingOrder || '', paid.wallet?.revision || 0, paidItems, paidCatalog,
            this.local.paidService.lowRuneCode, this.local.paidService.craftSlot,
            this.local.paidService.craftBase, this.local.emberTab, paid.lastService?.at || 0,
            ads.ready ? 1 : 0, ads.busy ? 1 : 0, ads.count || 0, ads.limit || 0,
            ads.last?.status || '', ads.last?.message || '', JSON.stringify(p.echoHandbook || null), floor,
            JSON.stringify(p.subAttributes || {}),
            (this.worldSystem?.sharedStash || []).map((i) => i.id).join(','),
            JSON.stringify(p.settings?.floating || {}),
            p.settings?.autoCloudUpload !== false ? 1 : 0,
            this.worldSystem?.cloud?.status || '', this.worldSystem?.cloud?.authed ? 1 : 0,
            this.worldSystem?.cloud?.lastUploadAt || 0, this.worldSystem?.cloud?.message || '',
        ].join('|');
    }

    /** 打开技能详情悬浮窗；内容取 characterHTML 渲染时缓存的同源数据。 */
    showSkillPop(skillId) {
        const html = this.local.skillPopups?.[skillId];
        if (!html || !this.refs.skillPop) return;
        this.refs.skillPopCard.innerHTML = `<button class="de-skill-pop__close" data-skill-pop-close aria-label="关闭详情">×</button>${html}`;
        this.refs.skillPop.style.display = 'flex';
        this.local.openSkillId = skillId;
    }

    hideSkillPop() {
        if (!this.refs.skillPop) return;
        this.refs.skillPop.style.display = 'none';
        // 已装配分支发生变化时缓存会失效；关闭时清掉，避免下次点击展示旧数据。
        if (this.refs.skillPopCard) this.refs.skillPopCard.innerHTML = '';
        this.local.openSkillId = null;
    }

    /* ---------------------- 40 级后副属性加点悬浮窗 ---------------------- */

    sharedStashList() {
        const stash = this.worldSystem?.sharedStash;
        return Array.isArray(stash) ? stash : [];
    }

    /** 当前余烬目录里的副属性洗点报价：只读目录，不写死价格；目录无该 code 视为未开放。 */
    subAttrRespecInfo(w) {
        const paid = w.ui.paid || {};
        const balance = walletAmount(paid.wallet, 'currency', 'ember');
        const product = (paid.catalog || [])
            .find((item) => item.kind === 'exchange' && item.code === SUB_ATTR_RESPEC_CODE);
        if (!product) return { open: false, cost: 0, balance };
        const rawCost = (product.costs || [])
            .filter((item) => item.kind === 'currency' && item.key === 'ember')
            .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const cost = rawCost > 0 ? rawCost : SUB_ATTR_RESPEC_FALLBACK_COST;
        return { open: true, cost, balance };
    }

    showAttrPop() {
        if (!this.refs.attrPop) return;
        this.local.attrPopOpen = true;
        this.renderAttrPop();
    }

    /** 原地重建副属性浮窗内容（保持打开与滚动位置），用于加点/洗点/支付状态变化后的刷新。 */
    renderAttrPop() {
        const pop = this.refs.attrPop;
        const card = this.refs.attrPopCard;
        if (!pop || !card) return;
        const w = this.store.get();
        if (!this.local.attrPopOpen || !w.profile) {
            this.hideAttrPop();
            return;
        }
        const scroll = card.scrollTop;
        card.innerHTML = `<button class="de-attr-pop__close" data-attr-pop-close aria-label="关闭副属性加点">×</button>${this.attrPopHTML(w)}`;
        pop.style.display = 'flex';
        card.scrollTop = scroll;
    }

    hideAttrPop() {
        this.local.attrPopOpen = false;
        if (this.refs.attrPop) this.refs.attrPop.style.display = 'none';
        if (this.refs.attrPopCard) this.refs.attrPopCard.innerHTML = '';
    }

    showSellPop() {
        if (!this.refs.sellPop) return;
        this.local.sellPopOpen = true;
        this.renderSellPop();
    }

    /** 原地重建出售设定浮窗内容（保持打开），用于开关切换后的刷新。 */
    renderSellPop() {
        const pop = this.refs.sellPop;
        const card = this.refs.sellPopCard;
        if (!pop || !card) return;
        const w = this.store.get();
        if (!this.local.sellPopOpen || !w.profile) {
            this.hideSellPop();
            return;
        }
        card.innerHTML = `<button class="de-sell-pop__close" data-sell-pop-close aria-label="关闭出售设定">×</button>${this.sellPopHTML(w)}`;
        pop.style.display = 'flex';
    }

    hideSellPop() {
        this.local.sellPopOpen = false;
        if (this.refs.sellPop) this.refs.sellPop.style.display = 'none';
        if (this.refs.sellPopCard) this.refs.sellPopCard.innerHTML = '';
    }

    sellPopHTML(w) {
        const sell = sanitizeSellSettings(w.profile?.settings?.sell);
        const rows = SELL_RARITY_GROUPS.map((g) => {
            const on = !!sell.rarities[g.id];
            return `<div class="de-setting-row" data-ui-id="settings.sell.${g.id}">
  <div class="de-setting-row__text"><b style="color:${g.color}">${esc(g.name)}</b><span>${esc(g.desc)}</span></div>
  <button class="de-setting-toggle ${on ? 'is-on' : ''}" data-action="toggleSellRarity" data-group-id="${g.id}" aria-pressed="${on}" title="${on ? '点击改为保留' : '点击改为出售'}">${on ? '卖' : '留'}</button>
</div>`;
        }).join('');
        const classOn = sell.classOnly;
        return `<div class="de-sell-pop__head">
  <div class="de-sell-pop__title">出售设定</div>
  <div class="de-sell-pop__sub">一键出售按下面的筛选条件批量处理</div>
</div>
<div class="de-setting-rows">${rows}</div>
<div class="de-setting-row" data-ui-id="settings.sell.classOnly">
  <div class="de-setting-row__text"><b>仅出售职业不可用</b><span>开启后，只卖当前职业无法装备的武器 / 盾牌；职业可用的一律保留</span></div>
  <button class="de-setting-toggle ${classOn ? 'is-on' : ''}" data-action="toggleSellClassOnly" aria-pressed="${classOn}" title="${classOn ? '点击关闭' : '点击开启'}">${classOn ? '开' : '关'}</button>
</div>
<div class="de-panel__hint" style="margin-top:8px">符文、宝石、符文之语、世界之石强化与教学材料永不批量出售。</div>`;
    }

    attrPopHTML(w) {
        const p = w.profile;
        const start = subAttrStartLevel();
        const allocated = allocatedSubAttrPoints(p);
        const available = availableSubAttrPoints(p);
        const assigned = p.subAttributes || {};
        const groups = SUB_ATTRIBUTE_GROUPS.map((group) => {
            const rows = SUB_ATTRIBUTES.filter((def) => def.group === group).map((def) => {
                const points = Math.max(0, Math.min(def.maxPoints, Math.round(Number(assigned[def.id]) || 0)));
                const full = points >= def.maxPoints;
                const canAdd = !full && available > 0;
                const reason = full ? '已达上限' : (available > 0 ? '投入 1 点' : '没有剩余副属性点');
                const current = points > 0 ? subAttrEffectText(def, points) : '尚未投入';
                return `<div class="de-attr-row" data-ui-id="subattr.row.${def.id}">
  <div class="de-attr-row__info">
    <div class="de-attr-row__name">${esc(def.name)} <span class="de-attr-row__pts">${points}/${def.maxPoints}</span></div>
    <div class="de-attr-row__effect">每点 ${esc(subAttrEffectText(def, 1))} · 当前 ${esc(current)}</div>
  </div>
  <button class="de-attr-row__plus" data-action="spendSubAttr" data-attr-key="${def.id}" data-ui-id="subattr.plus.${def.id}" ${canAdd ? '' : 'disabled'} title="${esc(reason)}">+</button>
</div>`;
            }).join('');
            return `<div class="de-attr-pop__section-title">${esc(group)}</div>${rows}`;
        }).join('');
        const paid = w.ui.paid || {};
        const respec = this.subAttrRespecInfo(w);
        let respecNote = '';
        if (allocated <= 0) respecNote = '没有已分配副属性点，无需洗点。';
        else if (!paid.ready) respecNote = '内购服务尚未就绪，请稍后重试。';
        else if (!respec.open) respecNote = '当前渠道暂未开放余烬洗点。';
        else if (respec.balance < respec.cost) respecNote = `余烬币不足，需要 ${respec.cost}（持有 ${respec.balance}）。`;
        else if (paid.busy) respecNote = '支付处理中，请稍候…';
        const respecBlocked = allocated <= 0 || !paid.ready || !respec.open || respec.balance < respec.cost || paid.busy;
        const priceLabel = respec.open ? respec.cost : SUB_ATTR_RESPEC_FALLBACK_COST;
        const respecTitle = respecNote || `清空全部 ${allocated} 点已分配副属性并全额返还，消耗 ${respec.cost} 余烬币`;
        const capTotal = SUB_ATTRIBUTES.reduce((sum, def) => sum + def.maxPoints, 0);
        return `<div class="de-attr-pop__head">
  <div class="de-attr-pop__title">副属性加点</div>
  <div class="de-attr-pop__sub">Lv.${p.level} · 剩余副属性点 ${available} · ${start} 级后每级 +1（技能点不再溢出）</div>
</div>
<div class="de-attr-pop__list">${groups}</div>
<div class="de-attr-respec">
  <div class="de-attr-respec__info">
    <div>洗点返还已分配的 ${allocated} 点</div>
    <div class="de-attr-respec__wallet">持有 ${respec.balance} 余烬币</div>
  </div>
  <button class="de-btn de-btn--small de-attr-respec__btn" data-action="respecSubAttr" data-ui-id="subattr.respecBtn" ${respecBlocked ? 'disabled' : ''} title="${esc(respecTitle)}">洗点（${priceLabel} 余烬币）</button>
</div>
${respecNote ? `<div class="de-attr-respec__note">${esc(respecNote)}</div>` : ''}
<div class="de-attr-pop__hint">点数由等级推导：${start} 级起每升 1 级获得 1 点副属性点，已分配合计上限 ${capTotal} 点；洗点只消耗余烬币，并全额返还。</div>`;
    }

    renderPanel(force = false) {
        const w = this.store.get();
        const panel = w.ui.openPanel;
        const panelVisible = !!panel && !!w.profile && !this.state.is('menu') && !this.state.is('gameOver');
        // 面板重绘会重建技能行（缓存随之刷新）；关闭任何已打开的悬浮窗，避免展示过期数值。
        if (this.local.openSkillId) this.hideSkillPop();
        // 副属性浮窗：角色面板内操作（加点/洗点）时保持打开并原地刷新；换面板或面板关闭时收起。
        if (this.local.attrPopOpen && !(panelVisible && panel === 'character')) this.hideAttrPop();
        // 出售设定浮窗：背包/营地面板内操作时保持打开；换面板或面板关闭时收起。
        if (this.local.sellPopOpen && !(panelVisible && (panel === 'inventory' || panel === 'camp'))) this.hideSellPop();
        const layer = this.refs.panelLayer;
        const shopVisible = panel === 'camp' && w.profile && !this.state.is('menu') && !this.state.is('gameOver');
        const shop = shopVisible && ['merchant', 'ember'].indexOf(this.local.campTab) >= 0 ? this.local.campTab : '';
        // 以实际面板访问为边界；商人/余烬商店共用招呼，每趟营地只播一次（见 AudioMixer.setShop）。
        this.audio?.setShop(shop);
        if (!panel || !w.profile || this.state.is('menu') || this.state.is('gameOver')) {
            layer.classList.remove('is-visible');
            layer.innerHTML = '';
            this.local.panelSig = '';
            return;
        }
        const sig = this.panelSignature(panel, w);
        if (!force && sig === this.local.panelSig) return;
        this.local.panelSig = sig;
        let inner = '';
        if (panel === 'inventory') inner = this.inventoryHTML(w);
        else if (panel === 'character') inner = this.characterHTML(w);
        else if (panel === 'camp') inner = this.campHTML(w);
        else if (panel === 'quest') inner = this.questHTML(w);
        else if (panel === 'finale') inner = this.finaleHTML(w);
        else if (panel === 'codex') inner = this.codexHTML(w);
        else if (panel === 'collection') inner = this.collectionHTML(w);
        else if (panel === 'help') inner = this.helpHTML();
        else if (panel === 'settings') inner = this.settingsHTML(w);
        else inner = this.helpHTML();
        const panelBg = artUrl('ui_panel_bg');
        const prevScroll = this.capturePanelScrollState(layer);
        // 新手引导卡片由 tutorialUI 持有并插在面板头部下方。面板整块重建时先摘下它，
        // 新面板插入后再放回原位；否则重建瞬间面板高度缩水，scrollTop 会被浏览器夹到 0。
        const tutorialCard = layer.querySelector('[data-ui-id="tutorial.guide"]');
        if (tutorialCard && tutorialCard.parentNode) tutorialCard.parentNode.removeChild(tutorialCard);
        layer.innerHTML = `<div class="de-panel" data-ui-id="panel.${panel}"${panelBg ? ` style="--panel-art:url('${panelBg}')"` : ''}>${inner}</div>`;
        layer.classList.add('is-visible');
        const nextPanel = layer.querySelector('.de-panel');
        if (tutorialCard && nextPanel) {
            const head = nextPanel.querySelector('.de-panel__head');
            nextPanel.insertBefore(tutorialCard, head ? head.nextSibling : nextPanel.firstChild);
        }
        if (prevScroll && nextPanel && nextPanel.dataset.uiId === prevScroll.uiId) {
            this.restorePanelScrollState(nextPanel, prevScroll);
        }
        if (this.local.attrPopOpen) this.renderAttrPop();
        if (this.local.sellPopOpen) this.renderSellPop();
    }

    capturePanelScrollState(layer) {
        const panel = layer.querySelector('.de-panel');
        if (!panel) return null;
        const scrolls = {};
        if (panel.scrollTop > 0) scrolls[''] = panel.scrollTop;
        // 面板内所有带 uiId 的滚动容器统一记录，避免新增子列表时漏掉。
        for (const node of panel.querySelectorAll('[data-ui-id]')) {
            if (node.scrollTop > 0) scrolls[node.dataset.uiId] = node.scrollTop;
        }
        return { uiId: panel.dataset.uiId || '', panel: panel.scrollTop, scrolls };
    }

    restorePanelScrollState(panel, state) {
        const seq = (this.local.scrollRestoreSeq = (this.local.scrollRestoreSeq || 0) + 1);
        const apply = () => {
            if (seq !== this.local.scrollRestoreSeq) return;
            panel.scrollTop = state.panel || 0;
            for (const node of panel.querySelectorAll('[data-ui-id]')) {
                const top = state.scrolls ? state.scrolls[node.dataset.uiId] : undefined;
                if (typeof top === 'number') node.scrollTop = top;
            }
        };
        apply();
        // 教程卡片或图片可能在下一帧才完成布局，补一次有界的滚动恢复。
        if (typeof requestAnimationFrame !== 'function') return;
        requestAnimationFrame(() => {
            if (seq !== this.local.scrollRestoreSeq) return;
            apply();
        });
    }

    /** 背包内切换物品只替换右侧详情，避免整块面板重建导致滚动位置跳回顶部。 */
    refreshInventoryDetail() {
        const w = this.store.get();
        if (w.ui.openPanel !== 'inventory') {
            this.renderPanel(true);
            return;
        }
        const layer = this.refs.panelLayer;
        const detail = layer.querySelector('[data-ui-id="inventory.detail"]');
        if (!detail) {
            this.renderPanel(true);
            return;
        }
        detail.outerHTML = this.itemDetailHTML(w, this.selectedItem(w));
        for (const cell of layer.querySelectorAll('[data-action="selectItem"]')) {
            cell.classList.toggle('is-selected', cell.dataset.itemId === this.local.selectedItemId);
        }
        for (const slot of layer.querySelectorAll('[data-action="selectEquip"]')) {
            slot.classList.toggle('is-selected', !!this.local.selectedSlot && slot.dataset.slot === this.local.selectedSlot);
        }
        this.local.panelSig = this.panelSignature('inventory', w);
    }

    /** 巨熊持久化装备子界面：仅德鲁伊可见；三件装备与玩家装备栏独立对比。 */
    bearEquipmentHTML(w) {
        const p = w.profile;
        if (p.classId !== 'druid') return '';
        const bear = p.bearEquipment || { weapon: null, armor: null, boots: null };
        const slots = [
            { key: 'weapon', label: '熊掌武器' },
            { key: 'armor', label: '熊甲' },
            { key: 'boots', label: '熊靴' },
        ];
        const cells = slots.map((slot) => {
            const item = bear[slot.key];
            const color = item ? itemRarityColor(item) : '#6f6a5e';
            const inner = `<span class="de-bear-slot__label"${item ? ` style="color:${color}"` : ''}>${slot.label}</span>
  ${item ? itemArtHTML(item, 'de-item-art--equip') : '<span class="de-equip-slot__glyph">熊</span>'}`;
            if (item) {
                return `<button class="de-bear-slot" data-action="unequipBear" data-slot="${slot.key}" data-ui-id="inventory.bear.${slot.key}" title="${esc(item.name)} · 点击卸下">
  ${inner}
</button>`;
            }
            return `<div class="de-bear-slot" title="${slot.label}">
  ${inner}
</div>`;
        }).join('');
        return `<div class="de-panel__section" data-ui-id="inventory.bearEquipment">
  <div class="de-panel__section-title">巨熊装备</div>
  <div class="de-bear-grid">${cells}</div>
  <div class="de-panel__hint">武器 / 护甲 / 靴子装配到巨熊后随档案持久化；穿戴条件与德鲁伊一致；召唤巨熊分支生效。点击已装备的熊槽可卸下。</div>
</div>`;
    }

    panelHead(title, sub, extra = '', lead = '') {
        return `<div class="de-panel__head">
  <div class="de-panel__head-start">${lead}<div><div class="de-panel__title">${esc(title)}</div><div class="de-panel__sub">${esc(sub)}</div></div></div>
  <div class="de-panel__row">${extra}<button class="de-panel__close" data-action="closePanel" data-ui-id="panel.closeBtn">×</button></div>
</div>`;
    }

    inventoryHTML(w) {
        const p = w.profile;
        const selected = this.selectedItem(w);
        const equipSlots = SLOT_ORDER.map((slot) => {
            const item = p.equipment[slot];
            const active = this.local.selectedSlot === slot;
            const broken = !!item && isItemBroken(item);
            const color = item ? itemRarityColor(item) : '#6f6a5e';
            const icon = SLOT_ICONS[slot] || '·';
            const stateClass = `${item ? '' : 'is-empty'} ${active ? 'is-selected' : ''} ${broken ? 'is-broken' : ''}`;
            return `<button class="de-equip-slot ${stateClass}" data-action="selectEquip" data-slot="${slot}" data-ui-id="inventory.equip.${slot}" title="${item ? esc(item.name) : SLOT_LABELS[slot]}" style="--rarity:${item ? color : 'transparent'}">
  <span class="de-equip-slot__label"${item ? ` style="color:${color}"` : ''}>${SLOT_LABELS[slot]}</span>
  ${item ? itemArtHTML(item, 'de-item-art--equip') : `<span class="de-equip-slot__glyph">${icon}</span>`}
  ${broken ? '<span class="de-equip-slot__flag">损</span>' : ''}
</button>`;
        }).join('');

        const cells = [];
        for (let i = 0; i < 50; i++) {
            const item = p.inventory[i];
            if (!item) {
                cells.push('<div class="de-inv-cell"></div>');
                continue;
            }
            const color = itemRarityColor(item);
            const broken = isItemBroken(item);
            const stack = item.stack > 1 ? `<span class="de-inv-cell__stack">${item.stack}</span>` : '';
            const sel = this.local.selectedItemId === item.id ? 'is-selected' : '';
            cells.push(`<button class="de-inv-cell ${sel} ${broken ? 'is-broken' : ''}" data-action="selectItem" data-item-id="${item.id}" data-ui-id="inventory.cell.${i}" title="${esc(item.name)}" style="--rarity:${color}">
  <span class="de-inv-cell__dot" style="background:${color}"></span>
  ${itemArtHTML(item, 'de-item-art--cell')}${stack}${broken ? '<span class="de-inv-cell__flag">损</span>' : ''}
</button>`);
        }

        return `${this.panelHead('背包与装备', `单格背包 ${p.inventory.length}/50 · 金币 ${p.gold} · 塑造残骸 ${p.remains || 0}`, `
  <button class="de-btn de-btn--small" data-action="sortInventory" data-ui-id="inventory.sortBtn">整理</button>
  <button class="de-btn de-btn--small" data-action="sellJunk" data-ui-id="inventory.sellJunkBtn">一键出售</button>
  <button class="de-btn de-btn--small" data-action="smeltJunk" data-ui-id="inventory.smeltJunkBtn" title="按当前出售筛选把装备熔成塑造残骸">一键熔炼</button>
  <button class="de-btn de-btn--small" data-action="openSellPop" data-ui-id="inventory.sellFilterBtn" title="出售/熔炼筛选条件" aria-label="出售/熔炼筛选条件">筛选</button>`)}
<div class="de-panel__grid">
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">装备栏</div>
      <div class="de-equip-grid">${equipSlots}</div>
      <div class="de-panel__hint de-inv-hint">装备占一个格子；符文与宝石直接进入角色堆叠库存。点击装备查看详情，戒指可装备两枚。</div>
      ${this.bearEquipmentHTML(w)}
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">背包 · 10 × 5</div>
      <div class="de-inv-scroll" data-ui-id="inventory.scroll">
        <div class="de-inv-grid" data-ui-id="inventory.grid">${cells.join('')}</div>
      </div>
    </div>
  </div>
  <div>
    ${this.itemDetailHTML(w, selected)}
  </div>
</div>`;
    }

    selectedItem(w) {
        const p = w.profile;
        if (this.local.selectedItemId) {
            const found = p.inventory.find((i) => i.id === this.local.selectedItemId);
            if (found) return { item: found, source: 'inventory' };
        }
        if (this.local.selectedSlot) {
            const item = p.equipment[this.local.selectedSlot];
            if (item) return { item, source: 'equip', slot: this.local.selectedSlot };
        }
        return null;
    }

    equippedForCompare(w, item) {
        const p = w.profile;
        if (!item) return null;
        if (item.kind === 'ring') return p.equipment.ring1 || p.equipment.ring2 || null;
        if (item.slot && p.equipment[item.slot]) return p.equipment[item.slot];
        return null;
    }

    itemDetailHTML(w, selected) {
        if (!selected) {
            return `<div class="de-item-card" data-ui-id="inventory.detail"><div class="de-item-card__empty">选择一件物品查看词缀、孔位、套装与符文之语。<br>颜色不代表一切——极品蓝装、黄装可能胜过普通暗金。</div></div>`;
        }
        const item = selected.item;
        const p = w.profile;
        const color = itemRarityColor(item);
        const lines = itemStatLines(item);
        const isEquip = selected.source === 'equip';
        const check = canEquip(item, p.classId, p.level);
        const bearSlot = bearSlotForItem(item);
        const actions = [];
        if (!isEquip && (item.kind !== 'rune' && item.kind !== 'gem')) {
            actions.push(`<button class="de-btn de-btn--small ${check.ok ? 'de-btn--primary' : ''}" data-action="equip" data-item-id="${item.id}" ${check.ok ? '' : 'disabled'} title="${esc(check.ok ? '装备' : check.reason)}">装备</button>`);
            if (p.classId === 'druid' && bearSlot && check.ok) {
                actions.push(`<button class="de-btn de-btn--small" data-action="equipBear" data-item-id="${item.id}" data-ui-id="inventory.equipBear" title="穿戴条件与德鲁伊一致，装配到巨熊">给巨熊装备</button>`);
            }
        }
        if (isEquip) {
            actions.push(`<button class="de-btn de-btn--small" data-action="unequip" data-slot="${selected.slot}">卸下</button>`);
        }
        if (!isEquip) {
            actions.push(`<button class="de-btn de-btn--small" data-action="sell" data-item-id="${item.id}">出售 ${sellPrice(item)} 金币</button>`);
            if (w.ui.campAccess || w.screen === 'camp') {
                actions.push(`<button class="de-btn de-btn--small" data-action="stash" data-item-id="${item.id}">存入仓库</button>`);
                actions.push(`<button class="de-btn de-btn--small" data-action="stashShared" data-item-id="${item.id}" data-ui-id="inventory.stashShared">存入公共库</button>`);
                actions.push(`<button class="de-btn de-btn--small" data-action="cubeAdd" data-item-id="${item.id}" data-ui-id="inventory.cubeAdd">放入方块</button>`);
            }
            if (w.run && w.area !== 'camp') actions.push(`<button class="de-btn de-btn--small de-btn--ghost" data-action="dropItem" data-item-id="${item.id}">丢下</button>`);
        }
        const inCamp = !!(w.ui.campAccess || w.screen === 'camp' || w.area === 'camp');
        if (inCamp && canRepairItem(item)) {
            actions.push(`<button class="de-btn de-btn--small ${isEquip ? 'de-btn--primary' : ''}" data-action="repairItem" data-item-id="${item.id}" data-ui-id="inventory.repairItem">修理 ${repairCost(item)} 金币</button>`);
        }
        if (inCamp && canRerollAffixes(item)) {
            const rerollFee = affixRerollCost(item);
            actions.push(`<button class="de-btn de-btn--small" data-action="rerollItem" data-item-id="${item.id}" data-ui-id="inventory.rerollItem" ${p.gold >= rerollFee ? '' : 'disabled'} title="保留底材与物等，重新生成词缀">重铸词缀 · ${rerollFee} 金币</button>`);
        }
        let socketHTML = '';
        if (item.sockets && item.sockets.length) {
            const empty = item.sockets.filter((s) => !s).length;
            socketHTML = `<div class="de-sockets">${item.sockets.map((s, i) => {
                if (!s) return `<span class="de-socket" title="空孔">○</span>`;
                return `<span class="de-socket is-filled" title="${esc(s.name)}" style="color:${s.color || '#f2e6c8'};border-color:${s.color || '#c9a227'}">${s.kind === 'rune' ? '文' : '晶'}</span>`;
            }).join('')}</div>`;
            if (empty > 0) {
                const socketables = stackEntries(p, w.ui.cube).filter((entry) => entry.available > 0);
                if (this.local.socketTargetId === item.id && socketables.length) {
                    socketHTML += `<div class="de-item-actions de-socket-materials">${socketables.map((entry, si) => {
                        const s = entry.item;
                        const unit = materialUnit(p, entry.key, w.ui.cube, item.id === p.tutorial?.ids.base);
                        const effect = socketableEffectText(s);
                        const reservedNote = entry.reserved ? `，熔炉预留 ${entry.reserved}` : '';
                        const label = `${s.name}${effect ? `：${effect}` : ''}；可用 ${entry.available}${reservedNote}`;
                        return `<button class="de-btn de-btn--small de-socket-material" data-action="socket" data-item-id="${item.id}" data-socketable-id="${s.id}" data-tutorial-id="${esc(unit?.tutorialId || '')}" data-ui-id="inventory.socket.${si}" title="${esc(label)}" aria-label="${esc(label)}">
  <span class="de-socket-material__name">${esc(s.name)}</span>${effect ? `<span class="de-socket-material__effect">${esc(effect)}</span>` : ''}
  <span class="de-socket-material__count" aria-hidden="true">${entry.available}</span>
</button>`;
                    }).join('')}</div>`;
                } else if (socketables.length) {
                    socketHTML += `<div class="de-item-actions"><button class="de-btn de-btn--small" data-action="socketMenu" data-item-id="${item.id}" data-ui-id="inventory.socketMenu">镶嵌（${empty} 空孔）</button></div>`;
                } else {
                    socketHTML += `<div class="de-panel__hint" style="margin-top:6px">堆叠库存中没有可用的镶嵌材料；熔炉已预留的份数不可用于镶嵌。</div>`;
                }
            }
        }

        let setHTML = '';
        if (item.setKey) {
            const info = setSummary(p, item.setKey);
            if (info) {
                const awake = info.awake || { tier: 0, progress: 0 };
                const awakeLabel = awake.tier >= SET_AWAKE_MAX_TIER
                    ? ` · 觉醒 ${awake.tier}/${SET_AWAKE_MAX_TIER}（已满）`
                    : ` · 觉醒 ${awake.tier}/${SET_AWAKE_MAX_TIER}（${awake.progress}/${setAwakeNeed(awake.tier)}）`;
                setHTML = `<div class="de-item-line de-item-line--good" style="margin-top:8px">套装：${esc(info.set.name)}（${info.count}/${info.set.pieces.length}）${esc(awakeLabel)}</div>`;
                for (const b of info.bonuses) {
                    setHTML += `<div class="de-item-line ${b.active ? 'de-item-line--good' : 'de-item-line--muted'}">${b.pieces} 件：${b.mods.map((m) => formatStat(m.stat, m.value)).join(' · ')}</div>`;
                }
            }
        }
        let uniqueHTML = '';
        if (item.rarity === 'unique' || item.rarity === 'set') {
            if (item.flavor) uniqueHTML = `<div class="de-item-line de-item-line--muted" style="margin-top:6px;font-style:italic">“${esc(item.flavor)}”</div>`;
        }
        let runewordHTML = '';
        if (item.runeword) {
            runewordHTML = `<div class="de-item-line de-item-line--gold" style="margin-top:6px">符文之语：${esc(item.runeword.name)}</div><div class="de-item-line de-item-line--muted">${esc(item.runeword.desc || '')}</div>`;
        }
        const compareCurrent = !isEquip ? this.equippedForCompare(w, item) : null;
        const statsHTML = compareCurrent
            ? this.itemStatsCompareHTML(item, compareCurrent)
            : `<div style="margin-top:8px">${this.statLinesHTML(lines)}</div>`;
        const compare = !isEquip ? this.compareHTML(w, item) : '';
        const stackLine = item.stack > 1 ? `<div class="de-item-line de-item-line--muted">数量：${item.stack}</div>` : '';
        const badges = affixBadgeKeys(item).map((key) => {
            const url = artUrl(key);
            return url ? `<span class="de-affix-badge" style="background-image:url('${url}')" title="${esc(key.replace('affix_', ''))}"></span>` : '';
        }).join('');
        return `<div class="de-item-card" data-ui-id="inventory.detail" style="--rarity:${color}">
  <div class="de-item-head">
    ${itemArtHTML(item, 'de-item-art--detail')}
    <div class="de-item-head__text">
      <div class="de-item-name" style="color:${color}">${esc(item.name)}</div>
      <div class="de-item-sub">${esc(kindLine(item))}${item.ethereal ? ' · 无形' : ''}${item.runeword ? ' · 符文之语' : ''}${(item.worldstoneTier || 0) > 0 ? ` · 世界之石强化 +${item.worldstoneTier}` : ''}</div>
      ${badges ? `<div class="de-affix-badges">${badges}</div>` : ''}
    </div>
  </div>
  ${statsHTML}
  ${stackLine}
  ${socketHTML}
  ${item.bossExclusive ? '<div class="de-item-line de-item-line--gold">守门者专属掉落</div>' : ''}
  ${runewordHTML}
  ${setHTML}
  ${uniqueHTML}
  ${compare}
  <div class="de-item-line de-item-line--muted" style="margin-top:8px">${item.reqRemoved ? '需求等级 1（世界之石解缚）' : `需求等级 ${item.req || 1}`} · 出售价 ${sellPrice(item)} 金币</div>
  <div class="de-item-actions">${actions.join('')}</div>
</div>`;
    }

    statLinesHTML(lines) {
        if (!lines.length) return '<div class="de-item-line de-item-line--muted">无额外属性</div>';
        return lines.map((l) => `<div class="de-item-line ${l.cls === 'good' ? 'de-item-line--good' : l.cls === 'gold' ? 'de-item-line--gold' : l.cls === 'bad' ? 'de-item-line--bad' : l.cls === 'muted' ? 'de-item-line--muted' : ''}">${esc(l.text)}</div>`).join('');
    }

    itemStatsCompareHTML(item, current) {
        const column = (label, target, lines) => `<div class="de-item-compare__col">
  <div class="de-item-compare__label">${label}</div>
  <div class="de-item-compare__name" title="${esc(target.name)}" style="color:${itemRarityColor(target)}">${esc(target.name)}</div>
  <div class="de-item-compare__lines">${this.statLinesHTML(lines)}</div>
</div>`;
        return `<div class="de-item-compare" data-ui-id="inventory.compareStats">
  ${column('待装备', item, itemStatLines(item))}
  ${column('已装备', current, itemStatLines(current))}
</div>`;
    }

    compareHTML(w, item) {
        const current = this.equippedForCompare(w, item);
        if (!current) return '';
        const a = itemSummary(item);
        const b = itemSummary(current);
        const parts = [
            compareLine('平均伤害', a.damage, b.damage),
            compareLine('防御', a.defense, b.defense),
            compareLine('生命', a.life, b.life),
            compareLine('法力', a.mana, b.mana),
            compareLine('全抗', a.allRes, b.allRes, '%'),
            compareLine('MF', a.mf, b.mf, '%'),
            compareLine('攻速', a.ias, b.ias, '%'),
            compareLine('施法', a.fcr, b.fcr, '%'),
            compareLine('技能', a.skills, b.skills),
            compareLine('格挡', a.block, b.block, '%'),
            compareLine('照亮范围', a.reveal, b.reveal, ' 格'),
        ].filter(Boolean).join('');

        // 词条级净增减：剔除已在汇总行出现的主属性，避免重复占行。
        const AGGREGATE = new Set(['life', 'mana', 'allRes', 'magicFind', 'attackSpeed', 'castSpeed', 'allSkills', 'classSkills', 'blockChance', 'revealBonus', 'lightRadius']);
        const diffRows = diffItemStats(item, current)
            .filter((d) => !AGGREGATE.has(d.stat))
            .map((d) => {
                const label = STAT_NAMES[d.stat] || d.stat;
                if (d.flat) return `<div class="de-item-line de-item-line--muted">${esc(label)} 持平</div>`;
                const arrow = d.value > 0 ? '↑' : '↓';
                const cls = d.value > 0 ? 'de-item-line--good' : 'de-item-line--bad';
                const rounded = Math.abs(Math.round(d.value * 10) / 10);
                const suffix = PERCENT_STATS.has(d.stat) ? '%' : '';
                return `<div class="de-item-line ${cls}">${arrow} ${rounded}${suffix} ${esc(label)}</div>`;
            }).join('');

        // 套装断点推演：穿上后件数（同套替换件数不变，否则 +1），并标注各档位能否解锁。
        let setBlock = '';
        if (item.setKey) {
            const set = SET_BY_KEY[item.setKey];
            if (set) {
                const counts = countSetPieces(w.profile);
                const cur = counts[item.setKey] || 0;
                const projected = cur + (current && current.setKey === item.setKey ? 0 : 1);
                const bonusLines = set.bonuses.map((bonus) => {
                    const active = projected >= bonus.pieces;
                    const gap = Math.max(0, bonus.pieces - projected);
                    const note = active ? '已激活' : `未激活（差 ${gap} 件）`;
                    const cls = active ? 'de-item-line--good' : 'de-item-line--muted';
                    return `<div class="de-item-line ${cls}">${bonus.pieces} 件：${esc(note)}</div>`;
                }).join('');
                setBlock = `<div class="de-item-line de-item-line--good" style="margin-top:6px">套装：${esc(set.name)}（穿上后 ${projected}/${set.pieces.length}）</div>${bonusLines}`;
            }
        }

        // 技能 / 专属机制联动提示。
        const itemStatsView = itemStats(item);
        const hints = [];
        if ((itemStatsView.allSkills || 0) > 0 || (itemStatsView.classSkills || 0) > 0) {
            hints.push('提升已学会技能等级（未学会不受加成）');
        }
        const eff = item.uniqueEffectId ? getItemEffect(item.uniqueEffectId) : null;
        if (eff && eff.label) hints.push(`专属机制：${esc(eff.label)}`);
        const hintBlock = hints.map((h) => `<div class="de-item-line de-item-line--gold">${h}</div>`).join('');

        return `<div class="de-compare">对比已装备：<b style="color:${itemRarityColor(current)}">${esc(current.name)}</b>
${parts || '<div class="de-item-line de-item-line--muted">主要属性相近</div>'}${diffRows}${setBlock}${hintBlock}</div>`;
    }

    /**
     * 生成技能详情悬浮窗内容：标题 + 机制描述 + 当前分支数值 + 各分支数值对比。
     * 由 characterHTML 渲染技能表面时一并缓存，点击图标/名称时取出展示。
     */
    skillPopupHTML(s, activeDef, branches, activeBranchId, rank, maxRank, stats, level, gearBonus, baseRank, cycleBonusShown = 0) {
        const cycleBonus = Math.min(Math.max(0, cycleBonusShown), Math.max(0, gearBonus));
        const gearOnly = Math.max(0, gearBonus - cycleBonus);
        const bonusText = gearOnly > 0 || cycleBonus > 0
            ? `（基础 ${baseRank}${gearOnly > 0 ? ` + 装备 ${gearOnly}` : ''}${cycleBonus > 0 ? ` + 轮回 ${cycleBonus}` : ''}）`
            : '';
        const levelText = `${rank}/${maxRank}${bonusText}`;
        const mechDesc = esc(activeDef?.desc || s.desc || '');
        const activeName = activeDef?.name || branches.find((b) => b.id === activeBranchId)?.name || s.name;
        const detailRows = describeSkillDetail(s, activeDef, rank, stats, level);
        const head = `<div class="de-skill-pop__head">
  <div class="de-skill-pop__title">${esc(s.name)} <span class="de-skill-pop__lv">${levelText}</span></div>
  <div class="de-skill-pop__meta">解锁 ${s.unlock} · 法力 ${s.mana} · 冷却 ${(s.cooldown / 1000).toFixed(1)} 秒 · 装配「${esc(activeName)}」</div>
</div>`;
        const mechanism = `<div class="de-skill-pop__mech">${mechDesc}</div>`;
        const current = `<div class="de-skill-pop__section-title">当前数值 · ${esc(activeName)}</div>
${skillDetailHTML(detailRows) || '<div class="de-skill-pop__empty">该技能无直接数值加成。</div>'}`;
        // 多分支时并列展示两条路线的数值，便于对比；单分支技能省略。
        let branchBlock = '';
        if (branches.length > 1) {
            const cards = branches.map((branch) => {
                const active = branch.id === activeBranchId;
                const rows = describeSkillDetail(s, branch, rank, stats, level);
                return `<div class="de-skill-pop__branch ${active ? 'is-active' : ''}">
  <div class="de-skill-pop__branch-name">${esc(branch.name || branch.id)}${active ? ' <span class="de-skill-pop__tag">已装配</span>' : ''}</div>
  ${skillDetailHTML(rows)}
</div>`;
            }).join('');
            branchBlock = `<div class="de-skill-pop__section-title">路线对比</div><div class="de-skill-pop__branches">${cards}</div>`;
        }
        return `${head}${mechanism}${current}${branchBlock}`;
    }

    characterHTML(w) {
        const p = w.profile;
        const cls = getClass(p.classId);
        const echoName = echoTitle(p);
        const run = w.run;
        // 营地内按当前档案重新展示装备派生属性；挂起远征的 run.stats 不在这里刷新。
        const activeRun = w.area === 'dungeon' ? run : null;
        // 无战斗实例时也先汇总装备加成，再按有效光环等级生成展示用属性。
        const baseStats = activeRun ? activeRun.stats : deriveStats(p, { buffs: [] });
        const elementalPanelMap = {
            fire: { id: 'fire', name: '圣火光环', desc: '', color: '#ffaf50' },
            cold: { id: 'cold', name: '圣冰光环', desc: '', color: '#7cc8ff' },
            light: { id: 'light', name: '圣电光环', desc: '', color: '#ffe36e' },
        };
        const elementalPanel = elementalPanelMap[p.auraId]
            || ((p.skills?.aura || 0) > 0 && p.skillBranches?.aura === 'elemental_aura' ? elementalPanelMap.fire : null);
        const aura = elementalPanel || currentAura(p, baseStats.skillBonus || 0);
        const stats = activeRun ? activeRun.stats : deriveStats(p, { auraId: aura?.id, buffs: [] });
        const sets = activeSetBonuses(p);
        const ember = emberProgress(p);
        const emberLabel = ember.max ? `Lv.${ember.level}（满级）` : `Lv.${ember.level} · ${ember.current}/${ember.span}`;
        const rows = [
            ['职业', `${cls.name} · ${cls.title}`],
            ['等级', `Lv.${p.level}`],
            ['经验', `${p.xp} / ${expToNext(p.level)}`],
            ['拾烬者', emberLabel],
            ['生命上限', stats.maxLife],
            ['法力上限', stats.maxMana],
            ['伤害范围', `${stats.weaponMin} - ${stats.weaponMax}`],
            ['防御', stats.defense],
            ['攻击速度', `${Math.round(stats.attackSpeed)}%`],
            ['施法速度', `${Math.round(stats.castSpeed)}%`],
            ['移动速度', `${Math.round(stats.moveSpeed)}%`],
            ['照亮范围', `${Number(stats.revealRadius || 0).toFixed(1)} 格`],
            ['暴击 / 暴伤', `${Math.round(stats.critChance)}% / ${Math.round(stats.critDamage)}%`],
            ['火焰抗性', `${Math.round(stats.fireRes)}%`],
            ['冰冷抗性', `${Math.round(stats.coldRes)}%`],
            ['闪电抗性', `${Math.round(stats.lightRes)}%`],
            ['毒素抗性', `${Math.round(stats.poisonRes)}%`],
            ['格挡', `${Math.round(stats.blockChance)}%`],
            ['对亡灵伤害', `${Math.round(stats.damageVsUndead)}%`],
            ['魔法装备寻找', `${Math.round(stats.magicFind)}%`],
            ['金币寻找', `${Math.round(stats.goldFind)}%`],
            ['生命/法力回复', `${stats.lifeRegen.toFixed(1)} / ${stats.manaRegen.toFixed(1)} 每秒`],
            ['技能等级加成', `+${Math.round(stats.skillBonus || 0)}`],
            ...(worldstoneCycleCount(p) > 0 ? [['世界轮回', `${worldstoneCycleCount(p)} 阶 · 全技能额外 +${worldstoneSkillBonus(p)}`]] : []),
            ['称号', (p.quest?.titles || []).join(' · ') || '尚无'],
            ['无尽回响', p.quest?.endless?.unlocked ? '已解锁' : '未解锁'],
        ];
        const setInfo = sets.active.length ? sets.active.map((a) => `<div class="de-set-row">${esc(a.set.name)}（${a.pieces} 件）：${a.mods.map((m) => formatStat(m.stat, m.value)).join(' · ')}</div>`).join('') : '<div class="de-panel__hint">尚未激活套装效果。</div>';
        // 40 级后副属性：入口只在有副属性点池（或已过起始等级）时显示，避免 0 点空按钮。
        const subStart = subAttrStartLevel();
        const subTotal = totalSubAttrPoints(p.level);
        const subAllocated = allocatedSubAttrPoints(p);
        const subAvailable = availableSubAttrPoints(p);
        const showSubAttr = p.level > subStart || subTotal > 0;
        const subBadge = subAvailable > 0
            ? `<span class="de-attr-badge de-attr-badge--ready" data-ui-id="character.subAttrBadge">剩余 ${subAvailable}</span>`
            : `<span class="de-attr-badge" data-ui-id="character.subAttrBadge">已分配 ${subAllocated}/${subTotal}</span>`;
        const subEntry = showSubAttr
            ? `<button class="de-btn de-btn--small de-attr-entry" data-action="openSubAttr" data-ui-id="character.subAttrBtn" title="${subStart} 级后升级获得副属性点，点击分配">副属性加点${subBadge}</button>`
            : '';
        // 战斗内只读分支；营地/菜单层可在两条路线间装配。
        const branchLocked = w.area === 'dungeon' && !!w.run;
        const popupCache = (this.local.skillPopups = {});
        const skills = cls.skills.map((s, index) => {
            const baseRank = p.skills[s.id] || 0;
            const rank = skillShownRank(p, s, stats);
            const gearBonus = Math.max(0, rank - baseRank);
            const cycleShown = baseRank > 0 ? worldstoneSkillBonus(p) : 0;
            const gearOnly = Math.max(0, gearBonus - cycleShown);
            const cycleBonus = Math.min(cycleShown, gearBonus);
            const bonusText = gearOnly > 0 || cycleBonus > 0
                ? `（基础 ${baseRank}${gearOnly > 0 ? ` + 装备 ${gearOnly}` : ''}${cycleBonus > 0 ? ` + 轮回 ${cycleBonus}` : ''}）`
                : '';
            const unlocked = p.level >= s.unlock;
            const canAdd = unlocked && baseRank < s.maxRank && p.skillPoints > 0;
            const branches = skillHasBranches(s) ? skillBranches(s) : [];
            const activeBranchId = p.skillBranches?.[s.id] || DEFAULT_BRANCH_ID;
            const activeDef = getBranchDef(s, activeBranchId);
            // 图标右侧简单排列的分支 chip：只显示名字，装配中的高亮，点击切换。
            const branchChips = branches.map((branch) => {
                const active = branch.id === activeBranchId;
                const btnAttrs = branchLocked
                    ? 'disabled'
                    : `data-action="setSkillBranch" data-skill-id="${s.id}" data-branch-id="${branch.id}"`;
                return `<button class="de-branch-chip ${active ? 'is-active' : ''}" ${btnAttrs} data-ui-id="character.branch.${s.id}.${branch.id}" title="${esc(branch.name || branch.id)}">${esc(branch.name || branch.id)}</button>`;
            }).join('');
            // 完整详情缓存给悬浮窗：标题、机制描述、当前分支数值、各分支数值对比。
            popupCache[s.id] = this.skillPopupHTML(s, activeDef, branches, activeBranchId, rank, s.maxRank, stats, p.level, gearBonus, baseRank, cycleBonus);
            return `<div class="de-skill-row ${unlocked ? '' : 'is-locked'}" data-ui-id="character.skill.${s.id}">
  <button class="de-skill-row__icon de-skill-row__icon--btn" data-action="skillDetail" data-skill-id="${s.id}" data-ui-id="character.skillDetail.${s.id}" title="查看${esc(s.name)}详细数值">${skillArtHTML(p.classId, s)}</button>
  <div class="de-skill-row__main">
    <div class="de-skill-row__name" data-action="skillDetail" data-skill-id="${s.id}">${esc(s.name)} <span style="color:#c9a227">${rank}/${s.maxRank}${bonusText}</span></div>
    <div class="de-skill-row__meta">解锁 ${s.unlock} · 法力 ${s.mana} · 冷却 ${(s.cooldown / 1000).toFixed(1)} 秒${activeDef?.name ? ` · ${esc(activeDef.name)}` : ''}</div>
    ${branchChips ? `<div class="de-branch-chips">${branchChips}</div>` : ''}
  </div>
  <button class="de-skill-row__plus" data-action="spendSkill" data-skill-id="${s.id}" data-ui-id="character.skillUpgrade.${index}" ${canAdd ? '' : 'disabled'} title="${canAdd ? '投入技能点' : (unlocked ? (baseRank >= s.maxRank ? '已满级' : '没有技能点') : '等级不足')}">+</button>
</div>`;
        }).join('');
        return `${this.panelHead('角色', `${cls.name} · Lv.${p.level} · 技能点 ${p.skillPoints}`, `<div class="de-panel__row">${subEntry}<button class="de-btn de-btn--small" data-action="openPanel" data-panel="collection" data-ui-id="character.collectionBtn">图鉴</button><button class="de-btn de-btn--small" data-action="openPanel" data-panel="inventory">背包</button></div>`, `<button class="de-btn de-btn--small de-panel__lead-btn" data-action="toMenu" data-ui-id="character.toMenuBtn">返回角色选择</button>`)}
<div class="de-character-banner"${portraitStyle(p.classId)}>
  <div class="de-character-banner__shade"></div>
  <div class="de-character-banner__text">
    <span class="de-character-banner__title">${esc(cls.name)} · ${esc(cls.title)}</span>
    <span class="de-character-banner__meta">Lv.${p.level} · ${esc(cls.role)}</span>
    ${echoName ? `<span class="de-character-banner__echo" data-ui-id="character.echoTitle">「${esc(echoName)}」</span>` : ''}
  </div>
  ${avatarHTML(p.classId, cls, `de-character-banner__avatar ${echoFrameClass(p)}`)}
</div>
<div class="de-panel__grid">
  <div>
    <div class="de-panel__section"><div class="de-panel__section-title">属性</div>${showSubAttr ? `<div class="de-panel__hint de-attr-summary" data-ui-id="character.subAttrSummary">副属性点：剩余 ${subAvailable} · 已分配 ${subAllocated}/${subTotal}</div>` : ''}<div class="de-stat-grid">${rows.map((r) => `<div class="de-stat-row"><span>${esc(r[0])}</span><span>${esc(r[1])}</span></div>`).join('')}</div></div>
    <div class="de-panel__section"><div class="de-panel__section-title">套装</div>${setInfo}</div>
    <div class="de-panel__section"><div class="de-panel__section-title">光环</div><div class="de-panel__hint">${aura ? `${esc(aura.name)}${aura.desc ? '：' + esc(aura.desc) : ''}` : (cls.id === 'paladin' ? '尚未学习光环，或当前没有可用光环。' : '该职业没有光环。')}</div></div>
    <div class="de-panel__section"><div class="de-panel__section-title">被动</div><div class="de-passive-row">${passiveBadgeHTML(p.classId)}<div class="de-passive-row__text">${esc(cls.passive)}</div></div></div>
  </div>
  <div>
    <div class="de-panel__section"><div class="de-panel__section-title">技能</div>${skills}</div>
  </div>
</div>`;
    }

    campHTML(w) {
        const p = w.profile;
        const tabs = [
            ['expedition', '远征'], ['quests', '目标'], ['progress', '周常'],
            ['challenge', '挑战榜'], ['cube', '秘法熔炉'],
            ['stash', '仓库'], ['handbook', '回响手册'], ['merchant', '商人'], ['ember', '余烬商店'],
        ];
        const tabHTML = `<div class="de-tabs">${tabs.map(([id, label]) => `<button class="de-tab ${this.local.campTab === id ? 'is-active' : ''}" data-action="campTab" data-tab="${id}" data-ui-id="camp.tab.${id}">${label}</button>`).join('')}</div>`;
        let content = '';
        if (this.local.campTab === 'expedition') content = this.campExpeditionHTML(w);
        else if (this.local.campTab === 'quests') content = this.campExpeditionHTML(w);
        else if (this.local.campTab === 'progress') content = this.campExpeditionHTML(w);
        else if (this.local.campTab === 'merchant') content = this.campMerchantHTML(w);
        else if (this.local.campTab === 'cube') content = this.campCubeHTML(w);
        else if (this.local.campTab === 'ember') content = this.campEmberHTML(w);
        else if (this.local.campTab === 'handbook') content = this.campHandbookHTML(w);
        else if (this.local.campTab === 'challenge') content = this.campChallengeHTML(w);
        else content = this.campStashHTML(w);
        return `${this.panelHead('灰烬营地', `金币 ${p.gold} · 已解锁深度 1-${p.maxDepth}`, `<button class="de-btn de-btn--small" data-action="openPanel" data-panel="inventory" data-ui-id="camp.inventoryBtn">背包</button>`)}
${tabHTML}
${content}`;
    }

    campExpeditionHTML(w) {
        const p = w.profile;
        const d = p.selectedDepth || 1;
        const snap = w.run ? floorQuestSnapshot(w.run, p) : null;
        const pending = p.quest?.pending || [];
        const questRows = [];
        if (snap?.mode === 'full' && snap.main) {
            questRows.push(`<div class="de-quest-detail-row"><span>${esc(snap.main.title)}</span><b>${snap.cleared ? '已通关' : '进行中'}</b></div>`);
            for (const step of snap.main.steps) {
                questRows.push(`<div class="de-quest-detail-row${step.done ? ' is-done' : ''}"><span>${esc(step.label)}</span><b>${step.required > 1 ? `${step.progress}/${step.required}` : (step.done ? '完成' : '')}</b></div>`);
            }
        } else {
            questRows.push('<div class="de-panel__hint">当前层沿用旧的“击败 Boss 即开门”流程；第 1 层含有正式主线与轻量支线。</div>');
        }
        const pendingRows = pending.length
            ? pending.slice(0, 6).map((entry) => `<div class="de-quest-pending-row de-quest-choice-row" data-ui-id="camp.pending.${esc(entry.id)}"><span>${esc(this.pendingLabel(entry))}</span>${this.pendingActionHTML(entry, 'camp')}</div>`).join('')
            : '<div class="de-panel__hint">没有待领取奖励。</div>';
        const rec = recommendNext({ profile: p, run: w.run, area: w.area });
        const checkpoint = w.runCheckpoint;
        const ember = emberProgress(p);
        const emberText = emberModsText(p);
        const emberCard = `<div class="de-camp-guide" data-ui-id="camp.emberLevel">
  <div class="de-camp-guide__main">
    <div class="de-camp-guide__label">拾烬者等级</div>
    <div class="de-camp-guide__title">Lv.${ember.level}${ember.max ? ' · 已满级' : ''}</div>
    <div class="de-camp-guide__text">通关楼层、击败守门者与图鉴新发现都会积累余烬经验。${emberText ? `当前加成：${esc(emberText)}。` : ''}</div>
    <div style="height:6px;border-radius:3px;background:rgba(255,255,255,0.12);overflow:hidden;margin:6px 0 4px"><div style="height:100%;width:${ember.pct}%;background:linear-gradient(90deg,#c9a227,#f2d45c)"></div></div>
    <div class="de-camp-guide__text">${ember.max ? '已达最高等级' : `经验 ${ember.current} / ${ember.span}`}</div>
  </div>
</div>`;
        const theme = weeklyTheme(p.weekly);
        const remainingH = Math.max(0, Math.ceil(weeklyRemainingMs(p) / 3600000));
        const weeklyGoals = WEEKLY_GOALS.map((goal) => {
            const progress = Math.min(goal.target, Math.max(0, Math.round(Number(p.weekly?.progress?.[goal.kind]) || 0)));
            const claimed = (p.weekly?.claimed || []).includes(goal.id);
            const done = progress >= goal.target;
            const btn = claimed
                ? '<span class="de-panel__hint" style="color:#8adfa5">已领取</span>'
                : done
                    ? `<button class="de-btn de-btn--small de-btn--primary" data-action="claimWeekly" data-goal-id="${goal.id}" data-ui-id="weekly.claim.${goal.id}">领取 ${goal.gold} 金币</button>`
                    : `<span class="de-panel__hint">${progress}/${goal.target}</span>`;
            return `<div class="de-panel__row" data-ui-id="weekly.goal.${goal.id}" style="align-items:center;gap:8px;margin-top:4px">
  <div style="flex:1">
    <div class="de-skill-row__name">${goal.title} <span style="color:${done ? '#8adfa5' : '#c9a227'}">${progress}/${goal.target}</span></div>
    <div class="de-panel__hint">${goal.desc} · 奖励 ${goal.gold} 金币 + ${goal.xp} 余烬经验</div>
  </div>
  ${btn}
</div>`;
        }).join('');
        const weeklyCard = `<div class="de-camp-guide" data-ui-id="camp.weeklyRift">
  <div class="de-camp-guide__main">
    <div class="de-camp-guide__label">周常裂隙 · ${esc(theme.name)}</div>
    <div class="de-camp-guide__title">${esc(theme.desc)}</div>
    <div class="de-camp-guide__text">${remainingH > 0 ? `${remainingH} 小时后刷新` : '即将刷新'}；完成后在本页领取，不设签到。</div>
    ${weeklyGoals}
  </div>
</div>`;
        const resumeCard = checkpoint ? `<div class="de-camp-guide" data-ui-id="camp.resumeCheckpoint">
  <div class="de-camp-guide__main">
    <div class="de-camp-guide__label">继续上次远征</div>
    <div class="de-camp-guide__title">第 ${checkpoint.depth} 层入口</div>
    <div class="de-camp-guide__text">刷新或切后台前保存。继续会回到本层入口，层内地图与临时进度重新生成；角色装备、金币和等级保留。检查点只能用一次。</div>
  </div>
  <button class="de-btn de-btn--small de-btn--primary de-camp-guide__btn" data-action="resumeCheckpoint" data-ui-id="camp.resumeCheckpointBtn">继续第 ${checkpoint.depth} 层</button>
</div>` : '';
        return `<div class="de-camp-sections de-camp-sections--${this.local.campTab}">${weeklyCard}${emberCard}${resumeCard}<div class="de-camp-guide" data-ui-id="camp.expedition.next">
  <div class="de-camp-guide__main">
    <div class="de-camp-guide__label">推荐下一步</div>
    <div class="de-camp-guide__title">${esc(rec.title)}</div>
    <div class="de-camp-guide__text">${esc(rec.text)}</div>
  </div>
  <button class="de-btn de-btn--small de-btn--primary de-camp-guide__btn" data-action="guideNext" data-rec-action="${esc(rec.action)}" data-rec-panel="${esc(rec.panel || '')}" data-rec-depth="${rec.depth || ''}" data-ui-id="camp.guideBtn">${esc(rec.label)}</button>
</div>
<div class="de-panel__grid">
  <div>
    <div class="de-panel__section" data-ui-id="camp.gate">
      <div class="de-panel__section-title">远征门</div>
      <div class="de-panel__hint">这是一次单程远征：进入后无法返回营地，直到倒下。每次进入都会从所选层数重新生成地图与怪物。出发前可从 3 个回响祝福中选择 1 个或跳过；祝福跨层保留，死亡后清空。</div>
      ${isChallengeDepth(d) ? '<div class="de-panel__hint" style="color:#e0a05a;margin-top:6px">挑战裂隙：本层会随机附加一个全局词缀，强化怪物或提高收益。</div>' : ''}
      ${w.runCheckpoint
        ? `<div class="de-panel__hint" style="color:#8adfa5;margin-top:6px">第 ${w.runCheckpoint.depth} 层检查点可用；继续会回到本层入口。</div>`
        : (p.runGuard?.active ? '<div class="de-panel__hint" style="color:#e0a05a;margin-top:6px">上次远征已中断，祝福已消散。可在下一次远征重新构筑。</div>' : '')}
      <div class="de-depth-picker">
        <button class="de-btn de-btn--small" data-action="setDepth" data-depth="${Math.max(1, d - 1)}">−</button>
        <span class="de-depth-value">${d}</span>
        <button class="de-btn de-btn--small" data-action="setDepth" data-depth="${Math.min(p.maxDepth, d + 1)}">＋</button>
        <span class="de-panel__hint">/ 最高 ${p.maxDepth}</span>
      </div>
      <div class="de-panel__hint" data-ui-id="camp.worldstone">当前最深：${p.maxDepth} 层 · 历史最深：${Math.max(p.maxDepth || 1, p.worldstone?.bestDepth || 1)} 层 · 世界轮回：${worldstoneCycleCount(p)} 阶${worldstoneCycleCount(p) > 0 ? ` · 怪物生命 +${Math.round(TUNING.worldstone.cycleMonsterHp * worldstoneCycleCount(p) * 100)}% / 伤害 +${Math.round(TUNING.worldstone.cycleMonsterDamage * worldstoneCycleCount(p) * 100)}% / 防御 +${Math.round(TUNING.worldstone.cycleMonsterDefense * worldstoneCycleCount(p) * 100)}%` : ''}</div>
      <div class="de-panel__row">
        <button class="de-btn de-btn--primary" data-action="enterDungeon" data-depth="${d}" data-ui-id="camp.enterDungeonBtn">进入地牢</button>
        <button class="de-btn de-btn--ghost" data-action="toMenu">主菜单</button>
      </div>
    </div>
    <div class="de-panel__section" data-ui-id="camp.expedition.quest">
      <div class="de-panel__section-title">章节与目标
        <button class="de-btn de-btn--small" data-action="openPanel" data-panel="collection" data-ui-id="camp.collectionBtn" style="float:right;margin-top:-4px">图鉴</button>
        <button class="de-btn de-btn--small" data-action="openCodex" data-ui-id="camp.codexBtn" style="float:right;margin-top:-4px;margin-right:6px">回响录</button>
      </div>
      ${snap?.mode === 'full' ? this.chapterStripHTML(snap, p) : chapterTimeline(p, p.selectedDepth || 1)?.nodes?.length ? this.chapterStripHTML({ chapterTimeline: chapterTimeline(p, p.selectedDepth || 1) }, p) : ''}
      ${this.sealSlotCellsHTML(p)}
      ${this.bossExclusiveHintHTML(d)}
      ${questRows.join('')}
      ${snap?.mode === 'full' && snap.main ? this.rewardCellsHTML(snap.main.reward) : ''}
      <div class="de-panel__hint">第 1～9 层需完成对应仪式与守门者，并在 Boss 房取回残片后才开门；第 10 层起保持旧通关流程。死亡会损失 10% 金币，但装备与仓库保留。</div>
    </div>
    <div class="de-panel__section" data-ui-id="camp.pendingList">
      <div class="de-panel__section-title">待领取奖励 · ${pending.length}</div>
      ${pendingRows}
      ${this.claimFeedbackHTML()}
    </div>
  </div>
  <div>
    <div class="de-panel__section" data-ui-id="camp.growth">
      <div class="de-panel__section-title">成长</div>
      <div class="de-stat-row"><span>等级</span><span>${p.level}</span></div>
      <div class="de-stat-row"><span>累计击杀</span><span>${p.kills}</span></div>
      <div class="de-stat-row"><span>最深层数</span><span>${p.maxDepth}</span></div>
      <div class="de-stat-row"><span>倒下次数</span><span>${p.deaths}</span></div>
      <div class="de-stat-row"><span>技能点</span><span>${p.skillPoints}</span></div>
      <div class="de-stat-row"><span>已发现祝福</span><span>${p.blessingCodex?.seen?.length || 0}</span></div>
      <div class="de-stat-row"><span>称号</span><span>${esc((p.quest?.titles || []).join(' · ') || '尚无')}</span></div>
      <div class="de-stat-row"><span>无尽回响</span><span>${p.quest?.endless?.unlocked ? '已解锁' : '未解锁'}</span></div>
      <div class="de-panel__hint" style="margin-top:8px">按 C 打开角色面板分配技能点。</div>
    </div>
  </div>
</div></div>`;
    }

    /** 挑战榜：平台成绩与只读本机参考并排展示，不把本机值冒充线上成绩。 */
    campChallengeHTML(w) {
        const p = w.profile;
        const lb = w.ui.leaderboard || {};
        const local = localChallengeRecords(p, w.run);
        const my = lb.myScores || {};
        const loading = lb.loading === true;
        const statusText = loading
            ? '正在同步平台成绩…'
            : (lb.error
                ? `平台榜暂不可用：${esc(lb.error)}`
                : (lb.supported === true ? '平台成绩已同步' : '尚未同步平台成绩'));
        const last = lb.lastSubmit;
        const lastText = !last
            ? '本局通关或倒下后会自动提交成绩。'
            : (last.status === 'ok'
                ? `最近一次提交成功：${(last.boards || []).length} 项${last.at ? `（${formatShortTime(last.at)}）` : ''}`
                : `最近一次提交失败：${esc(last.message || '排行榜暂不可用')}`);
        const boardCards = CHALLENGE_BOARDS.map((board) => {
            const entry = my[board.id];
            const display = formatBoardScore(board.id, entry);
            const failed = entry && entry.ok === false;
            const opening = lb.opening === board.id;
            return `<div class="de-camp-guide" data-ui-id="camp.challenge.${board.id}">
  <div class="de-camp-guide__main">
    <div class="de-camp-guide__label">平台榜 · ${board.order === 'asc' ? '用时越短越靠前' : '数值越高越靠前'}</div>
    <div class="de-camp-guide__title">${esc(board.name)}<span style="margin-left:8px;font-size:11px;color:${failed ? '#e0a05a' : '#8adfa5'}">${esc(display)}</span></div>
    <div class="de-camp-guide__text">${esc(board.hint)}</div>
  </div>
  <button class="de-btn de-btn--small de-btn--primary de-camp-guide__btn" data-action="challengeOpen" data-board-id="${esc(board.id)}" data-ui-id="camp.challenge.open.${board.id}"${lb.opening ? ' disabled' : ''}>${opening ? '打开中…' : '查看榜单'}</button>
</div>`;
        }).join('');
        const localCard = `<div class="de-panel__section" data-ui-id="camp.challenge.local">
  <div class="de-panel__section-title">本机挑战参考</div>
  <div class="de-stat-row"><span>最深层数</span><span>${local.maxDepth} 层</span></div>
  <div class="de-stat-row"><span>单局最多祝福</span><span>${local.bestBlessings} 个${local.bestBlessingDepth ? ` · 第 ${local.bestBlessingDepth} 层` : ''}</span></div>
  <div class="de-stat-row"><span>本局祝福</span><span>${local.currentBlessings} 个</span></div>
  ${w.run ? `<div class="de-stat-row"><span>本层已用时</span><span>${formatClearTime(local.currentClearMs)}</span></div>` : ''}
  <div class="de-panel__hint">本机参考值只用于对照，不冒充平台成绩；平台榜以实际提交后返回的分数与名次为准。</div>
</div>`;
        return `<div class="de-camp-sections de-camp-sections--challenge">
<div class="de-camp-guide" data-ui-id="camp.challenge.status">
  <div class="de-camp-guide__main">
    <div class="de-camp-guide__label">挑战榜 · 平台排行榜</div>
    <div class="de-camp-guide__title">最深层数 · 最快通关 · 单局祝福数</div>
    <div class="de-camp-guide__text">${statusText}<br>平台当前为展示型榜单：成绩由本机结算提交并排序，不提供服务端反作弊校验，因此不宣称可信竞技排名。</div>
    <div class="de-camp-guide__text">${lastText}</div>
  </div>
  <button class="de-btn de-btn--small" data-action="challengeRefresh" data-ui-id="camp.challenge.refresh"${loading ? ' disabled' : ''}>${loading ? '同步中…' : '刷新我的成绩'}</button>
</div>
${localCard}
${boardCards}
</div>`;
    }

    campMerchantHTML(w) {
        const p = w.profile;
        const stock = (w.ui.shopStock || []).map((item, i) => {
            if (!item) return '';
            const color = itemRarityColor(item);
            return `<div class="de-shop-row" data-ui-id="camp.shop.row.${i}">
  ${itemArtHTML(item, 'de-item-art--row')}
  <div class="de-shop-row__main">
    <div class="de-shop-row__name" style="color:${color}">${esc(item.name)}</div>
    <div class="de-shop-row__meta">${esc(kindLine(item))} · 需求 ${item.req || 1}</div>
  </div>
  <span class="de-price">${item.price} 金币</span>
  <button class="de-btn de-btn--small" data-action="buyShop" data-index="${i}" ${p.gold < item.price ? 'disabled' : ''}>买入</button>
</div>`;
        }).join('') || '<div class="de-panel__hint">货物已售罄。</div>';
        const econ = TUNING.economy;
        const gambleCost = econ.gambleBaseCost + p.level * econ.gambleLevelCost;
        const remains = Math.max(0, Math.round(p.remains || 0));
        const exchangeCost = econ.remainsPerShard;
        const shardCount = Math.max(0, Number(p.stackInventory?.[WORLDSTONE_KEY]) || 0);
        const remainsUrl = artUrl('mat_remains');
        const remainsArt = remainsUrl
            ? `<span class="de-item-art de-item-art--row"><img class="de-item-art__img" src="${remainsUrl}" alt="" draggable="false"></span>`
            : '<span class="de-item-art de-item-art--row"><span class="de-item-art__glyph" style="color:#b9a78a">骸</span></span>';
        const exchangeRow = `<div class="de-shop-row" data-ui-id="camp.shop.exchangeRemains">
  ${remainsArt}
  <div class="de-shop-row__main">
    <div class="de-shop-row__name" style="color:#b9a78a">塑造残骸 · 兑换世界之石碎片</div>
    <div class="de-shop-row__meta">持有残骸 ${remains} · 现有碎片 ${shardCount}</div>
  </div>
  <span class="de-price">${exchangeCost} 残骸 → 1 碎片</span>
  <button class="de-btn de-btn--small" data-action="exchangeRemains" ${remains < exchangeCost ? 'disabled' : ''}>兑换</button>
</div>`;
        const potionCap = econ.maxPotions;
        const equipped = Object.keys(p.equipment || {})
            .map((slot) => p.equipment[slot])
            .filter(Boolean);
        const damaged = equipped.filter((item) => {
            const status = durabilityStatus(item);
            return status && status.current < status.max;
        });
        const repairable = equipped.filter((item) => canRepairItem(item));
        const repairTotal = repairable.reduce((sum, item) => sum + repairCost(item), 0);
        const brokenCount = equipped.filter((item) => isItemBroken(item)).length;
        const etherealDamaged = damaged.filter((item) => item.ethereal).length;
        const repairSection = `<div class="de-panel__section" data-ui-id="camp.repair">
      <div class="de-panel__section-title">铁匠修理</div>
      <div class="de-panel__hint">装备随战斗损耗耐久，耐久耗尽后属性失效。无形装备无法修理。</div>
      <div class="de-stat-row"><span>受损装备</span><span>${damaged.length} 件${brokenCount ? ` · 已损坏 ${brokenCount}` : ''}</span></div>
      <div class="de-panel__row" style="margin-top:8px">
        <button class="de-btn de-btn--small ${repairable.length && p.gold >= repairTotal ? 'de-btn--primary' : ''}" data-action="repairAll" data-ui-id="camp.repairAll" ${repairable.length && p.gold >= repairTotal ? '' : 'disabled'}>修理全部 · ${repairTotal} 金币</button>
      </div>
      ${etherealDamaged ? `<div class="de-panel__hint" style="color:#e0a05a;margin-top:6px">${etherealDamaged} 件无形装备已经受损，且无法修理。</div>` : ''}
    </div>`;
        return `<div class="de-panel__grid">
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">药水</div>
      <div class="de-panel__row">
        <button class="de-btn de-btn--small" data-action="buyPotion" data-kind="hp">治疗药水 · ${econ.buyPotionCost} 金币</button>
        <button class="de-btn de-btn--small" data-action="buyPotion" data-kind="mp">法力药水 · ${econ.buyPotionCost} 金币</button>
        <button class="de-btn de-btn--small" data-action="buyTownScroll" ${(p.townScrolls || 0) >= econ.townPortalMax || p.gold < econ.townPortalCost ? 'disabled' : ''}>回程卷轴 · ${econ.townPortalCost} 金币</button>
      </div>
      <div class="de-panel__hint" style="margin-top:6px">当前：治疗 ${p.potions.hp}/${potionCap} · 法力 ${p.potions.mp}/${potionCap} · 回程卷轴 ${p.townScrolls || 0}/${econ.townPortalMax}。药水恢复 ${Math.round(econ.hpPotionRatio * 100)}% 生命 / ${Math.round(econ.mpPotionRatio * 100)}% 法力；回程卷轴保留当前层进度返回营地。</div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">神秘装备</div>
      <div class="de-panel__hint">花费 ${gambleCost} 金币，获得一件魔法/稀有装备，极低概率出暗金或套装。变量与词缀完全随机。</div>
      <div class="de-panel__row" style="margin-top:8px">
        <button class="de-btn de-btn--primary" data-action="gamble" ${p.gold < gambleCost ? 'disabled' : ''}>购买一次</button>
        <button class="de-btn de-btn--small" data-action="sellJunk">一键出售</button>
        <button class="de-btn de-btn--small" data-action="smeltJunk">一键熔炼</button>
        <button class="de-btn de-btn--small" data-action="openSellPop" data-ui-id="camp.sellFilterBtn" title="出售/熔炼筛选条件" aria-label="出售/熔炼筛选条件">筛选</button>
      </div>
    </div>
    ${repairSection}
  </div>
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">商人货物</div>
      ${stock}
      ${exchangeRow}
      <div class="de-panel__row" style="margin-top:8px">
        <button class="de-btn de-btn--small" data-action="refreshShop">刷新货物 · ${econ.shopRefreshCost} 金币</button>
      </div>
    </div>
  </div>
</div>`;
    }

    campCubeHTML(w) {
        const p = w.profile;
        const cube = resolveCubeItems(p, w.ui.cube);
        const slots = [];
        for (let i = 0; i < 7; i++) {
            const item = cube[i];
            if (!item) {
                slots.push('<div class="de-cube-slot"><span style="color:#777164">·</span></div>');
            } else {
                slots.push(`<button class="de-cube-slot" data-action="cubeRemove" data-item-id="${item.id}" title="${esc(item.name)}" style="--rarity:${itemRarityColor(item)}">
  ${itemArtHTML(item, 'de-item-art--cube')}
  <span class="de-cube-slot__x">×</span>
</button>`);
            }
        }
        const recipe = w.ui.cubeRecipe;
        const recipeOk = !!(recipe && recipe.valid !== false);
        const craftLabel = recipeOk && recipe.type === 'worldstoneCycle' ? '世界轮回' : '合成';
        return `<div class="de-panel__grid">
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">秘法熔炉</div>
      <div class="de-panel__hint">装备从背包放入；符文、宝石与世界之石碎片从「仓库 → 堆叠物」逐份加入，同一种可连续添加。最多 7 份。材料先预留，合成成功才扣除；移除或清空只解除预留。材料产物直接计入堆叠库存。熔炉共 7 格。强化/解缚：1 件装备 + 当阶碎片（强化占 2/3/5 格）；世界轮回：7 枚碎片放满 7 格且不放装备。强化后的底材可继续做成符文之语。</div>
      <div class="de-cube-slots" style="margin-top:10px">${slots.join('')}</div>
      <div class="de-recipe ${recipeOk ? '' : 'is-invalid'}" data-ui-id="camp.recipe">
        ${recipe ? `<b>${esc(recipe.name)}</b><br>${esc(recipe.desc)}` : '当前放入的物品不匹配任何配方。'}
      </div>
      <div class="de-panel__row">
        <button class="de-btn de-btn--primary" data-action="craft" ${recipeOk ? '' : 'disabled'} data-ui-id="camp.craftBtn">${craftLabel}</button>
        <button class="de-btn de-btn--small" data-action="cubeClear" data-ui-id="camp.cubeClear">清空</button>
        <button class="de-btn de-btn--small" data-action="openStack" data-ui-id="camp.openStack">堆叠物</button>
        <button class="de-btn de-btn--small" data-action="openPanel" data-panel="inventory">打开背包</button>
      </div>
    </div>
  </div>
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">已知配方</div>
      <div class="de-recipe-list">
        <div><b>宝石升级</b>：3 颗同类型同等级宝石 → 1 颗更高一级</div>
        <div><b>符文升级</b>：3 枚相同符文 → 1 枚下一阶符文</div>
        <div><b>重铸稀有</b>：稀有装备 + 2 颗完美宝石 → 同底材新词缀</div>
        <div><b>打孔</b>：白色/灰色无孔装备 + 1 符文 + 1 完美宝石 → 1～3 孔</div>
        <div><b>暗金铸造</b>：5 件稀有装备 + 2 颗完美宝石 → 随机暗金</div>
        <div><b>世界之石强化</b>：普通/精良且非符文之语装备 + 当阶 1/2/4 枚碎片（逐阶，单次占 2/3/5 格）→ 基础攻防 ×2/×4/×8（最高 +3；强化底材可继续做成符文之语，但已形成的符文之语不能再强化）</div>
        <div><b>世界之石解缚</b>：任意装备 + 3 枚碎片（占 4 格）→ 移除等级需求（需求等级变为 1）</div>
        <div><b>世界轮回</b>：7 枚世界之石碎片（占满 7 格，不放装备）→ 重置通关层数到 1；每阶全技能额外 +1，怪物生命 +8%/伤害 +5%/防御 +5%（上限 20 阶）</div>
      </div>
      <div class="de-panel__hint" style="margin-top:10px">符文之语：在白色/灰色带孔底材中按顺序镶嵌符文。例：法杖 星砂 + 火印 = 萌芽；剑/盾 毒枝 + 冰魄 + 雷骨 + 血契 = 灵息。</div>
    </div>
  </div>
</div>`;
    }

    campEmberHTML(w) {
        const paid = w.ui.paid || {};
        const ads = w.ui.ads || {};
        const wallet = paid.wallet || { items: [] };
        const ember = walletAmount(wallet, 'currency', 'ember');
        const blessing = walletEntitlement(wallet, 'ember_blessing');
        const stash = walletEntitlement(wallet, 'stash_plus');
        const items = paid.catalog || [];
        const skus = items.filter((item) => item.kind === 'sku' && isProductAvailable(item))
            .sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
        const exchanges = items.filter((item) => item.kind === 'exchange' && item.enabled !== false);
        // 额外祝福只在初始祝福选择中按次兑换，不能作为营地常驻商品单独购买。
        const extraBlessingCode = blessingConfig().extraEmberProduct;
        const coreExchanges = exchanges.filter((item) => !isPaidServiceCode(item.code) && item.code !== extraBlessingCode);
        const serviceProducts = exchanges.filter((item) => isPaidServiceCode(item.code));
        // 非 233 渠道：无派对币充值、无服务端扣费服务，只展示余额 + 广告赚币 + 本地兑换。
        const local = !isLeyuanChannel();
        const effectText = {
            ember_blessing: '1 小时内 MF +50%',
            stash_expansion: '仓库永久 +30 格',
            character_slot: '角色槽永久 +1（最多 6 个）',
        };
        const disabled = !paid.ready || paid.busy || paid.starting;
        const purchaseDisabled = disabled || !!paid.pendingOrder;
        const status = !paid.ready || paid.error
            ? `<div class="de-commerce-result" role="status" data-ui-id="camp.ember.status">${esc(paid.starting ? '正在连接内购服务…' : (paid.error || '内购服务尚未就绪'))}${!paid.ready ? '<br>显示的余额可能为上次记录；连接成功前不可购买。' : ''}</div>
               <div class="de-panel__row" style="margin-top:6px"><button class="de-btn de-btn--small" data-action="retryPaid" data-ui-id="camp.ember.retry" ${paid.starting || paid.busy ? 'disabled' : ''}>${paid.starting ? '连接中…' : '重试连接 / 刷新资产'}</button></div>`
            : '';
        const skuHTML = skus.length ? skus.map((product) => `
<div class="de-shop-row">
  <div class="de-shop-row__main">
    <div class="de-shop-row__name">${esc(product.name)}</div>
    <div class="de-shop-row__meta">到账 ${(product.rewards || []).filter((reward) => reward.kind === 'currency' && reward.key === 'ember').reduce((sum, reward) => sum + (Number(reward.amount) || 0), 0)} 余烬币 · 服务端发货</div>
  </div>
  <span class="de-price de-price--platform">${Number(product.price) || 0} 派对币</span>
  <button class="de-btn de-btn--small ${purchaseDisabled ? '' : 'de-btn--primary'}" data-action="buyPaid" data-code="${esc(product.code)}" data-ui-id="camp.ember.buy.${esc(product.code)}" ${purchaseDisabled ? 'disabled' : ''}>购买</button>
</div>`).join('') : `<div class="de-panel__hint">${paid.ready ? '当前没有开放的购买商品。' : '商品尚未加载，请先连接内购服务。'}</div>`;
        const blessingLeft = blessing.owned ? Math.max(0, blessing.until - Date.now()) : 0;
        const exchangeHTML = coreExchanges.length ? coreExchanges.map((product) => {
            const code = product.code;
            const cost = (product.costs || [])
                .filter((item) => item.kind === 'currency' && item.key === 'ember')
                .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
            const slotMaxed = code === 'character_slot' && (w.meta.maxSlots || 3) >= 6;
            const owned = (code === 'stash_expansion' && stash.owned) || slotMaxed;
            const canAfford = ember >= cost;
            const note = owned
                ? (slotMaxed ? '已解锁全部 6 个角色槽' : '已拥有，永久生效')
                : (code === 'character_slot'
                    ? `当前 ${w.meta.maxSlots || 3} 个角色槽 · 购买后永久 +1`
                    : (code === 'ember_blessing' && blessingLeft > 0
                        ? `剩余 ${Math.ceil(blessingLeft / 60000)} 分钟 · 再次兑换可续期`
                        : (effectText[code] || '受保护权益')));
            return `<div class="de-shop-row" data-ui-id="camp.ember.exchangeRow.${esc(code)}">
  <div class="de-shop-row__main">
    <div class="de-shop-row__name">${esc(product.name)}</div>
    <div class="de-shop-row__meta">${esc(note)}</div>
  </div>
  <span class="de-price">${cost}</span>
  <button class="de-btn de-btn--small ${owned || !canAfford || disabled ? '' : 'de-btn--primary'}" data-action="exchangePaid" data-code="${esc(code)}" data-ui-id="camp.ember.exchange.${esc(code)}" ${owned || !canAfford || disabled ? 'disabled' : ''}>${owned ? '已拥有' : '兑换'}</button>
</div>`;
        }).join('') : '<div class="de-panel__hint">兑换项目暂未配置。</div>';
        const lastHTML = paid.last?.message
            ? `<div class="de-commerce-result" role="status" data-ui-id="camp.ember.last">${esc(paid.last.message)}</div>`
            : '';
        const pendingHTML = paid.pendingOrder
            ? `<div class="de-panel__hint" data-ui-id="camp.ember.pending">有一笔支付待确认。请查询原订单，不要重复购买。</div>
               <div class="de-panel__row" style="margin-top:6px"><button class="de-btn de-btn--small de-btn--primary" data-action="recoverPaid" ${paid.busy ? 'disabled' : ''}>查询到账</button><button class="de-btn de-btn--small" data-action="refreshPaid" ${paid.busy ? 'disabled' : ''}>刷新资产</button></div>`
            : `<div class="de-panel__hint">没有待确认订单。</div>
               <div class="de-panel__row" style="margin-top:6px"><button class="de-btn de-btn--small" data-action="refreshPaid" ${paid.busy ? 'disabled' : ''}>刷新资产</button></div>`;
        const adRemaining = Math.max(0, (ads.limit || 10) - (ads.count || 0));
        const adDisabled = !ads.ready || !ads.supported || ads.starting || ads.busy || adRemaining <= 0;
        const adHTML = `<div class="de-panel__section">
  <div class="de-panel__section-title">看广告得余烬币</div>
  <div class="de-stat-row"><span>今日广告奖励</span><span data-ui-id="camp.ember.ad.count">${ads.count || 0}/${ads.limit || 10}</span></div>
  <div class="de-panel__row" style="margin-top:6px">
    <button class="de-btn de-btn--small ${adDisabled ? '' : 'de-btn--primary'}" data-action="watchRewardAd" data-ui-id="camp.ember.ad.watch" ${adDisabled ? 'disabled' : ''}>${ads.busy ? '广告进行中…' : adRemaining <= 0 ? '今日已满' : `看广告 +${ads.reward || 30} 余烬币`}</button>
    <button class="de-btn de-btn--small" data-action="retryAds" data-ui-id="camp.ember.ad.retry" ${ads.busy || ads.starting ? 'disabled' : ''}>${ads.starting ? '连接检测中…' : '重连 / 检测广告'}</button>
  </div>
  <div class="de-panel__hint" style="margin-top:6px">每账号每天最多 ${ads.limit || 10} 次，每次 ${ads.reward || 30} 余烬币；关闭或跳过不发放。</div>
  ${ads.starting ? '<div class="de-panel__hint">正在连接奖励账户、加载广告组件并检测支持情况…</div>' : ''}
  ${ads.error ? `<div class="de-commerce-result" role="status" data-ui-id="camp.ember.ad.error">${esc(ads.error)}</div>` : ''}
  ${ads.mock ? '<div class="de-panel__hint" style="color:#8adfa5">预览环境：模拟广告，不产生真实广告播放。</div>' : ''}
  ${ads.last?.message ? `<div class="de-panel__hint" style="color:#ffd9a0;border:1px solid rgba(201,162,39,0.35);background:rgba(201,162,39,0.08);padding:6px 8px;margin-top:6px" data-ui-id="camp.ember.ad.last">${esc(ads.last.message)}</div>` : ''}
</div>`;
        const tabsHTML = `<div class="de-tabs de-tabs--inner">
  <button class="de-tab ${this.local.emberTab === 'shop' ? 'is-active' : ''}" data-action="paidTab" data-tab="shop" data-ui-id="camp.ember.tab.shop">${local ? '赚币兑换' : '充值'}</button>
  <button class="de-tab ${this.local.emberTab === 'service' ? 'is-active' : ''}" data-action="paidTab" data-tab="service" data-ui-id="camp.ember.tab.service">余烬服务</button>
</div>`;
        const shopHTML = `<div class="de-panel__grid">
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">余烬币</div>
      <div class="de-stat-row"><span>当前余额</span><span class="de-ember-balance" data-ui-id="camp.ember.balance">${ember} 余烬币</span></div>
      <div class="de-panel__hint" style="margin-top:6px">${local ? '余烬币通过观看激励广告获取，用于下方游戏内兑换；本地测试余额保存在本机。' : `余烬币是受保护的账户资产，只能单向购买，不能兑换回平台货币。购买与到账由${esc(platformName())}处理。`}</div>
      ${paid.mock ? '<div class="de-panel__hint" style="color:#8adfa5">预览环境：测试支付，不产生真实扣款。</div>' : ''}
    </div>
    ${local ? '' : `<div class="de-panel__section">
      <div class="de-panel__section-title">充值 · 派对币支付</div>
      <div class="de-panel__hint" style="margin-bottom:8px">常规档位：1派对币兑换1余烬币。蓝色“派”为平台支付；余烬币用于游戏内兑换，不能反向兑换平台货币。</div>
      ${skuHTML}
    </div>`}
  </div>
  <div>
    ${adHTML}
    <div class="de-panel__section">
      <div class="de-panel__section-title">余烬用途</div>
      ${exchangeHTML}
      <div class="de-panel__hint" style="margin-top:8px">${local ? '兑换后权益立即生效并保存在本机。' : '价格数字为本次购买所需数量；支付成功后以服务器到账资产为准。'}</div>
    </div>
    ${local ? '' : `<div class="de-panel__section">
      <div class="de-panel__section-title">订单</div>
      ${pendingHTML}
    </div>`}
  </div>
</div>`;
        const serviceHTML = this.campEmberServicesHTML(w, serviceProducts, ember, disabled, local);
        const tabs = tabsHTML;
        const body = this.local.emberTab === 'service' ? serviceHTML : shopHTML;
        return `<div class="de-ember-store">${tabs}${status}${lastHTML}${body}</div>`;
    }

    campEmberServicesHTML(w, products, ember, disabled, local = false) {
        const byCode = new Map(products.map((product) => [product.code, product]));
        const costOf = (code) => {
            const product = byCode.get(code);
            return (product?.costs || [])
                .filter((item) => item.kind === 'currency' && item.key === 'ember')
                .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        };
        const productName = (code) => byCode.get(code)?.name || '';
        const buyDisabled = (code) => disabled || !byCode.has(code) || ember < costOf(code);
        const lowRunes = lowRuneOptions();
        const selectedLow = this.local.paidService.lowRuneCode;
        const lowProductCode = lowRunes.some((option) => option.code === selectedLow)
            ? selectedLow : lowRunes[0].code;
        const lowLabel = fixedRuneByCode(lowProductCode)?.label || '低阶符文';

        const runeRows = `
<div class="de-shop-row">
  <div class="de-shop-row__main">
    <div class="de-shop-row__name">随机高阶符文</div>
    <div class="de-shop-row__meta">15～25号随机，直接计入堆叠库存，不占格位</div>
  </div>
  <span class="de-price">${costOf(PAID_SERVICE.RUNE_RANDOM_HIGH)}</span>
  <button class="de-btn de-btn--small ${buyDisabled(PAID_SERVICE.RUNE_RANDOM_HIGH) ? '' : 'de-btn--primary'}"
    data-action="buyRuneRandom" data-ui-id="camp.ember.service.runeRandom"
    ${buyDisabled(PAID_SERVICE.RUNE_RANDOM_HIGH) ? 'disabled' : ''}>购买</button>
</div>
<div class="de-shop-row">
  <div class="de-shop-row__main">
    <div class="de-shop-row__name">固定低阶符文</div>
    <div class="de-shop-row__meta">1～14号自选，按所选符文固定发放</div>
    <select class="de-select" data-paid-select="lowRuneCode" data-ui-id="camp.ember.service.lowRuneSelect">
      ${lowRunes.map((option) => `<option value="${option.code}" ${option.code === lowProductCode ? 'selected' : ''}>${esc(option.label)}</option>`).join('')}
    </select>
  </div>
  <span class="de-price">${costOf(lowProductCode)}</span>
  <button class="de-btn de-btn--small ${buyDisabled(lowProductCode) ? '' : 'de-btn--primary'}"
    data-action="buyRuneFixed" data-ui-id="camp.ember.service.buyLowRune"
    ${buyDisabled(lowProductCode) ? 'disabled' : ''}>购买</button>
</div>`;

        const socketables = eligibleSocketItems(w.profile);
        const socketRows = socketables.length ? socketables.map((item, index) => {
            const max = BASE_BY_KEY[item.baseKey]?.sockets || item.maxSockets || 0;
            return `<div class="de-shop-row">
  <div class="de-shop-row__main">
    <div class="de-shop-row__name">${esc(item.name)}</div>
    <div class="de-shop-row__meta">无孔白板 · 这种底材最多 ${max} 孔</div>
  </div>
  <div class="de-panel__row">
    <button class="de-btn de-btn--small ${buyDisabled(PAID_SERVICE.SOCKET_RANDOM) ? '' : 'de-btn--primary'}"
      data-action="socketService" data-mode="random" data-item-id="${esc(item.id)}"
      data-ui-id="camp.ember.service.socket.random.${index}"
      ${buyDisabled(PAID_SERVICE.SOCKET_RANDOM) ? 'disabled' : ''}>随机孔 ${costOf(PAID_SERVICE.SOCKET_RANDOM)}</button>
    <button class="de-btn de-btn--small ${buyDisabled(PAID_SERVICE.SOCKET_MAX) ? '' : 'de-btn--primary'}"
      data-action="socketService" data-mode="max" data-item-id="${esc(item.id)}"
      data-ui-id="camp.ember.service.socket.max.${index}"
      ${buyDisabled(PAID_SERVICE.SOCKET_MAX) ? 'disabled' : ''}>满孔 ${costOf(PAID_SERVICE.SOCKET_MAX)}</button>
  </div>
</div>`;
        }).join('') : '<div class="de-panel__hint">背包里没有可打孔的无孔白板装备。先保留一件白色或精良底材。</div>';

        const slot = this.local.paidService.craftSlot;
        const craftBases = basesForSlot(slot);
        const selectedBase = craftBases.some((base) => base.key === this.local.paidService.craftBase)
            ? this.local.paidService.craftBase : (craftBases[0]?.key || '');
        const craftBaseLabel = BASE_BY_KEY[selectedBase]?.name || '底材';
        const craftDisabled = buyDisabled(PAID_SERVICE.CRAFT_EQUIPMENT) || !selectedBase;
        const craftRow = `<div class="de-shop-row">
  <div class="de-shop-row__main">
    <div class="de-shop-row__name">随机词条装备</div>
    <div class="de-shop-row__meta">指定部位与底材，随机蓝色或金色，词缀与数值随机</div>
    <div class="de-panel__row" style="margin-top:6px">
      <select class="de-select" data-paid-select="craftSlot" data-ui-id="camp.ember.service.craftSlot">
        ${CRAFT_SLOTS.map((entry) => `<option value="${entry.id}" ${entry.id === slot ? 'selected' : ''}>${entry.label}</option>`).join('')}
      </select>
      <select class="de-select" data-paid-select="craftBase" data-ui-id="camp.ember.service.craftBase">
        ${craftBases.map((base) => `<option value="${base.key}" ${base.key === selectedBase ? 'selected' : ''}>${esc(base.name)}</option>`).join('')}
      </select>
    </div>
  </div>
  <span class="de-price">${costOf(PAID_SERVICE.CRAFT_EQUIPMENT)}</span>
  <button class="de-btn de-btn--small ${craftDisabled ? '' : 'de-btn--primary'}"
    data-action="craftPaid" data-ui-id="camp.ember.service.craftBtn"
    ${craftDisabled ? 'disabled' : ''}>铸造</button>
</div>
<div class="de-panel__hint">当前选择：${esc(craftBaseLabel)}；结果不保证高于现有装备。</div>`;
        return `<div class="de-panel__section" style="margin-top:2px">
  <div class="de-panel__section-title">余烬服务</div>
  <div class="de-stat-row"><span>余烬币余额</span><span class="de-ember-balance" data-ui-id="camp.ember.service.balance">${ember}</span></div>
  <div class="de-panel__hint" style="margin-bottom:8px">${local ? '服务在本机扣除余烬币；生成物进入本机背包，不进入玩家交易。' : '服务由服务器扣除余烬币；生成物进入本机背包，不进入玩家交易。'}</div>
  ${w.ui.paid?.last?.message ? `<div class="de-panel__hint" style="color:#ffd9a0;border:1px solid rgba(201,162,39,0.35);background:rgba(201,162,39,0.08);padding:6px 8px;margin:4px 0 8px" data-ui-id="camp.ember.service.last">${esc(w.ui.paid.last.message)}</div>` : ''}
  <div class="de-panel__grid">
    <div>
      <div class="de-panel__section-title">符文服务</div>
      ${runeRows}
      <div class="de-panel__section-title" style="margin-top:12px">装备铸造</div>
      ${craftRow}
    </div>
    <div>
      <div class="de-panel__section-title">白板打孔</div>
      ${socketRows}
      <div class="de-panel__hint">只处理无孔白色/精良底材，不会覆盖已有孔或符文。</div>
    </div>
  </div>
  <div class="de-panel__hint" style="color:#8adfa5">${esc(productName(PAID_SERVICE.RUNE_RANDOM_HIGH) ? (local ? '本地测试目录已就绪。' : '可选服务已连接服务器目录。') : '服务商品尚未配置。')}</div>
</div>`;
    }

    /** 回响手册：免费收集轨，只兑换展示外观，不改变属性。 */
    campHandbookHTML(w) {
        const p = w.profile;
        const sum = echoSummary(p);
        const groups = Object.keys(ECHO_TYPES).map((type) => {
            const rows = ECHO_COSMETICS.filter((item) => item.type === type).map((item) => {
                const owned = sum.owned.includes(item.id);
                const equipped = sum.equipped[type]?.id === item.id;
                const affordable = sum.points >= item.cost;
                const swatch = item.color
                    ? `<span class="de-echo-swatch" style="background:${item.color}"></span>`
                    : '';
                let side;
                if (equipped) {
                    side = `<span class="de-echo-state is-on" data-ui-id="echo.equipped.${item.id}">已装备</span>`;
                } else if (owned) {
                    side = `<button class="de-btn de-btn--small" data-action="echoEquip" data-id="${item.id}" data-ui-id="echo.equip.${item.id}">装备</button>`;
                } else if (affordable) {
                    side = `<button class="de-btn de-btn--small" data-action="echoBuy" data-id="${item.id}" data-ui-id="echo.buy.${item.id}">兑换 ${item.cost}</button>`;
                } else {
                    side = `<button class="de-btn de-btn--small is-disabled" disabled data-ui-id="echo.buy.${item.id}" title="回响点不足">需 ${item.cost}</button>`;
                }
                return `<div class="de-echo-row${owned ? ' is-owned' : ''}" data-ui-id="echo.item.${item.id}">
  <div class="de-echo-row__main">
    <span class="de-echo-row__name">${swatch}${esc(item.name)}</span>
    <span class="de-echo-row__desc">${esc(item.desc)}</span>
    <span class="de-echo-row__desc">${owned ? '已拥有' : (affordable ? `消耗 ${item.cost} 回响点` : `还差 ${item.cost - sum.points} 回响点`)}</span>
  </div>
  <div class="de-echo-row__side">${side}</div>
</div>`;
            }).join('');
            return `<div class="de-panel__section"><div class="de-panel__section-title">${esc(ECHO_TYPES[type])}</div>${rows}</div>`;
        }).join('');
        const rules = `图鉴新发现 +${ECHO_RULES.codex} · 守门者首杀 +${ECHO_RULES.guardian} · 周常完成 +${ECHO_RULES.weekly} · 挑战层首通 +${ECHO_RULES.challenge}`;
        return `<div class="de-echo-head" data-ui-id="echo.summary">
  <div class="de-echo-points"><b id="de-echo-points" data-ui-id="echo.points">${sum.points}</b><span>回响点</span></div>
  <div class="de-echo-meta">图鉴 ${sum.codexCount} · 守门者 ${sum.guardianCount} · 周常 ${sum.weeklyCount} · 挑战 ${sum.challengeCount}<br>${rules}</div>
</div>
<div class="de-panel__hint">免费收集轨，只影响称号、头像框与传送门颜色，不改变任何属性。${sum.backfilled ? '旧档已按已有进度补算回响点；外观仍需重新兑换。' : ''}</div>
<div data-ui-id="echo.list">${groups}</div>`;
    }

    campStashHTML(w) {
        // 旧 session 的 stashTab 可能是空值/未知值，统一兜底到一般仓库。
        const tab = this.local.stashTab === 'stack' ? 'stack' : (this.local.stashTab === 'shared' ? 'shared' : 'general');
        this.local.stashTab = tab;
        const tabs = `<div class="de-tabs de-tabs--inner" data-ui-id="stash.tabs">
  <button class="de-tab ${tab === 'general' ? 'is-active' : ''}" data-action="stashTab" data-tab="general" data-ui-id="stash.tab.general">一般仓库</button>
  <button class="de-tab ${tab === 'stack' ? 'is-active' : ''}" data-action="stashTab" data-tab="stack" data-ui-id="stash.tab.stack">堆叠物</button>
  <button class="de-tab ${tab === 'shared' ? 'is-active' : ''}" data-action="stashTab" data-tab="shared" data-ui-id="stash.tab.shared">公共库</button>
</div>`;
        if (tab === 'stack') return tabs + this.stackStashHTML(w);
        if (tab === 'shared') return tabs + this.sharedStashHTML(w);
        return tabs + this.generalStashHTML(w);
    }

    stackStashHTML(w) {
        const entries = stackEntries(w.profile, w.ui.cube);
        const rows = entries.map((entry) => {
            const item = entry.item;
            const noStock = entry.available <= 0;
            const full = w.ui.cube.length >= 7;
            const canAdd = !noStock && !full;
            const label = noStock ? (entry.count > 0 ? '已预留' : '未拥有') : full ? '熔炉已满' : '加入一份';
            const shardClass = entry.key === WORLDSTONE_KEY ? ' de-stack-material--shard' : '';
            return `<button class="de-stack-material${shardClass} ${canAdd ? '' : 'is-unavailable'}" data-action="cubeAddMaterial" data-material-key="${entry.key}" data-ui-id="stash.material.${entry.key}" ${canAdd ? '' : 'disabled'} title="${esc(item.name)}：总数 ${entry.count}，可用 ${entry.available}，预留 ${entry.reserved}">
  ${itemArtHTML(item, 'de-item-art--row')}
  <span class="de-stack-material__main"><span style="color:${itemRarityColor(item)}">${esc(item.name)}</span><span class="de-stack-material__quantity">数量 <b>${entry.count}</b> · 可用 ${entry.available}${entry.reserved ? ` · 预留 ${entry.reserved}` : ''}</span></span>
  <span class="de-stack-material__add">${label}</span>
</button>`;
        });
        return `<div class="de-panel__section de-stack-section">
  <div class="de-panel__section-title">堆叠物 · 固定 64 项 · 当前角色独享</div>
  <div class="de-panel__hint">符文、宝石与世界之石碎片不占背包或一般仓库格位。点击一次向秘法熔炉预留一份，可连续加入；成功合成才扣库存。</div>
  <div class="de-stack-scroll" data-ui-id="stash.stack.scroll"><div class="de-stack-grid" data-ui-id="stash.stack.grid">${rows.join('')}</div></div>
  <div class="de-panel__row de-stack-footer"><span data-ui-id="stash.reserved">熔炉已放入 ${w.ui.cube.length}/7 份</span><button class="de-btn de-btn--small" data-action="campTab" data-tab="cube" data-ui-id="stash.gotoCube">查看秘法熔炉</button><button class="de-btn de-btn--small" data-action="cubeClear">解除全部预留</button></div>
</div>`;
    }

    generalStashHTML(w) {
        const p = w.profile;
        const capacity = Math.max(stashCapacity(p), p.stash.length);
        const cellCount = Math.max(STASH_SIZE, capacity);
        const cells = [];
        for (let i = 0; i < cellCount; i++) {
            const item = p.stash[i];
            if (!item) {
                cells.push('<div class="de-inv-cell"></div>');
            } else {
                const color = itemRarityColor(item);
                cells.push(`<button class="de-inv-cell" data-action="takeStash" data-item-id="${item.id}" data-ui-id="stash.cell.${i}" title="${esc(item.name)}" style="--rarity:${color}">
  <span class="de-inv-cell__dot" style="background:${color}"></span>
  ${itemArtHTML(item, 'de-item-art--cell')}
  ${item.stack > 1 ? `<span class="de-inv-cell__stack">${item.stack}</span>` : ''}
</button>`);
            }
        }
        return `<div class="de-panel__section">
  <div class="de-panel__section-title">仓库 ${p.stash.length}/${capacity}</div>
  <div class="de-panel__hint">点击仓库物品取回背包。装备与极品词缀值得长期保留。${p.benefits?.stashExpanded ? ' 已通过余烬扩容 +30 格。' : ''}</div>
  <div class="de-inv-scroll de-inv-scroll--stash" data-ui-id="stash.scroll">
    <div class="de-stash-grid" data-ui-id="stash.grid" style="margin-top:2px">${cells.join('')}</div>
  </div>
  <div class="de-panel__row" style="margin-top:10px"><button class="de-btn de-btn--small" data-action="openPanel" data-panel="inventory">打开背包</button></div>
</div>`;
    }

    /** 账号级公共库：全角色共享；固定容量、不可直接出售，点击取回到当前角色背包。 */
    sharedStashHTML(w) {
        const p = w.profile;
        const stash = this.sharedStashList();
        const capacity = sharedStashCapacity();
        const cellCount = Math.max(capacity, stash.length);
        const cells = [];
        for (let i = 0; i < cellCount; i++) {
            const item = stash[i];
            if (!item) {
                cells.push('<div class="de-inv-cell"></div>');
                continue;
            }
            const color = itemRarityColor(item);
            const check = canEquip(item, p.classId, p.level);
            const flag = check.ok ? '' : '<span class="de-inv-cell__flag">限</span>';
            const title = check.ok
                ? `${item.name} · 点击取回到当前角色背包`
                : `${item.name} · ${check.reason}（仍可取回背包，装备时校验）`;
            cells.push(`<button class="de-inv-cell${check.ok ? '' : ' is-restricted'}" data-action="takeShared" data-item-id="${item.id}" data-ui-id="sharedStash.cell.${i}" title="${esc(title)}" style="--rarity:${color}">
  <span class="de-inv-cell__dot" style="background:${color}"></span>
  ${itemArtHTML(item, 'de-item-art--cell')}
  ${item.stack > 1 ? `<span class="de-inv-cell__stack">${item.stack}</span>` : ''}${flag}
</button>`);
        }
        return `<div class="de-panel__section" data-ui-id="sharedStash.section">
  <div class="de-panel__section-title">公共库 ${stash.length}/${capacity} · 所有角色共享</div>
  <div class="de-panel__hint">存入方式与仓库一致；点击物品取回到当前角色背包。职业与等级限制在装备时生效；公共库内不可直接出售。</div>
  <div class="de-inv-scroll de-inv-scroll--stash" data-ui-id="sharedStash.scroll">
    <div class="de-stash-grid" data-ui-id="sharedStash.grid" style="margin-top:2px">${cells.join('')}</div>
  </div>
  <div class="de-panel__row" style="margin-top:10px"><button class="de-btn de-btn--small" data-action="openPanel" data-panel="inventory">打开背包</button></div>
</div>`;
    }

    pendingLabel(entry) {
        return pendingEntryLabel(entry);
    }

    /** 待领取动作：普通奖励领取；二选一为每个合法选项提供独立按钮。 */
    pendingActionHTML(entry, prefix = 'quest') {
        if (!entry) return '';
        if (entry.kind === 'choice') {
            const options = entry.options || [];
            if (!options.length) return '';
            return `<div class="de-panel__row de-quest-choice-actions">${options.map((option) => `
  <button class="de-btn de-btn--small de-quest-choice-btn" data-action="chooseQuest" data-pending-id="${esc(entry.id)}" data-option-id="${esc(option.id)}" data-ui-id="${prefix}.choice.${esc(option.id)}">${esc(option.label)}</button>`).join('')}</div>`;
        }
        return `<button class="de-btn de-btn--small" data-action="claimQuest" data-pending-id="${esc(entry.id)}" data-ui-id="${prefix}.claim">领取</button>`;
    }

    chapterRewardStateText(chapter) {
        if (!chapter) return '后续层取得';
        switch (chapter.chapterRewardState) {
            case 'choice_pending': return '奖励待选择（按 O）';
            case 'granted_pending': return '已结算 · 装备待领取';
            case 'already_granted': return '已结算';
            case 'pending': return '奖励待领取';
            case 'deferred': return chapter.chapterCleared ? '已封存 · 待终章结算' : '本章末完成后封存';
            default: return '后续层取得';
        }
    }

    /* ---------------------- S06：章节、烬印与奖励投影 ---------------------- */

    /** 守门者专属掉落提示：只读当前深度映射，不参与掉落结算。 */
    bossExclusiveHintHTML(depth) {
        const exclusive = bossSpecialDropForDepth(depth);
        if (!exclusive) return '';
        return `<div class="de-stat-row"><span>守门者专属</span><span style="color:#ffcf5c">${esc(exclusive.name)}</span></div>
  <div class="de-panel__hint">首次击败该守门者必掉专属暗金；重复挑战有概率再次掉落。</div>`;
    }

    chapterStripHTML(snap, profile) {
        const timeline = snap.chapterTimeline || chapterTimeline(profile, snap.depth || 0);
        const nodes = timeline.nodes || [];
        return `<div class="de-chapter-strip" data-ui-id="quest.chapterStrip">
  ${nodes.map((node) => `<div class="de-chapter-node${node.current ? ' is-current' : ''}${node.cleared ? ' is-cleared' : ''}${node.sealOwned ? ' is-sealed' : ''}" data-ui-id="quest.chapterNode.${node.id}">
    <span class="de-chapter-node__index">${node.id}</span>
    <span class="de-chapter-node__name">${esc(node.theme)}</span>
    <span class="de-chapter-node__meta">${node.cleared ? '已通关' : node.current ? `当前 · 第 ${node.fromDepth}-${node.toDepth} 层` : `第 ${node.fromDepth}-${node.toDepth} 层`}</span>
    ${node.hasSeal ? `<span class="de-chapter-node__seal">${esc(node.sealName)}${node.sealOwned ? ' ✓' : ' ·'}</span>` : '<span class="de-chapter-node__seal">无新增烬印</span>'}
  </div>`).join('')}
</div>`;
    }

    sealSlotCellsHTML(profile) {
        const slots = sealSlots(profile);
        return `<div class="de-seal-slots" data-ui-id="quest.sealSlots">
  ${slots.map((slot) => `<div class="de-seal-slot${slot.owned ? ' is-owned' : ''}" data-ui-id="quest.seal.${slot.key}" title="${esc(slot.chapterName)} · 第 ${slot.depth} 层首通获得">
    <span class="de-seal-slot__glyph">${slot.owned ? '◆' : '◇'}</span>
    <span class="de-seal-slot__name">${esc(slot.name)}</span>
    <span class="de-seal-slot__meta">${slot.owned ? '已归位' : `第 ${slot.depth} 层`}</span>
  </div>`).join('')}
</div>`;
    }

    rewardCellsHTML(preview) {
        if (!preview) return '<div class="de-reward-grid" data-ui-id="quest.rewards"><span class="de-reward-cell de-reward-cell--muted">已领取</span></div>';
        const cells = [];
        if (preview.gold) {
            cells.push(`<span class="de-reward-cell de-reward-cell--gold" data-ui-id="quest.reward.gold">${preview.gold} 金币</span>`);
        }
        if (preview.material) {
            const color = RARITIES[preview.material.rarity]?.color || '#c9a227';
            const count = Math.max(1, Number(preview.material.count) || 1);
            cells.push(`<span class="de-reward-cell" data-ui-id="quest.reward.material" style="--rarity:${color}">${esc(preview.material.name)}${count > 1 ? ` ×${count}` : ''}</span>`);
        }
        if (preview.potion) {
            cells.push(`<span class="de-reward-cell de-reward-cell--potion" data-ui-id="quest.reward.potion">${preview.potion.kind === 'mp' ? '法力' : '治疗'}药水 ×${preview.potion.count}</span>`);
        }
        if (preview.item) {
            const color = RARITIES[preview.item.rarity]?.color || '#f2d45c';
            cells.push(`<span class="de-reward-cell" data-ui-id="quest.reward.item" style="--rarity:${color}">${esc(preview.item.name)}</span>`);
        }
        return `<div class="de-reward-grid" data-ui-id="quest.rewards">${cells.join('') || '<span class="de-reward-cell de-reward-cell--muted">无额外奖励</span>'}</div>`;
    }

    claimFeedbackHTML() {
        const feedback = this.local.claimFeedback;
        if (!feedback) return '';
        return `<div class="de-claim-feedback${feedback.ok ? ' is-ok' : ' is-warn'}" data-ui-id="quest.claimFeedback">${esc(feedback.text)}</div>`;
    }

    /** 危险支线倒计时只读快照；面板暂停时 run.clockMs 冻结，数字也会停住。 */
    sideTimerText(side) {
        if (!side?.timer || !side.accepted) return '';
        if (side.timer.running) return `剩余 ${Math.max(1, Math.ceil(side.timer.remainingMs / 1000))} 秒`;
        if (!side.timer.started) return 'Boss 交战后开始计时';
        return '';
    }

    questHTML(w) {
        const p = w.profile;
        const snap = floorQuestSnapshot(w.run, p);
        const pending = snap.pending || [];
        if (snap.mode !== 'full') {
            return `${this.panelHead('目标', `已解锁深度 1-${p.maxDepth} · 首通 ${p.quest?.firstClears?.length || 0} 层`, `
  <button class="de-btn de-btn--small" data-action="openCodex" data-ui-id="quest.codexBtn">回响录</button>
  <button class="de-btn de-btn--small" data-action="closePanel" data-ui-id="quest.closeBtn">返回</button>`)}
<div class="de-panel__section">
  <div class="de-panel__section-title">当前没有本层目标</div>
  <div class="de-panel__hint">第 10 层及以上暂时沿用旧的“击败 Boss 即开门”流程，不会显示空任务，也不会阻止开门。${p.quest?.pending?.length ? ` 你有 ${p.quest.pending.length} 项奖励待领取，可在远征页领取。` : ''}</div>
</div>
<div class="de-panel__section">
  <div class="de-panel__section-title">章节进度</div>
  ${this.chapterStripHTML(snap, p)}
</div>
<div class="de-panel__section">
  <div class="de-panel__section-title">三烬印</div>
  ${this.sealSlotCellsHTML(p)}
</div>
<div class="de-panel__section">
  <div class="de-panel__section-title">待领取奖励 · ${snap.pending?.length || 0}</div>
  ${(snap.pending || []).length ? (snap.pending || []).map((entry) => `<div class="de-quest-pending-row de-quest-choice-row" data-ui-id="quest.pending.${esc(entry.id)}">
    <span>${esc(this.pendingLabel(entry))}</span>
    ${this.pendingActionHTML(entry, 'quest')}
  </div>`).join('') : '<div class="de-panel__hint">没有待领取奖励。</div>'}
  ${this.claimFeedbackHTML()}
</div>`;
        }
        const main = snap.main;
        const rows = main ? main.steps.map((step) => {
            const value = step.required > 1 ? `${step.progress}/${step.required}` : (step.done ? '已完成' : (step.locked ? '未解锁' : '进行中'));
            return `<div class="de-quest-detail-row${step.done ? ' is-done' : ''}"><span>${esc(step.label)}</span><b>${esc(value)}</b></div>`;
        }).join('') : '<div class="de-panel__hint">主线尚未激活；完成或跳过教学后自动出现。</div>';
        const sideRows = (snap.sides || []).map((side) => {
            const progress = side.done ? '已完成' : `${side.progress}/${side.required}`;
            const action = (side.offered || side.abandoned)
                ? `<button class="de-btn de-btn--small" data-action="acceptQuest" data-uid="${esc(side.uid)}" data-ui-id="quest.accept">${side.abandoned ? '重新接取' : '接取'}</button>`
                : side.accepted
                    ? `<button class="de-btn de-btn--small" data-action="abandonQuest" data-uid="${esc(side.uid)}" data-ui-id="quest.abandon">放弃</button>`
                    : '';
            const stateText = side.accepted ? '已接取' : side.offered ? '可接取'
                : side.abandoned ? '已放弃' : side.state === 'completed' ? '已完成'
                    : side.state === 'expired' ? '已失效' : side.state === 'failed' ? '已失败'
                        : side.state === 'replaced' ? '已替换' : side.state;
            const tier = side.dangerous ? '危险' : (side.lightweight ? '轻量' : '标准');
            const badgeClass = side.dangerous ? 'de-quest-badge de-quest-badge--danger' : 'de-quest-badge de-quest-badge--side';
            const timerText = this.sideTimerText(side);
            const failText = side.state === 'failed' && side.failureReason
                ? (side.failureReason === 'timeout' ? '限时已到' : side.failureReason === 'boss_summons' ? 'Boss 已召唤 2 次援军' : '已失败')
                : '';
            return `<div class="de-quest-task${side.dangerous ? ' de-quest-task--danger' : ''}" data-ui-id="quest.side.${esc(side.templateId || side.uid)}" data-dangerous="${side.dangerous ? '1' : '0'}">
  <div class="de-quest-detail-row${side.done ? ' is-done' : ''}${side.state === 'failed' ? ' is-failed' : ''}">
    <span><span class="${badgeClass}">${tier}</span>${esc(side.title)} · ${esc(stateText)}${timerText ? ` · <span class="de-quest-timer">${esc(timerText)}</span>` : ''}</span>
    <b>${esc(progress)}</b>
  </div>
  <div class="de-quest-pending-row">
    <span class="de-panel__hint">${esc(side.stepLabel || side.subtitle)}${failText ? ` · ${esc(failText)}` : ''}</span>
    ${action}
  </div>
  ${side.dangerous && (side.offered || side.abandoned) ? `<div class="de-quest-danger-note">${esc(side.dangerText || '危险委托：失败只失去奖励。')}</div>` : ''}
  ${this.rewardCellsHTML(side.reward)}
</div>`;
        }).join('');
        const side = `<div class="de-panel__section" data-ui-id="quest.sides"><div class="de-panel__section-title">本层支线 · ${(snap.sides || []).length}</div>
  ${sideRows || '<div class="de-panel__hint">本层没有可生成的支线（不会下发不可完成任务）。</div>'}
  <div class="de-panel__hint">每层两项基础委托，首个轻量自动接取；第 4 层起有概率出现第 3 项危险委托，必须手动接取。最多同时接取 2 个，危险目标占 1 个名额。轻量/标准支线会回填接取前已发生的事实；危险失败只失去本次奖励，不扣金币、不结束远征。</div></div>`;
        const chapter = `<div class="de-panel__section">
  <div class="de-panel__section-title">章节进度</div>
  ${this.chapterStripHTML(snap, p)}
  ${snap.chapter ? `<div class="de-stat-row"><span>当前章节</span><span>${esc(snap.chapter.name)} · ${esc(snap.chapter.theme)}</span></div>
  <div class="de-stat-row"><span>守门者</span><span>${esc(snap.chapter.bossName)}</span></div>
  ${this.bossExclusiveHintHTML(snap.depth)}
  ${snap.chapter.hasSeal
      ? `<div class="de-stat-row"><span>${esc(snap.chapter.sealName)}</span><span>${snap.chapter.sealOwned ? '已获得' : (snap.chapter.chapterEnd ? '本章末可取得' : '后续层取得')}</span></div>`
      : `<div class="de-stat-row"><span>章节回响</span><span>${this.chapterRewardStateText(snap.chapter)}</span></div>`}` : ''}
  ${w.ui.finale ? `<div class="de-panel__row"><button class="de-btn de-btn--small" data-action="openPanel" data-panel="finale" data-ui-id="quest.finaleBtn">查看终章结算</button></div>` : ''}
  <div class="de-panel__section-title" style="margin-top:10px">三烬印槽</div>
  ${this.sealSlotCellsHTML(p)}
</div>`;
        const pendingRows = pending.length ? pending.map((entry) => `<div class="de-quest-pending-row de-quest-choice-row" data-ui-id="quest.pending.${esc(entry.id)}">
  <span><span class="de-reward-cell de-reward-cell--pending">${esc(this.pendingLabel(entry))}</span></span>
  ${this.pendingActionHTML(entry, 'quest')}
</div>`).join('') : '<div class="de-panel__hint">没有待领取奖励。</div>';
        return `${this.panelHead('本层目标', `${main?.title || ''} · 第 ${snap.depth} 层`, `
  <button class="de-btn de-btn--small" data-action="openCodex" data-ui-id="quest.codexBtn">回响录</button>
  <button class="de-btn de-btn--small" data-action="closePanel" data-ui-id="quest.closeBtn">返回</button>`)}
<div class="de-tabs de-tabs--inner" data-ui-id="quest.tabs">
  <span class="de-tab is-active" data-ui-id="quest.tab.quest">本层目标</span>
  <button class="de-tab" data-action="openCodex" data-ui-id="quest.tab.codex">回响录</button>
</div>
<div class="de-panel__grid">
  <div>
    <div class="de-panel__section" data-ui-id="quest.main">
      <div class="de-panel__section-title"><span class="de-quest-badge de-quest-badge--main">主线</span>主线步骤${snap.chapter ? ` · ${esc(snap.chapter.name)}` : ''}</div>
      ${rows}
      ${this.rewardCellsHTML(main?.reward)}
      ${snap.cleared ? '<div class="de-panel__hint" style="color:#8adfa5">本层已通关，传送门已开启，可进入下一层。</div>' : `<div class="de-panel__hint">${esc((main?.steps || []).map((step) => step.label).join(' → '))}。顺序可交换，但残片必须在仪式与守门者都完成后才能取回。</div>`}
    </div>
    ${chapter}
    ${side}
  </div>
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">待领取奖励 · ${pending.length}</div>
      ${pendingRows}
      ${this.claimFeedbackHTML()}
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">回响</div>
      <div class="de-stat-row"><span>回响余烬层数</span><span>${p.quest?.echo?.stacks || 0}/3</span></div>
      <div class="de-stat-row"><span>本层首通</span><span>${p.quest?.firstClears?.includes(snap.depth) ? '已记录' : '未记录'}</span></div>
      <div class="de-stat-row"><span>已解锁最深</span><span>第 ${p.maxDepth} 层</span></div>
      <div class="de-stat-row"><span>称号</span><span>${esc((p.quest?.titles || []).join(' · ') || '尚无')}</span></div>
      <div class="de-stat-row"><span>无尽回响</span><span>${p.quest?.endless?.unlocked ? '已解锁' : '未解锁'}</span></div>
    </div>
  </div>
</div>`;
    }

    finaleHTML(w) {
        const p = w.profile;
        const f = w.ui.finale || null;
        const title = f?.title || (p.quest?.titles || [])[0] || '拾烬者';
        const itemRarity = f?.itemRarity ? (RARITIES[f.itemRarity]?.name || f.itemRarity) : '';
        const itemText = f?.itemName ? `${esc(f.itemName)}${itemRarity ? `（${esc(itemRarity)}）` : ''}` : '保底装备已结算';
        const itemState = f?.itemPending
            ? '已进入待领取；腾出背包或仓库空间后领取。'
            : '已放入背包。';
        return `${this.panelHead('终章 · 回响尽头', `第 ${f?.depth || 9} 层终章结算 · 首次通关`, `
  <button class="de-btn de-btn--small" data-action="closePanel" data-ui-id="finale.close">稍后决定</button>`)}
<div class="de-panel__grid">
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">封印凭证</div>
      <div class="de-stat-row"><span>三印归位</span><span>${p.quest?.fragments?.memory && p.quest?.fragments?.life && p.quest?.fragments?.price ? '3/3' : '未齐'}</span></div>
      <div class="de-stat-row"><span>终章首通</span><span>已记录</span></div>
      <div class="de-stat-row"><span>无尽回响</span><span>${p.quest?.endless?.unlocked ? '已解锁' : '未解锁'}</span></div>
      ${this.sealSlotCellsHTML(p)}
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">回响余烬</div>
      <div class="de-stat-row"><span>层数</span><span>${p.quest?.echo?.stacks || 0}/3</span></div>
      <div class="de-panel__hint">第 10 层起进入无尽回响，沿用旧轮换 Boss；不再发放章节奖励或第四枚烬印。</div>
    </div>
  </div>
  <div>
    <div class="de-panel__section" data-ui-id="finale.reward">
      <div class="de-panel__section-title">终章结算</div>
      <div class="de-stat-row"><span>称号</span><span>${esc(title)}</span></div>
      <div class="de-stat-row"><span>保底装备</span><span>${itemText}</span></div>
      <div class="de-panel__hint">${esc(itemState)}</div>
      <div class="de-panel__row" style="margin-top:10px">
        <button class="de-btn de-btn--primary" data-action="finaleContinue" data-ui-id="finale.continue">继续深入 · 无尽回响</button>
        <button class="de-btn" data-action="finaleReturn" data-ui-id="finale.return">返回灰烬营地</button>
      </div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">下一步</div>
      <div class="de-panel__hint">继续深入会直接进入第 10 层；返回营地会保留这次已通关远征，之后仍可从远征门继续。</div>
    </div>
  </div>
</div>`;
    }

    codexHTML(w) {
        const p = w.profile;
        const quest = p.quest || {};
        const page = clamp(Math.round(Number(w.ui.codexPage) || 0), 0, 2);
        const tabs = ['三烬印', '章节', '首通'];
        const timeline = chapterTimeline(p, p.selectedDepth || p.maxDepth || 1);
        const clears = (quest.firstClears || []).slice().sort((a, b) => a - b);
        const pageSize = 6;
        const pageCount = Math.max(1, Math.ceil(clears.length / pageSize));
        const historyPage = clamp(Math.round(Number(w.ui.codexHistoryPage) || 0), 0, pageCount - 1);
        let body = '';
        if (page === 0) {
            const slots = sealSlots(p);
            body = `<div class="de-panel__section">
  <div class="de-panel__section-title">三烬印</div>
  <div class="de-seal-slots de-seal-slots--large" data-ui-id="codex.seals">
    ${slots.map((slot) => `<div class="de-seal-slot${slot.owned ? ' is-owned' : ''}" data-ui-id="codex.seal.${slot.key}">
      <span class="de-seal-slot__glyph">${slot.owned ? '◆' : '◇'}</span>
      <span class="de-seal-slot__name">${esc(slot.name)}</span>
      <span class="de-seal-slot__meta">${slot.owned ? '已归位' : '未获得'}</span>
      <span class="de-seal-slot__meta">${esc(slot.chapterName)} · 第 ${slot.depth} 层</span>
    </div>`).join('')}
  </div>
  <div class="de-panel__hint">烬印只在章节末层（第 2/4/6 层）首通时获得，三枚分别来自记忆、生命与代价。重打不会重复获得；第三/终章不新增烬印。</div>
</div>`;
        } else if (page === 1) {
            body = `<div class="de-panel__section">
  <div class="de-panel__section-title">章节完成记录</div>
  <div class="de-codex-list">
    ${timeline.nodes.map((node) => `<div class="de-codex-row${node.cleared ? ' is-done' : ''}" data-ui-id="codex.chapter.${node.id}">
      <span class="de-codex-row__main"><b>${esc(node.name)}</b><span>${esc(node.theme)} · 第 ${node.fromDepth}-${node.toDepth} 层 · ${esc(node.bossName)}</span></span>
      <span class="de-codex-row__state">${node.cleared ? (node.claimed ? '已通关 · 奖励已领' : '已通关') : node.current ? '进行中' : '未开始'}</span>
    </div>`).join('')}
  </div>
  <div class="de-panel__hint">章节完成以该章末层首通为准；回响残片与烬印分开记录。</div>
</div>`;
        } else {
            const start = historyPage * pageSize;
            const rows = clears.slice(start, start + pageSize);
            body = `<div class="de-panel__section">
  <div class="de-panel__section-title">首次通关历史 · ${clears.length} 层</div>
  ${rows.length ? `<div class="de-codex-list">${rows.map((depth, index) => {
            const chapter = chapterForDepth(depth);
            return `<div class="de-codex-row is-done" data-ui-id="codex.row.${start + index}">
      <span class="de-codex-row__main"><b>第 ${depth} 层</b><span>${chapter ? `${esc(chapter.name)} · ${esc(chapter.theme)}` : '深层远征'}</span></span>
      <span class="de-codex-row__state">首通已记录${chapter && chapter.chapterEndDepth === depth && chapter.sealKey ? ` · ${esc(chapter.sealName)}` : ''}</span>
    </div>`;
        }).join('')}</div>` : '<div class="de-panel__hint">还没有首次通关记录；完成第 1 层主线后会写入这里。</div>'}
  <div class="de-codex-pager">
    <button class="de-btn de-btn--small" data-action="codexTurn" data-dir="-1" data-ui-id="codex.prevBtn" ${historyPage <= 0 ? 'disabled' : ''}>上一页</button>
    <span class="de-panel__hint" data-ui-id="codex.pageLabel">${historyPage + 1} / ${pageCount}</span>
    <button class="de-btn de-btn--small" data-action="codexTurn" data-dir="1" data-ui-id="codex.nextBtn" ${historyPage >= pageCount - 1 ? 'disabled' : ''}>下一页</button>
  </div>
</div>`;
        }
        return `${this.panelHead('回响录', `已解锁深度 1-${p.maxDepth} · 首通 ${clears.length} 层 · 回响余烬 ${quest.echo?.stacks || 0}/3`, `
  <button class="de-btn de-btn--small" data-action="closeCodex" data-ui-id="codex.backBtn">返回</button>`)}
<div class="de-tabs de-tabs--inner" data-ui-id="codex.tabs">
  ${tabs.map((label, index) => `<button class="de-tab${page === index ? ' is-active' : ''}" data-action="codexTab" data-page="${index}" data-ui-id="codex.tab.${['seals', 'chapters', 'history'][index]}">${label}</button>`).join('')}
</div>
<div data-ui-id="codex.page" data-page="${page}">
  ${body}
  <div class="de-panel__hint">回响录只读档案，不会发放或消耗任何奖励。</div>
</div>`;
    }

    /** 装备图鉴：暗金与套装收集进度、来源提示与账号级小加成。 */
    collectionHTML(w) {
        const p = w.profile;
        const codex = p.itemCodex || { uniques: [], sets: [] };
        const ownedUniques = new Set(codex.uniques || []);
        const ownedSets = new Set(codex.sets || []);
        const total = itemCodexTotal(codex);
        const totalPieces = UNIQUES.length + SETS.reduce((sum, set) => sum + set.pieces.length, 0);
        const tiers = [
            { need: 4, text: '金币寻找 +3%' },
            { need: 8, text: '魔法装备寻找 +3%' },
            { need: 12, text: '全抗 +5%' },
            { need: 16, text: '生命上限 +3%' },
        ];
        const exclusiveKeys = new Set(Object.values(BOSS_SPECIAL_DROPS || {}));
        const uniqueRows = UNIQUES.map((unique) => {
            const owned = ownedUniques.has(unique.key);
            const base = BASE_BY_KEY[unique.baseKey];
            const exclusive = exclusiveKeys.has(unique.key);
            const label = owned ? unique.name : '？？？';
            const sub = owned
                ? `${base?.name || ''} · 物等 ${unique.ilvl}${exclusive ? ' · 守门者专属' : ''}`
                : `未发现${exclusive ? ' · 守门者专属' : ''} · 物等 ${unique.ilvl}`;
            return `<div class="de-codex-row${owned ? ' is-done' : ''}" data-ui-id="collection.unique.${esc(unique.key)}">
  <span class="de-codex-row__main"><b style="color:${owned ? RARITIES.unique.color : '#7a7468'}">${esc(label)}</b><span>${esc(sub)}</span></span>
  <span class="de-codex-row__state">${owned ? '已发现' : '未发现'}</span>
</div>`;
        }).join('');
        const setRows = SETS.map((set) => {
            const pieces = set.pieces.map((piece) => {
                const key = `${set.key}:${piece.key}`;
                const owned = ownedSets.has(key);
                return `<div class="de-codex-row${owned ? ' is-done' : ''}" data-ui-id="collection.set.${esc(set.key)}.${esc(piece.key)}">
  <span class="de-codex-row__main"><b style="color:${owned ? RARITIES.set.color : '#7a7468'}">${esc(owned ? piece.name : '？？？')}</b><span>${esc(set.name)} · ${esc(BASE_BY_KEY[piece.baseKey]?.name || '')} · 物等 ${piece.ilvl}</span></span>
  <span class="de-codex-row__state">${owned ? '已发现' : '未发现'}</span>
</div>`;
            }).join('');
            const ownedCount = set.pieces.filter((piece) => ownedSets.has(`${set.key}:${piece.key}`)).length;
            return `<div class="de-panel__section">
  <div class="de-panel__section-title">${esc(set.name)} · ${ownedCount}/${set.pieces.length}</div>
  ${pieces}
</div>`;
        }).join('');
        const tierRows = tiers.map((tier) => {
            const active = total >= tier.need;
            return `<div class="de-stat-row${active ? '' : ' is-muted'}" data-ui-id="collection.bonus.${tier.need}">
  <span>${tier.need} 件</span><span style="color:${active ? '#8adfa5' : '#8a8474'}">${esc(tier.text)}${active ? ' · 已生效' : ''}</span>
</div>`;
        }).join('');
        return `${this.panelHead('装备图鉴', `已发现 ${total}/${totalPieces} 件暗金与套装`, `
  <button class="de-btn de-btn--small" data-action="closePanel" data-ui-id="collection.close">返回</button>`)}
<div class="de-panel__grid">
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">收集加成</div>
      <div class="de-stat-row" data-ui-id="collection.total"><span>已发现</span><span>${total}/${totalPieces}</span></div>
      ${tierRows}
      <div class="de-panel__hint">加成按已发现件数自动生效，不占装备栏、不发放第二件物品；未发现的条目只显示轮廓。</div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">暗金 · ${ownedUniques.size}/${UNIQUES.length}</div>
      ${uniqueRows}
    </div>
  </div>
  <div>
    ${setRows}
  </div>
</div>`;
    }

    settingsHTML(w) {
        const sound = this.audio?.snapshot?.() || {};
        const muted = this.audio ? !!sound.muted : w.profile?.settings?.sound === false;
        const unlocked = !!sound.unlocked;
        const soundLabel = sound.supported === false ? '不可用' : muted ? '已静音' : !unlocked ? '未开启' : '已开启';
        const floating = w.profile?.settings?.floating || {};
        const cloud = this.worldSystem?.cloud || {};
        const autoUpload = w.profile?.settings?.autoCloudUpload !== false;
        const cloudSupported = cloud.status !== 'unsupported';
        const cloudBusy = cloud.status === 'logging' || cloud.status === 'loading' || !!cloud.pendingUpload;
        const cloudLabel = !cloudSupported ? '当前平台不支持云存档'
            : !cloud.authed ? '未登录 · 登录后进度可跨设备保存'
            : `已登录${cloud.name ? `：${cloud.name}` : ''}`;
        const lastUpload = cloud.lastUploadAt
            ? new Date(cloud.lastUploadAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
            : '尚未上传';
        const rows = FLOATING_CATEGORIES.map((c) => {
            const on = floating[c.id] !== false;
            return `<div class="de-setting-row" data-ui-id="settings.floating.${c.id}">
  <div class="de-setting-row__text"><b>${esc(c.name)}</b><span>${esc(c.desc)}</span></div>
  <button class="de-setting-toggle ${on ? 'is-on' : ''}" data-action="toggleFloating" data-category="${c.id}" aria-pressed="${on}" title="${on ? '点击关闭' : '点击开启'}">${on ? '开' : '关'}</button>
</div>`;
        }).join('');
        return `${this.panelHead('设置', '声音、帮助、飘字与存档管理')}
<div class="de-panel__grid">
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">声音</div>
      <div class="de-setting-row">
        <div class="de-setting-row__text"><b>音乐与音效</b><span>背景音乐、技能音效与商店语音总开关</span></div>
        <button class="de-setting-toggle ${muted ? '' : 'is-on'}" data-action="toggleSound" data-ui-id="settings.soundBtn" aria-pressed="${!muted}">${soundLabel}</button>
      </div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">帮助</div>
      <div class="de-help">
        <button type="button" class="de-btn de-btn--small de-btn--primary" data-action="openPanel" data-panel="help" data-ui-id="settings.helpBtn">查看操作与规则</button>
      </div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">战斗说明</div>
      <div class="de-help">
        自动普攻；移动与主动技能仍手动操作。横屏布局，竖屏时会提示旋转并自动暂停。键鼠 WASD 移动、鼠标瞄准、1/2/3/4 释放技能；手机横屏左摇杆移动、按住攻击球指定方向。
      </div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">存档管理 <span style="font-size:11px;color:#a9a294;font-weight:normal">（云端同步）</span></div>
      <div class="de-setting-rows">
        <div class="de-setting-row">
          <div class="de-setting-row__text"><b>自动上传云端</b><span>${cloudSupported ? '本地存档成功后自动同步云端；关闭后仍可手动上传' : '当前平台不支持云存档'}</span></div>
          <button class="de-setting-toggle ${autoUpload ? 'is-on' : ''}" data-action="toggleAutoCloudUpload" aria-pressed="${autoUpload}" ${cloudSupported ? '' : 'disabled'} title="${autoUpload ? '点击关闭' : '点击开启'}">${autoUpload ? '开' : '关'}</button>
        </div>
        <div class="de-setting-row">
          <div class="de-setting-row__text"><b>云端状态</b><span>${esc(cloudLabel)} · 上次上传 ${esc(lastUpload)}</span></div>
        </div>
      </div>
      <div class="de-panel__row" style="margin-top:10px;justify-content:flex-start;gap:8px;flex-wrap:wrap">
        <button class="de-btn de-btn--small de-btn--primary" data-action="cloudUpload" ${cloudSupported && cloud.authed && !cloudBusy ? '' : 'disabled'} data-ui-id="settings.cloudUploadBtn">主动上传云端</button>
        <button class="de-btn de-btn--small" data-action="cloudLogin" ${cloudSupported && !cloudBusy ? '' : 'disabled'} data-ui-id="settings.cloudLoginBtn">${cloud.authed ? '重新登录同步' : 'TapTap 登录同步'}</button>
      </div>
      <div class="de-cloud-status de-cloud-status--${esc(cloud.status || '')}" style="margin-top:8px">${esc(cloud.message || '')}</div>
    </div>
  </div>
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">飘字设定 <span style="font-size:11px;color:#a9a294;font-weight:normal">（选择要显示的飘字类型）</span></div>
      <div class="de-setting-rows">${rows}</div>
      <div class="de-panel__row" style="margin-top:10px;justify-content:flex-start;gap:8px">
        <button class="de-btn de-btn--small" data-action="setAllFloating" data-on="true" data-ui-id="settings.floatingAllOn">全部开启</button>
        <button class="de-btn de-btn--small" data-action="setAllFloating" data-on="false" data-ui-id="settings.floatingAllOff">全部关闭</button>
      </div>
    </div>
  </div>
</div>`;
    }

    helpHTML() {
        return `${this.panelHead('操作与规则', '自动普攻；移动与主动技能仍手动，没有自动寻路')}
<div class="de-panel__grid">
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">操作</div>
      <div class="de-help">
        <b>横屏</b>：本游戏采用横屏布局；竖屏时会提示旋转，游戏会自动暂停。<br>
        <b>键鼠</b>：WASD/方向键移动；鼠标瞄准，按住左键或空格可手动指定方向并普攻；1/2/3/4 手动释放主动技能；Z/X 喝药；F 拾取/交互；I 背包；C 角色；O 目标；B 营地；Esc 关闭面板。<br>
        <b>手机横屏</b>：左摇杆移动；按住右侧攻击球可手动指定方向并持续普攻；按住技能图标拖动出现方向指示器，松开后按拖拽方向释放；轻点则按当前朝向释放。拖拽技能时，自动普攻不抢朝向。<br>
        <b>自动普攻</b>：近战自动朝向并攻击进入原普攻范围的最近无遮挡敌人；法师自动朝向并普攻当前屏幕内已照亮且无遮挡的最近敌人。手动指定方向优先，移动与主动技能仍由你手动操作。<br>
        <b>自动药水</b>：存活且生命低于阈值自动喝红药、法力低于阈值自动喝蓝药；合法技能缺蓝、以及命中后按次扣蓝的技能（伤害转化、祝福之剑）付费前也会先尝试一瓶蓝药。红蓝共享 0.9 秒冷却，一瓶不足不连喝、不延迟补放；死亡、暂停、加载和面板期间不执行。<br>
        <b>材料仓库</b>：仓库分一般仓库与堆叠物；符文、宝石直接计数，不占格位。镶嵌使用可用数量；熔炉放入只预留，合成成功才扣。<br>
        <b>伤害飘字</b>：普通伤害显示 1.6 秒，暴击显示 1.8 秒；缓慢上浮，末尾淡出。各类飘字可在「设置 → 飘字设定」中单独开启或关闭。<br>
        <b>云端存档</b>：登录 TapTap 后进度可跨设备保存；自动上传默认开启，每次本地存档成功后同步云端。可在「设置 → 存档管理」关闭自动上传或随时手动上传。
      </div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">教学回顾</div>
      <div class="de-help">
        <button type="button" class="de-btn de-btn--small de-btn--primary" data-action="tutorialReview" data-ui-id="help.tutorialReviewBtn">重新查看新手教学图解</button>
      </div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">刷宝</div>
      <div class="de-help">
        每次进入地牢都会重新生成房间、走廊、火把和怪物分布。普通怪只给积累；精英与 Boss 才显著提高稀有度。MF 只影响掉落品阶，不影响词缀数值。
      </div>
    </div>
  </div>
  <div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">装备生态</div>
      <div class="de-help">
        白/蓝/黄/绿/暗金不是绝对强弱：极品蓝装或黄装可能胜过普通暗金。白色/灰色底材可打孔，按顺序镶嵌符文可组成符文之语。套装需要多件同时装备才激活加成；秘法熔炉负责宝石/符文升级、重铸、打孔与暗金铸造。
      </div>
    </div>
    <div class="de-panel__section">
      <div class="de-panel__section-title">余烬币与交易</div>
      <div class="de-help">
        营地「余烬商店」可通过${esc(platformName())}支付购买余烬币，也可每天看激励视频获得余烬币，每账号每天最多 10 次、每次 30 枚。余烬币是受保护的账户资产，只能单向获得，不能兑换回平台货币；支付与广告奖励到账以服务器为准。玩家间交易仍未开放，当前装备、金币与仓库保存在本机项目隔离存档中。
      </div>
    </div>
  </div>
</div>`;
    }

    /* ------------------------------------------------------------------ */
    /* 结算 / 确认 / Toast                                                */
    /* ------------------------------------------------------------------ */

    renderDeath() {
        const w = this.store.get();
        const visible = this.state.is('gameOver') && !!w.ui.death;
        this.refs.death.classList.toggle('is-visible', visible);
        if (!visible) return;
        const d = w.ui.death;
        const sig = JSON.stringify(d);
        if (sig === this.local.deathSig) return;
        this.local.deathSig = sig;
        const causeText = describeDeathCause(d.cause || { source: d.source });
        this.el.querySelector('#de-death-sub').textContent = d.source
            ? `第 ${d.depth} 层 · 被 ${causeText} 击倒。装备与仓库保留，损失 ${d.goldLost} 金币。`
            : `第 ${d.depth} 层 · 你的远征在此结束。装备与仓库保留，损失 ${d.goldLost} 金币。`;
        this.el.querySelector('#de-death-stats').innerHTML = [
            ['职业', d.klass], ['等级', d.level], ['击杀', d.kills], ['拾取', d.itemsFound],
            ['造成伤害', d.damageDealt], ['承受伤害', d.damageTaken],
            ['本局时长', formatDeathDuration(d.durationSec)],
        ].map((r) => `<div class="de-death__stat"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');
        const best = d.bestItem;
        this.el.querySelector('#de-death-best').innerHTML = best
            ? `本次最佳掉落：<span style="color:${RARITIES[best.rarity]?.color || '#f2d45c'}">${esc(best.name)}</span>`
            : '';
        const dropsEl = this.el.querySelector('#de-death-drops');
        if (dropsEl) {
            const drops = Array.isArray(d.drops) ? d.drops : [];
            dropsEl.innerHTML = drops.length
                ? `<div class="de-death__blessing-title">本局掉落</div><div class="de-death__blessing-chips">${drops.map((x) => `<span class="de-death__blessing-chip" style="color:${RARITIES[x.rarity]?.color || '#f2d45c'}">${esc(x.name)}</span>`).join('')}</div>`
                : '';
        }
        const loadoutEl = this.el.querySelector('#de-death-loadout');
        if (loadoutEl) {
            const loadout = Array.isArray(d.loadout) ? d.loadout.filter(Boolean) : [];
            loadoutEl.innerHTML = loadout.length
                ? `<div class="de-death__blessing-title">本局装备</div><div class="de-death__blessing-line">${esc(loadout.join(' · '))}</div>`
                : '';
        }
        const blessingEl = this.el.querySelector('#de-death-blessings');
        if (blessingEl) {
            const rec = d.blessings;
            if (!rec || !rec.count) {
                blessingEl.innerHTML = '<div class="de-death__blessing-title">本局构筑</div><div class="de-death__blessing-line">本次远征未获得回响祝福。</div>';
            } else {
                const chips = rec.list.map((entry) => `<span class="de-death__blessing-chip" style="color:${entry.color}">${esc(entry.name)} ${romanRank(entry.rank)}</span>`).join('');
                const resonance = rec.resonances.length
                    ? `<div class="de-death__blessing-line">共鸣：${rec.resonances.map((r) => `${esc(r.name)} ${r.count}/6`).join(' · ')}</div>`
                    : '';
                blessingEl.innerHTML = `<div class="de-death__blessing-title">本局构筑 · ${rec.count}</div>
  <div class="de-death__blessing-chips">${chips}</div>
  ${resonance}
  <div class="de-death__blessing-line">新发现 ${d.blessingNew || 0} 个祝福已记入图鉴。所有祝福随远征消散。</div>`;
            }
        }
        const advice = deathAdvice(w.profile);
        const adviceEl = this.el.querySelector('#de-death-advice');
        if (adviceEl) {
            adviceEl.innerHTML = `<div class="de-death__advice-title">下一步建议 · ${esc(advice.title)}</div><div class="de-death__advice-text">${esc(advice.text)}</div>`;
            adviceEl.dataset.adviceKey = advice.key;
        }
        const adviceBtn = this.el.querySelector('#de-death-advice-btn');
        if (adviceBtn) adviceBtn.textContent = advice.label;
        const revive = d.revive || { cost: 0, available: false, reason: '余烬复燃不可用' };
        const reviveBtn = this.el.querySelector('[data-ui-id="death.reviveGoldBtn"]');
        const reviveNote = this.el.querySelector('#de-death-revive-note');
        if (reviveBtn) {
            reviveBtn.disabled = revive.available !== true;
            reviveBtn.textContent = revive.available
                ? `余烬复燃 · ${revive.cost} 金币`
                : '余烬复燃（不可用）';
            reviveBtn.setAttribute('aria-disabled', revive.available === true ? 'false' : 'true');
            reviveBtn.title = revive.available
                ? `消耗 ${revive.cost} 金币，原地恢复 50% 生命与 30% 法力`
                : (revive.reason || '');
        }
        if (reviveNote) {
            reviveNote.textContent = revive.available
                ? `消耗 ${revive.cost} 金币（当前金币 30%），原地恢复 50% 生命与 30% 法力；每局仅 1 次、仅第 1～5 层。`
                : (revive.reason || '');
        }
    }

    renderConfirm() {
        const c = this.local.confirm;
        const el = this.refs.confirm;
        if (!c) {
            // 按当前 DOM 实际状态判断隐藏，不能挂在签名上：关闭时签名已先置空，
            // 否则旧卡片节点会残留，确认框关不掉（取消/确认后都不消失）。
            if (el.childElementCount > 0 || el.style.display !== 'none') {
                el.style.display = 'none';
                el.innerHTML = '';
            }
            this.local.confirmSig = null;
            return;
        }
        // 战斗内 renderAll 约每 90ms 跑一次：内容未变就保留已渲染的按钮节点，
        // 否则 innerHTML 重建会在 pointerdown/up 之间销毁按钮，抬手 contains 判定失败，点不动且闪烁。
        const sig = [c.title, c.message, c.confirmLabel, c.danger ? 1 : 0].join('|');
        if (sig === this.local.confirmSig) return;
        this.local.confirmSig = sig;
        el.style.display = 'flex';
        el.innerHTML = `<div class="de-confirm__card">
  <div class="de-confirm__title">${esc(c.title)}</div>
  <div class="de-confirm__msg">${esc(c.message)}</div>
  <div class="de-confirm__actions">
    <button class="de-btn de-btn--ghost" data-action="confirmNo">取消</button>
    <button class="de-btn ${c.danger ? 'de-btn--danger' : 'de-btn--primary'}" data-action="confirmYes" data-ui-id="confirm.yesBtn">${esc(c.confirmLabel || '确认')}</button>
  </div>
</div>`;
    }

    showToast(p) {
        if (!p || !p.text) return;
        const important = p.big === true;
        const stack = important ? this.refs.toast : this.refs.compactToast;
        if (!stack) return;
        while (stack.children.length >= (important ? 2 : 3)) stack.removeChild(stack.firstChild);
        const div = document.createElement('div');
        div.className = `de-toast de-toast--${p.tone || 'info'}${important ? ' is-big' : ' de-toast--compact'}`;
        div.textContent = p.text;
        stack.appendChild(div);
        const lifetime = important ? 2400 : 1550;
        const timer = setTimeout(() => {
            if (!div.parentNode) return;
            div.classList.add('is-leaving');
            const removeTimer = setTimeout(() => {
                if (div.parentNode) div.parentNode.removeChild(div);
            }, 280);
            this.timers.push(removeTimer);
        }, lifetime);
        this.timers.push(timer);
    }

    showConfirm(opts) {
        this.local.confirm = {
            title: opts.title,
            message: opts.message,
            confirmLabel: opts.confirmLabel,
            danger: !!opts.danger,
            onConfirm: opts.onConfirm,
        };
        this.local.confirmSig = null;
        this.renderConfirm();
    }

    /* ------------------------------------------------------------------ */
    /* 事件                                                               */
    /* ------------------------------------------------------------------ */

    onUiPointerDown(e) {
        // 新的按下代表新的操作意图，清掉上一次按键抬手留下的幽灵点击拦截窗口。
        this.local.lastUiPointerActionAt = 0;
        const btn = e.target instanceof Element ? e.target.closest('[data-action]') : null;
        if (!btn || !this.el || !this.el.contains(btn)) return;
        if (btn.disabled || btn.hidden) return;
        // 施法技能格走 input.js 的拖拽瞄准路径，不在此触发。
        if (btn.closest('[data-skill-trigger]')) return;
        this.uiPress = { button: btn, x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    }

    onUiPointerUp(e) {
        const press = this.uiPress;
        this.uiPress = null;
        if (!press || press.pointerId !== e.pointerId) return;
        const btn = press.button;
        if (!this.el || !this.el.contains(btn) || btn.disabled || btn.hidden) return;
        const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
        if (moved > 12) return;
        // 多点触控 / 指针捕获期间浏览器可能不合成 click，抬手直接分发动作；
        // 时间戳用于抑制随后冗余的合成 click，避免重复触发。
        const now = Date.now();
        btn.dataset.lastTouchAt = String(now);
        // 合成 click 的落点会按“当前 DOM”重新命中：面板关闭后同一坐标可能是下面的
        // HUD 按钮（如设置 × 与顶部设置键重叠），原按钮已销毁导致逐按钮时间戳失效，
        // 因此再记一份全局时间戳，onClick 统一拦截紧随其后的幽灵点击。
        this.local.lastUiPointerActionAt = now;
        this.runAction(btn, e);
    }

    onUiPointerCancel() {
        this.uiPress = null;
    }

    /** 指针抬手已分发过 UI 动作；随后 450ms 内的合成 click 视为幽灵点击（不区分落点）。 */
    isGhostClick() {
        const last = this.local.lastUiPointerActionAt || 0;
        return last > 0 && Date.now() - last < 450;
    }

    onClick(e) {
        const target = e.target.closest('[data-action]');
        if (!target || !this.el.contains(target)) return;
        // 指针抬起已直接分发动作；紧随其后的合成 click 不再触发，哪怕落点已换成别的按钮
        // （例如点设置面板的 × 关闭后，同一坐标露出下面的顶部设置按钮）。
        if (this.isGhostClick()) return;
        // 兜底：极老环境下若只有 click 路径，仍按原按钮自身时间戳去重。
        const lastTouch = Number(target.dataset.lastTouchAt || 0);
        if (lastTouch && Date.now() - lastTouch < 400) return;
        this.runAction(target, e);
    }

    runAction(target, e) {
        const action = target.dataset.action;
        const ds = target.dataset;
        const w = this.store.get();
        const p = w.profile;
        if (action === 'demo') {
            this.events.emit('game:classDemo', { classId: ds.class, slot: this.local.selectedSlot });
            return;
        }
        if (action === 'start') {
            const classId = ds.class;
            const slot = this.local.selectedSlot;
            const info = (w.meta.slots || []).find((entry) => entry.slot === slot);
            if (!info || !info.unlocked) {
                this.showToast({ text: `角色槽 ${slot + 1} 尚未解锁；可在余烬商店购买角色槽。`, tone: 'warn' });
                return;
            }
            if (!info.empty) {
                this.showToast({ text: `角色槽 ${slot + 1} 已有角色，请选择空槽位。`, tone: 'warn' });
                return;
            }
            this.events.emit('game:start', { classId, slot, direct: true });
            return;
        }
        if (action === 'continue') {
            if (w.meta.saveExists) this.events.emit('game:continue');
            else this.scrollClasses();
            return;
        }
        if (action === 'selectSlot') {
            const slot = Number(ds.slot);
            const info = (w.meta.slots || []).find((entry) => entry.slot === slot);
            if (!info || !info.unlocked) {
                this.showToast({ text: `角色槽 ${slot + 1} 尚未解锁；可在余烬商店购买角色槽。`, tone: 'warn' });
                return;
            }
            this.local.selectedSlot = slot;
            this.local.menuSig = '';
            this.events.emit('game:selectSlot', { slot });
            this.renderMenu();
            return;
        }
        if (action === 'continueSlot') {
            this.events.emit('game:continueSlot', { slot: Number(ds.slot) });
            return;
        }
        if (action === 'cloudLogin') {
            if (!this.worldSystem) return;
            this.showToast({ text: '正在等待 TapTap 授权…', tone: 'info' });
            void this.worldSystem.loginCloud().then((result) => {
                this.renderCloudStatus();
                this.renderPanel(true);
                if (!result.ok) this.showToast({ text: result.message || '登录未完成，本地进度不受影响', tone: 'warn' });
                else this.showToast({ text: this.worldSystem.cloud.message || '登录成功', tone: this.worldSystem.cloud.status === 'offline' ? 'warn' : 'good' });
            });
            return;
        }
        if (action === 'cloudUpload') {
            if (!this.worldSystem) return;
            this.showToast({ text: '正在上传云端存档…', tone: 'info' });
            void this.worldSystem.uploadCloudProfile('manual').then((result) => {
                this.renderCloudStatus();
                this.renderPanel(true); // 设置面板里也显示最新云端状态与上传时间
                // 冷却中请求没有真正落到云端，不能提示"已更新"。
                const uploaded = result.ok && result.reason === '';
                const text = !result.ok
                    ? '云端保存失败，本地进度仍在'
                    : result.reason === 'pending' ? '云端存档正在上传'
                    : (result.reason === 'rate_limited' ? '云端上传冷却中，稍后自动重试' : '云端存档已更新');
                this.showToast({ text, tone: uploaded ? 'good' : 'warn' });
            });
            return;
        }
        if (action === 'deleteSlot') {
            const slot = Number(ds.slot);
            const info = (w.meta.slots || []).find((entry) => entry.slot === slot);
            if (!info || info.empty) return;
            const cls = getClass(info.classId);
            this.showConfirm({
                title: `清空角色槽 ${slot + 1}？`,
                message: `${cls.name} Lv.${info.level} 的装备、金币、仓库、进度和检查点都会删除。公共库和其他角色保留。已登录时将同步删除云端对应角色。`,
                confirmLabel: '清空槽位',
                danger: true,
                onConfirm: () => this.events.emit('game:deleteSlot', { slot }),
            });
            return;
        }
        if (action === 'newGame') {
            const slots = w.meta.slots || [];
            const target = slots.find((entry) => entry.unlocked && entry.empty);
            if (!target) {
                const maxSlots = w.meta.maxSlots || 3;
                this.showToast({
                    text: maxSlots < 6
                        ? `角色槽已满（${maxSlots} 个），可在余烬商店购买角色槽。`
                        : '6 个角色槽已全部使用，请先清空一个角色槽。',
                    tone: 'warn',
                });
                return;
            }
            this.local.selectedSlot = target.slot;
            this.local.menuSig = '';
            this.renderMenu();
            this.scrollClasses();
            return;
        }
        if (action === 'retrySave') {
            window.location.reload();
            return;
        }
        if (action === 'restoreBackup') {
            const copy = this.worldSystem?.recovery;
            if (!copy) return;
            this.showConfirm({
                title: '从本地副本恢复？',
                message: `副本包含 ${copy.count} 个角色、${copy.normalized.sharedStash.length} 件公共库装备。将替换损坏的槽位并清除远征检查点，副本之后的进度无法恢复。`,
                confirmLabel: '恢复副本',
                danger: true,
                onConfirm: () => this.events.emit('game:restoreBackup'),
            });
            return;
        }
        if (action === 'resetSave') {
            this.showConfirm({
                title: '清空全部角色？',
                message: '这会清空所有角色及其装备、金币、仓库、进度、公共库、远征检查点和可恢复副本。已登录时将同步清空云档。此操作无法撤销。',
                confirmLabel: '清空全部角色',
                danger: true,
                onConfirm: () => this.events.emit('game:resetSave'),
            });
            return;
        }
        if (action === 'confirmYes') {
            const c = this.local.confirm;
            this.local.confirm = null;
            this.local.confirmSig = null;
            this.renderConfirm();
            if (c?.onConfirm) c.onConfirm();
            return;
        }
        if (action === 'confirmNo') {
            this.local.confirm = null;
            this.local.confirmSig = null;
            this.renderConfirm();
            return;
        }
        if (action === 'openPanel') {
            this.events.emit('game:openPanel', { panel: ds.panel });
            return;
        }
        if (action === 'closePanel') { this.events.emit('game:closePanel'); return; }
        if (action === 'tutorialReview') { this.events.emit('tutorial:openReview'); return; }
        if (action === 'blessingPanel') { this.events.emit('game:openBlessingPanel'); return; }
        if (action === 'closeBlessingPanel') { this.events.emit('game:closeBlessingPanel'); return; }
        if (action === 'blessingSelect') { this.events.emit('game:blessingSelect', { id: ds.blessingId }); return; }
        if (action === 'blessingRerollFree') { this.events.emit('game:blessingRerollFree'); return; }
        if (action === 'blessingRerollAd') { this.events.emit('game:blessingRerollAd'); return; }
        if (action === 'blessingExtraAd') { this.events.emit('game:blessingExtraAd'); return; }
        if (action === 'blessingExtraEmber') { this.events.emit('game:blessingExtraEmber'); return; }
        if (action === 'blessingConfirm') { this.events.emit('game:blessingConfirm'); return; }
        if (action === 'blessingSkip') { this.events.emit('game:blessingSkip'); return; }
        if (action === 'blessingClose') { this.events.emit('game:blessingClose'); return; }
        if (action === 'questCardToggle') {
            this.local.questCardTouched = true;
            this.local.questCardCollapsed = !this.local.questCardCollapsed;
            if (w.run && p) this.renderQuestHud(w.run, p);
            return;
        }
        if (action === 'claimQuest') {
            this.events.emit('game:claimQuest', { pendingId: ds.pendingId });
            return;
        }
        if (action === 'chooseQuest') {
            this.events.emit('game:questChoose', { pendingId: ds.pendingId, optionId: ds.optionId });
            return;
        }
        if (action === 'finaleContinue') {
            this.events.emit('game:finaleContinue');
            return;
        }
        if (action === 'finaleReturn') {
            this.events.emit('game:finaleReturn');
            return;
        }
        if (action === 'acceptQuest') {
            this.events.emit('game:questAccept', { uid: ds.uid });
            return;
        }
        if (action === 'abandonQuest') {
            this.events.emit('game:questAbandon', { uid: ds.uid });
            return;
        }
        if (action === 'voiceDismiss') { this.events.emit('game:voiceDismiss'); return; }
        if (action === 'guideNext') {
            this.events.emit('game:guideNext', {
                action: ds.recAction || '',
                panel: ds.recPanel || '',
                depth: Number(ds.recDepth) || 0,
            });
            return;
        }
        if (action === 'openCodex') { this.events.emit('game:openCodex'); return; }
        if (action === 'codexTab') { this.events.emit('game:codexTab', { page: Number(ds.page) || 0 }); return; }
        if (action === 'codexTurn') { this.events.emit('game:codexTurn', { dir: Number(ds.dir) || 1 }); return; }
        if (action === 'closeCodex') { this.events.emit('game:closeCodex'); return; }
        if (action === 'deathAdvice') { this.events.emit('game:deathAdvice'); return; }
        if (action === 'cast') {
            const index = Number(ds.index) || 0;
            // 触摸拖拽已在 pointerup 释放并施法；阻止随后合成的 click 再施放一次。
            if (this.input?.consumeSkillClickSuppression?.(index)) return;
            this.events.emit('game:cast', {
                index,
                aim: this.input?.getAimForCast?.() ?? null,
            });
            return;
        }
        if (action === 'usePotion') { this.events.emit('game:usePotion', { kind: ds.kind }); return; }
        if (action === 'toggleSound') { this.events.emit('game:toggleSound'); return; }
        if (action === 'toggleFloating') { this.events.emit('game:toggleFloating', { category: ds.category }); return; }
        if (action === 'setAllFloating') { this.events.emit('game:setAllFloating', { on: ds.on === 'true' }); return; }
        if (action === 'toggleAutoCloudUpload') { this.events.emit('game:toggleAutoCloudUpload'); return; }
        if (action === 'requestLandscape') { this.requestLandscape(); return; }
        if (action === 'revive') { this.events.emit('game:revive'); return; }
        if (action === 'reviveGold') { this.events.emit('game:reviveGold'); return; }
        if (action === 'retryRun') { this.events.emit('game:retryRun'); return; }
        if (action === 'toMenu') {
            if (w.run) {
                this.showConfirm({
                    title: '返回主菜单？',
                    message: '当前层未完成的远征会被放弃；角色装备、金币与仓库会保留。',
                    confirmLabel: '返回主菜单',
                    onConfirm: () => this.events.emit('game:toMenu'),
                });
            } else {
                this.events.emit('game:toMenu');
            }
            return;
        }
        if (action === 'selectItem') {
            this.local.selectedItemId = ds.itemId;
            this.local.selectedSlot = null;
            this.local.socketTargetId = null;
            this.refreshInventoryDetail();
            return;
        }
        if (action === 'selectEquip') {
            this.local.selectedSlot = ds.slot;
            this.local.selectedItemId = null;
            this.local.socketTargetId = null;
            this.refreshInventoryDetail();
            return;
        }
        if (action === 'equip') {
            this.events.emit('game:equip', { itemId: ds.itemId });
            this.local.selectedItemId = null;
            return;
        }
        if (action === 'unequip') { this.events.emit('game:unequip', { slot: ds.slot }); this.local.selectedSlot = null; return; }
        if (action === 'equipBear') {
            this.events.emit('game:equipBear', { itemId: ds.itemId });
            this.local.selectedItemId = null;
            return;
        }
        if (action === 'unequipBear') { this.events.emit('game:unequipBear', { slot: ds.slot }); return; }
        if (action === 'repairItem') { this.events.emit('game:repairItem', { itemId: ds.itemId }); return; }
        if (action === 'rerollItem') { this.events.emit('game:rerollItemAffixes', { itemId: ds.itemId }); return; }
        if (action === 'claimWeekly') { this.events.emit('game:weeklyClaim', { goalId: ds.goalId }); return; }
        if (action === 'echoBuy') { this.events.emit('game:echoBuy', { id: ds.id }); return; }
        if (action === 'echoEquip') { this.events.emit('game:echoEquip', { id: ds.id }); return; }
        if (action === 'repairAll') { this.events.emit('game:repairAll'); return; }
        if (action === 'stash') { this.events.emit('game:stash', { itemId: ds.itemId }); this.local.selectedItemId = null; return; }
        if (action === 'stashShared') { this.events.emit('game:stashShared', { itemId: ds.itemId }); this.local.selectedItemId = null; return; }
        if (action === 'takeStash') { this.events.emit('game:takeStash', { itemId: ds.itemId }); return; }
        if (action === 'takeShared') { this.events.emit('game:takeShared', { itemId: ds.itemId }); return; }
        if (action === 'cubeAdd') { this.events.emit('game:cubeAdd', { itemId: ds.itemId }); return; }
        if (action === 'cubeAddMaterial') { this.events.emit('game:cubeAddMaterial', { materialKey: ds.materialKey }); return; }
        if (action === 'openStack') {
            this.local.stashTab = 'stack';
            this.local.campTab = 'stash';
            this.events.emit('game:openPanel', { panel: 'camp' });
            this.renderPanel(true);
            return;
        }
        if (action === 'stashTab') {
            this.local.stashTab = ds.tab === 'stack' ? 'stack' : (ds.tab === 'shared' ? 'shared' : 'general');
            this.renderPanel(true);
            return;
        }
        if (action === 'cubeRemove') { this.events.emit('game:cubeRemove', { itemId: ds.itemId }); return; }
        if (action === 'cubeClear') { this.events.emit('game:cubeClear'); return; }
        if (action === 'craft') {
            const recipe = w.ui?.cubeRecipe;
            if (recipe?.type === 'worldstoneCycle' && recipe.valid !== false) {
                const next = worldstoneCycleCount(p) + 1;
                const cfg = TUNING.worldstone;
                const hp = Math.round(cfg.cycleMonsterHp * next * 100);
                const dmg = Math.round(cfg.cycleMonsterDamage * next * 100);
                const def = Math.round(cfg.cycleMonsterDefense * next * 100);
                const bonus = Math.round(cfg.cycleSkillBonus * next);
                this.showConfirm({
                    title: '世界轮回确认',
                    message: `将消耗 ${cfg.cycleCost} 枚世界之石碎片，重置当前角色通关层数（当前最深 ${p.maxDepth} 层 → 1 层），并清空未完成的远征与检查点。\n世界轮回将升至 ${next} 阶：全技能额外 +${bonus}；怪物生命 +${hp}%、伤害 +${dmg}%、防御 +${def}%。\n角色等级、装备、仓库、公共库、首通与一次性奖励记录保留。`,
                    confirmLabel: '确认轮回',
                    danger: true,
                    onConfirm: () => this.events.emit('game:cubeCraft', { confirmed: true }),
                });
                return;
            }
            this.events.emit('game:cubeCraft');
            return;
        }
        if (action === 'socketMenu') {
            this.local.socketTargetId = ds.itemId;
            this.refreshInventoryDetail();
            return;
        }
        if (action === 'socket') {
            this.local.socketTargetId = null;
            this.events.emit('game:socket', { itemId: ds.itemId, socketableId: ds.socketableId });
            return;
        }
        if (action === 'sell') {
            const item = p?.inventory.find((i) => i.id === ds.itemId);
            if (item && (item.rarity === 'unique' || item.rarity === 'set' || item.runeword || hasWorldstoneInvestment(item))) {
                const invested = hasWorldstoneInvestment(item);
                this.showConfirm({
                    title: '出售高价值装备？',
                    message: `${item.name} 会以 ${sellPrice(item)} 金币出售。${invested ? '该装备带有世界之石强化/解缚，出售后无法找回。' : '出售后无法找回。'}`,
                    confirmLabel: '出售',
                    danger: true,
                    onConfirm: () => this.events.emit('game:sell', { itemId: item.id, source: 'inventory' }),
                });
            } else {
                this.events.emit('game:sell', { itemId: ds.itemId, source: 'inventory' });
                this.local.selectedItemId = null;
            }
            return;
        }
        if (action === 'dropItem') { this.events.emit('game:dropItem', { itemId: ds.itemId }); this.local.selectedItemId = null; return; }
        if (action === 'sortInventory') { this.events.emit('game:sortInventory'); return; }
        if (action === 'sellJunk') { this.events.emit('game:sellJunk'); return; }
        if (action === 'smeltJunk') { this.events.emit('game:smeltJunk'); return; }
        if (action === 'exchangeRemains') { this.events.emit('game:exchangeRemains'); return; }
        if (action === 'toggleSellRarity') { this.events.emit('game:toggleSellRarity', { groupId: ds.groupId }); return; }
        if (action === 'toggleSellClassOnly') { this.events.emit('game:toggleSellClassOnly'); return; }
        if (action === 'refreshShop') { this.events.emit('game:refreshShop'); return; }
        if (action === 'buyPotion') { this.events.emit('game:buyPotion', { kind: ds.kind }); return; }
        if (action === 'buyTownScroll') { this.events.emit('game:buyTownScroll'); return; }
        if (action === 'useTownScroll') { this.events.emit('game:useTownScroll'); return; }
        if (action === 'buyShop') { this.events.emit('game:buyShopItem', { index: Number(ds.index) }); return; }
        if (action === 'gamble') { this.events.emit('game:gamble'); return; }
        if (action === 'spendSkill') { this.events.emit('game:useSkillPoint', { skillId: ds.skillId }); return; }
        if (action === 'setSkillBranch') { this.events.emit('game:setSkillBranch', { skillId: ds.skillId, branchId: ds.branchId }); return; }
        if (action === 'skillDetail') { this.showSkillPop(ds.skillId); return; }
        if (action === 'openSubAttr') { this.showAttrPop(); return; }
        if (action === 'openSellPop') { this.showSellPop(); return; }
        if (action === 'spendSubAttr') { this.events.emit('game:allocateSubAttr', { key: ds.attrKey }); return; }
        if (action === 'respecSubAttr') {
            if (!p) return;
            const allocated = allocatedSubAttrPoints(p);
            if (allocated <= 0) { this.showToast({ text: '没有已分配的副属性点', tone: 'warn' }); return; }
            const paid = w.ui.paid || {};
            if (!paid.ready) { this.showToast({ text: paid.error || '内购服务尚未就绪，请稍后重试', tone: 'warn' }); return; }
            const info = this.subAttrRespecInfo(w);
            if (!info.open) { this.showToast({ text: '当前渠道暂未开放余烬洗点', tone: 'warn' }); return; }
            if (info.balance < info.cost) { this.showToast({ text: `余烬币不足，需要 ${info.cost}`, tone: 'warn' }); return; }
            if (paid.busy) return;
            // 付费操作必须二次确认；确认后由 world 统一走 exchangeProduct 扣费再清空返还。
            this.showConfirm({
                title: '洗点确认',
                message: `将清空全部已分配副属性点（共 ${allocated} 点）并全额返还，消耗 ${info.cost} 余烬币。确认洗点？`,
                confirmLabel: '确认洗点',
                onConfirm: () => this.events.emit('game:respecSubAttr'),
            });
            return;
        }
        if (action === 'setDepth') { this.events.emit('game:setDepth', { depth: Number(ds.depth) }); return; }
        if (action === 'enterDungeon') {
            const depth = Number(ds.depth) || 1;
            if (w.run || w.runCheckpoint) {
                const depthNow = w.run?.depth || w.runCheckpoint?.depth || depth;
                this.showConfirm({
                    title: '开启新远征？',
                    message: `将放弃第 ${depthNow} 层${w.run ? '当前远征' : '检查点'}，从第 ${depth} 层重新生成地图。已获得的装备与金币保留。`,
                    confirmLabel: '开启新远征',
                    onConfirm: () => this.events.emit('game:enterDungeon', { depth }),
                });
            } else {
                this.events.emit('game:enterDungeon', { depth });
            }
            return;
        }
        if (action === 'resume') { this.events.emit('game:resume'); return; }
        if (action === 'resumeCheckpoint') { this.events.emit('game:resumeCheckpoint'); return; }
        if (action === 'buyPaid') {
            if (w.ui.paid?.pendingOrder) return;
            const product = (w.ui.paid?.catalog || []).find((item) => item.kind === 'sku' && item.code === ds.code);
            if (!isProductAvailable(product)) return;
            this.showConfirm({
                title: product.code === TEST_EMBER_PRODUCT_CODE ? '确认购买内测商品' : '确认购买',
                message: `商品：${product.name}；数量：1；价格：${product.price}派对币；到账${(product.rewards || []).filter((reward) => reward.kind === 'currency' && reward.key === 'ember').reduce((sum, reward) => sum + (Number(reward.amount) || 0), 0)}余烬币。确认后由233乐园处理支付，返回或取消不会发起本次购买。`,
                confirmLabel: '购买',
                onConfirm: () => this.events.emit('game:buyPaid', { code: product.code }),
            });
            return;
        }
        if (action === 'exchangePaid') {
            const product = (w.ui.paid?.catalog || []).find((item) => item.kind === 'exchange' && item.code === ds.code);
            if (!product) return;
            const cost = (product.costs || [])
                .filter((item) => item.kind === 'currency' && item.key === 'ember')
                .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
            const effect = product.code === 'ember_blessing'
                ? '1 小时内 MF +50%'
                : (product.code === 'stash_expansion'
                    ? '仓库永久 +30 格'
                    : (product.code === 'character_slot' ? '角色槽永久 +1（最多 6 个）' : '受保护权益'));
            this.showConfirm({
                title: '确认兑换',
                message: `项目：${product.name}；消耗：${cost} 余烬币；效果：${effect}。`,
                confirmLabel: '兑换',
                onConfirm: () => this.events.emit('game:exchangePaid', { code: product.code }),
            });
            return;
        }
        if (action === 'recoverPaid') { this.events.emit('game:recoverPaid'); return; }
        if (action === 'refreshPaid') { this.events.emit('game:refreshPaid'); return; }
        if (action === 'retryPaid') { this.events.emit('game:retryPaid'); return; }
        if (action === 'challengeRefresh') { this.events.emit('game:refreshChallengeBoard', { force: true }); return; }
        if (action === 'challengeOpen') { this.events.emit('game:openChallengeBoard', { boardId: ds.boardId }); return; }
        if (action === 'retryAds') { this.events.emit('game:retryAds'); return; }
        if (action === 'watchRewardAd') {
            const adsState = w.ui.ads || {};
            if (!adsState.ready || !adsState.supported) {
                this.events.emit('game:retryAds');
                return;
            }
            const remaining = Math.max(0, (adsState.limit || 10) - (adsState.count || 0));
            if (remaining <= 0 || adsState.busy) return;
            this.showConfirm({
                title: '观看激励视频？',
                message: `完整观看广告后获得 ${adsState.reward || 30} 余烬币；今日剩余 ${remaining} 次。关闭、跳过或播放失败不发放奖励。`,
                confirmLabel: '观看广告',
                onConfirm: () => this.events.emit('game:watchAd'),
            });
            return;
        }
        if (action === 'buyRuneRandom') {
            const product = (w.ui.paid?.catalog || []).find((item) => item.kind === 'exchange' && item.code === PAID_SERVICE.RUNE_RANDOM_HIGH);
            if (!product) return;
            const cost = (product.costs || []).filter((item) => item.kind === 'currency' && item.key === 'ember')
                .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
            this.showConfirm({
                title: '确认符文服务',
                message: `服务：${product.name}；价格：${cost}；只会在15～25号之间随机。符文直接计入当前角色堆叠库存，取消不会扣费。`,
                confirmLabel: '购买',
                onConfirm: () => this.events.emit('game:servicePaid', {
                    service: { kind: 'rune', code: product.code },
                }),
            });
            return;
        }
        if (action === 'buyRuneFixed') {
            const option = fixedRuneByCode(this.local.paidService.lowRuneCode);
            const product = option && (w.ui.paid?.catalog || []).find((item) => item.kind === 'exchange' && item.code === option.code);
            if (!option || !product) return;
            const cost = (product.costs || []).filter((item) => item.kind === 'currency' && item.key === 'ember')
                .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
            this.showConfirm({
                title: '确认固定符文',
                message: `固定获得：${option.label}；价格：${cost}。只购买15号以下的指定符文，取消不会扣费。`,
                confirmLabel: '购买',
                onConfirm: () => this.events.emit('game:servicePaid', {
                    service: { kind: 'rune', code: product.code },
                }),
            });
            return;
        }
        if (action === 'socketService') {
            const item = p?.inventory.find((entry) => entry.id === ds.itemId);
            if (!item) return;
            const mode = ds.mode === 'max' ? 'max' : 'random';
            const code = mode === 'max' ? PAID_SERVICE.SOCKET_MAX : PAID_SERVICE.SOCKET_RANDOM;
            const product = (w.ui.paid?.catalog || []).find((entry) => entry.kind === 'exchange' && entry.code === code);
            if (!product) return;
            const max = BASE_BY_KEY[item.baseKey]?.sockets || item.maxSockets || 0;
            const cost = (product.costs || []).filter((entry) => entry.kind === 'currency' && entry.key === 'ember')
                .reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
            this.showConfirm({
                title: '确认打孔服务',
                message: `装备：${item.name}；服务：${mode === 'max' ? `打满 ${max} 孔` : `随机 1～${max} 孔`}；价格：${cost}。已有孔或非白色底材不会扣费。`,
                confirmLabel: '打孔',
                onConfirm: () => this.events.emit('game:servicePaid', {
                    service: { kind: 'socket', code, itemId: item.id, mode },
                }),
            });
            return;
        }
        if (action === 'craftPaid') {
            const slot = this.local.paidService.craftSlot;
            const bases = basesForSlot(slot);
            const base = bases.find((entry) => entry.key === this.local.paidService.craftBase) || bases[0];
            const product = (w.ui.paid?.catalog || []).find((item) => item.kind === 'exchange' && item.code === PAID_SERVICE.CRAFT_EQUIPMENT);
            if (!base || !product) return;
            const cost = (product.costs || []).filter((item) => item.kind === 'currency' && item.key === 'ember')
                .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
            const slotLabel = CRAFT_SLOTS.find((entry) => entry.id === slot)?.label || '装备';
            this.showConfirm({
                title: '确认装备铸造',
                message: `部位：${slotLabel}；类型：${base.name}；随机蓝色或金色，词缀与数值随机；价格：${cost}。结果放入背包或仓库。`,
                confirmLabel: '铸造',
                onConfirm: () => this.events.emit('game:servicePaid', {
                    service: { kind: 'craft', code: product.code, slot, baseKey: base.key },
                }),
            });
            return;
        }
        if (action === 'paidTab') {
            this.local.emberTab = ds.tab === 'service' ? 'service' : 'shop';
            this.local.panelSig = '';
            this.renderPanel(true);
            return;
        }
        if (action === 'campTab') {
            this.local.campTab = ds.tab;
            this.local.panelSig = '';
            this.renderPanel(true);
            if (ds.tab === 'ember') this.events.emit('game:refreshPaid');
            if (ds.tab === 'challenge') this.events.emit('game:refreshChallengeBoard');
            return;
        }
    }

    onChange(e) {
        const select = e.target.closest('[data-paid-select]');
        if (!select || !this.el.contains(select)) return;
        const key = select.dataset.paidSelect;
        if (key === 'lowRuneCode') {
            this.local.paidService.lowRuneCode = select.value;
        } else if (key === 'craftSlot') {
            this.local.paidService.craftSlot = select.value;
            const bases = basesForSlot(select.value);
            if (!bases.some((base) => base.key === this.local.paidService.craftBase)) {
                this.local.paidService.craftBase = bases[0]?.key || '';
            }
        } else if (key === 'craftBase') {
            this.local.paidService.craftBase = select.value;
        } else {
            return;
        }
        this.local.panelSig = '';
        this.renderPanel(true);
    }

    scrollClasses() {
        const grid = this.el.querySelector('#de-class-grid');
        if (grid && grid.scrollIntoView) {
            try { grid.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { grid.scrollIntoView(); }
        }
    }
}

function profileClassMeta(cls) {
    if (cls.id === 'sorceress') return '元素 / 远程';
    if (cls.id === 'paladin') return '光环 / 防御';
    if (cls.id === 'berserker') return '物理 / 爆发';
    return '混合 / 召唤';
}
