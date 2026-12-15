/**
 * 回响手册：免费收集轨。
 *
 * 回响点只来自现有玩法进度（图鉴新发现、守门者首杀、周常完成、挑战层首通），
 * 兑换固定外观（称号 / 头像框 / 传送门颜色）。外观只影响展示，不改任何属性；
 * 不接付费轨、IAP 或余烬币。旧档按已有进度补算点数，但不补发外观。
 */

export const ECHO_RULES = Object.freeze({
    codex: 10,
    guardian: 20,
    weekly: 20,
    challenge: 30,
    keyLimit: 500,
});

export const ECHO_TYPES = Object.freeze({
    title: '称号',
    frame: '头像框',
    portal: '传送门颜色',
});

export const ECHO_COSMETICS = Object.freeze([
    Object.freeze({ id: 'title_wanderer', type: 'title', name: '拾烬旅人', cost: 20, value: '拾烬旅人', desc: '称号会显示在 HUD 与角色页。' }),
    Object.freeze({ id: 'title_echo', type: 'title', name: '回响行者', cost: 50, value: '回响行者', desc: '称号会显示在 HUD 与角色页。' }),
    Object.freeze({ id: 'title_rift', type: 'title', name: '裂境守望', cost: 90, value: '裂境守望', desc: '称号会显示在 HUD 与角色页。' }),
    Object.freeze({ id: 'frame_bronze', type: 'frame', name: '青铜回响', cost: 30, color: '#c9a227', desc: '角色页头像框。' }),
    Object.freeze({ id: 'frame_tide', type: 'frame', name: '星潮', cost: 70, color: '#6fb6ff', desc: '角色页头像框。' }),
    Object.freeze({ id: 'frame_ember', type: 'frame', name: '烬火', cost: 120, color: '#ff7a3c', desc: '角色页头像框。' }),
    Object.freeze({ id: 'portal_blue', type: 'portal', name: '幽蓝回响', cost: 40, color: '#6fb6ff', desc: '地牢出口传送门的颜色。' }),
    Object.freeze({ id: 'portal_gold', type: 'portal', name: '烬金回响', cost: 80, color: '#f2d45c', desc: '地牢出口传送门的颜色。' }),
    Object.freeze({ id: 'portal_void', type: 'portal', name: '深紫回响', cost: 140, color: '#b68cff', desc: '地牢出口传送门的颜色。' }),
]);

const COSMETIC_BY_ID = new Map(ECHO_COSMETICS.map((entry) => [entry.id, entry]));

export function cosmeticById(id) {
    return COSMETIC_BY_ID.get(String(id || '')) || null;
}

function emptyEquipped() {
    return { title: '', frame: '', portal: '' };
}

export function createEchoHandbook() {
    return {
        version: 1,
        points: 0,
        codexKeys: [],
        guardians: [],
        weeklyKeys: [],
        challenges: [],
        owned: [],
        equipped: emptyEquipped(),
        backfilled: false,
    };
}

function textList(raw, limit = ECHO_RULES.keyLimit) {
    const out = [];
    for (const entry of Array.isArray(raw) ? raw : []) {
        const key = typeof entry === 'string' ? entry.slice(0, 120) : '';
        if (!key || out.includes(key)) continue;
        out.push(key);
        if (out.length >= limit) break;
    }
    return out;
}

export function ensureEchoHandbook(profile) {
    if (!profile) return createEchoHandbook();
    if (!profile.echoHandbook || profile.echoHandbook.version !== 1) {
        profile.echoHandbook = createEchoHandbook();
    }
    const e = profile.echoHandbook;
    if (!Array.isArray(e.codexKeys)) e.codexKeys = [];
    if (!Array.isArray(e.guardians)) e.guardians = [];
    if (!Array.isArray(e.weeklyKeys)) e.weeklyKeys = [];
    if (!Array.isArray(e.challenges)) e.challenges = [];
    if (!Array.isArray(e.owned)) e.owned = [];
    if (!e.equipped || typeof e.equipped !== 'object') e.equipped = emptyEquipped();
    e.points = Math.max(0, Math.round(Number(e.points) || 0));
    return e;
}

/** 图鉴条目键：与 itemCodex 的存储键一致，旧档可据此补算。 */
export function echoCodexKey(item) {
    if (!item) return '';
    if (item.rarity === 'unique' && item.uniqueKey) return `unique:${String(item.uniqueKey).slice(0, 96)}`;
    if (item.rarity === 'set' && item.setKey && item.setPieceKey) {
        return `set:${String(item.setKey).slice(0, 64)}:${String(item.setPieceKey).slice(0, 32)}`;
    }
    return '';
}

/** 幂等发放回响点；同一来源键只计一次，返回本次实际获得的点数。 */
export function awardEcho(profile, source, key, amount = ECHO_RULES[source] || 0) {
    const e = ensureEchoHandbook(profile);
    const text = String(key || '').slice(0, 120);
    if (!text || !amount) return 0;
    const bucket = source === 'codex' ? 'codexKeys'
        : source === 'guardian' ? 'guardians'
            : source === 'weekly' ? 'weeklyKeys'
                : source === 'challenge' ? 'challenges' : '';
    if (!bucket || e[bucket].includes(text)) return 0;
    e[bucket].push(text);
    if (e[bucket].length > ECHO_RULES.keyLimit) e[bucket] = e[bucket].slice(-ECHO_RULES.keyLimit);
    e.points = Math.max(0, Math.round((Number(e.points) || 0) + amount));
    return amount;
}

