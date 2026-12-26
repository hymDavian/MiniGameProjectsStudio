// 战役数据：天赋与圣物、关卡、发展规则、中立建筑等。数值仅从配置读取，不写进系统。
// 多族框架（F1）：英雄/兵种表已迁移到 factions/ironCrown/，本文件保留兼容再导出，供过渡阶段旧引用使用。
import { EXTRA_RELICS } from './campaignExpansion.js';
import { IRON_CROWN_HEROES } from './factions/ironCrown/heroes.js';
import { IRON_CROWN_UNITS, IRON_CROWN_MIX_LEVELS, IRON_CROWN_MIX_KINDS, ironCrownMixFromPreset } from './factions/ironCrown/units.js';
export const CAMPAIGN_VERSION = 2;

export const HERO_ARCHETYPES = IRON_CROWN_HEROES;

// 口粮（food）：每名士兵入列时要吃掉一份粮，由工人从王城旁的麦田收割运回；工人不耗粮。
export const UNIT_TYPES = IRON_CROWN_UNITS;

// 射程达到这个值才算远程兵；只有远程兵、英雄与工事守备火力能打飞行兵。
export const RANGED_RANGE = 100;
/** 工事守备火力：箭塔、分点箭塔与营寨/王城，都算对空火力。 */
export function isDefenseFire(attacker) {
    const kind = attacker && attacker.kind;
    return kind === 'tower' || kind === 'pointTower' || kind === 'keep';
}
/** 能不能打飞行兵：英雄、远程兵与箭塔等工事火力可以，近战兵打不着；弩手虽是远程但不能对空。 */
export function canStrikeFlying(attacker, hero) {
    if (!attacker) return false;
    if (hero && attacker === hero) return true;
    if (isDefenseFire(attacker)) return true;
    // 弩手按设计是唯一的远程例外： antiAir 显式关闭，射程再远也不打飞行兵。
    if (attacker.antiAir === false) return false;
    return (Number(attacker.range) || 0) >= RANGED_RANGE;
}

export const PRIORITY_OPTIONS = [
    { id: 'shield', label: '全练盾兵', shield: 1, archer: 0 },
    { id: 'shield-lean', label: '偏向盾兵', shield: 2, archer: 1 },
    { id: 'balanced', label: '盾弓均衡', shield: 1, archer: 1 },
    { id: 'archer-lean', label: '偏向弓手', shield: 1, archer: 2 },
];

// 每兵种独立四档（停/低/中/高），阵营表迁移后兼容再导出。
export const MIX_LEVELS = IRON_CROWN_MIX_LEVELS;
export const MIX_KINDS = IRON_CROWN_MIX_KINDS;
// 旧预设只描述盾/弓相对比例，这里换算成每兵种四档，保证老取值仍然可用。
export function mixFromPreset(index) {
    const option = PRIORITY_OPTIONS[index] || PRIORITY_OPTIONS[2];
    return ironCrownMixFromPreset(option.id);
}

// 三个方向各 6 个节点，合计 18 个；每个节点消耗战勋，需前置节点。
export const TALENT_TREE = [
    {
        id: 'might', name: '武备', brief: '英雄与部队更疼的刀',
        nodes: [
            { id: 'might-1', name: '磨刃', cost: 1, effect: { key: 'heroAttackMul', value: 0.08 }, brief: '英雄攻击 +8%' },
            { id: 'might-2', name: '破甲', cost: 1, effect: { key: 'unitAttackMul', value: 0.08 }, brief: '部队攻击 +8%', needs: 'might-1' },
            { id: 'might-3', name: '重盾', cost: 1, effect: { key: 'shieldStunMul', value: 0.25 }, brief: '盾击眩晕 +25%', needs: 'might-2' },
            { id: 'might-4', name: '精研', cost: 1, effect: { key: 'skill2Mul', value: 0.2 }, brief: '英雄副技能与专属技能效果 +20%', needs: 'might-3' },
            { id: 'might-5', name: '连击', cost: 1, effect: { key: 'heroAttackSpeed', value: 0.1 }, brief: '普攻间隔 -10%', needs: 'might-4' },
            { id: 'might-6', name: '铁冠', cost: 2, effect: { key: 'heroAttackMul', value: 0.15 }, brief: '英雄攻击再 +15%', needs: 'might-5' },
        ],
    },
    {
        id: 'ward', name: '守备', brief: '站得更稳，活得更久',
        nodes: [
            { id: 'ward-1', name: '厚甲', cost: 1, effect: { key: 'heroHealthMul', value: 0.1 }, brief: '英雄生命 +10%' },
            { id: 'ward-2', name: '操练', cost: 1, effect: { key: 'unitHealthMul', value: 0.1 }, brief: '部队生命 +10%', needs: 'ward-1' },
            { id: 'ward-3', name: '城垛', cost: 1, effect: { key: 'keepHealthMul', value: 0.2 }, brief: '主城生命 +20%', needs: 'ward-2' },
            { id: 'ward-4', name: '急救', cost: 1, effect: { key: 'respawnCut', value: 0.25 }, brief: '倒地复活时间 -25%', needs: 'ward-3' },
            { id: 'ward-5', name: '预守', cost: 1, effect: { key: 'guardBonus', value: 1 }, brief: '守备战力额外 +1 级', needs: 'ward-4' },
            { id: 'ward-6', name: '不破', cost: 2, effect: { key: 'damageTakenCut', value: 0.12 }, brief: '英雄受到伤害 -12%', needs: 'ward-5' },
        ],
    },
    {
        id: 'ledger', name: '经略', brief: '钱粮更顺，指令更快',
        nodes: [
            { id: 'ledger-1', name: '清账', cost: 1, effect: { key: 'incomeMul', value: 0.12 }, brief: '金币木材收入 +12%' },
            { id: 'ledger-2', name: '招工', cost: 1, effect: { key: 'workerCap', value: 2 }, brief: '工人上限 +2', needs: 'ledger-1' },
            { id: 'ledger-3', name: '督造', cost: 1, effect: { key: 'trainSpeed', value: 0.15 }, brief: '训练速度 +15%', needs: 'ledger-2' },
            { id: 'ledger-4', name: '扩编', cost: 1, effect: { key: 'capBonus', value: 4 }, brief: '编制上限 +4', needs: 'ledger-3' },
            { id: 'ledger-5', name: '王令', cost: 1, effect: { key: 'kingOrderBonus', value: 1 }, brief: '国王令次数 +1', needs: 'ledger-4' },
            { id: 'ledger-6', name: '国库', cost: 2, effect: { key: 'startResource', value: 150 }, brief: '开局金币 +150', needs: 'ledger-5' },
        ],
    },
    {
        id: 'doctrine', name: '兵法', brief: '列阵、工事与斥候',
        nodes: [
            { id: 'doctrine-1', name: '列阵', cost: 1, effect: { key: 'holdLineTakenCut', value: 0.08 }, brief: '挡线部队受伤 -8%' },
            { id: 'doctrine-2', name: '破城', cost: 1, effect: { key: 'siegeDamageMul', value: 0.12 }, brief: '攻城对建筑伤害 +12%', needs: 'doctrine-1' },
            { id: 'doctrine-3', name: '斥候', cost: 1, effect: { key: 'scoutVisionBonus', value: 1 }, brief: '斥候视野 +1 格', needs: 'doctrine-2' },
            { id: 'doctrine-4', name: '急行', cost: 1, effect: { key: 'mobileMarch', value: 0.1 }, brief: '机动行军 +10%', needs: 'doctrine-3' },
            { id: 'doctrine-5', name: '号令', cost: 1, effect: { key: 'kingOrderBonus', value: 1 }, brief: '国王令次数 +1', needs: 'doctrine-4' },
            { id: 'doctrine-6', name: '合围', cost: 2, effect: { key: 'capBonus', value: 2 }, brief: '编制上限 +2', needs: 'doctrine-5' },
        ],
    },
];

