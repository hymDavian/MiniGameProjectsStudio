/**
 * 暗黑回响 · 渐进式成长引导（S06）
 *
 * 纯函数：只读取任务快照/档案与真实 run 状态，不写任务、不发奖励、不碰 DOM。
 * 世界系统负责调度与持久化，UI 只渲染这里返回的只读结果。
 */
import {
    QUEST_CHAPTERS, QUEST_MODE, QUEST_SEAL_ORDER,
    chapterForDepth, chapterVoiceHint, sealVoiceHint,
    chapterHasSeal, chapterRewardDeferred,
    QUEST_GUIDE_ENTRY, QUEST_GUIDE_FIRST_SIDE,
} from './data/quests.js';

function questOf(profile) {
    return profile?.quest || null;
}

export function guideHintSeen(profile, key) {
    const quest = questOf(profile);
    if (!quest || !key) return false;
    return Array.isArray(quest.seenHints) && quest.seenHints.includes(key);
}

/** 玩家手动关闭过的提示：持久化，后续不再自动弹出。 */
export function guideHintDismissed(profile, key) {
    const quest = questOf(profile);
    if (!quest || !key) return false;
    return Array.isArray(quest.dismissedHints) && quest.dismissedHints.includes(key);
}

/** 章节是否已首通；已通关章节的旧提示不再回填队列。 */
function chapterCleared(quest, chapterDef) {
    const record = quest?.chapters?.[String(chapterDef.id)];
    if (record?.cleared === true) return true;
    return Array.isArray(quest?.firstClears)
        && quest.firstClears.includes(chapterDef.chapterEndDepth);
}

/**
 * 当前应排队/展示的余烬之声，按关键时刻排序并过滤已提示项。
 * 只返回有真实依据的提示；seenHints 是唯一去重真源，dismissedHints 记录手动关闭。
 * 队列只保留当前章节相关提示；离开章节/已通关后不回填旧章节提示。
 */
export function voiceCandidates({ profile, run } = {}) {
    const quest = questOf(profile);
    const out = [];
    if (!quest) return out;
    const eligible = (hint) => hint && !guideHintSeen(profile, hint.key)
        && !guideHintDismissed(profile, hint.key);
    if (eligible(QUEST_GUIDE_ENTRY)) out.push(QUEST_GUIDE_ENTRY);
    const chapter = run && run.depth ? chapterForDepth(run.depth) : null;
    if (chapter) {
        const hint = chapterVoiceHint(chapter);
        if (eligible(hint)) out.push(hint);
    }
    const hasSide = run?.quests?.mode === QUEST_MODE.FULL
        && (run.quests.targets || []).some((target) => target.kind === 'side');
    if (hasSide && eligible(QUEST_GUIDE_FIRST_SIDE)) {
        out.push(QUEST_GUIDE_FIRST_SIDE);
    }
    for (const chapterDef of QUEST_CHAPTERS) {
        // 第三/终章没有新烬印，不能把空 sealKey 当作可领取凭证。
        if (!chapterHasSeal(chapterDef)) continue;
        if (quest.fragments?.[chapterDef.sealKey] !== true) continue;
        // 已通关章节的烬印提示属于旧章节内容，不回填队列。
        if (chapterCleared(quest, chapterDef)) continue;
        const hint = sealVoiceHint(chapterDef);
        if (eligible(hint)) out.push(hint);
    }
    return out;
}

/** 余烬之声的展示门禁：暂停/教学/低血/Boss 贴身战斗时避让。 */
export function voiceBlockedReason({ world, run, profile, state } = {}) {
    if (!run || !profile?.quest) return 'no_run';
    if (run.quests?.mode !== QUEST_MODE.FULL) return 'legacy';
    if (!state || typeof state.is !== 'function' || !state.is('playing')) return 'not_playing';
    if (world?.screen !== 'playing') return 'not_playing';
    if (world?.ui?.openPanel) return 'panel_open';
    if (profile.tutorial?.active === true) return 'tutorial';
    const player = run.player;
    if (!player || player.dead || player.hp <= 0) return 'dead';
    if (player.hp < (run.stats?.maxLife || 1) * 0.35) return 'low_life';
    const boss = run.boss;
    if (boss && !boss.dead && boss.aggroed === true) {
        const distance = Math.hypot(boss.x - player.x, boss.y - player.y);
        if (distance < 560) return 'boss_fight';
    }
    return '';
}

