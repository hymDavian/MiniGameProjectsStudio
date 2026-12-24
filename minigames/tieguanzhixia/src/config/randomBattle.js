// 随机对战规则与数值：随机地形、营寨、兵种与产出节奏都从这里读取，不写进玩法代码。
export const RANDOM_BATTLE = {
    map: { minWidth: 2520, maxWidth: 2920, minHeight: 1920, maxHeight: 2200, margin: 200 },
    enemyRange: { min: 1, max: 3, default: 2 },
    allyRange: { min: 0, max: 2, default: 1 },
    terrain: {
        rushes: [0, 1], rushWidth: 96, rushGap: 250,
        lakes: [1, 3], lakeSize: [250, 420], fordWidth: [125, 165],
        cliffs: [0, 2], cliffBand: [260, 420], cliffWidth: 76, cliffGap: 132,
        highs: [1, 2], highSize: [220, 330],
        muds: [2, 4], mudSize: [190, 300],
    },
    decor: { trees: [14, 22], rocks: [4, 8], clearRadius: 230 },
    structures: {
        playerKeep: { hp: 2600, w: 210, h: 210, radius: 130 },
        allyKeep: { hp: 1500, w: 180, h: 180, radius: 112 },
        enemyKeep: { hp: 1300, w: 180, h: 180, radius: 112 },
        outpost: { hp: 620, w: 160, h: 160, radius: 94 },
        tower: { hp: 460, w: 118, h: 150, radius: 78 },
    },
    defense: { interval: 2.2, range: 210, damage: 18 },
    production: { interval: 18, firstDelay: 10, playerCap: 8, allyCap: 7, enemyCap: 7 },
    // 敌方按兵种区分：步卒近战顶线、弓手远程、重卒血厚攻高但走得慢。
    // attackType / armorType 走共享攻防克制表（src/config/shared/combat.js）。
    enemyKinds: {
        grunt: { id: 'grunt', name: '步卒', attackType: 'normal', armorType: 'light', hp: 112, attack: 15, speed: 82, range: 42, interval: 1.25, radius: 12 },
        archer: { id: 'archer', name: '弓手', attackType: 'pierce', armorType: 'light', hp: 80, attack: 17, speed: 78, range: 150, interval: 1.5, radius: 11 },
        brute: { id: 'brute', name: '重卒', attackType: 'normal', armorType: 'heavy', hp: 190, attack: 23, speed: 70, range: 44, interval: 1.6, radius: 15 },
        // 敌医疗兵给附近受伤的敌兵回血；敌飞行兵只有我方远程兵、英雄与箭塔火力能打。
        medic: { id: 'medic', name: '医疗兵', attackType: 'magic', armorType: 'light', hp: 100, attack: 10, speed: 80, range: 56, interval: 1.5, radius: 12, heal: { radius: 170, amount: 12, interval: 1.5 } },
        flyer: { id: 'flyer', name: '飞行兵', attackType: 'pierce', armorType: 'air', hp: 86, attack: 16, speed: 108, range: 112, interval: 1.3, radius: 12, flying: true },
    },
    enemyOrder: ['grunt', 'archer', 'brute', 'medic', 'flyer'],
    aggro: { heroSquad: 320, structure: 300, unit: 260, hero: 250 },
    initial: { player: { shield: 3, archer: 2 }, ally: { shield: 2, archer: 2 }, enemy: 3 },
    // 玩家在随机对战里能做的战斗操作：军需、编制、守备、兵种配比、招募、箭塔与国王令。
    cap: 8,
    quota: { min: 0, max: 6, default: 2 },
    mix: { shield: 2, archer: 2, rider: 0, wader: 0, medic: 0, flyer: 0 },
    kingOrders: 2,
    supply: {
        start: { gold: 260, wood: 140, food: 26 },
        kill: { gold: 6 },
        structure: { gold: 45, wood: 30 },
    },
    // 采运经济：工人只在王城与已占分点干活，背回王城卸完货才入库；
    // 招兵、修塔与分点工事都从这份库存扣费，不再有白给的被动收入。
    economy: {
        workerBase: 3, workerMax: 7, capPerPoint: 1, hireSeconds: 14,
        keepSlots: 2, outerSlots: 2,
        // 王城城下：矿脉、农田与采石场量小但常在（靠近就能跑完一趟），林场没占下前也有一点城下伐木。
        keepLoad: 4, keepSeconds: 4, keepFoodLoad: 5, keepFoodSeconds: 3.2,
        keepWoodLoad: 3, keepWoodSeconds: 4, keepStoneLoad: 6, keepStoneSeconds: 5,
        // 已占分点：占下才有人来干活，单趟量更大。
        mineLoad: 12, mineSeconds: 2.5, woodLoad: 14, woodSeconds: 3, passLoad: 7, passSeconds: 2.6,
        stoneLoad: 16, stoneSeconds: 4,
        unloadSeconds: 0.75,
        // 占领加成只算在分点那一袋货上（数值沿用战役 LUMBER_RULES / 矿点加成）。
        mineBonus: 0.4, lumberBonus: 0.25,
    },
    // 城主自动发展：三条科技线（军备/城防/民生）按时间自己排、自己推进，玩家只能选纲领、
    // 用国王令插一票或用资源加速；节点名称、成本与工期直接读战役 TECH_LINES 的同一份配置。
    develop: {
        startSeconds: 25,
        lanes: ['主城营建', '工匠区'],
        accelerate: { gold: 40, cut: 0.5, minSeconds: 3 },
    },
    tower: { cost: { gold: 60, wood: 100 }, seconds: 12, limit: 2 },
    // 分点工事（只搬箭塔）：占下的野外点位旁可修一座箭塔，成本、工期与火力沿用战役
    // POINT_BUILD_RULES 那份塔（同一份配置），只是随机对战没有城主排程，由玩家在点位菜单直接下令施工。
    pointTower: { hp: 480, w: 74, h: 118, radius: 46, offset: { x: 118, y: -64 } },
    // 敌方波次反扑：每隔一段时间从某个敌方营寨压一波兵出来，逼玩家回防，而不是一路平推就打完。
    waves: { first: 40, interval: 46, size: [2, 3], maxAlive: 20 },
    // 野外可争夺点位：矿点 / 林场 / 关隘。占领半径与速率沿用战役 LUMBER_RULES / PASS_RULES 的口径，
    // 占下来才有收益，敌方兵在场就僵持，守军被清掉会掉回中立。
    points: {
        count: [2, 4],
        kinds: ['mine', 'lumberCamp', 'pass'],
        names: { mine: '银脉矿点', lumberCamp: '河湾林场', pass: '商路关隘' },
        presenceRadius: 180,
        captureRate: 0.08,
        decayRate: 0.08,
        // 关隘在我方手里时额外多看几格迷雾（单位与 FOG_RULES 同一套迷雾格）。
        passVision: 2,
        hp: 520, w: 104, h: 108, radius: 58,
        baseGap: 520, structureGap: 300, pointGap: 520, edge: 240,
        // 占下后的收益由工人来这里采运背回王城，不再自动入库。
        dropOffOffset: 60,
    },
    // 商路遗迹：一次性探索点。英雄本人靠近（或非工人士兵在场）即可开搜，英雄独自搜也算；
    // 探明后搜出的金与石直接入库（数值沿用战役 RUINS_RULES.reward），不占点位、不能被拆。
    ruins: {
        name: '商路遗迹',
        presenceRadius: 240,
        exploreSeconds: 6,
        hp: 9999, w: 108, h: 112, radius: 60,
        edge: 240, baseGap: 480, structureGap: 280,
    },
    // 中立功能建筑：商店、雇佣兵营地可争夺，恢复泉水对双方开放。
    facilities: {
        edge: 240, baseGap: 520, structureGap: 280, gap: 360,
        kinds: ['market', 'mercenaryCamp', 'spring'],
        market: { name: '中立商店', w: 116, h: 112, radius: 58, hp: 900, captureRadius: 180 },
        mercenaryCamp: { name: '雇佣兵营地', w: 124, h: 116, radius: 60, hp: 900, captureRadius: 180 },
        spring: { name: '恢复泉水', w: 108, h: 96, radius: 54, hp: 9999, auraRadius: 170 },
    },
    // 地图上的岩石同时是采石来源：每块带真实储量，工人采一趟扣一趟，采完就废。
    rocks: { perRock: 90 },
    // 商路路障：拦在进军道路上的落石，真实挡路（带碰撞体），砸开就能过、顺手得一份石料。
    // 耐久沿用战役 ROCK_OBSTACLE_RULES.breakHp，英雄与机动部队都能拆。
    barricade: {
        name: '落石路障',
        tags: ['甲', '乙'],
        count: [1, 2],
        w: 96, h: 78, radius: 54,
        stoneReward: 22,
        roadAt: [0.42, 0.62], roadSide: [110, 210],
    },
    // 敌方分工与波次协同：每个营寨常留几名守备（只在自己营寨附近出手，不追出去），其余是进攻部队；
    // 波次反扑会指定一个打击目标（我主王城或我方占下的点位），整队往那里压；
    // 营寨门口出现入侵者时，附近回得来的敌方部队先回头打人。
    enemyAI: {
        guardPerBase: 2,
        guardLeash: 300,
        defendRadius: 320,
        defendRecall: 620,
        waveTargets: ['keep', 'point', 'keep'],
        pointHoldChase: 230,
        returnArrive: 60,
    },
    // 英雄队伍与装备：带队官是第二个能打的英雄（跟随英雄或守王城，倒下后 10 秒回城归队）。
    // Phase 2B：随机战英雄/带队官也使用武器/护甲/饰品 3 槽临时装备（本局重置，不继承战役装备/槽位强化）。
    // officer 数值与 officerUnit.OFFICER_BASE / OFFICER_REVIVE_SECONDS 保持同一基础值（此处保留给配置读数/兼容）。
    gear: {
        dropEvery: 6,
        maxItems: 12,
        pickupRadius: 90,
        officer: { hp: 180, attack: 16, range: 110, interval: 1.3, speed: 110, radius: 13, reviveSeconds: 10 },
        defs: [
            { id: 'blade', name: '铁刃战剑', slot: 'weapon', attack: 0.16, health: 0 },
            { id: 'maul', name: '破阵战锤', slot: 'weapon', attack: 0.26, health: -0.05 },
            { id: 'leather', name: '硬皮甲', slot: 'armor', attack: 0, health: 0.18 },
            { id: 'plate', name: '铁叶甲', slot: 'armor', attack: 0, health: 0.3 },
            { id: 'charm', name: '行军护符', slot: 'trinket', attack: 0.08, health: 0.12 },
            { id: 'banner', name: '队旗', slot: 'trinket', attack: 0.12, health: 0.08 },
        ],
    },
};

export function clampBattleOption(value, range) {
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return range.default;
    return Math.max(range.min, Math.min(range.max, number));
}
