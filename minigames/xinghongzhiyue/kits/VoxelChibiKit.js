/**
 * Scarlet Oath procedural voxel-chibi mesh kit (jointed).
 * Named joints for VoxelAnimKit: hips/spine/head/armL/armR/legL/legR
 * or legFL/FR/BL/BR (quad), core/jiggle (softbody).
 */
const MAT_CACHE = new Map();
const EDGE_MAT_CACHE = new Map();

function col(hex) {
  if (typeof hex === 'number') return hex;
  if (!hex) return 0xffffff;
  return parseInt(String(hex).replace('#', ''), 16);
}

/** 提高饱和与明度，让色块更易分辨（体素角色/装备用） */
function punchHex(hex, satMul = 1.38, litAdd = 0.05) {
  const n = col(hex);
  let r = ((n >> 16) & 255) / 255;
  let g = ((n >> 8) & 255) / 255;
  let b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  s = Math.min(1, s * satMul);
  l = Math.max(0.08, Math.min(0.92, l + litAdd));
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
}

function mat(THREE, hex, opts = {}) {
  const punched = opts.raw ? col(hex) : punchHex(hex, opts.satMul ?? 1.38, opts.litAdd ?? 0.05);
  const emSrc = opts.emissive != null ? (opts.raw ? col(opts.emissive) : punchHex(opts.emissive, 1.25, 0.02)) : punched;
  const baseEm = opts.emissiveIntensity != null ? opts.emissiveIntensity : 0.16;
  const rough = opts.roughness ?? 0.52;
  const metal = opts.metalness ?? 0.14;
  const key = `${punched}|${rough}|${metal}|${emSrc}|${baseEm}|flat`;
  let m = MAT_CACHE.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: punched,
      roughness: rough,
      metalness: metal,
      emissive: emSrc,
      emissiveIntensity: baseEm,
      flatShading: true,
    });
    m.userData.entityLit = true;
    m.userData.baseEmissiveIntensity = baseEm;
    MAT_CACHE.set(key, m);
  }
  return m;
}

