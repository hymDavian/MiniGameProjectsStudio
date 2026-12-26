/**
 * 玩家档案、属性推导、装备穿戴与套装效果。
 */

import { CLASS_BY_ID, getClass, totalSkillPointsForLevel } from './data/classes.js';
import { BASES, BASE_BY_KEY, SET_BY_KEY, SETS } from './data/items.js';
import { EQUIP_SLOTS, clamp } from './data/core.js';
import { createRng } from './rng.js';
import { newTutorial, sanitizeTutorial } from './tutorialState.js';
import { awardEcho, createEchoHandbook, echoCodexKey, ECHO_RULES, sanitizeEchoHandbook } from './echoHandbook.js';
import { createQuestProfile, sanitizeQuestProfile, reconcileMaxDepth, withTutorialEndHint } from './quests.js';
import { addStackMaterial, markTutorialReceived } from './stackInventory.js';
import {
    addItemToList, canEquip, createEquipment, findItemById, itemStats, isItemBroken,
    removeItemById, sanitizeItem, stackKey, isStackable, materialKey,
    createStackInventory, stackItemFromMaterialKey,
} from './itemFactory.js';
import { TUNING, applyClassBase } from '../config/tuning.js';
import { BLESSING_RARITY_ORDER } from './data/blessings.js';
import { addEmberXp, createEmberTrail, emberMods, legacyEmberXp, sanitizeEmberTrail } from './ember.js';
import { createWeeklyState, sanitizeWeeklyState, weeklyThemeMods } from './weeklyRift.js';
import { sanitizeSkillBranches } from './skillBranches.js';
import { defaultFloatingSettings, sanitizeFloatingSettings } from './floatingCategories.js';
import { defaultSellSettings, sanitizeSellSettings } from './sellFilter.js';
import { sanitizeSubAttributes, subAttrMods, subAttrStartLevel } from './subAttributes.js';
import { emptyWorldstone, resolveWorldstoneProgress, worldstoneSkillBonus } from './worldstone.js';

export const INVENTORY_SIZE = 50;
export const STASH_SIZE = TUNING.progression.stashBase;
export const STASH_BONUS = TUNING.progression.stashBonus;
export const MAX_LEVEL = TUNING.progression.maxLevel;

export function stashCapacity(profile) {
    return STASH_SIZE + (profile?.benefits?.stashExpanded ? STASH_BONUS : 0);
}

export function expToNext(level) {
    const cfg = TUNING.progression;
    return Math.round(cfg.expBase + level * cfg.expLinear + level * level * cfg.expQuadratic);
}

/** 跑动体力上限：基础比例 + 副属性「气息」加成（百分点），按最大生命折算。 */
export function sprintStaminaMax(stats) {
    const base = Number(TUNING.player.sprintStaminaMaxLifeRatio) || 0.5;
    const bonus = Math.max(0, Number(stats?.sprintStaminaLifeRatioBonus) || 0) / 100;
    const ratio = Math.max(0.05, base + bonus);
    return Math.max(1, Math.round((Number(stats?.maxLife) || 1) * ratio));
}

export function createBlessingCodex() {
    return {
        version: 1,
        seen: [],
        bestRarity: '',
        runs: 0,
        bestRun: { depth: 0, blessings: 0, resonances: [] },
        pendingExtra: 0,
    };
}

export function createRunGuard() {
    return { active: false, depth: 0, startedAt: 0, seed: 0, blessings: 0 };
}

/** 装备图鉴：只记录已发现的暗金与套装部位，不提供战力之外的第二份物品。 */
export function createItemCodex() {
    return { version: 1, uniques: [], sets: [] };
}

function sanitizeKeyList(raw, limit = 64) {
    const out = [];
    for (const entry of Array.isArray(raw) ? raw : []) {
        const key = typeof entry === 'string' ? entry.slice(0, 96) : '';
        if (!key || out.includes(key)) continue;
        out.push(key);
        if (out.length >= limit) break;
    }
    return out;
}

function sanitizeItemCodex(raw) {
    const codex = createItemCodex();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return codex;
    codex.uniques = sanitizeKeyList(raw.uniques);
    codex.sets = sanitizeKeyList(raw.sets);
    return codex;
}

/** 记录一件已获得的暗金/套装；返回是否为新发现。 */
export function recordItemCodex(profile, item) {
    if (!profile || !item) return false;
    let key = '';
    let bucket = '';
    if (item.rarity === 'unique' && item.uniqueKey) {
        key = String(item.uniqueKey).slice(0, 96);
        bucket = 'uniques';
    } else if (item.rarity === 'set' && item.setKey && item.setPieceKey) {
        key = `${item.setKey}:${item.setPieceKey}`.slice(0, 96);
        bucket = 'sets';
    }
    if (!key) return false;
    if (!profile.itemCodex || typeof profile.itemCodex !== 'object') profile.itemCodex = createItemCodex();
    const list = profile.itemCodex[bucket] || (profile.itemCodex[bucket] = []);
    if (list.includes(key)) return false;
    list.push(key);
    return true;
}

export function itemCodexTotal(profileOrCodex) {
    const codex = profileOrCodex?.itemCodex || profileOrCodex || null;
    if (!codex) return 0;
    return (codex.uniques?.length || 0) + (codex.sets?.length || 0);
}

/**
 * 图鉴收集加成：账号级小加成，封顶 16 件，不做永久战力碾压。
 * 只读取已发现数量，不写入 profile，装备变化后自然重算。
 */
export function itemCodexMods(profileOrCodex) {
    const total = itemCodexTotal(profileOrCodex);
    const mods = [];
    if (total >= 4) mods.push({ stat: 'goldFind', value: 3 });
    if (total >= 8) mods.push({ stat: 'magicFind', value: 3 });
    if (total >= 12) mods.push({ stat: 'allRes', value: 5 });
    if (total >= 16) mods.push({ stat: 'lifePercent', value: 3 });
    return mods;
}

