/**
 * Procedural building specs for Scarlet Oath.
 * Palettes / silhouettes intentionally diverge from classic RTS references.
 */
export const BUILDING_SPECS = {
  _meta: {
    version: 1,
    note: 'WC3-inspired roles with recolored shapes for Scarlet Oath',
  },

  // —— 装饰物 ——
  decor_shed: {
    id: 'decor_shed', label: '村舍棚屋', faction: 'decor', scale: 1,
    palette: { primary: '#a1887f', secondary: '#6d4c41', accent: '#ef6c00', roof: '#5d4037', trim: '#d7ccc8' },
  },
  decor_hay: {
    id: 'decor_hay', label: '草垛', faction: 'decor', scale: 1,
    palette: { primary: '#f9a825', secondary: '#fbc02d', accent: '#c0ca33', roof: '#8d6e63', trim: '#6d4c41' },
  },
  decor_crates: {
    id: 'decor_crates', label: '货箱堆', faction: 'decor', scale: 1,
    palette: { primary: '#8d6e63', secondary: '#5d4037', accent: '#bf360c', roof: '#455a64', trim: '#ffcc80' },
  },
  decor_well: {
    id: 'decor_well', label: '石井', faction: 'decor', scale: 1,
    palette: { primary: '#78909c', secondary: '#546e7a', accent: '#4e342e', roof: '#37474f', trim: '#bcaaa4', glow: '#90caf9' },
  },
  decor_lantern: {
    id: 'decor_lantern', label: '路灯柱', faction: 'decor', scale: 1,
    palette: { primary: '#455a64', secondary: '#37474f', accent: '#ff8f00', roof: '#263238', trim: '#90a4ae', glow: '#ffe082' },
  },
  decor_ruin: {
    id: 'decor_ruin', label: '残垣拱门', faction: 'decor', scale: 1,
    palette: { primary: '#90a4ae', secondary: '#607d8b', accent: '#795548', roof: '#455a64', trim: '#cfd8dc' },
  },
  decor_stall: {
    id: 'decor_stall', label: '市集摊位', faction: 'decor', scale: 1,
    palette: { primary: '#a1887f', secondary: '#6d4c41', accent: '#c62828', roof: '#e57373', trim: '#efebe9', glow: '#ffcc80' },
  },
  decor_tent: {
    id: 'decor_tent', label: '旅人帐篷', faction: 'decor', scale: 1,
    palette: { primary: '#00897b', secondary: '#004d40', accent: '#ffb300', roof: '#00695c', trim: '#bcaaa4' },
  },

  // —— 人族风（暖石 + 猩红铜饰，非蓝白） ——
  hu_hall: {
    id: 'hu_hall', label: '誓约议厅', faction: 'human', scale: 1.05,
    palette: { primary: '#bcaaa4', secondary: '#8d6e63', accent: '#c62828', roof: '#4e342e', trim: '#eceff1', glow: '#ffecb3' },
  },
  hu_barracks: {
    id: 'hu_barracks', label: '征募营房', faction: 'human', scale: 1,
    palette: { primary: '#a1887f', secondary: '#6d4c41', accent: '#d84315', roof: '#5d4037', trim: '#d7ccc8' },
  },
  hu_farm: {
    id: 'hu_farm', label: '粮仓农舍', faction: 'human', scale: 1,
    palette: { primary: '#cbb09b', secondary: '#8d6e63', accent: '#f9a825', roof: '#6d4c41', trim: '#efebe9' },
  },
  hu_tower: {
    id: 'hu_tower', label: '铜徽哨塔', faction: 'human', scale: 1,
    palette: { primary: '#b0bec5', secondary: '#78909c', accent: '#bf360c', roof: '#37474f', trim: '#eceff1', glow: '#ffe0b2' },
  },
  hu_forge: {
    id: 'hu_forge', label: '锻火工坊', faction: 'human', scale: 1,
    palette: { primary: '#8d6e63', secondary: '#5d4037', accent: '#ff6d00', roof: '#455a64', trim: '#b0bec5', glow: '#ff6d00' },
  },
  hu_sanctum: {
    id: 'hu_sanctum', label: '星辉圣堂', faction: 'human', scale: 1,
    palette: { primary: '#90a4ae', secondary: '#607d8b', accent: '#00838f', roof: '#37474f', trim: '#e0f7fa', glow: '#4dd0e1' },
  },

  // —— 兽族风（赭石皮 + 橄榄铁，非草绿） ——
  or_hall: {
    id: 'or_hall', label: '赭石大会堂', faction: 'orc', scale: 1.05,
    palette: { primary: '#a1887f', secondary: '#6d4c41', accent: '#ef6c00', roof: '#558b2f', trim: '#d7ccc8', glow: '#ff8a65' },
  },
  or_barracks: {
    id: 'or_barracks', label: '战牙营垒', faction: 'orc', scale: 1,
    palette: { primary: '#8d6e63', secondary: '#4e342e', accent: '#f57c00', roof: '#33691e', trim: '#bcaaa4' },
  },
  or_burrow: {
    id: 'or_burrow', label: '地穴窝棚', faction: 'orc', scale: 1,
    palette: { primary: '#795548', secondary: '#5d4037', accent: '#9e9d24', roof: '#33691e', trim: '#a1887f' },
  },
  or_tower: {
    id: 'or_tower', label: '尖刺瞭望', faction: 'orc', scale: 1,
    palette: { primary: '#6d4c41', secondary: '#4e342e', accent: '#ff8f00', roof: '#558b2f', trim: '#d7ccc8', glow: '#ff8a65' },
  },
  or_lodge: {
    id: 'or_lodge', label: '灵鼓祭屋', faction: 'orc', scale: 1,
    palette: { primary: '#8d6e63', secondary: '#5d4037', accent: '#c0ca33', roof: '#33691e', trim: '#aed581', glow: '#aed581' },
  },

  // —— 暗夜风（青苔树干 + 紫罗兰光，非经典紫夜） ——
  ne_tree: {
    id: 'ne_tree', label: '翠冠生命树', faction: 'nightelf', scale: 1.08,
    palette: { primary: '#5d4037', secondary: '#2e7d32', accent: '#7b1fa2', roof: '#1b5e20', trim: '#a5d6a7', glow: '#b39ddb' },
  },
  ne_ancient: {
    id: 'ne_ancient', label: '战枝古树', faction: 'nightelf', scale: 1.05,
    palette: { primary: '#6d4c41', secondary: '#388e3c', accent: '#8e24aa', roof: '#1b5e20', trim: '#c5e1a5', glow: '#ce93d8' },
  },
  ne_moonwell: {
    id: 'ne_moonwell', label: '银泉月井', faction: 'nightelf', scale: 1,
    palette: { primary: '#546e7a', secondary: '#37474f', accent: '#7e57c2', roof: '#455a64', trim: '#b0bec5', glow: '#81d4fa' },
  },
  ne_hall: {
    id: 'ne_hall', label: '狩月会厅', faction: 'nightelf', scale: 1,
    palette: { primary: '#6d4c41', secondary: '#2e7d32', accent: '#ab47bc', roof: '#1b5e20', trim: '#dcedc8', glow: '#ce93d8' },
  },

  // —— 不死风（骨白 + 霜青，非瘟疫绿） ——
  ud_necro: {
    id: 'ud_necro', label: '霜骨主城', faction: 'undead', scale: 1.08,
    palette: { primary: '#90a4ae', secondary: '#607d8b', accent: '#00838f', roof: '#37474f', trim: '#eceff1', glow: '#80cbc4' },
  },
  ud_crypt: {
    id: 'ud_crypt', label: '幽墓地穴', faction: 'undead', scale: 1,
    palette: { primary: '#78909c', secondary: '#455a64', accent: '#00695c', roof: '#263238', trim: '#cfd8dc', glow: '#b2dfdb' },
  },
  ud_zig: {
    id: 'ud_zig', label: '霜棱塔阶', faction: 'undead', scale: 1,
    palette: { primary: '#b0bec5', secondary: '#78909c', accent: '#00acc1', roof: '#455a64', trim: '#eceff1', glow: '#4dd0e1' },
  },
  ud_grave: {
    id: 'ud_grave', label: '寒冢园', faction: 'undead', scale: 1,
    palette: { primary: '#90a4ae', secondary: '#546e7a', accent: '#00897b', roof: '#37474f', trim: '#cfd8dc', glow: '#80cbc4' },
  },
  ud_temple: {
    id: 'ud_temple', label: '咒霜神殿', faction: 'undead', scale: 1,
    palette: { primary: '#78909c', secondary: '#455a64', accent: '#26c6da', roof: '#263238', trim: '#e0f7fa', glow: '#26c6da' },
  },

  // —— 中立功能 ——
  nu_merc: {
    id: 'nu_merc', label: '佣兵营地', faction: 'neutral', scale: 1,
    palette: { primary: '#8d6e63', secondary: '#5d4037', accent: '#f9a825', roof: '#6d4c41', trim: '#ffe082' },
  },
  nu_lab: {
    id: 'nu_lab', label: '机巧工棚', faction: 'neutral', scale: 1,
    palette: { primary: '#78909c', secondary: '#546e7a', accent: '#ff8f00', roof: '#37474f', trim: '#ffd54f', glow: '#ffd54f' },
  },
  nu_tavern: {
    id: 'nu_tavern', label: '边境酒馆', faction: 'neutral', scale: 1,
    palette: { primary: '#a1887f', secondary: '#6d4c41', accent: '#c62828', roof: '#4e342e', trim: '#ffcc80', glow: '#ffe082' },
  },
  nu_fountain_hp: {
    id: 'nu_fountain_hp', label: '生命泉', faction: 'neutral', scale: 1,
    palette: { primary: '#81c784', secondary: '#558b2f', accent: '#69f0ae', roof: '#2e7d32', trim: '#c8e6c9', glow: '#69f0ae' },
  },
  nu_fountain_mp: {
    id: 'nu_fountain_mp', label: '魔力泉', faction: 'neutral', scale: 1,
    palette: { primary: '#64b5f6', secondary: '#1565c0', accent: '#82b1ff', roof: '#0d47a1', trim: '#bbdefb', glow: '#82b1ff' },
  },
  nu_market: {
    id: 'nu_market', label: '流浪市集', faction: 'neutral', scale: 1,
    palette: { primary: '#bcaaa4', secondary: '#8d6e63', accent: '#ef6c00', roof: '#5d4037', trim: '#ffcc80', glow: '#ffcc80' },
  },
  nu_gate: {
    id: 'nu_gate', label: '传送门框', faction: 'neutral', scale: 1,
    palette: { primary: '#7e57c2', secondary: '#4527a0', accent: '#ea80fc', roof: '#311b92', trim: '#d1c4e9', glow: '#b388ff' },
  },

  // 兼容旧 props
  hut: {
    id: 'hut', label: '村屋', faction: 'decor', scale: 1,
    palette: { primary: '#a1887f', secondary: '#6d4c41', accent: '#ef6c00', roof: '#5d4037', trim: '#d7ccc8' },
  },
  wall: {
    id: 'wall', label: '石墙', faction: 'decor', scale: 1,
    palette: { primary: '#90a4ae', secondary: '#607d8b', accent: '#546e7a', roof: '#455a64', trim: '#cfd8dc' },
  },
};