function edgeMat(THREE) {
  const key = 'edge';
  let m = EDGE_MAT_CACHE.get(key);
  if (!m) {
    m = new THREE.LineBasicMaterial({
      color: 0x1a1210,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    EDGE_MAT_CACHE.set(key, m);
  }
  return m;
}

/**
 * 几何缓存：一个 chibi 由几十个 Box 组成，同一角色每次生成都 new BoxGeometry 会持续吃显存和 GC。
 * 尺寸相同的盒子只有 position 不同，几何体完全可以共用，棱线 EdgesGeometry 同理。
 * userData.shared=true 的几何体不能被单实例 dispose（客户端自测里清场时要跳过）。
 */
const GEO_CACHE = new Map();
const EDGE_CACHE = new Map();

function sharedBoxGeometry(THREE, w, h, d) {
  const key = `${w}|${h}|${d}`;
  let g = GEO_CACHE.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    g.userData.shared = true;
    GEO_CACHE.set(key, g);
  }
  return g;
}

function sharedEdgeGeometry(THREE, geo, w, h, d) {
  const key = `${w}|${h}|${d}`;
  let g = EDGE_CACHE.get(key);
  if (!g) {
    g = new THREE.EdgesGeometry(geo, 22);
    g.userData.shared = true;
    EDGE_CACHE.set(key, g);
  }
  return g;
}

function box(THREE, w, h, d, color, x, y, z, opts) {
  const geo = sharedBoxGeometry(THREE, w, h, d);
  const mesh = new THREE.Mesh(geo, mat(THREE, color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // 体素棱线：色块边界更分明
  if (!opts?.noEdge) {
    const edges = sharedEdgeGeometry(THREE, geo, w, h, d);
    const line = new THREE.LineSegments(edges, edgeMat(THREE));
    line.raycast = () => {};
    line.renderOrder = 2;
    mesh.add(line);
  }
  return mesh;
}

function joint(THREE, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  g.userData.isJoint = true;
  return g;
}

export function animClassFromSpec(spec) {
  if (spec?.animClass) return spec.animClass;
  const a = spec?.archetype || 'humanoid';
  if (a === 'mounted_melee' || a === 'wolf_cavalry') return 'mounted_melee';
  if (a === 'mounted_caster' || a === 'wolf_mage') return 'mounted_caster';
  if (a === 'mage' || a === 'npc') return 'biped_caster';
  if (a === 'beast') return 'quadruped';
  if (a === 'soft' || a === 'slime' || a === 'softbody') return 'softbody';
  return 'biped_melee';
}

function resolveSpec(specs, typeId, fallbackColor, boss) {
  if (specs && specs[typeId] && typeId !== '_meta') return specs[typeId];
  const cloth = fallbackColor != null
    ? `#${(fallbackColor >>> 0).toString(16).padStart(6, '0')}`
    : '#90a4ae';
  return {
    id: typeId || 'generic',
    label: typeId || '单位',
    archetype: boss ? 'boss' : 'humanoid',
    animClass: boss ? 'biped_melee' : 'biped_melee',
    scale: boss ? 1.3 : 1,
    boss: !!boss,
    palette: {
      skin: '#e8c4a0', hair: '#37474f', cloth, accent: cloth,
      boot: '#455a64', iris: '#90caf9', trim: '#eceff1',
    },
    parts: {
      hair: 'short', armor: boss ? 'heavy' : 'medium', cape: !!boss,
      hat: boss ? 'helm' : null, ears: null, tail: null, weaponHint: null,
    },
  };
}

function addEyes(THREE, head, p, scale) {
  const eyeY = 0.06 * scale;
  const eyeZ = 0.22 * scale;
  const eyeX = 0.1 * scale;
  const white = mat(THREE, '#fafafa', { roughness: 0.35, emissiveIntensity: 0.22, litAdd: 0.08 });
  const iris = mat(THREE, p.iris, { roughness: 0.3, emissiveIntensity: 0.28, satMul: 1.5 });
  const pupil = mat(THREE, '#121212', { roughness: 0.28, emissiveIntensity: 0.02, raw: true });
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.1 * scale, 0.08 * scale, 0.04 * scale), white);
    w.position.set(sx * eyeX, eyeY, eyeZ);
    head.add(w);
    const i = new THREE.Mesh(new THREE.BoxGeometry(0.06 * scale, 0.05 * scale, 0.03 * scale), iris);
    i.position.set(sx * eyeX, eyeY - 0.005 * scale, eyeZ + 0.02 * scale);
    head.add(i);
    const pu = new THREE.Mesh(new THREE.BoxGeometry(0.03 * scale, 0.03 * scale, 0.02 * scale), pupil);
    pu.position.set(sx * eyeX, eyeY - 0.005 * scale, eyeZ + 0.035 * scale);
    head.add(pu);
  }
}

function addHairTo(THREE, parent, p, parts, scale, headR) {
  const hair = p.hair;
  const style = parts.hair || 'short';
  if (style === 'mane') {
    parent.add(box(THREE, headR * 2.2, headR * 0.7, headR * 2.1, hair, 0, headR * 0.55, -0.02 * scale));
    return;
  }
  if (style === 'long') {
    parent.add(box(THREE, headR * 2.05, headR * 0.55, headR * 2.05, hair, 0, headR * 0.75, 0));
    parent.add(box(THREE, headR * 0.55, headR * 1.4, headR * 0.45, hair, -headR * 0.95, -0.05 * scale, -0.05 * scale));
    parent.add(box(THREE, headR * 0.55, headR * 1.4, headR * 0.45, hair, headR * 0.95, -0.05 * scale, -0.05 * scale));
    parent.add(box(THREE, headR * 1.4, headR * 1.1, headR * 0.35, hair, 0, -0.15 * scale, -headR * 0.85));
    return;
  }
  if (style === 'spiky') {
    parent.add(box(THREE, headR * 2.0, headR * 0.45, headR * 2.0, hair, 0, headR * 0.7, 0));
    parent.add(box(THREE, 0.12 * scale, 0.28 * scale, 0.12 * scale, hair, -0.12 * scale, headR * 1.15, 0.05 * scale));
    parent.add(box(THREE, 0.12 * scale, 0.32 * scale, 0.12 * scale, hair, 0.05 * scale, headR * 1.2, -0.02 * scale));
    return;
  }
  parent.add(box(THREE, headR * 2.05, headR * 0.5, headR * 2.05, hair, 0, headR * 0.72, 0));
  if (style === 'cropped') {
    parent.add(box(THREE, headR * 1.9, headR * 0.35, headR * 0.4, hair, 0, headR * 0.2, -headR * 0.85));
  }
}

