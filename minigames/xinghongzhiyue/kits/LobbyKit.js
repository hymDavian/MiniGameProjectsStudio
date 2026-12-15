/**
 * Warcraft-style campaign lobby diorama: chapter-tinted ground + props + front hero.
 */

export const LOBBY_LAB = {
  id: 'lab',
  campaign: '系统回归',
  title: '训练场 / 功能测试',
  blurb: '建筑展示、船坞、孤岛、技能与合成 — 不计入正式战役进度。',
  heroId: 'lin',
  groundKey: 'grass',
  groundTint: 0x3d6a38,
  sky: 0x2a3848,
  fog: 0x1a2830,
  fogNear: 6,
  fogFar: 22,
  hemiSky: 0xcfe8ff,
  hemiGround: 0x3a2a18,
  sun: 0xffe2b0,
  sunIntensity: 1.1,
  moon: false,
  props: [
    { kind: 'pine', x: -2.2, z: -1.4, scale: 1.05, rot: 0.2 },
    { kind: 'broadleaf', x: 2.4, z: -1.0, scale: 0.9, rot: -0.3 },
    { kind: 'rock_big', x: 0.5, z: 1.6, scale: 0.85, rot: 0.1 },
    { kind: 'bush', x: -1.5, z: 1.2, scale: 0.85, rot: 0 },
  ],
};

/** 正式战役四章 */
export const LOBBY_CHAPTERS = [
  {
    id: 1,
    campaign: '猩红战役',
    title: '暮村血契',
    blurb: '暮村异变 → 钥匙开门 → 修船渡河 → 炸岩北径 → 血色先锋。',
    heroId: 'lin',
    groundKey: 'grass',
    groundTint: 0x4a7a42,
    sky: 0x243248,
    fog: 0x1a2830,
    fogNear: 6,
    fogFar: 22,
    hemiSky: 0xcfe8ff,
    hemiGround: 0x3a2a18,
    sun: 0xffe2b0,
    sunIntensity: 1.15,
    moon: false,
    props: [
      { kind: 'pine', x: -2.4, z: -1.6, scale: 1.15, rot: 0.3 },
      { kind: 'pine', x: 2.6, z: -1.2, scale: 0.95, rot: -0.4 },
      { kind: 'broadleaf', x: -3.1, z: 0.6, scale: 0.85, rot: 0.8 },
      { kind: 'rock_big', x: -1.7, z: 1.5, scale: 0.95, rot: 0.2 },
      { kind: 'rock_small', x: 1.9, z: 1.35, scale: 1.05, rot: -0.5 },
      { kind: 'bush', x: 0.9, z: 1.7, scale: 0.9, rot: 0 },
    ],
  },
  {
    id: 2,
    campaign: '猩红战役',
    title: '断桥夜戍',
    blurb: '浓雾前线 → 烽火驱雾 → 修吊桥 → 搜符文开法阵 → 守传送门。',
    heroId: 'lin',
    companionId: 'kane',
    groundKey: 'rock',
    groundTint: 0x5a5852,
    sky: 0x0c1018,
    fog: 0x0a0e14,
    fogNear: 5,
    fogFar: 18,
    hemiSky: 0x8899bb,
    hemiGround: 0x1a1520,
    sun: 0xb0c4e8,
    sunIntensity: 0.55,
    moon: true,
    props: [
      { kind: 'dead', x: -2.5, z: -1.4, scale: 1.05, rot: 0.2 },
      { kind: 'pine', x: 2.5, z: -1.8, scale: 1.2, rot: -0.3 },
      { kind: 'rock_spire', x: -2.8, z: -2.2, scale: 1.05, rot: 0.4 },
      { kind: 'cave', x: 0.2, z: -3.2, scale: 0.75, rot: 0 },
    ],
  },
  {
    id: 3,
    campaign: '猩红战役',
    title: '锈蚀矿脉',
    blurb: '矿镇废墟 → 齿轮修竖井 → 抽水泵排淹水 → 夺钥救人 → 击败监工。',
    heroId: 'lin',
    companionId: 'kane',
    groundKey: 'dirt',
    groundTint: 0x6a5040,
    sky: 0x181420,
    fog: 0x120e16,
    fogNear: 5,
    fogFar: 16,
    hemiSky: 0x998877,
    hemiGround: 0x2a1810,
    sun: 0xffcc99,
    sunIntensity: 0.65,
    moon: false,
    props: [
      { kind: 'rock_spire', x: -2.0, z: -1.5, scale: 1.1, rot: 0.2 },
      { kind: 'rock_big', x: 2.2, z: 0.8, scale: 1.0, rot: -0.3 },
      { kind: 'dead', x: 1.0, z: -2.0, scale: 0.9, rot: 0.1 },
      { kind: 'cave', x: 0.1, z: -3.0, scale: 0.7, rot: 0 },
    ],
  },
  {
    id: 4,
    campaign: '猩红战役',
    title: '猩红祭坛',
    blurb: '外寺回廊 → 开水闸入内院 → 双翼取印开血门 → 祭坛头目。',
    heroId: 'lin',
    companionId: 'kane',
    groundKey: 'rock',
    groundTint: 0x4a3038,
    sky: 0x100810,
    fog: 0x0a0610,
    fogNear: 4,
    fogFar: 15,
    hemiSky: 0xaa6677,
    hemiGround: 0x201018,
    sun: 0xff8888,
    sunIntensity: 0.5,
    moon: true,
    props: [
      { kind: 'rock_spire', x: 0, z: -2.5, scale: 1.2, rot: 0 },
      { kind: 'rock_small', x: -2.5, z: 0.5, scale: 1.0, rot: 0.4 },
      { kind: 'rock_small', x: 2.5, z: 0.5, scale: 1.0, rot: -0.4 },
      { kind: 'cave', x: 0.2, z: -3.1, scale: 0.65, rot: 0 },
    ],
  },
];