/* ------------------------------------------------------------------ */
/* 无尽里程碑保底：档案级领取去重，同一深度只发一次。                    */
/* ------------------------------------------------------------------ */

function sanitizeMilestoneClaims(raw, cap = 200) {
    const out = [];
    if (!Array.isArray(raw)) return out;
    for (const entry of raw) {
        // 当前存档写入 d15，兼容旧档的数字和纯数字字符串。
        const d = typeof entry === 'string' && /^d?\d+$/.test(entry)
            ? Number(entry.replace(/^d/, '')) : entry;
        if (!Number.isInteger(d) || d < 1 || d > TUNING.monster.maxDepth) continue;
        const key = `d${d}`;
        if (!out.includes(key)) out.push(key);
        if (out.length >= cap) break;
    }
    return out;
}

export function hasMilestoneClaim(profile, depth) {
    const key = `d${Math.round(Number(depth) || 0)}`;
    return !!profile?.milestoneClaims?.includes(key);
}

export function markMilestoneClaimed(profile, depth) {
    if (!profile) return;
    if (!Array.isArray(profile.milestoneClaims)) profile.milestoneClaims = [];
    const key = `d${Math.round(Number(depth) || 0)}`;
    if (!profile.milestoneClaims.includes(key)) {
        profile.milestoneClaims.push(key);
        if (profile.milestoneClaims.length > 200) {
            profile.milestoneClaims = profile.milestoneClaims.slice(-200);
        }
    }
}

/* ------------------------------------------------------------------ */
/* 套装觉醒：同名重复套装件投入，3 阶封顶；每阶抬升套装加成数值档位。     */
/* ------------------------------------------------------------------ */

export const SET_AWAKE_MAX_TIER = 3;

/** 从当前 tier 升到下一阶所需的同名件数（0→1 需 1，1→2 需 2，2→3 需 3）。草案值，待复测。 */
export function setAwakeNeed(tier) {
    return clamp(Math.round(tier) + 1, 1, 99);
}

function sanitizeSetAwake(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const key of Object.keys(raw)) {
        if (!SET_BY_KEY[key]) continue;
        const entry = raw[key] || {};
        const tier = clamp(Math.round(Number(entry.tier) || 0), 0, SET_AWAKE_MAX_TIER);
        const progress = clamp(Math.round(Number(entry.progress) || 0), 0, 99);
        out[key] = { tier, progress };
    }
    return out;
}

export function getSetAwake(profile, setKey) {
    const entry = profile?.setAwake?.[setKey];
    return entry ? { tier: entry.tier || 0, progress: entry.progress || 0 } : { tier: 0, progress: 0 };
}

/** 觉醒阶数对套装加成数值的放大系数：每阶 +15%，3 阶封顶 +45%。 */
export function setAwakeMultiplier(tier) {
    return 1 + 0.15 * clamp(Math.round(tier) || 0, 0, SET_AWAKE_MAX_TIER);
}

/**
 * 投入一件同名套装件累积觉醒进度。返回本次结果；材料必须是该套装的套装件。
 * 已到 3 阶封顶时不再累积。
 */
export function addSetAwakeProgress(profile, setKey) {
    const set = SET_BY_KEY[setKey];
    if (!profile || !set) return { ok: false, reason: '套装不存在' };
    if (!profile.setAwake) profile.setAwake = {};
    const entry = getSetAwake(profile, setKey);
    if (entry.tier >= SET_AWAKE_MAX_TIER) {
        return { ok: false, reason: '已达觉醒上限', tier: entry.tier, maxed: true };
    }
    entry.progress += 1;
    let leveled = false;
    while (entry.tier < SET_AWAKE_MAX_TIER && entry.progress >= setAwakeNeed(entry.tier)) {
        entry.progress -= setAwakeNeed(entry.tier);
        entry.tier += 1;
        leveled = true;
    }
    if (entry.tier >= SET_AWAKE_MAX_TIER) entry.progress = 0;
    profile.setAwake[setKey] = { tier: entry.tier, progress: entry.progress };
    return {
        ok: true, tier: entry.tier, progress: entry.progress, leveled,
        need: entry.tier < SET_AWAKE_MAX_TIER ? setAwakeNeed(entry.tier) : 0,
        maxed: entry.tier >= SET_AWAKE_MAX_TIER,
    };
}

/** 已领取过专属掉落的守门者 key；按 Boss 类型记录，首次击败必掉一次。 */
function sanitizeBossExclusiveKeys(raw) {
    const out = [];
    for (const entry of Array.isArray(raw) ? raw : []) {
        const key = typeof entry === 'string' ? entry.slice(0, 64) : '';
        if (key && !out.includes(key)) out.push(key);
        if (out.length >= 16) break;
    }
    return out;
}

/**
 * 首局黄金十分钟的一次性里程碑。只记录是否已经触发过，
 * 不提供任何永久战力；老存档按既有进度推断为已使用，避免补发历史保底。
 */
export function createMilestones() {
    return { version: 1, firstMagicDrop: false, firstBlessing: false, firstGuardian: false };
}

function sanitizeMilestones(raw, usedByProgress = false) {
    const milestones = createMilestones();
    if (raw && typeof raw === 'object') {
        milestones.firstMagicDrop = raw.firstMagicDrop === true;
        milestones.firstBlessing = raw.firstBlessing === true;
        milestones.firstGuardian = raw.firstGuardian === true;
        return milestones;
    }
    if (usedByProgress) {
        milestones.firstMagicDrop = true;
        milestones.firstBlessing = true;
        milestones.firstGuardian = true;
    }
    return milestones;
}

