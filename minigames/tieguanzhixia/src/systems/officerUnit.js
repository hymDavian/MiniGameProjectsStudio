// 带队官共享模型（Phase 2A 身份/创建/别名；Phase 2B 起基础值与复活读秒也共用）。
// 装备/光环等适配仍由调用方负责；本模块只依赖 registry（不要 import campaign.js / campaignRoster.js / progress.js，避免循环依赖）。
import { DEFAULT_FACTION_ID, resolveHero } from '../config/factions/registry.js';

// Phase 2B：两模式带队官共享的基础值与复活读秒；战役仍在其上乘 roster 成长/装备/熟练/圣物，随机只乘本局临时装备/光环。
export const OFFICER_BASE = Object.freeze({ hp: 180, attack: 16, range: 110, interval: 1.3, speed: 110, radius: 13 });
export const OFFICER_REVIVE_SECONDS = 10;

/**
 * 从已拥有英雄中选一个待命英雄：
 * 优先传入的 standby（必须已拥有且不等于 active），否则取已拥有列表中第一个非 active，否则 ''。
 * ownedHeroIds 由调用方按各自规则算好（战役按 heroUnlocked + 关卡门槛；随机按 heroUnlocked）。
 */
export function chooseStandbyHeroId({ activeHeroId, standby, ownedHeroIds } = {}) {
    const owned = Array.isArray(ownedHeroIds)
        ? ownedHeroIds.filter(id => typeof id === 'string' && id)
        : [];
    const active = activeHeroId == null ? '' : String(activeHeroId);
    const preferred = standby == null ? '' : String(standby);
    if (preferred && preferred !== active && owned.indexOf(preferred) !== -1) return preferred;
    return owned.find(id => id !== active) || '';
}

/** 两模式字段超集：身份/位置/战斗/技能状态一次建齐；实际数值由调用方的 base 决定。 */
export function createOfficer({ heroId, factionId, role, mode, team, x, y, base } = {}) {
    const fId = factionId || DEFAULT_FACTION_ID;
    const id = heroId == null ? '' : String(heroId);
    const hero = id ? (resolveHero(fId, id) || null) : null;
    const source = base && typeof base === 'object' ? base : {};
    const numberOr = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
    const hp = numberOr(source.hp != null ? source.hp : source.maxHp, 180);
    const attack = numberOr(source.attack != null ? source.attack : source.attackDamage, 16);
    const range = numberOr(source.range, 0);
    const interval = numberOr(source.interval != null ? source.interval : source.attackInterval, 1.3);
    const speed = numberOr(source.speed, 110);
    const radius = numberOr(source.radius, 13);
    const px = numberOr(x, 0);
    const py = numberOr(y, 0);
    return {
        // 身份：id/heroId 都是真实英雄 id；name 来自英雄表；faction 是英雄所属阵营（与普通单位同口径），team 是阵营队伍。
        id, heroId: id, name: (hero && hero.name) || id || '带队官', kind: 'officer',
        role: role || 'officer', mode: mode || role || 'officer',
        faction: source.faction || fId, team: team || 'player',
        attackType: (hero && hero.attackType) || source.attackType || 'normal',
        armorType: (hero && hero.armorType) || source.armorType || 'light',
        // 位置/移动
        x: px, y: py, spawnX: px, spawnY: py,
        facing: { x: 1, y: 0 }, moving: false, hurtTime: 0, state: 'march',
        targetId: '', navigationRoute: null, stallTime: 0,
        // 战斗：attackDamage/attackInterval 是战役侧旧字段，attack/interval 是随机侧字段，二者同步初值。
        hp, maxHp: hp, alive: true, down: false, retreat: 0,
        radius, speed, attack, attackDamage: attack, range,
        interval, attackInterval: interval, cooldown: 0,
        // 技能状态（heroAutoSkills / 坚壁阵 / 随机换岗都会读写）
        skillCooldown: 0, stanceRemaining: 0, stanceRadius: 0, stanceReduce: 0,
        stanceAllyReduce: 0, stanceEffectId: null,
    };
}

/**
 * 统一两个别名：world.officer 与 world.roster.officer 永远指向同一个对象，或都为 null。
 * 传 null 时两边都清空（战役 retire 用）；随机没有待命英雄时也调用它清空。
 */
export function assignOfficer(world, officer) {
    if (!world || typeof world !== 'object') return null;
    const value = officer || null;
    if (!world.roster || typeof world.roster !== 'object') world.roster = {};
    world.officer = value;
    world.roster.officer = value;
    return value;
}

/** 取有效带队官：兼容只有 world.officer 或只有 world.roster.officer 的旧对象；两边都空返回 null。 */
export function officerOf(world) {
    if (!world) return null;
    const roster = world.roster && world.roster.officer;
    if (roster) return roster;
    return world.officer || null;
}

export function isOfficer(unit) {
    return Boolean(unit && (unit.kind === 'officer' || unit.role === 'officer'));
}

/** 编制/小兵统计用：存活、非雇佣兵、非工人、非带队官；不用于“可被敌方技能命中”的目标集合。 */
export function isSquadCombatant(unit) {
    return Boolean(unit && unit.alive && !unit.merc && unit.kind !== 'worker' && !isOfficer(unit));
}
