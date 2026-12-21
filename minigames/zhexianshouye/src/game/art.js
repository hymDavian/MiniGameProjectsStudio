/** 本局美术：从 art/ 预加载 WebP，缺图时调用方自行回退色块。 */

const urlMap = import.meta.glob('../../art/{brand,scene,unit,build,ui,fx,characters,icons}/**/*.{webp,png,svg}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const byKey = new Map();
for (const [path, url] of Object.entries(urlMap)) {
  const mark = path.replace(/\\/g, '/').match(/\/art\/(.+)\.(webp|png|svg)$/);
  if (mark) byKey.set(mark[1], url);
}

const images = new Map();
let ready = false;

export function artUrl(key) {
  return byKey.get(key) || '';
}

export function artHas(key) {
  return byKey.has(key);
}

export function artImage(key) {
  return images.get(key) || null;
}

export function artContent(key) {
  const img = images.get(key);
  return img && img.content ? img.content : null;
}

function measureContent(img) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] <= 12) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return { x: 0, y: 0, w, h };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function preloadKey(key) {
  // 商店图、风格样张不进对局；图标只给 DOM 用，开战前不必解码进画布内存。
  if (key.startsWith('brand/') || key.startsWith('icons/')) return false;
  if (key === 'scene/style_key') return false;
  return true;
}

function fitScene(key, img) {
  if (!key.startsWith('scene/') || key === 'scene/style_key') return img;
  const maxW = 585;
  const maxH = 1140;
  if (img.naturalWidth <= maxW && img.naturalHeight <= maxH) return img;
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);
  canvas.naturalWidth = w;
  canvas.naturalHeight = h;
  return canvas;
}

function loadOne(key, url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const finish = (ok) => {
      if (!ok) {
        resolve(false);
        return;
      }
      // 仅竖版立绘需要内容框；城门素材四周留白很大，也量一次内容框按实际像素绘制。
      const portrait = !/^(scene|brand|build|ui|fx|icons)\//.test(key)
        && img.naturalHeight > img.naturalWidth * 1.15;
      const gate = key === 'build/gate' || key === 'build/gate_hurt';
      if (portrait || gate) img.content = measureContent(img);
      images.set(key, fitScene(key, img));
      resolve(true);
    };
    img.onload = () => {
      if (typeof img.decode === 'function') img.decode().then(() => finish(true), () => finish(true));
      else finish(true);
    };
    img.onerror = () => finish(false);
    img.src = url;
  });
}

export async function preloadArt() {
  if (ready) return;
  const jobs = [...byKey.entries()]
    .filter(([key]) => preloadKey(key))
    .map(([key, url]) => loadOne(key, url));
  await Promise.all(jobs);
  ready = true;
}