function sanitizeBlessingCodex(raw) {
    const codex = createBlessingCodex();
    if (!raw || typeof raw !== 'object') return codex;
    const seen = Array.isArray(raw.seen) ? raw.seen : [];
    const unique = [];
    for (const entry of seen) {
        const id = typeof entry === 'string' ? entry.slice(0, 64) : '';
        if (id && !unique.includes(id)) unique.push(id);
        if (unique.length >= 200) break;
    }
    codex.seen = unique;
    codex.bestRarity = BLESSING_RARITY_ORDER.includes(raw.bestRarity) ? raw.bestRarity : '';
    codex.runs = Math.max(0, Math.round(Number(raw.runs) || 0));
    const best = raw.bestRun && typeof raw.bestRun === 'object' ? raw.bestRun : {};
    codex.bestRun = {
        depth: Math.max(0, Math.round(Number(best.depth) || 0)),
        blessings: Math.max(0, Math.round(Number(best.blessings) || 0)),
        resonances: Array.isArray(best.resonances)
            ? best.resonances.filter((id) => typeof id === 'string').slice(0, 12) : [],
    };
    codex.pendingExtra = Math.max(0, Math.min(9, Math.round(Number(raw.pendingExtra) || 0)));
    return codex;
}

function sanitizeRunGuard(raw) {
    const guard = createRunGuard();
    if (!raw || typeof raw !== 'object') return guard;
    guard.active = raw.active === true;
    guard.depth = Math.max(0, Math.round(Number(raw.depth) || 0));
    guard.startedAt = Math.max(0, Math.round(Number(raw.startedAt) || 0));
    guard.seed = Math.max(0, Math.round(Number(raw.seed) || 0));
    guard.blessings = Math.max(0, Math.round(Number(raw.blessings) || 0));
    return guard;
}

export const PROFILE_VERSION = 7;

export function createProfile(classId) {
    const cls = getClass(classId);
    const rng = createRng((Date.now() ^ (classId.length * 977)) >>> 0);
    const profile = {
        version: PROFILE_VERSION,
        classId: cls.id,
        level: 1,
        xp: 0,
        skillPoints: 0,
        // 副属性加点：只存已分配点数，剩余点数由等级推导（见 subAttributes.js）。
        subAttributes: {},
        skills: {},
        // 技能分支装配：skillId -> branchId；缺省 original，旧档读取时兜底。
        skillBranches: {},
        gold: TUNING.progression.startingGold,
        remains: 0,
        potions: {
            hp: TUNING.progression.startingHpPotions,
            mp: TUNING.progression.startingMpPotions,
        },
        townScrolls: 0,
        inventory: [],
        equipment: {},
        stash: [],
        stackInventory: createStackInventory(),
        maxDepth: 1,
        selectedDepth: 1,
        worldstone: emptyWorldstone(),
        auraId: cls.id === 'paladin' ? 'might' : null,
        kills: 0,
        deaths: 0,
        itemsFound: 0,
        bestItem: null,
        benefits: { emberBlessingUntil: 0, stashExpanded: false },
        settings: { sound: true, volume: 80, vibration: true, fxQuality: 'auto', floating: defaultFloatingSettings(), sell: defaultSellSettings(), autoCloudUpload: true },
        tutorial: newTutorial(),
        quest: createQuestProfile(),
        blessingCodex: createBlessingCodex(),
        runGuard: createRunGuard(),
        milestones: createMilestones(),
        bossExclusiveKeys: [],
        itemCodex: createItemCodex(),
        echoHandbook: createEchoHandbook(),
        ember: createEmberTrail(),
        weekly: createWeeklyState(),
        bearEquipment: { weapon: null, armor: null, boots: null },
        createdAt: Date.now(),
    };
    for (const slot of EQUIP_SLOTS) profile.equipment[slot] = null;
    for (const skill of cls.skills) profile.skills[skill.id] = 0;
    profile.skills[cls.skills[0].id] = 1;

    const weaponBase = cls.id === 'berserker' ? 'axe0' : (cls.id === 'paladin' ? 'sword0' : 'staff0');
    profile.equipment.weapon = createEquipment(rng, 1, 'normal', weaponBase);
    profile.equipment.armor = createEquipment(rng, 1, 'normal', 'armor0');
    if (cls.id === 'paladin') profile.equipment.shield = createEquipment(rng, 1, 'normal', 'shield0');
    return profile;
}