export const RELICS = [
    { id: 'relic-banner', name: '残破军旗', brief: '部队攻击 +10%', effect: { key: 'unitAttackMul', value: 0.1 }, unlockLevel: 3 },
    { id: 'relic-anvil', name: '铁砧徽记', brief: '主城生命 +25%', effect: { key: 'keepHealthMul', value: 0.25 }, unlockLevel: 4 },
    { id: 'relic-quiver', name: '旧箭袋', brief: '弓手射程 +15%', effect: { key: 'archerRangeMul', value: 0.15 }, unlockLevel: 5 },
    { id: 'relic-ledger', name: '褪色账簿', brief: '收入 +15%', effect: { key: 'incomeMul', value: 0.15 }, unlockLevel: 6 },
    { id: 'relic-bell', name: '守夜铃', brief: '守备部队生命 +15%', effect: { key: 'guardHealthMul', value: 0.15 }, unlockLevel: 7 },
    { id: 'relic-crown', name: '褪金王冠', brief: '英雄技能伤害 +20%', effect: { key: 'heroSkillMul', value: 0.2 }, unlockLevel: 9 },
];

RELICS.push(...EXTRA_RELICS);

// 敌军基础数值（2026-12-25 数值平衡）。旧值 hp 90 / 攻击 12 / 间隔 1.3 秒、速度 72，
// 一对一打不过最便宜的盾兵（170 命 / 16 攻 / 1.1 秒），加上波次只有 2—8 人和主寨没有守军，
// 整局几乎不需要守备也能赢。现在敌兵与盾兵一对一势均力敌，波次、守军与建筑耐久同步上调。
// 系统、面板与读数共用这一份，改这里就够，不再把数值写进玩法代码。
export const ENEMY_BASE = {
    hp: 132,
    attack: 17,
    speed: 80,
    range: 42,
    interval: 1.2,
    gruntRadius: 12,
    // 末波敌将：血量厚、伤害高、走得慢。
    commanderHpMul: 4, commanderAttackMul: 2.5, commanderSpeedMul: 0.8, commanderRadius: 18,
    // 敌飞行兵：只有我方远程兵、英雄与箭塔火力打得到，血量偏低、飞得快。
    flyerHpMul: 0.75, flyerAttackMul: 0.9, flyerSpeedMul: 1.15, flyerRange: 120, flyerRadius: 13,
    // 敌医疗兵：几乎不打人，站队里给敌兵回血。
    medicHpMul: 0.9, medicAttackMul: 0.6, medicSpeedMul: 0.95, medicRange: 60, medicRadius: 12,
    medicHeal: { radius: 170, amount: 16, interval: 1.6 },
    // 威胁等级（NG+）每级上调：旧值 0.18 生命 / 0.12 伤害。
    threatHpPerLevel: 0.2,
    threatAttackPerLevel: 0.15,
    // 前哨与主寨的常驻守军缺省人数；关卡里的 enemy.outpostGuard / nestGuard 优先。
    defaultOutpostGuard: 2,
    defaultNestGuard: 0,
};

const base = {
    waves: { at: [50, 120], sizes: [3, 4] },
    enemy: { hpMul: 1, attackMul: 1, outpostHp: 1150, nestHp: 2300, outpostGuard: 2, nestGuard: 0 },
    start: { gold: 220, wood: 100, workers: 2 },
    reward: { medals: 1 },
};

