// 装备系统：材料只提供耐久、压力容量与重量特性，不直接加伤害。
// 附魔来自「凝聚 = 散溢」的平衡配方，作为独立被动生效，不改法术的伤害面板。
import { ELEMENTS } from './elements.js';

export const MATERIALS = [
  { id: 'iron', name: '粗铁', durability: 60, capacity: 10, weight: 6, perk: null, tip: '最低档，只够放低阶附魔' },
  { id: 'steel', name: '精钢', durability: 100, capacity: 16, weight: 5, perk: 'repair', tip: '修复效率 +20%' },
  { id: 'frost', name: '霜银', durability: 140, capacity: 24, weight: 4, perk: 'coldRelief', tip: '冰系附魔压力 -20%' },
  { id: 'mithril', name: '秘银', durability: 180, capacity: 32, weight: 3, perk: 'lightSwap', tip: '置换按重量 -2 计' },
  { id: 'starfall', name: '星陨', durability: 220, capacity: 44, weight: 2, perk: 'enchantBoost', tip: '附魔强度 +15%' },
];

export const SLOTS = [
  { id: 'staff', name: '法杖' },
  { id: 'armor', name: '护甲' },
];

export function materialOf(id) {
  for (const m of MATERIALS) {
    if (m.id === id) return m;
  }
  return MATERIALS[0];
}

export function materialIndex(id) {
  for (let i = 0; i < MATERIALS.length; i += 1) {
    if (MATERIALS[i].id === id) return i;
  }
  return 0;
}

export function slotName(id) {
  for (const s of SLOTS) {
    if (s.id === id) return s.name;
  }
  return id;
}

export function makeGear(materialId) {
  const m = materialOf(materialId);
  return {
    material: m.id,
    durability: m.durability,
    maxDurability: m.durability,
    capacity: m.capacity,
    weight: m.weight,
    enchant: null,
  };
}

const KIND_NAMES = { burn: '灼烧', haste: '减读条', guard: '减伤' };

/**
 * 把一条平衡型法术写成附魔。
 * 主导元素决定主效果，浓度最高的非主导标签决定副被动。
 */
export function deriveEnchant(spell, materialId) {
  if (!spell || spell.form !== 'enchant' || !spell.total) return null;
  const m = materialOf(materialId);
  const boost = m.perk === 'enchantBoost' ? 1.15 : 1;
  let pressure = spell.pressure;
  if (m.perk === 'coldRelief' && spell.dom === 'ice') pressure = Math.max(1, Math.round(pressure * 0.8));
  const kind = spell.dom === 'fire' ? 'burn' : spell.dom === 'bolt' ? 'haste' : 'guard';
  let strength = Math.max(1, Math.round(spell.damage * 0.35 * boost));
  const domTags = (ELEMENTS[spell.dom] && ELEMENTS[spell.dom].tags) || [];
  let passive = null;
  const tags = spell.tags || [];
  for (const t of tags) {
    if (domTags.indexOf(t.id) >= 0) continue;
    if (t.id === 'retention') {
      passive = { id: 'lasting', text: '效果时长 +20%' };
      break;
    }
    if (t.id === 'cohesion') {
      passive = { id: 'focused', text: '附魔强度 +10%' };
      break;
    }
    if (t.id === 'swift') {
      passive = { id: 'quick', text: '触发间隔 -15%' };
      break;
    }
  }
  if (passive && passive.id === 'focused') strength = Math.max(1, Math.round(strength * 1.1));
  return {
    kind: kind,
    kindName: KIND_NAMES[kind],
    name: spell.name,
    strength: strength,
    pressure: pressure,
    duration: passive && passive.id === 'lasting' ? 2.4 : 2,
    interval: passive && passive.id === 'quick' ? 0.85 : 1,
    passive: passive,
  };
}

export function enchantText(gear) {
  if (!gear || !gear.enchant) return '无附魔';
  const e = gear.enchant;
  let text = e.name + ' · ' + e.kindName + ' ' + e.strength;
  if (e.passive) text += ' · ' + e.passive.text;
  return text;
}

// 附魔压力与容量的关系决定磨损：超出部分按 1.5 倍每秒额外磨损
export function gearOverload(gear) {
  if (!gear || !gear.enchant) return 0;
  return Math.max(0, gear.enchant.pressure - gear.capacity);
}
