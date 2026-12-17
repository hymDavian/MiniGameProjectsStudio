/**
 * 目标系统静态数据与边界常量（S02.1 起使用）。
 *
 * 这里只放当前阶段真正读取的常量与纯函数；章节、Boss 映射和支线模板
 * 在 S03/S05 按实际内容扩展，不提前写入未使用数据。
 */

export const QUEST_PROFILE_VERSION = 1;
export const QUEST_RUN_VERSION = 1;
/** S07.3：终章叙事称号与无尽回响解锁层。 */
export const QUEST_TITLE_FINALE = '拾烬者';
export const QUEST_ENDLESS_UNLOCK_DEPTH = 10;

export const QUEST_MODE = Object.freeze({
    LEGACY: 'legacy',
    FULL: 'full',
});

/**
 * 覆盖表：S05 覆盖第 1～6 层，S07.2 扩到第 7～9 层（第三章与终章）；
 * 第 10 层起继续走旧通关路径，不生成任务对象、不显示空任务。
 */
export const QUEST_COVERAGE = Object.freeze({
    fullDepths: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9]),
});

export function isCoveredDepth(depth) {
    const d = Math.max(1, Math.round(Number(depth) || 1));
    return QUEST_COVERAGE.fullDepths.includes(d);
}

export function questModeForDepth(depth) {
    return isCoveredDepth(depth) ? QUEST_MODE.FULL : QUEST_MODE.LEGACY;
}

/* ------------------------------------------------------------------ */
/* S05 第一至第六层章节、Boss 与章末烬印                              */
/* ------------------------------------------------------------------ */

/**
 * 章节真源：1～6 层固定两章/章末烬印；7～8 层为第三章，9 层为终章。
 * 第三/终章不新增烬印，章节奖励由 S07.3 接二选一/称号/结算；第 10 层起 legacy。
 */