export const LEVELS = [
    Object.assign({}, base, {
        id: 1, name: '商路清野', variant: '清扫商路',
        brief: '先拆敌军前哨，熟悉指标指挥。',
        objective: { type: 'destroy', target: 'outpost' },
        terrain: {},
        tip: '机动部队默认跟随。先调整守备额度，再选敌军前哨并下达进攻；拆主寨不能替代本关目标。商路绕过崖台往东走：崖台四周是悬崖，只能从南面斜坡上去，站高处看得更远、出手也更疼；过了泥沼才到前哨，泥沼会拖慢行军。南边水塘只能走浅滩，东侧那道急流连涉水佣兵也过不去。林子里杉树散布，躲到树后敌军视线会被树冠挡住，砍光还能当木材运回；地上岩石能采石，养起采石工才推得动城防科技。',
    }),
    Object.assign({}, base, {
        id: 2, name: '矿点争夺', variant: '占矿养兵',
        brief: '英雄靠近或派兵占矿，驻军守住90秒并击退两波反扑。',
        objective: { type: 'capture', target: 'mine', seconds: 90 },
        waves: { at: [25, 50], sizes: [3, 4], raidKeep: 1, stage: 'outpost' },
        tip: '英雄靠近或派兵占矿点，才有后续反扑与守矿计时。矿点在王城东南，中间隔着一条小河的浅滩，上游是急流，绕不过去；河东那块崖台只能从南面斜坡上去。沿路有泥沼与散树，岩石是石料来源；英雄清兵并可参与占矿，守备要留人在家。',
        enemy: { hpMul: 1.05, attackMul: 1.02, outpostHp: 1200, nestHp: 2300, outpostGuard: 2, nestGuard: 0 },
        start: { gold: 200, wood: 90, workers: 2 },
    }),
    Object.assign({}, base, {
        id: 3, name: '夜袭', variant: '浓雾短视野',
        brief: '先带跟随部队侦察，再下令突袭前哨。未发现的敌点不能直接指挥进攻。',
        tip: '浓雾里视野只有三格，先带跟随部队沿杉树林往北探路，发现前哨后才能下令进攻。林间泥沼会拖慢行军、落石堆挡路（砸开可抄近道），东北角水塘只能走浅滩，水塘北侧是急流；东边还有一块只能走南坡的崖台。',
        objective: { type: 'destroy', target: 'outpost' },
        fog: 'dense',
        waves: { at: [35, 90], sizes: [4, 4] },
        enemy: { hpMul: 1.1, attackMul: 1.05, outpostHp: 1200, nestHp: 2300, outpostGuard: 3, nestGuard: 0 },
        start: { gold: 190, wood: 90, workers: 2 },
    }),
    Object.assign({}, base, {
        id: 4, name: '坚守三刻', variant: '撑过三波',
        brief: '保住王城190秒并击退三波援军；拆敌主寨不会提前结束。',
        tip: '默认驻守王城，撑过三刻并击退三波；既定来袭不会因敌寨被拆而消失。两条河道各留了浅滩，敌军会从北、南两路渡河压上；王城西北的崖台只能走斜坡，站上去视野更远；中间几块泥沼会拖慢双方行军。',
        objective: { type: 'survive', seconds: 190 },
        waves: { at: [25, 80, 130], sizes: [4, 5, 6] },
        enemy: { hpMul: 1.15, attackMul: 1.08, outpostHp: 1250, nestHp: 2300, outpostGuard: 2, nestGuard: 0 },
        start: { gold: 240, wood: 120, workers: 3 },
        heroUnlock: 'ranger',
    }),
    Object.assign({}, base, {
        id: 5, name: '断桥', variant: '桥会断',
        brief: '木桥被炸断后只能走浅滩，速度会掉。',
        tip: '上游急流谁都过不去；木桥完好时可走桥，70 秒后敌军开始炸桥，断桥后陆军只能绕南侧浅滩，涉水佣兵仍可从非急流深水泅渡。东岸有泥沼和一块只能走南坡的崖台；「浅滩东岸补给」要在桥断后由英雄带兵抵达才作数。',
        objective: { type: 'destroy', target: 'outpost' },
        terrain: { bridge: { x: 2000, y: 1380, w: 380, h: 160, hp: 600, breakAt: 70, enemyDemolition: true } },
        waves: { at: [45, 105], sizes: [4, 5] },
        enemy: { hpMul: 1.2, attackMul: 1.12, outpostHp: 1300, nestHp: 2350, outpostGuard: 3, nestGuard: 0 },
    }),
    Object.assign({}, base, {
        id: 6, name: '双线', variant: '前哨与主寨',
        brief: '前哨与主寨分别下令。清完前哨不会自动出击，需再次选择敌主寨并进攻。',
        terrain: { bridge: { x: 2160, y: 1180, w: 420, h: 120, hp: 600, breakAt: 85, enemyDemolition: true } },
        tip: '河湾西岸是王城与家矿，东岸是前哨和主寨：中段有纵向浅滩，北面还有一座会被炸断的木桥，两处都能过河，桥断了就只剩浅滩；南侧急流谁都过不去。北矿与南林场分开经营，拆前哨后进攻主寨仍要你另行发令。',
        objective: { type: 'destroy', target: 'nest' },
        waves: { at: [40, 95, 150], sizes: [4, 5, 6] },
        enemy: { hpMul: 1.3, attackMul: 1.18, outpostHp: 1400, nestHp: 2800, outpostGuard: 3, nestGuard: 2 },
        start: { gold: 250, wood: 130, workers: 3 },
    }),
    Object.assign({}, base, {
        id: 7, name: '高地', variant: '抢占高处',
        brief: '高处伤害更高，主寨就建在坡上。',
        objective: { type: 'destroy', target: 'nest' },
        // 高地、崖壁、斜坡与泥沼都由本关 Scene 区域派生，主寨完整位于高地内。
        terrain: {},
        tip: '主寨整块建在东北高地上，四周都是悬崖：部队必须从南侧斜坡进出。枪骑、骑士统领可用冲锋技能翻过一道崖，其他英雄仍要走斜坡。高地下方是一道护坡河，浅滩在正中，东侧是急流；河边还有泥沼。崖顶侦察台在高地里面，要带兵上去才作数。',
        waves: { at: [45, 100, 155], sizes: [4, 6, 7] },
        enemy: { hpMul: 1.42, attackMul: 1.25, outpostHp: 1500, nestHp: 3100, outpostGuard: 3, nestGuard: 3 },
        heroUnlock: 'mage',
    }),
    Object.assign({}, base, {
        id: 8, name: '铁壁', variant: '重甲敌兵',
        brief: '敌兵更硬，别省国王令。',
        terrain: { bridge: { x: 2880, y: 1000, w: 300, h: 140, hp: 650, breakAt: 85, enemyDemolition: true } },
        tip: '护寨河把主寨围住：北面是木桥（85 秒后开始被炸），南面是浅滩，最北一段急流谁都过不去；公路以西还有一块只能走南坡的崖台。敌兵更硬，别省国王令；桥断了陆军走浅滩，涉水佣兵仍可从其余深水接近主寨。',
        objective: { type: 'destroy', target: 'nest' },
        waves: { at: [35, 85, 135, 185], sizes: [5, 6, 7, 7] },
        enemy: { hpMul: 1.58, attackMul: 1.35, outpostHp: 1700, nestHp: 3600, outpostGuard: 4, nestGuard: 3 },
        start: { gold: 280, wood: 150, workers: 3 },
    }),
    Object.assign({}, base, {
        id: 9, name: '王庭决战', variant: '末波敌将',
        brief: '打穿主寨，铁冠归你。',
        objective: { type: 'destroy', target: 'nest' },
        tip: '南侧浅滩和中间那座会被炸断的木桥可过河，河里北段是急流，谁都过不去；主寨在高地上，南坡与西坡两道斜坡都能上下，高地北面还有绕远的路。高地前有泥沼与散树，前哨、主寨分开指挥，击败末波敌将并摧毁主寨才算胜利。',
        terrain: { bridge: { x: 2310, y: 1130, w: 300, h: 140, hp: 700, breakAt: 90, enemyDemolition: true } },
        waves: { at: [30, 80, 130, 180], sizes: [5, 7, 8, 9] },
        enemy: { hpMul: 1.75, attackMul: 1.45, outpostHp: 1950, nestHp: 4200, outpostGuard: 4, nestGuard: 4, commanders: 1 },
        start: { gold: 320, wood: 180, workers: 4 },
        reward: { medals: 2 },
        heroUnlock: 'cleric',
    }),
    Object.assign({}, base, {
        id: 10, name: '辎重护送', variant: '商路护送',
        brief: '护送补给车抵达商路关隘，击退沿途伏兵；不必摧毁敌寨。',
        objective: { type: 'escort', target: 'pass', hp: 760, speed: 60, guardRadius: 210 },
        tip: '辎重车会沿商路向东往关隘慢移，英雄或士兵进入车队附近才会继续前进；关隘外圈有敌军地雷，带上工程师可拆除，也可自己布雷封路。前哨仍可拆以减负，但本关胜负只看车辆是否活着抵达关隘。',
        fieldTraps: { anchor: 'pass', team: 'enemy', count: 5, ring: 200, damage: 40 },
        waves: { at: [35, 88, 145], sizes: [4, 5, 5] },
        enemy: { hpMul: 1.35, attackMul: 1.15, outpostHp: 1350, nestHp: 2600, outpostGuard: 2, nestGuard: 1 },
        start: { gold: 270, wood: 130, workers: 3 },
        reward: { medals: 1 },
    }),
    Object.assign({}, base, {
        id: 11, name: '河谷突围', variant: '撤往遗迹',
        brief: '带英雄与部队撤至商路遗迹；不必摧毁敌寨。',
        objective: { type: 'evacuate', target: 'ruins', radius: 170, minPresence: 2, graceSeconds: 150 },
        tip: '南面泥沼会拖慢追兵；沿商路往西撤到「商路遗迹」。英雄与至少一名战斗部队进入遗迹范围即胜利。王城若陷落，须在限时内完成撤离。袭扰波次会加压，但拆前哨不能替代本关目标。',
        waves: { at: [40, 95, 155], sizes: [4, 5, 6] },
        enemy: { hpMul: 1.4, attackMul: 1.18, outpostHp: 1400, nestHp: 2700, outpostGuard: 3, nestGuard: 1 },
        start: { gold: 260, wood: 120, workers: 3 },
        reward: { medals: 1 },
    }),
    Object.assign({}, base, {
        id: 12, name: '遗迹试炼', variant: '英雄试炼',
        brief: '率少量部队击败试炼教官；不可招兵扩编。',
        objective: { type: 'trial', cap: 3, maxWorkers: 0, guards: 2, bossLabel: '试炼教官' },
        tip: '开局只有盾兵与弓手各一名（编制上限 3）。商路遗迹附近有试炼教官与两名护卫，击败教官即胜。本关不可训练或征召新兵，城主也不会自动扩编；不必拆敌寨。英雄倒地且部队全灭则试炼失败。',
        waves: { at: [], sizes: [] },
        enemy: { hpMul: 1.28, attackMul: 1.15, outpostHp: 2200, nestHp: 3200, outpostGuard: 0, nestGuard: 0 },
        start: { gold: 40, wood: 20, workers: 0 },
        startUnits: ['shield', 'archer'],
        reward: { medals: 1 },
    }),
    Object.assign({}, base, {
        id: 13, name: '关隘扩建', variant: '占领扩建',
        brief: '占下商路关隘并落成一座分点工事，驻军顶住反扑；不必摧毁敌寨。',
        objective: { type: 'fortify', target: 'pass', seconds: 70 },
        tip: '英雄或士兵站进京商路关隘圈内即可占领；占下后在「分点建筑」为关隘选定箭塔、兵营或拒马，城主会施工。工事建成即触发敌军反扑，点内留兵且不被打断时开始守备计时；拆前哨不能代替本关目标。',
        waves: { at: [28, 82, 138], sizes: [4, 5, 6], raidKeep: 1, stage: 'outpost' },
        enemy: { hpMul: 1.32, attackMul: 1.14, outpostHp: 1380, nestHp: 2650, outpostGuard: 2, nestGuard: 1 },
        start: { gold: 280, wood: 140, workers: 3 },
        reward: { medals: 1 },
    }),
    Object.assign({}, base, {
        id: 14, name: '双线守备', variant: '多点坚守',
        brief: '同时守住矿点与关隘驻军计时；不必摧毁敌寨。',
        objective: { type: 'multihold', posts: ['mine', 'pass'], seconds: 72 },
        tip: '矿点与关隘都要留兵：任一分点失守会重置守备计时。两线都占稳后才会开始反扑波次。',
        waves: { at: [32, 86, 140], sizes: [4, 5, 5], raidKeep: 1, stage: 'outpost' },
        enemy: { hpMul: 1.3, attackMul: 1.12, outpostHp: 1360, nestHp: 2620, outpostGuard: 2, nestGuard: 1 },
        start: { gold: 270, wood: 130, workers: 3 },
        reward: { medals: 1 },
    }),
    Object.assign({}, base, {
        id: 15, name: '遗迹首领', variant: '首领 Raid',
        brief: '击败商路遗迹的边防统领；不必摧毁敌寨。',
        objective: { type: 'raid', bossLabel: '边防统领', guards: 3, bossHpMul: 1.3 },
        tip: '统帅与护卫守在遗迹附近；拆掉前哨可减轻压力，但胜负只看首领是否被击败。',
        waves: { at: [50, 110], sizes: [3, 4] },
        enemy: { hpMul: 1.28, attackMul: 1.14, outpostHp: 1300, nestHp: 2550, outpostGuard: 2, nestGuard: 0 },
        start: { gold: 260, wood: 120, workers: 3 },
        reward: { medals: 1 },
    }),
    Object.assign({}, base, {
        id: 16, name: '备战整肃', variant: '经济运营',
        brief: '在反扑下把金币/木材/编制拉到战备档位。',
        objective: {
            type: 'economy',
            thresholds: { gold: 380, wood: 220, cap: 18 },
            seconds: 0,
        },
        tip: '工人持续采运；城主补兵与科技。达成金币与木材门槛且编制满 18 名战斗部队，并击退全部反扑后告捷。',
        waves: { at: [35, 90, 150], sizes: [4, 5, 6] },
        enemy: { hpMul: 1.25, attackMul: 1.1, outpostHp: 1280, nestHp: 2500, outpostGuard: 2, nestGuard: 1 },
        start: { gold: 180, wood: 90, workers: 3 },
        reward: { medals: 1 },
    }),
    Object.assign({}, base, {
        id: 17, name: '夜袭奇袭', variant: '伏击',
        brief: '低调拆掉前哨；警报拉满会遭大军反扑。',
        objective: { type: 'ambush', target: 'outpost', alarmMax: 100 },
        fog: 'dense',
        tip: '浓雾利于接敌，但敌军一旦在视野内盯住你会抬高警报。趁警报未满先拆前哨；拆主寨不算胜利。',
        waves: { at: [60, 120], sizes: [3, 4] },
        enemy: { hpMul: 1.22, attackMul: 1.12, outpostHp: 1250, nestHp: 2480, outpostGuard: 3, nestGuard: 0 },
        start: { gold: 240, wood: 110, workers: 2 },
        reward: { medals: 1 },
    }),
];