export function sanitizeProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const classId = CLASS_BY_ID[raw.classId] ? raw.classId : 'sorceress';
    const cls = getClass(classId);
    // 旧档 maxDepth 只表示解锁深度；首通记录只补足解锁，不补发历史奖励。
    const rawMaxDepth = clamp(Math.round(Number(raw.maxDepth) || 1), 1, TUNING.monster.maxDepth);
    const quest = sanitizeQuestProfile(raw.quest, { maxDepth: rawMaxDepth });
    const reconciledDepth = reconcileMaxDepth(rawMaxDepth, quest.firstClears);
    // 轮回后保留终身首通，但不能再把当前层数拉回历史最高层。
    const progress = resolveWorldstoneProgress(raw.worldstone, rawMaxDepth, reconciledDepth);
    const maxDepth = progress.maxDepth;
    const codex = sanitizeBlessingCodex(raw.blessingCodex);
    // 老档已有进度时视为已经历过首局，不补发一次性保底；真正的新角色保持 false。
    const usedByProgress = (Number(raw.level) || 1) > 1 || (Number(raw.kills) || 0) > 0
        || rawMaxDepth > 1 || codex.runs > 0 || (quest.firstClears || []).length > 0;
    const milestones = sanitizeMilestones(raw.milestones, usedByProgress);
    const legacyEmber = legacyEmberXp(raw);
    const level = clamp(Math.round(Number(raw.level) || 1), 1, MAX_LEVEL);
    const profile = {
        version: PROFILE_VERSION,
        classId,
        level,
        xp: Math.max(0, Math.round(Number(raw.xp) || 0)),
        skillPoints: 0,
        subAttributes: sanitizeSubAttributes(raw.subAttributes, level),
        skills: {},
        skillBranches: sanitizeSkillBranches(raw.skillBranches, classId),
        gold: Math.max(0, Math.round(Number(raw.gold) || 0)),
        remains: Math.max(0, Math.round(Number(raw.remains) || 0)),
        potions: {
            hp: clamp(Math.round(Number(raw.potions?.hp) || 0), 0, 99),
            mp: clamp(Math.round(Number(raw.potions?.mp) || 0), 0, 99),
        },
        townScrolls: clamp(Math.round(Number(raw.townScrolls) || 0), 0, 30),
        inventory: [],
        equipment: {},
        stash: [],
        stackInventory: createStackInventory(raw.stackInventory),
        maxDepth,
        selectedDepth: 1,
        worldstone: progress.worldstone,
        auraId: typeof raw.auraId === 'string' ? raw.auraId : (classId === 'paladin' ? 'might' : null),
        kills: Math.max(0, Math.round(Number(raw.kills) || 0)),
        deaths: Math.max(0, Math.round(Number(raw.deaths) || 0)),
        itemsFound: Math.max(0, Math.round(Number(raw.itemsFound) || 0)),
        bestItem: null,
        benefits: {
            emberBlessingUntil: Math.max(0, Number(raw.benefits?.emberBlessingUntil) || 0),
            stashExpanded: raw.benefits?.stashExpanded === true,
        },
        settings: {
            sound: raw.settings?.sound !== false,
            // 音量 0–100，老档缺省 80；震动默认开启；特效强度默认跟随设备自适应。
            volume: Math.max(0, Math.min(100, Math.round(Number(raw.settings?.volume) || 80))),
            vibration: raw.settings?.vibration !== false,
            fxQuality: ['auto', 'high', 'low'].includes(raw.settings?.fxQuality) ? raw.settings.fxQuality : 'auto',
            floating: sanitizeFloatingSettings(raw.settings?.floating),
            sell: sanitizeSellSettings(raw.settings?.sell),
            // 自动上传默认开启（老存档无字段时保持原有保护力度）；关闭后仍可手动上传。
            autoCloudUpload: raw.settings?.autoCloudUpload !== false,
        },
        tutorial: sanitizeTutorial(raw.tutorial),
        quest,
        blessingCodex: codex,
        runGuard: sanitizeRunGuard(raw.runGuard),
        milestones,
        bossExclusiveKeys: sanitizeBossExclusiveKeys(raw.bossExclusiveKeys),
        itemCodex: sanitizeItemCodex(raw.itemCodex),
        setAwake: sanitizeSetAwake(raw.setAwake),
        milestoneClaims: sanitizeMilestoneClaims(raw.milestoneClaims),
        ember: sanitizeEmberTrail(raw.ember, legacyEmber),
        weekly: sanitizeWeeklyState(raw.weekly),
        // 巨熊持久化装备：武器 / 护甲 / 靴子；旧档缺省 null，读取时按 sanitizeItem 兜底。
        bearEquipment: {
            weapon: sanitizeItem(raw.bearEquipment?.weapon),
            armor: sanitizeItem(raw.bearEquipment?.armor),
            boots: sanitizeItem(raw.bearEquipment?.boots),
        },
        createdAt: Number(raw.createdAt) || Date.now(),
    };
    // 旧档无手册时按已有进度补算回响点；不补发外观。
    profile.echoHandbook = sanitizeEchoHandbook(raw.echoHandbook, profile);
    for (const slot of EQUIP_SLOTS) {
        const item = sanitizeItem(raw.equipment?.[slot]);
        profile.equipment[slot] = item && item.slot ? item : null;
    }
    // 在格位截断之前迁移所有独立材料。输出列表不再包含材料，因此重复读取/保存幂等。
    const migrateList = (list) => {
        const equipment = [];
        for (const entry of Array.isArray(list) ? list : []) {
            const item = sanitizeItem(entry);
            if (!item) continue;
            if (materialKey(item)) {
                // 领取凭据不是迁移凭据；旧列表的实际数量仍须搬入，再从输出列表移除。
                addStackMaterial(profile, Object.assign({}, item, { stack: entry.stack || 1 }), true);
            } else equipment.push(item);
        }
        return equipment;
    };
    const inventory = migrateList(raw.inventory);
    profile.inventory = inventory.slice(0, INVENTORY_SIZE);
    // 异常超容量旧档也不丢有效装备：超出的装备保留在一般仓库，只限制后续新存入。
    profile.stash = migrateList(raw.stash).concat(inventory.slice(INVENTORY_SIZE));
    // 旧档没有图鉴字段时，用现有装备补记已发现条目，避免丢失历史收集。
    for (const item of [...profile.inventory, ...profile.stash, ...Object.values(profile.equipment)]) {
        recordItemCodex(profile, item);
    }
    const t = profile.tutorial;
    if (t) {
        for (const item of [...profile.inventory, ...profile.stash, ...Object.values(profile.equipment)]) markTutorialReceived(profile, item);
        const base = [...profile.inventory, ...profile.stash, ...Object.values(profile.equipment)]
            .find((item) => item?.id === t.ids.base);
        const used = base?.sockets?.filter(Boolean).length || 0;
        for (const [key, consumed] of [['rune1', used >= 1], ['rune2', used >= 2],
            ['gem1', t.crafted], ['gem2', t.crafted], ['gem3', t.crafted]]) {
            if (consumed) { t.received[key] = true; t.consumed[key] = true; }
        }
    }
    // 旧档教学已完成/跳过时写入提示标记；不重开教学，也不重复首次引导。
    withTutorialEndHint(profile.quest, profile.tutorial?.step);

    let spent = 0;
    for (const skill of cls.skills) {
        const rank = clamp(Math.round(Number(raw.skills?.[skill.id]) || 0), 0, skill.maxRank);
        profile.skills[skill.id] = rank;
        spent += rank;
    }
    if (spent === 0) {
        profile.skills[cls.skills[0].id] = 1;
        spent = 1;
    }
    // 技能点池封顶到副属性起始等级（默认 40 级，恰好点满四技能）；超出部分自然释放为未分配副属性点。
    profile.skillPoints = clamp(totalSkillPointsForLevel(profile.level) - spent, 0, 999);
    profile.selectedDepth = clamp(Math.round(Number(raw.selectedDepth) || 1), 1, profile.maxDepth);
    if (raw.bestItem && typeof raw.bestItem === 'object') {
        profile.bestItem = {
            name: String(raw.bestItem.name || ''),
            rarity: String(raw.bestItem.rarity || 'magic'),
            value: Number(raw.bestItem.value) || 0,
        };
    }
    return profile;
}