function addHatTo(THREE, parent, p, parts, scale, headR) {
  const hat = parts.hat;
  if (!hat) return;
  if (hat === 'bandana') {
    parent.add(box(THREE, headR * 2.15, 0.08 * scale, headR * 2.15, p.accent, 0, headR * 0.55, 0));
  } else if (hat === 'helm') {
    parent.add(box(THREE, headR * 2.2, headR * 0.7, headR * 2.2, p.trim, 0, headR * 0.65, 0, { metalness: 0.45, roughness: 0.4 }));
  } else if (hat === 'hood') {
    parent.add(box(THREE, headR * 2.3, headR * 0.9, headR * 2.3, p.cloth, 0, headR * 0.55, -0.04 * scale));
  } else if (hat === 'crown') {
    parent.add(box(THREE, headR * 1.8, 0.1 * scale, headR * 1.8, p.trim, 0, headR * 0.95, 0, { metalness: 0.55, roughness: 0.35, emissive: p.accent, emissiveIntensity: 0.15 }));
  }
}

function addWeaponTo(THREE, arm, p, parts, scale) {
  const hint = parts.weaponHint;
  if (!hint) return;
  const handY = -0.28 * scale;
  if (hint === 'blade') {
    arm.add(box(THREE, 0.05 * scale, 0.05 * scale, 0.42 * scale, '#cfd8dc', 0, handY, 0.28 * scale, { metalness: 0.65, roughness: 0.35 }));
  } else if (hint === 'hammer') {
    arm.add(box(THREE, 0.07 * scale, 0.07 * scale, 0.3 * scale, '#5d4037', 0, handY, 0.2 * scale));
    arm.add(box(THREE, 0.2 * scale, 0.14 * scale, 0.14 * scale, p.trim, 0, handY, 0.4 * scale, { metalness: 0.55 }));
  } else if (hint === 'staff') {
    arm.add(box(THREE, 0.05 * scale, 0.55 * scale, 0.05 * scale, '#6d4c41', 0, handY + 0.1 * scale, 0.08 * scale));
    arm.add(box(THREE, 0.12 * scale, 0.12 * scale, 0.12 * scale, p.accent, 0, handY + 0.42 * scale, 0.08 * scale, { emissive: p.accent, emissiveIntensity: 0.35 }));
  } else if (hint === 'club') {
    arm.add(box(THREE, 0.1 * scale, 0.1 * scale, 0.36 * scale, '#5d4037', 0, handY, 0.22 * scale));
  }
}