/** 底边对齐、水平居中。缺图返回 false。 */
export function drawArt(ctx, key, cx, cy, w, h, opts = {}) {
  const img = images.get(key);
  if (!img) return false;
  const width = w ?? img.naturalWidth ?? img.width;
  const height = h ?? img.naturalHeight ?? img.height;
  const alpha = opts.alpha ?? 1;
  const rot = opts.rot || 0;
  const flip = opts.flip || false;
  if (alpha === 1 && !rot && !flip) {
    if (opts.anchor === 'center') ctx.drawImage(img, cx - width / 2, cy - height / 2, width, height);
    else ctx.drawImage(img, cx - width / 2, cy - height, width, height);
    return true;
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  if (opts.anchor === 'center') {
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
  } else {
    ctx.drawImage(img, -width / 2, -height, width, height);
  }
  ctx.restore();
  return true;
}

/** 铺满矩形，可 cover/contain。align=bottom 时贴底，多出来的天空裁掉。 */
export function drawArtCover(ctx, key, x, y, w, h, mode = 'cover', align = 'center', zoom = 1) {
  const img = images.get(key);
  if (!img) return false;
  const iw = img.naturalWidth ?? img.width;
  const ih = img.naturalHeight ?? img.height;
  const scale = (mode === 'contain'
    ? Math.min(w / iw, h / ih)
    : Math.max(w / iw, h / ih)) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = align === 'bottom' ? y + h - dh : y + (h - dh) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
  return true;
}

// 静态背景按设计分辨率预渲染到离屏位图，避免每帧从大图 cover 缩放采样。
const bgCache = new Map();
// 每张背景最近一次命中：命中时不做字符串拼接，每帧零分配。
const bgLast = new Map();

function clearBgCache() {
  bgCache.clear();
  bgLast.clear();
}

function coverBitmap(key, w, h, mode, align, zoom) {
  const rw = Math.max(1, Math.round(w));
  const rh = Math.max(1, Math.round(h));
  const last = bgLast.get(key);
  if (last && last.w === rw && last.h === rh && last.mode === mode && last.align === align && last.zoom === zoom) {
    return last.bmp;
  }
  const img = images.get(key);
  if (!img) return null;
  const cacheKey = `${key}|${rw}|${rh}|${mode}|${align}|${zoom}`;
  let bmp = bgCache.get(cacheKey);
  if (!bmp) {
    bmp = document.createElement('canvas');
    bmp.width = rw;
    bmp.height = rh;
    const c = bmp.getContext('2d');
    const iw = img.naturalWidth ?? img.width;
    const ih = img.naturalHeight ?? img.height;
    const scale = (mode === 'contain'
      ? Math.min(rw / iw, rh / ih)
      : Math.max(rw / iw, rh / ih)) * zoom;
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (rw - dw) / 2;
    const dy = align === 'bottom' ? rh - dh : (rh - dh) / 2;
    c.drawImage(img, dx, dy, dw, dh);
    bgCache.set(cacheKey, bmp);
  }
  bgLast.set(key, { w: rw, h: rh, mode, align, zoom, bmp });
  return bmp;
}

/** 与 drawArtCover 同参数，但背景结果走离屏缓存，每帧只贴位图。 */
export function drawArtCoverCached(ctx, key, x, y, w, h, mode = 'cover', align = 'center', zoom = 1) {
  const bmp = coverBitmap(key, w, h, mode, align, zoom);
  if (!bmp) return false;
  ctx.drawImage(bmp, x, y, w, h);
  return true;
}

let backdropW = -1;
let backdropH = -1;

/** 按画布缓冲像素缓存背景，再以 1:1 贴上，避免每帧把设计分辨率位图放大。 */
export function drawBackdrop(ctx, view, key, x, y, w, h, mode = 'cover', align = 'center', zoom = 1) {
  if (view.width !== backdropW || view.height !== backdropH) {
    clearBgCache();
    backdropW = view.width;
    backdropH = view.height;
  }
  const pixelW = Math.max(1, Math.round(w * view.scale * view.dpr));
  const pixelH = Math.max(1, Math.round(h * view.scale * view.dpr));
  const bmp = coverBitmap(key, pixelW, pixelH, mode, align, zoom);
  if (!bmp) return false;
  const px = Math.round((view.ox + x * view.scale) * view.dpr);
  const py = Math.round((view.oy + y * view.scale) * view.dpr);
  const alpha = ctx.globalAlpha;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.drawImage(bmp, px, py, pixelW, pixelH);
  ctx.restore();
  return true;
}

export function applyArtCss() {
  const root = document.documentElement;
  const set = (name, key) => {
    const url = artUrl(key);
    if (url) root.style.setProperty(name, `url("${url}")`);
  };
  set('--art-btn-primary', 'ui/btn_primary');
  set('--art-btn-ghost', 'ui/btn_ghost');
  set('--art-panel', 'ui/panel_pop');
  set('--art-panel-sheet', 'ui/panel_sheet');
  set('--art-recruit-back', 'ui/recruit_back');
}

const HERO_ART = {
  lion: 'characters/sy/portraits/sy-char-hero-lion-warden',
  bird: 'characters/sy/portraits/sy-char-hero-bird-ranger',
  hound: 'characters/sy/portraits/sy-char-hero-hound-guard',
  chemist: 'characters/sy/portraits/sy-char-hero-alchemist',
};

const HERO_FACE = {
  lion: 'unit/face_lion',
  bird: 'unit/face_bird',
  hound: 'unit/face_hound',
  chemist: 'unit/face_chemist',
};

const ENEMY_ART = {
  hound: 'characters/monsters/de-monster-hellhound',
  spider: 'characters/monsters/de-monster-giant-spider',
  spore: 'characters/sy/enemy/sy-enemy-split-spore',
  grub: 'characters/sy/enemy/sy-enemy-bomb-grub',
  spitter: 'characters/sy/attack/sy-attack-enemy-toxic-slime',
  grunt: 'characters/cbzf/units/unit-grunt',
  tauren: 'characters/cbzf/units/unit-tauren',
  shaman: 'characters/cbzf/units/unit-shaman',
  ghoul: 'characters/cbzf/units/unit-ghoul',
  banshee: 'characters/cbzf/units/unit-banshee',
  imp: 'characters/monsters/de-monster-winged-imp',
  abom: 'characters/cbzf/units/unit-abomination',
  treant: 'characters/monsters/de-monster-treant-elder',
};

const WORK_ART = {
  frost: 'characters/cbzf/buildings/bld-frost-tower',
  spear: 'characters/cbzf/buildings/bld-spear-tower',
  drum: 'characters/cbzf/buildings/bld-war-drum',
};

const TECH_ART = {
  chapel: 'characters/cbzf/buildings/bld-chapel',
  farm: 'characters/cbzf/buildings/bld-farm',
  frost: 'characters/cbzf/buildings/bld-frost-tower',
  spear: 'characters/cbzf/buildings/bld-spear-tower',
  drum: 'characters/cbzf/buildings/bld-war-drum',
};

export const SKILL_ART = {
  lion_a: 'icons/cbzf/skills/skill-paladin-whirl',
  lion_b: 'icons/cbzf/skills/skill-paladin-rally',
  bird_a: 'icons/cbzf/skills/skill-ranger-focus',
  bird_b: 'icons/cbzf/skills/skill-ranger-volley',
  hound_a: 'icons/cbzf/skills/skill-chieftain-roar',
  hound_b: 'icons/cbzf/skills/skill-chieftain-cleave',
  chemist_a: 'icons/cbzf/skills/skill-seer-totem',
  chemist_b: 'icons/cbzf/skills/skill-seer-chain',
};

export const ART_KEYS = {
  townDawn: 'scene/town_dawn',
  fieldNight: 'scene/field_night',
  mood: { 2: 'scene/mood_tide', 3: 'scene/mood_fog', 4: 'scene/mood_hide', 5: 'scene/mood_tide', 6: 'scene/mood_hide' },
  gate: 'build/gate',
  gateHurt: 'build/gate_hurt',
  workSlot: 'build/work_slot',
  slotEmpty: 'ui/slot_empty',
  hammer: 'ui/icon_hammer',
  medic: 'unit/medic',
  medicCarry: 'unit/medic_carry',
  hero: (id) => HERO_ART[id] || `unit/hero_${id}`,
  face: (id) => HERO_FACE[id] || HERO_ART[id] || `unit/face_${id}`,
  down: (id) => HERO_ART[id] || `unit/down_${id}`,
  enemy: (kind) => ENEMY_ART[kind] || `unit/enemy_${kind}`,
  work: (kind, level, broken) => {
    if (WORK_ART[kind]) return WORK_ART[kind];
    if (broken && kind === 'barricade') return 'build/work_barricade_broken';
    if (level >= 3) return `build/work_${kind}_lv3`;
    if (level >= 2) return `build/work_${kind}_lv2`;
    return `build/work_${kind}`;
  },
  res: {
    wood: 'ui/res_wood',
    food: 'ui/res_food',
    gold: 'ui/res_gold',
    coin: 'ui/res_coin',
    tooth: 'ui/res_tooth',
  },
  municipal: {
    wood: 'ui/res_wood',
    lumber: 'characters/tgx/buildings/lumber-camp',
    granary: 'characters/cbzf/buildings/bld-farm',
  },
  lampOn: 'ui/lamp_on',
  lampOff: 'ui/lamp_off',
  tab: {
    march: 'ui/tab_march',
    hero: 'ui/tab_hero',
    wall: 'ui/tab_wall',
    recruit: 'ui/tab_recruit',
    defense: 'ui/tab_defense',
  },
  entry: {
    sign: 'ui/entry_sign',
    notice: 'ui/entry_notice',
    codex: 'ui/entry_codex',
    patrol: 'ui/entry_patrol',
    daily: 'ui/entry_daily',
    stall: 'ui/entry_stall',
    challenge: 'ui/entry_challenge',
    endless: 'ui/entry_endless',
    achieve: 'ui/entry_achieve',
    rank: 'ui/entry_rank',
  },
  fx: {
    slash: 'fx/slash',
    splash: 'fx/splash',
    heal: 'fx/heal',
    hit: 'fx/hit',
    oil: 'fx/oil',
    arrow: 'fx/arrow',
    bolt: 'fx/bolt',
  },
  starOn: 'ui/star_on',
  starOff: 'ui/star_off',
  chestClosed: 'ui/chest_closed',
  chestOpen: 'ui/chest_open',
  tech: (id) => TECH_ART[id] || `ui/tech_${id}`,
  talent: {
    edge: 'ui/talent_edge',
    gate: 'ui/talent_gate',
    food: 'ui/talent_food',
  },
};