// 九关附带的支线（章节）目标：与 LEVELS 同序，只属于铁冠默认战役的配置；
// 新阵营在各自 faction.config.campaign.sideMissions 里提供，不再从系统代码里按 levelId 写死。
export const CHAPTER_SIDE_MISSIONS = [
    ['商路清野', '带至少一名士兵护送至商路补给点。', 'visit', { food: 24 }],
    ['矿点争夺', '占领矿点并让运输哨有士兵驻留20秒。', 'mine-hold', { stone: 30 }],
    ['浓雾夜袭', '英雄侦察到夜袭碑，并由士兵护送会合。', 'scout', { gold: 40 }],
    ['坚守三刻', '保住王城，并将机动部队留在救援点20秒。', 'rescue', { food: 36 }],
    ['断桥', '由浅滩绕到东岸，英雄与士兵共同抵达。', 'ford', { wood: 40 }],
    ['双线', '夺取外矿与林场，建立双线补给。', 'two-posts', { stone: 36 }],
    ['高地', '英雄与士兵共同到达崖顶侦察台。', 'high', { gold: 55 }],
    ['铁壁', '占领外矿，并让补给点持续有兵20秒。', 'mine-hold', { food: 40 }],
    ['王庭决战', '击败末波敌将；前哨与主寨分别指挥进攻。', 'commander', { gold: 60 }],
    ['辎重护送', '车辆抵达关隘后，英雄带兵与车队会合一次。', 'visit', { wood: 45 }],
    ['河谷突围', '英雄与士兵在遗迹完成会合（章节地标）。', 'visit', { gold: 50 }],
    ['遗迹试炼', '试炼中英雄至少发动一次主技能（计策栏可见）。', 'scout', { wood: 36 }],
    ['关隘扩建', '关隘工事建成后，英雄与士兵在关隘会合一次。', 'visit', { stone: 42 }],
    ['双线守备', '矿点与关隘同时有兵驻守 15 秒。', 'mine-hold', { food: 44 }],
    ['遗迹首领', '英雄参与击败边防统领。', 'commander', { gold: 55 }],
    ['备战整肃', '达成战备门槛后保留至少 1 名士兵护矿 15 秒。', 'mine-hold', { wood: 48 }],
    ['夜袭奇袭', '警报未拉满时拆前哨，并在遗迹会合。', 'visit', { gold: 52 }],
];

export function levelById(id) {
    return LEVELS.find(level => level.id === id) || LEVELS[0];
}

export function talentEffectList(owned) {
    const list = [];
    TALENT_TREE.forEach(line => line.nodes.forEach(node => {
        if (owned && owned.indexOf(node.id) !== -1) list.push(node.effect);
    }));
    return list;
}

export function relicEffectList(equipped) {
    const list = [];
    RELICS.forEach(relic => {
        if (equipped && equipped.indexOf(relic.id) !== -1) list.push(relic.effect);
    });
    return list;
}

