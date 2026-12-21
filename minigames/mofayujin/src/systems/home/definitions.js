// @ts-check
/** Shared single-source home content definitions, moved unchanged from index.
 * Both home and codex import these leaves; neither needs a cyclic module edge.
 */
/** @template T @param {T} value @returns {T} */
const freeze = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
};
export const BUILDINGS = freeze([
  { id: 'workshop', name: '工坊', asset: 'home_module_workshop', maxLevel: 3, description: '制造预置模块，升级英雄装备。' },
  { id: 'library', name: '图书馆', asset: 'home_module_library', maxLevel: 3, description: '研究科技，解析探索地点前置。' },
  { id: 'greenhouse', name: '温室', asset: 'home_module_greenhouse', maxLevel: 3, description: '按离塔期间累计时长生产草药。' },
  { id: 'altar', name: '祭坛', asset: 'home_module_altar', maxLevel: 3, description: '招募英雄、恢复重伤，捐献扩展遗物池。' },
  { id: 'warehouse', name: '仓库', asset: 'home_module_warehouse', maxLevel: 3, description: '增加每种材料容量并开放材料兑换。' },
  { id: 'ringWorkshop', name: '戒指工坊', asset: 'home_module_ring_workshop', maxLevel: 3, description: '扩展戒指容量、材料堆叠与自动装包。' },
  { id: 'trainingGround', name: '训练场', asset: 'home_module_training_ground', maxLevel: 3, description: '训练英雄，逐步提升英雄等级上限。' },
]);
export const HEROES = freeze([
  { id: 'mage', name: '星环法师', asset: 'hero_mage', description: '初始英雄，均衡的攻击与采集光环。', skill: '星环冲击', skillCooldown: 30 },
  { id: 'second', name: '铜锤铁匠', asset: 'hero_second', description: '生命与维修见长，铜锤震击阻挡敌群。', skill: '铜锤震击', skillCooldown: 35 },
  { id: 'third', name: '霜晶猎手', asset: 'hero_third', description: '远程输出与采集见长，霜晶齐射压制敌人。', skill: '霜晶齐射', skillCooldown: 25 },
]);
export const MODULES = freeze([
  { id: 'frost_ring', name: '预置·霜环', asset: 'module_icon_frost_ring', slots: 2, cost: { metal: 120, crystal: 60 } },
  { id: 'skycannon', name: '预置·裂空炮', asset: 'module_icon_skycannon', slots: 2, cost: { metal: 180, crystal: 90 } },
  { id: 'pillar', name: '预置·圣殿柱', asset: 'module_icon_pillar', slots: 1, cost: { metal: 90, crystal: 40 } },
]);
/** 图鉴里程碑一次性碎片奖励；key 为档位字符串，只在首次达标时发放。 */
export const MILESTONE_REWARD_KEYS = freeze(['10', '25', '45', '70']);
export const MILESTONE_SHARD_REWARDS = freeze({ '10': 1, '25': 2, '45': 3, '70': 5 });

/**
 * 每日目标：按可信日历日重置，进度在结算时回写，达标后手动领取碎片（不占材料仓库）。
 * metric 对应 settlementProfile 回写的增量来源；reward 为碎片数。
 */
export const DAILY_GOALS = freeze([
  { id: 'runs', name: '撤离两趟', target: 2, reward: 2, metric: 'runs', description: '今日成功撤离 2 趟。' },
  { id: 'discover', name: '新发现两项', target: 2, reward: 2, metric: 'discover', description: '今日图鉴新发现 2 项内容。' },
  { id: 'harvest', name: '带回一批材料', target: 1, reward: 1, metric: 'harvest', description: '今日成功带回一批材料。' },
]);
export const DAILY_GOAL_IDS = freeze(DAILY_GOALS.map(item => item.id));
export const dailyGoalById = id => DAILY_GOALS.find(item => item.id === id);
