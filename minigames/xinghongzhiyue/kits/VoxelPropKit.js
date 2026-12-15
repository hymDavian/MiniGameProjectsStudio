/**
 * Procedural voxel props: trees, rocks, bushes, cave mouths.
 */
const MAT_CACHE = new Map();

function col(hex) {
  if (typeof hex === 'number') return hex;
  return parseInt(String(hex).replace('#', ''), 16);
}

function mat(THREE, hex, opts = {}) {
  // 装饰物略提对比，仍弱于角色/建筑，避免抢地形主调
  const key = `${col(hex)}|${opts.roughness ?? 0.7}|${opts.metalness ?? 0.08}|flat`;
  let m = MAT_CACHE.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: col(hex),
      roughness: opts.roughness ?? 0.7,
      metalness: opts.metalness ?? 0.08,
      flatShading: true,
      emissive: col(hex),
      emissiveIntensity: 0.04,
    });
    MAT_CACHE.set(key, m);
  }
  return m;
}

function box(THREE, w, h, d, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(THREE, color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(THREE, rT, rB, h, color, x, y, z, segs = 6) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, segs), mat(THREE, color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cone(THREE, r, h, color, x, y, z, segs = 7) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), mat(THREE, color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function sphere(THREE, r, color, x, y, z, segs = 7) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, segs, segs), mat(THREE, color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildPine(THREE, root, s) {
  root.add(cyl(THREE, 0.08 * s, 0.12 * s, 0.9 * s, '#5d4037', 0, 0.45 * s, 0, 5));
  root.add(cone(THREE, 0.55 * s, 0.9 * s, '#2e7d32', 0, 1.15 * s, 0, 6));
  root.add(cone(THREE, 0.42 * s, 0.75 * s, '#388e3c', 0, 1.65 * s, 0, 6));
  root.add(cone(THREE, 0.28 * s, 0.55 * s, '#43a047', 0, 2.05 * s, 0, 6));
}

function buildBroadleaf(THREE, root, s) {
  root.add(cyl(THREE, 0.1 * s, 0.14 * s, 1.0 * s, '#6d4c41', 0, 0.5 * s, 0, 5));
  root.add(sphere(THREE, 0.55 * s, '#33691e', 0, 1.35 * s, 0, 7));
  root.add(sphere(THREE, 0.4 * s, '#558b2f', 0.3 * s, 1.45 * s, 0.1 * s, 6));
  root.add(sphere(THREE, 0.35 * s, '#2e7d32', -0.25 * s, 1.5 * s, -0.15 * s, 6));
}

function buildDeadTree(THREE, root, s) {
  root.add(cyl(THREE, 0.07 * s, 0.11 * s, 1.2 * s, '#4e342e', 0, 0.6 * s, 0, 5));
  const a = box(THREE, 0.55 * s, 0.08 * s, 0.08 * s, '#5d4037', 0.25 * s, 1.1 * s, 0);
  a.rotation.z = 0.5;
  root.add(a);
  const b = box(THREE, 0.4 * s, 0.07 * s, 0.07 * s, '#5d4037', -0.2 * s, 1.25 * s, 0.05 * s);
  b.rotation.z = -0.65;
  root.add(b);
}

function buildBush(THREE, root, s) {
  root.add(sphere(THREE, 0.35 * s, '#558b2f', 0, 0.28 * s, 0, 6));
  root.add(sphere(THREE, 0.25 * s, '#33691e', 0.2 * s, 0.25 * s, 0.1 * s, 5));
  root.add(sphere(THREE, 0.22 * s, '#2e7d32', -0.18 * s, 0.22 * s, -0.08 * s, 5));
}

function buildRockSmall(THREE, root, s) {
  root.add(box(THREE, 0.45 * s, 0.28 * s, 0.38 * s, '#78909c', 0, 0.14 * s, 0));
  root.add(box(THREE, 0.28 * s, 0.2 * s, 0.25 * s, '#90a4ae', 0.22 * s, 0.1 * s, 0.1 * s));
}

function buildRockBig(THREE, root, s) {
  root.add(box(THREE, 0.85 * s, 0.55 * s, 0.7 * s, '#607d8b', 0, 0.28 * s, 0));
  root.add(box(THREE, 0.5 * s, 0.4 * s, 0.45 * s, '#78909c', 0.35 * s, 0.35 * s, 0.1 * s));
  root.add(box(THREE, 0.35 * s, 0.3 * s, 0.35 * s, '#546e7a', -0.3 * s, 0.4 * s, -0.15 * s));
}

function buildRockSpire(THREE, root, s) {
  root.add(box(THREE, 0.4 * s, 0.9 * s, 0.4 * s, '#78909c', 0, 0.45 * s, 0));
  root.add(cone(THREE, 0.28 * s, 0.45 * s, '#90a4ae', 0, 1.1 * s, 0, 5));
}

function buildCave(THREE, root, s) {
  // 拱门岩壁，开口朝 +Z
  root.add(box(THREE, 0.45 * s, 1.4 * s, 0.5 * s, '#607d8b', -0.7 * s, 0.7 * s, 0));
  root.add(box(THREE, 0.45 * s, 1.4 * s, 0.5 * s, '#607d8b', 0.7 * s, 0.7 * s, 0));
  root.add(box(THREE, 1.9 * s, 0.4 * s, 0.55 * s, '#546e7a', 0, 1.5 * s, 0));
  root.add(box(THREE, 1.1 * s, 1.1 * s, 0.35 * s, '#212121', 0, 0.65 * s, 0.15 * s));
  root.add(box(THREE, 0.9 * s, 0.25 * s, 0.7 * s, '#455a64', 0, 0.12 * s, 0.35 * s));
  root.add(box(THREE, 0.35 * s, 0.45 * s, 0.35 * s, '#78909c', -0.95 * s, 0.25 * s, 0.35 * s));
  root.add(box(THREE, 0.3 * s, 0.35 * s, 0.3 * s, '#90a4ae', 0.95 * s, 0.2 * s, 0.3 * s));
}

/** 恢复之泉：石圈 + 水色柱（程序化，无外部 GLB） */
function buildHealSpring(THREE, root, s) {
  root.add(cyl(THREE, 0.72 * s, 0.78 * s, 0.22 * s, '#78909c', 0, 0.11 * s, 0, 8));
  root.add(cyl(THREE, 0.55 * s, 0.58 * s, 0.16 * s, '#546e7a', 0, 0.14 * s, 0, 8));
  const pool = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48 * s, 0.48 * s, 0.08 * s, 10),
    new THREE.MeshStandardMaterial({
      color: 0x4fc3f7,
      roughness: 0.25,
      metalness: 0.15,
      emissive: 0x29b6f6,
      emissiveIntensity: 0.55,
      flatShading: true,
    }),
  );
  pool.position.set(0, 0.2 * s, 0);
  pool.name = 'springWater';
  pool.receiveShadow = true;
  root.add(pool);
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 0.55 * s, 6),
    new THREE.MeshStandardMaterial({
      color: 0x81d4fa,
      roughness: 0.35,
      metalness: 0.05,
      emissive: 0x4fc3f7,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.72,
      flatShading: true,
    }),
  );
  column.position.set(0, 0.48 * s, 0);
  column.name = 'springColumn';
  root.add(column);
  root.add(box(THREE, 0.22 * s, 0.18 * s, 0.22 * s, '#90a4ae', 0.55 * s, 0.12 * s, 0.2 * s));
  root.add(box(THREE, 0.18 * s, 0.14 * s, 0.2 * s, '#607d8b', -0.5 * s, 0.1 * s, -0.15 * s));
}

const BUILDERS = {
  pine: buildPine,
  broadleaf: buildBroadleaf,
  dead: buildDeadTree,
  bush: buildBush,
  rock_small: buildRockSmall,
  rock_big: buildRockBig,
  rock_spire: buildRockSpire,
  cave: buildCave,
  heal_spring: buildHealSpring,
};

export function buildVoxelProp(THREE, kind = 'pine', opts = {}) {
  const root = new THREE.Group();
  root.name = `prop:${kind}`;
  root.userData.kind = kind;
  const s = opts.scale || 1;
  const fn = BUILDERS[kind] || buildPine;
  fn(THREE, root, s);
  if (opts.rot) root.rotation.y = opts.rot;
  return root;
}

/** 简易草叶十字片（用于 InstancedMesh） */
export function createGrassBladeGeometry(THREE) {
  const geo = new THREE.BufferGeometry();
  const h = 0.35;
  const w = 0.08;
  const positions = new Float32Array([
    -w, 0, 0, w, 0, 0, 0, h, 0,
    0, 0, -w, 0, 0, w, 0, h, 0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createPebbleGeometry(THREE) {
  return new THREE.BoxGeometry(0.18, 0.1, 0.14);
}
