// 美术资源加载层：特效贴图与序列帧。
// 全部懒加载、失败静默；上层在未就绪时回退到原有程序化绘制，不阻塞战斗。
import { publicAsset } from '../ui/publicAsset.js';
import { parseSpriteAnimationManifest, drawSpriteAnimationFrame } from '../utils/spriteAnimation.js';

const FX_PATHS = {
  glow_core: 'art/fx/glow_core.webp',
  flame: 'art/fx/flame.webp',
  ice: 'art/fx/ice.webp',
  shock_ring: 'art/fx/shock_ring.webp',
};

const fxImages = {};

// ---- 单位立绘（整身单帧）----
const UNIT_PATHS = {
  player_idle: 'art/units/player/body_idle.webp',
  boss_idle: 'art/units/boss-warden/body_idle-268234d328.webp',
  ranged_idle: 'art/units/ranged/body_idle-d2de9a9ee7.webp',
};

const unitImages = {};

export function preloadUnits() {
  if (typeof Image === 'undefined') return;
  Object.keys(UNIT_PATHS).forEach(function (key) {
    if (unitImages[key] !== undefined) return;
    unitImages[key] = null;
    const img = new Image();
    img.onload = function () { unitImages[key] = img.width && img.height ? img : null; };
    img.onerror = function () { unitImages[key] = null; };
    img.src = publicAsset(UNIT_PATHS[key]);
  });
}

export function unitImage(key) {
  return unitImages[key] || null;
}

export function preloadFx() {
  if (typeof Image === 'undefined') return;
  Object.keys(FX_PATHS).forEach(function (key) {
    if (fxImages[key] !== undefined) return;
    fxImages[key] = null;
    const img = new Image();
    img.onload = function () { fxImages[key] = img.width && img.height ? img : null; };
    img.onerror = function () { fxImages[key] = null; };
    img.src = publicAsset(FX_PATHS[key]);
  });
}

export function fxImage(key) {
  return fxImages[key] || null;
}

// ---- 地图贴图（地形/机关）----
const TERRAIN_PATHS = {
  floor_a: 'art/terrain/floor_a.webp',
  wall_top: 'art/terrain/wall_top.webp',
  rune_tile: 'art/terrain/rune_tile.webp',
  rubble: 'art/props/rubble.webp',
  chest: 'art/props/chest.webp',
  door: 'art/props/door.webp',
  lever: 'art/props/lever.webp',
  spikes: 'art/props/spikes.webp',
  vent: 'art/props/vent.webp',
};

const terrainImages = {};
let terrainLoadedCount = 0;

export function preloadTerrain() {
  if (typeof Image === 'undefined') return;
  Object.keys(TERRAIN_PATHS).forEach(function (key) {
    if (terrainImages[key] !== undefined) return;
    terrainImages[key] = null;
    const img = new Image();
    img.onload = function () {
      if (img.width && img.height) {
        terrainImages[key] = img;
        terrainLoadedCount += 1;
      }
    };
    img.onerror = function () { terrainImages[key] = null; };
    img.src = publicAsset(TERRAIN_PATHS[key]);
  });
}

// 贴图到齐数量：地图烘焙缓存用它做键，贴图后到会自动重烤一次
export function terrainVersion() {
  return terrainLoadedCount;
}

export function terrainImage(key) {
  return terrainImages[key] || null;
}

const sequences = {};
const loading = {};

function loadImage(src) {
  return new Promise(function (resolve, reject) {
    const image = new Image();
    image.onload = function () { resolve(image); };
    image.onerror = function () { reject(new Error('sheet load failed: ' + src)); };
    image.src = src;
  });
}

export function loadSequence(id, manifestPath, sheetPath) {
  if (sequences[id]) return Promise.resolve(sequences[id]);
  if (loading[id]) return loading[id];
  loading[id] = fetch(publicAsset(manifestPath), { cache: 'no-store' })
    .then(function (res) {
      if (!res.ok) throw new Error('manifest ' + res.status);
      return res.json();
    })
    .then(function (raw) {
      const manifest = parseSpriteAnimationManifest(raw);
      return loadImage(publicAsset(sheetPath)).then(function (image) {
        let durationMs = 0;
        const frameEndTimesMs = manifest.frames.map(function (frame) {
          durationMs += frame.durationMs;
          return durationMs;
        });
        sequences[id] = {
          id: id,
          manifest: manifest,
          image: image,
          durationMs: durationMs,
          frameEndTimesMs: frameEndTimesMs,
        };
        return sequences[id];
      });
    })
    .catch(function (error) {
      console.warn('[美术] 序列帧不可用，回退程序化绘制:', id, error && error.message);
      return null;
    });
  return loading[id];
}

export function getSequence(id) {
  return sequences[id] || null;
}

export function drawSequenceFrame(ctx, id, elapsedMs, rect) {
  const anim = sequences[id];
  if (!anim) return false;
  drawSpriteAnimationFrame(ctx, anim, elapsedMs, rect);
  return true;
}

export function preloadArt() {
  preloadFx();
  preloadUnits();
  preloadTerrain();
  loadSequence('melee_idle', 'art/sequence/melee-idle/manifest.json', 'art/sequence/melee-idle/sheet.png');
  loadSequence('melee_swing', 'art/sequence/melee-swing/manifest.json', 'art/sequence/melee-swing/sheet.png');
}