/** 章节节点：只依据首通/章节记录与烬印，不新增状态。 */
export function chapterTimeline(profile, depth = 0) {
    const quest = questOf(profile);
    const clears = Array.isArray(quest?.firstClears) ? quest.firstClears : [];
    const selected = Math.max(1, Math.round(Number(depth) || 1));
    const nodes = QUEST_CHAPTERS.map((chapter) => {
        const record = quest?.chapters?.[String(chapter.id)] || null;
        const cleared = record?.cleared === true || clears.includes(chapter.chapterEndDepth);
        return {
            id: chapter.id,
            name: chapter.name,
            theme: chapter.theme,
            fromDepth: chapter.fromDepth,
            toDepth: chapter.toDepth,
            chapterEndDepth: chapter.chapterEndDepth,
            bossName: chapter.bossName,
            sealKey: chapter.sealKey,
            sealName: chapter.sealName,
            hasSeal: chapterHasSeal(chapter),
            rewardDeferred: chapterRewardDeferred(chapter),
            cleared,
            claimed: record?.rewardClaimed === true,
            sealOwned: chapterHasSeal(chapter) && quest?.fragments?.[chapter.sealKey] === true,
            current: selected >= chapter.fromDepth && selected <= chapter.toDepth && !cleared,
        };
    });
    const current = nodes.find((node) => node.current)
        || nodes.find((node) => !node.cleared)
        || null;
    return { nodes, currentId: current?.id || 0 };
}

/** 三烬印槽：顺序固定为记忆/生命/代价。 */
export function sealSlots(profile) {
    const quest = questOf(profile);
    return QUEST_SEAL_ORDER.map((key, index) => {
        const chapter = QUEST_CHAPTERS.find((entry, chapterIndex) => (
            entry.sealKey === key && chapterIndex === index
        )) || QUEST_CHAPTERS.find((entry) => entry.sealKey === key);
        return {
            key,
            name: chapter?.sealName || `${key}`,
            chapterId: chapter?.id || index + 1,
            chapterName: chapter?.name || '',
            depth: chapter?.chapterEndDepth || 0,
            owned: quest?.fragments?.[key] === true,
        };
    });
}

/** 奖励只做展示投影；不返回物品内部对象，也不参与发放。 */
export function rewardPreview(spec) {
    if (!spec || typeof spec !== 'object') return null;
    const out = {
        gold: Math.max(0, Math.round(Number(spec.gold) || 0)),
        material: null,
        potion: null,
        item: null,
    };
    if (spec.material && spec.material.name) {
        out.material = {
            name: String(spec.material.name).slice(0, 48),
            rarity: String(spec.material.rarity || ''),
            kind: String(spec.material.kind || ''),
            count: Math.max(1, Math.round(Number(spec.materialCount) || 1)),
        };
    }
    if (spec.potion && Number(spec.potion.count) > 0) {
        out.potion = {
            kind: spec.potion.kind === 'mp' ? 'mp' : 'hp',
            count: Math.max(1, Math.round(Number(spec.potion.count) || 1)),
        };
    }
    if (spec.item && spec.item.name) {
        out.item = {
            name: String(spec.item.name).slice(0, 64),
            rarity: String(spec.item.rarity || ''),
        };
    }
    if (!out.gold && !out.material && !out.potion && !out.item) return null;
    return out;
}

/** 待领取条目的统一文案；UI 与世界反馈共用，避免第二套规则。 */
export function pendingEntryLabel(entry) {
    if (!entry) return '奖励';
    if (entry.kind === 'item') return entry.itemName || '装备';
    if (entry.kind === 'potion') return `${entry.potionKind === 'mp' ? '法力' : '治疗'}药水 ×${entry.count || 1}`;
    if (entry.kind === 'material') return `${entry.materialName || entry.materialKey || '材料'} ×${entry.count || 1}`;
    if (entry.kind === 'choice') {
        const labels = (entry.options || []).map((option) => option?.label).filter(Boolean);
        return labels.length ? `二选一：${labels.join(' / ')}` : '待选择奖励';
    }
    return '待选择奖励';
}

/**
 * 营地推荐下一步：按“会阻塞玩家 / 已投入但未收尾”的顺序给出一个可执行入口。
 * 只给建议，不自动消费、装备或加点。
 */