export const QUEST_CHAPTERS = Object.freeze([
    Object.freeze({
        id: 1,
        name: '序章 · 灰烬试炼',
        fromDepth: 1,
        toDepth: 2,
        chapterEndDepth: 2,
        theme: '暮林湖岸',
        bossKey: 'azrael',
        bossName: '骷髅王 阿兹拉尔',
        sealKey: 'memory',
        sealName: '记忆之烬',
        ritual: Object.freeze({
            kind: 'ritual_brazier',
            objectKind: 'brazier',
            count: 2,
            stepKey: 'brazier',
            label: '点亮引路火盆',
            finalLabel: '取回记忆之烬',
            title: '暮林湖岸 · 回响残片',
            subtitle: '点亮引路火盆，击败守门者，取回残片',
        }),
        chapterReward: Object.freeze({ itemRarity: 'rare', material: 'rune' }),
    }),
    Object.freeze({
        id: 2,
        name: '第一章 · 根须之下',
        fromDepth: 3,
        toDepth: 4,
        chapterEndDepth: 4,
        theme: '秋林湿地',
        bossKey: 'grove',
        bossName: '腐化树魔 格罗姆',
        sealKey: 'life',
        sealName: '生命之烬',
        ritual: Object.freeze({
            kind: 'ritual_root',
            objectKind: 'corrupted_root',
            count: 3,
            stepKey: 'root',
            label: '摧毁腐化根须',
            finalLabel: '取回生命之烬',
            title: '秋林湿地 · 回响残片',
            subtitle: '摧毁腐化根须，击败守门者，取回残片',
        }),
        chapterReward: Object.freeze({ itemRarity: 'rare', material: 'gem' }),
    }),
    Object.freeze({
        id: 3,
        name: '第二章 · 渡河之名',
        fromDepth: 5,
        toDepth: 6,
        chapterEndDepth: 6,
        theme: '月影林泽',
        bossKey: 'charon',
        bossName: '深渊领主 卡戎',
        sealKey: 'price',
        sealName: '代价之烬',
        ritual: Object.freeze({
            kind: 'ritual_lantern',
            objectKind: 'soul_lantern',
            count: 3,
            stepKey: 'lantern',
            label: '点亮魂灯',
            finalLabel: '取回代价之烬',
            title: '月影林泽 · 回响残片',
            subtitle: '点亮魂灯，击败守门者，取回残片',
        }),
        chapterReward: Object.freeze({ itemRarity: 'rare', material: 'rune' }),
    }),
    /* S07.3：第三章首通二选一，终章结算保底暗金、称号与无尽解锁；不新增烬印。 */
    Object.freeze({
        id: 4,
        name: '第三章 · 三印归位',
        fromDepth: 7,
        toDepth: 8,
        chapterEndDepth: 8,
        theme: '回响深处',
        bossKey: 'warden',
        bossName: '三印守门者',
        sealKey: '',
        sealName: '',
        rewardDeferred: true,
        chapterReward: Object.freeze({ choice: true, itemRarities: Object.freeze(['set', 'unique']) }),
        ritual: Object.freeze({
            kind: 'ritual_anchor',
            objectKind: 'seal_anchor',
            count: 3,
            stepKey: 'anchor',
            label: '安放烬印',
            finalLabel: '取回三印回响',
            title: '回响深处 · 三印归位',
            subtitle: '在三处锚点安放烬印，击败守门者，取回回响',
        }),
    }),
    Object.freeze({
        id: 5,
        name: '终章 · 回响尽头',
        fromDepth: 9,
        toDepth: 9,
        chapterEndDepth: 9,
        theme: '裂隙核心',
        bossKey: 'echo_shadow',
        bossName: '回响之影',
        sealKey: '',
        sealName: '',
        rewardDeferred: true,
        chapterReward: Object.freeze({
            itemRarity: 'unique', title: QUEST_TITLE_FINALE, endlessUnlock: true,
        }),
        ritual: Object.freeze({
            kind: 'ritual_spire',
            objectKind: 'rift_spire',
            count: 3,
            stepKey: 'spire',
            label: '关闭裂隙尖塔',
            finalLabel: '封印裂隙',
            title: '裂隙核心 · 回响尽头',
            subtitle: '关闭三处裂隙尖塔，击败回响之影，封印裂隙',
        }),
    }),
]);

export function chapterForDepth(depth) {
    const d = Math.max(1, Math.round(Number(depth) || 1));
    return QUEST_CHAPTERS.find((chapter) => d >= chapter.fromDepth && d <= chapter.toDepth) || null;
}

export function isChapterEndDepth(depth) {
    const chapter = chapterForDepth(depth);
    return !!chapter && chapter.chapterEndDepth === Math.round(Number(depth) || 1);
}

export function chapterReceiptKey(chapterId) {
    const id = Math.max(1, Math.round(Number(chapterId) || 1));
    return `chapter:c${id}`;
}

/**
 * 章节 Boss：1～6 层固定；7～8 层为“三印守门者”；
 * 第 9 层为回响之影；第 10 层起 legacy 轮换。
 */
export function bossKeyForDepth(depth) {
    return chapterForDepth(depth)?.bossKey || '';
}

/** 第三/终章没有新烬印；防止 UI/提示把空 seal 当成有效凭证。 */
export function chapterHasSeal(chapter) {
    return !!(chapter && chapter.sealKey && chapter.sealName);
}

export function chapterRewardDeferred(chapter) {
    return chapter?.rewardDeferred === true;
}

export function ritualForDepth(depth) {
    const chapter = chapterForDepth(depth);
    return chapter ? chapter.ritual : null;
}

export const QUEST_FACT_TYPES = Object.freeze({
    MONSTER_KILLED: 'monster.killed',
    BOSS_KILLED: 'boss.killed',
    ITEM_PICKED: 'item.picked',
    PLAYER_DIED: 'player.died',
    PLAYER_LEVELED: 'player.leveled',
    INTERACT_COMMITTED: 'interact.committed',
    ROOM_VISITED: 'room.visited',
    DEPTH_CLEARED: 'depth.cleared',
    REWARD_GRANTED: 'reward.granted',
    BOSS_ENGAGED: 'boss.engaged',
    BOSS_SUMMONED: 'boss.summoned',
});