function buildBiped(THREE, g, spec, p, parts, scale, isBrute) {
  const torsoW = (isBrute ? 0.42 : 0.34) * scale;
  const torsoH = 0.38 * scale;
  const torsoD = 0.26 * scale;
  const hipY = 0.42 * scale;
  const headR = (isBrute ? 0.24 : 0.2) * scale;
  const legH = hipY * 0.85;
  const legW = 0.12 * scale;
  const legGap = 0.1 * scale;
  const armLen = 0.32 * scale;

  const hips = joint(THREE, 'hips', 0, hipY, 0);
  const spine = joint(THREE, 'spine', 0, torsoH * 0.35, 0);
  const head = joint(THREE, 'head', 0, torsoH * 0.55 + headR * 0.2, 0);
  const armL = joint(THREE, 'armL', -(torsoW * 0.5 + 0.08 * scale), torsoH * 0.25, 0);
  const armR = joint(THREE, 'armR', torsoW * 0.5 + 0.08 * scale, torsoH * 0.25, 0);
  const legL = joint(THREE, 'legL', -legGap, -hipY * 0.15, 0);
  const legR = joint(THREE, 'legR', legGap, -hipY * 0.15, 0);

  const body = box(THREE, torsoW, torsoH, torsoD, p.cloth, 0, 0, 0);
  body.name = 'body';
  spine.add(body);
  if (parts.armor === 'heavy') {
    spine.add(box(THREE, torsoW * 1.15, torsoH * 0.45, torsoD * 1.1, p.trim, 0, 0.05 * scale, 0.02 * scale, { metalness: 0.4, roughness: 0.45 }));
  } else if (parts.armor === 'medium') {
    spine.add(box(THREE, torsoW * 1.05, torsoH * 0.25, torsoD * 1.05, p.accent, 0, 0.08 * scale, 0.01 * scale));
  } else if (parts.armor === 'robe') {
    spine.add(box(THREE, torsoW * 1.2, torsoH * 0.85, torsoD * 1.15, p.cloth, 0, -0.08 * scale, 0));
  }
  if (parts.cape) {
    spine.add(box(THREE, 0.55 * scale, 0.7 * scale, 0.08 * scale, p.accent, 0, -0.1 * scale, -0.28 * scale));
  }

  head.add(box(THREE, headR * 1.9, headR * 1.9, headR * 1.9, p.skin, 0, 0, 0));
  addEyes(THREE, head, p, scale);
  addHairTo(THREE, head, p, parts, scale, headR);
  addHatTo(THREE, head, p, parts, scale, headR);
  if (parts.ears === 'wolf') {
    head.add(box(THREE, 0.1 * scale, 0.18 * scale, 0.08 * scale, p.hair, -0.18 * scale, 0.28 * scale, -0.05 * scale));
    head.add(box(THREE, 0.1 * scale, 0.18 * scale, 0.08 * scale, p.hair, 0.18 * scale, 0.28 * scale, -0.05 * scale));
  }

  armL.add(box(THREE, 0.1 * scale, armLen, 0.1 * scale, p.skin, 0, -armLen * 0.35, 0));
  armR.add(box(THREE, 0.1 * scale, armLen, 0.1 * scale, p.skin, 0, -armLen * 0.35, 0));
  addWeaponTo(THREE, armR, p, parts, scale);

  const bootH = 0.1 * scale;
  legL.add(box(THREE, legW, legH - bootH, legW, p.cloth, 0, -legH * 0.35, 0));
  legL.add(box(THREE, legW * 1.15, bootH, legW * 1.3, p.boot, 0, -legH * 0.72, 0.02 * scale));
  legR.add(box(THREE, legW, legH - bootH, legW, p.cloth, 0, -legH * 0.35, 0));
  legR.add(box(THREE, legW * 1.15, bootH, legW * 1.3, p.boot, 0, -legH * 0.72, 0.02 * scale));

  if (parts.tail === 'wolf' || parts.tail === 'short') {
    const len = parts.tail === 'wolf' ? 0.45 * scale : 0.28 * scale;
    const t = box(THREE, 0.12 * scale, 0.12 * scale, len, p.hair, 0, 0, -0.2 * scale - len * 0.2);
    t.rotation.x = 0.35;
    hips.add(t);
  }

  spine.add(head, armL, armR);
  hips.add(spine, legL, legR);
  g.add(hips);

  const barY = hipY + torsoH + headR + 0.45 * scale;
  return { barY, ringR: Math.max(0.45, 0.42 * scale + (spec.boss ? 0.2 : 0)) };
}

function buildQuad(THREE, g, spec, p, parts, scale) {
  const torsoW = 0.36 * scale;
  const torsoH = 0.28 * scale;
  const torsoD = 0.5 * scale;
  const hipY = 0.38 * scale;
  const headR = 0.2 * scale;

  const hips = joint(THREE, 'hips', 0, hipY, 0);
  const spine = joint(THREE, 'spine', 0, 0, 0);
  const head = joint(THREE, 'head', 0, torsoH * 0.35, 0.28 * scale);
  const legFL = joint(THREE, 'legFL', -0.14 * scale, -hipY * 0.55, 0.16 * scale);
  const legFR = joint(THREE, 'legFR', 0.14 * scale, -hipY * 0.55, 0.16 * scale);
  const legBL = joint(THREE, 'legBL', -0.14 * scale, -hipY * 0.55, -0.16 * scale);
  const legBR = joint(THREE, 'legBR', 0.14 * scale, -hipY * 0.55, -0.16 * scale);

  const body = box(THREE, torsoW, torsoH, torsoD, p.cloth || p.skin, 0, 0, 0);
  body.name = 'body';
  spine.add(body);

  head.add(box(THREE, headR * 1.9, headR * 1.7, headR * 1.9, p.skin, 0, 0, 0));
  head.add(box(THREE, 0.16 * scale, 0.12 * scale, 0.22 * scale, p.skin, 0, -0.04 * scale, 0.2 * scale));
  addEyes(THREE, head, p, scale);
  addHairTo(THREE, head, p, parts, scale, headR);
  if (parts.ears === 'wolf') {
    head.add(box(THREE, 0.1 * scale, 0.18 * scale, 0.08 * scale, p.hair, -0.18 * scale, 0.28 * scale, -0.05 * scale));
    head.add(box(THREE, 0.1 * scale, 0.18 * scale, 0.08 * scale, p.hair, 0.18 * scale, 0.28 * scale, -0.05 * scale));
  }

  for (const leg of [legFL, legFR, legBL, legBR]) {
    leg.add(box(THREE, 0.1 * scale, 0.22 * scale, 0.1 * scale, p.skin, 0, -0.05 * scale, 0));
  }

  if (parts.tail === 'wolf' || parts.tail === 'short') {
    const len = parts.tail === 'wolf' ? 0.45 * scale : 0.28 * scale;
    const t = box(THREE, 0.12 * scale, 0.12 * scale, len, p.hair, 0, 0, -0.28 * scale - len * 0.2);
    t.rotation.x = 0.35;
    hips.add(t);
  }

  spine.add(head);
  hips.add(spine, legFL, legFR, legBL, legBR);
  g.add(hips);

  return { barY: hipY + torsoH + headR + 0.4 * scale, ringR: Math.max(0.45, 0.48 * scale) };
}

