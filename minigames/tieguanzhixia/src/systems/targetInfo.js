// 目标信息卡（15 号规划 §9.1）：画布点选敌方建筑/野怪/英雄，弹血量、攻防类型、克制提示与掉落，
// 并给「进攻 / 集火 / 绕开」三个真实生效的战术标记。只读世界 + 改局内标记字段，不写存档。

import { attackTypeOf, armorTypeOf, counterHint, ATTACK_TYPE_NAMES, ARMOR_TYPE_NAMES, roleLabel, formationLabel, behaviorLabel, isUltimateUnlocked, ultimateUnlockLevel, isUltimateCharged, ultimateCharge, ULTIMATE_CHARGE_MAX, unitUpgradeTier } from '../config/shared/combat.js';
import { campaignEnemyVisible, campaignTargetVisible, setCampaignCommand } from './campaignOrders.js';

const RESOURCE_LABELS = { gold: '金', wood: '木', stone: '石', food: '粮' };
const STRUCTURE_NAMES = {
    keep: '王城', mine: '银脉矿点', homeMine: '银脉矿点', outpost: '敌军前哨', nest: '敌方主寨',
    lumberCamp: '河湾林场', pass: '商路关隘', market: '中立商店', mercenaryCamp: '雇佣兵营地',
    spring: '生命之泉', farm: '农庄', tower: '箭塔',
};

function dropsText(drops) {
    if (!drops || typeof drops !== 'object') return '无掉落';
    const parts = Object.keys(drops).filter(key => Number(drops[key]) > 0).map(key => (RESOURCE_LABELS[key] || key) + ' ' + Math.round(drops[key]));
    return parts.length ? parts.join(' · ') : '无掉落';
}

/** 由世界对象生成信息卡数据（名字、血量、攻防类型、克制提示、掉落）。 */
export function buildTargetInfo(world, target) {
    if (!world || !target) return null;
    const hero = world.hero;
    const heroAtk = attackTypeOf(hero);
    const armor = armorTypeOf(target);
    const atk = attackTypeOf(target);
    const isHero = target === hero;
    const isStructure = target.hp !== undefined && target.health === undefined;
    const hp = isStructure ? Number(target.hp) || 0 : Number(target.health !== undefined ? target.health : target.hp) || 0;
    const maxHp = isStructure ? Number(target.maxHp) || hp : Number(target.maxHealth !== undefined ? target.maxHealth : target.maxHp) || hp;
    const side = isHero || target.team === 'player' ? 'player' : target.neutral || target.faction === 'neutral' ? 'neutral' : 'enemy';
    // 全队进阶阶位：仅己方普通兵种（非英雄/非建筑/非工人）读 develop.unitUpgrade；随机战无 develop 返回 0。
    // 己方归属以 allies 成员关系为准（友军单位不一定带 team 字段）。
    const isAllyUnit = !isHero && Array.isArray(world.allies) && world.allies.includes(target);
    const upgrade = (isAllyUnit && target.kind !== 'worker') ? unitUpgradeTier(world) : { index: 0, label: '' };
    const name = target.name || target.kindName || STRUCTURE_NAMES[target.kind] || target.kind || '目标';
    const brief = isStructure
        ? (side === 'enemy' ? '敌方建筑，拆掉可削弱敌方推进' : side === 'player' ? '己方建筑' : '中立建筑')
        : side === 'player' ? (isHero ? '当前出战英雄' : '己方单位')
            : (target.desc || (side === 'neutral' ? (target.boss ? '野怪首领' : target.elite ? '精英野怪' : '野怪单位') : '敌方单位'));
    return {
        id: target.id || (isStructure ? 'structure:' + target.kind : ''),
        kind: target.kind || (isHero ? 'hero' : 'unit'),
        name,
        side,
        structure: isStructure,
        hp: Math.max(0, Math.round(hp)),
        maxHp: Math.max(1, Math.round(maxHp)),
        attackType: atk,
        armorType: armor,
        attackTypeName: ATTACK_TYPE_NAMES[atk] || atk,
        armorTypeName: ARMOR_TYPE_NAMES[armor] || armor,
        role: target.unitRole || target.role || '',
        roleLabel: roleLabel(target),
        formationLabel: formationLabel(target),
        behaviorLabel: behaviorLabel(target),
        upgradeTier: upgrade.index,
        upgradeTierLabel: upgrade.label,
        // 大招（skill3）标识：只有出战英雄的战斗状态带 skill3；其余目标回退空串，由 UI 统一隐藏。
        skill3Name: (target.skill3 && target.skill3.name) || '',
        skill3Kind: (target.skill3 && target.skill3.kind) || '',
        ultimateLabel: target.skill3 ? '大招' : '',
        skill3Locked: target.skill3 ? !isUltimateUnlocked(world, target) : false,
        skill3UnlockLevel: target.skill3 ? ultimateUnlockLevel(target) : 0,
        ultimateCharge: target.skill3 ? ultimateCharge(world) : 0,
        ultimateCharged: target.skill3 ? isUltimateCharged(world) : false,
        ultimateChargeMax: target.skill3 ? ULTIMATE_CHARGE_MAX : 0,
        skill3Tier: target.skill3 ? Math.max(1, Number(world.combatConfig && world.combatConfig.skill3Tier) || 1) : 0,
        skill3TierLabel: (target.skill3 && (Number(world.combatConfig && world.combatConfig.skill3Tier) || 1) > 1)
            ? '大招 Lv.' + (Math.max(1, Number(world.combatConfig.skill3Tier) || 1)) : '',
        counter: counterHint(heroAtk, armor),
        drops: isStructure ? '拆毁得战果' : (side === 'neutral' ? dropsText(target.drops) : dropsText(target.drops)),
        brief,
        x: target.x,
        y: target.y,
        radius: target.radius || 24,
    };
}

