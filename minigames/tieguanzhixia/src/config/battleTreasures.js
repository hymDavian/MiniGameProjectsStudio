// V1.1 局内一次性宝物（15 号规划 §3「局内宝物」）：野怪首领/关底敌将掉落，本局生效、不写跨局存档。
// 与 EQUIPMENT（持久装备/合成体系）完全分离：宝物只挂 world.roster.treasures，结算不写回 meta。
// 四类：attack 攻击 / defense 防御 / aura 光环 / active 主动道具。

export const BATTLE_TREASURES = [
    {
        id: 'war-banner', name: '战旗碎片', kind: 'attack',
        brief: '本局英雄攻击 +12%',
        bonus: { heroAttackMul: 0.12 },
    },
    {
        id: 'ember-core', name: '余烬火核', kind: 'attack',
        brief: '本局英雄技能伤害 +15%',
        bonus: { heroSkillMul: 0.15 },
    },
    {
        id: 'iron-buckler', name: '铁壁护符', kind: 'defense',
        brief: '本局英雄生命 +15%、全军受伤 -8%',
        bonus: { heroHealthMul: 0.15 }, aura: { taken: 0.08 },
    },
    {
        id: 'march-horn', name: '行军号角', kind: 'aura',
        brief: '本局友军移速 +12%、受伤 -6%',
        aura: { move: 0.12, taken: 0.06 },
    },
    {
        id: 'king-seal', name: '王令密印', kind: 'active',
        brief: '本局立即补充 1 次国王令',
        effect: { kingOrders: 1 },
    },
    {
        id: 'supply-cache', name: '补给密匣', kind: 'active',
        brief: '本局立即获得 80 金 / 60 木',
        effect: { gold: 80, wood: 60 },
    },
];

export const TREASURE_KINDS = ['attack', 'defense', 'aura', 'active'];

/** 局内小背包总格数（15 号规划 §5.4：三槽扩 4—6 格，带消耗品 + 宝物）。
 *  HUD 消耗品格由 MARKET_RULES.items 决定，剩余格数用于展示本局宝物。 */
export const TREASURE_BAG_SLOTS = 6;

/** 第三关起开放局内宝物；V0.5 固定种子基线全部在 level 2，不受任何掉落影响。 */
export const TREASURE_MIN_LEVEL = 3;

export function battleTreasureById(id) {
    return BATTLE_TREASURES.find(item => item.id === id) || null;
}

/** 确定性选取掉落：按击杀序号与关卡号轮换，不引随机，保证同种子可复现。 */
export function treasureForDrop(world, enemy) {
    if (!world || !enemy) return null;
    const roster = world.roster;
    if (!roster) return null;
    const seed = (Number(roster.kills) || 0) * 7 + (Number(world.levelId) || 1) * 3
        + (enemy.kind === 'commander' ? 11 : 0);
    return BATTLE_TREASURES[seed % BATTLE_TREASURES.length];
}
