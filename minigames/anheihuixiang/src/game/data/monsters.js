/**
 * 暗黑回响 · 怪物、精英词缀与 Boss
 */

const MON = (o) => Object.assign({
    tags: [], ai: 'melee', hp: 30, damage: 8, defense: 4, speed: 110,
    radius: 14, attackRange: 40, attackCd: 1.2, aggro: 460, exp: 9, gold: 6,
    weight: 10, minDepth: 1, element: 'physical', resist: {}, color: '#8a6b5a',
    accent: '#d6a04a', meleeArc: 0.9,
}, o);

export const MONSTERS = [
    MON({
        key: 'fallen', name: '堕落者', tags: ['demon'], hp: 20, damage: 5, defense: 2,
        speed: 122, radius: 13, attackRange: 36, attackCd: 1.05, aggro: 430,
        exp: 7, gold: 6, weight: 16, minDepth: 1,
        color: '#7d4b3a', accent: '#e0a84a',
    }),
    MON({
        key: 'skeleton', name: '骷髅战士', tags: ['undead'], hp: 38, damage: 8, defense: 9,
        speed: 92, radius: 14, attackRange: 42, attackCd: 1.35, aggro: 400,
        exp: 10, gold: 7, weight: 15, minDepth: 1,
        color: '#c9c4b4', accent: '#6f8cff', resist: { cold: 35, poison: 60 },
    }),
    MON({
        key: 'zombie', name: '腐尸', tags: ['undead'], hp: 68, damage: 10, defense: 6,
        speed: 58, radius: 17, attackRange: 44, attackCd: 1.8, aggro: 330,
        exp: 13, gold: 8, weight: 11, minDepth: 1, element: 'poison',
        color: '#6f7d4a', accent: '#9ade6e', resist: { poison: 75, cold: 20 },
    }),
    MON({
        key: 'archer', name: '黑暗弓手', tags: ['human'], hp: 26, damage: 7, defense: 4,
        speed: 96, radius: 13, attackRange: 265, attackCd: 1.85, aggro: 430,
        exp: 10, gold: 7, weight: 12, minDepth: 1, ai: 'ranged',
        projectile: { speed: 370, radius: 5, color: '#d8c89a' },
        color: '#4a4a5a', accent: '#d8c89a',
    }),
    MON({
        key: 'shaman', name: '羊头萨满', tags: ['demon'], hp: 42, damage: 9, defense: 5,
        speed: 84, radius: 14, attackRange: 250, attackCd: 2.0, aggro: 500,
        exp: 12, gold: 9, weight: 9, minDepth: 2, ai: 'caster', element: 'fire',
        projectile: { speed: 300, radius: 8, color: '#ff7a3c' },
        color: '#5a4a3a', accent: '#ff7a3c', special: 'heal', resist: { fire: 35 },
    }),
    MON({
        key: 'goatman', name: '羊头战士', tags: ['demon'], hp: 52, damage: 13, defense: 10,
        speed: 134, radius: 15, attackRange: 46, attackCd: 1.2, aggro: 540,
        exp: 13, gold: 9, weight: 10, minDepth: 2, special: 'charge',
        color: '#6a4a3a', accent: '#f2b45c',
    }),
    MON({
        key: 'wraith', name: '幽魂', tags: ['undead'], hp: 36, damage: 10, defense: 6,
        speed: 126, radius: 14, attackRange: 40, attackCd: 1.25, aggro: 480,
        exp: 12, gold: 8, weight: 8, minDepth: 3, element: 'cold',
        color: '#5b6f8a', accent: '#9ad8ff', resist: { cold: 70, physical: 15 },
    }),
    MON({
        key: 'spider', name: '洞穴蛛', tags: ['beast'], hp: 32, damage: 6, defense: 3,
        speed: 140, radius: 12, attackRange: 34, attackCd: 1.15, aggro: 380,
        exp: 9, gold: 6, weight: 9, minDepth: 2, element: 'poison',
        color: '#3a4a3a', accent: '#7fe06e', resist: { poison: 80 },
    }),
    MON({
        key: 'brute', name: '深渊蛮兽', tags: ['demon'], hp: 96, damage: 16, defense: 15,
        speed: 70, radius: 20, attackRange: 52, attackCd: 1.65, aggro: 380,
        exp: 18, gold: 14, weight: 7, minDepth: 3,
        color: '#5a3a3a', accent: '#e0a84a', resist: { fire: 25 },
    }),
    MON({
        key: 'cultist', name: '邪教徒', tags: ['human'], hp: 46, damage: 11, defense: 6,
        speed: 88, radius: 14, attackRange: 270, attackCd: 1.9, aggro: 520,
        exp: 13, gold: 10, weight: 7, minDepth: 3, ai: 'caster', element: 'magic',
        projectile: { speed: 320, radius: 7, color: '#b68cff' },
        color: '#4a2a4a', accent: '#b68cff',
    }),
    MON({
        key: 'hellhound', name: '地狱犬', tags: ['demon'], hp: 62, damage: 14, defense: 7,
        speed: 142, radius: 15, attackRange: 38, attackCd: 1.15, aggro: 430,
        exp: 15, gold: 11, weight: 6, minDepth: 4, element: 'fire',
        color: '#5a2a1a', accent: '#ff7a3c', resist: { fire: 70 },
    }),
    MON({
        key: 'bone_archer', name: '白骨射手', tags: ['undead'], hp: 40, damage: 11, defense: 8,
        speed: 90, radius: 13, attackRange: 290, attackCd: 1.8, aggro: 460,
        exp: 14, gold: 9, weight: 6, minDepth: 4, ai: 'ranged',
        projectile: { speed: 420, radius: 5, color: '#c9c4b4' },
        color: '#b9b4a4', accent: '#7cc8ff', resist: { cold: 50, poison: 50 },
    }),
    // ===== 本批新怪（T10）：数值/抗性/元素与独特 AI 行为已落地；占位模型待线上定稿替换 =====
    MON({
        key: 'drowned', name: '溺骸', tags: ['undead'], hp: 44, damage: 9, defense: 7,
        speed: 78, radius: 16, attackRange: 44, attackCd: 1.5, aggro: 400,
        exp: 11, gold: 7, weight: 12, minDepth: 1, element: 'cold',
        color: '#7d8a8a', accent: '#9ade8a', resist: { cold: 60, poison: 40 },
        // 行为已落地：湿寒触须近战命中减速 30%/2.2s；低血 <35% 周期喷腐水洼（90 半径毒伤 + 减速 30%/1.6s）。
    }),
    MON({
        key: 'leech_swarm', name: '血蛭群', tags: ['beast'], hp: 28, damage: 6, defense: 2,
        speed: 150, radius: 15, attackRange: 32, attackCd: 1.1, aggro: 390,
        exp: 8, gold: 5, weight: 10, minDepth: 2, element: 'physical',
        color: '#5a2428', accent: '#c23a4a', resist: { poison: 90, physical: -10 },
        // 行为已落地：首次死亡分裂 2 只小血蛭（40% 血 / 60% 伤害 / 移速 +10%，不再分裂）；连中 3 次后下次命中吸血 15%。
    }),
    MON({
        key: 'ash_penitent', name: '灰烬苦修者', tags: ['human'], hp: 58, damage: 12, defense: 6,
        speed: 86, radius: 14, attackRange: 250, attackCd: 1.9, aggro: 500,
        exp: 14, gold: 10, weight: 8, minDepth: 2, ai: 'caster', element: 'fire',
        projectile: { speed: 300, radius: 8, color: '#ff7a3c' },
        color: '#4a3a2a', accent: '#ffb06a', resist: { fire: 70 },
        // 行为已落地：火团命中点燃 3s 每秒 0.25 倍伤害（刷新不叠层）；血 <25% 跪祷 1.2s 后爆 110 半径火环 2.0 倍并自爆。
    }),
    MON({
        key: 'flayer', name: '剥皮者', tags: ['demon', 'beast'], hp: 74, damage: 15, defense: 9,
        speed: 132, radius: 18, attackRange: 52, attackCd: 1.3, aggro: 520,
        exp: 16, gold: 12, weight: 7, minDepth: 3, element: 'physical',
        color: '#3a2a2a', accent: '#c9a27a', resist: { physical: 20 },
        // 行为已落地：120–230 距离钩锁（链速 420，拖近到 100 距离 +0.9 倍伤害，冷却 8s，0.45s 前摇）。
    }),
    MON({
        key: 'mirror_stalker', name: '镜影猎手', tags: ['construct'], hp: 66, damage: 14, defense: 11,
        speed: 118, radius: 15, attackRange: 48, attackCd: 1.25, aggro: 560,
        exp: 17, gold: 13, weight: 6, minDepth: 5, element: 'magic',
        color: '#2a2a3a', accent: '#b68cff', resist: { physical: 25, light: 40 },
        // 行为已落地：每 4s 预兆 0.4s 后闪现侧后方（不穿墙）；首次受伤留镜壳，下次受伤反弹 0.5 倍冰伤后碎壳。
    }),
    MON({
        key: 'frost_banshee', name: '霜语女妖', tags: ['undead'], hp: 48, damage: 13, defense: 7,
        speed: 100, radius: 14, attackRange: 240, attackCd: 2.1, aggro: 520,
        exp: 15, gold: 11, weight: 7, minDepth: 5, ai: 'caster', element: 'cold',
        projectile: { speed: 290, radius: 7, color: '#9ad8ff' },
        color: '#5b6f8a', accent: '#cfe9ff', resist: { cold: 85, physical: 10 },
        // 行为已落地：霜刃命中定身 0.6s；每 8s 尖啸 160 半径减速 35%/2s（无伤害）；死亡爆 100 半径霜环 0.8 倍冰伤 + 减速 40%/1.5s。
    }),
];

