/**
 * 暗黑回响 · 四职业与技能
 *
 * 法师：元素爆发 / 控场 / 传送
 * 圣骑士：光环 / 防御 / 控制 / 克制亡灵
 * 狂战士：物理爆发 / 威慑怒吼 / 回旋
 * 德鲁伊：法术物理混合 / 召唤物
 */
import { TUNING } from '../../config/tuning.js';

const skill = (o) => Object.assign({
    maxRank: 10, cooldown: 1000, mana: 10, element: 'physical', type: 'projectile',
    desc: '', icon: '?', unlock: 1, base: 0, perRank: 0, levelScale: 0, weaponScale: 0,
}, o);

/**
 * 把现有技能参数原样迁移为 original 分支；新分支在此补类型/元素/数值占位与文案。
 * 分支机制结算在 M2–M5 落地；此处先保证结构可读、营地可选、旧档兜底 original。
 */
function withBranches(skillDef, branches) {
    const original = Object.assign({
        id: 'original', name: skillDef.name, type: skillDef.type,
        element: skillDef.element, icon: skillDef.icon, desc: skillDef.desc,
    });
    return Object.assign({}, skillDef, { branches: [original, ...branches] });
}

export const CLASSES = [
    {
        id: 'sorceress',
        name: '法师',
        title: '元素之女',
        color: '#6fb6ff',
        accent: '#b68cff',
        glyph: '法',
        role: '远程元素爆发 · 控场 · 传送',
        tags: ['fire', 'cold', 'storm', 'mana'],
        desc: '以炎爆、霜环与雷链撕裂敌群。身板脆弱，却拥有最高的元素伤害、范围清场与位移能力。',
        base: {
            life: 68, mana: 92, lifePerLevel: 5, manaPerLevel: 6,
            defense: 5, critChance: 5, attackSpeed: 0, castSpeed: 8,
            moveSpeed: 0, lifeRegen: 0.6, manaRegen: 3.2, blockChance: 0,
            damage: 6, damagePercent: 0, allRes: 0, damageVsUndead: 0,
            // 驱散迷雾的基础半径（格）。法师第二，仅低于圣骑士。
            revealRadius: 10.5,
        },
        passive: '元素亲和：按最大法力百分比持续回蓝，并获得全元素穿透。',
        basic: {
            name: '魔法飞弹', icon: '弹', type: 'projectile', element: 'magic',
            cooldown: 540, base: 9, levelScale: 1.0, speed: 520, radius: 8, color: '#b68cff',
        },
        skills: [
            withBranches(skill({
                id: 'fireball', name: '炎爆术', icon: '火', unlock: 1, mana: 12, cooldown: 900,
                type: 'projectile', element: 'fire', base: 18, perRank: 9, levelScale: 1.6,
                speed: 430, radius: 9, splash: 74, color: '#ff7a3c',
                desc: '向瞄准方向投出火球，命中后爆炸，对范围内敌人造成火焰伤害。',
            }), [
                {
                    id: 'inferno', name: '地狱火', icon: '火', type: 'channel_cone', element: 'fire',
                    desc: '持续施法的锥形火焰：施法期间提高全抗、大幅减速，松开/蓝尽/脱控结束。机制待 M2 落地。',
                },
                {
                    id: 'flame_core', name: '炽炎核心', icon: '火', type: 'projectile', element: 'fire',
                    direction: 'numeric', damageMult: 1.2, radiusMult: 1.15,
                    desc: '数值强化：基础伤害 +20%、爆炸半径 +15%，弹道与灼烧行为不变。',
                },
            ]),
            withBranches(skill({
                id: 'frost_nova', name: '霜环', icon: '冰', unlock: 3, mana: 20, cooldown: 3200,
                type: 'nova', element: 'cold', base: 14, perRank: 7, levelScale: 1.2,
                radius: 165, slow: 0.45, slowDuration: 2600, color: '#7cc8ff',
                desc: '以自身为中心爆发寒霜，伤害并减速周围敌人。',
            }), [
                {
                    id: 'blizzard', name: '暴风雪', icon: '冰', type: 'ground', element: 'cold',
                    range: 285,
                    desc: '脱手指定区域持续降冰：轻触自动锁定最近敌人脚下，超出 285 距离时在射程边缘爆发；明显拖拽可手动选点。多波伤害与减速，累计 3 波冻结。',
                },
            ]),
            withBranches(skill({
                id: 'chain_lightning', name: '雷链', icon: '雷', unlock: 6, mana: 18, cooldown: 2300,
                type: 'beam', element: 'light', base: 24, perRank: 11, levelScale: 1.8,
                range: 420, chains: 3, chainRange: 230, color: '#ffe36e',
                desc: '向瞄准方向释放闪电，并在敌人之间跳跃最多 3 次。',
            }), [
                {
                    id: 'orb_flash', name: '球状闪现', icon: '雷', type: 'channel_blink', element: 'light',
                    desc: '化作闪电球高速位移，路径持续闪电伤害，按百分比扣蓝、随时间成长。机制待 M2 落地。',
                },
            ]),
            withBranches(skill({
                id: 'teleport', name: '闪现', icon: '传', unlock: 10, mana: 15, cooldown: 5200,
                type: 'blink', distance: 235, color: '#b68cff',
                desc: '瞬间传送到瞄准方向，穿越地形缝隙，用于脱离包围。',
            }), [
                {
                    id: 'arcane_shockwave', name: '奥能冲击', icon: '传', type: 'nova', element: 'magic',
                    desc: '推开周围敌人并降低其全元素抗性；脱身与元素易伤辅助。机制待 M2 落地。',
                },
            ]),
        ],
    },
    {
        id: 'paladin',
        name: '圣骑士',
        title: '守誓者',
        color: '#f2d45c',
        accent: '#fff1b8',
        glyph: '骑',
        role: '光环 · 防御 · 控制 · 克制亡灵',
        tags: ['guard'],
        desc: '以灵光庇护自身，用盾牌与曜光压制亡灵。防御、格挡与对亡灵伤害都极为出色。',
        base: {
            life: 104, mana: 48, lifePerLevel: 8, manaPerLevel: 3,
            defense: 18, critChance: 5, attackSpeed: 0, castSpeed: 0,
            moveSpeed: 4, lifeRegen: 1.3, manaRegen: 1.6, blockChance: 12,
            damage: 9, damagePercent: 0, allRes: 14, damageVsUndead: 20,
            // 圣骑士拥有四职业中最宽广的驱散迷雾范围。
            revealRadius: 11.5,
        },
        passive: '信仰牧歌：自带全抗与对亡灵伤害，持盾格挡；每层下楼自动弹出祝福祭坛，选 1 个祝福，选定后不可替换。',
        basic: {
            name: '重击', icon: '击', type: 'melee', element: 'physical',
            cooldown: 620, weaponScale: 1.0, range: 70, arc: 1.9, color: '#f2d45c',
        },
        skills: [
            withBranches(skill({
                id: 'holy_bolt', name: '曜光矢', icon: '光', unlock: 1, mana: 8, cooldown: 760,
                type: 'projectile', element: 'holy', base: 12, perRank: 8, levelScale: 1.2,
                speed: 520, radius: 24, pierce: 1, color: '#ffe9a8', undeadMultiplier: 2.8,
                desc: '发射宽幅穿透曜光矢，命中半径提高至 24，对亡灵造成近三倍伤害。',
            }), [
                {
                    id: 'holy_ward', name: '圣光护卫', icon: '光', type: 'summon', element: 'holy',
                    desc: '召唤环绕自身的圣光锤，触碰造成圣光伤害并叠加减伤，数量随等级提升。机制待 M3 落地。',
                },
                {
                    id: 'holy_judge', name: '圣光裁断', icon: '光', type: 'projectile', element: 'holy',
                    direction: 'mechanic',
                    desc: '命中后在目标留下 2.5 秒圣光残焰，持续造成圣光伤害；不再额外叠加审判标记。',
                },
            ]),
            withBranches(skill({
                id: 'aura', name: '灵光切换', icon: '环', unlock: 1, mana: 0, cooldown: 350,
                type: 'aura', color: '#f2d45c',
                holyFire: { radius: 96, maxBasicRangeMultiplier: 3, tick: 1000, base: 4, perRank: 2, levelScale: 0.35 },
                desc: '切换威能、坚壁、净界光环。任意光环均附带圣火，每秒灼烧周围敌人；范围随灵光有效等级从 1.5 格扩大，10 级达到普攻距离的 3 倍上限。伤害随等级提高，无需额外法力。',
            }), [
                {
                    id: 'elemental_aura', name: '元素光环', icon: '环', type: 'aura', element: 'fire',
                    desc: '圣火/圣冰/圣电三选一循环：光环伤害大幅提高，普攻附加对应元素伤害与抗性。机制待 M3 落地。',
                },
            ]),
            withBranches(skill({
                id: 'charge', name: '破阵冲', icon: '冲', unlock: 6, mana: 14, cooldown: 4200,
                type: 'charge', element: 'physical', distance: 205, weaponScale: 1.5,
                base: 10, perRank: 5, stun: 1200, color: '#fff1b8',
                desc: '向瞄准方向冲锋，撞击路径上的敌人并使其眩晕。',
            }), [
                {
                    id: 'smite_charge', name: '惩戒冲锋', icon: '冲', type: 'charge', element: 'holy',
                    desc: '蓄力标记下一次攻击：下次攻击命中范围内敌人时冲锋落点，圣光锤击晕并按伤害转化临时护盾；超时未出手则标记消失。',
                },
            ]),
            withBranches(skill({
                id: 'holy_shield', name: '圣辉壁垒', icon: '盾', unlock: 10, mana: 20, cooldown: 12000,
                type: 'buff', color: '#ffe9a8',
                buff: {
                    id: 'holy_shield', name: '圣辉壁垒', duration: 12000,
                    mods: [{ stat: 'defensePercent', value: 100 }, { stat: 'blockChance', value: 20 }],
                },
                desc: '12 秒内大幅提高防御与格挡几率，适合近身持续作战。',
            }), [
                {
                    id: 'blessed_blade', name: '祝福之剑', icon: '盾', type: 'buff', element: 'holy',
                    desc: '开关：开启后普攻双次结算（两次 75% 武器伤害），并按目标最大生命比例做生命移除（不触发吸血/暴击），每次命中扣蓝。',
                },
            ]),
        ],
        auras: [
            {
                id: 'might', name: '威能光环', unlockRank: 1, color: '#ff9a4a',
                desc: '提高自身物理伤害。',
            },
            {
                id: 'defiance', name: '坚壁光环', unlockRank: 3, color: '#8ad8ff',
                desc: '提高防御与全抗。',
            },
            {
                id: 'sanctuary', name: '净界光环', unlockRank: 6, color: '#ffe9a8',
                desc: '对亡灵伤害提高，并持续减速附近的亡灵。',
            },
        ],
    },
    {
        id: 'berserker',
        name: '狂战士',
        title: '血吼',
        color: '#ff6b4a',
        accent: '#ffb08a',
        glyph: '狂',
        role: '物理爆发 · 回旋 · 威慑怒吼',
        tags: ['blood', 'sharp', 'swift'],
        desc: '以肉体与怒火撕开敌阵。血怒、回旋斩与威慑怒吼带来最高的攻速、暴击与近战爆发。',
        base: {
            life: 124, mana: 34, lifePerLevel: 10, manaPerLevel: 2,
            defense: 10, critChance: 8, attackSpeed: 4, castSpeed: 0,
            moveSpeed: 8, lifeRegen: 1.4, manaRegen: 1.2, blockChance: 0,
            damage: 12, damagePercent: 6, allRes: 10, damageVsUndead: 0,
            // 维持原有的 8.5 格照亮逻辑。
            revealRadius: 8.5,
        },
        passive: '血战：残血时物理穿透、增伤与吸血提升；濒死可不屈存活 5 秒，仅靠吸血回到 30% 生还；击杀冠军与 Boss 提升生命上限。',
        basic: {
            name: '裂击', icon: '斩', type: 'melee', element: 'physical',
            cooldown: 540, weaponScale: 1.15, range: 74, arc: 2.1, color: '#ff6b4a',
        },
        skills: [
            withBranches(skill({
                id: 'frenzy', name: '血怒', icon: '狂', unlock: 1, mana: 10, cooldown: 9000,
                type: 'buff', color: '#ff9a6b',
                buff: {
                    id: 'frenzy', name: '血怒', duration: 8000,
                    mods: [{ stat: 'attackSpeed', value: 25 }, { stat: 'moveSpeed', value: 10 }, { stat: 'damagePercent', value: 20 }],
                },
                desc: '8 秒内提高攻速、移速与伤害。',
            }), [
                {
                    id: 'double_edge', name: '双刃剑', icon: '狂', type: 'buff', element: 'physical',
                    desc: '开关技能：开启后提高伤害；每次普攻挥击附加按最大生命比例的额外物理伤害，并自损 4% 最大生命（每次挥击只扣一次、不致死）；普攻刀光变为红色。',
                },
            ]),
            withBranches(skill({
                id: 'whirlwind', name: '回旋斩', icon: '旋', unlock: 3, mana: 18, cooldown: 6000,
                type: 'whirlwind', element: 'physical', weaponScale: 0.72, base: 6, perRank: 3,
                duration: 1600, tick: 240, radius: 92, color: '#ff6b4a',
                desc: '持续 1.6 秒旋转攻击周围敌人，期间可移动。',
            }), [
                {
                    id: 'battle_axe_split', name: '狂战斧', icon: '旋', type: 'passive', element: 'physical',
                    desc: '被动：近战普攻命中目标后，朝前方扇形范围内的其他敌人分裂物理伤害（无目标上限），副目标爆发白色刀痕，分裂伤害可被护甲减免。',
                },
            ]),
            withBranches(skill({
                id: 'battle_cry', name: '威慑怒吼', icon: '吼', unlock: 6, mana: 15, cooldown: 8000,
                type: 'shout', radius: 190, stun: 1800, weaken: 0.25, weakenDuration: 5000,
                color: '#ffb08a',
                desc: '震慑周围敌人，使其短暂眩晕并降低造成的伤害。',
            }), [
                {
                    id: 'damage_convert', name: '伤害转化', icon: '吼', type: 'shout', element: 'physical',
                    desc: '开关 Buff：期间防御归零，普攻按目标抗性转为减伤最低的元素，最终伤害翻倍；每次普攻命中消耗 4% 最大法力，蓝尽自动关闭。',
                },
            ]),
            withBranches(skill({
                id: 'bloodlust', name: '饮血', icon: '血', unlock: 10, mana: 10, cooldown: 14000,
                type: 'buff', color: '#ff4b3c',
                buff: {
                    id: 'bloodlust', name: '饮血', duration: 8000,
                    mods: [{ stat: 'critChance', value: 20 }, { stat: 'damagePercent', value: 30 }],
                },
                desc: '8 秒内大幅提高暴击几率与伤害。',
            }), [
                {
                    id: 'weapon_mastery', name: '武器掌握', icon: '血', type: 'passive', element: 'physical',
                    desc: '被动：提升武器攻击收益；暴击后 10% 二次判定，通过则全额税前吸血、暴伤再翻倍，并跳出「会心爆」大字。',
                },
                {
                    id: 'blood_bargain', name: '嗜血转化', icon: '血', type: 'buff', element: 'physical',
                    direction: 'conversion',
                    desc: '一半暴击几率转化为生命偷取；持续时长与伤害加成不变。',
                },
            ]),
        ],
    },
    {
        id: 'druid',
        name: '德鲁伊',
        title: '林地守望',
        color: '#7fe06e',
        accent: '#c9ffb8',
        glyph: '德',
        role: '法术物理混合 · 召唤物',
        tags: ['summon', 'life'],
        desc: '以熔火、棘缚与自然之力作战，并唤灵狼群与古木守望。法术与物理各占一半。',
        base: {
            life: 92, mana: 64, lifePerLevel: 7, manaPerLevel: 4.5,
            defense: 10, critChance: 5, attackSpeed: 0, castSpeed: 3,
            moveSpeed: 3, lifeRegen: 1.5, manaRegen: 2.2, blockChance: 0,
            damage: 9, damagePercent: 0, allRes: 8, damageVsUndead: 0,
            // 德鲁伊第三，略高于狂战士。
            revealRadius: 9.5,
        },
        passive: '林地协同：狼群命中按伤害比例为你回血，你的增伤会强化狼群；古木守望自动释放低一阶熔火喷发（不耗蓝，冷却翻倍）。',
        basic: {
            name: '林刃', icon: '刃', type: 'melee', element: 'physical',
            cooldown: 620, weaponScale: 1.05, range: 68, arc: 1.9, color: '#7fe06e',
        },
        skills: [
            withBranches(skill({
                id: 'summon_wolves', name: '唤灵狼群', icon: '狼', unlock: 1, mana: 20, cooldown: 15000,
                type: 'summon', summonType: 'wolf', count: 2, duration: 30000,
                color: '#9ad88a',
                desc: '召唤 2 只幽狼（随技能等级最多 3 只）协助作战，持续 30 秒。再次成功释放时移除全部旧狼，召唤全新狼群。',
            }), [
                {
                    id: 'summon_bear', name: '召唤巨熊', icon: '狼', type: 'summon', element: 'physical',
                    desc: '召唤自主索敌的巨熊：残血回撤跟随，死亡 30 秒冷却，再次使用召回并回 30% 生命；可穿戴武器/护甲/靴子并持久化。机制待 M5 落地。',
                },
                {
                    id: 'wolf_pack', name: '群居凶牙', icon: '狼', type: 'summon', element: 'physical',
                    direction: 'mechanic',
                    desc: '狼群额外继承更高生命与伤害；召唤数量不变，不突破盟友上限。',
                },
            ]),
            withBranches(skill({
                id: 'lava_burst', name: '熔火喷发', icon: '岩', unlock: 3, mana: 16, cooldown: 2500,
                type: 'ground', element: 'fire', base: 20, perRank: 9, levelScale: 1.4,
                range: 285, radius: 82, color: '#ff7a3c',
                desc: '轻触锁定最近敌人并在其脚下引爆熔岩；超出 285 距离时在射程边缘爆发。明显拖拽可手动选择方向与距离。',
            }), [
                {
                    id: 'feral_rage', name: '野性狂暴', icon: '岩', type: 'buff', element: 'physical',
                    cooldown: 12000,
                    desc: '自身 Buff：大幅提高召唤物与自身攻击速度（变形后对自身也生效）。',
                },
            ]),
            withBranches(skill({
                id: 'thorn_bind', name: '棘缚', icon: '藤', unlock: 6, mana: 15, cooldown: 6000,
                type: 'ground', element: 'physical', base: 8, perRank: 4, levelScale: 0.9,
                range: 265, radius: 92, root: 1600, dot: 12, dotDuration: 4000, color: '#7fe06e',
                desc: '轻触在最近敌人脚下召出荆棘，定身并持续造成物理伤害；最大距离 265，超出时在射程边缘爆发。明显拖拽可手动选点。',
            }), [
                {
                    id: 'werewolf_form', name: '变形术', icon: '藤', type: 'buff', element: 'physical',
                    desc: '变身狼人：提升最大生命与吸血，攻击叠加撕裂伤口 DoT；野性狂暴攻速加持对自身生效。机制待 M5 落地。',
                },
            ]),
            withBranches(skill({
                id: 'oak_sage', name: '古木守望', icon: '橡', unlock: 10, mana: 25, cooldown: 20000,
                type: 'summon', summonType: 'sage', count: 1, duration: 20000,
                color: '#c9ffb8',
                desc: '召唤古木守望，20 秒内提高生命上限与生命回复。',
            }), [
                {
                    id: 'nature_spirit', name: '自然精灵', icon: '橡', type: 'summon', element: 'nature',
                    desc: '跟随自身的精灵：阶段性治疗低生命目标，提高自身与召唤物移速。机制待 M5 落地。',
                },
            ]),
        ],
    },
];

export const CLASS_BY_ID = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

export function getClass(classId) {
    return CLASS_BY_ID[classId] || CLASSES[0];
}

export function totalSkillPointsForLevel(level) {
    // 1 级自带首个技能 1 级，之后每级按配置发放技能点；40 级后封顶（改为副属性点）。
    const cap = Math.max(1, Math.round(Number(TUNING.progression.subAttrStartLevel) || 40));
    const effective = Math.min(Math.max(1, Math.round(Number(level) || 1)), cap);
    return 1 + Math.max(0, effective - 1) * TUNING.progression.skillPointsPerLevel;
}
