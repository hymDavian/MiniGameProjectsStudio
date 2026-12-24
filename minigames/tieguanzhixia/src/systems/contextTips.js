// 情境提示（Phase 9，设计 27）：第一次游玩首局的非阻断提示，覆盖分点工事、市场、雇佣兵与施工。
// 规则：
// - 只在战役、首局（world.onboarding）且 6 步教程已完成/跳过后出现；教程进行中不叠加。
// - 不新增存档字段：world.onboarding 开局由现有 tutorialDone 推导；seen 只存在本局 world.contextTips。
// - 一次只提示一条；提示由 UI 在合适位置展示，不拦截操作；点「知道了」、离开触发范围或条件结束时收起。
// - 不触发任何玩法效果（不占点、不下令、不扣资源、不改数值）。
import { pointBuildChoice } from '../config/campaign.js';

export const CONTEXT_TIP_IDS = ['point', 'market', 'mercenary', 'pointBuild'];
export const CONTEXT_TIP_NEAR = 220;

const POINT_ART = {
    tower: 'characters/tgx/buildings/point-tower.webp',
    barracks: 'characters/tgx/buildings/point-barracks.webp',
    barricade: 'characters/tgx/buildings/point-barricade.webp',
};
const NEAR_KINDS = [
    ['mine', 'point'], ['lumberCamp', 'point'], ['pass', 'point'],
    ['market', 'market'], ['mercenaryCamp', 'mercenary'],
];

function tipIdFor(kind) {
    return NEAR_KINDS.find(pair => pair[0] === kind)?.[1] || '';
}

/** 读取/懒建本局提示已读表；旧夹具不创建，不改变旧行为。 */
export function contextTipsOf(world) {
    if (!world || typeof world !== 'object') return { seen: [] };
    if (!world.contextTips || typeof world.contextTips !== 'object') world.contextTips = { seen: [] };
    if (!Array.isArray(world.contextTips.seen)) world.contextTips.seen = [];
    return world.contextTips;
}

export function hasSeenContextTip(world, id) {
    return contextTipsOf(world).seen.indexOf(id) !== -1;
}

export function markContextTipSeen(world, id) {
    if (!id) return;
    const t = contextTipsOf(world);
    if (t.seen.indexOf(id) === -1) t.seen.push(id);
}

/** 本局是否处于“第一次游玩”的新手情境；教程未完成时不显示情境提示，避免和 6 步强引导抢注意力。 */
export function onboardingActive(world) {
    if (!world || world.mode !== 'campaign' || world.onboarding !== true || world.outcome) return false;
    if (!world.tutorial || !world.tutorial.done) return false;
    const hero = world.hero;
    return Boolean(hero && !hero.down);
}

function nearestUnseenPoint(world) {
    const hero = world.hero;
    if (!hero) return null;
    let best = null, bestGap = Infinity;
    for (const item of world.structures || []) {
        if (!item || !item.alive || item.team !== 'player') continue;
        const id = tipIdFor(item.kind);
        if (!id || hasSeenContextTip(world, id)) continue;
        const gap = Math.hypot((item.x || 0) - hero.x, (item.y || 0) - hero.y);
        if (gap <= CONTEXT_TIP_NEAR && gap < bestGap) { best = item; bestGap = gap; }
    }
    return best;
}

function pointBuildProject(world) {
    const projects = world && world.develop && Array.isArray(world.develop.projects) ? world.develop.projects : [];
    return projects.find(item => item && item.kind === 'pointbuild') || null;
}

function tipForPoint(world, item) {
    if (item.kind === 'market') {
        return {
            id: 'market', kind: item.kind, title: '中立市场',
            text: '靠近后点右下「交互」打开操作条，就能用金库或公共金购买补给。',
            images: ['icons/sy-ui-bag.svg'],
        };
    }
    if (item.kind === 'mercenaryCamp') {
        return {
            id: 'mercenary', kind: item.kind, title: '雇佣兵营地',
            text: '靠近后点右下「交互」打开操作条，用金库或公共金雇佣佣兵。',
            images: ['characters/tgx/buildings/barracks.webp'],
        };
    }
    return {
        id: 'point', kind: item.kind, title: '分点工事',
        text: '点右下「交互」打开操作条，右侧三张工事卡选一座；城主攒够资源就会开工。',
        images: [POINT_ART.tower, POINT_ART.barracks, POINT_ART.barricade],
    };
}

/** 当前该展示的情境提示；没有就返回 null。menuOpen 时收起（点位操作条自己已经把按钮摆出来）。 */
export function pickContextTip(world, options = {}) {
    if (!onboardingActive(world) || options.menuOpen) return null;
    const near = nearestUnseenPoint(world);
    if (near) return tipForPoint(world, near);
    const project = pointBuildProject(world);
    if (project && !hasSeenContextTip(world, 'pointBuild')) {
        const choice = pointBuildChoice(project.choice);
        return {
            id: 'pointBuild', kind: 'pointBuild', title: '工事施工中',
            text: '工事施工中，建成后才生效；施工/建成期间不能改选，进度看工事卡。',
            images: [POINT_ART[project.choice] || POINT_ART.tower],
            choice: choice ? choice.id : project.choice || '',
        };
    }
    return null;
}

/** 已显示的提示是否仍成立：离开点位/打开点位条/施工结束就自动收起，不留下过期提示。 */
export function contextTipStillValid(world, tip, options = {}) {
    if (!tip || !onboardingActive(world) || options.menuOpen) return false;
    if (tip.id === 'pointBuild') return Boolean(pointBuildProject(world));
    const hero = world.hero;
    if (!hero) return false;
    return (world.structures || []).some(item => item && item.alive && item.team === 'player' && item.kind === tip.kind
        && Math.hypot((item.x || 0) - hero.x, (item.y || 0) - hero.y) <= CONTEXT_TIP_NEAR);
}

/** 供 UI/测试核对的工事图路径（与 POINT_BUILD_RULES 的三种选择一一对应）。 */
export const CONTEXT_TIP_POINT_ART = Object.freeze(POINT_ART);