/** run.quests.targets 中单个任务实例的生命周期状态（S02.3 最小实例）。 */
export const QUEST_TARGET_STATES = Object.freeze({
    ACCEPTED: 'accepted',
    COMPLETED: 'completed',
});

/** S05 支线实例状态；offered/accepted 之外均为终态或可重接状态。 */
export const QUEST_SIDE_STATES = Object.freeze({
    OFFERED: 'offered',
    ACCEPTED: 'accepted',
    COMPLETED: 'completed',
    FAILED: 'failed',
    ABANDONED: 'abandoned',
    EXPIRED: 'expired',
    REPLACED: 'replaced',
});

/** 待领取奖励类型；药水/材料也按 §5.7 保留为可恢复记录。 */
export const QUEST_PENDING_KINDS = Object.freeze({
    ITEM: 'item',
    POTION: 'potion',
    MATERIAL: 'material',
    CHOICE: 'choice',
});

/* ------------------------------------------------------------------ */
/* S03 第一层正式主线与轻量支线                                       */
/* ------------------------------------------------------------------ */

/** 任务实例类别；主线与支线共用 targets 列表但奖励提交方式不同。 */
export const QUEST_TARGET_KINDS = Object.freeze({
    MAIN: 'main',
    SIDE: 'side',
});

/** 第 1 层主线：点亮 2 座火盆 → 击败守门者 → 取回本层回响残片。 */
export const QUEST_MAIN_D1 = Object.freeze({
    template: 'main_d1_echo',
    kind: QUEST_TARGET_KINDS.MAIN,
    title: '暮林湖岸 · 回响残片',
    subtitle: '点亮引路火盆，击败守门者，取回残片',
    brazierKind: 'brazier',
    brazierRadius: 16,
    brazierStepKey: 'brazier',
    fragmentKind: 'echo_fragment',
    fragmentRadius: 18,
    fragmentStepKey: 'echo-fragment',
    stepLabels: Object.freeze({
        braziers: '点亮引路火盆',
        boss: '击败守门者',
        final: '取回本层回响残片',
    }),
});

/** 第 1 层轻量支线：清剿令（SID01 的兼容别名，保留既有自测/导入）。 */
export const QUEST_SIDE_D1 = Object.freeze({
    id: 'SID01',
    template: 'side_subjugation',
    kind: QUEST_TARGET_KINDS.SIDE,
    title: '清剿令',
    subtitle: '清除本层游荡的怪物',
    killCap: 8,
    potionKind: 'hp',
    potionCount: 1,
    lightweight: true,
    minDepth: 1,
    backfill: true,
});

/**
 * SID01～SID08 八种支线唯一内容表。每项有独立完成条件、生成依赖与奖励；
 * 不通过改名字复用同一目标。MVP 里 SID01～SID08 均无限时。
 */
