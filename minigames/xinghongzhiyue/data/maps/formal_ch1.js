/** Formal chapter 1 — 《暮村血契》 MapBlueprint */
export const FORMAL_CH1 = {
  id: 'formal_ch1',
  title: '暮村血契',
  size: { W: 48, H: 36 },
  expandS: 3.5,
  seed: 41001,
  // 侧袋锚点（主线侧翼 + 西北/东南离线区填充）；坐标为缩放前，加载时随 expandS 放大
  sidePockets: [
    // R0：田 + 井西（开章同 cell 仍控软顶）
    { id: 'pk_village_field', region: 'R0_village', x: 8, z: 6, campQuota: { min: 2, max: 2 }, farmQuota: { min: 3, max: 4 }, spawnPoints: [{ x: 8, z: 6 }, { x: 10, z: 5 }, { x: 7, z: 8 }, { x: 11, z: 7 }] },
    { id: 'pk_village_well', region: 'R0_village', x: 16, z: 5.5, campQuota: { min: 1, max: 1 }, farmQuota: { min: 2, max: 2 }, spawnPoints: [{ x: 16, z: 5.5 }, { x: 17, z: 7 }, { x: 15, z: 6.5 }] },
    // R1：磨坊南岸 + 湾礁 + 西北林野（小地图左下真空区）
    { id: 'pk_mill_south', region: 'R1_millshore', x: 18, z: 20, campQuota: { min: 4, max: 5 }, farmQuota: { min: 6, max: 8 }, spawnPoints: [{ x: 18, z: 20 }, { x: 16, z: 18 }, { x: 20, z: 21 }, { x: 14, z: 20 }, { x: 19, z: 17 }, { x: 17, z: 22 }, { x: 15, z: 21 }, { x: 21, z: 19 }] },
    { id: 'pk_west_glade', region: 'R1_millshore', x: 5, z: 20, campQuota: { min: 3, max: 4 }, farmQuota: { min: 5, max: 7 }, spawnPoints: [{ x: 5, z: 20 }, { x: 4, z: 18 }, { x: 7, z: 22 }, { x: 3, z: 21 }, { x: 6, z: 17 }, { x: 8, z: 19 }] },
    { id: 'pk_west_ridge', region: 'R1_millshore', x: 6, z: 28, campQuota: { min: 2, max: 3 }, farmQuota: { min: 4, max: 5 }, spawnPoints: [{ x: 6, z: 28 }, { x: 4, z: 26 }, { x: 8, z: 30 }, { x: 5, z: 31 }, { x: 9, z: 27 }] },
    { id: 'pk_cove_shelf', region: 'R1b_cove', x: 34, z: 22, campQuota: { min: 2, max: 3 }, farmQuota: { min: 4, max: 5 }, spawnPoints: [{ x: 34, z: 22 }, { x: 36, z: 21 }, { x: 33, z: 24 }, { x: 35, z: 23 }, { x: 37, z: 23 }] },
    // R2 东岸 + 东南浅丘（小地图右上真空区）
    { id: 'pk_ford_south', region: 'R2_ford', x: 40, z: 14, campQuota: { min: 3, max: 4 }, farmQuota: { min: 5, max: 7 }, spawnPoints: [{ x: 40, z: 14 }, { x: 42, z: 15 }, { x: 38, z: 13 }, { x: 41, z: 17 }, { x: 39, z: 16 }, { x: 43, z: 14 }] },
    { id: 'pk_se_shelf', region: 'R2_ford', x: 40, z: 6, campQuota: { min: 3, max: 4 }, farmQuota: { min: 5, max: 7 }, spawnPoints: [{ x: 40, z: 6 }, { x: 42, z: 5 }, { x: 38, z: 7 }, { x: 44, z: 8 }, { x: 41, z: 9 }, { x: 37, z: 5 }] },
    { id: 'pk_se_ruin', region: 'R2_ford', x: 45, z: 11, campQuota: { min: 2, max: 3 }, farmQuota: { min: 4, max: 5 }, spawnPoints: [{ x: 45, z: 11 }, { x: 46, z: 9 }, { x: 44, z: 13 }, { x: 43, z: 8 }, { x: 46, z: 12 }] },
    // R3 北径 + 东北突脊
    { id: 'pk_north_shelf', region: 'R3_northpath', x: 40, z: 28, campQuota: { min: 3, max: 4 }, farmQuota: { min: 5, max: 7 }, spawnPoints: [{ x: 40, z: 28 }, { x: 42, z: 31 }, { x: 38, z: 29 }, { x: 41, z: 32 }, { x: 39, z: 30 }, { x: 37, z: 31 }] },
    { id: 'pk_ne_spur', region: 'R3_northpath', x: 44, z: 32, campQuota: { min: 2, max: 3 }, farmQuota: { min: 4, max: 5 }, spawnPoints: [{ x: 44, z: 32 }, { x: 46, z: 30 }, { x: 43, z: 34 }, { x: 45, z: 33 }, { x: 42, z: 33 }] },
  ],
  // 恢复泉水 hints（缩放前坐标）；不足时由 seedHealingSprings 自动补点
  springHints: [
    { id: 'sp_village_yard', x: 9, z: 7 },
    { id: 'sp_mill_clearing', x: 20, z: 18 },
    { id: 'sp_west_glade', x: 6, z: 22 },
    { id: 'sp_ford_shelf', x: 38, z: 16 },
    { id: 'sp_se_shelf', x: 41, z: 7, requireFlag: 'landedFord' },
    { id: 'sp_north_rest', x: 34, z: 29, requireFlag: 'rockCleared' },
  ],
  cliffBands: [
    // 镇门折线横贯北出村路：只做高墙，禁止 fallTeleport（否则门北平地会被标成坠崖带）
    { id: 'ch1_gate_rim', polyline: [[0, 11.2], [10, 11.2], [14, 11.2], [26, 11.2]], drop: 11, block: true, fallTeleport: false, safePoint: { x: 12, z: 8 } },
    // 落石折线北侧即北径可走区；坠落只留给真正地图外缘（西墙）
    { id: 'ch1_rock_rim', polyline: [[28, 23.6], [36, 23.6], [44, 23.6]], drop: 12, block: true, fallTeleport: false, safePoint: { x: 36, z: 17 } },
    { id: 'ch1_west_wall', polyline: [[2, 2], [2, 14], [2, 24]], drop: 10, block: true, fallTeleport: true, safePoint: { x: 8, z: 8 } },
  ],
  regions: [
    {
      id: 'R0_village',
      title: '暮村',
      mood: 'village',
      spawnHint: { x: 8, z: 2.4 },
      poly: [[4, 2], [22, 3], [21, 11], [14, 14], [6, 13], [3, 8]],
    },
    {
      id: 'R1_millshore',
      title: '磨坊岸',
      mood: 'millshore',
      spawnHint: { x: 24, z: 16 },
      // 向西/北扩：覆盖镇门以北、河西林野（小地图左下离线区）
      poly: [[2, 12], [25, 11], [26, 22], [18, 28], [8, 32], [2, 30], [2, 18]],
    },
    {
      id: 'R1b_cove',
      title: '湾礁架',
      mood: 'cove',
      spawnHint: { x: 32, z: 22 },
      poly: [[31, 18], [38, 17], [39, 25], [33, 26]],
    },
    {
      id: 'R2_ford',
      title: '渡口东岸',
      mood: 'ford',
      spawnHint: { x: 36, z: 17 },
      // 西缘贴河心东岸；向南扩覆盖东南浅丘（小地图右上离线区）
      poly: [[28.5, 3], [47, 3], [47, 23], [29, 22]],
    },
    {
      id: 'R3_northpath',
      title: '北径崖路',
      mood: 'northpath',
      spawnHint: { x: 36, z: 30 },
      // 向东北扩，填满地图上缘
      poly: [[28, 23], [47, 24], [47, 35], [30, 35]],
    },
  ],
  barriers: [
    {
      id: 'B_gate_town',
      kind: 'gate',
      from: 'R0_village',
      to: 'R1_millshore',
      anchor: { x: 12, z: 12 },
      unlockFlag: 'gateOpen',
      // 西接地图边、东接河岸，堵住左右绕坡；开门只清 passage；只向村外(+Z)加厚
      rect: { x0: 0, z0: 11, x1: 26, z1: 13 },
      passage: { x0: 10, z0: 11, x1: 14, z1: 13 },
      thickenZ: 1,
      // 两侧端头向南回弯，防止贴边绕过薄墙
      endWings: { depth: 3, width: 3 },
      unlockCutscene: 'gate_open',
    },
    {
      id: 'B_river',
      kind: 'river',
      from: 'R1_millshore',
      to: 'R2_ford',
      anchor: { x: 28, z: 16 },
      unlockFlag: 'landedFord',
    },
    {
      id: 'B_rock_north',
      kind: 'rockfall',
      from: 'R2_ford',
      to: 'R3_northpath',
      anchor: { x: 36, z: 23 },
      unlockFlag: 'rockCleared',
      rect: { x0: 28, z0: 22, x1: 44, z1: 24 },
      passage: { x0: 33, z0: 22, x1: 39, z1: 24 },
      unlockCutscene: 'rock_blast',
    },
  ],
  stages: [
    {
      id: 'S1',
      openRegions: ['R0_village'],
      goals: [
        { flag: 'mayorTalk', x: 10, z: 8 },
        { flag: 'gnollsCleared', x: 14, z: 9 },
        { flag: 'gateOpen', x: 12, z: 10.2 },
      ],
      unlockOnClear: 'B_gate_town',
      failHint: '还有事要做不要到处乱跑',
    },
    {
      id: 'S2',
      openRegions: ['R0_village', 'R1_millshore', 'R1b_cove'],
      goals: [
        { flag: 'shoreCleared', x: 18, z: 20 },
        { flag: 'dockOk', x: 24, z: 16 },
        { flag: 'landedFord', x: 36, z: 17 },
      ],
      unlockOnClear: 'B_river',
      failHint: '还有事要做不要到处乱跑',
    },
    {
      id: 'S3',
      openRegions: ['R0_village', 'R1_millshore', 'R1b_cove', 'R2_ford'],
      goals: [
        { flag: 'kaneJoined', x: 36, z: 17 },
        { flag: 'gotExplosives', x: 38, z: 19 },
      ],
      unlockOnClear: 'B_rock_north',
      failHint: '还有事要做不要到处乱跑',
    },
    {
      id: 'S4',
      openRegions: ['R0_village', 'R1_millshore', 'R1b_cove', 'R2_ford', 'R3_northpath'],
      goals: [
        { flag: 'boss1', x: 36, z: 30 },
        { flag: 'ch1Done', x: 36, z: 30 },
      ],
      unlockOnClear: null,
      failHint: '还有事要做不要到处乱跑',
    },
  ],
  sideContent: [
    { id: 'well_chest', region: 'R0_village', x: 6, z: 7, kind: 'chest' },
    { id: 'cove_chest', region: 'R1b_cove', x: 35, z: 21, kind: 'chest' },
    { id: 'west_chest', region: 'R1_millshore', x: 4, z: 26, kind: 'chest' },
    { id: 'se_chest', region: 'R2_ford', x: 44, z: 6, kind: 'chest' },
  ],
  entities: {
    interactives: [
      { id: 'mayor', type: 'npc', x: 10, z: 8, name: '村长', talk: 'mayor' },
      // 放在封墙南侧可走区，玩家能站到互动距离内
      { id: 'gate_town', type: 'gate', x: 12, z: 10.2, name: '镇北木门' },
      { id: 'priest', type: 'npc', x: 8, z: 10, name: '村庄牧师', talk: 'heal' },
      { id: 'forge', type: 'forge', x: 11, z: 9, name: '铁匠铺' },
      { id: 'shop', type: 'shop', x: 14, z: 10, name: '补给商' },
      { id: 'dock', type: 'dock', x: 24, z: 16, name: '河畔船坞', repaired: false },
      // heal_spring 由 seedHealingSprings 注入（hints + 自动补点）
      { id: 'explosives', type: 'crate', x: 38, z: 19, name: '炸药箱' },
      // 放在落石墙南缘外，保证站到互动半径内（墙心 23 会把人堵在 BLOCK 外够不着）
      { id: 'rockfall', type: 'rockfall', x: 36, z: 21.2, name: '落石堆' },
      { id: 'well_chest', type: 'chest', x: 6, z: 7, opened: false, loot: ['potion'], bonusWood: 3 },
      { id: 'cove_chest', type: 'chest', x: 35, z: 21, opened: false, loot: ['leather'], bonusGold: 18 },
      { id: 'west_chest', type: 'chest', x: 4, z: 26, opened: false, loot: ['potion'], bonusGold: 12, bonusWood: 2 },
      { id: 'se_chest', type: 'chest', x: 44, z: 6, opened: false, loot: ['iron_ore'], bonusGold: 20 },
    ],
    pickups: [
      { id: 'p_gatekey', item: 'courage_ring', x: 14.2, z: 9.4, taken: false, gateKey: true },
    ],
    props: [
      { id: 'hut', type: 'building', kitId: 'hut', x: 8, z: 6 },
      // 镇门两侧石垛（门本体由 interactive gate 程序化木门绘制）
      { id: 'gate_wall_l', type: 'wall', kitId: 'wall', x: 8.2, z: 12.2 },
      { id: 'gate_wall_r', type: 'wall', kitId: 'wall', x: 15.8, z: 12.2 },
    ],
    enemies: [
      // 村口可走区（镇门墙 z≈11+ 为 BLOCK）；低仇恨+拴绳，不追进南侧出生点
      { id: 'gn1', x: 10.2, z: 9.9, tier: 2, gnoll: true, extra: { aggro: 4.2, homeX: 10.2, homeZ: 9.9, leash: 3.5 } },
      { id: 'gn2', x: 12.5, z: 10.05, tier: 2, gnoll: true, extra: { aggro: 4.2, homeX: 12.5, homeZ: 10.05, leash: 3.5 } },
      { id: 'gn3', x: 14.8, z: 9.85, tier: 2, gnoll: true, extra: { aggro: 4.2, homeX: 14.8, homeZ: 9.85, leash: 3.5 } },
      // 未开门前休眠：不进村、不拉仇恨
      { id: 'dock1', x: 23, z: 15, tier: 2, ambush: true, dormantUntilOpen: true },
      { id: 'dock2', x: 25, z: 17, tier: 2, ambush: true, dormantUntilOpen: true },
      { id: 'ford1', x: 34, z: 18, tier: 2, dormantUntilOpen: true },
      { id: 'ford2', x: 39, z: 16, tier: 2, dormantUntilOpen: true },
      { id: 'boss_vanguard', x: 36, z: 30, tier: 3, boss: true, dormantUntilOpen: true, extra: { name: '血色先锋', id: 'boss_vanguard' } },
    ],
  },
};