/** 狼骑等：坐骑四足 + 骑手（无落地腿），攻击/施法打在骑手关节上 */
function buildMounted(THREE, g, spec, p, parts, scale, isCaster) {
  const mp = {
    skin: p.mountSkin || p.skin || '#8d6e63',
    hair: p.mountHair || p.hair || '#5d4037',
    cloth: p.mountCloth || '#6d4c41',
    iris: p.mountIris || '#ffcc80',
  };
  const hipY = 0.42 * scale;
  const torsoW = 0.4 * scale;
  const torsoH = 0.3 * scale;
  const torsoD = 0.58 * scale;
  const headR = 0.18 * scale;
  const riderScale = 0.88;

  const hips = joint(THREE, 'hips', 0, hipY, 0);
  const mount = joint(THREE, 'mount', 0, 0, 0);
  const mountHead = joint(THREE, 'mountHead', 0, torsoH * 0.35, 0.3 * scale);
  const legFL = joint(THREE, 'legFL', -0.15 * scale, -hipY * 0.55, 0.18 * scale);
  const legFR = joint(THREE, 'legFR', 0.15 * scale, -hipY * 0.55, 0.18 * scale);
  const legBL = joint(THREE, 'legBL', -0.15 * scale, -hipY * 0.55, -0.18 * scale);
  const legBR = joint(THREE, 'legBR', 0.15 * scale, -hipY * 0.55, -0.18 * scale);

  const body = box(THREE, torsoW, torsoH, torsoD, mp.cloth || mp.skin, 0, 0, 0);
  body.name = 'body';
  mount.add(body);
  // 鞍垫
  mount.add(box(THREE, torsoW * 0.85, 0.08 * scale, 0.28 * scale, p.trim || '#5d4037', 0, torsoH * 0.45, -0.02 * scale));

  mountHead.add(box(THREE, headR * 1.9, headR * 1.7, headR * 1.9, mp.skin, 0, 0, 0));
  mountHead.add(box(THREE, 0.15 * scale, 0.11 * scale, 0.2 * scale, mp.skin, 0, -0.03 * scale, 0.18 * scale));
  addEyes(THREE, mountHead, { iris: mp.iris }, scale * 0.9);
  mountHead.add(box(THREE, 0.09 * scale, 0.16 * scale, 0.07 * scale, mp.hair, -0.16 * scale, 0.26 * scale, -0.04 * scale));
  mountHead.add(box(THREE, 0.09 * scale, 0.16 * scale, 0.07 * scale, mp.hair, 0.16 * scale, 0.26 * scale, -0.04 * scale));
  const tailLen = 0.42 * scale;
  const tail = box(THREE, 0.11 * scale, 0.11 * scale, tailLen, mp.hair, 0, 0.02 * scale, -0.3 * scale - tailLen * 0.2);
  tail.rotation.x = 0.4;
  hips.add(tail);

  for (const leg of [legFL, legFR, legBL, legBR]) {
    leg.add(box(THREE, 0.1 * scale, 0.24 * scale, 0.1 * scale, mp.skin, 0, -0.05 * scale, 0));
  }

  // 骑手坐在鞍上
  const rider = joint(THREE, 'rider', 0, torsoH * 0.55, -0.02 * scale);
  const spine = joint(THREE, 'spine', 0, 0.16 * scale * riderScale, 0);
  const head = joint(THREE, 'head', 0, 0.28 * scale * riderScale, 0);
  const armL = joint(THREE, 'armL', -0.16 * scale, 0.1 * scale * riderScale, 0);
  const armR = joint(THREE, 'armR', 0.16 * scale, 0.1 * scale * riderScale, 0);
  // 收起的骑乘腿（视觉挂件，不参与四足步态）
  const legL = joint(THREE, 'legL', -0.08 * scale, -0.02 * scale, 0.02 * scale);
  const legR = joint(THREE, 'legR', 0.08 * scale, -0.02 * scale, 0.02 * scale);

  const rHeadR = 0.16 * scale;
  spine.add(box(THREE, 0.26 * scale, 0.28 * scale, 0.2 * scale, p.cloth, 0, 0, 0));
  if (isCaster || parts.armor === 'robe') {
    spine.add(box(THREE, 0.3 * scale, 0.32 * scale, 0.22 * scale, p.cloth, 0, -0.04 * scale, 0));
  } else if (parts.armor === 'heavy' || parts.armor === 'medium') {
    spine.add(box(THREE, 0.28 * scale, 0.14 * scale, 0.22 * scale, p.trim || p.accent, 0, 0.06 * scale, 0.01 * scale, { metalness: 0.35 }));
  }
  if (parts.cape) {
    spine.add(box(THREE, 0.4 * scale, 0.45 * scale, 0.06 * scale, p.accent, 0, -0.05 * scale, -0.14 * scale));
  }

  head.add(box(THREE, rHeadR * 1.9, rHeadR * 1.9, rHeadR * 1.9, p.skin, 0, 0, 0));
  addEyes(THREE, head, p, scale * riderScale);
  addHairTo(THREE, head, p, parts, scale * riderScale, rHeadR);
  addHatTo(THREE, head, p, parts, scale * riderScale, rHeadR);

  const armLen = 0.26 * scale;
  armL.add(box(THREE, 0.08 * scale, armLen, 0.08 * scale, p.skin, 0, -armLen * 0.35, 0));
  armR.add(box(THREE, 0.08 * scale, armLen, 0.08 * scale, p.skin, 0, -armLen * 0.35, 0));
  addWeaponTo(THREE, armR, p, {
    weaponHint: parts.weaponHint || (isCaster ? 'staff' : 'blade'),
  }, scale * riderScale);

  legL.add(box(THREE, 0.09 * scale, 0.2 * scale, 0.09 * scale, p.cloth, 0, -0.08 * scale, 0.04 * scale));
  legR.add(box(THREE, 0.09 * scale, 0.2 * scale, 0.09 * scale, p.cloth, 0, -0.08 * scale, 0.04 * scale));
  legL.rotation.x = 0.85;
  legR.rotation.x = 0.85;

  spine.add(head, armL, armR);
  rider.add(spine, legL, legR);
  mount.add(mountHead, rider);
  hips.add(mount, legFL, legFR, legBL, legBR);
  g.add(hips);

  const barY = hipY + torsoH + 0.55 * scale + rHeadR + 0.35 * scale;
  return { barY, ringR: Math.max(0.55, 0.58 * scale) };
}