function zeroStats() {
    return {
        maxLife: 0,
        maxMana: 0,
        defense: 0,
        weaponMin: 2,
        weaponMax: 4,
        attackSpeed: 0,
        castSpeed: 0,
        moveSpeed: 0,
        critChance: 5,
        critDamage: 50,
        lifeRegen: 0,
        manaRegen: 0,
        magicFind: 0,
        goldFind: 0,
        xpGain: 0,
        allRes: 0,
        fireRes: 0,
        coldRes: 0,
        lightRes: 0,
        poisonRes: 0,
        blockChance: 0,
        dodgeChance: 0,
        potionPower: 0,
        armorPen: 0,
        bossDamage: 0,
        lifesteal: 0,
        manaOnKill: 0,
        elemPen: 0,
        manaRegenPercent: 0,
        damageVsUndead: 0,
        reduceDamage: 0,
        allSkills: 0,
        classSkills: 0,
        skillBonus: 0,
        lifePercent: 0,
        manaPercent: 0,
        damagePercent: 0,
        defensePercent: 0,
        lightRadius: 0,
        revealBonus: 0,
        revealRadius: 8.5,
        sprintStaminaLifeRatioBonus: 0,
        emberBlessingUntil: 0,
        emberBlessing: false,
        summonPower: 0,
        thorns: 0,
        undeadSlow: 0,
        fireDamage: 0,
        coldDamage: 0,
        lightDamage: 0,
        poisonDamage: 0,
        aura: null,
        buffs: [],
    };
}

function addStat(target, key, value) {
    if (typeof value !== 'number' || !isFinite(value)) return;
    if (typeof target[key] === 'number') target[key] += value;
    else target[key] = value;
}

export function countSetPieces(profile) {
    const counts = {};
    for (const slot of EQUIP_SLOTS) {
        const item = profile.equipment[slot];
        if (item && item.setKey && !isItemBroken(item)) counts[item.setKey] = (counts[item.setKey] || 0) + 1;
    }
    return counts;
}

export function setBonusValue(bonus, tier = 0) {
    const mult = setAwakeMultiplier(tier);
    return bonus.mods.map((m) => {
        const base = m.value !== undefined ? m.value : Math.round((m.min + m.max) / 2);
        return { stat: m.stat, value: Math.round(base * mult) };
    });
}

export function activeSetBonuses(profile) {
    const counts = countSetPieces(profile);
    const active = [];
    for (const set of SETS) {
        const count = counts[set.key] || 0;
        if (!count) continue;
        const awakeTier = getSetAwake(profile, set.key).tier;
        for (const bonus of set.bonuses) {
            if (count >= bonus.pieces) {
                active.push({ set, pieces: bonus.pieces, tier: awakeTier, mods: setBonusValue(bonus, awakeTier) });
            }
        }
    }
    return { counts, active };
}