/** 兼容 MetaSave v4（campaign / flags）与旧 v3 checkpoint.flags */
export function metaCampaignFlags(saved) {
  if (!saved) return {};
  if (saved.v >= 4 && saved.campaign) {
    return {
      ch1Done: !!saved.campaign.ch1Done,
      ch2Done: !!saved.campaign.ch2Done,
      ch3Done: !!saved.campaign.ch3Done,
      ch4Done: !!saved.campaign.ch4Done,
      boss1: !!saved.campaign.boss1 || !!saved.campaign.ch1Done,
      boss2: !!saved.campaign.boss2 || !!saved.campaign.ch2Done,
      boss3: !!saved.campaign.boss3 || !!saved.campaign.ch3Done,
      boss4: !!saved.campaign.boss4 || !!saved.campaign.ch4Done,
    };
  }
  return { ...(saved.flags || {}) };
}

export function formalChapterUnlocked(id, savedCp) {
  if (id === 1) return true;
  const flags = metaCampaignFlags(savedCp);
  const ch1 = !!flags.ch1Done;
  const ch2 = !!flags.ch2Done;
  const ch3 = !!flags.ch3Done;
  if (id === 2) return ch1;
  if (id === 3) return ch2;
  if (id === 4) return ch3;
  return false;
}

export function chapterCleared(id, savedCp) {
  const flags = metaCampaignFlags(savedCp);
  if (id === 1) return !!flags.ch1Done;
  if (id === 2) return !!flags.ch2Done;
  if (id === 3) return !!flags.ch3Done;
  if (id === 4) return !!flags.ch4Done;
  return false;
}

export const LOBBY_DIFFICULTIES = [
  { id: 'normal', name: '血契·初息', short: '初息', torch: 'Ⅰ' },
  { id: 'nightmare', name: '血契·噩梦', short: '噩梦', torch: 'Ⅱ' },
  { id: 'hell', name: '血契·地狱', short: '地狱', torch: 'Ⅲ' },
];

export function metaUnlockedDifficulties(saved) {
  const list = saved?.profile?.unlockedDifficulties;
  if (Array.isArray(list) && list.length) return [...new Set(['normal', ...list])];
  // 兼容：已通关第 4 章但未写 unlockedDifficulties 时视为已解锁噩梦
  if (chapterCleared(4, saved)) return ['normal', 'nightmare'];
  return ['normal'];
}

export function difficultyUnlocked(id, saved) {
  if (!id || id === 'normal') return true;
  return metaUnlockedDifficulties(saved).includes(id);
}

export function chapterHighestClear(id, saved) {
  const hc = saved?.profile?.highestClear || {};
  return hc[String(id)] || hc[id] || null;
}

export function labAlwaysUnlocked() {
  return true;
}

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function makeGroundTexture(THREE, chapter) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const key = chapter.groundKey || 'grass';
  const base = key === 'rock'
    ? [96, 98, 94]
    : key === 'dirt'
      ? [120, 88, 56]
      : [58, 108, 54];
  const amp = key === 'rock' ? [36, 34, 32] : [42, 50, 28];
  const sid = typeof chapter.id === 'number' ? chapter.id : 9;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = hash2(x * 0.08 + sid * 3, y * 0.08);
      const n2 = hash2(x * 0.2, y * 0.2 + 9);
      const i = (y * size + x) * 4;
      const m = (n - 0.5) * 2;
      d[i] = Math.max(0, Math.min(255, base[0] + m * amp[0] + (n2 - 0.5) * 18));
      d[i + 1] = Math.max(0, Math.min(255, base[1] + m * amp[1] + (n2 - 0.5) * 14));
      d[i + 2] = Math.max(0, Math.min(255, base[2] + m * amp[2] + (n2 - 0.5) * 10));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose?.();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        m.map?.dispose?.();
        m.dispose?.();
      }
    }
  });
}

