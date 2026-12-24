// 激励广告位规则与限额：广告位、奖励内容、每局/每日次数与冷却都在这里定义，界面按这张表渲染与判断。
// 只发局内资源与免费成长材料；付费货币（宝石/招募券）不由广告发放，避免客户端伪造领取。
import { loadJson, saveJson, getSaveStatus } from '../core/save.js';
import { recordSupplementIncome } from './workerEconomy.js';
import { saveProgress } from './progress.js';
import { resetHeroAtSpawn } from './heroCombat.js';

const QUOTA_KEY = 'campaignAdQuota';
/** 每日所有广告位合计最多发放的次数，防止靠反复重开一局刷广告奖励。 */
export const AD_DAILY_LIMIT = 12;

/** 四个广告位：战场三个 + 大厅一个。runLimit=每局次数，daily=每日次数（0 表示只受每日总上限约束）。 */
export const AD_PLACEMENTS = {
    supply: { id: 'supply', label: '战场补给', reward: '金币+80、木材+40、石料+20、口粮+15', runLimit: 3, cooldownSeconds: 60, daily: 0 },
    revive: { id: 'revive', label: '王城满血复活', reward: '英雄在王城满血复活', runLimit: 2, cooldownSeconds: 0, daily: 0 },
    research: { id: 'research', label: '工程加速', reward: '当前在建工程减少30秒', runLimit: 3, cooldownSeconds: 30, daily: 0 },
    material: { id: 'material', label: '强化材料补给', reward: '强化材料+3', runLimit: 0, cooldownSeconds: 0, daily: 3 },
};

export const SUPPLY_REWARD = { gold: 80, wood: 40, stone: 20, food: 15 };
export const MATERIAL_REWARD = 3;