export function deriveStats(profile, options = {}) {
    const cls = getClass(profile.classId);
    const base = applyClassBase(profile.classId, cls.base);
    const level = profile.level;
    const stats = zeroStats();
    stats.maxLife = base.life + (level - 1) * base.lifePerLevel;
    stats.maxMana = base.mana + (level - 1) * base.manaPerLevel;
    stats.defense = base.defense;
    stats.critChance = base.critChance;
    stats.attackSpeed = base.attackSpeed;
    stats.castSpeed = base.castSpeed;
    stats.moveSpeed = base.moveSpeed;
    stats.lifeRegen = base.lifeRegen;
    stats.manaRegen = base.manaRegen;
    stats.blockChance = base.blockChance;
    stats.damagePercent = base.damagePercent;
    stats.allRes = base.allRes;
    stats.damageVsUndead = base.damageVsUndead;
    stats.weaponMin = Math.max(2, Math.round(base.damage * 0.55));
    stats.weaponMax = Math.max(stats.weaponMin + 2, Math.round(base.damage * 1.1));

    let hasShield = false;
    let helmRevealBonus = 0;
    for (const slot of EQUIP_SLOTS) {
        const item = profile.equipment[slot];
        if (!item) continue;
        // 耐久耗尽的装备不再提供任何属性，直到在营地理修好。
        if (isItemBroken(item)) continue;
        if (slot === 'shield') hasShield = true;
        if (slot === 'weapon' && item.baseDamage) {
            stats.weaponMin = item.baseDamage[0];
            stats.weaponMax = item.baseDamage[1];
            stats.attackSpeed += (1 / Math.max(0.5, item.speed || 1) - 1) * 12;
        }
        stats.defense += item.baseDefense || 0;
        if (slot === 'shield') stats.blockChance += 6;
        const mods = itemStats(item);
        for (const key of Object.keys(mods)) addStat(stats, key, mods[key]);
        if (slot === 'helm') {
            // 只有头盔的照亮相位计入驱散迷雾；旧存档的 lightRadius 也按最多 +2 格兼容。
            const raw = (mods.revealBonus || 0) + (mods.lightRadius > 0 ? 2 : 0);
            helmRevealBonus = Math.max(helmRevealBonus, clamp(raw, 0, 2));
        }
    }

    if (!hasShield) stats.blockChance = 0;
    stats.skillBonus = (stats.allSkills || 0) + (stats.classSkills || 0) + worldstoneSkillBonus(profile);
    stats.revealRadius = (base.revealRadius || 8.5) + helmRevealBonus;

    const setInfo = activeSetBonuses(profile);
    for (const active of setInfo.active) {
        for (const m of active.mods) addStat(stats, m.stat, m.value);
    }
    // 套装同样可能提供全技能/职业技能；后续光环等派生效果先用最新汇总值。
    stats.skillBonus = (stats.allSkills || 0) + (stats.classSkills || 0) + worldstoneSkillBonus(profile);

    // 余烬祝福是服务器权益；客户端只读取已同步的到期时间并应用玩法效果。
    const blessingUntil = Math.max(0, Number(profile.benefits?.emberBlessingUntil) || 0);
    if (blessingUntil > Date.now()) {
        stats.magicFind += 50;
        stats.emberBlessingUntil = blessingUntil;
        stats.emberBlessing = true;
    }

    // 职业被动
    if (profile.classId === 'sorceress') {
        stats.manaRegen += 0.6;
        stats.castSpeed += 4;
        stats.manaRegenPercent += TUNING.passive.sorceressManaRegenPercent;
        stats.elemPen += TUNING.passive.sorceressElemPen;
    } else if (profile.classId === 'paladin') {
        stats.allRes += 6;
        stats.damageVsUndead += 15;
        if (hasShield) stats.blockChance += 6;
    } else if (profile.classId === 'berserker') {
        stats.lifePercent += 8;
        stats.attackSpeed += 4;
    } else if (profile.classId === 'druid') {
        stats.lifeRegen += 0.8;
        stats.manaRegen += 0.8;
        stats.summonPower += 0.15;
    }

    // 圣骑士光环：有效等级 = 已学等级 + 装备技能加成 + 世界轮回。
    if (profile.classId === 'paladin' && options.auraId && (profile.skills?.aura || 0) > 0) {
        const rank = Math.max(1, effectiveSkillRank(profile, stats, 'aura'));
        if (options.auraId === 'might') {
            stats.damagePercent += 10 + rank * 5;
            stats.aura = { id: 'might', name: '威能光环', color: '#ff9a4a' };
        } else if (options.auraId === 'defiance') {
            stats.defensePercent += 20 + rank * 8;
            stats.allRes += 4 + rank * 2;
            stats.aura = { id: 'defiance', name: '坚壁光环', color: '#8ad8ff' };
        } else if (options.auraId === 'sanctuary') {
            stats.damageVsUndead += 35 + rank * 10;
            stats.undeadSlow = 0.28 + rank * 0.02;
            stats.aura = { id: 'sanctuary', name: '净界光环', color: '#ffe9a8' };
        }
    }

    // 增益
    for (const buff of options.buffs || []) {
        for (const m of buff.mods || []) addStat(stats, m.stat, m.value);
    }

    // 回响祝福：与 buff 相同的 { stat, value } 结构；全量重算后一次汇总，
    // 不在 refreshStats 里逐次追加，避免越叠越多。
    for (const mod of options.blessings || []) {
        if (mod && mod.stat) addStat(stats, mod.stat, mod.value);
    }

    // 装备图鉴收集加成：只读已发现数量，上限固定，不参与后续百分比乘算之外的特殊规则。
    for (const mod of itemCodexMods(profile)) addStat(stats, mod.stat, mod.value);

    // 拾烬者等级：档案级长期成长，只提供有上限的小加成。
    for (const mod of emberMods(profile)) addStat(stats, mod.stat, mod.value);

    // 周常裂隙主题：只在当前周期有效时提供体验加成。
    for (const mod of weeklyThemeMods(profile)) addStat(stats, mod.stat, mod.value);

    // 40 级后副属性加点：统一在此汇总，自动享受下方固定/百分比与全部上限钳制。
    for (const mod of subAttrMods(profile)) addStat(stats, mod.stat, mod.value);

    // 装备、套装与增益的固定生命/法力先相加，再应用百分比。
    stats.maxLife = Math.max(1, Math.round((stats.maxLife + (stats.life || 0)) * (1 + (stats.lifePercent || 0) / 100)));
    stats.maxMana = Math.max(1, Math.round((stats.maxMana + (stats.mana || 0)) * (1 + (stats.manaPercent || 0) / 100)));
    stats.defense = Math.max(0, Math.round(stats.defense * (1 + (stats.enhancedDefense || 0) / 100 + (stats.defensePercent || 0) / 100)));
    const flatDamage = stats.damage || 0;
    const damageMult = 1 + (stats.enhancedDamage || 0) / 100 + (stats.damagePercent || 0) / 100;
    // 武器掌握（狂战被动）：武器攻击收益百分比，按 bloodlust 技能等级成长，封顶。
    let weaponMasteryMult = damageMult;
    if (profile.classId === 'berserker' && profile.skillBranches?.bloodlust === 'weapon_mastery'
        && (Number(profile.skills?.bloodlust) || 0) > 0) {
        const wmRank = Math.max(1, Number(profile.skills?.bloodlust) || 0);
        const wmPct = clamp(
            TUNING.passive.weaponMasteryAttackBase + wmRank * TUNING.passive.weaponMasteryAttackPerRank,
            0,
            TUNING.passive.weaponMasteryAttackCap
        );
        weaponMasteryMult *= 1 + wmPct / 100;
    }
    stats.weaponMin = Math.max(1, Math.round((stats.weaponMin + flatDamage) * weaponMasteryMult));
    stats.weaponMax = Math.max(stats.weaponMin + 1, Math.round((stats.weaponMax + flatDamage) * weaponMasteryMult));
    stats.critChance = clamp(stats.critChance, 0, 90);
    stats.critDamage = Math.max(50, stats.critDamage);
    stats.attackSpeed = clamp(stats.attackSpeed, -50, 220);
    stats.castSpeed = clamp(stats.castSpeed, -50, 220);
    stats.moveSpeed = clamp(stats.moveSpeed, -30, 90);
    stats.allRes = clamp(stats.allRes, -50, 75);
    stats.fireRes = clamp(stats.allRes + (stats.fireRes || 0), -50, 75);
    stats.coldRes = clamp(stats.allRes + (stats.coldRes || 0), -50, 75);
    stats.lightRes = clamp(stats.allRes + (stats.lightRes || 0), -50, 75);
    stats.poisonRes = clamp(stats.allRes + (stats.poisonRes || 0), -50, 75);
    stats.blockChance = clamp(stats.blockChance, 0, 75);
    stats.dodgeChance = clamp(stats.dodgeChance || 0, 0, 40);
    stats.potionPower = clamp(stats.potionPower || 0, -50, 100);
    stats.armorPen = clamp(stats.armorPen || 0, 0, 60);
    stats.elemPen = clamp(stats.elemPen || 0, 0, 75);
    stats.manaRegenPercent = clamp(stats.manaRegenPercent || 0, 0, 50);
    stats.bossDamage = clamp(stats.bossDamage || 0, 0, 200);
    stats.lifesteal = clamp(stats.lifesteal || 0, 0, 25);
    stats.manaOnKill = clamp(stats.manaOnKill || 0, 0, 30);
    stats.reduceDamage = clamp(stats.reduceDamage, 0, 60);
    stats.magicFind = Math.max(0, stats.magicFind);
    stats.goldFind = Math.max(0, stats.goldFind);
    // 装备「勤奋」经验获取：多部位可叠加，全局封顶 350%。
    stats.xpGain = clamp(stats.xpGain, 0, 350);
    stats.skillBonus = (stats.allSkills || 0) + (stats.classSkills || 0) + worldstoneSkillBonus(profile);
    stats.buffs = options.buffs || [];
    stats.blessings = options.blessings || [];
    return stats;
}

