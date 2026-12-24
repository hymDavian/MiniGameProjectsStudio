// 中立怪物（野怪）配置：五族群 × 五类共 25 只，关卡巢穴刷新、接敌英雄与贴身士兵、掉落资源。
// 数值口径与 campaign.js 的 ENEMY_BASE 同级：这里写基础值，运行时再乘关卡威胁与敌兵倍率。
// art 键对应 public/images/units/unit_neutral_<key>.webp；fx 键对应 public/images/vfx/fx_neutral_<key>.webp。

export const NEUTRAL_FACTIONS = {
    fang: { id: 'fang', name: '爪牙族群', brief: '狼群与投石手，巡猎商路，首领能召唤幼崽。' },
    bone: { id: 'bone', name: '骸骨军团', brief: '墓场爬出的骷髅与亡灵祭司，骨甲坚硬、祭司会回血。' },
    rock: { id: 'rock', name: '岩壳部族', brief: '披岩甲的蜥蜴与巨兽，术士投石、祭司疗伤，王者能召唤蜥群。' },
    bog: { id: 'bog', name: '沼泽母巢', brief: '泥沼里的蛛母、蟾蜍与喷吐者，先知会施咒，母蛛产卵孵蟾蜍。' },
    wind: { id: 'wind', name: '翼风氏族', brief: '翱翔高空的隼、大鹏与投掷手，祭司御风为同伴疗伤。' },
};