export function echoPoints(profile) {
    return ensureEchoHandbook(profile).points;
}

export function echoOwned(profile, id) {
    return ensureEchoHandbook(profile).owned.includes(id);
}

export function echoEquipped(profile) {
    return ensureEchoHandbook(profile).equipped;
}

export function echoTitle(profile) {
    const item = cosmeticById(echoEquipped(profile).title);
    return item?.type === 'title' ? item.value : '';
}

export function echoFrameClass(profile) {
    const id = echoEquipped(profile).frame;
    return id ? `de-avatar-frame--${id}` : '';
}

export function portalColorFor(profile) {
    const item = cosmeticById(echoEquipped(profile).portal);
    return item?.type === 'portal' ? item.color : '#46e08a';
}

export function echoSummary(profile) {
    const e = ensureEchoHandbook(profile);
    const equipped = {};
    for (const type of Object.keys(ECHO_TYPES)) {
        const item = cosmeticById(e.equipped[type]);
        equipped[type] = item && item.type === type ? { id: item.id, name: item.name } : null;
    }
    return {
        points: e.points,
        codexCount: e.codexKeys.length,
        guardianCount: e.guardians.length,
        weeklyCount: e.weeklyKeys.length,
        challengeCount: e.challenges.length,
        ownedCount: e.owned.length,
        owned: e.owned.slice(),
        equipped,
        backfilled: e.backfilled === true,
    };
}

function equippedFromRaw(raw, owned) {
    const source = raw && typeof raw.equipped === 'object' ? raw.equipped : {};
    const equipped = emptyEquipped();
    for (const type of Object.keys(ECHO_TYPES)) {
        const id = typeof source[type] === 'string' ? source[type] : '';
        const item = cosmeticById(id);
        if (item && item.type === type && owned.includes(id)) equipped[type] = id;
    }
    return equipped;
}

/**
 * 旧档读取：没有手册时按已有图鉴 / 守门者首杀 / 周常完成 / 挑战层首通补算点数。
 * 只补点数，owned 保持为空，不补发任何外观。
 */
export function sanitizeEchoHandbook(raw, profile = null) {
    if (raw && raw.version === 1 && typeof raw === 'object') {
        const owned = textList(raw.owned, 64).filter((id) => cosmeticById(id));
        const e = createEchoHandbook();
        e.points = Math.max(0, Math.round(Number(raw.points) || 0));
        e.codexKeys = textList(raw.codexKeys);
        e.guardians = textList(raw.guardians);
        e.weeklyKeys = textList(raw.weeklyKeys);
        e.challenges = textList(raw.challenges);
        e.owned = owned;
        e.equipped = equippedFromRaw(raw, owned);
        e.backfilled = raw.backfilled === true;
        return e;
    }
    const e = createEchoHandbook();
    if (!profile || typeof profile !== 'object') return e;
    const codex = profile.itemCodex || {};
    e.codexKeys = [
        ...(Array.isArray(codex.uniques) ? codex.uniques : []).map((key) => `unique:${key}`),
        ...(Array.isArray(codex.sets) ? codex.sets : []).map((key) => `set:${key}`),
    ].slice(0, ECHO_RULES.keyLimit);
    e.guardians = textList(profile.bossExclusiveKeys, 32);
    const weekly = profile.weekly;
    const cycleStart = Math.max(0, Math.round(Number(weekly?.cycleStart) || 0));
    if (cycleStart > 0) {
        for (const goal of [
            { id: 'floors', kind: 'floors', target: 3 },
            { id: 'bosses', kind: 'bosses', target: 2 },
            { id: 'codex', kind: 'codex', target: 2 },
        ]) {
            const progress = Math.max(0, Math.round(Number(weekly?.progress?.[goal.kind]) || 0));
            const claimed = (weekly?.claimed || []).includes(goal.id);
            if (claimed || progress >= goal.target) e.weeklyKeys.push(`${cycleStart}:${goal.id}`);
        }
    }
    const challengeDepths = new Set();
    const maxDepth = Math.max(1, Math.round(Number(profile.maxDepth) || 1));
    for (let depth = 10; depth < maxDepth; depth += 5) challengeDepths.add(depth);
    for (const depth of Array.isArray(profile.quest?.firstClears) ? profile.quest.firstClears : []) {
        const d = Math.round(Number(depth) || 0);
        if (d >= 10 && d % 5 === 0) challengeDepths.add(d);
    }
    e.challenges = [...challengeDepths].sort((a, b) => a - b).map(String);
    e.points = e.codexKeys.length * ECHO_RULES.codex
        + e.guardians.length * ECHO_RULES.guardian
        + e.weeklyKeys.length * ECHO_RULES.weekly
        + e.challenges.length * ECHO_RULES.challenge;
    e.owned = [];
    e.equipped = emptyEquipped();
    e.backfilled = true;
    return e;
}