function buildSoft(THREE, g, spec, p, parts, scale) {
  const core = joint(THREE, 'core', 0, 0.35 * scale, 0);
  const jiggle = joint(THREE, 'jiggle', 0, 0.15 * scale, 0);
  const hips = joint(THREE, 'hips', 0, 0, 0);
  const spine = joint(THREE, 'spine', 0, 0, 0);
  const head = joint(THREE, 'head', 0, 0.28 * scale, 0.05 * scale);

  const body = box(THREE, 0.55 * scale, 0.45 * scale, 0.55 * scale, p.cloth || p.skin, 0, 0, 0, {
    roughness: 0.45,
    emissive: p.accent,
    emissiveIntensity: 0.08,
  });
  body.name = 'body';
  jiggle.add(body);
  jiggle.add(box(THREE, 0.35 * scale, 0.22 * scale, 0.35 * scale, p.accent || p.trim, 0, 0.28 * scale, 0, { roughness: 0.4 }));

  head.add(box(THREE, 0.28 * scale, 0.22 * scale, 0.28 * scale, p.skin || '#e8f5e9', 0, 0, 0));
  addEyes(THREE, head, p, scale * 0.9);

  // stub limbs so melee/caster fallbacks still find joints if needed
  const armL = joint(THREE, 'armL', -0.22 * scale, 0.05 * scale, 0);
  const armR = joint(THREE, 'armR', 0.22 * scale, 0.05 * scale, 0);
  const legL = joint(THREE, 'legL', -0.12 * scale, -0.2 * scale, 0);
  const legR = joint(THREE, 'legR', 0.12 * scale, -0.2 * scale, 0);
  armL.add(box(THREE, 0.08 * scale, 0.14 * scale, 0.08 * scale, p.cloth, 0, -0.05 * scale, 0));
  armR.add(box(THREE, 0.08 * scale, 0.14 * scale, 0.08 * scale, p.cloth, 0, -0.05 * scale, 0));

  jiggle.add(head, armL, armR, legL, legR);
  core.add(jiggle);
  spine.add(core);
  hips.add(spine);
  g.add(hips);

  return { barY: 1.05 * scale, ringR: Math.max(0.5, 0.55 * scale) };
}