export function skillRank(profile, skillId) {
    return profile.skills[skillId] || 0;
}

export function effectiveSkillRank(profile, stats, skillId) {
    return skillRank(profile, skillId) + (stats.skillBonus || 0);
}

export function skillUnlocked(profile, skill) {
    return profile.level >= skill.unlock && (profile.skills[skill.id] || 0) > 0;
}

export function spendSkillPoint(profile, skillId) {
    const cls = getClass(profile.classId);
    const skill = cls.skills.find((s) => s.id === skillId);
    if (!skill) return { ok: false, reason: '技能不存在' };
    if (profile.level < skill.unlock) return { ok: false, reason: `需要等级 ${skill.unlock}` };
    if ((profile.skills[skillId] || 0) >= skill.maxRank) return { ok: false, reason: '技能已满级' };
    if (profile.skillPoints <= 0) return { ok: false, reason: '没有可用技能点' };
    profile.skills[skillId] = (profile.skills[skillId] || 0) + 1;
    profile.skillPoints--;
    return { ok: true, rank: profile.skills[skillId] };
}

export function addExperience(profile, amount) {
    if (profile.level >= MAX_LEVEL) return 0;
    profile.xp += Math.max(0, Math.round(amount));
    let ups = 0;
    while (profile.level < MAX_LEVEL && profile.xp >= expToNext(profile.level)) {
        profile.xp -= expToNext(profile.level);
        profile.level++;
        // 40 级及以前发放技能点；41 级起改为副属性点（由等级推导，不在此处累加计数）。
        if (profile.level <= subAttrStartLevel()) profile.skillPoints += TUNING.progression.skillPointsPerLevel;
        ups++;
    }
    if (profile.level >= MAX_LEVEL) profile.xp = 0;
    return ups;
}

export function findEquipSlot(profile, item) {
    if (item.kind === 'ring') {
        if (!profile.equipment.ring1) return 'ring1';
        if (!profile.equipment.ring2) return 'ring2';
        return 'ring1';
    }
    return item.slot;
}

/** 巨熊装备槽位映射：武器 / 护甲 / 靴子；仅德鲁伊分支可用。 */
export function bearSlotForItem(item) {
    if (!item) return null;
    if (item.kind === 'weapon' || item.slot === 'weapon') return 'weapon';
    if (item.kind === 'armor' || item.slot === 'armor') return 'armor';
    if (item.kind === 'boots' || item.slot === 'boots') return 'boots';
    return null;
}

export function equipItem(profile, itemId) {
    const index = profile.inventory.findIndex((it) => it.id === itemId);
    if (index < 0) return { ok: false, reason: '物品不在背包中' };
    const item = profile.inventory[index];
    const check = canEquip(item, profile.classId, profile.level);
    if (!check.ok) return check;
    const slot = findEquipSlot(profile, item);
    if (!slot || !profile.equipment.hasOwnProperty(slot)) return { ok: false, reason: '无法确定装备槽' };
    const old = profile.equipment[slot];
    profile.inventory.splice(index, 1);
    profile.equipment[slot] = item;
    if (old) profile.inventory.splice(index, 0, old);
    return { ok: true, slot, replaced: old };
}

/**
 * 把背包装备装配到巨熊槽位。穿戴条件与德鲁伊自身一致（canEquip 通过），
 * 仅武器 / 护甲 / 靴子可给熊；不占用玩家装备栏，旧熊装退回背包。
 */