/** 按世界坐标点选可见目标：优先精确命中，其次取半径内最近者。 */
export function inspectTargetAt(world, x, y, { radius = 56 } = {}) {
    if (!world || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const candidates = [];
    for (const structure of world.structures || []) {
        if (!structure.alive) continue;
        if (structure.kind === 'market' || structure.kind === 'mercenaryCamp' || structure.kind === 'spring') continue;
        if (structure.team !== 'enemy' && structure.team !== 'player') continue;
        if (!campaignTargetVisible(world, structure)) continue;
        candidates.push(structure);
    }
    for (const enemy of world.enemies || []) {
        if (!enemy.alive || !campaignEnemyVisible(world, enemy)) continue;
        candidates.push(enemy);
    }
    if (world.hero && !world.hero.down && world.hero.health > 0) candidates.push(world.hero);

    let best = null;
    let bestScore = Infinity;
    for (const target of candidates) {
        const d = Math.hypot((target.x || 0) - x, (target.y || 0) - y);
        const hit = Math.max(18, Number(target.radius) || 24) + radius;
        if (d > hit) continue;
        // 结构体积大，以中心距离减去半径作为排序分；小单位优先于大建筑的边缘误点。
        const score = Math.max(0, d - Math.max(0, Number(target.radius) || 24));
        if (score < bestScore) { bestScore = score; best = target; }
    }
    return best ? buildTargetInfo(world, best) : null;
}

/** 按信息卡 id 找回当前世界对象，供 HUD 每帧刷新真实血量。 */
export function resolveTargetById(world, id) {
    if (!world || !id) return null;
    if (world.hero && (id === world.hero.id || id === 'hero')) return world.hero;
    return (world.enemies || []).find(enemy => enemy.id === id)
        || (world.structures || []).find(item => item.alive && ('structure:' + item.kind === id || item.id === id))
        || null;
}

/** 展示/关闭目标卡：把当前卡片数据挂到 world.targetInfo 供 HUD 渲染。 */
export function showTargetInfo(world, info) {
    if (!world) return null;
    if (!info) { world.targetInfo = null; return null; }
    const mark = info.side === 'player' ? '' : (world.targetMark && world.targetMark.id === info.id ? world.targetMark.action : '');
    world.targetInfo = Object.assign({}, info, { mark });
    return world.targetInfo;
}

export function clearTargetMark(world) {
    if (!world) return;
    world.targetMark = null;
    world.focusTargetId = '';
    world.avoidTargetId = '';
    if (world.targetInfo) world.targetInfo.mark = '';
}

/**
 * 下达目标标记：
 * - attack：可攻结构走既有军令推进；野怪/单位则以该目标为临时集火点；
 * - focus：部队优先集火该目标（在可达范围内）；
 * - avoid：部队不主动攻击该目标（贴身自卫除外）。
 */
export function markTarget(world, info, action) {
    if (!world || !info || !['attack', 'focus', 'avoid'].includes(action)) return '无效的战术标记';
    if (world.outcome) return '这一局已经结束';
    const live = resolveTargetById(world, info.id);
    if (info.side === 'player' || live === world.hero || (live && live.team === 'player')) return '己方目标无需下达战术标记';
    clearTargetMark(world);
    world.targetMark = { id: info.id, name: info.name, action, at: Math.max(0, Math.round(world.elapsed || 0)) };
    const labels = { attack: '进攻', focus: '集火', avoid: '绕开' };
    let message = labels[action] + '：' + info.name;
    if (action === 'avoid') {
        world.avoidTargetId = info.id;
    } else {
        world.focusTargetId = info.id;
        if (action === 'attack') {
            if (info.structure && (info.kind === 'outpost' || info.kind === 'nest')) {
                const error = setCampaignCommand(world, 'attack', info.kind);
                if (error) return error;
                message += '：机动部队已受命推进';
            } else {
                message += '：机动部队优先打击该目标';
            }
        }
    }
    world.feedback = message;
    if (world.log) world.log.push({ t: Math.max(0, Math.round(world.elapsed || 0)), kind: 'target', text: message });
    showTargetInfo(world, info);
    return '';
}