export const QUEST_SIDE_TEMPLATES = Object.freeze([
    Object.freeze({
        id: 'SID01',
        template: 'side_subjugation',
        title: '清剿令',
        subtitle: '清除本层指定类型的游荡怪物',
        family: 'hunt',
        objective: 'kill_type',
        lightweight: true,
        minDepth: 1,
        backfill: true,
        killCap: 8,
        reward: Object.freeze({ gold: true, potion: 'hp', potionCount: 1 }),
    }),
    Object.freeze({
        id: 'SID02',
        template: 'side_elite_bounty',
        title: '精英悬赏',
        subtitle: '击杀本层的精英或强化怪',
        family: 'hunt',
        objective: 'kill_elite',
        lightweight: false,
        minDepth: 1,
        backfill: true,
        reward: Object.freeze({ gold: true, material: 'rune' }),
    }),
    Object.freeze({
        id: 'SID03',
        template: 'side_braziers',
        title: '引路火盆',
        subtitle: '点亮三座支线火盆',
        family: 'explore',
        objective: 'interact_braziers',
        lightweight: true,
        minDepth: 1,
        backfill: true,
        count: 3,
        objectKind: 'side_brazier',
        stepKey: 'side-brazier',
        reward: Object.freeze({ gold: true, material: 'gem', reveal: true }),
    }),
    Object.freeze({
        id: 'SID04',
        template: 'side_altar',
        title: '失落祭坛',
        subtitle: '找到并激活一座失落祭坛',
        family: 'explore',
        objective: 'interact_altar',
        lightweight: false,
        minDepth: 2,
        backfill: true,
        count: 1,
        objectKind: 'lost_altar',
        stepKey: 'side-altar',
        reward: Object.freeze({ gold: true, buff: true }),
    }),
    Object.freeze({
        id: 'SID05',
        template: 'side_chest',
        title: '隐秘货箱',
        subtitle: '找到并打开一个隐藏货箱',
        family: 'explore',
        objective: 'interact_chest',
        lightweight: false,
        minDepth: 2,
        backfill: true,
        count: 1,
        objectKind: 'hidden_chest',
        stepKey: 'side-chest',
        reward: Object.freeze({ gold: true, item: 'magic' }),
    }),
    Object.freeze({
        id: 'SID06',
        template: 'side_relics',
        title: '遗物回收',
        subtitle: '拾取三枚由本层掉落的回响碎片',
        family: 'collect',
        objective: 'pickup_quest_items',
        lightweight: false,
        minDepth: 3,
        backfill: true,
        count: 3,
        questSource: 'SID06',
        reward: Object.freeze({ item: 'rare' }),
    }),
    Object.freeze({
        id: 'SID07',
        template: 'side_explore',
        title: '全图探索',
        subtitle: '探索本层 60% 的房间',
        family: 'explore',
        objective: 'visit_rooms',
        lightweight: true,
        minDepth: 3,
        backfill: true,
        ratio: 0.6,
        reward: Object.freeze({ gold: true, reveal: true }),
    }),
    Object.freeze({
        id: 'SID08',
        template: 'side_unbroken',
        title: '不灭之火',
        subtitle: '本层不死亡并完成主线',
        family: 'survive',
        objective: 'main_without_death',
        lightweight: true,
        minDepth: 1,
        backfill: true,
        reward: Object.freeze({ gold: true, potion: 'hp', potionCount: 1 }),
    }),
    /* ---------------- S07.1：SID09～SID16 危险/高阶支线 ---------------- */
    Object.freeze({
        id: 'SID09',
        template: 'side_runes',
        title: '符文猎取',
        subtitle: '本层获得 2 枚符文',
        family: 'collect',
        objective: 'pickup_runes',
        lightweight: false,
        minDepth: 3,
        backfill: true,
        count: 2,
        itemKind: 'rune',
        reward: Object.freeze({ gold: true, material: 'gem' }),
    }),
    Object.freeze({
        id: 'SID10',
        template: 'side_cursed_chest',
        title: '诅咒宝箱',
        subtitle: '打开诅咒宝箱，击败刷出的精英与 4 只小怪',
        family: 'risk',
        objective: 'cursed_chest',
        lightweight: false,
        minDepth: 4,
        backfill: false,
        dangerous: true,
        dangerText: '开箱会刷出精英与 4 只小怪；失败只失去奖励。',
        count: 1,
        objectKind: 'cursed_chest',
        stepKey: 'side-cursed-chest',
        questSource: 'SID10',
        wave: Object.freeze({ elite: 1, normal: 4 }),
        reward: Object.freeze({ item: 'rare', material: 'gem', materialCount: 2 }),
    }),
    Object.freeze({
        id: 'SID11',
        template: 'side_timed_hunt',
        title: '限时猎杀',
        subtitle: '接取后 90 秒内击杀本层怪物',
        family: 'risk',
        objective: 'timed_kill',
        lightweight: false,
        minDepth: 4,
        backfill: false,
        dangerous: true,
        dangerText: '接取后开始 90 秒倒计时；失败只失去奖励。',
        killCap: 10,
        timeLimitMs: 90000,
        reward: Object.freeze({ gold: true, potion: 'hp', potionCount: 1 }),
    }),
    Object.freeze({
        id: 'SID12',
        template: 'side_totems',
        title: '腐化图腾',
        subtitle: '摧毁 3 座腐化图腾，每座会刷出一波怪',
        family: 'risk',
        objective: 'interact_totems',
        lightweight: false,
        minDepth: 4,
        backfill: false,
        dangerous: true,
        dangerText: '每摧毁一座图腾都会刷怪；失败只失去奖励。',
        count: 3,
        objectKind: 'corrupted_totem',
        stepKey: 'side-totem',
        wavePerObject: 2,
        reward: Object.freeze({ material: 'rune', materialCount: 2, buff: true }),
    }),
    Object.freeze({
        id: 'SID13',
        template: 'side_break_ritual',
        title: '破祭',
        subtitle: '在 Boss 召唤 2 次援军前摧毁 2 座祭坛',
        family: 'risk',
        objective: 'destroy_altars_before_summons',
        lightweight: false,
        minDepth: 5,
        backfill: false,
        dangerous: true,
        dangerText: 'Boss 召唤 2 次援军后即失败；失败只失去奖励。',
        count: 2,
        objectKind: 'ritual_altar',
        stepKey: 'side-ritual-altar',
        failOn: 'boss_summons',
        summonLimit: 2,
        reward: Object.freeze({ gold: true, item: 'rare' }),
    }),
    Object.freeze({
        id: 'SID14',
        template: 'side_decapitation',
        title: '斩首',
        subtitle: 'Boss 战开始后 120 秒内击败 Boss',
        family: 'risk',
        objective: 'kill_boss_timed',
        lightweight: false,
        minDepth: 5,
        backfill: false,
        dangerous: true,
        dangerText: 'Boss 交战后开始 120 秒倒计时；失败只失去奖励。',
        timeLimitMs: 120000,
        startOn: 'boss_engage',
        reward: Object.freeze({ gold: true, material: 'gem' }),
    }),
    Object.freeze({
        id: 'SID15',
        template: 'side_affix_bounty',
        title: '词缀悬赏',
        subtitle: '击杀 1 名带指定词缀的精英',
        family: 'hunt',
        objective: 'kill_affix_elite',
        lightweight: false,
        minDepth: 3,
        backfill: true,
        reward: Object.freeze({ gold: true, material: 'gem' }),
    }),
    Object.freeze({
        id: 'SID16',
        template: 'side_caravan',
        title: '商队遗物',
        subtitle: '找回 3 件散落的商队货物',
        family: 'collect',
        objective: 'interact_caravan',
        lightweight: false,
        minDepth: 2,
        backfill: true,
        count: 3,
        objectKind: 'caravan_crate',
        stepKey: 'side-caravan',
        reward: Object.freeze({ gold: true, item: 'magic' }),
    }),
]);