// R4 城内发展：玩家只选发展纲领，主城升级、建筑与三线科技由城主按前置自己排。
// 资源沿用真实金木物流（木料为主、金币为辅），工期与前置都写在这里，不在系统里另写数值。
export const DEVELOP_RULES = {
    // 开局先补兵与招工，过了这段秒数城主才开始排建设。
    startSeconds: 60,
    // 建造位：按主城等级给同时在建设的工程数（1 级 1 位，2 级 2 位，3 级 3 位）。
    buildSlots: [1, 2, 3],
    // R4-2 建造队列：主城营建开局就有、什么都能建；工匠区在主城 2 级开一条、3 级再开一条，只做科技研究。
    // 开启等级与 buildSlots 对得上（1 / 2 / 3 位），旧档按主城等级直接换算，不额外写存档字段。
    lanes: [
        { id: 'keep', name: '主城营建', unlockKeep: 1, kinds: ['tech', 'keep', 'subbase', 'pointbuild', 'upgrade'] },
        { id: 'workshop', name: '工匠区', unlockKeep: 2, kinds: ['tech'] },
        { id: 'workshop', name: '工匠区', unlockKeep: 3, kinds: ['tech'] },
    ],
    // 手动退单：开工时已付款，取消时按原价全额退回，进度作废；应急打断保留进度、不退款。
    cancelRefund: 1,
};

// R4-4 七级城主调度：同一份优先序给台账供数，只有 P0 能打断已开工的任务，其余一律排队。
export const DEVELOP_LADDER = [
    { tier: 'P0', name: '王城告警', note: '王城遇袭时屏幕暗红告警提醒；机动部队继续跟随英雄，不自动回防' },
    { tier: 'P1', name: '守备补足', note: '先把主城与分基地的守备额度补满，永远优先于机动' },
    { tier: 'P2', name: '经济底盘', note: '招工与伐木、采金、采石、收粮跟上当前阶段' },
    { tier: 'P3', name: '纲领前置', note: '按玩家选的发展纲领排三线科技' },
    { tier: 'P4', name: '机动补足', note: '基础科技与工人齐了再补外派兵' },
    { tier: 'P5', name: '分基地投资', note: '主城过了阶段目标、资源有盈余才投已占的分基地' },
    { tier: 'P6', name: '升级精修', note: '主城升级这类长期精修，排在分基地投资之后' },
];

// P5 分基地投资：只投已经占下的分基地（银脉矿点）。付掉成本后还要留一半，避免把补兵的钱花光；
// 效果只加强外矿（多留工人、每袋金币更值钱），不恢复被动收入。
export const SUBBASE_RULES = {
    id: 'mine-expand', name: '矿点扩建',
    cost: { gold: 40, wood: 80 },
    seconds: 15,
    surplus: 1.5,
    minKeepLevel: 2,
    extraSlots: 2,
    bonusAdd: 0.25,
    brief: '外矿多容纳 2 名工人，每袋金币 +25%',
};

// R5-2 第二片：分基地投资按点给——占下的分点由城主按阶段、盈余和建造位各投自己的工程，
// 能力只在真建成后才生效（没建成前什么都没变）。三处都是主城 2 级（过了阶段目标）才投，
// 资源到成本 1.5 倍才动手；主城 2 级起有两条建造位，分基地工事占主城营建位、科技走工匠区。
export const SUBBASE_WORKS = [
    {
        kind: 'mine', id: SUBBASE_RULES.id, name: SUBBASE_RULES.name,
        cost: SUBBASE_RULES.cost, seconds: SUBBASE_RULES.seconds,
        surplus: SUBBASE_RULES.surplus, minKeepLevel: SUBBASE_RULES.minKeepLevel,
        brief: SUBBASE_RULES.brief,
    },
    {
        kind: 'lumberCamp', id: 'lumber-expand', name: '林场扩建',
        cost: { gold: 30, wood: 60 }, seconds: 15, surplus: 1.5, minKeepLevel: 2,
        brief: '每趟木材再 +25%（与已占林场合起来 +50%）',
    },
    {
        kind: 'pass', id: 'pass-works', name: '关隘工事',
        cost: { gold: 35, wood: 50 }, seconds: 15, surplus: 1.5, minKeepLevel: 2,
        brief: '之后出动的敌军行军再慢 20%（合起来 -36%）',
    },
];

export function subBaseWork(id) {
    return SUBBASE_WORKS.find(item => item.id === id) || null;
}

// R5-1 点位种类：商路遗迹是一次性探索点。位置来自同一 Scene 文档的 ruins 节点，
// 英雄本人靠近（或派非工人士兵在场）即计入探明人数；英雄独自搜也算，不进攻城/被拆判定。
export const RUINS_RULES = {
    id: 'ruins',
    name: '商路遗迹',
    presenceRadius: 240,
    reward: { gold: 60, stone: 30 },
};

// R5-1 第二个点位：河湾林场。英雄靠近或非工人部队在场就能推占领进度（英雄可独自占下）；
// 占下来后每趟木材 +25%，仍要工人真砍真背，不恢复被动收入。
export const LUMBER_RULES = {
    id: 'lumber-camp',
    name: '河湾林场',
    captureRadius: 180,
    captureRate: 0.08,
    bonusAdd: 0.25,
    // R5-2：林场扩建建成后，每趟木材再加这一份（仍要工人真砍真背）。
    worksAdd: 0.25,
};

// R5-1 第三个点位：商路关隘。占下来后，之后出动的敌军行军速度 -20%（防守价值）。
// 同样英雄靠近或非工人部队在场就能推占领进度，英雄可独自占下。
export const PASS_RULES = {
    id: 'pass',
    name: '商路关隘',
    captureRadius: 180,
    captureRate: 0.08,
    enemySpeedMul: 0.8,
    // R5-2：关隘工事建成后，之后出动的敌军行军再乘这一档（合起来 -36%）。
    worksMul: 0.8,
};

// R5-3 分点守备：矿点、关隘、林场占下来后都能单独设守备额度，并单独选「就近支援」或「死守」。
// 额度只从同一份总编制里分（王城守备＋各分点守备＋机动＝总编制），不会凭空多出兵；
// 死守只在分点占领范围内出手，不追出去；就近支援出手范围更大，还会去救分点附近被围的己方单位。
export const POINT_GUARD_RULES = {
    posts: [
        { kind: 'mine', role: 'mine', name: '矿点守备', short: '矿点', max: 5, localTroop: 'shield' },
        { kind: 'pass', role: 'pass', name: '关隘守备', short: '关隘', max: 5, localTroop: 'archer' },
        { kind: 'lumberCamp', role: 'lumber', name: '林场守备', short: '林场', max: 5, localTroop: 'shield' },
    ],
    // R5-3 当地招募：占下的分点各有一个本地招兵队列（一次只招 1 名，不占主城兵营队列），
    // 出兵时间按该兵种主城训练的 1.25 倍算，但出生就在分点旁，省掉从王城走过去的路。
    // 每个分点基础最多驻守 5 名；建成兵营后 +2，硬上限同步放到 7，不顶破兵营的上限。
    maxPerPost: 7,
    localSecondsMul: 1.25,
    holdLeash: 190,
    supportLeash: 420,
    supportRadius: 520,
    rescueRange: 160,
    defaultMode: 'support',
    modes: [
        { id: 'support', name: '就近支援', brief: '打分点 420 像素内的敌人，还会去救分点周围被围的己方单位' },
        { id: 'hold', name: '死守', brief: '只在分点占领范围内出手，不追出去也不去救别处' },
    ],
};

export function pointGuardPost(kind) {
    return POINT_GUARD_RULES.posts.find(post => post.kind === kind) || null;
}

export function pointGuardPostByRole(role) {
    return POINT_GUARD_RULES.posts.find(post => post.role === role) || null;
}