export function recommendNext({ profile, run, area } = {}) {
    const quest = questOf(profile);
    const pending = quest?.pending?.length || 0;
    if (pending > 0) {
        const hasChoice = (quest?.pending || []).some((entry) => entry.kind === 'choice');
        return {
            key: 'pending',
            title: hasChoice ? `选择/领取 ${pending} 项奖励` : `领取 ${pending} 项待领取奖励`,
            text: hasChoice
                ? '二选一奖励必须由你选择；未选择前会保留在待领取，不会自动发放。'
                : '奖励已确定但尚未放入背包或仓库；领取后才算真正到手。',
            action: 'claim',
            label: hasChoice ? '去选择' : '去领取',
        };
    }
    const skillPoints = Math.max(0, Math.round(Number(profile?.skillPoints) || 0));
    if (skillPoints > 0) {
        return {
            key: 'skills',
            title: `分配 ${skillPoints} 点技能点`,
            text: '技能点不会自动分配；打开角色面板选择要强化的技能。',
            action: 'panel',
            panel: 'character',
            label: '去分配',
        };
    }
    if (run && area === 'camp') {
        // 单程远征：旧挂起状态不再提供恢复入口，出发必然是新地图与新祝福。
        return {
            key: 'new_expedition',
            title: `开始新的第 ${run.depth} 层远征`,
            text: '地牢内无法回营；旧远征不会恢复，出发将重新生成地图与初始祝福。',
            action: 'enter',
            depth: run.depth,
            label: '开始远征',
        };
    }
    if ((profile?.inventory?.length || 0) >= 50) {
        return {
            key: 'inventory',
            title: '整理背包',
            text: '背包已满，新的装备奖励会进入待领取；腾出空间或先存仓。',
            action: 'panel',
            panel: 'inventory',
            label: '去整理',
        };
    }
    const maxDepth = Math.max(1, Math.round(Number(profile?.maxDepth) || 1));
    if (maxDepth > 1) {
        return {
            key: 'advance',
            title: `推进第 ${maxDepth} 层`,
            text: '这是当前已解锁的最深楼层，可继续章节进度与掉落。',
            action: 'enter',
            depth: maxDepth,
            label: '前往',
        };
    }
    return {
        key: 'start',
        title: '开始第一层远征',
        text: '进入暮林湖岸，点亮仪式对象、击败守门者并取回回响残片。',
        action: 'enter',
        depth: 1,
        label: '进入',
    };
}

/**
 * S08：本地任务完成统计/漏斗投影。只读 profile/run 的既有计数与凭据，
 * 不新增持久化字段、不上报网络，也不代表线上 APM 健康数据。
 */
export function questFunnel(profile, run) {
    const quest = questOf(profile);
    const receipts = Array.isArray(quest?.receipts) ? quest.receipts : [];
    const firstClears = Array.isArray(quest?.firstClears) ? quest.firstClears : [];
    const pending = Array.isArray(quest?.pending) ? quest.pending : [];
    const targets = run?.quests?.targets || [];
    const sides = targets.filter((target) => target.kind === 'side');
    const main = targets.find((target) => target.kind === 'main') || null;
    const countState = (state) => sides.filter((side) => side.state === state).length;
    const chapterKeys = receipts.filter((key) => typeof key === 'string' && key.startsWith('chapter:'));
    const sideKeys = receipts.filter((key) => typeof key === 'string' && key.startsWith('side:'));
    return {
        firstClears: firstClears.length,
        deepestFirstClear: firstClears.length ? Math.max(...firstClears) : 0,
        chapterClears: chapterKeys.length,
        sideCompletions: sideKeys.length,
        pending: pending.length,
        titles: Array.isArray(quest?.titles) ? quest.titles.length : 0,
        endless: quest?.endless?.unlocked === true,
        runDepth: run?.depth || 0,
        runMode: run?.quests?.mode || '',
        mainState: main?.state || '',
        sidesOffered: sides.length,
        sidesAccepted: countState('accepted'),
        sidesCompleted: countState('completed'),
        sidesFailed: countState('failed'),
        sidesPending: countState('offered') + countState('abandoned'),
        sidesExpired: countState('expired'),
        completionRatio: sides.length ? Math.round((countState('completed') / sides.length) * 100) : 0,
    };
}

/** 死亡页建议：优先处理已确定但未领取的奖励，其次技能点，最后直接回营。 */
export function deathAdvice(profile) {
    const quest = questOf(profile);
    const pending = quest?.pending?.length || 0;
    if (pending > 0) {
        return {
            key: 'claim',
            title: '先领取奖励',
            text: `本次倒下不会带走已获得的奖励；有 ${pending} 项仍待领取。`,
            action: 'claim',
            label: '回营领取',
        };
    }
    if ((profile?.skillPoints || 0) > 0) {
        return {
            key: 'skills',
            title: '分配技能点再出发',
            text: `你还有 ${profile.skillPoints} 点技能点，强化后再回地牢更稳妥。`,
            action: 'skills',
            label: '回营加点',
        };
    }
    return {
        key: 'camp',
        title: '回到营地休整',
        text: '装备、仓库与已解锁深度都会保留；营地不提供免费满血。',
        action: 'camp',
        label: '返回营地',
    };
}