export const QUEST_SIDE_BY_ID = Object.freeze(Object.fromEntries(
    QUEST_SIDE_TEMPLATES.map((entry) => [entry.id, entry]),
));
export const QUEST_SIDE_BY_TEMPLATE = Object.freeze(Object.fromEntries(
    QUEST_SIDE_TEMPLATES.map((entry) => [entry.template, entry]),
));

export function sideTemplateById(id) {
    return QUEST_SIDE_BY_ID[String(id || '').toUpperCase()] || null;
}

export function sideTemplateByKey(template) {
    return QUEST_SIDE_BY_TEMPLATE[String(template || '')] || null;
}

/** 当前层可选模板：按 minDepth 过滤；S05 只覆盖第 1～6 层。 */
export function availableSideTemplates(depth) {
    const d = Math.max(1, Math.round(Number(depth) || 1));
    return QUEST_SIDE_TEMPLATES.filter((entry) => entry.minDepth <= d);
}

export const QUEST_SIDE_LIMITS = Object.freeze({
    offerCount: 2,
    maxAccepted: 2,
    fallbackRerolls: 5,
    historyDepth: 3,
    expireMs: 10000,
    historyWeight: 0.28,
    exploreMinRooms: 1,
    // S07.1：第 4 层起在两项基础支线后按概率生成第 3 项危险目标。
    dangerMinDepth: 4,
    dangerousChance: 0.35,
    dangerOfferCount: 1,
});