// R5-3 分点建筑偏好：占下的分点可以各建一座自选工事——玩家选类型（箭塔 / 兵营 / 拒马），
// 城主按阶段与盈余动工，只有真建成后才生效；一座分点只建一座，工事跟着点位走
// （分点不在手里就失效，再占回来照样在）。三种工事的数值只写在这里，系统、面板共用一份。
export const POINT_BUILD_RULES = {
    surplus: 1.5,
    minKeepLevel: 2,
    barracksCapBonus: 2,
    towerRange: 260,
    towerDamage: 22,
    towerInterval: 1.6,
    barricadeRadius: 220,
    barricadeSlow: 0.65,
    choices: [
        { id: 'tower', name: '箭塔', cost: { gold: 25, wood: 60, stone: 25 }, seconds: 15, brief: '分点旁落成箭塔，自动射击分点 260 像素内的敌兵（22 伤害 / 1.6 秒）' },
        { id: 'barracks', name: '兵营', cost: { gold: 30, wood: 100, stone: 15 }, seconds: 20, brief: '该分点守备上限 +2，本地招兵按主城同价（不再慢 25%）' },
        { id: 'barricade', name: '拒马', cost: { gold: 20, wood: 70 }, seconds: 12, brief: '分点 220 像素内的敌军行军速度 ×0.65' },
    ],
};

export function pointBuildChoice(id) {
    return POINT_BUILD_RULES.choices.find(item => item.id === id) || null;
}

/** 地图地雷/陷阱：敌军布雷区由关卡 fieldTraps 配置；工程师可布己方雷并拆除敌雷。 */
export const FIELD_TRAP_RULES = {
    playerMine: {
        radius: 26, triggerRadius: 22, damage: 52, maxPerEngineer: 3,
        laySeconds: 2.6, interval: 9, cost: { gold: 10, wood: 6 },
    },
    enemyTrap: { radius: 28, triggerRadius: 24, damage: 42 },
};

// 王城箭塔：玩家在面板上点「修箭塔」立刻落成，城防科技第一格「箭塔」建成的也是同一座塔
// （谁先落成都算数：手动建过之后科技那一格自动记为已完成，不重复扣费）。
// 成本、耐久与射击数值只写在这里，系统与面板共用一份。
export const KEEP_TOWER_RULES = {
    id: 'tower', name: '箭塔',
    cost: { gold: 60, wood: 100 },
    hp: 500, radius: 60,
    offset: { x: 190, y: -40 },
    range: 260, damage: 22, interval: 1.6,
    brief: '自动射击王城 260 像素内最近的敌兵（22 伤害 / 1.6 秒）',
};

// R4 余项：主城 3 级解锁「兵种升级Ⅰ」。这是 P6 精修里的第二件长期活：钱由城主自己排，
// 只在这一秒生效 —— 已在场的兵立刻涨，之后新练的、本地招兵的兵都按新档生成（走同一份 bonus）。
// 数值写在配置里，系统、面板与读数共用一份。
export const UNIT_UPGRADE_RULES = {
    id: 'unit-upgrade-1',
    name: '兵种升级Ⅰ',
    minKeepLevel: 3,
    cost: { gold: 60, wood: 160, stone: 40 },
    seconds: 35,
    attackMul: 0.1,
    healthMul: 0.2,
    brief: '全部兵种生命 +20%、攻击 +10%（已在场的兵立刻生效，之后新练的也按新档）',
    // 15 号规划 §5.1：二阶进阶（老兵 → 精锐）。顶层字段保留为第一段兼容别名。
    steps: [
        { id: 'unit-upgrade-1', name: '兵种升级Ⅰ · 老兵', tier: '老兵', minKeepLevel: 3, cost: { gold: 60, wood: 160, stone: 40 }, seconds: 35, attackMul: 0.1, healthMul: 0.2, brief: '全部兵种晋升老兵：生命 +20%、攻击 +10%（已在场立刻生效，之后新练同档）' },
        { id: 'unit-upgrade-2', name: '兵种升级Ⅱ · 精锐', tier: '精锐', minKeepLevel: 3, cost: { gold: 110, wood: 260, stone: 90 }, seconds: 50, attackMul: 0.15, healthMul: 0.25, brief: '全部兵种晋升精锐：生命再 +25%、攻击再 +15%（已在场立刻生效，之后新练同档）' },
    ],
};

// R5-6 可破坏环境第一切片：挡路的岩石。商路落石堆挡在路上，英雄普攻 4 下（30×4=120）能砸开；
// 商路巨岩砸不动，只能绕。采石用的两块资源岩石仍是工人真采的资源点，不在这一份规则里。
export const ROCK_OBSTACLE_RULES = {
    breakHp: 120,
    solidFeedbackInterval: 1.2,
};

// 任务伐倒耐久独立于420木储量；敌军沿用原攻击和间隔，伐倒不直接入库。
export const TREE_OBSTACLE_RULES = {
    breakHp: 80,
    missionReach: 280,
};

// R5-6 第四项：高度修正视野。站上同一份 terrain.high 高地就看得更远——
// 英雄 +2 格（5→7 格，每格 48 像素）、己方单位 +1 格（3→4）、己方建筑 +1 格（5→6）。
// 只改迷雾半径，不改锁敌、不改对方视野，也不额外画一套地形。
export const FOG_RULES = {
    highHeroBonus: 2,
    highAllyBonus: 1,
    highBaseBonus: 1,
};

// R5-6 第五项：敌军锁敌边界。敌军只能用自己看得见的距离锁目标（210 像素，与英雄 5 格视野同量级），
// 站上高地看得更远（240）；以前不论看不看得见都硬性追 300 像素。
export const ENEMY_SIGHT_RULES = {
    base: 210,
    high: 240,
    denseFogMul: 0.7,
};

// 野怪（中立怪）警戒/脱战口径（魔兽式）：在巢边警戒半径内可追击；一旦被带出巢穴半径，
// 立即脱战并走回原地，回巢途中即使目标又进入范围也不再折返追击，到达巢穴后才重新警戒。
export const NEUTRAL_RAID_RULES = { guardRadius: 150, leashRadius: 260, arriveRadius: 24 };
// 意图锁：已锁目标后，短时间内即使暂时丢视线/略微出界也继续追，避免在警戒边界反复拉扯。
// 脱离倒计时（秒）；锁定期内目标仍在视野则刷新。超出 home 游离半径时再按比例放宽。
export const ENEMY_CHASE_LOCK = { holdSeconds: 1.2, leashMul: 1.35 };

// R5-5 第二切片：悬崖与斜坡。悬崖是绝对阻挡——寻路、部队、工人、敌军走路都过不去；
// 只有带位移的英雄技能（枪骑「铁骑破阵」、骑士统领「破军冲锋」）能翻过一道崖。
// 崖台只有留出的斜坡口能上下，上坡慢两成。数值只放这里，系统、面板和寻路读同一份。
export const CLIFF_RULES = {
    rampSpeed: 0.8,
    cliffNoticeInterval: 2,
    vaultRange: 96,
};

// 泥沼：走进去就拖慢行军，人和敌军用同一份倍率；不像深水或悬崖那样直接拦住去路。
// 每关的泥沼区写在 Scene 文档里（campaign-terrain 节点），这里只放规则数值。
export const MUD_RULES = {
    speedMul: 0.6,
};

// R5-5 两栖与泅渡：只有会水的兵种（UNIT_TYPES 里带 swim 的）能进深水，
// 水里是泅渡，速度 45%——比浅滩（70%）还慢，也不收走浅滩与木桥的走法。
export const AMPHIBIOUS_RULES = {
    deepSpeed: 0.45,
};

export const DEVELOP_PLANS = [
    { id: 'balanced', name: '均衡推进', brief: '三条线轮流各点一格' },
    { id: 'military', name: '军事优先', brief: '先军备，再城防，最后民生' },
    { id: 'defense', name: '城防优先', brief: '先城防，再军备，最后民生' },
    { id: 'economy', name: '经济优先', brief: '先民生，再军备，最后城防' },
];

