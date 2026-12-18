/**
 * 暗黑回响 · 技能分支装配读取层
 *
 * 每个技能在 classes.js 内挂 branches：original 为原路线，新分支为 B 路线。
 * 档案级选择落在 profile.skillBranches[skillId]；进入战斗层时快照到 run.skillBranches。
 * 战斗内只读取快照，不允许回写；未知 branchId / 旧档缺字段统一兜底 original。
 *
 * 本模块只做结构归一与读取，不承载具体机制结算（见 M2–M5 各职业落地）。
 */

import { getClass } from './data/classes.js';

export const DEFAULT_BRANCH_ID = 'original';

const AIMABLE_TYPES = ['projectile', 'beam', 'ground', 'blink', 'charge'];

/** 技能是否存在可选分支（除默认 original 外还有至少一条 B 路线）。 */
export function skillHasBranches(skill) {
    if (!skill || !Array.isArray(skill.branches) || skill.branches.length === 0) return false;
    return skill.branches.some((b) => b && b.id && b.id !== DEFAULT_BRANCH_ID);
}

/** 技能下全部分支定义；无 branches 时用技能本体兜底成 original 单分支。 */
export function skillBranches(skill) {
    if (!skill) return [];
    if (Array.isArray(skill.branches) && skill.branches.length) return skill.branches;
    return [{
        id: DEFAULT_BRANCH_ID,
        name: skill.name || '',
        type: skill.type || 'projectile',
        element: skill.element || 'physical',
        icon: skill.icon || '?',
        desc: skill.desc || '',
    }];
}

/** 按 branchId 取分支定义；非法/缺失回退 original。 */
export function getBranchDef(skill, branchId) {
    const branches = skillBranches(skill);
    const fallback = branches.find((b) => b.id === DEFAULT_BRANCH_ID) || branches[0];
    if (!branchId) return fallback;
    return branches.find((b) => b.id === branchId) || fallback;
}

/**
 * 读取某技能当前装配的分支 id。
 * 优先 run 快照（战斗内锁定），其次 profile 档案（营地装配），缺省 original。
 */
export function resolveBranchId(profile, run, skillId) {
    // 未学习（基础等级 0）的技能不装配任何分支：未投点时 B 路线被动与特效必须保持关闭。
    if (!((Number(profile?.skills?.[skillId]) || 0) > 0)) return DEFAULT_BRANCH_ID;
    const fromRun = run && run.skillBranches ? run.skillBranches[skillId] : undefined;
    if (fromRun) return fromRun;
    const fromProfile = profile && profile.skillBranches ? profile.skillBranches[skillId] : undefined;
    return fromProfile || DEFAULT_BRANCH_ID;
}

/** 某技能在当前分支下是否需要拖拽瞄准（分支可把近身技能变成地面落点技能）。 */
export function skillAimable(skill, branchId) {
    if (!skill) return false;
    const def = getBranchDef(skill, branchId);
    return AIMABLE_TYPES.indexOf(def?.type || skill.type) >= 0;
}

/** 读取当前分支定义（合一兜底）。 */
export function resolveBranch(profile, run, skillId) {
    const cls = getClass(profile?.classId);
    const skill = cls?.skills.find((s) => s.id === skillId) || null;
    if (!skill) return null;
    return getBranchDef(skill, resolveBranchId(profile, run, skillId));
}

/**
 * 营地装配分支：只允许在非战斗层（profile 档案）写入。
 * 非法 branchId / 技能不存在 / 重复选择都不产生改动。
 */
export function setProfileBranch(profile, skillId, branchId) {
    if (!profile) return { ok: false, reason: 'no_profile' };
    const cls = getClass(profile.classId);
    const skill = cls?.skills.find((s) => s.id === skillId);
    if (!skill) return { ok: false, reason: 'unknown_skill' };
    const def = getBranchDef(skill, branchId);
    if (!profile.skillBranches || typeof profile.skillBranches !== 'object') profile.skillBranches = {};
    const prev = profile.skillBranches[skillId] || DEFAULT_BRANCH_ID;
    profile.skillBranches[skillId] = def.id;
    return { ok: true, skillId, branchId: def.id, prev };
}

/** 进入远征/地牢时把档案分支快照到 run；战斗内所有技能读取快照。 */
export function snapshotBranchesToRun(profile, run) {
    if (!run) return;
    const snapshot = {};
    const cls = getClass(profile?.classId);
    for (const skill of cls?.skills || []) {
        snapshot[skill.id] = profile?.skillBranches?.[skill.id] || DEFAULT_BRANCH_ID;
    }
    run.skillBranches = snapshot;
}

/** 旧档/非法字段清洗：未知 branchId 回退 original；返回归一后的档案分支表。 */
export function sanitizeSkillBranches(raw, classId) {
    const out = {};
    const cls = getClass(classId);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const skill of cls?.skills || []) {
        const value = raw[skill.id];
        if (typeof value !== 'string') continue;
        const def = getBranchDef(skill, value);
        if (def && def.id !== DEFAULT_BRANCH_ID) out[skill.id] = def.id;
    }
    return out;
}