/**
 * @returns {THREE.Group} with joints + body/selectRing/hpBar
 */
export function buildVoxelChibi(THREE, specOrId, options = {}) {
  const specs = options.specs || null;
  const fallbackColor = options.color;
  const bossFlag = !!options.boss;
  const spec = typeof specOrId === 'string'
    ? resolveSpec(specs, specOrId, fallbackColor, bossFlag)
    : (specOrId || resolveSpec(null, 'generic', fallbackColor, bossFlag));

  const rawPal = spec.palette || {};
  // 调色板再拉开对比：布料/点缀更艳，靴发略压暗
  const p = {
    skin: rawPal.skin || '#e8c4a0',
    hair: rawPal.hair || '#37474f',
    cloth: rawPal.cloth || '#90a4ae',
    accent: rawPal.accent || rawPal.cloth || '#90caf9',
    boot: rawPal.boot || '#455a64',
    iris: rawPal.iris || '#90caf9',
    trim: rawPal.trim || '#eceff1',
  };
  const parts = spec.parts || {};
  const scale = (spec.scale || 1) * (options.scale || 1);
  const archetype = spec.archetype || 'humanoid';
  const animClass = animClassFromSpec(spec);
  const isBrute = archetype === 'brute' || archetype === 'boss' || spec.boss;

  const g = new THREE.Group();
  g.name = 'voxelChibi';
  g.userData.specId = spec.id;
  g.userData.archetype = archetype;
  g.userData.animClass = animClass;

  // 模型朝向与血条解耦：只转 facing，血条/选中环挂在根节点
  const facing = new THREE.Group();
  facing.name = 'facing';
  g.add(facing);

  let metrics;
  if (animClass === 'softbody') metrics = buildSoft(THREE, facing, spec, p, parts, scale);
  else if (animClass === 'quadruped') metrics = buildQuad(THREE, facing, spec, p, parts, scale);
  else if (animClass === 'mounted_melee' || animClass === 'mounted_caster') {
    metrics = buildMounted(THREE, facing, spec, p, parts, scale, animClass === 'mounted_caster');
  } else metrics = buildBiped(THREE, facing, spec, p, parts, scale, isBrute);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(metrics.ringR, metrics.ringR + 0.16, 24),
    new THREE.MeshBasicMaterial({ color: 0xf0c36a, side: THREE.DoubleSide, transparent: true, opacity: 0.0 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.name = 'selectRing';

  const bar = new THREE.Group();
  bar.name = 'hpBar';
  bar.position.y = metrics.barY;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.12), new THREE.MeshBasicMaterial({ color: 0x1a120c }));
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.08), new THREE.MeshBasicMaterial({ color: 0x3d8f5a }));
  fill.name = 'hpFill';
  fill.position.z = 0.01;
  bar.add(bg, fill);

  g.add(ring, bar);
  return g;
}

export function enemySpecId(enemy) {
  if (!enemy) return 'wolf';
  if (enemy.specId) return enemy.specId;
  if (enemy.id === 'isle_boss') return 'isle_boss';
  if (enemy.boss) return enemy.id === 'boss2' || enemy.name === '峡谷领主' ? 'boss2' : 'boss1';
  const tier = enemy.tier || 1;
  if (tier >= 3) return 'ogre';
  if (tier === 2) return 'gnoll';
  return 'wolf';
}

export function listSpecIds(specs) {
  return Object.keys(specs || {}).filter((k) => k !== '_meta');
}

export { resolveSpec };
export default { buildVoxelChibi, enemySpecId, listSpecIds, resolveSpec, animClassFromSpec };