// 每只怪物：
//   hp/attack/speed/range/interval/radius 基础数值；
//   flying 飞行（只有远程、英雄、工事火力打得到）；ranged 远程出手；
//   healer { radius, amount, interval } 给同类回血；boss 首领；elite 精英；
//   minion 召唤物（首领死亡/开局按数量补小怪，id 指向另一只怪物定义）；
//   attackFx / hitFx 表现键；drops 击杀掉落金/木/粮。
export const NEUTRAL_MONSTERS = {
    // —— 爪牙族群（狼）——
    fang_scout: {
        id: 'fang_scout', faction: 'fang', name: '獠牙斥候',
        hp: 110, attack: 12, speed: 128, range: 44, interval: 1.0, radius: 11,
        flying: false, ranged: false, healer: null, elite: false, boss: false,
        attackFx: 'fang_attack', hitFx: 'fang_hit',
        drops: { gold: 6, wood: 3, food: 4 }, traits: '巡猎', desc: '跑得快的斥候，咬住落单目标。',
    },
    fang_slinger: {
        id: 'fang_slinger', faction: 'fang', name: '狼牙投石手',
        hp: 95, attack: 14, speed: 104, range: 128, interval: 1.5, radius: 10,
        flying: false, ranged: true, healer: null, elite: false, boss: false,
        attackFx: 'fang_attack', hitFx: 'fang_hit',
        drops: { gold: 8, wood: 4, food: 5 }, traits: '远程', desc: '站在后阵掷出狼牙石。',
    },
    fang_alpha: {
        id: 'fang_alpha', faction: 'fang', name: '獠牙头狼',
        hp: 200, attack: 20, speed: 118, range: 46, interval: 1.1, radius: 13,
        flying: false, ranged: false, healer: null, elite: true, boss: false, heavy: true,
        attackFx: 'fang_attack', hitFx: 'fang_hit',
        drops: { gold: 18, wood: 10, food: 8 }, traits: '精英', desc: '头狼领狼群围猎，扑击凶猛。',
    },
    fang_shaman: {
        id: 'fang_shaman', faction: 'fang', name: '狼牙萨满',
        hp: 120, attack: 10, speed: 96, range: 120, interval: 1.8, radius: 11,
        flying: false, ranged: true, healer: { radius: 160, amount: 14, interval: 1.6 }, elite: false, boss: false,
        // 血怒号角：同族 +20% 攻击 6 秒，冷却 12 秒，不叠加。
        skill: { type: 'buffAttack', radius: 160, amount: 0.2, interval: 12, duration: 6 },
        attackFx: 'fang_attack', hitFx: 'fang_hit',
        drops: { gold: 12, wood: 6, food: 6 }, traits: '治疗', desc: '萨满为狼群舔伤，远程巫术干扰。',
    },
    fang_king: {
        id: 'fang_king', faction: 'fang', name: '狼王',
        hp: 320, attack: 26, speed: 122, range: 48, interval: 1.0, radius: 15,
        flying: false, ranged: false, healer: null, elite: false, boss: true, leader: true,
        minion: { id: 'fang_scout', count: 2 },
        // 嗥叫：每 18 秒召 2 只斥候，场上最多 4 只。
        summon: { id: 'fang_scout', count: 2, interval: 18, maxOnField: 4 },
        attackFx: 'fang_king_attack', hitFx: 'fang_king_hit',
        drops: { gold: 40, wood: 20, food: 12 }, traits: '首领·召唤', desc: '狼王嗥叫召唤幼崽，近身撕咬。',
    },

    // —— 骸骨军团 ——
    bone_grunt: {
        id: 'bone_grunt', faction: 'bone', name: '骸骨步兵',
        hp: 130, attack: 13, speed: 92, range: 40, interval: 1.2, radius: 11,
        flying: false, ranged: false, healer: null, elite: false, boss: false,
        attackFx: 'bone_attack', hitFx: 'bone_hit',
        drops: { gold: 7, wood: 4, food: 4 }, traits: '步兵', desc: '骨刀骨盾，稳步压上。',
    },
    bone_bowman: {
        id: 'bone_bowman', faction: 'bone', name: '骸骨弓手',
        hp: 90, attack: 15, speed: 98, range: 132, interval: 1.4, radius: 10,
        flying: false, ranged: true, healer: null, elite: false, boss: false,
        attackFx: 'bone_attack', hitFx: 'bone_hit',
        drops: { gold: 9, wood: 5, food: 5 }, traits: '远程', desc: '骨弓冷箭，弹道平直。',
    },
    bone_guard: {
        id: 'bone_guard', faction: 'bone', name: '骸骨卫士',
        hp: 210, attack: 16, speed: 82, range: 42, interval: 1.3, radius: 13,
        flying: false, ranged: false, healer: null, elite: false, boss: false, heavy: true,
        attackFx: 'bone_attack', hitFx: 'bone_hit',
        drops: { gold: 16, wood: 9, food: 7 }, traits: '重甲', desc: '骨甲厚重，扛线不退。',
    },
    bone_priest: {
        id: 'bone_priest', faction: 'bone', name: '骸骨祭司',
        hp: 125, attack: 11, speed: 94, range: 124, interval: 1.7, radius: 11,
        flying: false, ranged: true, healer: { radius: 160, amount: 15, interval: 1.6 }, elite: false, boss: false,
        // 腐咒：落点持续 5 点/秒共 4 秒，期间受到治疗 −50%。
        skill: { type: 'dot', rate: 5, duration: 4, healReduce: 0.5 },
        attackFx: 'bone_attack', hitFx: 'bone_hit',
        drops: { gold: 12, wood: 6, food: 6 }, traits: '治疗', desc: '祭司诵读亡灵经文，为骸骨续骨。',
    },
    bone_knight: {
        id: 'bone_knight', faction: 'bone', name: '骸骨骑士',
        hp: 260, attack: 22, speed: 104, range: 44, interval: 1.1, radius: 14,
        flying: false, ranged: false, healer: null, elite: true, boss: false, leader: true, heavy: true,
        // 亡骑冲锋：每 20 秒召 2 名枯骨兵，场上最多 4 只。
        summon: { id: 'bone_grunt', count: 2, interval: 20, maxOnField: 4 },
        attackFx: 'bone_knight_attack', hitFx: 'bone_knight_hit',
        drops: { gold: 22, wood: 12, food: 9 }, traits: '精英', desc: '披骨甲的亡灵骑士，策马冲阵。',
    },

    // —— 岩壳部族 ——
    rock_lizard: {
        id: 'rock_lizard', faction: 'rock', name: '岩壳蜥蜴',
        hp: 140, attack: 14, speed: 88, range: 40, interval: 1.2, radius: 12,
        flying: false, ranged: false, healer: null, elite: false, boss: false,
        // 硬皮：受远程物理伤害 −15%。
        skill: { type: 'rangedResist', resistMul: 0.85 },
        attackFx: 'rock_attack', hitFx: 'rock_hit',
        drops: { gold: 8, wood: 4, food: 4 }, traits: '步兵', desc: '岩皮蜥蜴，扑咬翻滚。',
    },
    rock_caster: {
        id: 'rock_caster', faction: 'rock', name: '岩壳术士',
        hp: 110, attack: 16, speed: 90, range: 126, interval: 1.6, radius: 11,
        flying: false, ranged: true, healer: null, elite: false, boss: false,
        attackFx: 'rock_attack', hitFx: 'rock_hit',
        drops: { gold: 10, wood: 5, food: 5 }, traits: '远程', desc: '搓岩砾弹，砸向远处目标。',
    },
    rock_priest: {
        id: 'rock_priest', faction: 'rock', name: '岩壳祭司',
        hp: 130, attack: 12, speed: 92, range: 122, interval: 1.7, radius: 11,
        flying: false, ranged: true, healer: { radius: 160, amount: 15, interval: 1.6 }, elite: false, boss: false,
        // 岩肤祷文：同族获得 40 点护盾 6 秒，冷却 14 秒。
        skill: { type: 'shield', amount: 40, radius: 160, interval: 14, duration: 6 },
        attackFx: 'rock_attack', hitFx: 'rock_hit',
        drops: { gold: 12, wood: 6, food: 6 }, traits: '治疗', desc: '祭司以岩甲灵石为同伴护壳。',
    },
    rock_behemoth: {
        id: 'rock_behemoth', faction: 'rock', name: '岩壳巨兽',
        hp: 280, attack: 22, speed: 72, range: 44, interval: 1.4, radius: 15,
        flying: false, ranged: false, healer: null, elite: false, boss: false, heavy: true,
        // 践踏：正面扇形击退 60 像素。
        skill: { type: 'knockback', distance: 60, arc: Math.PI / 2 },
        attackFx: 'rock_attack', hitFx: 'rock_hit',
        drops: { gold: 20, wood: 11, food: 8 }, traits: '重甲', desc: '蹒跚巨兽，岩皮难破，捶地震荡。',
    },
    rock_king: {
        id: 'rock_king', faction: 'rock', name: '岩壳王',
        hp: 360, attack: 28, speed: 84, range: 46, interval: 1.1, radius: 16,
        flying: false, ranged: false, healer: null, elite: false, boss: true, leader: true, heavy: true,
        minion: { id: 'rock_lizard', count: 2 },
        summon: { id: 'rock_lizard', count: 2, interval: 18, maxOnField: 4 },
        // 半血进「岩铠」：减伤 30%。
        skill: { type: 'armor', resistMul: 0.7, triggerHp: 0.5 },
        attackFx: 'rock_king_attack', hitFx: 'rock_king_hit',
        drops: { gold: 44, wood: 22, food: 13 }, traits: '首领·召唤', desc: '岩壳王号令蜥群，巨拳砸阵。',
    },

    // —— 沼泽母巢 ——
    bog_thrall: {
        id: 'bog_thrall', faction: 'bog', name: '沼泽仆从',
        hp: 120, attack: 12, speed: 86, range: 40, interval: 1.3, radius: 11,
        flying: false, ranged: false, healer: null, elite: false, boss: false,
        // 泥身：受远程物理伤害 −20%。
        skill: { type: 'rangedResist', resistMul: 0.8 },
        attackFx: 'bog_attack', hitFx: 'bog_hit',
        drops: { gold: 7, wood: 4, food: 4 }, traits: '步兵', desc: '泥沼里拖出的仆从，淤泥缠身。',
    },
    bog_spitter: {
        id: 'bog_spitter', faction: 'bog', name: '沼泽喷吐者',
        hp: 100, attack: 15, speed: 92, range: 124, interval: 1.5, radius: 10,
        flying: false, ranged: true, healer: null, elite: false, boss: false,
        // 毒液球：落点留 3 秒毒池，每秒 4 点伤害。
        skill: { type: 'dot', rate: 4, duration: 3 },
        attackFx: 'bog_attack', hitFx: 'bog_hit',
        drops: { gold: 9, wood: 5, food: 5 }, traits: '远程', desc: '喷吐酸涎，腐蚀远程目标。',
    },
    bog_toad: {
        id: 'bog_toad', faction: 'bog', name: '沼泽蟾蜍',
        hp: 85, attack: 10, speed: 110, range: 36, interval: 1.1, radius: 9,
        flying: false, ranged: false, healer: null, elite: false, boss: false,
        attackFx: 'bog_attack', hitFx: 'bog_hit',
        drops: { gold: 5, wood: 2, food: 3 }, traits: '迅捷', desc: '蛙跳突袭，黏舌卷击。',
    },
    bog_seer: {
        id: 'bog_seer', faction: 'bog', name: '沼泽先知',
        hp: 125, attack: 11, speed: 90, range: 120, interval: 1.8, radius: 11,
        flying: false, ranged: true, healer: null, elite: false, boss: false,
        // 黏沼术：落点半径 60 内减速 40%，持续 4 秒。
        skill: { type: 'slow', amount: 0.4, radius: 60, duration: 4, interval: 2 },
        attackFx: 'bog_attack', hitFx: 'bog_hit',
        drops: { gold: 12, wood: 6, food: 6 }, traits: '施法', desc: '先知预知灾祸，施咒迟缓目标。',
    },
    bog_mother: {
        id: 'bog_mother', faction: 'bog', name: '沼泽母蛛',
        hp: 240, attack: 20, speed: 96, range: 44, interval: 1.2, radius: 15,
        flying: false, ranged: false, healer: null, elite: false, boss: true, leader: true,
        minion: { id: 'bog_toad', count: 3 },
        // 每 20 秒孵 2 只泥奴，场上最多 4 只。
        summon: { id: 'bog_thrall', count: 2, interval: 20, maxOnField: 4 },
        attackFx: 'bog_mother_attack', hitFx: 'bog_mother_hit',
        drops: { gold: 36, wood: 18, food: 11 }, traits: '首领·召唤', desc: '母蛛在巢中孵蟾蜍，蛛丝缠身。',
    },

    // —— 翼风氏族 ——
    wind_dart: {
        id: 'wind_dart', faction: 'wind', name: '风翼飞镖',
        hp: 80, attack: 12, speed: 120, range: 116, interval: 1.3, radius: 9,
        flying: true, ranged: true, healer: null, elite: false, boss: false,
        attackFx: 'wind_attack', hitFx: 'wind_hit',
        drops: { gold: 6, wood: 3, food: 4 }, traits: '飞行·远程', desc: '乘风掷出风镖，掠空而过。',
    },
    wind_hawk: {
        id: 'wind_hawk', faction: 'wind', name: '风翼隼',
        hp: 100, attack: 14, speed: 128, range: 42, interval: 1.0, radius: 10,
        flying: true, ranged: false, healer: null, elite: false, boss: false,
        attackFx: 'wind_attack', hitFx: 'wind_hit',
        drops: { gold: 9, wood: 5, food: 5 }, traits: '飞行', desc: '隼隼俯冲，利爪抓啄。',
    },
    wind_thrower: {
        id: 'wind_thrower', faction: 'wind', name: '风翼投掷手',
        hp: 110, attack: 15, speed: 100, range: 128, interval: 1.5, radius: 11,
        flying: false, ranged: true, healer: null, elite: false, boss: false,
        attackFx: 'wind_attack', hitFx: 'wind_hit',
        drops: { gold: 10, wood: 5, food: 5 }, traits: '远程', desc: '站上高处投掷风石，射程很远。',
    },
    wind_roc: {
        id: 'wind_roc', faction: 'wind', name: '风翼大鹏',
        hp: 220, attack: 22, speed: 118, range: 46, interval: 1.1, radius: 14,
        flying: true, ranged: false, healer: null, elite: true, boss: false, leader: true, heavy: true,
        // 落雷：落点半径 80、2 段伤害，冷却 12 秒；每 20 秒召 1 只迅翼鹫。
        summon: { id: 'wind_hawk', count: 1, interval: 20, maxOnField: 2 },
        attackFx: 'wind_roc_attack', hitFx: 'wind_roc_hit',
        drops: { gold: 20, wood: 11, food: 8 }, traits: '飞行·精英', desc: '大鹏振风，翼展蔽日，猛扑地面。',
    },
    wind_priest: {
        id: 'wind_priest', faction: 'wind', name: '风翼祭司',
        hp: 120, attack: 12, speed: 96, range: 120, interval: 1.7, radius: 11,
        flying: false, ranged: true, healer: { radius: 160, amount: 15, interval: 1.6 }, elite: false, boss: false,
        // 风障：同族 +20% 移速、受击 −15%，6 秒，冷却 14 秒。
        skill: { type: 'buffSpeed', amount: 0.2, resistMul: 0.85, radius: 160, interval: 14, duration: 6 },
        attackFx: 'wind_attack', hitFx: 'wind_hit',
        drops: { gold: 12, wood: 6, food: 6 }, traits: '治疗', desc: '祭司御风轻语，为翼族续气疗伤。',
    },
};

