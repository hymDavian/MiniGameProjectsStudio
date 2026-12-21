/** 局内肉鸽强化卡组（守夜密令）。仅当局生效，不写账号存档。 */
import { levelDamage, levelHp } from './stats.js';

/** 品质：普通 4 / 精良 3 / 稀有 2 / 传说 1。 */
export const RARITY = {
  common: { name: '普通', weight: 55, color: '#c9d2dd' },
  fine: { name: '精良', weight: 28, color: '#6dce7a' },
  rare: { name: '稀有', weight: 13, color: '#5aa8e8' },
  legend: { name: '传说', weight: 4, color: '#e8a23a' },
};

export const ROGUE_AD_LIMIT = { reroll: 2, pick2: 1 };

/**
 * effect 键：
 * atkPct / hpPct / spdPct / rangePct / resist / crit / dodge / healPct
 * splashPct / stunAdd / pierce / thick / aura
 * boom 击杀爆炸比例 · multi 额外投射数 · counter 反击比例
 * share 分担比例 · revive 一次复活 · zone 区域持续（预留）
 */
export const ROGUE_CARDS = {
  knight: [
    { c: 'common', n: '锋利剑刃', d: '攻击 +8%', e: { atkPct: 0.08 } },
    { c: 'common', n: '加固板甲', d: '生命 +10%', e: { hpPct: 0.10 } },
    { c: 'common', n: '扎实步伐', d: '攻速 +6%', e: { spdPct: 0.06 } },
    { c: 'common', n: '迎击姿态', d: '对近身敌人伤害 +8%', e: { atkPct: 0.08 } },
    { c: 'fine', n: '反击格挡', d: '守势减伤额外 +8%', e: { resist: 0.08 } },
    { c: 'fine', n: '顺劈横扫', d: '横斩溅射半径 +20%', e: { splashPct: 0.20 } },
    { c: 'fine', n: '不屈', d: '生命低于 30% 时减伤 15%', e: { resist: 0.08 } },
    { c: 'rare', n: '裂地重击', d: '攻击 20% 概率眩晕 0.6 秒', e: { stunAdd: 0.6 } },
    { c: 'rare', n: '凯旋鼓舞', d: '击杀后 3 秒内攻击 +20%', e: { atkPct: 0.12 } },
    { c: 'legend', n: '不破壁垒', d: '受击叠减伤（上限 20%），格挡震开周围小怪', e: { resist: 0.12, counter: 0.6 } },
  ],
  archer: [
    { c: 'common', n: '强弓', d: '攻击 +8%', e: { atkPct: 0.08 } },
    { c: 'common', n: '轻身', d: '生命 +8%', e: { hpPct: 0.08 } },
    { c: 'common', n: '快速开弓', d: '攻速 +7%', e: { spdPct: 0.07 } },
    { c: 'common', n: '凝神', d: '射程 +10%', e: { rangePct: 0.10 } },
    { c: 'fine', n: '穿杨强化', d: '第 3 箭增伤额外 +15%', e: { atkPct: 0.10 } },
    { c: 'fine', n: '连珠强化', d: '穿透后续目标伤害 +15%', e: { atkPct: 0.10 } },
    { c: 'fine', n: '猎手直觉', d: '对半血以下敌人伤害 +12%', e: { atkPct: 0.12 } },
    { c: 'rare', n: '爆裂箭矢', d: '击杀目标时爆炸，周围吃 40% 攻击伤害', e: { boom: 0.40 } },
    { c: 'rare', n: '风行者', d: '12% 概率闪避落空', e: { dodge: 0.12 } },
    { c: 'legend', n: '多重射击', d: '每次射击额外射出 2 支箭瞄准附近敌人', e: { multi: 2 } },
  ],
  spear: [
    { c: 'common', n: '锐枪', d: '攻击 +8%', e: { atkPct: 0.08 } },
    { c: 'common', n: '皮甲', d: '生命 +10%', e: { hpPct: 0.10 } },
    { c: 'common', n: '突刺节奏', d: '攻速 +6%', e: { spdPct: 0.06 } },
    { c: 'common', n: '迎锋', d: '正面接敌伤害 +8%', e: { atkPct: 0.08 } },
    { c: 'fine', n: '长杆精进', d: '攻击距离 +12', e: { rangePct: 0.10 } },
    { c: 'fine', n: '钉步精进', d: '眩晕时长 +0.15 秒', e: { stunAdd: 0.15 } },
    { c: 'fine', n: '反击阵线', d: '站桩时减伤 10%', e: { resist: 0.10 } },
    { c: 'rare', n: '横扫枪阵', d: '刺中时小范围溅射 50%', e: { splashPct: 0.30 } },
    { c: 'rare', n: '破甲突刺', d: '对厚皮怪伤害 +25%', e: { thick: 0.25 } },
    { c: 'legend', n: '龙枪突阵', d: '每 5 秒一次贯穿直线，150% 伤害并击退', e: { atkPct: 0.20, pierce: 1 } },
  ],
  assassin: [
    { c: 'common', n: '淬锋', d: '攻击 +10%', e: { atkPct: 0.10 } },
    { c: 'common', n: '轻身术', d: '生命 +8%', e: { hpPct: 0.08 } },
    { c: 'common', n: '疾刃', d: '攻速 +8%', e: { spdPct: 0.08 } },
    { c: 'common', n: '掠影', d: '移速 +8%', e: { spdPct: 0.08 } },
    { c: 'fine', n: '先手强化', d: '首击增伤额外 +20%', e: { atkPct: 0.14 } },
    { c: 'fine', n: '追击精进', d: '击退后下次出手间隔再降 15%', e: { spdPct: 0.10 } },
    { c: 'fine', n: '见血封喉', d: '暴击率 +8%', e: { crit: 0.08 } },
    { c: 'rare', n: '淬毒匕首', d: '命中附加 3 秒中毒，每秒 8% 攻击伤害', e: { atkPct: 0.10 } },
    { c: 'rare', n: '暗影步', d: '击杀后隐身 1 秒并贴近最近敌人', e: { dodge: 0.15 } },
    { c: 'legend', n: '千刃连击', d: '对同一目标连击每击 +12% 伤害（上限 5 层）', e: { atkPct: 0.22 } },
  ],
  crossbow: [
    { c: 'common', n: '重弩绞弦', d: '攻击 +9%', e: { atkPct: 0.09 } },
    { c: 'common', n: '稳踞', d: '生命 +9%', e: { hpPct: 0.09 } },
    { c: 'common', n: '上弦加速', d: '攻速 +5%', e: { spdPct: 0.05 } },
    { c: 'common', n: '远距瞄具', d: '射程 +8%', e: { rangePct: 0.08 } },
    { c: 'fine', n: '重矢精进', d: '固定加伤 +4', e: { atkPct: 0.10 } },
    { c: 'fine', n: '裂矢精进', d: '溅射半径 +18、伤害 +12%', e: { splashPct: 0.18, atkPct: 0.06 } },
    { c: 'fine', n: '破锤弹药', d: '对巨兽类额外 +15%', e: { thick: 0.15 } },
    { c: 'rare', n: '穿甲重弩', d: '弩矢贯穿整条直线，穿过目标吃 70% 伤害', e: { pierce: 1 } },
    { c: 'rare', n: '瘫痪弩矢', d: '命中 20% 概率定身 0.8 秒', e: { stunAdd: 0.8 } },
    { c: 'legend', n: '天雷落矢', d: '每第 5 发范围 200% 伤害并击退', e: { atkPct: 0.20, boom: 0.30 } },
  ],
  priest: [
    { c: 'common', n: '慈和祷言', d: '治疗量 +10%', e: { healPct: 0.10 } },
    { c: 'common', n: '神职袍', d: '生命 +10%', e: { hpPct: 0.10 } },
    { c: 'common', n: '祈福节奏', d: '攻速 +6%', e: { spdPct: 0.06 } },
    { c: 'common', n: '圣辉射程', d: '治疗距离 +10%', e: { rangePct: 0.10 } },
    { c: 'fine', n: '慈航精进', d: '基础治疗 +6', e: { healPct: 0.15 } },
    { c: 'fine', n: '回春精进', d: '自疗量 +50%', e: { healPct: 0.12 } },
    { c: 'fine', n: '圣光加持', d: '治疗给目标 3 秒 +8% 攻击', e: { healPct: 0.08 } },
    { c: 'rare', n: '群体祷言', d: '治疗扩散到周围另一名伤员，50% 量', e: { healPct: 0.18 } },
    { c: 'rare', n: '洁净祝福', d: '驱散减速定身，被治疗者 2 秒免控', e: { resist: 0.08 } },
    { c: 'legend', n: '复苏之光', d: '每场一次，将一名倒下同伴以 50% 生命拉回', e: { revive: 1 } },
  ],
  warlock: [
    { c: 'common', n: '秘法强化', d: '攻击 +8%', e: { atkPct: 0.08 } },
    { c: 'common', n: '奥术法袍', d: '生命 +8%', e: { hpPct: 0.08 } },
    { c: 'common', n: '咒文速咏', d: '攻速 +5%', e: { spdPct: 0.05 } },
    { c: 'common', n: '凝神咒', d: '射程 +8%', e: { rangePct: 0.08 } },
    { c: 'fine', n: '燃爆精进', d: '溅射伤害 +6', e: { splashPct: 0.15 } },
    { c: 'fine', n: '阔野精进', d: '溅射半径 +16', e: { splashPct: 0.18 } },
    { c: 'fine', n: '秘法穿透', d: '对灵体怪伤害 +15%', e: { atkPct: 0.15 } },
    { c: 'rare', n: '腐蚀印记', d: '被溅射敌人 3 秒内受秘法 +20%', e: { atkPct: 0.12 } },
    { c: 'rare', n: '灵魂引爆', d: '敌人死亡引爆灵魂，周围吃其最大生命 6%', e: { boom: 0.20 } },
    { c: 'legend', n: '陨星法阵', d: '每 6 秒在敌群落陨星，范围 160% 伤害', e: { atkPct: 0.18, boom: 0.35 } },
  ],
  banner: [
    { c: 'common', n: '挺旗', d: '生命 +10%', e: { hpPct: 0.10 } },
    { c: 'common', n: '开阔视野', d: '光环范围 +10%', e: { rangePct: 0.10 } },
    { c: 'common', n: '挥旗节奏', d: '自身攻速 +6%', e: { spdPct: 0.06 } },
    { c: 'common', n: '号令加成', d: '光环效果 +6%', e: { aura: 0.06 } },
    { c: 'fine', n: '急鼓精进', d: '攻速光环 +6%', e: { aura: 0.06 } },
    { c: 'fine', n: '固守精进', d: '减伤光环 +6%', e: { aura: 0.06 } },
    { c: 'fine', n: '振奋呐喊', d: '光环内同伴攻击 +6%', e: { aura: 0.06 } },
    { c: 'rare', n: '战旗稳固', d: '光环内同伴倒地延迟 1.5 秒', e: { aura: 0.10, resist: 0.06 } },
    { c: 'rare', n: '破阵大旗', d: '光环内同伴对首领伤害 +15%', e: { aura: 0.15 } },
    { c: 'legend', n: '王旗号令', d: '光环范围翻倍，攻防减伤各再 +10%', e: { aura: 0.20, rangePct: 0.30 } },
  ],
  lion: [
    { c: 'common', n: '厚甲', d: '生命 +12%', e: { hpPct: 0.12 } },
    { c: 'common', n: '重锤', d: '攻击 +7%', e: { atkPct: 0.07 } },
    { c: 'common', n: '坚忍', d: '受击减伤 +5%', e: { resist: 0.05 } },
    { c: 'common', n: '稳扎', d: '攻速 +5%', e: { spdPct: 0.05 } },
    { c: 'fine', n: '镇岳精进', d: '对厚皮增伤 +15%', e: { thick: 0.15 } },
    { c: 'fine', n: '横扫精进', d: '溅射半径 +18、伤害 +12%', e: { splashPct: 0.18, atkPct: 0.06 } },
    { c: 'fine', n: '坚甲', d: '受击减伤 8%', e: { resist: 0.08 } },
    { c: 'rare', n: '咆哮威慑', d: '每 8 秒咆哮，周围敌人 1.5 秒攻击 -20%', e: { atkPct: 0.10 } },
    { c: 'rare', n: '撕裂重击', d: '25% 概率重击 150% 伤害并击退', e: { crit: 0.08 } },
    { c: 'legend', n: '兽王降临', d: '高血攻速提升，低血叠 25% 减伤', e: { atkPct: 0.18, resist: 0.12 } },
  ],
  bird: [
    { c: 'common', n: '锐羽', d: '攻击 +8%', e: { atkPct: 0.08 } },
    { c: 'common', n: '轻翼', d: '生命 +8%', e: { hpPct: 0.08 } },
    { c: 'common', n: '疾射', d: '攻速 +7%', e: { spdPct: 0.07 } },
    { c: 'common', n: '远视', d: '射程 +10%', e: { rangePct: 0.10 } },
    { c: 'fine', n: '穿甲精进', d: '固定加伤 +3', e: { atkPct: 0.08 } },
    { c: 'fine', n: '连矢精进', d: '穿透后续伤害 +15%', e: { atkPct: 0.10 } },
    { c: 'fine', n: '疾风', d: '移速 +10%，风筝更快', e: { spdPct: 0.10 } },
    { c: 'rare', n: '金鹰俯冲', d: '15% 概率额外俯冲射击，80% 伤害', e: { multi: 1 } },
    { c: 'rare', n: '锐羽贯穿', d: '箭矢额外穿透 1 个目标', e: { pierce: 1 } },
    { c: 'legend', n: '箭雨天幕', d: '每 6 秒落下一轮 5 支羽箭，每支 70% 伤害', e: { atkPct: 0.16, multi: 1 } },
  ],
  hound: [
    { c: 'common', n: '厚皮', d: '生命 +11%', e: { hpPct: 0.11 } },
    { c: 'common', n: '利齿', d: '攻击 +7%', e: { atkPct: 0.07 } },
    { c: 'common', n: '盾壁', d: '减伤 +6%', e: { resist: 0.06 } },
    { c: 'common', n: '守卫节奏', d: '攻速 +5%', e: { spdPct: 0.05 } },
    { c: 'fine', n: '盾挡精进', d: '自身减伤 +6%', e: { resist: 0.06 } },
    { c: 'fine', n: '盾击精进', d: '眩晕 +0.15 秒', e: { stunAdd: 0.15 } },
    { c: 'fine', n: '护卫', d: '相邻同伴减伤 6%', e: { resist: 0.06 } },
    { c: 'rare', n: '反击獠牙', d: '格挡成功后反击一次 80% 伤害', e: { counter: 0.80 } },
    { c: 'rare', n: '坚韧皮毛', d: '生命低于 40% 再叠 15% 减伤', e: { resist: 0.10 } },
    { c: 'legend', n: '獒王守卫', d: '为相邻同伴分担 30% 伤害，叠护盾', e: { share: 0.30, resist: 0.10 } },
  ],
  chemist: [
    { c: 'common', n: '娴熟配药', d: '治疗量 +8%', e: { healPct: 0.08 } },
    { c: 'common', n: '实验服', d: '生命 +9%', e: { hpPct: 0.09 } },
    { c: 'common', n: '抛瓶节奏', d: '攻速 +6%', e: { spdPct: 0.06 } },
    { c: 'common', n: '远投', d: '射程 +8%', e: { rangePct: 0.08 } },
    { c: 'fine', n: '敷药精进', d: '治疗 +5', e: { healPct: 0.12 } },
    { c: 'fine', n: '药瓶精进', d: '溅射半径 +16、伤害 +10%', e: { splashPct: 0.16, atkPct: 0.06 } },
    { c: 'fine', n: '化验', d: '药瓶命中附加 20% 减速 1.5 秒', e: { splashPct: 0.10 } },
    { c: 'rare', n: '炼金毒雾', d: '药瓶留下毒雾，持续灼烧经过敌人', e: { boom: 0.18 } },
    { c: 'rare', n: '强效药剂', d: '被治疗同伴 4 秒内攻击 +12%', e: { healPct: 0.10 } },
    { c: 'legend', n: '瘟疫瓶', d: '药瓶扩散大范围毒云，持续受伤并减速', e: { atkPct: 0.14, boom: 0.25 } },
  ],
};