// 石料（stone）：军备与城防的土木工程要用石头，由工人从地图上的岩石采凿运回；民生木构不用石。
export const TECH_LINES = [
    {
        id: 'arms', name: '军备',
        nodes: [
            { id: 'arms-1', name: '兵营', cost: { gold: 30, wood: 100, stone: 15 }, seconds: 20, brief: '训练队列 +1，可同时练两队' },
            // R5-4：船坞解锁涉水佣兵（两栖）。排在兵营之后、马廐之前，第 1 关就能把水塘用起来。
            { id: 'arms-wader', name: '船坞', cost: { gold: 40, wood: 120, stone: 20 }, seconds: 25, brief: '解锁涉水佣兵：会泅渡深水，陆上照常走' },
            // 马廐沿用稳定 id（arms-stable），不占用旧 arms-2/arms-3，旧档的淬火/军旗仍指向同一格。
            { id: 'arms-stable', name: '马廐', cost: { gold: 45, wood: 140, stone: 30 }, seconds: 35, brief: '解锁游骑：跑得快，适合追击、清野与护送英雄' },
            { id: 'arms-2', name: '淬火', cost: { gold: 40, wood: 150, stone: 20 }, seconds: 30, brief: '部队攻击 +15%' },
            { id: 'arms-3', name: '军旗', cost: { gold: 50, wood: 180, stone: 40 }, seconds: 40, brief: '英雄攻击 +12%' },
        ],
    },
    {
        id: 'defense', name: '城防',
        nodes: [
            { id: 'defense-1', name: '箭塔', cost: { gold: 25, wood: 60, stone: 25 }, seconds: 15, brief: '王城旁落成箭塔，自动射击靠近的敌兵' },
            { id: 'defense-militia', name: '义勇所', cost: { gold: 30, wood: 90, stone: 20 }, seconds: 20, brief: '解锁民兵：把待命工人紧急武装守城' },
            { id: 'defense-2', name: '寨墙', cost: { gold: 35, wood: 120, stone: 35 }, seconds: 30, brief: '王城生命 +25%' },
            { id: 'defense-3', name: '修补队', cost: { gold: 40, wood: 140, stone: 30 }, seconds: 30, brief: '王城附近没敌人时缓慢自修' },
            { id: 'defense-engineer', name: '工兵队', cost: { gold: 45, wood: 120, stone: 35 }, seconds: 35, brief: '解锁工程师：靠近受损友方建筑时修理' },
        ],
    },
    {
        id: 'economy', name: '民生',
        nodes: [
            { id: 'economy-1', name: '民居', cost: { gold: 20, wood: 90 }, seconds: 15, brief: '工人上限 +2' },
            { id: 'economy-2', name: '税所', cost: { gold: 30, wood: 110 }, seconds: 25, brief: '每趟采金 +15%' },
            { id: 'economy-3', name: '粮仓', cost: { gold: 35, wood: 130 }, seconds: 30, brief: '每趟运回的口粮 +25%' },
        ],
    },
    // V1.1 军备精研：主城 3 级后开放，解锁长枪兵 / 教士 / 投石车；不参与 V0.5 基线科技排序。
    {
        id: 'arms-advanced', name: '军备精研', gateKeep: 3,
        nodes: [
            { id: 'arms-spear', name: '长枪架', cost: { gold: 55, wood: 130, stone: 30 }, seconds: 30, brief: '解锁长枪兵：反骑列阵，命中骑兵减速' },
            { id: 'arms-abbey', name: '修道院', cost: { gold: 70, wood: 140, stone: 35 }, seconds: 35, brief: '解锁教士：驱散减益并祝福身边友军加攻' },
            { id: 'arms-siege', name: '攻城坊', cost: { gold: 90, wood: 170, stone: 60 }, seconds: 45, brief: '解锁投石车：范围溅射拆建筑，不能对空' },
            { id: 'arms-knight', name: '重装马场', cost: { gold: 75, wood: 160, stone: 40 }, seconds: 38, brief: '解锁骑士：重装骑兵冲锋，可被长枪反制' },
            { id: 'arms-scout', name: '斥候哨', cost: { gold: 50, wood: 110, stone: 25 }, seconds: 28, brief: '解锁斥候：移速快、视野广，可探隐形（接口）' },
            { id: 'arms-ram', name: '破城槌坊', cost: { gold: 85, wood: 150, stone: 55 }, seconds: 40, brief: '解锁破城锤：近战专拆建筑，几乎不打人' },
            { id: 'arms-pyromancer', name: '烈焰学院', cost: { gold: 78, wood: 150, stone: 45 }, seconds: 38, brief: '解锁火法：魔法远程，命中留下灼烧火区' },
            { id: 'arms-warlock', name: '咒术尖塔', cost: { gold: 82, wood: 140, stone: 50 }, seconds: 40, brief: '解锁术士：腐咒持续伤害并削弱受治疗' },
        ],
    },
];

// 主城升级：编制上限与 battle.formationLimits 的 12/20/28 对齐。
// 设计初稿为 150 木 + 80 金 + 90 秒；首章实测里金币紧，不下调金价与工期就永远升不上去。
export const KEEP_UPGRADES = [
    { level: 2, cost: { gold: 40, wood: 120, stone: 20 }, seconds: 75, cap: 20, brief: '编制上限 20 名，王城更结实' },
    { level: 3, cost: { gold: 80, wood: 240, stone: 50 }, seconds: 120, cap: 28, brief: '编制上限 28 名，王城更结实' },
];

// 王城聚落：每个科技节点落成后都在王城旁长出实体建筑，带血量、血条，可被敌方拆毁。
// ring 决定落在王城几层环上；size 是建筑体型档位（主城 > 兵营/马廐 > 民居/作坊）。
export const SETTLEMENT_RING_RADII = { inner: 215, mid: 325, outer: 430 };

