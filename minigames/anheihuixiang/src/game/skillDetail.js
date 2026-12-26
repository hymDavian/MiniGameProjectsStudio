/**
 * 暗黑回响 · 技能数值明细
 *
 * 把 classes.js 的技能参数、TUNING 的倍率与派生属性，翻译成玩家可读的
 * 「当前等级实际数值 + 加成倍率」。与 world.js 的结算公式保持一致：
 *   物理伤害 = 武器区间×weaponScale + base + rank×perRank + level×levelScale
 *   元素伤害 = base + rank×perRank + level×levelScale + 对应元素加成 + 技能等级加成×5
 *
 * 本模块只做只读计算，不改任何状态；面板缺字段时安全降级，不影响技能正常使用。
 */
import { TUNING } from '../config/tuning.js';

const P = TUNING.passive;
const S = TUNING.status;
const ELEM_NAME = {
    physical: '物理', fire: '火焰', cold: '冰冷', light: '闪电',
    poison: '毒素', magic: '魔法', holy: '圣光', nature: '自然',
};
const PERCENT_STAT_KEYS = new Set([
    'attackSpeed', 'castSpeed', 'moveSpeed', 'damagePercent', 'critChance', 'critDamage',
    'defensePercent', 'blockChance', 'allRes', 'fireRes', 'coldRes', 'lightRes', 'poisonRes',
    'lifesteal', 'elemPen', 'summonPower', 'reduceDamage', 'damageVsUndead',
]);

function num(v, digits = 0) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : n.toFixed(digits).replace(/\.0+$/, '');
}

function pct(v, digits = 0) {
    return `${num((Number(v) || 0) * 100, digits)}%`;
}

function sec(ms) {
    return `${num((Number(ms) || 0) / 1000, 2)} 秒`;
}

/** 一行明细：{ label, value }，term 为术语标签，value 为具体数值。 */
function row(label, value) {
    return { label, value };
}

/**
 * 计算技能在某一等级下的单次伤害描述。
 * 返回 null 表示该技能无直接伤害（纯控制/召唤/位移）。
 */
function damageRow(skill, rank, stats, level) {
    const base = Number(skill.base) || 0;
    const perRank = Number(skill.perRank) || 0;
    const levelScale = Number(skill.levelScale) || 0;
    const weaponScale = Number(skill.weaponScale) || 0;
    const lv = Math.max(1, Number(level) || 1);
    const element = skill.element || 'physical';

    if (base === 0 && perRank === 0 && levelScale === 0 && weaponScale === 0) return null;

    const fixed = base + rank * perRank + lv * levelScale;
    if (element === 'physical' && weaponScale > 0) {
        const wMin = Math.max(1, Number(stats?.weaponMin) || 1);
        const wMax = Math.max(1, Number(stats?.weaponMax) || 1);
        const lo = Math.max(1, Math.round(wMin * weaponScale + fixed));
        const hi = Math.max(1, Math.round(wMax * weaponScale + fixed));
        const parts = [];
        parts.push(row(`${ELEM_NAME[element]}伤害`, `${lo} – ${hi}`));
        parts.push(row('武器倍率', `${num(weaponScale, 2)}×`));
        parts.push(row('技能基础', num(base)));
        parts.push(row('每级成长', `+${num(perRank)}`));
        if (levelScale) parts.push(row('等级加成', `+${num(levelScale, 2)}/级`));
        return parts;
    }

    const elemBonus = Number(stats?.[`${element}Damage`]) || 0;
    const skillBonus = Number(stats?.skillBonus) || 0;
    const amount = Math.max(1, Math.round(fixed + elemBonus + skillBonus * 5));
    const parts = [];
    parts.push(row(`${ELEM_NAME[element]}伤害`, num(amount)));
    parts.push(row('技能基础', num(base)));
    parts.push(row('每级成长', `+${num(perRank)}`));
    if (levelScale) parts.push(row('等级加成', `+${num(levelScale, 2)}/级`));
    if (elemBonus) parts.push(row('元素加成', `+${num(elemBonus)}`));
    if (skillBonus) parts.push(row('技能等级', `+${num(skillBonus)}（+${num(skillBonus * 5)} 伤害）`));
    return parts;
}

/** buff.mods 的属性名转成人话 + 数值。 */
function modRow(mod) {
    const key = mod.stat;
    const value = Number(mod.value) || 0;
    const name = {
        attackSpeed: '攻击速度', castSpeed: '施法速度', moveSpeed: '移动速度',
        damagePercent: '伤害', defensePercent: '防御', blockChance: '格挡几率',
        critChance: '暴击几率', critDamage: '暴击伤害', allRes: '全元素抗性',
        lifePercent: '生命上限', manaPercent: '法力上限', lifesteal: '命中回血',
    }[key] || key;
    const suffix = PERCENT_STAT_KEYS.has(key) ? '%' : '';
    return row(name, `${value > 0 ? '+' : ''}${num(value)}${suffix}`);
}