// 关卡巢穴：每关两组营地，营地挂在场景 wild_spawn 节点或中立地标上，分散在地图各处；
// 运行时会自动排除离主城太近的锚点。每个营地列出场次类型与数量。
// terrainTag 对应设计稿 §1.2 的主题地形：营地优先落到带该地形标签的地标附近；
// respawn：营地被清空后补员规则（间隔秒、最多补几次，不无限刷）。
// 顺序对应本地战役 9 关；族群对应设计稿 §1.2 的关卡脉络。
export const LEVEL_NEUTRAL_CAMPS = {
    1: [
        { faction: 'fang', types: ['fang_scout', 'fang_slinger', 'fang_alpha'], count: 4, terrainTag: 'terrain-rush', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'fang', types: ['fang_scout', 'fang_slinger', 'fang_shaman'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
    2: [
        { faction: 'fang', types: ['fang_scout', 'fang_alpha', 'fang_shaman'], count: 4, terrainTag: 'terrain-rush', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'fang', types: ['fang_scout', 'fang_slinger', 'fang_alpha'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
    3: [
        { faction: 'bone', types: ['bone_grunt', 'bone_bowman', 'bone_guard'], count: 4, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'bone', types: ['bone_grunt', 'bone_bowman', 'bone_priest'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
    4: [
        { faction: 'bone', types: ['bone_grunt', 'bone_guard', 'bone_priest', 'bone_knight'], count: 5, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'bone', types: ['bone_grunt', 'bone_bowman', 'bone_guard'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
    5: [
        { faction: 'rock', types: ['rock_lizard', 'rock_caster', 'rock_behemoth'], count: 4, terrainTag: 'terrain-high', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'rock', types: ['rock_lizard', 'rock_caster', 'rock_priest'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
    6: [
        { faction: 'rock', types: ['rock_lizard', 'rock_priest', 'rock_behemoth', 'rock_king'], count: 5, terrainTag: 'terrain-high', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'rock', types: ['rock_lizard', 'rock_caster', 'rock_behemoth'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
    7: [
        { faction: 'bog', types: ['bog_thrall', 'bog_spitter', 'bog_toad', 'bog_seer'], count: 5, terrainTag: 'terrain-mud', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'bog', types: ['bog_thrall', 'bog_spitter', 'bog_toad'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
    8: [
        { faction: 'bog', types: ['bog_thrall', 'bog_spitter', 'bog_toad', 'bog_mother'], count: 5, terrainTag: 'terrain-mud', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'bog', types: ['bog_thrall', 'bog_spitter', 'bog_toad', 'bog_seer'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
    9: [
        { faction: 'wind', types: ['wind_dart', 'wind_hawk', 'wind_thrower', 'wind_roc', 'wind_priest'], count: 6, terrainTag: 'terrain-high', respawn: { interval: 30, maxTimes: 1 } },
        { faction: 'wind', types: ['wind_dart', 'wind_hawk', 'wind_thrower'], count: 3, terrainTag: 'landmark', respawn: { interval: 30, maxTimes: 1 } },
    ],
};

export function neutralMonsterById(id) {
    return NEUTRAL_MONSTERS[id] || null;
}

export function neutralFactionById(id) {
    return NEUTRAL_FACTIONS[id] || null;
}

/** 取某一关的中立营地；没有配置时返回空数组。 */
export function campsForLevel(levelId) {
    return LEVEL_NEUTRAL_CAMPS[levelId] || [];
}