/** 第一章建筑展示场：南岸空地网格 */
export const BUILDING_GALLERY = {
  originX: 4,
  originZ: 3,
  cols: 7,
  spacingX: 2.7,
  spacingZ: 2.6,
  /** 清空/铺平用的矩形（含边距） */
  pad: { x0: 2, z0: 1, x1: 23, z1: 14 },
  order: [
    'decor_shed', 'decor_hay', 'decor_crates', 'decor_well', 'decor_lantern', 'decor_ruin', 'decor_stall',
    'decor_tent', 'hu_hall', 'hu_barracks', 'hu_farm', 'hu_tower', 'hu_forge', 'hu_sanctum',
    'or_hall', 'or_barracks', 'or_burrow', 'or_tower', 'or_lodge', 'ne_tree', 'ne_ancient',
    'ne_moonwell', 'ne_hall', 'ud_necro', 'ud_crypt', 'ud_zig', 'ud_grave', 'ud_temple',
    'nu_merc', 'nu_lab', 'nu_tavern', 'nu_fountain_hp', 'nu_fountain_mp', 'nu_market', 'nu_gate',
  ],
};

export function makeBuildingGalleryProps() {
  const { originX, originZ, cols, spacingX, spacingZ, order } = BUILDING_GALLERY;
  return order.map((kitId, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return {
      id: `visb_${kitId}`,
      type: 'building_vis',
      kitId,
      visualOnly: true,
      x: originX + col * spacingX,
      z: originZ + row * spacingZ,
    };
  });
}