/** 通用「冷却 / 耗蓝 / 射程」等元信息。 */
function metaRows(skill, rank) {
    const out = [];
    out.push(row('当前等级', `${rank} / ${num(skill.maxRank || 10)}`));
    if (skill.mana) out.push(row('法力消耗', num(skill.mana)));
    if (skill.cooldown) out.push(row('冷却', sec(skill.cooldown)));
    if (skill.range) out.push(row('射程', num(skill.range)));
    if (skill.radius && skill.type !== 'nova') out.push(row('作用半径', num(skill.radius)));
    return out;
}

/**
 * 生成某技能 / 某装配分支的完整数值明细。
 * @param {object} skill classes.js 中的技能本体（含 base/perRank 等）
 * @param {object} branch 当前装配的分支定义（original 或 B 路线）
 * @param {number} rank 有效技能等级（含装备加成）
 * @param {object} stats deriveStats 派生属性（含等级/武器区间/元素加成）
 * @returns {Array<{label:string,value:string}>}
 */
export function describeSkillDetail(skill, branch, rank, stats, level) {
    if (!skill) return [];
    const r = Math.max(0, Number(rank) || 0);
    const branchId = (branch && branch.id) || 'original';
    const out = metaRows(skill, r);
    const dmg = damageRow(skill, r, stats || {}, level);
    if (dmg) out.push(...dmg);

    // ---------- 原路线：读技能本体的控制 / 持续 / 召唤 / buff 字段 ----------
    if (skill.buff && skill.buff.mods) {
        out.push(row('持续时间', sec(skill.buff.duration)));
        for (const m of skill.buff.mods) out.push(modRow(m));
    }
    if (skill.splash) out.push(row('爆炸半径', num(skill.splash)));
    if (skill.pierce) out.push(row('穿透目标', `${num(skill.pierce)} 个`));
    if (skill.chains) out.push(row('弹跳次数', `${num(skill.chains)} 次`));
    if (skill.chainRange) out.push(row('弹跳范围', num(skill.chainRange)));
    if (skill.undeadMultiplier) out.push(row('对亡灵伤害', `${num(skill.undeadMultiplier, 2)}×`));
    if (skill.slow) out.push(row('减速', pct(skill.slow)));
    if (skill.slowDuration) out.push(row('减速持续', sec(skill.slowDuration)));
    if (skill.stun) out.push(row('眩晕', sec(skill.stun)));
    if (skill.root) out.push(row('定身', sec(skill.root)));
    if (skill.dot) out.push(row('持续伤害', `${num(skill.dot)}/秒 · ${sec(skill.dotDuration)}`));
    if (skill.weaken) out.push(row('削弱伤害', pct(skill.weaken)));
    if (skill.weakenDuration) out.push(row('削弱持续', sec(skill.weakenDuration)));
    if (skill.duration) out.push(row('持续', sec(skill.duration)));
    if (skill.tick) out.push(row('结算间隔', sec(skill.tick)));
    if (skill.count) out.push(row('召唤数量', `${num(skill.count)} 只`));
    if (skill.distance) out.push(row('位移距离', num(skill.distance)));
    if (skill.speed && skill.type === 'projectile') out.push(row('飞行速度', num(skill.speed)));
    if (skill.type === 'nova' && skill.radius) out.push(row('爆发半径', num(skill.radius)));
    if (skill.type === 'aura' && skill.holyFire) {
        const hf = skill.holyFire;
        out.push(row('圣火脉冲', sec(hf.tick)));
        out.push(row('圣火伤害', `${num(hf.base)} + ${num(hf.perRank)}/级 + ${num(hf.levelScale, 2)}×角色等级`));
        out.push(row('圣火半径', `${num(hf.radius)}（随等级至普攻 ${num(hf.maxBasicRangeMultiplier)}×）`));
    }

    // ---------- 分支路线：按分支 id 追加专属倍率（与 TUNING / world.js 对齐） ----------
    switch (branchId) {
        case 'inferno':
            out.push(row('锥形半角', `${num(P.infernoConeHalfDeg)}°`));
            out.push(row('射程', `${num(P.infernoRangeBase)} + ${num(P.infernoRangePerRank)}/级`));
            out.push(row('伤害间隔', sec(P.infernoTickMs)));
            out.push(row('减速', pct(P.infernoSlowAmount)));
            out.push(row('每秒耗蓝', `${pct(P.infernoManaPerSecRatio)} 最大法力`));
            out.push(row('单次上限', sec(P.infernoMaxChannelMs)));
            out.push(row('结束冷却', sec(P.infernoPostChannelCdMs)));
            break;
        case 'orb_flash':
            out.push(row('飞行速度', `${num(P.orbFlashSpeedMultiplier, 1)}× 基础移速`));
            out.push(row('每层伤害', `+${num(P.orbFlashDamagePerStack)}`));
            out.push(row('伤害间隔', sec(P.orbFlashTickMs)));
            out.push(row('叠层间隔', sec(P.orbFlashStackEveryMs)));
            out.push(row('每秒耗蓝', `${pct(P.orbFlashManaPerSecRatio)} 最大法力`));
            out.push(row('单次上限', sec(P.orbFlashMaxChannelMs)));
            out.push(row('结束冷却', sec(P.orbFlashPostChannelCdMs)));
            break;
        case 'double_edge':
            out.push(row('附加伤害', `+${pct(P.doubleEdgeLifeRatio, 1)} 最大生命（物理）`));
            out.push(row('每次挥击自损', `${pct(P.doubleEdgeSelfLossRatio, 1)} 最大生命（只扣一次，不致死）`));
            out.push(row('伤害加成', `+${num(18 + r * 2)}%`));
            break;
        case 'battle_axe_split':
            out.push(row('分裂伤害', `${pct(P.axeSplitDamageMult)} 主目标伤害`));
            out.push(row('分裂扇角', `${num(P.axeSplitArcDeg)}°（朝普攻方向）`));
            out.push(row('分裂范围', `普攻距离 + ${num(P.axeSplitRadius)}（+${num(P.axeSplitRadiusPerRank)}/级）`));
            break;
        case 'damage_convert':
            out.push(row('最终伤害', `${num(P.damageConvertMult, 2)}×`));
            out.push(row('开启耗蓝', '15'));
            out.push(row('每次普攻命中耗蓝', `${pct(P.damageConvertManaPerHitRatio)} 最大法力（蓝尽自动关闭）`));
            out.push(row('代价', '防御归零'));
            break;
        case 'weapon_mastery': {
            const gain = Math.min(P.weaponMasteryAttackCap, P.weaponMasteryAttackBase + r * P.weaponMasteryAttackPerRank);
            out.push(row('武器攻击收益', `+${num(gain, 1)}%（上限 ${num(P.weaponMasteryAttackCap)}%）`));
            out.push(row('暴击二次判定', `${num(P.weaponMasterySecondChance, 10)}% 通过则全额吸血、暴伤翻倍`));
            break;
        }
        case 'blessed_blade':
            out.push(row('普攻结算', `两次 × ${pct(P.blessedBladeStrikeDamageMult)} 武器伤害`));
            out.push(row('每次命中耗蓝', `${pct(P.blessedBladeManaPerHitRatio)} 最大法力`));
            break;
        case 'flame_core':
            out.push(row('伤害加成', `+${pct(Number(branch?.damageMult) - 1)}`));
            out.push(row('爆炸半径', `+${pct(Number(branch?.radiusMult) - 1)}`));
            break;
        case 'holy_judge':
            out.push(row('圣光残焰', `${num(S.holyJudge.dpsBase + r * S.holyJudge.dpsPerRank)}/秒 · ${sec(S.holyJudge.durationMs)}`));
            break;
        case 'blood_bargain': {
            const crit = 14 + r * 2;
            out.push(row('暴击转化', `一半暴击 → 吸血（暴击 ${Math.round(crit / 2)}，吸血 ${Math.round(crit / 2)}）`));
            out.push(row('伤害加成', `+${num(22 + r * 2)}%`));
            break;
        }
        case 'wolf_pack':
            out.push(row('生命继承', `+${pct(P.druidWolfPackLifeRatio)}`));
            out.push(row('伤害继承', `+${pct(P.druidWolfPackDamageRatio)}`));
            out.push(row('召唤数量', '不变'));
            break;
        case 'summon_bear':
            out.push(row('回撤阈值', `生命 ${pct(P.druidBearFleeRatio)}`));
            out.push(row('护卫半径', num(P.druidBearGuardRadius)));
            out.push(row('脱战回复', `${pct(P.druidBearRegenRatio)}/秒（脱战 ${sec(P.druidBearRegenDelayMs)} 后）`));
            out.push(row('阵亡冷却', sec(P.druidBearDeathCd)));
            out.push(row('召唤物移速', `${num(P.druidAllySpeedMult, 2)}×`));
            break;
        case 'feral_rage':
            out.push(row('攻速加成', '自身与召唤物大幅提升'));
            break;
        case 'blizzard':
            out.push(row('施法距离', num(branch?.range || 285)));
            out.push(row('作用半径', num(skill.radius || 165)));
            out.push(row('累计冻结', '3 波后冻结'));
            break;
        case 'werewolf_form':
            out.push(row('撕裂伤口', '攻击附加持续伤害'));
            break;
        default:
            break;
    }

    // 控制时长对 Boss/精英的折算，统一在末尾提示一次。
    if (skill.stun || skill.root) {
        out.push(row('首领/精英控制', `×${num(S.bossControlFactor, 2)} / ×${num(S.eliteControlFactor, 2)}`));
    }
    return out;
}

/** 把明细拼成技能栏 tooltip 用的纯文本（多行）。 */
export function describeSkillText(skill, branch, rank, stats, level) {
    return describeSkillDetail(skill, branch, rank, stats, level)
        .map((r) => `${r.label} ${r.value}`)
        .join(' · ');
}