export function createLobbyDiorama(THREE, deps = {}) {
  const root = new THREE.Group();
  root.name = 'lobbyDiorama';
  let chapterId = 1;
  let heroAnimator = null;
  let t = 0;

  const lights = new THREE.Group();
  lights.name = 'lobbyLights';
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3a2a18, 0.95);
  const key = new THREE.DirectionalLight(0xffe2b0, 1.1);
  key.position.set(2.5, 6, 4);
  const fill = new THREE.DirectionalLight(0x88aacc, 0.35);
  fill.position.set(-3, 3, 2);
  const rim = new THREE.DirectionalLight(0xffcc88, 0.25);
  rim.position.set(0, 2, -4);
  lights.add(hemi, key, fill, rim);
  root.add(lights);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xf0f4ff }),
  );
  moon.position.set(-3.2, 5.5, -5);
  moon.visible = false;
  root.add(moon);

  const content = new THREE.Group();
  content.name = 'lobbyContent';
  root.add(content);

  function clearContent() {
    while (content.children.length) {
      const ch = content.children.pop();
      content.remove(ch);
      disposeObject(ch);
    }
    heroAnimator = null;
  }

  function build(chapter) {
    clearContent();
    chapterId = chapter.id;
    hemi.color.set(chapter.hemiSky);
    hemi.groundColor.set(chapter.hemiGround);
    key.color.set(chapter.sun);
    key.intensity = chapter.sunIntensity;
    moon.visible = !!chapter.moon;

    const groundTex = makeGroundTexture(THREE, chapter);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(6.5, 48),
      new THREE.MeshStandardMaterial({
        map: groundTex,
        color: chapter.groundTint,
        roughness: 0.92,
        metalness: 0.04,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    content.add(ground);

    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.7, 0.18, 24),
      new THREE.MeshStandardMaterial({
        color: chapter.groundTint,
        map: groundTex,
        roughness: 0.95,
      }),
    );
    mound.position.y = 0.06;
    content.add(mound);

    for (const p of chapter.props || []) {
      if (!deps.buildVoxelProp) break;
      const prop = deps.buildVoxelProp(THREE, p.kind, { scale: p.scale || 1, rot: p.rot || 0 });
      prop.position.set(p.x, 0, p.z);
      content.add(prop);
    }

    if (deps.buildHero) {
      const hero = deps.buildHero(THREE, chapter.heroId || 'lin', { color: 0x4fc3f7 });
      hero.position.set(0, 0.12, 0.15);
      const facing = hero.getObjectByName('facing') || hero;
      facing.rotation.y = 0;
      const bar = hero.getObjectByName('hpBar');
      if (bar) bar.visible = false;
      const ring = hero.getObjectByName('selectRing');
      if (ring) ring.visible = false;
      content.add(hero);
      heroAnimator = hero.userData?.animator || null;
      heroAnimator?.setLocomotion?.(false);

      if (chapter.companionId) {
        const mate = deps.buildHero(THREE, chapter.companionId, { color: 0xffb74d });
        mate.position.set(-1.15, 0.12, 0.55);
        const mf = mate.getObjectByName('facing') || mate;
        mf.rotation.y = 0.35;
        const mb = mate.getObjectByName('hpBar');
        if (mb) mb.visible = false;
        const mr = mate.getObjectByName('selectRing');
        if (mr) mr.visible = false;
        content.add(mate);
      }
    }
  }

  function setChapter(id) {
    const ch = LOBBY_CHAPTERS.find((c) => c.id === id) || LOBBY_CHAPTERS[0];
    build(ch);
    return ch;
  }

  function setLab() {
    build(LOBBY_LAB);
    chapterId = 'lab';
    return LOBBY_LAB;
  }

  function update(dt) {
    t += dt;
    if (heroAnimator) {
      heroAnimator.setLocomotion?.(false);
      heroAnimator.update?.(dt);
    }
    key.position.x = 2.5 + Math.sin(t * 0.4) * 0.25;
    moon.position.x = -3.2 + Math.sin(t * 0.15) * 0.1;
  }

  function dispose() {
    clearContent();
    disposeObject(root);
  }

  return {
    root,
    lights,
    get chapterId() { return chapterId; },
    setChapter,
    setLab,
    update,
    dispose,
    chapters: LOBBY_CHAPTERS,
    lab: LOBBY_LAB,
  };
}

export function getLobbyChapter(id) {
  return LOBBY_CHAPTERS.find((c) => c.id === id) || LOBBY_CHAPTERS[0];
}