/** 危险模板池：只有带 dangerous 标记的目标占用第 3 槽，必须手动接取。 */
export function isDangerousSideTemplate(template) {
    return !!(template && template.dangerous === true);
}

/** 奖励预算只在数据层定义一次；UI 读取任务快照，不硬编码第二份。 */
export const QUEST_REWARD = Object.freeze({
    mainGoldBase: 80,
    mainGoldPerDepth: 25,
    sideGoldBase: 90,
    sideGoldPerDepth: 10,
    rounding: 10,
});

function roundedGold(base, perDepth, depth) {
    const raw = base + Math.max(1, Math.round(Number(depth) || 1)) * perDepth;
    return Math.round(raw / QUEST_REWARD.rounding) * QUEST_REWARD.rounding;
}

export function mainRewardGold(depth) {
    return roundedGold(QUEST_REWARD.mainGoldBase, QUEST_REWARD.mainGoldPerDepth, depth);
}

export function sideRewardGold(depth) {
    return roundedGold(QUEST_REWARD.sideGoldBase, QUEST_REWARD.sideGoldPerDepth, depth);
}

/** 主线首通凭据：`main:d{depth}`，受 firstClears 与 receipts 双重约束。 */
export function mainReceiptKey(depth) {
    const d = Math.max(1, Math.round(Number(depth) || 1));
    return `main:d${d}`;
}

/**
 * 支线凭据：S03 首层按“层 + 模板”稳定，满足重进/刷新不重复发奖。
 * S05 扩展多层支线时若要允许每层多次挑战，再按任务实例细分并记录变更。
 */
export function sideReceiptKey(depth, template) {
    const d = Math.max(1, Math.round(Number(depth) || 1));
    const t = String(template || QUEST_SIDE_D1.template).slice(0, 48);
    return `side:d${d}:${t}`;
}

/** 世界交互对象角色；与 D05 冻结契约一致，不新增第五种内容角色。 */
export const QUEST_OBJECT_ROLES = Object.freeze({
    MAIN: 'main',
    SIDE: 'side',
    SERVICE: 'service',
    PORTAL: 'portal',
});

/** 交互请求来源；键鼠与现有触屏按钮共用同一输入动作，测试走 test。 */
export const QUEST_INTERACT_SOURCES = Object.freeze(['keyboard', 'touch', 'worldClick', 'test']);

/**
 * S02.2 安全兜底；未来可由 TUNING.quest 覆盖，但本段不修改配置面板/配置链。
 * 距离判定为目标中心到玩家中心 ≤ radius + 对象半径。
 */
export const QUEST_INTERACT = Object.freeze({
    radius: 110,
    cooldownMs: 300,
    defaultChannelMs: 0,
    objectLimit: 64,
    priority: Object.freeze({ main: 30, side: 20, portal: 10, ground: 5, service: 0 }),
    rolePriority: Object.freeze({ main: 30, side: 20, portal: 10, service: 0 }),
});

export const QUEST_FACT_ORIGINS = Object.freeze({
    COMBAT: 'combat',
    ENVIRONMENT: 'environment',
    TUTORIAL: 'tutorial',
    QUEST_SPAWN: 'questSpawn',
    REWARD: 'reward',
    SERVICE: 'service',
});

