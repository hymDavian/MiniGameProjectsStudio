/**
 * Procedural voxel world items: chest fallback + unique pickup meshes.
 * Unique items get emissive accent; client adds float + glow light.
 */

const MAT_CACHE = new Map();

function col(hex) {
  if (typeof hex === 'number') return hex;
  return parseInt(String(hex).replace('#', ''), 16);
}

function mat(THREE, hex, opts = {}) {
  const c = col(hex);
  const em = opts.emissive != null ? col(opts.emissive) : c;
  const emI = opts.emissiveIntensity != null ? Math.max(opts.emissiveIntensity, 0.18) : 0.2;
  const rough = opts.roughness ?? 0.5;
  const metal = opts.metalness ?? 0.16;
  const key = `${c}|${rough}|${metal}|${em}|${emI}|flat`;
  let m = MAT_CACHE.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: c,
      roughness: rough,
      metalness: metal,
      emissive: em,
      emissiveIntensity: emI,
      flatShading: true,
    });
    m.userData.entityLit = true;
    m.userData.baseEmissiveIntensity = emI;
    MAT_CACHE.set(key, m);
  }
  return m;
}

function box(THREE, w, h, d, color, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(THREE, color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(THREE, rT, rB, h, color, x, y, z, opts = {}, segs = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, segs), mat(THREE, color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function sphere(THREE, r, color, x, y, z, opts = {}, segs = 8) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, segs, segs), mat(THREE, color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** 敞口金宝箱：金色箱体 + 掀开箱盖，供世界交互晃动 */
export function buildChest(THREE, opts = {}) {
  const root = new THREE.Group();
  root.name = 'item:chest';
  const s = opts.scale || 1;
  const gold = {
    body: 0xf0c36a,
    deep: 0xb8893d,
    bright: 0xffe082,
    rim: 0xffecb3,
    dark: 0x8a6428,
  };
  const metal = { metalness: 0.72, roughness: 0.32, emissive: gold.bright, emissiveIntensity: 0.28 };
  const metalSoft = { metalness: 0.55, roughness: 0.4, emissive: gold.body, emissiveIntensity: 0.22 };

  // 晃动枢轴：客户端只转/抖这个节点，血条无关
  const bob = new THREE.Group();
  bob.name = 'chestBob';

  // 箱身
  const body = box(THREE, 0.78, 0.38, 0.54, gold.body, 0, 0.22, 0, metalSoft);
  body.name = 'chestBody';
  const inner = box(THREE, 0.62, 0.22, 0.4, gold.dark, 0, 0.28, 0, {
    metalness: 0.35, roughness: 0.55, emissive: 0xffb300, emissiveIntensity: 0.45,
  });
  inner.name = 'chestInner';
  // 箍带 / 包角
  const band = box(THREE, 0.82, 0.08, 0.58, gold.bright, 0, 0.34, 0, metal);
  const bandV = box(THREE, 0.1, 0.36, 0.56, gold.deep, 0, 0.22, 0, metalSoft);
  const foot = (x, z) => box(THREE, 0.12, 0.1, 0.12, gold.deep, x, 0.05, z, metalSoft);
  // 锁扣（掀盖后挂在前檐）
  const lock = box(THREE, 0.14, 0.12, 0.1, gold.bright, 0, 0.4, 0.3, metal);

  // 箱盖：绕后沿掀开（打开状态）
  const lidPivot = new THREE.Group();
  lidPivot.name = 'chestLidPivot';
  lidPivot.position.set(0, 0.42, -0.22);
  lidPivot.rotation.x = -1.05; // ~60° 打开
  const lid = box(THREE, 0.8, 0.14, 0.56, gold.body, 0, 0.07, 0.22, metal);
  lid.name = 'chestLid';
  const lidBand = box(THREE, 0.84, 0.06, 0.58, gold.bright, 0, 0.12, 0.22, metal);
  const lidTrim = box(THREE, 0.7, 0.04, 0.08, gold.rim, 0, 0.16, 0.42, metal);
  lidPivot.add(lid, lidBand, lidTrim);

  // 箱内金光
  const glow = box(THREE, 0.36, 0.1, 0.28, gold.rim, 0, 0.36, 0.02, {
    metalness: 0.2, roughness: 0.35, emissive: 0xffe082, emissiveIntensity: 0.85,
  });
  glow.name = 'chestGlow';

  bob.add(body, inner, band, bandV, lock, lidPivot, glow,
    foot(-0.3, -0.18), foot(0.3, -0.18), foot(-0.3, 0.18), foot(0.3, 0.18));
  root.add(bob);
  root.scale.setScalar(s);
  root.userData.itemVisual = 'chest';
  root.userData.unique = false;
  root.userData.glowColor = 0xf0c36a;
  root.userData.chestShake = true;
  return root;
}

function buildGem(THREE, tint = 0x80d8ff) {
  const root = new THREE.Group();
  root.name = 'item:gem';
  const core = box(THREE, 0.28, 0.36, 0.28, tint, 0, 0.28, 0, {
    emissive: tint, emissiveIntensity: 0.55, metalness: 0.35, roughness: 0.35,
  });
  core.rotation.y = Math.PI / 4;
  const tip = box(THREE, 0.18, 0.14, 0.18, 0xe8f5ff, 0, 0.5, 0, {
    emissive: tint, emissiveIntensity: 0.4,
  });
  tip.rotation.y = Math.PI / 4;
  root.add(core, tip);
  root.userData.itemVisual = 'gem';
  root.userData.unique = true;
  root.userData.glowColor = tint;
  return root;
}

function buildPotion(THREE, liquid = 0xe53935) {
  const root = new THREE.Group();
  root.name = 'item:potion';
  const bottle = cyl(THREE, 0.16, 0.18, 0.36, 0xb3e5fc, 0, 0.28, 0, {
    roughness: 0.25, metalness: 0.05, emissive: liquid, emissiveIntensity: 0.15,
  }, 8);
  const fill = cyl(THREE, 0.12, 0.14, 0.22, liquid, 0, 0.24, 0, {
    emissive: liquid, emissiveIntensity: 0.45, roughness: 0.55,
  }, 8);
  const neck = cyl(THREE, 0.07, 0.09, 0.12, 0xb3e5fc, 0, 0.5, 0, { roughness: 0.3 }, 6);
  const cork = cyl(THREE, 0.08, 0.08, 0.06, 0x8d6e63, 0, 0.58, 0, {}, 6);
  root.add(bottle, fill, neck, cork);
  root.userData.itemVisual = 'potion';
  root.userData.unique = true;
  root.userData.glowColor = liquid;
  return root;
}

function buildBook(THREE, cover = 0xc62828) {
  const root = new THREE.Group();
  root.name = 'item:book';
  const pages = box(THREE, 0.36, 0.1, 0.28, 0xfff8e1, 0, 0.18, 0, { roughness: 0.9 });
  const board = box(THREE, 0.38, 0.04, 0.3, cover, 0, 0.24, 0, {
    emissive: cover, emissiveIntensity: 0.25, roughness: 0.7,
  });
  const spine = box(THREE, 0.06, 0.14, 0.3, 0x4e342e, -0.17, 0.2, 0);
  root.add(pages, board, spine);
  root.userData.itemVisual = 'book';
  root.userData.unique = true;
  root.userData.glowColor = cover;
  return root;
}

function buildSword(THREE, blade = 0xb0bec5) {
  const root = new THREE.Group();
  root.name = 'item:sword';
  const bladeM = box(THREE, 0.1, 0.55, 0.06, blade, 0, 0.42, 0, {
    metalness: 0.7, roughness: 0.35, emissive: blade, emissiveIntensity: 0.12,
  });
  const guard = box(THREE, 0.32, 0.06, 0.1, 0xc9a227, 0, 0.16, 0, { metalness: 0.55 });
  const hilt = box(THREE, 0.08, 0.2, 0.08, 0x5d4037, 0, 0.04, 0);
  const pommel = sphere(THREE, 0.07, 0xe7c27a, 0, -0.06, 0, { metalness: 0.5 });
  root.add(bladeM, guard, hilt, pommel);
  root.rotation.z = -0.35;
  root.userData.itemVisual = 'sword';
  root.userData.unique = true;
  root.userData.glowColor = 0x90caf9;
  return root;
}

function buildShield(THREE, face = 0x6d4c41) {
  const root = new THREE.Group();
  root.name = 'item:shield';
  const board = box(THREE, 0.42, 0.5, 0.08, face, 0, 0.28, 0, { roughness: 0.8 });
  const boss = cyl(THREE, 0.08, 0.08, 0.06, 0xc9a227, 0, 0.28, 0.06, { metalness: 0.55 }, 8);
  boss.rotation.x = Math.PI / 2;
  const rim = box(THREE, 0.46, 0.54, 0.04, 0xbfa06a, 0, 0.28, -0.02, { metalness: 0.3 });
  root.add(rim, board, boss);
  root.userData.itemVisual = 'shield';
  root.userData.unique = true;
  root.userData.glowColor = 0xffe082;
  return root;
}

function buildRing(THREE, gem = 0xf44336) {
  const root = new THREE.Group();
  root.name = 'item:ring';
  const band = cyl(THREE, 0.16, 0.16, 0.06, 0xc9a227, 0, 0.2, 0, { metalness: 0.7, roughness: 0.35 }, 12);
  band.rotation.x = Math.PI / 2;
  const stone = box(THREE, 0.1, 0.1, 0.1, gem, 0, 0.32, 0, {
    emissive: gem, emissiveIntensity: 0.55,
  });
  root.add(band, stone);
  root.userData.itemVisual = 'ring';
  root.userData.unique = true;
  root.userData.glowColor = gem;
  return root;
}

function buildOre(THREE) {
  const root = new THREE.Group();
  root.name = 'item:ore';
  root.add(
    box(THREE, 0.28, 0.22, 0.24, 0x78909c, 0, 0.14, 0, { metalness: 0.4, roughness: 0.55 }),
    box(THREE, 0.16, 0.14, 0.16, 0xb0bec5, 0.1, 0.22, 0.06, { metalness: 0.5, emissive: 0x546e7a, emissiveIntensity: 0.2 }),
  );
  root.userData.itemVisual = 'ore';
  root.userData.unique = true;
  root.userData.glowColor = 0x90a4ae;
  return root;
}

function buildRune(THREE) {
  const root = new THREE.Group();
  root.name = 'item:rune';
  const slab = box(THREE, 0.32, 0.08, 0.4, 0x455a64, 0, 0.12, 0, { roughness: 0.85 });
  const glyph = box(THREE, 0.12, 0.04, 0.22, 0x80deea, 0, 0.18, 0, {
    emissive: 0x26c6da, emissiveIntensity: 0.7,
  });
  root.add(slab, glyph);
  root.userData.itemVisual = 'rune';
  root.userData.unique = true;
  root.userData.glowColor = 0x26c6da;
  return root;
}

function buildTorch(THREE) {
  const root = new THREE.Group();
  root.name = 'item:torch';
  const stick = cyl(THREE, 0.05, 0.06, 0.45, 0x6d4c41, 0, 0.28, 0, {}, 6);
  const flame = sphere(THREE, 0.12, 0xff9800, 0, 0.55, 0, {
    emissive: 0xff6d00, emissiveIntensity: 0.85, roughness: 0.4,
  }, 7);
  root.add(stick, flame);
  root.userData.itemVisual = 'torch';
  root.userData.unique = true;
  root.userData.glowColor = 0xff9100;
  return root;
}

function buildBoots(THREE) {
  const root = new THREE.Group();
  root.name = 'item:boots';
  root.add(
    box(THREE, 0.2, 0.16, 0.32, 0x5d4037, -0.14, 0.1, 0),
    box(THREE, 0.2, 0.16, 0.32, 0x5d4037, 0.14, 0.1, 0),
    box(THREE, 0.18, 0.06, 0.1, 0x8d6e63, -0.14, 0.2, -0.08),
    box(THREE, 0.18, 0.06, 0.1, 0x8d6e63, 0.14, 0.2, -0.08),
  );
  root.userData.itemVisual = 'boots';
  root.userData.unique = true;
  root.userData.glowColor = 0xa1887f;
  return root;
}

function buildArmor(THREE) {
  const root = new THREE.Group();
  root.name = 'item:armor';
  root.add(
    box(THREE, 0.4, 0.36, 0.22, 0x607d8b, 0, 0.28, 0, { metalness: 0.45, roughness: 0.5 }),
    box(THREE, 0.18, 0.12, 0.14, 0x90a4ae, -0.22, 0.4, 0, { metalness: 0.4 }),
    box(THREE, 0.18, 0.12, 0.14, 0x90a4ae, 0.22, 0.4, 0, { metalness: 0.4 }),
  );
  root.userData.itemVisual = 'armor';
  root.userData.unique = true;
  root.userData.glowColor = 0x78909c;
  return root;
}

function buildBadge(THREE) {
  const root = new THREE.Group();
  root.name = 'item:badge';
  const disc = cyl(THREE, 0.2, 0.2, 0.05, 0xb71c1c, 0, 0.2, 0, {
    emissive: 0xc62828, emissiveIntensity: 0.4, metalness: 0.5,
  }, 10);
  disc.rotation.x = Math.PI / 2;
  const gem = box(THREE, 0.1, 0.1, 0.08, 0xffeb3b, 0, 0.28, 0, {
    emissive: 0xffc107, emissiveIntensity: 0.55,
  });
  root.add(disc, gem);
  root.userData.itemVisual = 'badge';
  root.userData.unique = true;
  root.userData.glowColor = 0xff5252;
  return root;
}

function makeBuilders(THREE) {
  return {
    mystic_gem: () => buildGem(THREE, 0x7e57c2),
    potion: () => buildPotion(THREE, 0xe53935),
    haste_potion: () => buildPotion(THREE, 0x43a047),
    ward_potion: () => buildPotion(THREE, 0x1e88e5),
    str_book: () => buildBook(THREE, 0xc62828),
    agi_book: () => buildBook(THREE, 0x2e7d32),
    int_book: () => buildBook(THREE, 0x1565c0),
    rusty_sword: () => buildSword(THREE, 0x8d6e63),
    steel_sword: () => buildSword(THREE, 0xcfd8dc),
    wood_shield: () => buildShield(THREE, 0x6d4c41),
    magic_shield: () => buildShield(THREE, 0x5c6bc0),
    courage_ring: () => buildRing(THREE, 0xff7043),
    blood_badge: () => buildBadge(THREE),
    iron_ore: () => buildOre(THREE),
    speed_rune: () => buildRune(THREE),
    camp_torch: () => buildTorch(THREE),
    cloth_boots: () => buildBoots(THREE),
    wind_boots: () => buildBoots(THREE),
    leather: () => buildArmor(THREE),
    iron_armor: () => buildArmor(THREE),
  };
}

/**
 * @returns {{ root: THREE.Group, unique: boolean, glowColor: number }}
 */
export function buildWorldItem(THREE, itemId, opts = {}) {
  const builders = makeBuilders(THREE);
  const fn = itemId && builders[itemId];
  let root;
  if (fn) {
    root = fn();
  } else {
    root = buildChest(THREE, opts);
  }
  if (opts.scale && opts.scale !== 1) root.scale.multiplyScalar(opts.scale);
  return {
    root,
    unique: !!root.userData.unique,
    glowColor: root.userData.glowColor || 0xf0c36a,
    visual: root.userData.itemVisual || 'chest',
  };
}

export function isUniqueWorldItem(itemId) {
  if (!itemId) return false;
  const ids = [
    'mystic_gem', 'potion', 'haste_potion', 'ward_potion',
    'str_book', 'agi_book', 'int_book', 'rusty_sword', 'steel_sword',
    'wood_shield', 'magic_shield', 'courage_ring', 'blood_badge',
    'iron_ore', 'speed_rune', 'camp_torch', 'cloth_boots', 'wind_boots',
    'leather', 'iron_armor',
  ];
  return ids.includes(itemId);
}

export function attachItemGlow(THREE, root, glowColor = 0x80d8ff) {
  if (root.userData.glowLight) return root.userData.glowLight;
  const light = new THREE.PointLight(glowColor, 0.55, 2.8, 2);
  light.position.set(0, 0.45, 0);
  light.name = 'itemGlow';
  root.add(light);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 10, 10),
    new THREE.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  );
  halo.position.y = 0.35;
  halo.name = 'itemHalo';
  root.add(halo);
  root.userData.glowLight = light;
  root.userData.halo = halo;
  return light;
}