export function equipToBear(profile, itemId) {
    if (profile.classId !== 'druid') return { ok: false, reason: '只有德鲁伊可以给巨熊装备' };
    const index = profile.inventory.findIndex((it) => it.id === itemId);
    if (index < 0) return { ok: false, reason: '物品不在背包中' };
    const item = profile.inventory[index];
    const bearSlot = bearSlotForItem(item);
    if (!bearSlot) return { ok: false, reason: '巨熊只能使用武器、护甲、靴子' };
    const check = canEquip(item, profile.classId, profile.level);
    if (!check.ok) return { ok: false, reason: check.reason };
    profile.bearEquipment = profile.bearEquipment || { weapon: null, armor: null, boots: null };
    const oldBear = profile.bearEquipment[bearSlot];
    profile.inventory.splice(index, 1);
    profile.bearEquipment[bearSlot] = item;
    if (oldBear) profile.inventory.splice(index, 0, oldBear);
    return { ok: true, slot: `bear.${bearSlot}`, replaced: oldBear, bear: true };
}

/** 卸下巨熊槽位装备并退回背包；背包已满时拒绝。 */
export function unequipBearSlot(profile, bearSlot) {
    profile.bearEquipment = profile.bearEquipment || { weapon: null, armor: null, boots: null };
    const item = profile.bearEquipment[bearSlot];
    if (!item) return { ok: false, reason: '该槽位没有装备' };
    if (profile.inventory.length >= INVENTORY_SIZE) return { ok: false, reason: '背包已满' };
    profile.bearEquipment[bearSlot] = null;
    profile.inventory.push(item);
    return { ok: true, item };
}

export function unequipSlot(profile, slot) {
    const item = profile.equipment[slot];
    if (!item) return { ok: false, reason: '该槽位没有装备' };
    if (profile.inventory.length >= INVENTORY_SIZE) return { ok: false, reason: '背包已满' };
    profile.equipment[slot] = null;
    profile.inventory.push(item);
    return { ok: true, item };
}

export function addToInventory(profile, item) {
    if (materialKey(item)) return addStackMaterial(profile, item);
    const result = addItemToList(profile.inventory, item, INVENTORY_SIZE);
    // 所有真实获得入口（拾取、奖励、商店、铸造、付费服务）最终都汇入这里。
    if (result.ok) recordCodexAndEmber(profile, item, result);
    return result;
}

export function addToStash(profile, item) {
    if (materialKey(item)) return addStackMaterial(profile, item);
    const result = addItemToList(profile.stash, item, stashCapacity(profile));
    if (result.ok) recordCodexAndEmber(profile, item, result);
    return result;
}

/** 图鉴新发现同时给少量拾烬者经验；重复获得不再增加。 */
function recordCodexAndEmber(profile, item, result) {
    if (!recordItemCodex(profile, item)) return;
    const ember = addEmberXp(profile, 30, 'codex');
    if (!ember.ok) return;
    result.codexNew = true;
    result.emberLevel = ember.levelAfter;
    result.emberLeveled = ember.leveled;
    // 回响手册：图鉴新发现同时发回响点；同一图鉴键幂等。
    result.echoPoints = awardEcho(profile, 'codex', echoCodexKey(item), ECHO_RULES.codex);
}

export function moveToStash(profile, itemId) {
    const item = findItemById(profile.inventory, itemId);
    if (!item) return { ok: false, reason: '物品不在背包中' };
    const result = addToStash(profile, item);
    if (!result.ok) return result;
    removeItemById(profile.inventory, itemId, item.stack || 1);
    return { ok: true };
}

export function takeFromStash(profile, itemId) {
    const item = findItemById(profile.stash, itemId);
    if (!item) return { ok: false, reason: '仓库中没有该物品' };
    const result = addToInventory(profile, item);
    if (!result.ok) return result;
    removeItemById(profile.stash, itemId, item.stack || 1);
    return { ok: true };
}

export function removeFromInventory(profile, itemId, count = 1) {
    return removeItemById(profile.inventory, itemId, count);
}

export function currentAura(profile, skillBonus = 0) {
    if (profile.classId !== 'paladin') return null;
    const cls = getClass('paladin');
    const baseRank = profile.skills.aura || 0;
    if (baseRank <= 0) return null;
    const rank = baseRank + Math.max(0, Number(skillBonus) || 0);
    const list = cls.auras.filter((a) => rank >= a.unlockRank);
    return list.find((a) => a.id === profile.auraId) || list[0] || null;
}

export function cycleAura(profile, skillBonus = 0) {
    const cls = getClass('paladin');
    const baseRank = profile.skills.aura || 0;
    if (baseRank <= 0) return { ok: false, reason: '尚未学习光环' };
    const rank = baseRank + Math.max(0, Number(skillBonus) || 0);
    const list = cls.auras.filter((a) => rank >= a.unlockRank);
    if (!list.length) return { ok: false, reason: '光环尚未解锁' };
    const index = list.findIndex((a) => a.id === profile.auraId);
    const next = list[(index + 1) % list.length];
    profile.auraId = next.id;
    return { ok: true, aura: next };
}

export function trackBestItem(profile, item) {
    if (!item || item.kind === 'rune' || item.kind === 'gem' || item.kind === 'shard') return;
    const score = (item.value || 0) + (item.rarity === 'unique' ? 5000 : item.rarity === 'set' ? 3000 : 0);
    const oldScore = profile.bestItem
        ? (profile.bestItem.value || 0) + (profile.bestItem.rarity === 'unique' ? 5000 : profile.bestItem.rarity === 'set' ? 3000 : 0)
        : -1;
    if (score > oldScore) {
        profile.bestItem = { name: item.name, rarity: item.rarity, value: item.value || 0 };
    }
}

export function setSummary(profile, setKey) {
    const set = SET_BY_KEY[setKey];
    if (!set) return null;
    const counts = countSetPieces(profile);
    const count = counts[setKey] || 0;
    const awake = getSetAwake(profile, setKey);
    return {
        set,
        count,
        awake,
        bonuses: set.bonuses.map((b) => ({ pieces: b.pieces, active: count >= b.pieces, mods: setBonusValue(b, awake.tier) })),
    };
}

export { BASES, BASE_BY_KEY, isStackable, stackKey };