function dayKey(now) {
    const d = new Date(now);
    const pad = n => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/** 读取当日限额记录；跨天自动归零。只记次数，不记付费资产。 */
export function loadQuota(now) {
    const today = dayKey(now || Date.now());
    const raw = loadJson(QUOTA_KEY, null);
    const quota = { day: today, total: 0, byPlacement: {} };
    if (!raw || typeof raw !== 'object' || raw.day !== today) return quota;
    quota.total = Math.max(0, Math.min(999, Math.floor(Number(raw.total) || 0)));
    const source = raw.byPlacement && typeof raw.byPlacement === 'object' ? raw.byPlacement : {};
    Object.keys(AD_PLACEMENTS).forEach(id => {
        const n = Math.floor(Number(source[id]) || 0);
        if (n > 0) quota.byPlacement[id] = Math.min(999, n);
    });
    return quota;
}

export function saveQuota(quota) {
    return saveJson(QUOTA_KEY, { day: quota.day, total: quota.total, byPlacement: quota.byPlacement });
}

/** 跨天时把当天计数清零，避免昨天的次数占用今天的额度。 */
export function refreshQuota(quota, now) {
    const today = dayKey(now || Date.now());
    if (!quota || typeof quota !== 'object') return loadQuota(now);
    if (!quota.byPlacement) quota.byPlacement = {};
    if (quota.day === today) return quota;
    quota.day = today; quota.total = 0; quota.byPlacement = {};
    saveQuota(quota);
    return quota;
}

function runState(world) {
    if (!world) return { counts: {}, lastAt: {} };
    if (!world.adRun || typeof world.adRun !== 'object') world.adRun = { counts: {}, lastAt: {} };
    if (!world.adRun.counts) world.adRun.counts = {};
    if (!world.adRun.lastAt) world.adRun.lastAt = {};
    return world.adRun;
}

/** 这个广告位还剩几次：同时受每日总上限、点位每日次数与每局次数约束。 */
export function placementLeft(placementId, world, quota) {
    const spec = AD_PLACEMENTS[placementId];
    if (!spec || !quota) return 0;
    let left = AD_DAILY_LIMIT - (quota.total || 0);
    if (spec.daily > 0) left = Math.min(left, spec.daily - (quota.byPlacement[placementId] || 0));
    if (spec.runLimit > 0) left = Math.min(left, spec.runLimit - ((world ? runState(world).counts[placementId] : 0) || 0));
    return Math.max(0, left);
}

export function dailyLeft(quota) {
    return Math.max(0, AD_DAILY_LIMIT - ((quota && quota.total) || 0));
}

/** 返回不能播放广告的原因；空字符串表示当前可以播。界面禁用与发奖前校验共用这一份判断。 */
export function adBlockReason(placementId, world, quota, now) {
    const spec = AD_PLACEMENTS[placementId];
    if (!spec) return '没有这个广告位。';
    if (!quota) return '广告限额尚未准备就绪，稍后再试。';
    const at = now || Date.now();
    if (spec.runLimit > 0) {
        if (!world || world.mode !== 'campaign' || world.outcome) return '当前不在进行中的战役里，不播放广告。';
    }
    if (placementId === 'supply' && !world.resources) return '本局资源尚未就绪，不播放广告。';
    if (placementId === 'revive' && (!world.hero || !world.hero.down)) return '英雄没有倒地，不需要广告复活。';
    if (placementId === 'research' && !(((world.develop && world.develop.projects) || []).length)) return '没有在建工程，不播放广告。';
    const run = spec.runLimit > 0 ? runState(world) : null;
    if (run && (run.counts[placementId] || 0) >= spec.runLimit) return '本局这个广告位的次数已用完（每局 ' + spec.runLimit + ' 次）。';
    const last = run ? (run.lastAt[placementId] || 0) : 0;
    if (spec.cooldownSeconds > 0 && last && at - last < spec.cooldownSeconds * 1000) {
        return '广告冷却中，还需 ' + Math.ceil((spec.cooldownSeconds * 1000 - (at - last)) / 1000) + ' 秒。';
    }
    if ((quota.total || 0) >= AD_DAILY_LIMIT) return '今天的广告奖励次数已用完（每日 ' + AD_DAILY_LIMIT + ' 次），明天再来；不影响正常游玩。';
    if (spec.daily > 0 && (quota.byPlacement[placementId] || 0) >= spec.daily) return '这个广告位今天的次数已用完（每日 ' + spec.daily + ' 次），明天再来。';
    return '';
}

function pushLog(world, text) {
    if (!world) return;
    if (!Array.isArray(world.log)) world.log = [];
    world.log.push({ t: Math.max(0, Math.round(world.elapsed || 0)), kind: 'ad', text });
    if (world.log.length > 60) world.log.shift();
}

/**
 * 只有广告真的完整观看（status=4）后由界面调用一次：先按同一份规则复核，再发奖励并记账。
 * 取消、关闭、跳过、失败和超时都不会走到这里，因此不发奖也不扣任何资源。
 */
export function commitAdReward(placementId, options) {
    const spec = AD_PLACEMENTS[placementId];
    const settings = options || {};
    const world = settings.world || null;
    const progress = settings.progress || null;
    const quota = settings.quota;
    const now = settings.now || Date.now();
    if (!spec || !quota) return { ok: false, message: '广告奖励尚未准备就绪，没有发放奖励。' };
    refreshQuota(quota, now);
    const blocked = adBlockReason(placementId, world, quota, now);
    if (blocked) return { ok: false, message: blocked };
    let message = '';
    if (placementId === 'supply') {
        ['gold', 'wood', 'stone', 'food'].forEach(kind => {
            world.resources[kind] = (Number(world.resources[kind]) || 0) + SUPPLY_REWARD[kind];
        });
        recordSupplementIncome(world, 'ad-supply', SUPPLY_REWARD);
        pushLog(world, '广告补给入库：金币+80、木材+40、石料+20、口粮+15。');
        world.feedback = '广告补给已入库：金币+80、木材+40、石料+20、口粮+15。';
        message = '广告完成，战场补给已入库：金币+80、木材+40、石料+20、口粮+15。';
    } else if (placementId === 'revive') {
        const hero = world.hero;
        // 广告复活与自然复活共用 heroCombat.resetHeroAtSpawn 的唯一重置口径：
        // 清 DoT/减速/治疗减免/姿态/连射/攻击/地面区并回满气血，而不是只改位置与 down。
        // 旧夹具可能没有 combatConfig.heroHealth；退回当前 maxHealth，保证不把英雄血量写成 0/NaN。
        const config = world.combatConfig && Number.isFinite(Number(world.combatConfig.heroHealth))
            ? world.combatConfig
            : { heroHealth: Math.max(1, Number(hero.maxHealth) || 0) };
        resetHeroAtSpawn(world, config);
        if (world.combat) world.combat.revives = (world.combat.revives || 0) + 1;
        pushLog(world, '广告复活：英雄在王城满血复活。');
        world.feedback = '广告复活：英雄已在王城满血复活。';
        message = '广告完成，英雄已在王城满血复活。';
    } else if (placementId === 'research') {
        const projects = (world.develop && world.develop.projects) || [];
        const project = projects.find(item => item.id === settings.projectId) || projects.find(item => item.kind === 'tech') || projects[0];
        if (!project) return { ok: false, message: '原工程已结束，没有可加速的项目，没有发放奖励。' };
        project.remaining = Math.max(0, project.remaining - 30);
        pushLog(world, '广告加速：当前工程减少30秒工期。');
        world.feedback = '广告加速：当前工程减少30秒。';
        message = '广告完成，当前工程减少30秒，正常循环继续处理完工。';
    } else if (placementId === 'material') {
        if (!progress || !progress.meta) return { ok: false, message: '成长记录尚未就绪，没有发放奖励。' };
        progress.meta.materials = Math.max(0, Math.floor(Number(progress.meta.materials) || 0)) + MATERIAL_REWARD;
        saveProgress(progress);
        if (world && world.metaSnapshot) world.metaSnapshot.materials = progress.meta.materials;
        message = '广告完成，强化材料+3，已写入永久成长。';
    }
    quota.total = (quota.total || 0) + 1;
    quota.byPlacement[placementId] = (quota.byPlacement[placementId] || 0) + 1;
    const saved = saveQuota(quota);
    if (spec.runLimit > 0 && world) {
        const run = runState(world);
        run.counts[placementId] = (run.counts[placementId] || 0) + 1;
        run.lastAt[placementId] = now;
    }
    if (!saved || !getSaveStatus().ok) message += ' 本次奖励已在本次游戏中生效，但本地保存暂时失败，请释放存储空间后重试保存。';
    return { ok: true, message };
}