export const SETTLEMENT_BUILDINGS = {
    'arms-1': {
        kind: 'barracks', name: '兵营', ring: 'mid', angle: 38, w: 140, h: 136, radius: 62, hp: 420,
        brief: '兵营：训练队列 +1，成队训练两队',
    },
    'arms-wader': {
        kind: 'dock', name: '船坞', ring: 'mid', angle: 142, w: 140, h: 122, radius: 58, hp: 380,
        brief: '船坞：解锁涉水佣兵（可泅渡深水）',
    },
    'arms-stable': {
        kind: 'stable', name: '马廐', ring: 'mid', angle: -36, w: 132, h: 124, radius: 56, hp: 380,
        brief: '马廐：解锁游骑',
    },
    'arms-2': {
        kind: 'forge', name: '锻造铺', ring: 'mid', angle: 76, w: 110, h: 110, radius: 48, hp: 300,
        brief: '锻造铺：部队攻击 +15%',
    },
    'arms-3': {
        kind: 'banner', name: '军旗台', ring: 'inner', angle: 90, w: 78, h: 128, radius: 42, hp: 260,
        brief: '军旗台：英雄攻击 +12%',
    },
    'defense-1': {
        kind: 'tower', name: '箭塔', ring: 'inner', angle: 0, w: 90, h: 140, radius: 60, hp: 500,
        brief: '箭塔：自动射击靠近的敌兵',
    },
    'defense-2': {
        kind: 'wall', name: '寨墙', ring: 'inner', angle: 45, count: 4, w: 96, h: 64, radius: 44, hp: 260,
        brief: '寨墙：王城生命 +25%，四段围墙落地可被拆',
    },
    'defense-militia': {
        kind: 'militiaHall', name: '义勇所', ring: 'mid', angle: -120, w: 100, h: 104, radius: 48, hp: 320,
        brief: '义勇所：解锁民兵（工人紧急武装）',
    },
    'defense-3': {
        kind: 'repairShop', name: '维修棚', ring: 'mid', angle: -82, w: 104, h: 100, radius: 48, hp: 300,
        brief: '维修棚：王城附近没敌人时缓慢自修',
    },
    'defense-engineer': {
        kind: 'engineerYard', name: '工兵队', ring: 'mid', angle: -150, w: 108, h: 100, radius: 50, hp: 340,
        brief: '工兵队：解锁工程师（修理友方建筑）',
    },
    'economy-1': {
        kind: 'house', name: '民居', ring: 'outer', angle: 126, w: 104, h: 108, radius: 50, hp: 300,
        brief: '民居：工人上限 +2',
    },
    'economy-2': {
        kind: 'taxOffice', name: '税所', ring: 'outer', angle: 164, w: 100, h: 104, radius: 48, hp: 300,
        brief: '税所：每趟采金 +15%',
    },
    'economy-3': {
        kind: 'granary', name: '粮仓', ring: 'outer', angle: -122, w: 112, h: 106, radius: 52, hp: 360,
        brief: '粮仓：每趟运回的口粮 +25%',
    },
    // V1.1 军备精研聚落建筑：落成后在王城 Rings 上长出实体，可被拆毁并按半价重修。
    'arms-spear': {
        kind: 'spearRack', name: '长枪架', ring: 'inner', angle: -42, w: 96, h: 104, radius: 44, hp: 320,
        brief: '长枪架：解锁长枪兵（反骑列阵）',
    },
    'arms-abbey': {
        kind: 'abbey', name: '修道院', ring: 'outer', angle: -60, w: 116, h: 124, radius: 54, hp: 360,
        brief: '修道院：解锁教士（驱散减益与祝福）',
    },
    'arms-siege': {
        kind: 'siegeWorkshop', name: '攻城坊', ring: 'outer', angle: -160, w: 132, h: 118, radius: 58, hp: 420,
        brief: '攻城坊：解锁投石车（范围攻城）',
    },
    'arms-knight': {
        kind: 'knightHall', name: '重装马场', ring: 'mid', angle: -10, w: 124, h: 118, radius: 54, hp: 380,
        brief: '重装马场：解锁骑士',
    },
    'arms-scout': {
        kind: 'scoutPost', name: '斥候哨', ring: 'outer', angle: 108, w: 92, h: 108, radius: 44, hp: 300,
        brief: '斥候哨：解锁斥候',
    },
    'arms-ram': {
        kind: 'ramYard', name: '破城槌坊', ring: 'outer', angle: -200, w: 128, h: 112, radius: 56, hp: 400,
        brief: '破城槌坊：解锁破城锤',
    },
    'arms-pyromancer': {
        kind: 'pyromancerAcademy', name: '烈焰学院', ring: 'outer', angle: -28, w: 118, h: 118, radius: 52, hp: 340,
        brief: '烈焰学院：解锁火法（落地火区）',
    },
    'arms-warlock': {
        kind: 'warlockSpire', name: '咒术尖塔', ring: 'mid', angle: 118, w: 96, h: 132, radius: 48, hp: 320,
        brief: '咒术尖塔：解锁术士（腐咒 DoT）',
    },
};

export const SETTLEMENT_KINDS = Object.keys(SETTLEMENT_BUILDINGS).map(id => SETTLEMENT_BUILDINGS[id].kind)
    .filter((kind, index, list) => list.indexOf(kind) === index);

export const REBUILD_RULES = {
    // 被拆毁的聚落建筑留废墟标记，玩家按原科技成本的这一比例重修（立即落成）。
    costRatio: 0.5,
};

// 中立功能建筑：商店、雇佣兵营地可争夺（沿用矿点占领节奏），恢复泉水对双方开放且不设占领。
export const MARKET_RULES = {
    id: 'market', kind: 'market', name: '中立商店',
    captureRadius: 180, captureRate: 0.08, w: 116, h: 112, radius: 58, hp: 900,
    brief: '占下后用金币购买局内消耗品',
    items: [
        { id: 'heal-potion', name: '回血药剂', short: '回血', icon: 'images/items/item_potion.webp', cost: { gold: 35 }, amount: 0.45, brief: '英雄立刻回复 45% 生命' },
        { id: 'haste-scroll', name: '攻速卷轴', short: '攻速', icon: 'images/items/item_haste_scroll.webp', cost: { gold: 40 }, seconds: 20, attackSpeedAdd: 0.25, brief: '20 秒内英雄普攻间隔 -20%' },
        { id: 'recall-scroll', name: '回城卷轴', short: '回城', icon: 'images/items/item_recall_scroll.webp', cost: { gold: 30 }, brief: '立刻回城并回满生命' },
        { id: 'scout-eye', name: '侦察眼', short: '侦察', icon: 'images/items/item_scout_eye.webp', cost: { gold: 25 }, seconds: 30, radius: 900, brief: '30 秒内照亮英雄周围大范围战场' },
    ],
};

export const MERCENARY_RULES = {
    id: 'mercenaryCamp', kind: 'mercenaryCamp', name: '雇佣兵营地',
    captureRadius: 180, captureRate: 0.08, w: 124, h: 116, radius: 60, hp: 900,
    brief: '占下后花金币雇佣野外兵种，不占主城编制',
    maxSlots: 4,
    types: [
        {
            id: 'bandit', kind: 'bandit', name: '强盗步兵', art: 'shield', slots: 1,
            cost: { gold: 45 }, hp: 150, attack: 18, speed: 96, range: 38, interval: 1.15, radius: 12,
            brief: '近战前排，血厚于主城盾兵',
        },
        {
            id: 'crossbow', kind: 'crossbow', name: '弩手', art: 'crossbow', slots: 1,
            cost: { gold: 55 }, hp: 96, attack: 22, speed: 98, range: 142, interval: 1.5, radius: 10,
            // 表现/地形口径与原按 kind 写死的分支一致（高地射程 +15%、命中 arrow-hit、弩矢投射物）。
            highGroundRangeMul: 0.15, hitFx: 'arrow-hit', projectile: 'bolt',
            brief: '远程破甲火力，弩矢粗短',
        },
        {
            id: 'boar', kind: 'boar', name: '野猪骑', art: 'rider', slots: 2,
            cost: { gold: 75 }, hp: 170, attack: 24, speed: 128, range: 46, interval: 1.3, radius: 13,
            brief: '高速冲阵，占 2 个营地名额',
        },
    ],
};

export const SPRING_RULES = {
    id: 'spring', kind: 'spring', name: '恢复泉水',
    w: 108, h: 96, radius: 54, hp: 9999,
    auraRadius: 170,
    healPerSecond: 0.05,
    brief: '泉水范围内双方单位持续回复生命',
};

export function marketItem(id) {
    return MARKET_RULES.items.find(item => item.id === id) || null;
}

export function mercenaryType(id) {
    return MERCENARY_RULES.types.find(item => item.id === id) || null;
}

export function settlementBuildingForTech(id) {
    return SETTLEMENT_BUILDINGS[id] || null;
}

export function techNodeById(id) {
    for (const line of TECH_LINES) {
        const node = line.nodes.find(item => item.id === id);
        if (node) return Object.assign({ line: line.name }, node);
    }
    return null;
}