export const QUEST_FRAGMENT_KEYS = Object.freeze(['memory', 'life', 'price']);

/** 旧档教学已完成/跳过时写入的提示标记，避免重复首次引导。 */
export const TUTORIAL_END_HINT = 'tutorialEnd';

export const QUEST_LIMITS = Object.freeze({
    entityKeyLimit: 5000,
    receiptLimit: 200,
    pendingLimit: 50,
    echoMaxStacks: 3,
    echoMfPerStack: 10,
    seenHintLimit: 100,
    historyLimit: 200,
    codexLimit: 500,
    payloadTextLimit: 120,
    payloadArrayLimit: 16,
});

export function defaultQuestProfile() {
    return {
        version: QUEST_PROFILE_VERSION,
        chapters: {},
        fragments: { memory: false, life: false, price: false },
        firstClears: [],
        receipts: [],
        pending: [],
        echo: { stacks: 0 },
        // S07.3：终章称号与无尽回响解锁随角色档案保存。
        titles: [],
        endless: { unlocked: false },
        seenHints: [],
        // 玩家手动关闭过的余烬之声：持久化，后续不再自动弹出。
        dismissedHints: [],
        history: [],
        codex: [],
        saveState: 'clean',
        compat: 'current',
    };
}

/* ------------------------------------------------------------------ */
/* S06 渐进式成长引导：文案、调度边界与回响录                             */
/* ------------------------------------------------------------------ */

/**
 * 余烬之声只在真实玩法内提示一次：文案属于内容数据，节流和可见时长属于
 * 引导边界。seenHints 是唯一去重真源；面板/教学/Boss 战不展示。
 */
export const QUEST_GUIDE = Object.freeze({
    rateLimitMs: 180000,
    visibleMs: 6000,
    queueLimit: 2,
});

export const QUEST_GUIDE_ENTRY = Object.freeze({
    key: 'voice:entry',
    title: '余烬之声',
    text: '火光在低语：点亮引路对象，击败守门者，再取回本层回响残片。按 O 可随时查看目标。',
});

export const QUEST_GUIDE_FIRST_SIDE = Object.freeze({
    key: 'voice:side:first',
    title: '委托板的低语',
    text: '支线不会阻碍主线；按 O 可接取或放弃，最多同时进行 2 项。轻量支线会回填你已做过的事。',
});

export function chapterVoiceHint(chapter) {
    if (!chapter) return null;
    const seal = chapterHasSeal(chapter)
        ? `；第 ${chapter.chapterEndDepth} 层首通可得${chapter.sealName}`
        : '';
    return Object.freeze({
        key: `voice:chapter:${chapter.id}`,
        title: '余烬之声 · 章节',
        text: `来到${chapter.name}（${chapter.theme}）：${chapter.ritual.label}，击败${chapter.bossName}${seal}。`,
    });
}

export function sealVoiceHint(chapter) {
    if (!chapter) return null;
    const text = {
        memory: '记忆之烬已归位。它记下了你第一次从暮林带回的回响。',
        life: '生命之烬已归位。根须之下的低语安静了一些。',
        price: '代价之烬已归位。三枚烬印的轮廓，在回响录中逐渐清晰。',
    }[chapter.sealKey] || '新的烬印已归位。';
    return Object.freeze({
        key: `voice:seal:${chapter.sealKey}`,
        title: `烬印 · ${chapter.sealName}`,
        text,
    });
}

/** 回响录的分页与文案边界；不产生第二份业务状态。 */
export const QUEST_CODEX = Object.freeze({
    pages: Object.freeze([
        Object.freeze({ id: 'seals', label: '三烬印' }),
        Object.freeze({ id: 'chapters', label: '章节' }),
        Object.freeze({ id: 'history', label: '首通' }),
    ]),
    historyPageSize: 6,
});

export const QUEST_SEAL_ORDER = Object.freeze(['memory', 'life', 'price']);