export function cardById(heroId, index) {
  const list = ROGUE_CARDS[heroId];
  return list ? list[index] : null;
}

/** 上场英雄的扁平卡池（带归属）。 */
function poolFor(state) {
  const pool = [];
  for (const heroId of state.deploy) {
    const list = ROGUE_CARDS[heroId] || [];
    list.forEach((card, index) => pool.push({ heroId, index, ...card }));
  }
  return pool;
}

function weightedPick(pool, rng) {
  const total = pool.reduce((sum, card) => sum + RARITY[card.c].weight, 0);
  let roll = rng() * total;
  for (const card of pool) {
    roll -= RARITY[card.c].weight;
    if (roll <= 0) return card;
  }
  return pool[pool.length - 1];
}

/** 抽 4 张候选，同批去重；全普通保底把第 4 张换精良。 */
export function rollOptions(state, rng = Math.random) {
  const pool = poolFor(state);
  if (!pool.length) return [];
  const picked = [];
  const seen = new Set();
  let guard = 0;
  while (picked.length < 4 && guard < 40) {
    guard += 1;
    const card = weightedPick(pool, rng);
    const key = `${card.heroId}:${card.index}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(card);
  }
  const commons = picked.filter((c) => c.c === 'common');
  if (commons.length === picked.length && picked.length === 4) {
    const finePool = pool.filter((c) => c.c === 'fine');
    if (finePool.length) {
      const replacement = weightedPick(finePool, rng);
      const idx = picked.length - 1;
      const key = `${replacement.heroId}:${replacement.index}`;
      if (!seen.has(key)) {
        picked[idx] = replacement;
      }
    }
  }
  return picked;
}

const EMPTY_MOD = () => ({
  atkPct: 0, hpPct: 0, spdPct: 0, rangePct: 0, resist: 0, crit: 0, dodge: 0,
  healPct: 0, splashPct: 0, stunAdd: 0, pierce: 0, thick: 0, aura: 0,
  boom: 0, multi: 0, counter: 0, share: 0, revive: 0,
});

/** 把一张卡的效果累加进英雄修饰，并按 kit/等级重算面板。 */
export function applyCard(state, heroId, card) {
  const hero = state.heroes.find((h) => h.id === heroId);
  const kit = state.kits[heroId];
  if (!hero || !kit) return false;
  if (!state.rogue) state.rogue = {};
  if (!state.rogue[heroId]) state.rogue[heroId] = [];
  // 机制卡同名只取一层；数值卡可重复叠加。
  const existing = state.rogue[heroId].find((item) => item.index === card.index);
  const mechKeys = ['boom', 'multi', 'counter', 'share', 'revive', 'pierce', 'dodge', 'aura'];
  const isMech = Object.keys(card.e).some((k) => mechKeys.includes(k));
  if (existing && isMech) {
    // 重复机制卡转为等值攻击补偿
    hero.damage = Math.max(1, Math.round(hero.damage * 1.10));
    return true;
  }
  state.rogue[heroId].push({ index: card.index, c: card.c, n: card.n });
  if (!hero.rogueMod) hero.rogueMod = EMPTY_MOD();
  const mod = hero.rogueMod;
  for (const [k, v] of Object.entries(card.e)) {
    mod[k] = (mod[k] || 0) + v;
  }
  refreshRoguePanel(state, hero);
  return true;
}

/** 依据累积修饰重算英雄面板（基础值来自 kit 与喂粮等级）。 */
export function refreshRoguePanel(state, hero) {
  const kit = state.kits[hero.id];
  if (!kit || !hero.rogueMod) return;
  const mod = hero.rogueMod;
  const level = state.levels[hero.id] || 1;
  hero.damage = Math.max(1, Math.round(levelDamage(kit, level) * (1 + mod.atkPct)));
  const maxHp = Math.max(1, Math.round(levelHp(kit, level) * (1 + mod.hpPct)));
  const ratio = hero.maxHp > 0 ? hero.hp / hero.maxHp : 1;
  hero.maxHp = maxHp;
  hero.hp = Math.max(1, Math.round(maxHp * ratio));
  hero.range = kit.range * (1 + mod.rangePct);
  hero.resist = (kit.resist || 0) + mod.resist;
  hero.crit = (kit.crit || 0) + mod.crit;
  hero.spdMul = 1 + mod.spdPct;
  hero.dodge = mod.dodge;
  hero.boom = mod.boom;
  hero.multi = mod.multi;
  hero.counter = mod.counter;
  hero.share = mod.share;
  hero.revive = mod.revive;
  hero.pierce = mod.pierce;
  hero.thick = mod.thick;
  hero.aura = mod.aura;
  hero.healPct = mod.healPct;
  hero.stunAdd = mod.stunAdd;
  hero.splashPct = mod.splashPct;
}

export { EMPTY_MOD };