export const MONSTER_BY_KEY = Object.fromEntries(MONSTERS.map((m) => [m.key, m]));

export const ELITE_MODS = [
    {
        key: 'berserk', name: '狂暴', color: '#ff6b4a',
        mods: { speed: 1.25, attackSpeed: 1.1 },
    },
    {
        key: 'sturdy', name: '坚硬', color: '#c9c4b4',
        mods: { hp: 2.2, defense: 1.5 },
    },
    {
        key: 'cold_enchanted', name: '冰冷强化', color: '#7cc8ff',
        mods: { coldRes: 60 }, onDeath: 'frostNova', addElement: 'cold',
    },
    {
        key: 'fire_enchanted', name: '火焰强化', color: '#ff7a3c',
        mods: { fireRes: 60 }, onDeath: 'fireExplosion', addElement: 'fire',
    },
    {
        key: 'light_enchanted', name: '闪电强化', color: '#ffe36e',
        mods: { lightRes: 60 }, onDeath: 'chainBurst', addElement: 'light',
    },
    {
        key: 'vampiric', name: '吸血', color: '#e04b4b',
        mods: { lifesteal: 0.25 },
    },
    {
        key: 'spectral', name: '幻影', color: '#b68cff',
        mods: { dodge: 0.22 },
    },
    {
        key: 'summoner', name: '召唤者', color: '#7fe06e',
        mods: { summonOnAggro: true },
    },
];

export const BOSSES = [
    {
        key: 'azrael', name: '骷髅王 阿兹拉尔', tags: ['undead'], hp: 820, damage: 24,
        defense: 30, speed: 82, radius: 27, attackRange: 62, attackCd: 1.5,
        aggro: 700, exp: 220, gold: 160, color: '#d8d0b8', accent: '#7cc8ff',
        resist: { cold: 40, poison: 70 },
        abilities: [
            { id: 'slam', cooldown: 6200, radius: 145, damage: 2.1, telegraph: 850 },
            { id: 'fan', cooldown: 4600, count: 5, spread: 0.95, damage: 0.85, speed: 300, element: 'cold', telegraph: 600 },
            { id: 'summon', cooldown: 12000, monster: 'skeleton', count: 3 },
        ],
        quote: '骨头会记住每一个名字。',
    },
    {
        key: 'grove', name: '腐化树魔 格罗姆', tags: ['demon', 'beast'], hp: 980, damage: 22,
        defense: 25, speed: 66, radius: 30, attackRange: 66, attackCd: 1.7,
        aggro: 700, exp: 260, gold: 180, color: '#5a6a3a', accent: '#7fe06e',
        resist: { poison: 90, fire: 30 }, element: 'poison',
        abilities: [
            { id: 'nova', cooldown: 7000, radius: 190, damage: 1.7, element: 'poison', telegraph: 900 },
            { id: 'summon', cooldown: 11000, monster: 'spider', count: 4 },
            { id: 'root', cooldown: 8000, radius: 150, damage: 0.9, root: 1600, telegraph: 700 },
        ],
        quote: '根须之下，尸骨开花。',
    },
    {
        key: 'charon', name: '深渊领主 卡戎', tags: ['demon'], hp: 1120, damage: 28,
        defense: 34, speed: 92, radius: 30, attackRange: 70, attackCd: 1.35,
        aggro: 720, exp: 300, gold: 210, color: '#4a1a1a', accent: '#ff5a3c',
        resist: { fire: 80, physical: 15 }, element: 'fire',
        abilities: [
            { id: 'fan', cooldown: 4200, count: 7, spread: 1.15, damage: 0.9, speed: 330, element: 'fire', telegraph: 600 },
            { id: 'charge', cooldown: 8000, distance: 260, damage: 2.2, telegraph: 700 },
            { id: 'summon', cooldown: 10000, monster: 'hellhound', count: 3 },
        ],
        quote: '渡河的代价，是你留在这里的东西。',
    },
    {
        key: 'warden', name: '三印守门者', tags: ['undead', 'construct'], hp: 1380, damage: 30,
        defense: 38, speed: 78, radius: 32, attackRange: 74, attackCd: 1.45,
        aggro: 740, exp: 340, gold: 240, color: '#3d4a5c', accent: '#7cc8ff',
        resist: { cold: 55, physical: 25 }, element: 'cold',
        abilities: [
            { id: 'slam', cooldown: 5400, radius: 165, damage: 2.15, telegraph: 780 },
            { id: 'fan', cooldown: 4400, count: 6, spread: 1.0, damage: 0.85, speed: 310, element: 'cold', telegraph: 600 },
            { id: 'summon', cooldown: 12000, monster: 'wraith', count: 3 },
        ],
        quote: '三印归位之前，谁也不能离开回响。',
    },
    {
        key: 'echo_shadow', name: '回响之影', tags: ['undead', 'echo'], hp: 1680, damage: 34,
        defense: 30, speed: 104, radius: 33, attackRange: 78, attackCd: 1.25,
        aggro: 780, exp: 430, gold: 300, color: '#2a3a52', accent: '#83c7bb',
        resist: { cold: 80, physical: 20 }, element: 'cold',
        abilities: [
            { id: 'fan', cooldown: 3800, count: 9, spread: 1.25, damage: 0.8, speed: 340, element: 'cold', telegraph: 600 },
            { id: 'nova', cooldown: 6800, radius: 200, damage: 1.9, element: 'cold', telegraph: 850 },
            { id: 'charge', cooldown: 8200, distance: 280, damage: 2.3, telegraph: 650 },
            { id: 'summon', cooldown: 10500, monster: 'wraith', count: 3 },
        ],
        quote: '你击败的每一个自己，都在这里回响。',
    },
    // ===== 本批新 Boss（T10）：数值/能力与独特机制已落地；仅进无尽段（endlessOnly），占位模型待替换 =====
    // endlessOnly：仅进入无尽段（depth≥10）轮换，不替换主线章节固定 Boss。
    {
        key: 'ethelin', name: '溺冠女皇 娥瑟琳', tags: ['undead'], endlessOnly: true, hp: 1480, damage: 26,
        defense: 28, speed: 74, radius: 27, attackRange: 66, attackCd: 1.6,
        aggro: 720, exp: 300, gold: 220, color: '#4a6a72', accent: '#7cc8ff',
        resist: { cold: 75, poison: 50 }, element: 'cold',
        abilities: [
            { id: 'fan', cooldown: 4300, count: 6, spread: 0.9, damage: 0.85, speed: 310, element: 'cold', telegraph: 600 },
            { id: 'nova', cooldown: 6500, radius: 200, damage: 1.6, element: 'cold', telegraph: 900 },
            { id: 'water_prison', cooldown: 9000, radius: 90, damage: 0.35, element: 'cold' },
            { id: 'summon', cooldown: 12000, monster: 'drowned', count: 3 },
        ],
        quote: '水会记住你下沉时的样子。',
        // 行为已落地：水牢持续 3s 每秒 0.35 冰伤并减速 40%；二阶段 60% 血涨潮（水牢半径 +20%、冷却 −30%）。
    },
    {
        key: 'sevil', name: '鸦誓主教 塞维尔', tags: ['human', 'demon'], endlessOnly: true, hp: 1240, damage: 24,
        defense: 22, speed: 96, radius: 28, attackRange: 64, attackCd: 1.4,
        aggro: 760, exp: 320, gold: 240, color: '#3a2a4a', accent: '#b68cff',
        resist: { light: 60, fire: 30 }, element: 'magic',
        abilities: [
            { id: 'fan', cooldown: 4000, count: 8, spread: 1.0, damage: 0.75, speed: 360, element: 'magic', telegraph: 600 },
            { id: 'nova', cooldown: 7000, radius: 120, damage: 1.9, element: 'magic', telegraph: 1100 },
            { id: 'summon', cooldown: 11000, monster: 'cultist', count: 3 },
        ],
        quote: '我把名字卖给了鸦群，换来了不会死。',
        // 行为已落地：每名存活信徒使首领伤害 +8%（上限 5 层），信徒被击杀治疗首领 3% 最大生命；逆誓一次性（40% 血触发，1s 前摇全屏 1.2 倍魔法、非致死上限 60% 当前生命，之后冷却 ×0.75）。
    },
];

export const BOSS_BY_KEY = Object.fromEntries(BOSSES.map((b) => [b.key, b]));

/** 主线章节固定 Boss（与 quests.js 章节绑定一致），无尽段兜底池不含此约束。 */
const MAINLINE_BOSS_KEYS = ['azrael', 'grove', 'charon', 'warden', 'echo_shadow'];

/**
 * 无尽段（depth≥10，章节未覆盖）兜底轮换：
 *  - 无尽池：全部 Boss（含 endlessOnly 的新 Boss ethelin / sevil）；
 *  - 主线兜底池：仅章节固定 Boss，避免新 Boss 误入主线。
 */
export function pickBoss(depth) {
    const d = Math.max(0, Math.round(Number(depth) || 0));
    const endless = d >= 10;
    const pool = endless ? BOSSES : BOSSES.filter((b) => MAINLINE_BOSS_KEYS.includes(b.key));
    const list = pool.length ? pool : BOSSES;
    return list[((d % list.length) + list.length) % list.length];
}

export function monsterName(mon, isElite, isChampion) {
    if (isElite) return `精英 · ${mon.name}`;
    if (isChampion) return `强化 · ${mon.name}`;
    return mon.name;
}
