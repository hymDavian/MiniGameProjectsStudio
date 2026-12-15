import * as THREE from './vendor/three.module.min.js';
import * as L from './logic.js';
import { OneHandInput } from './kits/OneHandInput.js';
import { buildVoxelChibi, enemySpecId, animClassFromSpec } from './kits/VoxelChibiKit.js';
import { createAnimator, pickBasicAttack } from './kits/VoxelAnimKit.js';
import { buildVoxelBuilding, BUILDING_IDS } from './kits/VoxelBuildingKit.js';
import { buildVoxelProp, createGrassBladeGeometry, createPebbleGeometry } from './kits/VoxelPropKit.js';
import { buildChest, buildWorldItem, attachItemGlow } from './kits/VoxelItemKit.js';
import { createSplatGroundMaterial, createCliffMaterial, BIOME as TEX_BIOME } from './kits/ProcTextureKit.js';
import { createPixelWaterMaterial, buildPixelWaterMesh, buildWaterReflections, updatePixelWater } from './kits/ProcWaterKit.js';
import { createPixelFxSystem } from './kits/PixelFxKit.js';
import { createSkillAimPreview } from './kits/SkillAimKit.js';
import {
  createLobbyDiorama, LOBBY_CHAPTERS, LOBBY_LAB, getLobbyChapter, formalChapterUnlocked,
  chapterCleared, metaCampaignFlags,
  LOBBY_DIFFICULTIES, difficultyUnlocked, chapterHighestClear, metaUnlockedDifficulties,
} from './kits/LobbyKit.js';
import { CHARACTER_SPECS } from './data/characterSpecs.js';
import { BUILDING_SPECS, BUILDING_GALLERY } from './data/buildingSpecs.js';
import { AudioDirector } from './kits/AudioDirector.js';
import { PlatformBridge, ensureSdk } from './kits/PlatformBridge.js';
import { GuideKit } from './kits/GuideKit.js';
import { RevenueKit, detectPlatform } from './kits/RevenueKit.js';
import { detectPerfTier, tierConfig, applyTierToRenderer, createFrameSampler, shouldDowngrade } from './kits/PerfKit.js';
import { itemIcon, slotIcon } from './kits/IconKit.js';

const canvas = document.getElementById('game');
const ui = {
  compliance: document.getElementById('compliance'),
  complianceAge: document.getElementById('compliance-age'),
  complianceHealth: document.getElementById('compliance-health'),
  compliancePrivacy: document.getElementById('compliance-privacy'),
  complianceOk: document.getElementById('compliance-ok'),
  complianceApproval: document.getElementById('compliance-approval'),
  lobby: document.getElementById('lobby'),
  lobbyChapters: document.getElementById('lobby-chapters'),
  lobbyBlurb: document.getElementById('lobby-blurb'),
  lobbyPlay: document.getElementById('lobby-play'),
  lobbyHelp: document.getElementById('lobby-help'),
  lobbySub: document.getElementById('lobby-sub'),
  lobbySeal: document.getElementById('lobby-seal'),
  lobbyDaily: document.getElementById('lobby-daily'),
  lobbySubBtn: document.getElementById('lobby-sub-btn'),
  lobbyLab: document.getElementById('lobby-lab'),
  lobbyBreakout: document.getElementById('lobby-breakout'),
  lobbyDiff: document.getElementById('lobby-diff'),
  lobbyDiffBtns: document.getElementById('lobby-diff-btns'),
  card: document.getElementById('card'),
  title: document.getElementById('card-title'),
  sub: document.getElementById('card-sub'),
  cardGrade: document.getElementById('card-grade'),
  cardGradeLetter: document.getElementById('card-grade-letter'),
  cardReport: document.getElementById('card-report'),
  cardShare: document.getElementById('card-share'),
  btn: document.getElementById('start'),
  mute: document.getElementById('mute'),
  quest: document.getElementById('quest'),
  sideQuest: document.getElementById('side-quest'),
  res: document.getElementById('res'),
  party: document.getElementById('party'),
  gear: document.getElementById('gear'),
  log: document.getElementById('log'),
  modal: document.getElementById('modal'),
  modalTitle: document.getElementById('modal-title'),
  modalChoices: document.getElementById('modal-choices'),
  modalClose: document.getElementById('modal-close'),
  forgePanel: document.getElementById('forge-panel'),
  forgeGold: document.getElementById('forge-gold'),
  forgeRecipes: document.getElementById('forge-recipes'),
  forgeFormula: document.getElementById('forge-formula'),
  forgeCraft: document.getElementById('forge-craft'),
  forgeClose: document.getElementById('forge-close'),
  shopPanel: document.getElementById('shop-panel'),
  shopGold: document.getElementById('shop-gold'),
  shopGoods: document.getElementById('shop-goods'),
  shopBag: document.getElementById('shop-bag'),
  shopClose: document.getElementById('shop-close'),
  contractPanel: document.getElementById('contract-panel'),
  contractActive: document.getElementById('contract-active'),
  contractOffers: document.getElementById('contract-offers'),
  contractClose: document.getElementById('contract-close'),
  contractRefresh: document.getElementById('contract-refresh'),
  contractAbandon: document.getElementById('contract-abandon'),
  contractTurnin: document.getElementById('contract-turnin'),
  raceHubPanel: document.getElementById('race-hub-panel'),
  raceHubTitle: document.getElementById('race-hub-title'),
  raceHubGold: document.getElementById('race-hub-gold'),
  raceHubHint: document.getElementById('race-hub-hint'),
  raceHubBody: document.getElementById('race-hub-body'),
  raceHubClose: document.getElementById('race-hub-close'),
  stickZone: document.getElementById('stick-zone'),
  stickKnob: document.getElementById('stick-knob'),
  btnAtk: document.getElementById('btn-atk'),
  worldPrompt: document.getElementById('world-prompt'),
  worldPromptLabel: document.getElementById('world-prompt-label'),
  consumables: document.getElementById('consumables'),
  btnCraft: document.getElementById('btn-craft'),
  btnShop: document.getElementById('btn-shop'),
  btnHero: document.getElementById('btn-hero'),
  btnBag: document.getElementById('btn-bag'),
  btnRecall: document.getElementById('btn-recall'),
  btnLeave: document.getElementById('btn-leave'),
  heroXp: document.getElementById('hero-xp'),
  heroXpFill: document.getElementById('hero-xp-fill'),
  heroXpLabel: document.getElementById('hero-xp-label'),
  heroPanel: document.getElementById('hero-panel'),
  heroPanelPts: document.getElementById('hero-panel-pts'),
  heroPanelClose: document.getElementById('hero-panel-close'),
  heroPanelTabs: document.getElementById('hero-panel-tabs'),
  heroPanelAvatar: document.getElementById('hero-panel-avatar'),
  heroPanelName: document.getElementById('hero-panel-name'),
  heroPanelMeta: document.getElementById('hero-panel-meta'),
  heroAttrList: document.getElementById('hero-attr-list'),
  heroCombatList: document.getElementById('hero-combat-list'),
  heroSkillList: document.getElementById('hero-skill-list'),
  heroHpFill: document.getElementById('hero-hp-fill'),
  heroHpText: document.getElementById('hero-hp-text'),
  heroMpFill: document.getElementById('hero-mp-fill'),
  heroMpText: document.getElementById('hero-mp-text'),
  heroPanelXpFill: document.getElementById('hero-panel-xp-fill'),
  heroPanelXpText: document.getElementById('hero-panel-xp-text'),
  heroTipboard: document.getElementById('hero-tipboard'),
  bag: document.getElementById('bag'),
  bagGrid: document.getElementById('bag-grid'),
  bagPts: document.getElementById('bag-pts'),
  bagClose: document.getElementById('bag-close'),
  equipHeroName: document.getElementById('equip-hero-name'),
  equipDoll: document.getElementById('equip-doll'),
  equipStats: document.getElementById('equip-stats'),
  bagActions: document.getElementById('bag-actions'),
  bagSelName: document.getElementById('bag-sel-name'),
  bagActUse: document.getElementById('bag-act-use'),
  bagActEq: document.getElementById('bag-act-eq'),
  bagActSell: document.getElementById('bag-act-sell'),
  bagActReroll: document.getElementById('bag-act-reroll'),
  journal: document.getElementById('journal'),
  journalCh: document.getElementById('journal-ch'),
  journalList: document.getElementById('journal-list'),
  journalClose: document.getElementById('journal-close'),
  badgeWall: document.getElementById('badge-wall'),
  badgeGrid: document.getElementById('badge-grid'),
  badgeEquipped: document.getElementById('badge-equipped'),
  badgeSeal: document.getElementById('badge-seal'),
  badgeClose: document.getElementById('badge-close'),
  achToast: document.getElementById('ach-toast'),
  denyToast: document.getElementById('deny-toast'),
  continueBtn: document.getElementById('continue'),
  helpBtn: document.getElementById('btn-help'),
  openHelp: document.getElementById('open-help'),
  help: document.getElementById('help'),
  helpClose: document.getElementById('help-close'),
  coach: document.getElementById('coach'),
  coachN: document.getElementById('coach-n'),
  coachTitle: document.getElementById('coach-title'),
  coachText: document.getElementById('coach-text'),
  coachNext: document.getElementById('coach-next'),
  coachSkip: document.getElementById('coach-skip'),
  minimap: document.getElementById('minimap'),
  minimapBtn: document.getElementById('minimap-btn'),
  mapPanel: document.getElementById('map-panel'),
  mapLarge: document.getElementById('map-large'),
  mapPanelClose: document.getElementById('map-panel-close'),
  mapPanelHint: document.getElementById('map-panel-hint'),
  skills: [0, 1, 2, 3].map((i) => document.getElementById('sk' + i)),
  skillAimHint: document.getElementById('skill-aim-hint'),
  cutscene: document.getElementById('cutscene'),
  cutName: document.getElementById('cut-name'),
  cutLine: document.getElementById('cut-line'),
  cutNext: document.getElementById('cut-next'),
  cutSkip: document.getElementById('cut-skip'),
  cutAuto: document.getElementById('cut-auto'),
  bubbles: document.getElementById('bubbles'),
  adBonus: document.getElementById('ad-bonus'),
};
const STORE_CUT_AUTO = 'scarlet-oath-cut-auto';
const STORE_CP = 'scarlet-oath-cp';
const STORE_META = 'scarlet-oath-meta';
const STORE_COACH = 'scarlet-oath-coach';
const mmap = ui.minimap?.getContext('2d');
const mmapLarge = ui.mapLarge?.getContext('2d');

// 先把宿主 SDK 补齐：本地跑时没有任何宿主，也要让存档/暂停/埋点走同一条路径
const bridge = new PlatformBridge({ adUnitId: 'adunit-scarlet-oath', adUnits: L.BALANCE?.ads?.units || null });
ensureSdk(window, document);
const getSdk = () => window.OpenDesignGameSDK;
const STORE = 'scarlet-oath-best';
const ctx = { tick: 0, now: 0 };
let state = L.setup(ctx, ['player-1']);
let running = false, paused = false, hostPaused = false;
let readySignaled = false, gameplaySignaled = false;
let audioCtx = null;
let lastStickSent = 0;
let stickWasActive = false;

// ---------- 音频：AudioDirector 统一收口（资源槽优先，缺素材走合成） ----------
const audio = new AudioDirector({ muted: false });
audio.applyMix(L.BALANCE?.audio);
audioCtx = audio.kit.ctx;

// ---------- 收益层：广告/订阅/内购都走这里，业务代码不碰宿主 SDK ----------
const revenue = new RevenueKit({
  bridge,
  platform: detectPlatform(window),
  balance: L.BALANCE?.meta || {},
  storage: {
    get: (k, fallback) => {
      try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? fallback; } catch { return fallback; }
    },
    set: (k, v) => {
      try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; }
    },
  },
});

/**
 * 血印是元货币，跨局存在：单独一个键，进局时灌进 state._metaProfile，
 * 局内花掉再写回。存档里的 bloodSeal 只作为兼容兜底，两边取大值。
 */
const META_SEAL_KEY = 'scarlet-oath-meta-seal';
function readMetaSeal() {
  try { return JSON.parse(localStorage.getItem(META_SEAL_KEY) ?? '0') | 0; } catch { return 0; }
}
function writeMetaSeal(n) {
  try { localStorage.setItem(META_SEAL_KEY, JSON.stringify(n | 0)); } catch {}
}
function readBloodSeal() {
  const fromState = state?._metaProfile?.bloodSeal;
  const candidates = [readMetaSeal(), Number.isFinite(fromState) ? fromState | 0 : 0, (savedCp?.bloodSeal | 0) || 0];
  return Math.max(...candidates);
}
function addBloodSeal(n) {
  const delta = Number(n) | 0;
  if (!delta) return readBloodSeal();
  const next = readBloodSeal() + delta;
  writeMetaSeal(next);
  if (savedCp) savedCp.bloodSeal = next;
  if (state) {
    if (!state._metaProfile) state._metaProfile = {};
    state._metaProfile.bloodSeal = next;
  }
  return next;
}
/** 局内消耗后把余额写回元货币键（reroll 扣的是 state 里的值） */
function flushBloodSealFromState() {
  const v = state?._metaProfile?.bloodSeal;
  if (Number.isFinite(v)) writeMetaSeal(v | 0);
}
/** 进局前把元货币灌进本局 profile，保证局内花得动 */
function hydrateBloodSeal() {
  const seal = readMetaSeal();
  if (!state) return;
  if (!state._metaProfile) state._metaProfile = {};
  if (seal > (state._metaProfile.bloodSeal | 0)) state._metaProfile.bloodSeal = seal;
}
let muted = audio.muted;

// ---------- 性能：开局定档，运行中只降不升 ----------
const PERF_TIER0 = detectPerfTier();
let perf = tierConfig(PERF_TIER0);
const frameSampler = createFrameSampler(90);
let perfDowngrades = 0;

// 尽早挂载，避免模块后半段异常时 playtest 找不到自测入口
window.__omGame = {
  getState: () => L.summarize(state),
  restart: () => {
    ended = false;
    try { hideCoach(); showLobby(); } catch {
      try { ui.card.hidden = true; } catch {}
      running = false;
    }
  },
  runSelfTests: () => {
    try {
      const tests = L.runSelfTests();
      const map = {};
      for (const t of tests) map[t.name] = { pass: !!t.pass, detail: t.detail || '' };
      // 程序化体素角色（合并为 1 项，避免自测超过 50）
      const needed = ['lin', 'kane', 'orin', 'wolf', 'gnoll', 'ogre', 'boss1', 'boss2', 'priest', 'mayor', 'forge', 'shop'];
      const missing = needed.filter((id) => !CHARACTER_SPECS[id]);
      let meshOk = false;
      let meshDetail = '';
      try {
        const sample = buildVoxelChibi(THREE, 'lin', { specs: CHARACTER_SPECS });
        meshOk = !!(sample?.getObjectByName('body') && sample.getObjectByName('selectRing') && sample.getObjectByName('hpFill'));
        meshDetail = `parts=${sample.children.length}`;
        sample.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
      } catch (e) {
        meshDetail = String(e && e.message || e);
      }
      const mapOk = enemySpecId({ tier: 1, boss: false }) === 'wolf'
        && enemySpecId({ tier: 2, boss: false }) === 'gnoll'
        && enemySpecId({ id: 'boss2', boss: true }) === 'boss2';
      let animOk = false;
      let animDetail = '';
      try {
        const sample = buildVoxelChibi(THREE, 'vis_soft', { specs: CHARACTER_SPECS });
        const an = createAnimator(sample, sample.userData.animClass || 'softbody');
        an.play('walk'); an.update(0.05);
        an.setLocomotion(false); an.update(0.05);
        const idleOk = an.clip === 'idle';
        an.playAttack(2); an.update(0.1);
        an.playCast(); an.update(0.05);
        // 各套都有 idle/walk
        const classes = ['biped_melee', 'biped_caster', 'quadruped', 'softbody', 'mounted_melee', 'mounted_caster'];
        let idleAll = true;
        for (const cls of classes) {
          const a2 = createAnimator(sample, cls);
          a2.setLocomotion(true); a2.update(0.02);
          if (a2.clip !== 'walk') idleAll = false;
          a2.setLocomotion(false); a2.update(0.02);
          if (a2.clip !== 'idle') idleAll = false;
        }
        animOk = !!an.clip && pickBasicAttack(1) === 'attack2' && idleOk && idleAll;
        animDetail = `clip=${an.clip},cls=${sample.userData.animClass},idle=${idleOk},sets=${idleAll}`;
      } catch (e) {
        animDetail = String(e && e.message || e);
      }
      const mountSample = buildVoxelChibi(THREE, 'vis_wolf_melee', { specs: CHARACTER_SPECS });
      const mountOk = mountSample.userData.animClass === 'mounted_melee'
        && !!mountSample.getObjectByName('mount')
        && !!mountSample.getObjectByName('rider')
        && !!mountSample.getObjectByName('legFL');
      const visOk = !!(CHARACTER_SPECS.vis_melee && CHARACTER_SPECS.vis_caster && CHARACTER_SPECS.vis_quad && CHARACTER_SPECS.vis_soft
        && CHARACTER_SPECS.vis_wolf_melee && CHARACTER_SPECS.vis_wolf_caster && mountOk);
      let buildOk = false;
      let buildDetail = '';
      try {
        const bid = BUILDING_GALLERY.order[0] || 'hu_hall';
        const bmesh = buildVoxelBuilding(THREE, bid, { specs: BUILDING_SPECS });
        const allSpecs = BUILDING_GALLERY.order.every((id) => !!BUILDING_SPECS[id] && BUILDING_IDS.includes(id));
        buildOk = !!(bmesh?.userData?.isBuilding && bmesh.children.length >= 2 && allSpecs && BUILDING_GALLERY.order.length >= 30);
        buildDetail = `bld=${BUILDING_GALLERY.order.length},parts=${bmesh.children.length}`;
        bmesh.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
      } catch (e) {
        buildDetail = String(e && e.message || e);
      }
      let groundOk = false;
      let groundDetail = '';
      try {
        const st = L.setup({ tick: 0 }, ['player-1']);
        const terr = st.terrain;
        const prop = buildVoxelProp(THREE, 'cave', { scale: 1 });
        const wMat = createPixelWaterMaterial(THREE);
        const wMesh = buildPixelWaterMesh(THREE, terr, wMat);
        const refl = buildWaterReflections(THREE, terr, terr.decor || [], buildVoxelProp, { max: 8 });
        const waterOk = !!(wMesh?.userData?.isPixelWater && (wMesh.userData.waterCells || 0) >= 20
          && wMat.uniforms?.uTime && wMat.uniforms?.uNight && typeof wMat.uniforms.uPixel?.value === 'number'
          && (refl.userData.reflectCount || 0) >= 0);
        groundOk = !!(terr?.biome?.length === terr.W * terr.H
          && (terr.decor?.length || 0) >= 20
          && (terr.cliffs?.length || 0) >= 1
          && (terr.detail?.length || 0) >= 10
          && prop.children.length >= 3
          && waterOk);
        const fxIds = Object.keys(createPixelFxSystem(THREE, new THREE.Group()).catalog || {});
        const chest = buildChest(THREE);
        const gem = buildWorldItem(THREE, 'mystic_gem');
        const fallback = buildWorldItem(THREE, 'unknown_drop');
        const chestBob = chest.getObjectByName?.('chestBob');
        const chestParts = chestBob?.children?.length || chest.children?.length || 0;
        const itemOk = !!(chestParts >= 3 && gem.unique && !fallback.unique
          && fallback.root?.userData?.itemVisual === 'chest'
          && chest.userData?.chestShake);
        groundDetail = `biome=${terr.biome?.length},decor=${terr.decor?.length},cliff=${terr.cliffs?.length},det=${terr.detail?.length},water=${wMesh?.userData?.waterCells || 0},refl=${refl.userData.reflectCount || 0},fx=${fxIds.length},item=${itemOk}`;
        prop.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
        wMesh?.geometry?.dispose?.();
        refl.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
        wMat.dispose?.();
        chest.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
        gem.root?.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
        fallback.root?.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
        // fx catalog presence is enough for pipeline gate
        if (fxIds.length < 5 || !itemOk) groundOk = false;
      } catch (e) {
        groundDetail = String(e && e.message || e);
      }
      map.voxel_chibi_pipeline = {
        pass: missing.length === 0 && meshOk && mapOk && animOk && visOk && buildOk && groundOk,
        detail: missing.length ? `miss=${missing.join(',')}` : `n=${needed.length},${meshDetail},map=${mapOk},anim=${animDetail},vis=${visOk},${buildDetail},${groundDetail}`,
      };
      if (!Object.keys(map).length) map.empty = { pass: false, detail: 'no tests' };
      return map;
    } catch (err) {
      return { selftest_crash: { pass: false, detail: String(err && (err.stack || err.message || err)) } };
    }
  },
};

const renderer = new THREE.WebGLRenderer({ canvas, antialias: perf.antialias, alpha: false });
renderer.setPixelRatio(Math.min(perf.maxDpr, devicePixelRatio || 1));
renderer.setClearColor(0x0d1512, 1);
renderer.shadowMap.enabled = perf.shadows;
// 明艳输出：略提曝光 + ACES，色块更跳
if (THREE.ACESFilmicToneMapping != null) renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
if (THREE.SRGBColorSpace != null) renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0d1512, 28, 70);

// 相机参数来自 data/balance.json 的 camera 段（物编「数值」页可直接调）
const CAM_CFG = (L.BALANCE && L.BALANCE.camera) || {};
const CAM_SIZE_BASE = CAM_CFG.sizeBase ?? 14;
const CAM_SIZE_COMBAT = CAM_CFG.sizeCombat ?? CAM_SIZE_BASE;
const CAM_ZOOM_DELTA = CAM_SIZE_BASE - CAM_SIZE_COMBAT;

let camSize = CAM_SIZE_BASE;
let camSizeBase = CAM_SIZE_BASE;
const camera = new THREE.OrthographicCamera(-camSize, camSize, camSize * 0.56, -camSize * 0.56, 0.1, 200);
camera.position.set(14, 22, 36);
camera.lookAt(14, 0, 22);
camera.layers.enable(0);
camera.layers.enable(1);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3a2a18, 1.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b0, 1.25);
sun.position.set(18, 28, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(perf.shadowSize, perf.shadowSize);
scene.add(sun);
applyTierToRenderer(THREE, renderer, sun, perf);
const fill = new THREE.DirectionalLight(0x88aacc, 0.35);
fill.position.set(-12, 16, -8);
scene.add(fill);
// 仅照亮单位层：夜晚角色/NPC 不再被压成黑影
const entityKey = new THREE.DirectionalLight(0xfff2dd, 0.12);
entityKey.position.set(10, 22, 14);
entityKey.layers.set(1);
scene.add(entityKey);
const entityFill = new THREE.DirectionalLight(0xd0dcff, 0.08);
entityFill.position.set(-14, 12, -6);
entityFill.layers.set(1);
scene.add(entityFill);

const world = new THREE.Group();
scene.add(world);
const entityRoot = new THREE.Group();
scene.add(entityRoot);
const fxRoot = new THREE.Group();
fxRoot.name = 'pixelFx';
scene.add(fxRoot);
const pixelFx = createPixelFxSystem(THREE, fxRoot, { baseUrl: './assets/fx/' });
pixelFx.ensureLoaded?.();
const skillAimFx = createSkillAimPreview(THREE, fxRoot);

let lobbyDiorama = null;
let lobbyActive = false;
let lobbyChapter = 1;
let lobbyPickLab = false;
let lobbyDifficulty = 'normal';
// lookAt 偏右、角色偏左 → 剪影落在左侧可视区，不被右栏挡住
const lobbyCam = { x: -0.4, y: 1.65, z: 4.2, lx: -0.4, ly: 1.12, lz: 0.12 };

/** 王者式技能瞄准：按住拖方向，松手释放；收回死区取消 */
const skillAim = {
  active: false,
  slot: -1,
  shape: 'none',
  range: 3,
  width: 0.9,
  radius: 2,
  aim: 0,
  pointerId: null,
  startX: 0,
  startY: 0,
  dragged: false,
  cancel: false,
  fromKey: false,
};

const meshes = new Map();
const animators = new Map();
const animTrack = new Map(); // id -> { atkTimer, cds0, x, z }
const groundMat = new THREE.MeshStandardMaterial({ color: 0x3f6b45, roughness: 0.9, metalness: 0.05 });
const pathMat = new THREE.MeshStandardMaterial({ color: 0x7a6848, roughness: 0.95 });
const waterMat = createPixelWaterMaterial(THREE);
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6d7270, roughness: 0.85 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.8 });

let builtTerrainKey = '';
let fogPlane = null;
let fogCanvas = null;
let fogCtx = null;
let fogTex = null;
let lastFogSig = '';
let lastDayPhase = '';
let pixelWaterMesh = null;

function terrainHeight(terrain, x, z) {
  return L.Terrain.heightAt(terrain, x, z);
}

function buildHeightfieldMesh(terrain) {
  const W = terrain.W;
  const H = terrain.H;
  if (!terrain.biome) L.Terrain.finalizeTerrainSurface(terrain);
  const verts = new Float32Array((W + 1) * (H + 1) * 3);
  const colors = new Float32Array((W + 1) * (H + 1) * 3);
  const uvs = new Float32Array((W + 1) * (H + 1) * 2);
  const indices = [];
  const TILE = L.Terrain.TILE;
  const biome = terrain.biome;
  for (let z = 0; z <= H; z++) {
    for (let x = 0; x <= W; x++) {
      const vi = (z * (W + 1) + x) * 3;
      const ui = (z * (W + 1) + x) * 2;
      const y = L.Terrain.cornerElev(terrain, x, z);
      verts[vi] = x;
      verts[vi + 1] = y;
      verts[vi + 2] = z;
      uvs[ui] = x / W;
      uvs[ui + 1] = z / H;
      const cx = Math.min(W - 1, Math.max(0, x === W ? W - 1 : x));
      const cz = Math.min(H - 1, Math.max(0, z === H ? H - 1 : z));
      const t = terrain.type[cz * W + cx];
      const b = biome ? biome[cz * W + cx] : 0;
      const n = y / (L.Terrain.HEIGHT_SCALE || 1.55);
      // 轻微顶点染色叠在贴图上，增强坡岸/林下层次
      if (t === TILE.WATER) {
        colors[vi] = 0.62; colors[vi + 1] = 0.78; colors[vi + 2] = 0.95;
      } else if (b === TEX_BIOME.SHORE) {
        colors[vi] = 1.05; colors[vi + 1] = 1.0; colors[vi + 2] = 0.92;
      } else if (b === TEX_BIOME.PATH) {
        colors[vi] = 1.08; colors[vi + 1] = 1.0; colors[vi + 2] = 0.9;
      } else if (b === TEX_BIOME.ROCK) {
        colors[vi] = 0.95; colors[vi + 1] = 0.96; colors[vi + 2] = 0.98;
      } else if (t === TILE.FOREST || b === TEX_BIOME.MOSS) {
        colors[vi] = 0.78; colors[vi + 1] = 0.92; colors[vi + 2] = 0.8;
      } else {
        colors[vi] = 0.92 + n * 0.08;
        colors[vi + 1] = 0.95 + n * 0.05;
        colors[vi + 2] = 0.88 + n * 0.06;
      }
    }
  }
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const a = z * (W + 1) + x;
      const b = a + 1;
      const c = a + (W + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  let mat;
  try {
    mat = createSplatGroundMaterial(THREE, terrain);
  } catch {
    mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
    });
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

function buildCliffMeshes(terrain) {
  const group = new THREE.Group();
  group.name = 'cliffs';
  const cliffs = terrain?.cliffs || [];
  if (!cliffs.length) return group;
  const mat = createCliffMaterial(THREE);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vbase = 0;
  for (const c of cliffs) {
    const top = c.elevTop;
    const base = c.elevBase;
    const h = top - base;
    if (h < 0.4) continue;
    // 四边形条带：沿边 1 格宽
    let x0; let z0; let x1; let z1;
    if (c.axis === 'x') {
      x0 = c.x; z0 = c.z - 0.5;
      x1 = c.x; z1 = c.z + 0.5;
    } else {
      x0 = c.x - 0.5; z0 = c.z;
      x1 = c.x + 0.5; z1 = c.z;
    }
    // 略向外偏，避免与地面 z-fight
    const ox = c.axis === 'x' ? c.facing * 0.04 : 0;
    const oz = c.axis === 'z' ? c.facing * 0.04 : 0;
    const verts = [
      [x0 + ox, base, z0 + oz],
      [x1 + ox, base, z1 + oz],
      [x1 + ox, top, z1 + oz],
      [x0 + ox, top, z0 + oz],
    ];
    for (const v of verts) {
      positions.push(v[0], v[1], v[2]);
      normals.push(c.axis === 'x' ? -c.facing : 0, 0, c.axis === 'z' ? -c.facing : 0);
    }
    uvs.push(0, 0, 1, 0, 1, h, 0, h);
    indices.push(vbase, vbase + 1, vbase + 2, vbase, vbase + 2, vbase + 3);
    vbase += 4;
  }
  if (!positions.length) return group;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

function addInstancedDetails(terrain, root) {
  const detail = terrain?.detail || [];
  const grasses = detail.filter((d) => d.kind === 'grass');
  const pebbles = detail.filter((d) => d.kind === 'pebble');
  const dummy = new THREE.Object3D();
  if (grasses.length) {
    const geo = createGrassBladeGeometry(THREE);
    const mat = new THREE.MeshLambertMaterial({
      color: 0x66bb6a,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, grasses.length);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 2;
    for (let i = 0; i < grasses.length; i++) {
      const g = grasses[i];
      const y = g.y != null ? g.y : terrainHeight(terrain, g.x, g.z);
      dummy.position.set(g.x, y, g.z);
      dummy.rotation.set(0, g.rot || 0, 0);
      const s = g.scale || 1;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    root.add(mesh);
  }
  if (pebbles.length) {
    const geo = createPebbleGeometry(THREE);
    const mat = new THREE.MeshStandardMaterial({ color: 0x90a4ae, roughness: 0.85 });
    const mesh = new THREE.InstancedMesh(geo, mat, pebbles.length);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    for (let i = 0; i < pebbles.length; i++) {
      const p = pebbles[i];
      const y = p.y != null ? p.y : terrainHeight(terrain, p.x, p.z);
      dummy.position.set(p.x, y + 0.04, p.z);
      dummy.rotation.set(0, p.rot || 0, 0);
      const s = p.scale || 1;
      dummy.scale.set(s, s * 0.7, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    root.add(mesh);
  }
}

function buildWorldFromTerrain(terrain, props = []) {
  while (world.children.length) world.remove(world.children[0]);
  fogPlane = null;
  const W = terrain?.W || L.config.W;
  const H = terrain?.H || L.config.H;
  const TILE = L.Terrain.TILE;

  const rim = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 40, H + 40),
    new THREE.MeshStandardMaterial({ color: 0x1a2a1c, roughness: 1 }),
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(W / 2, -0.12, H / 2);
  world.add(rim);

  if (terrain?.elev && terrain.elev.length) {
    world.add(buildHeightfieldMesh(terrain));
  } else {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(W / 2, 0, H / 2);
    ground.receiveShadow = true;
    world.add(ground);
  }

  pixelWaterMesh = null;
  if (terrain?.type?.length) {
    const waterMesh = buildPixelWaterMesh(THREE, terrain, waterMat);
    if (waterMesh) {
      pixelWaterMesh = waterMesh;
      world.add(waterMesh);
    }
  }

  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(1.0 + (i % 4) * 0.3, 14), pathMat);
    p.rotation.x = -Math.PI / 2;
    const px = 6 + (i * 1.6) % 16;
    const pz = 26 + (i % 5) * 0.8;
    p.position.set(px, terrainHeight(terrain, px, pz) + 0.04, pz);
    world.add(p);
  }

  // 悬崖条带（贴陡坡高差）
  world.add(buildCliffMeshes(terrain));

  // 程序化实体装饰：树/石/灌木/岩洞
  const decorList = terrain?.decor?.length
    ? terrain.decor
    : [
      ...(terrain?.trees || []).map((tr, i) => ({
        id: `legacy_tree_${i}`, kind: 'pine', x: tr.x, z: tr.z, y: tr.y, scale: 1, rot: 0,
      })),
      ...(terrain?.rocks || []).map((rk, i) => ({
        id: `legacy_rock_${i}`, kind: 'rock_big', x: rk.x, z: rk.z, y: rk.y, scale: 0.9 + (rk.h || 1) * 0.15, rot: 0,
      })),
    ];
  for (const d of decorList) {
    try {
      const prop = buildVoxelProp(THREE, d.kind || 'pine', { scale: d.scale || 1, rot: d.rot || 0 });
      const y = d.y != null ? d.y : terrainHeight(terrain, d.x, d.z);
      prop.position.set(d.x, y, d.z);
      if (d.rot) prop.rotation.y = d.rot;
      world.add(prop);
    } catch {
      /* skip broken prop */
    }
  }

  // 方案二：岸边装饰脚底翻折倒影（静态一次生成）
  if (terrain?.type?.length && decorList.length) {
    const refl = buildWaterReflections(THREE, terrain, decorList, buildVoxelProp, {
      max: 28,
      waterY: pixelWaterMesh?.userData?.waterY ?? 0.05,
    });
    if (refl.children.length) world.add(refl);
  }

  // Instanced 草丛 / 碎石
  addInstancedDetails(terrain, world);

  for (const p of props) {
    const kitId = p.kitId
      || (p.type === 'building_vis' ? p.kitId : null)
      || (p.type === 'building' ? 'hut' : null)
      || (p.type === 'wall' ? 'wall' : null)
      || (p.type === 'tower' ? 'hu_tower' : null);
    if (kitId || p.type === 'building' || p.type === 'building_vis' || p.type === 'wall' || p.type === 'tower') {
      const id = kitId || 'decor_shed';
      try {
        const b = buildVoxelBuilding(THREE, id, { specs: BUILDING_SPECS });
        b.position.set(p.x, terrainHeight(terrain, p.x, p.z), p.z);
        if (p.rot) b.rotation.y = p.rot;
        b.userData.streamPropId = p.id || null;
        // W0：无 streamWarm 字段（Lab）默认可见；明确 false 则隐藏
        b.visible = p.streamWarm !== false;
        markEntityLayers(b);
        world.add(b);
      } catch {
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 1.6), woodMat);
        b.position.set(p.x, 0.7 + terrainHeight(terrain, p.x, p.z), p.z);
        b.castShadow = true;
        b.userData.streamPropId = p.id || null;
        b.visible = p.streamWarm !== false;
        world.add(b);
      }
    }
  }

  // 战争迷雾平面（未探索黑 / 已探索半透 / 视野内透明）
  fogCanvas = document.createElement('canvas');
  fogCanvas.width = W;
  fogCanvas.height = H;
  fogCtx = fogCanvas.getContext('2d');
  fogTex = new THREE.CanvasTexture(fogCanvas);
  fogTex.magFilter = THREE.NearestFilter;
  fogTex.minFilter = THREE.NearestFilter;
  // PlaneGeometry 绕 X 转平铺后，需 flipY=true 才能让 canvas 行 z=0 对齐世界 z=0
  fogTex.flipY = true;
  fogPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, depthWrite: false, opacity: 1 }),
  );
  fogPlane.rotation.x = -Math.PI / 2;
  fogPlane.position.set(W / 2, 2.8, H / 2);
  fogPlane.renderOrder = 20;
  world.add(fogPlane);
  lastFogSig = '';
}

function ensureWorld(state) {
  const t = state.terrain;
  const key = t
    ? `v${t.v || L.Terrain.TERRAIN_VERSION}|${t.chapter}|${t.seed}|${(state.props || []).map((p) => p.id).join(',')}`
    : 'none';
  if (key === builtTerrainKey && world.children.length) {
    updateStreamPropVisibility(state);
    return;
  }
  builtTerrainKey = key;
  if (t) buildWorldFromTerrain(t, state.props || []);
  else buildWorldFromTerrain({ W: L.config.W, H: L.config.H, type: null, height: null, trees: [], rocks: [] }, state.props || []);
}

/** W0：按逻辑层 streamWarm 开关建筑可见性，避免整图重建 */
function updateStreamPropVisibility(state) {
  if (!world?.children?.length) return;
  const byId = new Map((state.props || []).filter((p) => p.id).map((p) => [p.id, p]));
  if (!byId.size) return;
  for (const ch of world.children) {
    const id = ch.userData?.streamPropId;
    if (!id || !byId.has(id)) continue;
    const p = byId.get(id);
    ch.visible = p.streamWarm !== false;
  }
}

function updateFogOverlay(state) {
  if (!fogCtx || !fogCanvas || !fogTex) return;
  const W = fogCanvas.width, H = fogCanvas.height;
  const fog = state.fog || {};
  // 必须跟单位格子走：夜里在已探索区移动时可见格数量不变，旧签名会卡住洞口
  let posKey = '';
  for (const h of Object.values(state.heroes || {})) {
    if (!h?.joined || !h.alive) continue;
    posKey += `${h.id}:${Math.floor(h.x)},${Math.floor(h.z)};`;
  }
  const sig = `${state.visionR | 0}|${posKey}|${Object.keys(fog).length}`;
  if (sig === lastFogSig) return;
  lastFogSig = sig;
  const img = fogCtx.createImageData(W, H);
  const data = img.data;
  for (let z = 0; z < H; z++) {
    for (let x = 0; x < W; x++) {
      const i = (z * W + x) * 4;
      const v = fog[`${x},${z}`] || 0;
      if (v >= 2) {
        data[i + 3] = 0;
      } else if (v === 1) {
        // 已探索：冷月光雾，别压成死黑
        data[i] = 18; data[i + 1] = 28; data[i + 2] = 48; data[i + 3] = 88;
      } else {
        data[i] = 8; data[i + 1] = 12; data[i + 2] = 22; data[i + 3] = 200;
      }
    }
  }
  fogCtx.putImageData(img, 0, 0);
  fogTex.needsUpdate = true;
}

function markEntityLayers(root) {
  if (!root) return;
  root.traverse((o) => {
    o.layers.enable(0);
    o.layers.enable(1);
  });
}

function syncEntityNightMats(nightAmt) {
  const seen = new Set();
  entityRoot.traverse((o) => {
    const mats = o.isMesh ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      if (!m || !m.userData?.entityLit || seen.has(m)) continue;
      seen.add(m);
      const base = m.userData.baseEmissiveIntensity ?? 0.14;
      // 夜晚抬高自发光，色块仍可辨；白天保持轻量边缘光
      m.emissiveIntensity = base + nightAmt * 0.38;
    }
  });
}

function applyDayNight(state) {
  const lit = L.Terrain.lightingForDay(state.dayTime || 0);
  const phase = lit.phase;
  if (phase !== lastDayPhase || (state.tick || 0) % 8 === 0) {
    lastDayPhase = phase;
    hemi.color.setHex(lit.hemiSky);
    hemi.groundColor.setHex(lit.hemiGround);
    hemi.intensity = lit.hemiIntensity;
    sun.color.setHex(lit.sunColor);
    // 不再额外压暗月光：地形可冷，角色靠 unit 层补光 + 自发光保可读
    sun.intensity = lit.sunIntensity;
    fill.intensity = lit.fillIntensity;
    fill.color.setHex(lit.fillColor || (phase === 'night' ? 0x8a9ad0 : 0x88aacc));
    const boost = lit.entityBoost ?? (phase === 'night' ? 1.0 : 0.12);
    entityKey.intensity = boost;
    entityKey.color.setHex(lit.entityBoostColor || (phase === 'night' ? 0xe8eeff : 0xfff2dd));
    entityFill.intensity = boost * 0.55;
    entityFill.color.setHex(phase === 'night' ? 0xb8c8ff : 0xa8c4e8);
    renderer.setClearColor(lit.clear, 1);
    scene.fog.color.setHex(lit.clear);
    scene.fog.near = lit.fogNear;
    scene.fog.far = lit.fogFar;
    const n = ((state.dayTime || 0) % L.Terrain.DAY_CYCLE) / L.Terrain.DAY_CYCLE;
    const ang = (n - 0.25) * Math.PI * 2;
    const elev = phase === 'night' ? 18 : (8 + lit.factor * 24);
    sun.position.set(Math.cos(ang) * 22, elev, Math.sin(ang) * 16);
    entityKey.position.set(Math.cos(ang) * 16, elev + 4, Math.sin(ang) * 12);
    syncEntityNightMats(phase === 'night' ? 1 : (lit.moon || 0) * 0.55);
  }
  // 水面夜色分层：冷蓝压暗 + 稀疏暖灯点
  const nightAmt = phase === 'night' ? 1 : (lit.moon || 0);
  updatePixelWater(pixelWaterMesh?.material || waterMat, performance.now() * 0.001, {
    night: phase === 'night',
    moon: nightAmt,
  });
}

buildWorldFromTerrain({ W: L.config.W, H: L.config.H, type: null, height: null, trees: [], rocks: [] }, []);

function makeUnitMesh(color, boss = false, specId = null) {
  const id = specId || (boss ? 'boss1' : 'lin');
  const mesh = buildVoxelChibi(THREE, id, {
    specs: CHARACTER_SPECS,
    color,
    boss,
  });
  const spec = CHARACTER_SPECS[id];
  const animClass = mesh.userData.animClass || animClassFromSpec(spec);
  mesh.userData.animator = createAnimator(mesh, animClass);
  markEntityLayers(mesh);
  return mesh;
}

/** 铁匠/商店/村长等交互 NPC → 体素角色规格 id */
function interactiveNpcSpecId(it) {
  if (!it) return null;
  if (it.type === 'forge' || it.id === 'forge' || it.id === 'forge2') return 'forge';
  if (it.type === 'shop' || it.id === 'shop' || it.id === 'shop2') return 'shop';
  if (it.talk === 'mayor' || it.id === 'mayor') return 'mayor';
  if (it.id === 'priest' || it.talk === 'heal') return 'priest';
  if (it.type === 'npc' && CHARACTER_SPECS[it.id]) return it.id;
  return null;
}

function makeNpcInteractiveMesh(specId, fallbackColor) {
  const mesh = makeUnitMesh(fallbackColor, false, specId);
  const ring = mesh.getObjectByName('selectRing');
  if (ring) ring.visible = false;
  const bar = mesh.getObjectByName('hpBar');
  if (bar) bar.visible = false;
  mesh.userData.npcInteractive = true;
  mesh.userData.specId = specId;
  return mesh;
}

function ensureLobbyDiorama() {
  if (lobbyDiorama) return lobbyDiorama;
  lobbyDiorama = createLobbyDiorama(THREE, {
    buildVoxelProp,
    buildHero: (_T, id, opts = {}) => makeUnitMesh(opts.color || 0x4fc3f7, false, id),
  });
  // 角色落在画面左区（lookAt 在更右侧），避开右栏渐变遮挡
  lobbyDiorama.root.position.set(-3.8, 0, 0);
  lobbyDiorama.root.visible = false;
  scene.add(lobbyDiorama.root);
  return lobbyDiorama;
}

function chapterUnlocked(id) {
  return formalChapterUnlocked(id, savedCp);
}

function renderLobbyDifficulty() {
  if (!ui.lobbyDiffBtns) return;
  if (lobbyPickLab) {
    if (ui.lobbyDiff) ui.lobbyDiff.hidden = true;
    return;
  }
  if (ui.lobbyDiff) ui.lobbyDiff.hidden = false;
  const unlocked = metaUnlockedDifficulties(savedCp);
  if (!difficultyUnlocked(lobbyDifficulty, savedCp)) lobbyDifficulty = 'normal';
  ui.lobbyDiffBtns.innerHTML = '';
  for (const d of LOBBY_DIFFICULTIES) {
    const ok = unlocked.includes(d.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lobby-diff-btn'
      + (lobbyDifficulty === d.id ? ' active' : '')
      + (ok ? '' : ' locked');
    btn.innerHTML = `${d.short}<small>${ok ? `火炬 ${d.torch}` : '未解锁'}</small>`;
    btn.title = ok ? d.name : `${d.name}（通关第4章解锁）`;
    btn.addEventListener('click', () => {
      if (!ok) { beep(90, 0.03); return; }
      lobbyDifficulty = d.id;
      renderLobbyChapterList();
      beep(360, 0.025);
    });
    ui.lobbyDiffBtns.appendChild(btn);
  }
}

function renderLobbyChapterList() {
  if (!ui.lobbyChapters) return;
  ui.lobbyChapters.innerHTML = '';
  for (const ch of LOBBY_CHAPTERS) {
    const unlocked = chapterUnlocked(ch.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lobby-ch'
      + (!lobbyPickLab && lobbyChapter === ch.id ? ' active' : '')
      + (unlocked ? '' : ' locked');
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', lobbyChapter === ch.id ? 'true' : 'false');
    const cleared = unlocked && chapterCleared(ch.id, savedCp);
    const inProg = !!savedCp?.campaign?.inProgress
      && savedCp.campaign.inProgress.chapterId === ch.id;
    const hc = chapterHighestClear(ch.id, savedCp);
    const hcLabel = LOBBY_DIFFICULTIES.find((d) => d.id === hc)?.short;
    const tag = !unlocked
      ? '未解锁'
      : cleared
        ? (hcLabel ? `已平定 · ${hcLabel}` : '已平定 · 可刷')
        : (inProg || savedCp?.chapter === ch.id ? '进行中' : (ch.id === 1 ? '可开局' : '已解锁'));
    btn.innerHTML = `<span class="ch-mark">${unlocked ? (cleared ? '◎' : '›') : '🔒'}</span>`
      + `<span class="ch-meta"><span class="ch-camp">${ch.campaign}</span>`
      + `<span class="ch-title">第${ch.id}章 · ${ch.title}</span>`
      + `<span class="ch-tag">${tag}</span></span>`;
    btn.addEventListener('click', () => {
      if (!unlocked) { beep(90, 0.03); return; }
      lobbyPickLab = false;
      selectLobbyChapter(ch.id);
    });
    ui.lobbyChapters.appendChild(btn);
  }
  renderLobbyDifficulty();
  renderLobbyWallet();
  const meta = lobbyPickLab ? LOBBY_LAB : getLobbyChapter(lobbyChapter);
  const diffMeta = LOBBY_DIFFICULTIES.find((d) => d.id === lobbyDifficulty) || LOBBY_DIFFICULTIES[0];
  if (ui.lobbyBlurb) {
    ui.lobbyBlurb.textContent = lobbyPickLab
      ? (meta.blurb || '')
      : `${meta.blurb || ''} · 当前难度：${diffMeta.name}`;
  }
  if (ui.lobbyPlay) {
    const cpCh = savedCp?.chapter;
    const inProg = !!savedCp?.campaign?.inProgress
      && savedCp.campaign.inProgress.chapterId === (lobbyPickLab ? 'lab' : lobbyChapter)
      && (!savedCp.campaign.inProgress.difficulty
        || savedCp.campaign.inProgress.difficulty === lobbyDifficulty);
    const cont = lobbyPickLab
      ? cpCh === 'lab'
      : (inProg || (!chapterCleared(lobbyChapter, savedCp) && cpCh === lobbyChapter
        && (savedCp?.difficulty || 'normal') === lobbyDifficulty));
    const cleared = !lobbyPickLab && chapterCleared(lobbyChapter, savedCp);
    ui.lobbyPlay.textContent = lobbyPickLab
      ? (cont ? '继续训练场' : '进入训练场')
      : cleared
        ? `回访第${lobbyChapter}章 · ${diffMeta.short}`
        : (cont ? `继续第${lobbyChapter}章 · ${diffMeta.short}` : `进入第${lobbyChapter}章 · ${diffMeta.short}`);
  }
  ui.lobbyLab?.classList.toggle('active', lobbyPickLab);
}

function selectLobbyChapter(id) {
  if (!chapterUnlocked(id)) return;
  lobbyChapter = id;
  lobbyPickLab = false;
  const dia = ensureLobbyDiorama();
  const ch = dia.setChapter(id);
  if (ui.lobbySub) {
    const eq = savedCp?.profile?.equippedBadge;
    const bm = eq && L.Ach?.badgeMeta?.(eq);
    ui.lobbySub.textContent = bm
      ? `${ch.campaign} · 第${ch.id}章 · ${ch.title} · ${bm.glyph}${bm.title}`
      : `${ch.campaign} · 第${ch.id}章 · ${ch.title}`;
  }
  renderLobbyChapterList();
  applyLobbyAtmosphere(ch);
}

function selectLobbyLab() {
  lobbyPickLab = true;
  const dia = ensureLobbyDiorama();
  const ch = dia.setLab();
  if (ui.lobbySub) {
    const eq = savedCp?.profile?.equippedBadge;
    const bm = eq && L.Ach?.badgeMeta?.(eq);
    ui.lobbySub.textContent = bm
      ? `${ch.campaign} · ${ch.title} · ${bm.glyph}${bm.title}`
      : `${ch.campaign} · ${ch.title}`;
  }
  renderLobbyChapterList();
  applyLobbyAtmosphere(ch);
}

function applyLobbyAtmosphere(ch) {
  const sky = ch.sky || 0x1a2430;
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(ch.fog || 0x152018, ch.fogNear || 6, ch.fogFar || 22);
  renderer.setClearColor(sky, 1);
  hemi.intensity = 0.12;
  sun.intensity = 0.04;
  fill.intensity = 0.04;
}

function showLobby() {
  lobbyActive = true;
  running = false;
  document.body.classList.add('lobby-mode');
  if (ui.lobby) ui.lobby.hidden = false;
  if (ui.card) ui.card.hidden = true;
  if (ui.continueBtn) ui.continueBtn.hidden = true;
  world.visible = false;
  entityRoot.visible = false;
  fxRoot.visible = false;
  const dia = ensureLobbyDiorama();
  dia.root.visible = true;
  if (savedCp?.chapter === 'lab') selectLobbyLab();
  else {
    const focus = typeof savedCp?.chapter === 'number' ? savedCp.chapter : lobbyChapter || 1;
    selectLobbyChapter(chapterUnlocked(focus) ? focus : 1);
  }
  stick.setPaused?.(true);
  try { getSdk()?.lifecycle?.gameplayStop?.(); } catch {}
  gameplaySignaled = false;
  syncAudioScene(true);
}

function hideLobby() {
  lobbyActive = false;
  document.body.classList.remove('lobby-mode');
  if (ui.lobby) ui.lobby.hidden = true;
  if (lobbyDiorama) lobbyDiorama.root.visible = false;
  world.visible = true;
  entityRoot.visible = true;
  fxRoot.visible = true;
  hemi.intensity = 1.0;
  sun.intensity = 1.25;
  fill.intensity = 0.35;
  scene.fog = new THREE.Fog(0x0d1512, 28, 70);
  scene.background = null;
  renderer.setClearColor(0x0d1512, 1);
  camSize = camSizeBase;
  resize();
  syncAudioScene(true);
}

/** 当前该放哪段 BGM：大厅 / 章节 / 头目战（头目存活时替换章节曲） */
function desiredAudioScene() {
  if (lobbyActive || !running) return 'lobby';
  const ch = state.chapter;
  if (ch === 'lab') return 'ch1';
  const bossAlive = (state.enemies || []).some((e) => e.alive && e.boss);
  if (bossAlive) return 'boss';
  const n = Math.max(1, Math.min(4, Number(ch) || 1));
  return `ch${n}`;
}
let audioSceneTick = 0;
function syncAudioScene(force = false) {
  if (!force) {
    audioSceneTick += 1;
    if (audioSceneTick % 60 !== 0) return;
  }
  audio.scene(desiredAudioScene());
}

function updateLobbyCamera() {
  camera.position.set(lobbyCam.x, lobbyCam.y, lobbyCam.z);
  camera.lookAt(lobbyCam.lx, lobbyCam.ly, lobbyCam.lz);
  // Orthographic games use size; nudge for portrait framing
  if (Math.abs(camSize - 7.2) > 0.05) {
    camSize += (7.2 - camSize) * 0.2;
    resize();
  }
}

function ensureAnimator(id, mesh) {
  let a = animators.get(id);
  if (!a && mesh?.userData?.animator) {
    a = mesh.userData.animator;
    animators.set(id, a);
  }
  return a;
}

function faceMesh(mesh, dx, dz) {
  if (!mesh || (Math.abs(dx) + Math.abs(dz) < 1e-4)) return;
  // 只转模型 facing，避免头顶血条跟着 yaw
  const facing = mesh.getObjectByName('facing') || mesh;
  const target = Math.atan2(dx, dz);
  let cur = facing.rotation.y;
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  facing.rotation.y = cur + d * 0.25;
}

function unitGoalDist(unit) {
  if (!unit || unit.tx == null || unit.tz == null) return 0;
  return Math.hypot(unit.tx - unit.x, unit.tz - unit.z);
}

/** 仅认「明确赶路意图」，忽略软推挤微位移，杜绝原地踏步 */
function unitWantsMove(unit) {
  if (!unit) return false;
  // 过场中默认站桩；仅脚本正在移动该单位时才走路
  if (state.cutscene) {
    if (unit.playerMove && unitGoalDist(unit) > 0.3) return true;
    return false;
  }
  const atkR = (L.config?.attackRange || 1.4) + 0.2;
  const leader = state.heroes?.[state.selected];
  const isMain = !!(leader && unit.id === leader.id);

  // 摇杆/点地：还在追目标点
  if (unit.playerMove && unitGoalDist(unit) > 0.3) return true;

  // 显式点攻：目标在攻击距离外才算走路
  if (unit.explicitTarget && unit.targetId) {
    const t = state.heroes[unit.targetId] || state.enemies?.find((e) => e.id === unit.targetId);
    if (t?.alive && Math.hypot(t.x - unit.x, t.z - unit.z) > atkR) return true;
    return false;
  }

  // 敌人：只有在仇恨圈内追击、且不在近战距离时才走路（避免远距离 focusId 造成原地踏步）
  if (unit.kind === 'enemy') {
    if (unit.dormantUntilOpen) return false;
    if ((unit._stuck || 0) > 6) return false;
    const tid = unit.focusId;
    if (!tid) return false;
    const t = state.heroes[tid]
      || (state.vehicles || []).find((v) => v.id === tid)
      || state.enemies?.find((e) => e.id === tid);
    if (!t) return false;
    const d = Math.hypot(t.x - unit.x, t.z - unit.z);
    const aggro = (unit.aggro || 8) + 2.5;
    if (d > atkR && d <= aggro) {
      if (unit.path && unit.path.length === 0) return false;
      return true;
    }
    return false;
  }

  // 英雄警戒追敌：目标明显在身外才走路（站桩近战不算）；卡住则停步
  if (unit.targetId && !unit.playerMove) {
    if ((unit._stuck || 0) > 6) return false;
    const t = state.heroes[unit.targetId] || state.enemies?.find((e) => e.id === unit.targetId);
    if (t?.alive && Math.hypot(t.x - unit.x, t.z - unit.z) > atkR) {
      // 无有效路径时不要播走路（否则原地踏步）
      if (unit.path && unit.path.length === 0) return false;
      return true;
    }
    if (t?.alive) return false;
  }

  // 守卫姿态：回守卫桩
  if (unit.stance === 'guard' && !unit.targetId) {
    const ox = unit.guardOx;
    const oz = unit.guardOz;
    if (ox != null && oz != null && Math.hypot(ox - unit.x, oz - unit.z) > 0.55) return true;
    return false;
  }

  // 主控自动警戒：只对当前主控用 autoOx（队友勿用过期出生点）
  if (isMain && !unit.playerMove && !unit.targetId) {
    const ox = unit.autoOx;
    const oz = unit.autoOz;
    if (ox != null && oz != null && Math.hypot(ox - unit.x, oz - unit.z) > 0.55) return true;
    return false;
  }

  // 跟随队友：只有当前跟位点仍明显远离才走路（勿用 spawn 的 autoOx/guardOx）
  if (!isMain && unit.stance !== 'guard' && !unit.targetId) {
    if (unitGoalDist(unit) > 0.55) return true;
    return false;
  }

  // 有多段寻路且终点仍远（主控途中）
  if (unit.path && unit.path.length > 1) {
    const p = unit.path[unit.path.length - 1];
    if (p && Math.hypot(p.x - unit.x, p.z - unit.z) > 0.4) return true;
  }

  return false;
}

function syncUnitAnim(id, unit, mesh, dt) {
  if (!mesh || !unit) return;
  const a = ensureAnimator(id, mesh);
  if (!a) return;
  const prev = animTrack.get(id) || { atkTimer: -1, cds0: -1, x: unit.x, z: unit.z, moveHold: 0, fdx: 0, fdz: 1 };
  const dx = unit.x - prev.x;
  const dz = unit.z - prev.z;
  const stepDist = Math.hypot(dx, dz);
  const intent = unitWantsMove(unit);
  // 只用意图驱动走路；软分离造成的微移绝不触发 walk
  let moveHold = prev.moveHold || 0;
  if (intent) moveHold = 0.12;
  else moveHold = Math.max(0, moveHold - dt * 1.8);
  const moving = intent || moveHold > 0;

  let fdx = prev.fdx;
  let fdz = prev.fdz;
  const combatId = unit.targetId || unit.focusId;
  const combatT = combatId
    ? (state.heroes[combatId] || state.enemies?.find((e) => e.id === combatId)
      || (state.vehicles || []).find((v) => v.id === combatId && v.alive))
    : null;
  if (skillAim?.active && unit.id === state.selected) {
    fdx = Math.cos(skillAim.aim);
    fdz = Math.sin(skillAim.aim);
  } else if (intent && stepDist > 0.008) { fdx = dx; fdz = dz; }
  else if (unit.tx != null && unit.tz != null && unitGoalDist(unit) > 0.15) {
    fdx = unit.tx - unit.x;
    fdz = unit.tz - unit.z;
  } else if (combatT?.alive || (combatT && combatT.kind === 'vehicle')) {
    // 站桩攻击/仇恨目标优先于默认 facing:0，避免背对目标挥砍
    fdx = combatT.x - unit.x;
    fdz = combatT.z - unit.z;
  } else if (Number.isFinite(unit.facing)) {
    fdx = Math.cos(unit.facing);
    fdz = Math.sin(unit.facing);
  }
  if (moving || skillAim?.active || Math.hypot(fdx, fdz) > 0.05) faceMesh(mesh, fdx, fdz);

  const atkNow = unit.atkTimer || 0;
  if (atkNow > prev.atkTimer && prev.atkTimer >= 0) {
    const seed = (state.tick || 0) + (id.charCodeAt?.(0) || 0) * 17;
    a.playAttack(seed);
  }
  const cds0 = unit.cds?.[0] || 0;
  if (cds0 > prev.cds0 && prev.cds0 >= 0) a.playCast();

  const walkSpd = moving ? Math.max(1.05, Math.min(1.55, (stepDist / Math.max(dt, 1e-3)) * 0.55 + 1.1)) : 1;
  a.setLocomotion(moving, walkSpd);
  a.update(dt);
  animTrack.set(id, { atkTimer: atkNow, cds0, x: unit.x, z: unit.z, moveHold, fdx, fdz });
}

function makeBoatMesh() {
  const g = new THREE.Group();
  g.userData.isVehicle = true;
  g.userData.vehicleType = 'boat';
  // facing 只负责 yaw；bob 负责水面起伏/侧倾，血条挂在根上不跟着晃
  const facing = new THREE.Group();
  facing.name = 'facing';
  const bob = new THREE.Group();
  bob.name = 'bob';
  // 船头朝 +Z，与单位 faceMesh(atan2(dx,dz)) 约定一致
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x8d6238, roughness: 0.55, metalness: 0.1, emissive: 0x6d4c2f, emissiveIntensity: 0.18, flatShading: true,
  });
  hullMat.userData.entityLit = true;
  hullMat.userData.baseEmissiveIntensity = 0.18;
  const prowMat = new THREE.MeshStandardMaterial({
    color: 0xb08960, roughness: 0.5, metalness: 0.08, emissive: 0x8d6e4f, emissiveIntensity: 0.16, flatShading: true,
  });
  prowMat.userData.entityLit = true;
  prowMat.userData.baseEmissiveIntensity = 0.16;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.28, 1.6), hullMat);
  hull.position.y = 0.18;
  hull.castShadow = true;
  hull.name = 'body';
  const prow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 4), prowMat);
  prow.rotation.x = -Math.PI / 2;
  prow.position.set(0, 0.2, 0.85);
  prow.castShadow = true;
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.05, 0.7, 5),
    new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.8 }),
  );
  mast.position.set(0, 0.55, -0.1);
  bob.add(hull, prow, mast);
  facing.add(bob);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.9, 24),
    new THREE.MeshBasicMaterial({ color: 0x7ec8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.0 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.name = 'selectRing';
  const bar = new THREE.Group();
  bar.name = 'hpBar';
  bar.position.y = 1.1;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.12), new THREE.MeshBasicMaterial({ color: 0x1a120c }));
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.08), new THREE.MeshBasicMaterial({ color: 0x3d8f5a }));
  fill.name = 'hpFill';
  fill.position.z = 0.01;
  bar.add(bg, fill);
  g.add(facing, ring, bar);
  return g;
}

/** 载具转向 + 移动轻摆（船在水面更明显） */
function syncVehicleVisual(id, v, mesh, dt, terrain) {
  if (!mesh || !v) return;
  const prev = animTrack.get(id) || { x: v.x, z: v.z, fdx: 0, fdz: 1, bobT: 0, moving: false };
  const dx = v.x - prev.x;
  const dz = v.z - prev.z;
  const stepDist = Math.hypot(dx, dz);
  const stepped = stepDist > Math.max(0.01, dt * 0.4);
  const goal = (v.tx != null && v.tz != null) ? Math.hypot(v.tx - v.x, v.tz - v.z) : 0;
  const intent = !!(v.playerMove && goal > 0.25) || goal > 0.35;
  const moving = stepped || intent;

  let fdx = prev.fdx;
  let fdz = prev.fdz;
  if (stepped) { fdx = dx; fdz = dz; }
  else if (goal > 0.08) { fdx = v.tx - v.x; fdz = v.tz - v.z; }
  if (moving || Math.hypot(fdx, fdz) > 0.05) faceMesh(mesh, fdx, fdz);

  const onWater = L.Terrain.tileAt(terrain, v.x, v.z) === L.Terrain.TILE.WATER;
  const isBoat = (v.vehicleType || mesh.userData?.vehicleType) === 'boat';
  const bob = mesh.getObjectByName('bob') || mesh.getObjectByName('facing');
  const bobT = (prev.bobT || 0) + dt * (moving ? (onWater ? 3.2 : 2.2) : (onWater ? 1.6 : 0.9));
  const speedFactor = moving ? Math.min(1.4, 0.7 + stepDist / Math.max(dt, 1e-3) * 0.35) : 0.35;
  if (bob) {
    if (isBoat) {
      // 船：纵摇 + 横摇 + 轻微起伏
      const pitch = Math.sin(bobT) * (onWater ? 0.07 : 0.03) * speedFactor;
      const roll = Math.sin(bobT * 0.85 + 1.1) * (onWater ? 0.09 : 0.035) * speedFactor;
      const heave = Math.sin(bobT * 1.3) * (onWater ? 0.045 : 0.012) * (moving ? 1.15 : 0.7);
      bob.rotation.x = pitch;
      bob.rotation.z = roll;
      bob.position.y = heave;
    } else {
      // 其他载具：轻微颠簸
      bob.rotation.x = Math.sin(bobT) * 0.03 * speedFactor;
      bob.rotation.z = Math.sin(bobT * 1.1) * 0.025 * speedFactor;
      bob.position.y = Math.sin(bobT * 2) * 0.015 * speedFactor;
    }
  }

  const hy = terrainHeight(terrain, v.x, v.z);
  const waterLift = isBoat && onWater ? 0.06 : 0;
  mesh.position.set(v.x, hy + waterLift, v.z);
  animTrack.set(id, { x: v.x, z: v.z, fdx, fdz, bobT, moving });
}

function makeMarker(color) {
  const mat = new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.45, roughness: 0.45, flatShading: true,
  });
  mat.userData.entityLit = true;
  mat.userData.baseEmissiveIntensity = 0.45;
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), mat);
  m.position.y = 0.5;
  return m;
}

function _woodMat(hex, rough = 0.72) {
  const m = new THREE.MeshStandardMaterial({
    color: hex, roughness: rough, metalness: 0.08, emissive: hex, emissiveIntensity: 0.14, flatShading: true,
  });
  m.userData.entityLit = true;
  m.userData.baseEmissiveIntensity = 0.14;
  return m;
}

/** 镇北木门：双柱 + 横梁 + 双扇门，横跨东西向 */
function makeTownGateMesh() {
  const root = new THREE.Group();
  root.name = 'townGate';
  const post = _woodMat(0x6b4a2e);
  const beam = _woodMat(0x8a6238);
  const door = _woodMat(0x5a3c22);
  const trim = _woodMat(0xc9a45c, 0.55);
  const mkBox = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };
  mkBox(0.55, 2.6, 0.55, post, -2.1, 1.3, 0);
  mkBox(0.55, 2.6, 0.55, post, 2.1, 1.3, 0);
  mkBox(0.4, 0.45, 0.4, trim, -2.1, 2.75, 0);
  mkBox(0.4, 0.45, 0.4, trim, 2.1, 2.75, 0);
  mkBox(4.6, 0.4, 0.5, beam, 0, 2.55, 0);
  mkBox(1.85, 2.05, 0.22, door, -0.95, 1.05, 0.06);
  mkBox(1.85, 2.05, 0.22, door, 0.95, 1.05, 0.06);
  mkBox(0.12, 1.6, 0.12, trim, -0.15, 1.1, 0.2);
  mkBox(0.12, 1.6, 0.12, trim, 0.15, 1.1, 0.2);
  // 顶上旗帜感小块，远处更易认
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.7, 0.35),
    new THREE.MeshStandardMaterial({ color: 0xc62828, emissive: 0x8b0000, emissiveIntensity: 0.35 }),
  );
  flag.position.set(0, 3.15, 0);
  root.add(flag);
  return root;
}

function makeRockfallMesh() {
  const root = new THREE.Group();
  root.name = 'rockfall';
  const mat = new THREE.MeshStandardMaterial({ color: 0x6a6e68, roughness: 0.92, metalness: 0.05 });
  const spots = [
    [0, 0.55, 0, 1.4, 1.1, 1.2],
    [-1.1, 0.4, 0.3, 1.0, 0.8, 0.9],
    [1.2, 0.45, -0.2, 1.1, 0.9, 1.0],
    [-0.4, 1.05, -0.5, 0.8, 0.7, 0.8],
    [0.6, 1.0, 0.4, 0.75, 0.65, 0.7],
  ];
  for (const [x, y, z, w, h, d] of spots) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = (x + z) * 0.4;
    m.castShadow = true;
    root.add(m);
  }
  return root;
}

function makeCrateMesh() {
  const root = new THREE.Group();
  const wood = _woodMat(0x8d6e45);
  const band = _woodMat(0x3e3a32, 0.7);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.7, 0.85), wood);
  box.position.y = 0.35;
  box.castShadow = true;
  root.add(box);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), band);
  strap.position.y = 0.35;
  root.add(strap);
  return root;
}

function syncEntities(dt = 1 / 60) {
  const alive = new Set();
  const terrain = state.terrain;
  const add = (id, x, z, color, boss = false, selected = false, hp = 1, downed = false, specId = null) => {
    alive.add(id);
    let mesh = meshes.get(id);
    if (!mesh) {
      mesh = makeUnitMesh(color, boss, specId || id);
      meshes.set(id, mesh);
      ensureAnimator(id, mesh);
      markEntityLayers(mesh);
      entityRoot.add(mesh);
    }
    const hy = terrainHeight(terrain, x, z);
    mesh.position.set(x, downed ? hy - 0.25 : hy, z);
    const facing = mesh.getObjectByName('facing');
    const tip = facing || mesh;
    if (downed) tip.rotation.z = 1.2;
    else if (Math.abs(tip.rotation.z) > 0.01) tip.rotation.z *= 0.7;
    mesh.rotation.z = 0;
    mesh.rotation.y = 0;
    const ring = mesh.getObjectByName('selectRing');
    if (ring) {
      ring.material.opacity = selected ? 0.95 : 0;
      ring.material.color.set(selected ? 0xf0c36a : 0xffffff);
    }
    const ratio = Math.max(0, Math.min(1, hp));
    const fill = mesh.getObjectByName('hpFill');
    if (fill) {
      fill.scale.x = Math.max(0.04, ratio);
      fill.position.x = (ratio - 1) * 0.45;
      fill.material.color.set(downed ? 0x888888 : ratio < 0.35 ? 0xc62828 : 0x3d8f5a);
    }
    const bar = mesh.getObjectByName('hpBar');
    if (bar) bar.quaternion.copy(camera.quaternion);
  };

  for (const h of Object.values(state.heroes)) {
    if (!h.joined) continue;
    if (!h.alive && !h.downed) continue;
    if (h.vehicleId) {
      // 船上乘客：缩小贴在船旁，不单独占选中环
      add(h.id, h.x, h.z, h.color || 0x4fc3f7, false, false, h.maxHp ? h.hp / h.maxHp : 1, false, h.id);
      const mesh = meshes.get(h.id);
      if (mesh) mesh.scale.setScalar(0.72);
      continue;
    }
    const mesh = meshes.get(h.id);
    if (mesh) mesh.scale.setScalar(1);
    add(h.id, h.x, h.z, h.downed ? 0x607d8b : (h.color || 0x4fc3f7), false, state.selected === h.id && h.alive, h.maxHp ? h.hp / h.maxHp : 1, !!h.downed, h.id);
    if (!h.downed) syncUnitAnim(h.id, h, meshes.get(h.id), dt);
  }
  for (const v of state.vehicles || []) {
    if (!v.alive) continue;
    alive.add(v.id);
    let mesh = meshes.get(v.id);
    if (!mesh) {
      mesh = makeBoatMesh();
      markEntityLayers(mesh);
      meshes.set(v.id, mesh);
      entityRoot.add(mesh);
    }
    // 旧船模无 facing/bob 时补一层，避免热更前缓存不转向
    if (!mesh.getObjectByName('facing')) {
      const wrap = new THREE.Group();
      wrap.name = 'facing';
      const bob = new THREE.Group();
      bob.name = 'bob';
      const keep = [];
      for (const ch of [...mesh.children]) {
        if (ch.name === 'hpBar' || ch.name === 'selectRing') continue;
        keep.push(ch);
      }
      for (const ch of keep) {
        mesh.remove(ch);
        bob.add(ch);
      }
      wrap.add(bob);
      mesh.add(wrap);
      // 旧船体沿 +X，整体转 -90° 对齐 +Z 前进方向
      bob.rotation.y = -Math.PI / 2;
    }
    syncVehicleVisual(v.id, v, mesh, dt, terrain);
    const ring = mesh.getObjectByName('selectRing');
    const selected = state.selected === v.id || state.heroes[state.selected]?.vehicleId === v.id;
    if (ring) ring.material.opacity = selected ? 0.95 : 0.15;
    const ratio = Math.max(0, Math.min(1, v.maxHp ? v.hp / v.maxHp : 1));
    const fill = mesh.getObjectByName('hpFill');
    if (fill) {
      fill.scale.x = Math.max(0.04, ratio);
      fill.position.x = (ratio - 1) * 0.45;
      fill.material.color.set(ratio < 0.35 ? 0xc62828 : 0x3d8f5a);
    }
    const bar = mesh.getObjectByName('hpBar');
    if (bar) bar.quaternion.copy(camera.quaternion);
  }
  for (const e of state.enemies) {
    if (!e.alive) continue;
    // 未解锁区休眠怪不显示，避免「村外怪进村」观感
    if (e.dormantUntilOpen) continue;
    const locked = state.heroes[state.selected]?.targetId === e.id;
    add(e.id, e.x, e.z, e.phase >= 3 ? 0xff6f00 : e.phase === 2 ? 0xe65100 : (e.boss ? 0xb71c1c : 0x8d6e63), !!e.boss, locked || e.focusId === state.selected, e.maxHp ? e.hp / e.maxHp : 1, false, enemySpecId(e));
    const mesh = meshes.get(e.id);
    const ring = mesh?.getObjectByName('selectRing');
    if (ring && locked) ring.material.color.set(0xff5252);
    syncUnitAnim(e.id, e, mesh, dt);
  }
  for (const it of state.interactives) {
    const id = 'i:' + it.id;
    if (it.type === 'chest' && it.opened) continue;
    // 修好的哨塔在第一章仍显示，方便再次选择进第二章
    if (it.type === 'tower' && it.repaired && state.chapter !== 'lab' && state.chapter !== 1) continue;
    if (it.type === 'gate' && state.flags?.gateOpen) continue;
    if (it.type === 'rockfall' && state.flags?.rockCleared) continue;
    if (it.type === 'beacon' && state.flags?.fogCleared) continue;
    if (it.type === 'winch' && state.flags?.bridgeFixed) continue;
    if (it.type === 'seal' && state.flags?.sealOpen) continue;
    if (it.type === 'elevator' && state.flags?.elevatorOpen) continue;
    if (it.type === 'pump' && state.flags?.floodDrained) continue;
    if (it.type === 'cage' && state.flags?.cageOpen) continue;
    if (it.type === 'lever' && state.flags?.moatOpen) continue;
    if (it.type === 'blood_door' && state.flags?.sanctumOpen) continue;
    if (it.type === 'mark' && ((it.wing === 'left' && state.flags?.leftMark) || (it.wing === 'right' && state.flags?.rightMark))) continue;
    if (it.type === 'pillar' && (it.broken || state.flags?.pillarBroken)) continue;
    if (it.type === 'crate' && it.id === 'explosives' && state.flags?.gotExplosives) continue;
    if (it.type === 'crate' && it.ember && state.flags?.gotEmber) continue;
    // 种族枢纽由 props 建筑出视觉，interactive 只负责开面板
    if (it.type === 'race_hub') continue;
    if (it.type === 'side_cache' && it.opened) continue;
    alive.add(id);
    let mesh = meshes.get(id);
    if (!mesh) {
      const npcSpec = interactiveNpcSpecId(it);
      if (npcSpec) {
        const color = npcSpec === 'forge' ? 0xff7043 : npcSpec === 'shop' ? 0x4db6ac : npcSpec === 'mayor' ? 0x6d4c41 : 0x81c784;
        mesh = makeNpcInteractiveMesh(npcSpec, color);
      } else if (it.type === 'chest') {
        mesh = buildChest(THREE, { scale: 1.05 });
        mesh.userData.worldKind = 'chest';
      } else if (it.type === 'gate') {
        mesh = makeTownGateMesh();
        mesh.userData.worldKind = 'gate';
      } else if (it.type === 'rockfall') {
        mesh = makeRockfallMesh();
        mesh.userData.worldKind = 'rockfall';
      } else if (it.type === 'crate') {
        mesh = makeCrateMesh();
        mesh.userData.worldKind = 'crate';
      } else if (it.type === 'heal_spring') {
        mesh = buildVoxelProp(THREE, 'heal_spring', { scale: 1.05 });
        mesh.userData.worldKind = 'heal_spring';
      } else {
        const color = it.type === 'npc' ? 0x81c784
          : it.type === 'forge' ? 0xff7043
          : it.type === 'shop' ? 0x4db6ac
          : it.type === 'portal' ? 0x7e57c2
          : it.type === 'dock' ? 0x8d6e63
          : it.type === 'beacon' ? 0xff9800
          : it.type === 'winch' ? 0xb0bec5
          : it.type === 'seal' ? 0xab47bc
          : it.type === 'elevator' ? 0x90a4ae
          : it.type === 'pump' ? 0x4fc3f7
          : it.type === 'cage' ? 0xffb74d
          : it.type === 'lever' ? 0x4dd0e1
          : it.type === 'mark' ? 0xef5350
          : it.type === 'blood_door' ? 0xc62828
          : it.type === 'pillar' ? 0x8d6e63
          : it.type === 'side_cache' ? 0x64d2dc
          : 0x90a4ae;
        mesh = makeMarker(color);
      }
      markEntityLayers(mesh);
      meshes.set(id, mesh);
      entityRoot.add(mesh);
    }
    const hy = terrainHeight(terrain, it.x, it.z);
    if (mesh.userData?.npcInteractive || mesh.userData?.specId === 'priest') {
      mesh.position.set(it.x, hy, it.z);
      const pa = ensureAnimator(id, mesh);
      if (pa) { pa.setLocomotion(false); pa.update(dt); }
    } else if (mesh.userData?.worldKind === 'chest' || mesh.userData?.itemVisual === 'chest') {
      mesh.position.set(it.x, hy, it.z);
      mesh.rotation.y = (it.x * 0.7 + it.z * 0.3) % (Math.PI * 2);
      // 未开金箱持续晃动，吸引注意
      const bob = mesh.getObjectByName('chestBob') || mesh;
      const t = performance.now() / 1000;
      const ph = it.x * 1.7 + it.z * 0.9;
      bob.rotation.z = Math.sin(t * 7.5 + ph) * 0.11;
      bob.rotation.x = Math.sin(t * 5.8 + ph * 1.3) * 0.07;
      bob.position.y = Math.abs(Math.sin(t * 4.2 + ph)) * 0.04;
      const glow = mesh.getObjectByName('chestGlow');
      if (glow?.material) {
        glow.material.emissiveIntensity = 0.55 + Math.sin(t * 5 + ph) * 0.3;
      }
    } else if (mesh.userData?.worldKind === 'gate' || mesh.userData?.worldKind === 'rockfall' || mesh.userData?.worldKind === 'crate') {
      mesh.position.set(it.x, hy, it.z);
      // 门横跨东西向（挡 +Z 通道）
      if (mesh.userData.worldKind === 'gate') mesh.rotation.y = 0;
    } else if (mesh.userData?.worldKind === 'heal_spring') {
      mesh.position.set(it.x, hy, it.z);
      const left = L.springReadyIn?.(state, it.id) ?? 0;
      const cooling = left > 0;
      const water = mesh.getObjectByName('springWater');
      const col = mesh.getObjectByName('springColumn');
      if (water?.material) {
        water.material.emissiveIntensity = cooling ? 0.12 : 0.55 + Math.sin(performance.now() / 500 + it.x) * 0.15;
        water.material.color?.setHex?.(cooling ? 0x546e7a : 0x4fc3f7);
      }
      if (col?.material) {
        col.material.emissiveIntensity = cooling ? 0.08 : 0.7;
        col.material.opacity = cooling ? 0.25 : 0.72;
        const bob = cooling ? 0 : Math.sin(performance.now() / 420 + it.z) * 0.04;
        col.position.y = 0.48 + bob;
      }
    } else {
      mesh.position.set(it.x, hy + 0.5 + Math.sin(performance.now() / 400 + it.x) * 0.08, it.z);
      mesh.rotation.y += 0.02;
    }
  }
  for (const p of state.pickups) {
    if (p.taken) continue;
    const id = 'p:' + p.id;
    alive.add(id);
    let mesh = meshes.get(id);
    if (!mesh) {
      const built = buildWorldItem(THREE, p.item || p.itemId, { scale: 1 });
      mesh = built.root;
      mesh.userData.worldKind = 'pickup';
      mesh.userData.unique = built.unique;
      mesh.userData.glowColor = built.glowColor;
      if (built.unique) attachItemGlow(THREE, mesh, built.glowColor);
      markEntityLayers(mesh);
      meshes.set(id, mesh);
      entityRoot.add(mesh);
    }
    const hy = terrainHeight(terrain, p.x, p.z);
    const unique = !!mesh.userData.unique;
    if (unique) {
      const t = performance.now() / 1000;
      const bob = Math.sin(t * 2.2 + (p.x + p.z) * 0.8) * 0.12;
      mesh.position.set(p.x, hy + 0.35 + bob, p.z);
      mesh.rotation.y += dt * 1.1;
      const glow = mesh.userData.glowLight;
      if (glow) glow.intensity = 0.4 + Math.sin(t * 3.5 + p.x) * 0.18;
      const halo = mesh.userData.halo;
      if (halo?.material) halo.material.opacity = 0.1 + Math.sin(t * 3.5 + p.x) * 0.05;
    } else {
      // 兜底金宝箱：贴地并晃动
      mesh.position.set(p.x, hy, p.z);
      mesh.rotation.y = (p.x * 1.1 + p.z) % (Math.PI * 2);
      const bob = mesh.getObjectByName('chestBob') || mesh;
      const t = performance.now() / 1000;
      const ph = p.x * 1.3 + p.z;
      bob.rotation.z = Math.sin(t * 7.5 + ph) * 0.1;
      bob.rotation.x = Math.sin(t * 5.8 + ph) * 0.06;
      bob.position.y = Math.abs(Math.sin(t * 4.2 + ph)) * 0.035;
    }
  }

  for (const [id, mesh] of meshes) {
    if (!alive.has(id)) {
      entityRoot.remove(mesh);
      meshes.delete(id);
      animators.delete(id);
      animTrack.delete(id);
    }
  }
}

const questBeacon = new THREE.Group();
const beaconCone = new THREE.Mesh(
  new THREE.ConeGeometry(0.32, 0.75, 6),
  new THREE.MeshStandardMaterial({ color: 0xf0c36a, emissive: 0xf0c36a, emissiveIntensity: 0.75 }),
);
beaconCone.position.y = 2.35;
const beaconRing = new THREE.Mesh(
  new THREE.RingGeometry(0.55, 0.85, 32),
  new THREE.MeshBasicMaterial({ color: 0xf0c36a, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }),
);
beaconRing.rotation.x = -Math.PI / 2;
beaconRing.position.y = 0.1;
const beaconPulse = new THREE.Mesh(
  new THREE.RingGeometry(0.9, 1.35, 40),
  new THREE.MeshBasicMaterial({ color: 0xffe082, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false }),
);
beaconPulse.rotation.x = -Math.PI / 2;
beaconPulse.position.y = 0.06;
const beaconGlow = new THREE.Mesh(
  new THREE.CircleGeometry(1.05, 40),
  new THREE.MeshBasicMaterial({ color: 0xf0c36a, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
);
beaconGlow.rotation.x = -Math.PI / 2;
beaconGlow.position.y = 0.04;
questBeacon.add(beaconCone, beaconRing, beaconPulse, beaconGlow);
questBeacon.visible = false;
scene.add(questBeacon);

// 演出说话人脚下白圈（旁白不显示）
const speakerRing = new THREE.Mesh(
  new THREE.RingGeometry(0.55, 0.78, 48),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
);
speakerRing.rotation.x = -Math.PI / 2;
speakerRing.visible = false;
scene.add(speakerRing);
const speakerRingGlow = new THREE.Mesh(
  new THREE.RingGeometry(0.42, 0.55, 48),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
);
speakerRing.add(speakerRingGlow);

const floaters = [];
let seenEvent = 0;
/** 新开局 / setup 后 serial 从 0 重计时重置，避免特效与飘字被永久跳过 */
function syncEventCursor() {
  const serial = state?.serial | 0;
  if (serial < seenEvent) seenEvent = Math.max(0, serial - 1);
}
function spawnFloater(x, z, text, color) {
  const el = document.createElement('div');
  el.className = 'floater';
  el.textContent = text;
  el.style.color = color;
  document.body.appendChild(el);
  floaters.push({ el, x, z, y: 1.8, born: performance.now() });
}
function pumpEvents() {
  syncEventCursor();
  for (const ev of state.events || []) {
    const eid = Number(ev.id);
    if (!Number.isFinite(eid) || eid <= seenEvent) continue;
    seenEvent = eid;
    const ey = terrainHeight(state.terrain, ev.x, ev.z);
    if (ev.kind === 'hit') {
      // 真的打出伤害才算"打过架"，避免引导卡在"附近没有怪"的死等
      guideSignal('attacked', ev);
      const crit = !!ev.crit;
      spawnFloater(
        ev.x,
        ev.z,
        crit ? `暴击-${ev.dmg || ''}` : `-${ev.dmg || ''}`,
        crit ? '#ffe082' : (ev.school === 'magic' ? '#b39ddb' : ev.school === 'pierce' ? '#ffe082' : '#ff8a80'),
      );
      playCue(ev.school === 'magic' ? 'magic' : 'hit');
      // 普通命中不播片：只保留飘字；暴击才出像素命中特效
      if (crit) pixelFx.playEvent('hit', ev.x, ey, ev.z, ev);
    }
    if (ev.kind === 'revive') {
      spawnFloater(ev.x, ev.z, '救起', '#b9f6ca');
      playCue('revive');
      pixelFx.playEvent('revive', ev.x, ey, ev.z, ev);
    }
    if (ev.kind === 'heal') {
      spawnFloater(ev.x, ev.z, '治疗', '#b9f6ca');
      pixelFx.playEvent('heal', ev.x, ey, ev.z, ev);
    }
    if (ev.kind === 'kill') {
      spawnFloater(ev.x, ev.z, ev.boss ? '击破' : '击杀', '#ffe082');
      playCue(ev.boss ? 'boss' : 'kill');
      // 击杀不再播像素爆破特效（保留飘字与音效）
    }
    if (ev.kind === 'phase') {
      spawnFloater(ev.x, ev.z, `阶段${ev.phase}`, '#ffab91');
      playCue('phase');
      pixelFx.playEvent('phase', ev.x, ey, ev.z, ev);
    }
    if (ev.kind === 'skill') {
      playCue('skill');
      pixelFx.playEvent('skill', ev.x, ey, ev.z, ev);
    }
    if (ev.kind === 'fx') {
      // explicit vfx tags (fallback); skill event already carries shape-aware FX
      pixelFx.playEvent('fx', ev.x, ey, ev.z, ev);
    }
    if (ev.kind === 'loot' || ev.kind === 'chest') {
      guideSignal('loot', ev);
      playCue(ev.affix ? 'phase' : 'ui', ev.affix ? 660 : 400, 0.05);
      pixelFx.playEvent('loot', ev.x, ey, ev.z, ev);
      if (ev.kind === 'chest' && ev.lootText) {
        spawnFloater(ev.x, ev.z, `获得 ${ev.lootText}`, '#ffe082');
        showDenyToast(`宝箱开启：${ev.lootText}`);
      } else if (ev.kind === 'loot' && ev.item) {
        const nm = L.ITEMS?.[ev.item]?.name || ev.item;
        spawnFloater(ev.x, ev.z, `获得 ${nm}`, '#ffe082');
      }
    }
    if (ev.kind === 'contract') {
      playCue(ev.phase === 'done' ? 'revive' : 'ui', ev.phase === 'done' ? 520 : 360, 0.05);
      if (ev.phase === 'done') spawnFloater(ev.x, ev.z, '契约完成', '#88c0a8');
    }
    if (ev.kind === 'challenge') {
      playCue('boss', 280, 0.08);
      spawnFloater(ev.x, ev.z, ev.phase === 'kill' ? '挑战击破' : '挑战开启', '#ffab91');
      // 挑战击破同样不播击杀爆破；开启时仍用阶段特效
      if (ev.phase !== 'kill') pixelFx.playEvent('phase', ev.x, ey, ev.z, ev);
    }
    if (ev.kind === 'achievement') {
      playCue('revive', 640, 0.07);
      showAchToast(ev.title || '功绩解锁');
    }
  }
}
function updateFloaters(now) {
  for (const f of floaters) {
    const age = now - f.born;
    const v = new THREE.Vector3(f.x, f.y + age * 0.0012, f.z).project(camera);
    f.el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
    f.el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
    f.el.style.opacity = String(Math.max(0, 1 - age / 800));
    if (age > 800) { f.el.remove(); f.dead = true; }
  }
  for (let i = floaters.length - 1; i >= 0; i--) if (floaters[i].dead) floaters.splice(i, 1);
}
function updateQuestBeacon(now) {
  const m = state.quest?.marker;
  if (!m || !running || state.result || lobbyActive) { questBeacon.visible = false; return; }
  questBeacon.visible = true;
  questBeacon.position.set(m.x, terrainHeight(state.terrain, m.x, m.z), m.z);
  const breath = 0.5 + 0.5 * Math.sin(now / 420);
  beaconCone.position.y = 2.25 + breath * 0.28;
  beaconCone.rotation.y += 0.045;
  const pulseScale = 0.85 + breath * 0.55;
  beaconPulse.scale.set(pulseScale, pulseScale, pulseScale);
  beaconPulse.material.opacity = 0.2 + breath * 0.4;
  beaconRing.scale.set(0.95 + breath * 0.12, 0.95 + breath * 0.12, 1);
  beaconRing.material.opacity = 0.55 + breath * 0.35;
  beaconGlow.material.opacity = 0.1 + breath * 0.16;
}

function followCam() {
  const pose = state.cutscene ? L.Cut.cameraPose(state) : null;
  if (pose) {
    const tx = pose.x, ty = pose.y, tz = pose.z;
    camera.position.x += (tx - camera.position.x) * 0.14;
    camera.position.z += (tz - camera.position.z) * 0.14;
    camera.position.y += (ty - camera.position.y) * 0.14;
    camera.lookAt(pose.lookX, pose.lookY || 0.2, pose.lookZ);
    if (pose.zoom && Math.abs(camSize - pose.zoom) > 0.05) {
      camSize += (pose.zoom - camSize) * 0.12;
      resize();
    }
    return;
  }
  const hero = state.heroes[state.selected] || Object.values(state.heroes).find((x) => x.joined && x.alive);
  // 战斗态自动微推近：有锁定目标时把镜头拉近一档，看不清怪的问题在这里解决
  const engaged = !!(hero && (hero.targetId || state.heroes[state.selected]?.explicitTarget));
  const wantSize = engaged ? (camSizeBase - CAM_ZOOM_DELTA) : camSizeBase;
  if (Math.abs(camSize - wantSize) > 0.04) {
    camSize += (wantSize - camSize) * 0.08;
    resize();
  }
  const boat = (state.vehicles || []).find((v) => v.alive && (v.id === state.selected || state.heroes[state.selected]?.vehicleId === v.id));
  const h = boat || state.heroes[state.selected] || Object.values(state.heroes).find((x) => x.joined && x.alive);
  if (!h) return;
  const hy = terrainHeight(state.terrain, h.x, h.z);
  // 正南斜俯视：相机与角色同 X，避免偏航导致摇杆左右变成斜走
  const tx = h.x, ty = 22 + hy * 0.35, tz = h.z + 16;
  camera.position.x += (tx - camera.position.x) * 0.1;
  camera.position.z += (tz - camera.position.z) * 0.1;
  camera.position.y = ty;
  camera.lookAt(h.x, hy + 0.2, h.z);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  const aspect = w / Math.max(1, h);
  // 窄横屏（手机 16:9 以下）拉远一点防切边；超宽屏（带鱼屏）收一点防角色过小
  let base = CAM_SIZE_BASE;
  if (aspect < (CAM_CFG.narrowAspect ?? 1.55)) base += (CAM_CFG.sizeNarrowBonus ?? 0);
  if (aspect > (CAM_CFG.wideAspect ?? 2.4)) base += (CAM_CFG.sizeWideAdjust ?? 0);
  camSizeBase = base;
  camera.left = -camSize * aspect;
  camera.right = camSize * aspect;
  camera.top = camSize * 0.62;
  camera.bottom = -camSize * 0.62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = new THREE.Vector3();
  raycaster.ray.intersectPlane(groundPlane, hit);
  return hit;
}

function worldToScreen(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  if (v.z > 1) return null;
  const rect = canvas.getBoundingClientRect();
  return {
    x: (v.x * 0.5 + 0.5) * rect.width + rect.left,
    y: (-v.y * 0.5 + 0.5) * rect.height + rect.top,
  };
}

function interactPromptLabel(it) {
  if (it.type === 'chest') return '开箱';
  if (it.type === 'tower') return it.repaired ? '前线' : '修塔';
  if (it.type === 'dock') return it.repaired ? '船坞' : '修坞';
  if (it.type === 'forge') return '铁匠';
  if (it.type === 'shop') return '商店';
  if (it.type === 'contract_board') return '契约板';
  if (it.type === 'contract_totem') return '毁图腾';
  if (it.type === 'race_hub') return it.name || '枢纽';
  if (it.type === 'side_cache') return it.opened ? '已取' : (it.name || '拾取');
  if (it.type === 'challenge_gate') {
    const def = L.Challenge?.defForChapter?.(state.chapter);
    return L.Challenge?.gateLabel?.(state, def) || '挑战门';
  }
  if (it.type === 'gate') return state.flags?.gateOpen ? '镇门' : '开门';
  if (it.type === 'rockfall') return '炸岩';
  if (it.type === 'beacon') return '点烽火';
  if (it.type === 'winch') return '修吊桥';
  if (it.type === 'seal') return '开法阵';
  if (it.type === 'elevator') return '修竖井';
  if (it.type === 'pump') return '启水泵';
  if (it.type === 'cage') return '开牢门';
  if (it.type === 'lever') return '开水闸';
  if (it.type === 'mark') return it.wing === 'left' ? '取左印' : '取右印';
  if (it.type === 'blood_door') return '开血门';
  if (it.type === 'pillar') return '毁石柱';
  if (it.type === 'crate') return it.ember ? '取火种' : (it.gear ? '取齿轮' : '炸药');
  if (it.type === 'heal_spring') {
    const left = L.springReadyIn?.(state, it.id) ?? Math.max(0, Math.ceil(((it.readyAt | 0) - (state.tick | 0)) / (L.meta?.tickRate || 20)));
    if (left > 0) {
      const m = Math.floor(left / 60);
      const s = left % 60;
      return `冷却 ${m}:${String(s).padStart(2, '0')}`;
    }
    return '恢复泉';
  }
  if (it.type === 'npc' && it.talk === 'heal') return '疗伤';
  if (it.type === 'npc' && it.talk === 'mayor') return '村长';
  if (it.type === 'npc' && it.talk === 'quartermaster') return '报到';
  if (it.type === 'npc' && it.talk === 'craftsman') return '桥工';
  if (it.type === 'npc' && it.talk === 'foreman') return '工头';
  if (it.type === 'npc' && it.talk === 'miner') return '矿工';
  if (it.type === 'npc' && it.talk === 'hostage') return '人质';
  if (it.type === 'npc' && it.talk === 'acolyte') return '侍僧';
  if (it.type === 'npc') return '交谈';
  if (it.kind === 'vehicle' || it.vehicleType === 'boat') {
    const hero = state.heroes[state.selected];
    return hero?.vehicleId === it.id ? '下船' : '上船';
  }
  return '互动';
}

function canPromptInteract(it) {
  if (!it) return false;
  if (it.type === 'chest') return !it.opened;
  if (it.type === 'tower') {
    if (!it.repaired) return true;
    return state.chapter === 'lab' && !!state.flags?.tower;
  }
  if (it.type === 'dock') return !it.repaired;
  if (it.type === 'gate') return !state.flags?.gateOpen;
  if (it.type === 'rockfall') return !state.flags?.rockCleared;
  if (it.type === 'beacon') return !state.flags?.fogCleared;
  if (it.type === 'winch') return !state.flags?.bridgeFixed;
  if (it.type === 'seal') return !state.flags?.sealOpen;
  if (it.type === 'elevator') return !state.flags?.elevatorOpen;
  if (it.type === 'pump') return !state.flags?.floodDrained;
  if (it.type === 'cage') return !state.flags?.cageOpen;
  if (it.type === 'lever') return !state.flags?.moatOpen;
  if (it.type === 'blood_door') return !state.flags?.sanctumOpen;
  if (it.type === 'mark') {
    if (it.wing === 'left') return !state.flags?.leftMark;
    if (it.wing === 'right') return !state.flags?.rightMark;
    return true;
  }
  if (it.type === 'pillar') return !(it.broken || state.flags?.pillarBroken);
  if (it.type === 'crate') {
    if (it.ember) return !state.flags?.gotEmber;
    if (it.gear) return !state.flags?.gotGear;
    return !(it.id === 'explosives' && state.flags?.gotExplosives);
  }
  if (it.type === 'side_cache') return !it.opened;
  if (it.type === 'heal_spring') return true;
  return it.type === 'npc' || it.type === 'forge' || it.type === 'shop'
    || it.type === 'race_hub' || it.type === 'contract_board' || it.type === 'challenge_gate'
    || it.type === 'contract_totem';
}

let promptTarget = null;
let approachInteractTimer = null;

function promptShowRadius() {
  return Number(L.config?.interactRadius) || 2.5;
}

function interactReachRadius(it) {
  const base = promptShowRadius();
  if (it?.kind === 'vehicle' || it?.vehicleType === 'boat') {
    return Math.max(base, L.Veh?.BOARD_RADIUS || 2.5);
  }
  if (it?.type === 'heal_spring') {
    return Math.max(base, L.BALANCE?.spring?.promptRadius || 4.5);
  }
  return base;
}

function nearestPromptTarget() {
  const hero = state.heroes?.[state.selected]
    || Object.values(state.heroes || {}).find((h) => h.joined && h.alive);
  // 选中船时，用船上第一个乘客当互动主体
  const boatSel = (state.vehicles || []).find((v) => v.alive && v.id === state.selected);
  const actor = hero?.alive ? hero : (boatSel && state.heroes[boatSel.cargo?.[0]]);
  if (!actor?.alive || state.dialogue || state.cutscene || state.result) return null;
  let best = null;
  let bestD = Infinity;
  for (const it of state.interactives || []) {
    if (!canPromptInteract(it)) continue;
    const d = Math.hypot(it.x - actor.x, it.z - actor.z);
    const reach = interactReachRadius(it);
    if (d <= reach && d < bestD) { bestD = d; best = it; }
  }
  for (const boat of state.vehicles || []) {
    if (!boat.alive) continue;
    const d = Math.hypot(boat.x - actor.x, boat.z - actor.z);
    const reach = interactReachRadius(boat);
    if (d <= reach && d < bestD) { bestD = d; best = boat; }
  }
  return best;
}

function updateWorldPrompt() {
  const btn = ui.worldPrompt;
  if (!btn) return;
  if (lobbyActive || !running || state.result || state.dialogue || state.cutscene || state.panel || ui.card?.hidden === false
    || ui.bag?.hidden === false || ui.journal?.hidden === false || ui.mapPanel?.hidden === false || ui.help?.hidden === false || ui.modal?.hidden === false
    || ui.badgeWall?.hidden === false
    || ui.cutscene?.hidden === false || ui.forgePanel?.hidden === false || ui.shopPanel?.hidden === false
    || ui.contractPanel?.hidden === false || ui.raceHubPanel?.hidden === false) {
    btn.hidden = true;
    promptTarget = null;
    return;
  }
  const it = nearestPromptTarget();
  promptTarget = it;
  if (!it) { btn.hidden = true; return; }
  const scr = worldToScreen(it.x, 1.35, it.z);
  if (!scr) { btn.hidden = true; return; }
  const pad = 28;
  const x = Math.max(pad, Math.min(window.innerWidth - pad, scr.x + 36));
  const y = Math.max(pad + 40, Math.min(window.innerHeight - pad - 80, scr.y - 18));
  btn.style.left = `${x}px`;
  btn.style.top = `${y}px`;
  if (ui.worldPromptLabel) ui.worldPromptLabel.textContent = interactPromptLabel(it);
  btn.hidden = false;
}

/** 上船：走到船朝向角色一侧的陆地；门/落石：走到其南侧可走接近点 */
function approachPointFor(it, hero) {
  if (!it) return null;
  if (it.kind === 'vehicle' || it.vehicleType === 'boat') {
    if (hero) {
      const dx = hero.x - it.x;
      const dz = hero.z - it.z;
      const len = Math.hypot(dx, dz) || 1;
      const ax = it.x + (dx / len) * 1.2;
      const az = it.z + (dz / len) * 1.2;
      if (L.Terrain.isWalkable(state.terrain, ax, az, hero)) return { x: ax, z: az };
      const land = L.Veh.findLandSpot?.(state.terrain, it.x, it.z, 4);
      if (land) return land;
    }
  }
  if (it.type === 'gate' || it.type === 'rockfall') {
    const ax = it.x;
    const az = it.z - 0.35;
    if (L.Terrain.isWalkable(state.terrain, ax, az, hero)) return { x: ax, z: az };
  }
  if (L.Terrain.isWalkable(state.terrain, it.x, it.z, hero)) return { x: it.x, z: it.z };
  if (hero) {
    const dx = hero.x - it.x;
    const dz = hero.z - it.z;
    const len = Math.hypot(dx, dz) || 1;
    const ax = it.x + (dx / len) * 1.1;
    const az = it.z + (dz / len) * 1.1;
    if (L.Terrain.isWalkable(state.terrain, ax, az, hero)) return { x: ax, z: az };
  }
  return { x: it.x, z: it.z };
}

function clearApproachInteract() {
  if (approachInteractTimer) {
    clearInterval(approachInteractTimer);
    approachInteractTimer = null;
  }
}

function queueApproachInteract(it, radius) {
  clearApproachInteract();
  const started = performance.now();
  const targetId = it.id;
  approachInteractTimer = setInterval(() => {
    if (!running || state.result || state.dialogue || state.cutscene) {
      clearApproachInteract();
      return;
    }
    const hero = state.heroes?.[state.selected];
    const cur = (state.vehicles || []).find((v) => v.id === targetId && v.alive)
      || (state.interactives || []).find((x) => x.id === targetId)
      || (promptTarget?.id === targetId ? promptTarget : null);
    if (!hero?.alive || !cur) {
      clearApproachInteract();
      return;
    }
    const d = Math.hypot(cur.x - hero.x, cur.z - hero.z);
    if (d <= radius + 0.12) {
      clearApproachInteract();
      send({ type: 'interact', interactiveId: targetId });
      return;
    }
    if (performance.now() - started > 2800) {
      clearApproachInteract();
      send({ type: 'interact', interactiveId: targetId });
    }
  }, 90);
}

function triggerWorldInteract() {
  const it = promptTarget || nearestPromptTarget();
  if (!it) return;
  const hero = state.heroes?.[state.selected];
  const radius = interactReachRadius(it);
  const d = hero ? Math.hypot(it.x - hero.x, it.z - hero.z) : 99;
  const interactAct = { type: 'interact', interactiveId: it.id };
  if (d <= radius + 0.08) {
    clearApproachInteract();
    send(interactAct);
  } else {
    const dest = approachPointFor(it, hero) || { x: it.x, z: it.z };
    send({ type: 'move', x: dest.x, z: dest.z });
    queueApproachInteract(it, radius);
  }
  beep(330, 0.05);
}

let denyToastTimer = 0;
let denyToastFadeTimer = 0;
function showDenyToast(text) {
  if (!text || !ui.denyToast) return;
  const el = ui.denyToast;
  el.hidden = false;
  el.textContent = String(text);
  el.classList.remove('fade');
  el.classList.remove('show');
  // restart CSS animation
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(denyToastTimer);
  clearTimeout(denyToastFadeTimer);
  denyToastFadeTimer = setTimeout(() => {
    el.classList.remove('show');
    el.classList.add('fade');
  }, 1600);
  denyToastTimer = setTimeout(() => {
    el.hidden = true;
    el.classList.remove('show', 'fade');
  }, 2800);
}

function consumeUiToast() {
  const toast = state?._uiToast;
  if (!toast?.text) return;
  showDenyToast(toast.text);
  state._uiToast = null;
}

function send(action) {
  // 引导门控：动作真的发到逻辑层才算达成，手滑点空不算
  if (action) {
    if (action.type === 'move') guideSignal('moved', action);
    else if (action.type === 'attack') guideSignal('attacked', action);
    else if (action.type === 'skill') guideSignal('skill', action);
  }
  state = L.applyAction(state, state.selfId, action, ctx);
  if (action && action.type === 'reroll') flushBloodSealFromState();
  consumeUiToast();
  if (state.dialogue) { hideBag(); hideHeroPanel(); hideJournal(); hideMapPanel(); hideTradePanels(); openModal(state.dialogue); }
  else hideModal();
  syncTradePanels();
  bagSig = '';
  gearSig = '';
  consumeSig = '';
  forgeSig = '';
  shopSig = '';
  contractSig = '';
  raceHubSig = '';
  partySig = '';
  persistCheckpoint();
}

let modalSig = '';
function dialogueSig(d) {
  if (!d) return '';
  return `${d.id}|${d.title}|${(d.choices || []).map((c) => `${c.id}:${c.label}`).join(',')}`;
}
function openModal(d) {
  if (!d) { hideModal(); return; }
  const sig = dialogueSig(d);
  // 有对话时每 tick 都会进这里：必须跳过相同内容，否则按钮被拆掉重建，click/tap 永远点不中
  if (!ui.modal.hidden && sig === modalSig) return;
  modalSig = sig;
  ui.modal.hidden = false;
  ui.modalTitle.textContent = d.title || '选择';
  ui.modalChoices.innerHTML = '';
  for (const c of d.choices || []) {
    const b = document.createElement('button');
    b.className = 'choice';
    b.type = 'button';
    b.textContent = c.label;
    const fire = (e) => {
      e.preventDefault();
      e.stopPropagation();
      send({ type: 'dialogue', choice: c.id });
    };
    // pointerdown 比 click 更稳（避免重建/冒泡吞掉 mouseup）
    b.addEventListener('pointerdown', fire);
    ui.modalChoices.appendChild(b);
  }
}
function hideModal() {
  ui.modal.hidden = true;
  modalSig = '';
}
ui.modalClose.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  // 走正式 dialogue 动作，避免只清本地
  if (state.dialogue) send({ type: 'dialogue', choice: 'stay' });
  else hideModal();
});

let cutSig = '';
let hadCutscene = false;
/** 仅在开场演出结束后自动弹出一次引导；空气墙等后续对话不再拉起 */
const COACH_AFTER_INTRO = new Set(['formal_ch1_intro', 'formal_ch2_intro', 'ch1_intro', 'ch2_intro']);
let awaitCoachAfterIntro = false;
function syncCutsceneUi() {
  const cs = state.cutscene;
  document.body.classList.toggle('cut-lock', !!cs);
  if (cs && COACH_AFTER_INTRO.has(cs.id) && !coachSeen()) {
    awaitCoachAfterIntro = true;
  }
  if (hadCutscene && !cs) {
    // 只消费「开场演出结束」这一次；空气墙/开门等对话结束绝不重开引导
    if (running && !state.result && awaitCoachAfterIntro && !coachSeen()) {
      startCoach();
    }
    awaitCoachAfterIntro = false;
  }
  hadCutscene = !!cs;
  if (!ui.cutscene) return;
  if (!cs) {
    ui.cutscene.hidden = true;
    cutSig = '';
    speakerRing.visible = false;
    return;
  }
  // 无台词的纯运镜不显示空白对话框
  const hasLine = !!(cs.line && String(cs.line).trim());
  ui.cutscene.hidden = !hasLine && !cs.awaitClick;
  const sig = `${cs.id}|${cs.i}|${cs.name}|${cs.line}|${cs.speakerId || ''}`;
  if (sig !== cutSig) {
    cutSig = sig;
    if (ui.cutName) ui.cutName.textContent = cs.name || (cs.speakerId ? '对话' : '旁白');
    if (ui.cutLine) ui.cutLine.textContent = hasLine ? cs.line : '';
  }
  if (ui.cutAuto) {
    const on = !!state.cutAuto;
    ui.cutAuto.setAttribute('aria-pressed', on ? 'true' : 'false');
    ui.cutAuto.textContent = on ? '自动·开' : '自动';
  }
  const pos = cs.speakerId ? L.Cut.resolveSpeakerPos(state, cs.speakerId) : null;
  if (pos) {
    speakerRing.visible = true;
    const y = terrainHeight(state.terrain, pos.x, pos.z) + 0.05;
    speakerRing.position.set(pos.x, y, pos.z);
    speakerRing.material.opacity = 0.75 + Math.sin(performance.now() / 220) * 0.18;
  } else {
    speakerRing.visible = false;
  }
}

function syncBubbles() {
  if (!ui.bubbles) return;
  const list = state.bubbles || [];
  const keep = new Set(list.map((b) => b.id));
  for (const el of [...ui.bubbles.children]) {
    if (!keep.has(el.dataset.id)) el.remove();
  }
  for (const b of list) {
    let el = ui.bubbles.querySelector(`[data-id="${b.id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'speech-bubble';
      el.dataset.id = b.id;
      el.textContent = b.text;
      ui.bubbles.appendChild(el);
    }
    const y = terrainHeight(state.terrain, b.x, b.z) + 1.6;
    const v = new THREE.Vector3(b.x, y, b.z).project(camera);
    const sx = (v.x * 0.5 + 0.5) * innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * innerHeight;
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    el.hidden = v.z > 1 || v.z < -1;
  }
}

ui.cutNext?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (state.cutscene) send({ type: 'cutscene_next' });
});
ui.cutSkip?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (state.cutscene) send({ type: 'cutscene_skip' });
});
ui.cutAuto?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const next = !state.cutAuto;
  try { localStorage.setItem(STORE_CUT_AUTO, next ? '1' : '0'); } catch {}
  send({ type: 'cutscene_auto', on: next });
});

let selectedRecipeId = 'r_steel';
let forgeSig = '';
let shopSig = '';
let contractSig = '';
let raceHubSig = '';

function bindPanelButton(btn, onClick) {
  if (!btn || !onClick) return;
  const fire = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick(e);
  };
  // pointerdown：面板若每帧重建，click（需同一元素 mouseup）会永远点不中
  btn.addEventListener('pointerdown', fire);
}

function hideTradePanels() {
  if (ui.forgePanel) ui.forgePanel.hidden = true;
  if (ui.shopPanel) ui.shopPanel.hidden = true;
  if (ui.contractPanel) ui.contractPanel.hidden = true;
  if (ui.raceHubPanel) ui.raceHubPanel.hidden = true;
}

function closeTradePanel() {
  if (!state.panel) { hideTradePanels(); return; }
  send({ type: 'close_panel' });
  hideTradePanels();
}

function syncTradePanels() {
  if (state.panel === 'forge') {
    hideBag(); hideHeroPanel(); hideJournal(); hideMapPanel(); hideModal();
    if (ui.shopPanel) ui.shopPanel.hidden = true;
    if (ui.contractPanel) ui.contractPanel.hidden = true;
    if (ui.raceHubPanel) ui.raceHubPanel.hidden = true;
    if (ui.forgePanel) ui.forgePanel.hidden = false;
    renderForgePanel(true);
  } else if (state.panel === 'shop') {
    hideBag(); hideHeroPanel(); hideJournal(); hideMapPanel(); hideModal();
    if (ui.forgePanel) ui.forgePanel.hidden = true;
    if (ui.contractPanel) ui.contractPanel.hidden = true;
    if (ui.raceHubPanel) ui.raceHubPanel.hidden = true;
    if (ui.shopPanel) ui.shopPanel.hidden = false;
    renderShopPanel(true);
  } else if (state.panel === 'contracts') {
    hideBag(); hideHeroPanel(); hideJournal(); hideMapPanel(); hideModal();
    if (ui.forgePanel) ui.forgePanel.hidden = true;
    if (ui.shopPanel) ui.shopPanel.hidden = true;
    if (ui.raceHubPanel) ui.raceHubPanel.hidden = true;
    if (ui.contractPanel) ui.contractPanel.hidden = false;
    renderContractPanel();
  } else if (state.panel === 'race_hub') {
    hideBag(); hideHeroPanel(); hideJournal(); hideMapPanel(); hideModal();
    if (ui.forgePanel) ui.forgePanel.hidden = true;
    if (ui.shopPanel) ui.shopPanel.hidden = true;
    if (ui.contractPanel) ui.contractPanel.hidden = true;
    if (ui.raceHubPanel) ui.raceHubPanel.hidden = false;
    renderRaceHubPanel();
  } else {
    hideTradePanels();
  }
}

function renderRaceHubPanel(force) {
  if (!ui.raceHubPanel || ui.raceHubPanel.hidden) return;
  const p = state.raceHub || {};
  const questKey = (p.sideQuests || []).map((q) => `${q.id}:${q.status}:${q.locked ? 1 : 0}`).join(',');
  const passKey = (p.passives || []).map((x) => `${x.id}:${x.level}`).join(',');
  const sig = [
    p.id || p.name || '',
    p.gold ?? state.gold ?? 0,
    p.mercId || '',
    (p.hire || []).map((h) => h.id).join(','),
    (p.shop || []).map((g) => g.id).join(','),
    p.bless?.id || '',
    p.passive?.id || '',
    passKey,
    questKey,
    p.rumor ? 1 : 0,
    p.forge ? 1 : 0,
    p.scout ? 1 : 0,
  ].join('|');
  if (!force && sig === raceHubSig) return;
  raceHubSig = sig;

  if (ui.raceHubTitle) ui.raceHubTitle.textContent = p.name || '种族枢纽';
  if (ui.raceHubGold) ui.raceHubGold.textContent = `金 ${p.gold ?? state.gold ?? 0}`;
  if (ui.raceHubHint) {
    const fac = p.faction === 'human' ? '人族'
      : p.faction === 'orc' ? '兽族'
        : p.faction === 'nightelf' ? '暗夜'
          : p.faction === 'undead' ? '不死' : '中立';
    ui.raceHubHint.textContent = `${fac}枢纽 · 雇佣仅本章 · 被动写入战役成长`;
  }
  if (!ui.raceHubBody) return;
  ui.raceHubBody.innerHTML = '';
  const addSec = (title) => {
    const sec = document.createElement('div');
    sec.className = 'race-hub-sec';
    const h = document.createElement('h3');
    h.textContent = title;
    sec.appendChild(h);
    ui.raceHubBody.appendChild(sec);
    return sec;
  };
  const addRow = (sec, label, btnLabel, onClick) => {
    const row = document.createElement('div');
    row.className = 'race-hub-row';
    const span = document.createElement('span');
    span.textContent = label;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = btnLabel;
    bindPanelButton(btn, onClick);
    row.appendChild(span);
    row.appendChild(btn);
    sec.appendChild(row);
  };
  if ((p.hire || []).length) {
    const sec = addSec('雇佣（本章 1 名）');
    for (const h of p.hire) {
      const owned = p.mercId === h.id ? ' · 已在队' : '';
      addRow(sec, `${h.name} · 攻${h.atk} 血${h.maxHp}${owned}`, `雇 ${h.cost}`, () => {
        send({ type: 'race_hire', hireId: h.id });
      });
    }
  }
  if ((p.shop || []).length) {
    const sec = addSec('特货');
    for (const g of p.shop) {
      addRow(sec, `${g.name} — ${g.desc || ''}`, `买 ${g.cost}`, () => {
        send({ type: 'race_shop_buy', itemId: g.id });
      });
    }
  }
  if (p.bless) {
    const sec = addSec('祝福');
    addRow(sec, `${p.bless.name} — ${p.bless.desc || ''}`, '祈福', () => send({ type: 'race_bless' }));
  }
  if (p.passive) {
    const sec = addSec('种族被动');
    const lv = (p.passives || []).find((x) => x.id === p.passive.id)?.level || 0;
    addRow(
      sec,
      `${p.passive.name} Lv${lv}/${p.passive.maxLevel} — ${p.passive.desc || ''}`,
      `学 ${p.passive.cost}`,
      () => send({ type: 'race_passive' }),
    );
  }
  if (p.quest) {
    const sec = addSec('族务 / 支线');
    const list = p.sideQuests || [];
    if (!list.length) {
      addRow(sec, '眼下没有族务', '闲谈', () => send({ type: 'race_quest' }));
    } else {
      for (const q of list) {
        const st = q.status === 'done' ? '已完成'
          : q.status === 'ready' ? '可交令'
            : q.status === 'active' ? '进行中'
              : q.locked ? '未解锁' : '可接取';
        const btn = q.status === 'ready' ? '交令'
          : q.status === 'available' && !q.locked ? '接取'
            : '查看';
        addRow(sec, `${q.title} · ${st} — ${q.blurb || ''}`, btn, () => {
          send({ type: 'race_quest', questId: q.id });
        });
      }
    }
  }
  if (p.rumor) {
    const sec = addSec('传闻');
    addRow(sec, '打听附近议厅或契约线索', '打听', () => send({ type: 'race_rumor' }));
  }
  if (p.forge) {
    const sec = addSec('锻台');
    addRow(sec, '打开铁匠合成面板', '铁匠', () => send({ type: 'race_open_forge' }));
  }
  if (p.scout) {
    const sec = addSec('侦察');
    addRow(sec, '短暂标记最近未清聚落', '瞭望', () => send({ type: 'race_scout' }));
  }
  if (!ui.raceHubBody.children.length) {
    ui.raceHubBody.innerHTML = '<div class="race-hub-sec"><span>此建筑暂无服务</span></div>';
  }
}

function renderContractPanel(force) {
  if (!ui.contractPanel || ui.contractPanel.hidden) return;
  const c = state.contracts || {};
  const active = c.active;
  const offerKey = (c.boardOffers || []).map((o) => o.id).join(',');
  const activeKey = active
    ? `${active.id}:${active.status}:${active.progress | 0}:${active.need | 0}`
    : '';
  const sig = `${offerKey}|${activeKey}|${c.boardCdUntil || 0}`;
  if (!force && sig === contractSig) return;
  contractSig = sig;

  if (ui.contractActive) {
    if (!active) ui.contractActive.textContent = '当前无进行中契约。从下方接取。';
    else if (active.status === 'ready') {
      ui.contractActive.textContent = `${active.title} 已完成 — 点「交令领赏」`;
    } else {
      const left = Math.max(0, (active.need | 0) - (active.progress | 0));
      const comp = active.complicationText ? ` · ${active.complicationText}` : '';
      ui.contractActive.textContent = `进行中：${L.Contract?.offerBlurb?.(active, state.mapBlueprint) || active.title}（${active.progress | 0}/${active.need}，剩 ${left}${comp}）`;
    }
  }
  if (ui.contractOffers) {
    ui.contractOffers.innerHTML = '';
    for (const o of c.boardOffers || []) {
      const row = document.createElement('div');
      row.className = 'contract-offer';
      const blurb = L.Contract?.offerBlurb?.(o, state.mapBlueprint) || o.title;
      row.innerHTML = `<b>${o.title}</b><span>${blurb}</span>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '接取';
      bindPanelButton(btn, () => {
        send({ type: 'accept_contract', offerId: o.id });
        beep(360, 0.04);
      });
      row.appendChild(btn);
      ui.contractOffers.appendChild(row);
    }
    if (!(c.boardOffers || []).length) {
      ui.contractOffers.innerHTML = '<div class="contract-offer"><span>暂无新契约，稍后再刷新。</span></div>';
    }
  }
  if (ui.contractAbandon) ui.contractAbandon.hidden = !(active && active.status === 'active');
  if (ui.contractTurnin) ui.contractTurnin.hidden = !(active && active.status === 'ready');
}

function matChip(itemId) {
  const it = L.ITEMS[itemId];
  const have = L.countOwned(state, itemId);
  const ok = have > 0;
  const ico = itemIcon(it || { id: itemId });
  return `<span class="mat-chip ${ok ? 'ok' : 'miss'}"><span class="ico"><img src="${ico}" alt=""></span><b>${(it?.name || itemId).slice(0, 4)}</b><small>${have}/1</small></span>`;
}

function renderForgePanel(force) {
  if (!ui.forgePanel || ui.forgePanel.hidden) return;
  const eqSig = Object.values(state.heroes || {}).map((h) => `${h.id}:${JSON.stringify(h.equip || {})}`).join(';');
  const sig = JSON.stringify(state.bag) + '|' + eqSig + '|' + state.gold + '|' + selectedRecipeId;
  if (!force && sig === forgeSig) return;
  forgeSig = sig;
  if (ui.forgeGold) ui.forgeGold.textContent = `金 ${state.gold}`;
  if (ui.forgeRecipes) {
    ui.forgeRecipes.innerHTML = '';
    for (const r of L.RECIPES) {
      const ready = L.canCraftRecipe(state, r.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'recipe-card' + (ready ? ' ready' : '') + (selectedRecipeId === r.id ? ' active' : '');
      btn.innerHTML = `<span class="ico"><img src="${itemIcon(L.ITEMS[r.out] || { id: r.out })}" alt=""></span><span class="recipe-txt"><b>${r.name}</b><small>${ready ? '材料齐全' : '缺材料'}</small></span>`;
      bindPanelButton(btn, () => { selectedRecipeId = r.id; forgeSig = ''; renderForgePanel(true); });
      ui.forgeRecipes.appendChild(btn);
    }
  }
  const recipe = L.RECIPES.find((r) => r.id === selectedRecipeId) || L.RECIPES[0];
  selectedRecipeId = recipe?.id || selectedRecipeId;
  const out = L.ITEMS[recipe.out];
  const ready = L.canCraftRecipe(state, recipe.id);
  if (ui.forgeFormula) {
    const needs = recipe.needs.map((id) => matChip(id)).join('<span class="formula-arrow">+</span>');
    const stats = out ? `攻${out.atk || 0} 防${out.def || 0}${out.spd ? ` 速+${out.spd}` : ''}` : '';
    const outHtml = `<span class="mat-chip ok"><span class="ico"><img src="${itemIcon(out || { id: recipe.out })}" alt=""></span><b>${(out?.name || recipe.out).slice(0, 4)}</b><small>成品</small></span>`;
    ui.forgeFormula.innerHTML = `
      <div class="formula-title">${recipe.name}</div>
      <div class="formula-row">${needs}<span class="formula-arrow">→</span>${outHtml}</div>
      <div class="panel-hint">成品：${out?.name || recipe.out}${stats ? `（${stats}）` : ''}。点合成会消耗材料（含已穿戴）。</div>`;
  }
  if (ui.forgeCraft) {
    ui.forgeCraft.disabled = !ready;
    ui.forgeCraft.textContent = ready ? '合成' : '材料不足';
  }
}

function renderShopPanel(force) {
  if (!ui.shopPanel || ui.shopPanel.hidden) return;
  const sig = JSON.stringify(state.bag) + '|' + state.gold;
  if (!force && sig === shopSig) return;
  shopSig = sig;
  if (ui.shopGold) ui.shopGold.textContent = `金 ${state.gold}`;
  if (ui.shopGoods) {
    ui.shopGoods.innerHTML = '';
    for (const g of L.SHOP_GOODS) {
      const it = L.ITEMS[g.item];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'item-cell' + (state.gold < g.cost ? ' disabled' : '');
      cell.innerHTML = `<span class="ico"><img src="${itemIcon(it || { id: g.item })}" alt=""></span><b>${(it?.name || g.item).slice(0, 4)}</b><small>${g.cost}金</small>`;
      cell.disabled = state.gold < g.cost;
      if (!cell.disabled) bindPanelButton(cell, () => send({ type: 'buy', choice: g.id }));
      ui.shopGoods.appendChild(cell);
    }
  }
  if (ui.shopBag) {
    ui.shopBag.innerHTML = '';
    const entries = Object.entries(state.bag || {}).filter(([, n]) => n > 0);
    if (!entries.length) {
      for (let i = 0; i < 8; i++) {
        const empty = document.createElement('div');
        empty.className = 'item-cell empty';
        empty.textContent = '空';
        ui.shopBag.appendChild(empty);
      }
    } else {
      for (const [id, n] of entries) {
        const it = L.ITEMS[id];
        const price = it?.consumable ? 8 : 18;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'item-cell';
        cell.innerHTML = `<span class="ico"><img src="${itemIcon(it || { id })}" alt=""></span><b>${(it?.name || id).slice(0, 4)}</b><small>×${n} · 卖${price}</small>`;
        bindPanelButton(cell, () => send({ type: 'sell', itemId: id }));
        ui.shopBag.appendChild(cell);
      }
    }
  }
}

bindPanelButton(ui.forgeClose, () => closeTradePanel());
bindPanelButton(ui.shopClose, () => closeTradePanel());
bindPanelButton(ui.contractClose, () => closeTradePanel());
bindPanelButton(ui.raceHubClose, () => closeTradePanel());
bindPanelButton(ui.contractRefresh, () => send({ type: 'refresh_contracts' }));
bindPanelButton(ui.contractAbandon, () => send({ type: 'abandon_contract' }));
bindPanelButton(ui.contractTurnin, () => send({ type: 'turn_in_contract' }));
bindPanelButton(ui.forgeCraft, () => {
  if (!selectedRecipeId) return;
  send({ type: 'craft', recipeId: selectedRecipeId });
  beep(420, 0.05);
});

function nearestEnemy(x, z, r = 1.8) {
  let best = null, bd = r;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
function nearestHero(x, z, r = 1.6) {
  let best = null, bd = r;
  for (const h of Object.values(state.heroes)) {
    if (!h.joined || !h.alive) continue;
    const d = Math.hypot(h.x - x, h.z - z);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}
function nearestEnemyToHero(hero, r = 9) {
  if (!hero) return null;
  return nearestEnemy(hero.x, hero.z, r);
}

// Floating thumb stick on dedicated zone (does not steal battlefield taps)
const stick = new OneHandInput(ui.stickZone, {
  maxRadius: 48,
  deadZone: 6,
  keyboard: true,
  onFirstInput: () => { unlockAudio(); if (!lobbyActive && !running) begin(); },
});

function updateStickVisual(v) {
  if (!ui.stickKnob) return;
  const r = 36;
  if (!v?.active) {
    ui.stickKnob.style.transform = 'translate(0px, 0px)';
    return;
  }
  ui.stickKnob.style.transform = `translate(${v.x * r}px, ${v.y * r}px)`;
}

function applyStickMove(now) {
  if (!running || state.result || state.dialogue) {
    updateStickVisual(null);
    if (stickWasActive) {
      stickWasActive = false;
      send({ type: 'input', dx: 0, dz: 0 });
    }
    return;
  }
  const v = stick.getVector();
  updateStickVisual(v);
  const active = !!(v.active && v.magnitude >= 0.08);
  if (!active) {
    if (stickWasActive) {
      stickWasActive = false;
      lastStickSent = now;
      // 松手立刻清掉移动目标，避免继续滑向残留终点
      send({ type: 'input', dx: 0, dz: 0 });
    }
    return;
  }
  stickWasActive = true;
  if (now - lastStickSent < 50) return;
  lastStickSent = now;
  // 摇杆方向按当前相机屏幕轴投到地面：右=屏右，下=屏下
  _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _camRight.y = 0;
  if (_camRight.lengthSq() < 1e-8) _camRight.set(1, 0, 0);
  else _camRight.normalize();
  camera.getWorldDirection(_camFwd);
  _camFwd.y = 0;
  if (_camFwd.lengthSq() < 1e-8) _camFwd.set(0, 0, -1);
  else _camFwd.normalize();
  // 屏上 ≈ camera forward；摇杆 +y 为屏下，故取 -forward
  const wx = _camRight.x * v.x - _camFwd.x * v.y;
  const wz = _camRight.z * v.x - _camFwd.z * v.y;
  send({ type: 'input', dx: wx, dz: wz });
}

// Battlefield: tap/click to select, attack, or move-to
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  // 战役主界面：左侧 3D 区只展示，不由此开局（请点右侧「进入」）
  if (lobbyActive) return;
  if (!running || state.result) { begin(); return; }
  if (e.target !== canvas) return;
  // 保险：若点落在控件/面板命中区内，绝不当成点地移动
  const topEl = document.elementFromPoint(e.clientX, e.clientY);
  if (topEl && topEl !== canvas && !canvas.contains(topEl)) {
    const uiHit = topEl.closest?.(
      '#controls,#hud button,#hud .party-card,#hud .consume-btn,#world-prompt,#modal,#bag,#hero-panel,#journal,#map-panel,#help,#forge-panel,#shop-panel,#contract-panel,#race-hub-panel,#badge-wall,#cutscene,#coach,#card,#lobby',
    );
    if (uiHit) return;
  }
  const w = screenToWorld(e.clientX, e.clientY);
  if (!w) return;
  // Long-press-ish right button or two-finger not needed: single tap attacks/moves
  if (e.button === 2) {
    send({ type: 'move', x: w.x, z: w.z });
    beep(220, 0.04);
    return;
  }
  // 主控只能点左侧队伍 UI 切换，场景点击不切人
  // 镜头越近，世界单位占的像素越多；这里按镜头距离补偿点选半径，保证手机上点得中
  const pickR = Math.min(3.4, 2.2 * (14 / Math.max(6, camSize)) + (CAM_CFG.pickTolerance ?? 0) * 0.5);
  const foe = nearestEnemy(w.x, w.z, pickR);
  if (foe) { send({ type: 'attack', targetId: foe.id }); beep(180, 0.05); try { getSdk()?.haptics?.medium?.(); } catch {} return; }
  send({ type: 'move', x: w.x, z: w.z });
  beep(200, 0.03);
});

function goInteractable(type) {
  const spot = state.interactives.find((i) => i.type === type);
  if (!spot) {
    showDenyToast(type === 'forge' ? '本章没有铁匠' : type === 'shop' ? '本章没有商店' : '找不到目标地点');
    beep(90, 0.03);
    return;
  }
  const hero = state.heroes?.[state.selected];
  const radius = interactReachRadius(spot);
  const d = hero ? Math.hypot(spot.x - hero.x, spot.z - hero.z) : 99;
  if (d <= radius + 0.08) {
    clearApproachInteract();
    send({ type: 'interact', interactiveId: spot.id });
  } else {
    const dest = approachPointFor(spot, hero) || { x: spot.x, z: spot.z };
    send({ type: 'move', x: dest.x, z: dest.z });
    queueApproachInteract(spot, radius);
  }
  beep(330, 0.05);
}

function bindTap(el, fn) {
  if (!el) return;
  const fire = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    unlockAudio();
    if (lobbyActive) return;
    if (!running) begin();
    fn();
  };
  // 捕获阶段拦截，避免点穿到底层 canvas 变成「点地移动」
  el.addEventListener('pointerdown', fire, { capture: true });
  el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); }, { capture: true });
}

bindTap(ui.btnAtk, () => {
  const h = state.heroes[state.selected];
  const foe = nearestEnemyToHero(h, 10);
  if (foe) { send({ type: 'attack', targetId: foe.id }); beep(180, 0.05); }
  else { showDenyToast('附近没有敌人'); beep(120, 0.03); }
});
bindTap(ui.worldPrompt, () => triggerWorldInteract());

const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const AIM_DEADZONE = 36;

function heroFacingRad(h) {
  if (!h) return 0;
  if (Number.isFinite(h.facing)) return h.facing;
  if (Number.isFinite(h.lastAim)) return h.lastAim;
  if (h.targetId) {
    const t = state.heroes[h.targetId] || state.enemies?.find((e) => e.id === h.targetId);
    if (t) return Math.atan2(t.z - h.z, t.x - h.x);
  }
  if (h.tx != null && Math.hypot(h.tx - h.x, h.tz - h.z) > 0.2) {
    return Math.atan2(h.tz - h.z, h.tx - h.x);
  }
  return 0;
}

function screenDragToAim(dx, dy) {
  // 用摄像机屏幕轴投影到地面：拖向屏幕哪边，指示器就朝哪边
  // （旧实现 right = cross(up, look) 左右镜像；用 look 代替 screen-up 在斜视角上下也对不齐）
  _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
  _camRight.y = 0;
  _camUp.y = 0;
  if (_camRight.lengthSq() < 1e-8) {
    camera.getWorldDirection(_camFwd);
    _camRight.set(-_camFwd.z, 0, _camFwd.x);
  }
  if (_camUp.lengthSq() < 1e-8) {
    camera.getWorldDirection(_camFwd);
    _camFwd.y = 0;
    if (_camFwd.lengthSq() < 1e-8) _camFwd.set(0, 0, -1);
    else _camFwd.normalize();
    _camUp.copy(_camFwd);
  }
  _camRight.normalize();
  // 与 right 正交，避免斜俯视下 screen-up 带横向分量
  const rd = _camUp.x * _camRight.x + _camUp.z * _camRight.z;
  _camUp.x -= _camRight.x * rd;
  _camUp.z -= _camRight.z * rd;
  if (_camUp.lengthSq() < 1e-8) {
    camera.getWorldDirection(_camFwd);
    _camUp.set(_camFwd.x, 0, _camFwd.z);
    if (_camUp.lengthSq() < 1e-8) _camUp.set(0, 0, -1);
  }
  _camUp.normalize();

  // 屏幕：+dx 右、+dy 下 → 世界 XZ；-dy 为屏幕上方
  const wx = _camRight.x * dx + _camUp.x * (-dy);
  const wz = _camRight.z * dx + _camUp.z * (-dy);
  if (Math.hypot(wx, wz) < 1e-4) return skillAim.aim;
  return Math.atan2(wz, wx);
}

function skillNeedsAim(sk) {
  if (!sk) return false;
  const shape = sk.shape || sk.kind;
  return shape === 'line' || shape === 'circle' || shape === 'ally_circle';
}

function setSkillAimHint(on, cancel = false) {
  if (!ui.skillAimHint) return;
  if (!on) {
    ui.skillAimHint.hidden = true;
    return;
  }
  ui.skillAimHint.hidden = false;
  ui.skillAimHint.textContent = cancel
    ? '松手取消'
    : (skillAim.shape === 'line' ? '拖动瞄准，松手释放 · 收回取消' : '确认范围，松手释放 · 收回取消');
  ui.skillAimHint.classList.toggle('cancel', !!cancel);
}

function refreshSkillAimPreview() {
  if (!skillAim.active) {
    skillAimFx.hide();
    setSkillAimHint(false);
    return;
  }
  const h = state.heroes[state.selected];
  if (!h?.alive) {
    cancelSkillAim();
    return;
  }
  const hy = terrainHeight(state.terrain, h.x, h.z);
  if (skillAim.shape === 'line') {
    skillAimFx.showLine(h.x, hy, h.z, skillAim.aim, skillAim.range, skillAim.width);
  } else {
    skillAimFx.showCircle(h.x, hy, h.z, skillAim.radius, skillAim.shape === 'ally_circle');
  }
  setSkillAimHint(true, skillAim.cancel);
}

function beginSkillAim(slot, opts = {}) {
  const h = state.heroes[state.selected];
  if (!h?.alive) {
    showDenyToast('主控倒地，无法施法');
    return false;
  }
  const lv = h.skillLv?.[slot] || 0;
  const sk = L.SKILLS[h.skills?.[slot]];
  if (!sk) {
    showDenyToast('该技能栏位为空');
    return false;
  }
  if (lv <= 0) {
    showDenyToast((h.skillPts || 0) > 0 ? '技能尚未习得，点左上角 + 升级' : '技能尚未习得');
    return false;
  }
  const cd = Math.max(0, (h.cds?.[slot] || 0) - state.tick);
  if (cd > 0) {
    showDenyToast(`技能冷却中（${Math.max(1, Math.ceil(cd / (L.meta?.tickRate || 20)))}s）`);
    beep(90, 0.03);
    return false;
  }
  if (h.mana < (sk.mana || 0)) {
    showDenyToast('法力不足');
    beep(90, 0.03);
    return false;
  }

  if (!skillNeedsAim(sk)) {
    send({ type: 'skill', slot, aim: heroFacingRad(h) });
    beep(520 + slot * 40, 0.06);
    return true;
  }

  skillAim.active = true;
  skillAim.slot = slot;
  skillAim.shape = sk.shape || sk.kind || 'circle';
  skillAim.range = sk.range || 3.2;
  skillAim.width = sk.width || 0.9;
  skillAim.radius = sk.radius || 2.2;
  skillAim.aim = heroFacingRad(h);
  skillAim.pointerId = opts.pointerId ?? null;
  skillAim.startX = opts.x ?? 0;
  skillAim.startY = opts.y ?? 0;
  skillAim.dragged = false;
  skillAim.cancel = false;
  skillAim.fromKey = !!opts.fromKey;
  ui.skills[slot]?.classList.add('aiming');
  refreshSkillAimPreview();
  beep(420 + slot * 30, 0.04);
  return true;
}

function updateSkillAimPointer(clientX, clientY) {
  if (!skillAim.active) return;
  const dx = clientX - skillAim.startX;
  const dy = clientY - skillAim.startY;
  const mag = Math.hypot(dx, dy);
  skillAim.dragged = mag > 10;
  skillAim.cancel = mag < AIM_DEADZONE;
  if (skillAim.shape === 'line' && mag >= AIM_DEADZONE) {
    skillAim.aim = screenDragToAim(dx, dy);
  }
  refreshSkillAimPreview();
}

function cancelSkillAim() {
  if (!skillAim.active) return;
  ui.skills[skillAim.slot]?.classList.remove('aiming');
  skillAim.active = false;
  skillAim.pointerId = null;
  skillAimFx.hide();
  setSkillAimHint(false);
}

function confirmSkillAim() {
  if (!skillAim.active) return;
  const slot = skillAim.slot;
  const aim = skillAim.aim;
  // 点按未拖出：仍释放（用当前朝向）；拖出后再收回死区：取消
  const shouldCancel = skillAim.dragged && skillAim.cancel;
  cancelSkillAim();
  if (shouldCancel) {
    beep(90, 0.03);
    return;
  }
  const h = state.heroes[state.selected];
  if (!h?.alive) return;
  const sk = L.SKILLS[h.skills?.[slot]];
  const cd = Math.max(0, (h.cds?.[slot] || 0) - state.tick);
  if (cd > 0 || h.mana < (sk?.mana || 0)) { beep(90, 0.03); return; }
  send({ type: 'skill', slot, aim });
  beep(520 + slot * 40, 0.06);
}

function pressSkill(slot, learnOnly) {
  const h = state.heroes[state.selected];
  if (!h?.alive) {
    showDenyToast('主控倒地，无法施法');
    return;
  }
  const lv = h.skillLv?.[slot] || 0;
  if (learnOnly || lv <= 0) {
    if ((h.skillPts || 0) > 0) { send({ type: 'learn', slot }); beep(480, 0.05); }
    else showDenyToast(learnOnly ? '没有技能点' : '技能尚未习得');
    return;
  }
  beginSkillAim(slot, { fromKey: true, x: innerWidth * 0.75, y: innerHeight * 0.7 });
}

ui.skills.forEach((btn, slot) => {
  if (!btn) return;
  btn.addEventListener('pointerdown', (e) => {
    if (e.target.classList?.contains('plus')) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    unlockAudio();
    if (!running) begin();
    if (skillAim.active && skillAim.slot === slot) return;
    if (skillAim.active) cancelSkillAim();
    beginSkillAim(slot, { pointerId: e.pointerId, x: e.clientX, y: e.clientY });
    try { btn.setPointerCapture?.(e.pointerId); } catch {}
  }, { capture: true });
  btn.addEventListener('pointermove', (e) => {
    if (!skillAim.active || skillAim.slot !== slot) return;
    if (skillAim.pointerId != null && e.pointerId !== skillAim.pointerId) return;
    updateSkillAimPointer(e.clientX, e.clientY);
  });
  const endAim = (e) => {
    if (!skillAim.active || skillAim.slot !== slot) return;
    if (skillAim.pointerId != null && e.pointerId !== skillAim.pointerId) return;
    updateSkillAimPointer(e.clientX, e.clientY);
    confirmSkillAim();
  };
  btn.addEventListener('pointerup', endAim);
  btn.addEventListener('pointercancel', () => cancelSkillAim());
  const plus = btn.querySelector('.plus');
  plus?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    unlockAudio();
    if (!running) begin();
    pressSkill(slot, true);
  });
});

addEventListener('pointermove', (e) => {
  if (!skillAim.active) return;
  if (skillAim.fromKey) {
    updateSkillAimPointer(e.clientX, e.clientY);
    return;
  }
  if (skillAim.pointerId != null && e.pointerId !== skillAim.pointerId) return;
  updateSkillAimPointer(e.clientX, e.clientY);
});
addEventListener('pointerup', (e) => {
  if (!skillAim.active || skillAim.fromKey) return;
  if (skillAim.pointerId != null && e.pointerId !== skillAim.pointerId) return;
  updateSkillAimPointer(e.clientX, e.clientY);
  confirmSkillAim();
});
bindTap(ui.btnCraft, () => goInteractable('forge'));
bindTap(ui.btnShop, () => goInteractable('shop'));
bindTap(document.getElementById('btn-stop'), () => { send({ type: 'stop' }); beep(160, 0.04); });
bindTap(ui.btnHero, () => openHeroPanel(state?.selected));
bindTap(ui.btnBag, () => openBag());
bindTap(ui.btnRecall, () => { send({ type: 'recall' }); beep(280, 0.05); });
bindTap(ui.btnLeave, () => { requestLeaveChapter(); beep(240, 0.04); });
bindPanelButton(ui.bagClose, () => hideBag());
bindPanelButton(ui.heroPanelClose, () => hideHeroPanel());
ui.heroPanel?.querySelectorAll?.('.tippable')?.forEach((el) => {
  bindHeroTip(el, el.dataset.tipTitle, el.dataset.tipBody);
});
ui.heroPanel?.addEventListener('pointerdown', (ev) => {
  if (ev.target?.closest?.('.tippable,.stat-ico,.sk-ico,.hero-tipboard')) return;
  hideHeroTipboard();
});
bindPanelButton(ui.journalClose, () => hideJournal());
bindPanelButton(ui.mapPanelClose, () => hideMapPanel());
bindTap(ui.minimapBtn, () => {
  if (lobbyActive) return;
  if (!running) begin();
  if (ui.mapPanel && !ui.mapPanel.hidden) hideMapPanel();
  else openMapPanel();
});
function openQuestJournalFromHud(e) {
  e.preventDefault();
  e.stopPropagation();
  unlockAudio();
  if (lobbyActive) return;
  if (!running) begin();
  openJournal();
}
ui.quest?.addEventListener('pointerdown', openQuestJournalFromHud);
ui.sideQuest?.addEventListener('pointerdown', openQuestJournalFromHud);

const SKILL_KEYS = { q: 0, f: 1, r: 2, t: 3 };

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (lobbyActive) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      beginFromLobby();
    }
    return;
  }
  if (!running) begin();
  if (!running || state.result) return;
  const k = e.key.toLowerCase();
  if (k === 'escape' && skillAim.active) {
    cancelSkillAim();
    return;
  }
  if (k === 'escape' && ui.mapPanel && !ui.mapPanel.hidden) {
    hideMapPanel();
    return;
  }
  if (k === 'escape' && !state.dialogue && !state.cutscene && !state.panel) {
    requestLeaveChapter();
    return;
  }
  // 主控切换仅左侧队伍栏，不用数字键切人
  if (k in SKILL_KEYS) {
    const slot = SKILL_KEYS[k];
    if (skillAim.active && skillAim.slot === slot) return;
    if (skillAim.active) cancelSkillAim();
    beginSkillAim(slot, {
      fromKey: true,
      pointerId: 'key:' + k,
      x: e.clientX || innerWidth * 0.72,
      y: e.clientY || innerHeight * 0.68,
    });
    return;
  }
  if (k === 'e') { send({ type: 'interact' }); beep(330, 0.05); }
  if (k === 'c') goInteractable('forge');
  if (k === 'b') goInteractable('shop');
  if (k === 'i') openBag();
  if (k === 'p') openHeroPanel(state?.selected);
  if (k === 'j' || k === 'l') openJournal();
  if (k === 'm') {
    if (ui.mapPanel && !ui.mapPanel.hidden) hideMapPanel();
    else openMapPanel();
  }
  if (k === 'g') { send({ type: 'recall' }); beep(280, 0.05); }
  if (k === 'h') {
    const first = listQuickConsumables()[0];
    if (first) send({ type: 'use', itemId: first.id });
  }
  if (k === 'x') send({ type: 'stop' });
  if (k === ' ') {
    const h = state.heroes[state.selected];
    const foe = nearestEnemyToHero(h, 10);
    if (foe) send({ type: 'attack', targetId: foe.id });
  }
});

addEventListener('keyup', (e) => {
  if (!skillAim.active || !skillAim.fromKey) return;
  const k = e.key.toLowerCase();
  if (!(k in SKILL_KEYS)) return;
  if (SKILL_KEYS[k] !== skillAim.slot) return;
  // 键盘：未拖出死区也释放（用当前瞄准/朝向）
  skillAim.cancel = false;
  confirmSkillAim();
});

addEventListener('mousemove', (e) => {
  if (!skillAim.active || !skillAim.fromKey) return;
  updateSkillAimPointer(e.clientX, e.clientY);
});

function unlockAudio() {
  if (audio.unlock()) audioCtx = audio.kit.ctx;
}
function beep(freq, dur) { audio.cue('ui', { freq, dur, force: true }); }
function playCue(kind, freq, dur) {
  // freq/dur 是老调用点的微调参数，AudioDirector 会当成覆盖值处理
  audio.cue(kind, freq != null || dur != null ? { freq, dur } : {});
}

ui.mute.onclick = () => {
  muted = audio.toggleMute();
  ui.mute.textContent = muted ? '🔇' : '🔊';
};

/**
 * 结算页激励视频：看完了才发金币，没看完/没宿主一律不发。
 * 奖励数额由 logic.grantAdReward 决定（按击杀折算），客户端不自己算钱。
 */
ui.adBonus?.addEventListener('click', async () => {
  if (!state?.result || state._adReward || ui.adBonus.disabled) return;
  ui.adBonus.disabled = true;
  const prev = ui.adBonus.textContent;
  ui.adBonus.textContent = '广告加载中…';
  const r = await revenue.rewarded('result_gold');
  if (!r.ok) {
    ui.adBonus.disabled = false;
    ui.adBonus.textContent = prev;
    showDenyToast(r.skipped ? '订阅用户已免广告，奖励直接记在结算里' : (r.reason === 'not-finished' ? '广告没看完，奖励没发' : '广告暂时不可用'));
    return;
  }
  const got = L.grantAdReward(state, 'gold');
  if (!got.ok) {
    ui.adBonus.disabled = false;
    ui.adBonus.textContent = prev;
    return;
  }
  beep(660, 0.12);
  showAchToast(`广告奖励：金币 +${got.amount}`);
  ui.adBonus.textContent = `已领取 金币 +${got.amount}`;
  persistCheckpoint();
});

/** 战报文案：短到能直接贴群里，不依赖平台分享 SDK */
let lastReport = null;
function reportText() {
  const g = lastReport || (state ? L.gradeRun(state) : null);
  if (!g) return '';
  const diff = state?._diffName || state?._diffShort || '';
  const waveLine = state?.breakout ? `突围第 ${state.breakout.wave | 0} 波` : '';
  return [
    `《猩红之约》战报 · 评级 ${g.grade}（评分 ${g.score}）`,
    `${g.lines.join(' / ')}`,
    `${waveLine || `第${state?.chapter ?? 1}章`}${diff ? ` · ${diff}` : ''}`,
  ].join('\n');
}

ui.cardShare?.addEventListener('click', async () => {
  const text = reportText();
  if (!text) return;
  const g = lastReport || {};
  // 分享文案的公共部分走 balance.share（标题前缀 / 话题标签 / 板块），三家平台共用一套
  const S = L.BALANCE?.share || {};
  const tags = Array.isArray(S.tags) ? S.tags.join(' ') : '';
  // 先走平台分享（虎扑发帖 / 微信卡片 / 抖音分享），拿不到宿主再退回复制
  const share = await bridge.share({
    title: `${S.titlePrefix || '《猩红之约》战报'} · 评级 ${g.grade || ''} · ${g.score | 0} 分`,
    text: tags ? `${text}\n\n${tags}` : text,
    query: `from=report&grade=${encodeURIComponent(g.grade || '')}&board=${encodeURIComponent(S.board || '')}`,
  });
  if (share.ok && share.channel === 'clipboard') {
    showAchToast('战报已复制，去群里发一条吧');
  } else if (share.ok) {
    showAchToast(share.channel === 'host-post' ? '战报已发到社区' : '已唤起分享');
  } else {
    showAchToast(text.replace(/\n/g, ' · '));
  }
  bridge.track('report_share', {
    grade: g.grade || '', score: g.score | 0, channel: share.channel || '', ok: !!share.ok,
  });
});

function cpProgressScore(cp) {
  if (!cp) return 0;
  const flags = metaCampaignFlags(cp);
  let s = 0;
  if (flags.ch1Done) s += 10;
  if (flags.ch2Done) s += 20;
  if (flags.ch3Done) s += 40;
  if (flags.ch4Done) s += 80;
  if (cp.v >= 4) s += 5;
  if (typeof cp.chapter === 'number') s += cp.chapter;
  else if (cp.chapter === 'lab') s += 0.5;
  const score = cp.profile?.score ?? cp.score ?? 0;
  s += Math.min(99, (score | 0) / 100);
  return s;
}

function normalizeSave(raw) {
  if (!raw) return null;
  if (raw.v >= 4 && raw.profile && raw.campaign) return raw;
  if (raw.v === 1 || raw.v === 2 || raw.v === 3) return L.migrateToMeta(raw);
  return null;
}

async function loadBest() {
  let sdkBest = 0;
  let localBest = 0;
  const storage = getSdk()?.storage;
  if (storage?.getJson) { try { sdkBest = Number(await storage.getJson('best', 0)) || 0; } catch {} }
  try { localBest = +localStorage.getItem(STORE) || 0; } catch {}
  return Math.max(sdkBest, localBest);
}
async function saveBest(best) {
  const storage = getSdk()?.storage;
  // Studio 预览的 SDK storage 常随刷新清空；必须同时落 localStorage
  if (storage?.setJson) { try { await storage.setJson('best', best); } catch {} }
  try { localStorage.setItem(STORE, String(best)); } catch {}
}
async function loadSavedCheckpoint() {
  let sdkMeta = null;
  let localMeta = null;
  let sdkCp = null;
  let localCp = null;
  const storage = getSdk()?.storage;
  if (storage?.getJson) {
    try { sdkMeta = await storage.getJson(STORE_META, null); } catch {}
    try { sdkCp = await storage.getJson(STORE_CP, null); } catch {}
  }
  try { localMeta = JSON.parse(localStorage.getItem(STORE_META) || 'null'); } catch {}
  try { localCp = JSON.parse(localStorage.getItem(STORE_CP) || 'null'); } catch {}
  const candidates = [sdkMeta, localMeta, sdkCp, localCp]
    .map(normalizeSave)
    .filter(Boolean);
  if (!candidates.length) return null;
  candidates.sort((a, b) => cpProgressScore(b) - cpProgressScore(a));
  return candidates[0];
}
async function saveCheckpoint(cp) {
  if (!cp) return;
  const meta = normalizeSave(cp) || cp;
  const storage = getSdk()?.storage;
  // 双写 Meta v4；旧键同步一份兼容
  if (storage?.setJson) {
    try { await storage.setJson(STORE_META, meta); } catch {}
    try { await storage.setJson(STORE_CP, meta); } catch {}
  }
  try { localStorage.setItem(STORE_META, JSON.stringify(meta)); } catch {}
  try { localStorage.setItem(STORE_CP, JSON.stringify(meta)); } catch {}
}
function persistCheckpoint() {
  if (!state.checkpointDirty || !state.checkpoint) return;
  state.checkpointDirty = false;
  saveCheckpoint(state.checkpoint);
}

/** 调试：解锁到第 N 章（含 N），并立刻落盘。例：__omGame.debugUnlock(3) */
function debugUnlock(throughChapter = 2) {
  // 1–4：解锁到该章；5：四章全通并解锁噩梦
  const n = Math.max(1, Math.min(5, Number(throughChapter) || 2));
  const base = L.setup({ tick: 0 }, ['player-1']);
  if (savedCp) L.applyMetaProfile(base, savedCp);
  const flags = { ...(metaCampaignFlags(savedCp) || {}) };
  if (n >= 2) { flags.ch1Done = true; flags.boss1 = true; }
  if (n >= 3) { flags.ch2Done = true; flags.boss2 = true; }
  if (n >= 4) { flags.ch3Done = true; flags.boss3 = true; }
  if (n >= 5) { flags.ch4Done = true; flags.boss4 = true; }
  base.flags = { ...(base.flags || {}), ...flags };
  base._metaCampaign = { ...flags, inProgress: null };
  base.gold = Math.max(base.gold | 0, 40);
  base.wood = Math.max(base.wood | 0, 4);
  base.bag = { ...(base.bag || {}), potion: Math.max(base.bag?.potion | 0, 2) };
  if (!base._metaProfile) base._metaProfile = {};
  const unlocked = ['normal'];
  const highestClear = { ...(base._metaProfile.highestClear || {}) };
  if (n >= 2) highestClear['1'] = highestClear['1'] || 'normal';
  if (n >= 3) highestClear['2'] = highestClear['2'] || 'normal';
  if (n >= 4) highestClear['3'] = highestClear['3'] || 'normal';
  if (n >= 5) {
    highestClear['4'] = highestClear['4'] || 'normal';
    unlocked.push('nightmare');
  }
  base._metaProfile.unlockedDifficulties = unlocked;
  base._metaProfile.highestClear = highestClear;
  const cp = L.exportCheckpoint(base);
  // 章号设为已通关的最高正式章，大厅聚焦；进未通关章仍是「进入」
  cp.chapter = Math.min(Math.max(1, n - 1), 4);
  if (cp.campaign) cp.campaign.inProgress = null;
  savedCp = cp;
  saveCheckpoint(cp);
  if (lobbyActive) showLobby();
  console.info('[scarlet-oath] debugUnlock', n, 'flags', {
    ch1Done: !!flags.ch1Done, ch2Done: !!flags.ch2Done, ch3Done: !!flags.ch3Done, ch4Done: !!flags.ch4Done,
    unlocked,
  });
  return { throughChapter: n, chapter: cp.chapter, flags: { ...flags }, unlocked, v: cp.v };
}

function debugClearSave() {
  savedCp = null;
  const storage = getSdk()?.storage;
  if (storage?.setJson) {
    try { storage.setJson(STORE_CP, null); } catch {}
    try { storage.setJson(STORE_META, null); } catch {}
    try { storage.setJson('best', 0); } catch {}
  }
  try { localStorage.removeItem(STORE_CP); } catch {}
  try { localStorage.removeItem(STORE_META); } catch {}
  try { localStorage.removeItem(STORE); } catch {}
  bestScore = 0;
  if (state) state.best = 0;
  if (lobbyActive) showLobby();
  console.info('[scarlet-oath] save cleared');
  return true;
}

function debugGetSave() {
  let localMeta = null;
  let localCp = null;
  try { localMeta = JSON.parse(localStorage.getItem(STORE_META) || 'null'); } catch {}
  try { localCp = JSON.parse(localStorage.getItem(STORE_CP) || 'null'); } catch {}
  return {
    memory: savedCp,
    localStorage: localMeta || localCp,
    unlocked: {
      1: chapterUnlocked(1),
      2: chapterUnlocked(2),
      3: chapterUnlocked(3),
      4: chapterUnlocked(4),
    },
    cleared: {
      1: chapterCleared(1, savedCp),
      2: chapterCleared(2, savedCp),
      3: chapterCleared(3, savedCp),
      4: chapterCleared(4, savedCp),
    },
  };
}

function signalGameplayStart() {
  if (gameplaySignaled) return;
  gameplaySignaled = true;
  try { getSdk()?.lifecycle?.gameplayStart?.(); } catch {}
}
function signalGameplayStop() {
  if (!gameplaySignaled) return;
  gameplaySignaled = false;
  try { getSdk()?.lifecycle?.gameplayStop?.(); } catch {}
}

let continueMode = false;
let lobbyPickBreakout = false;
function beginFromLobby() {
  unlockAudio();
  if (!lobbyPickLab && !lobbyPickBreakout && !chapterUnlocked(lobbyChapter)) { beep(90, 0.03); return; }
  const wantLab = lobbyPickLab;
  const wantBreakout = lobbyPickBreakout;
  const inProg = savedCp?.campaign?.inProgress;
  const wantContinue = !wantLab && !!inProg && inProg.chapterId === lobbyChapter
    && !chapterCleared(lobbyChapter, savedCp)
    && (!inProg.difficulty || inProg.difficulty === lobbyDifficulty);
  const wantContinueLab = wantLab && savedCp?.chapter === 'lab';
  hideLobby();
  hideBag(); hideHeroPanel(); hideJournal(); hideMapPanel(); hideHelp(); hideBadgeWall();
  ui.card.hidden = true;

  if (wantContinue || wantContinueLab) {
    state = L.loadCheckpoint(ctx, ['player-1'], savedCp);
  } else if (wantBreakout) {
    state = L.setup(ctx, ['player-1']);
    if (savedCp) L.applyMetaProfile(state, savedCp);
    L.startBreakout(state, { difficulty: 'normal' });
    bridge.track('breakout_start', {});
  } else if (wantLab) {
    state = L.setup(ctx, ['player-1']);
    if (savedCp) L.applyMetaProfile(state, savedCp);
  } else if (typeof lobbyChapter === 'number' && chapterUnlocked(lobbyChapter)) {
    if (!difficultyUnlocked(lobbyDifficulty, savedCp)) lobbyDifficulty = 'normal';
    state = L.setup(ctx, ['player-1']);
    const cleared = chapterCleared(lobbyChapter, savedCp);
    L.startChapter(state, lobbyChapter, {
      preserveProfile: !!savedCp,
      cleared,
      meta: savedCp || undefined,
      difficulty: lobbyDifficulty,
    });
  } else {
    beep(90, 0.03);
    return;
  }
  // setup / loadCheckpoint 后 serial 可能远小于上一局的 seenEvent
  seenEvent = 0;
  hydrateBloodSeal();
  syncAudioScene(true);
  bridge.track('chapter_start', {
    chapter: String(state.chapter),
    difficulty: String(state.difficulty || ''),
    resumed: !!(wantContinue || wantContinueLab),
    tier: perf.name,
  });
  fxRoot.visible = true;
  state.best = Math.max(state.best || 0, bestScore || 0);
  running = true;
  paused = false;
  ended = false;
  continueMode = false;
  // Q5：旁白默认自动翻页（老逻辑默认关，等于每句都要点一次）
  try { state.cutAuto = localStorage.getItem(STORE_CUT_AUTO) !== '0'; } catch { state.cutAuto = true; }
  const autoPlay = isAutoPlayEnv();
  if (autoPlay) {
    // 无头验收：跳过开场演出/引导，直接可移动
    state._playCuts = false;
    state.cutscene = null;
    state._cutQueue = [];
    state._pendingCut = null;
    state.dialogue = null;
    state.cutAuto = true;
    markCoach();
    hideCoach();
    hideModal();
  } else {
    L.enableCinematics(state);
    syncCutsceneUi();
    const isFreshFormal = !lobbyPickLab && typeof lobbyChapter === 'number' && !wantContinue;
    if (isFreshFormal && lobbyChapter === 1 && !coachSeen() && !state.cutscene) startCoach();
    else hideCoach();
    if (state.dialogue) openModal(state.dialogue);
  }
  if (!hostPaused) signalGameplayStart();
  stick.setPaused?.(false);
  beep(480, 0.05);
}

function begin() {
  // 兼容旧入口 / 摇杆首次输入：走战役主界面当前选中章
  if (lobbyActive || !running) {
    beginFromLobby();
    return;
  }
  if (state.result) {
    continueMode = false;
    showLobby();
  }
}
ui.btn.onclick = () => { showLobby(); };
ui.continueBtn?.addEventListener('click', () => {
  if (state.result === 'win' && state.chapter === 1 && state.flags?.ch1Done) {
    beginChapter2FromWin();
    return;
  }
  if (state.result === 'win' && state.chapter === 2 && state.flags?.ch2Done) {
    beginChapter3FromWin();
    return;
  }
  if (state.result === 'win' && state.chapter === 3 && state.flags?.ch3Done) {
    beginChapter4FromWin();
    return;
  }
  showLobby();
});
ui.lobbyPlay?.addEventListener('click', () => beginFromLobby());
ui.lobbyBreakout?.addEventListener('click', () => {
  lobbyPickBreakout = true;
  lobbyPickLab = false;
  beginFromLobby();
  lobbyPickBreakout = false;
});
ui.lobbyLab = document.getElementById('lobby-lab');
ui.lobbyLab?.addEventListener('click', () => { selectLobbyLab(); beep(320, 0.03); });
// 训练场是开发期系统回归口，正式版不露出；要进用 ?lab=1
try {
  if (ui.lobbyLab && new URL(location.href).searchParams.get('lab') !== '1') ui.lobbyLab.hidden = true;
} catch {}

/** 大厅钱包：血印余额 + 每日领取 + 订阅入口（订阅只在支持的平台露出） */
function renderLobbyWallet() {
  if (ui.lobbySeal) {
    const seal = readBloodSeal();
    const extra = revenue.subscribed ? ' · 订阅' : '';
    ui.lobbySeal.textContent = `血印 ${seal}${extra}`;
  }
  if (ui.lobbyDaily) {
    const d = revenue.dailyState();
    ui.lobbyDaily.textContent = d.claimed
      ? '今日已领'
      : (d.channel === 'sub' ? '领每日血印（订阅）' : '看广告领血印');
    ui.lobbyDaily.disabled = d.claimed;
    ui.lobbyDaily.hidden = !revenue.caps.ads && !revenue.subscribed;
  }
  if (ui.lobbySubBtn) {
    ui.lobbySubBtn.hidden = revenue.subscribed || !(revenue.caps.iap || revenue.caps.sub);
    ui.lobbySubBtn.textContent = '开通订阅';
  }
}

ui.lobbyDaily?.addEventListener('click', async (e) => {
  e.stopPropagation();
  unlockAudio();
  ui.lobbyDaily.disabled = true;
  const prev = ui.lobbyDaily.textContent;
  ui.lobbyDaily.textContent = '处理中…';
  const r = await revenue.claimDaily();
  if (r.ok) {
    addBloodSeal(r.amount);
    saveCheckpoint(savedCp);
    beep(680, 0.1);
    showAchToast(`每日血印 +${r.amount}`);
  } else if (r.already) {
    showDenyToast('今天已经领过了');
  } else {
    showDenyToast(r.reason === 'entitled' ? '订阅用户无需看广告' : '广告没看完，奖励没发');
  }
  renderLobbyWallet();
  if (!r.ok && !r.already) ui.lobbyDaily.textContent = prev;
});

ui.lobbySubBtn?.addEventListener('click', async (e) => {
  e.stopPropagation();
  if (revenue.subscribed) return;
  // 当前无版号、平台支付未接：走 simulateSubscription 的本地开通，权益落库后全流程可验
  const pay = await revenue.purchase('sub_month');
  if (pay.ok) return;
  const local = revenue.grantLocalSubscription(30);
  if (local.ok) {
    showAchToast('订阅已开通（本地模拟）· 去广告 + 每日 5 血印');
    bridge.track('sub_simulated', { platform: revenue.platform });
  }
  renderLobbyWallet();
});
ui.lobbyJournal = document.getElementById('lobby-journal');
ui.lobbyJournal?.addEventListener('click', (e) => {
  e.stopPropagation();
  // 大厅：用记事面板展示 Meta 出征日志
  if (!state) state = L.setup({ tick: 0 }, ['player-1']);
  if (savedCp) L.applyMetaProfile(state, savedCp);
  state.questLog = [
    { id: 'lobby_meta', status: 'current', section: 'main', text: '战役记事 · 出征与血契难度摘要' },
  ];
  const hc = savedCp?.profile?.highestClear || {};
  for (const id of [1, 2, 3, 4]) {
    const d = hc[String(id)] || hc[id];
    const label = L.Diff?.DIFFICULTIES?.[d]?.short;
    state.questLog.push({
      id: `hc_${id}`,
      status: label ? 'done' : 'todo',
      section: 'main',
      text: label ? `第${id}章最高难度：${label}` : `第${id}章尚未通关`,
    });
  }
  openJournal();
  beep(340, 0.04);
});
ui.lobbyBadges = document.getElementById('lobby-badges');
ui.lobbyBadges?.addEventListener('click', (e) => {
  e.stopPropagation();
  openBadgeWall();
  beep(360, 0.04);
});
ui.badgeClose?.addEventListener('click', () => hideBadgeWall());
ui.lobbyHelp?.addEventListener('click', (e) => { e.stopPropagation(); openHelp(); });
ui.openHelp?.addEventListener('click', (e) => { e.stopPropagation(); openHelp(); });
ui.helpBtn?.addEventListener('click', (e) => { e.stopPropagation(); openHelp(); });
ui.helpClose?.addEventListener('click', () => hideHelp());

/**
 * 新手引导：GuideKit 负责"做了什么才往下走"，这里只负责画到 #coach 面板。
 * 老的 9 条一口气翻完改成 5 个动作门控，玩家真做了就自动过，没做就一直等。
 */
let coachHot = null;
let guideEnabled = true;
const guide = new GuideKit({
  storage: {
    get: (k, fallback) => {
      try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? fallback; } catch { return fallback; }
    },
    set: (k, v) => {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
    },
  },
  onStep: (step, index, total) => {
    if (!ui.coach || !guideEnabled) return;
    ui.coach.hidden = false;
    ui.coachN.textContent = `${index + 1}/${total}`;
    ui.coachTitle.textContent = step.title;
    ui.coachText.textContent = step.text;
    ui.coachNext.textContent = index === total - 1 ? '知道了' : '下一条';
    if (coachHot) coachHot.classList.remove('coach-hot');
    coachHot = step.hot ? document.querySelector(step.hot) : null;
    coachHot?.classList.add('coach-hot');
    bridge.track('guide_step', { id: step.id, index });
  },
  onFinish: () => {
    if (coachHot) { coachHot.classList.remove('coach-hot'); coachHot = null; }
    if (ui.coach) ui.coach.hidden = true;
    awaitCoachAfterIntro = false;
    bridge.track('guide_finish', guide.progress());
  },
});

/** 给游戏动作打点：只有命中当前引导步骤才会推进 */
function guideSignal(name, payload) {
  if (guide.active) guide.notify(name, payload);
}

function coachSeen() {
  return guide.seen();
}
function markCoach() {
  guideEnabled = false;
  awaitCoachAfterIntro = false;
  if (!guide.completed) guide.skip();
}
function hideCoach() {
  if (coachHot) { coachHot.classList.remove('coach-hot'); coachHot = null; }
  if (ui.coach) ui.coach.hidden = true;
}
function isAutoPlayEnv() {
  try {
    if (navigator.webdriver) return true;
    const u = new URL(location.href);
    const v = u.searchParams.get('autostart') || u.searchParams.get('playtest');
    return v === '1' || v === 'true' || v === '';
  } catch {
    return false;
  }
}
function startCoach(force = false) {
  if (!force && isAutoPlayEnv()) { markCoach(); hideCoach(); return; }
  guideEnabled = true;
  if (!guide.start(force)) hideCoach();
}
ui.coachNext?.addEventListener('click', () => guide.next());
ui.coachSkip?.addEventListener('click', () => { markCoach(); hideCoach(); });

function hideHelp() { if (ui.help) ui.help.hidden = true; }
function openHelp() {
  hideBag();
  hideHeroPanel();
  hideJournal();
  hideMapPanel();
  hideBadgeWall();
  if (ui.help) ui.help.hidden = false;
}

const QUEST_TIPS = {
  gold: '打怪、开箱凑 40 金。点敌人锁定，摇杆移动会取消攻击。',
  kane: '往北走。点头像可以换主控，队友会自己跟上并战斗。',
  boss1: '头目会变阶段。重甲更抗物理，法术打重甲更疼。',
  dock: '去河畔船坞，备齐 6 木材后互动修理，会刷出小船。',
  gem: '靠近小船上船，驶向东岸孤岛，击败守卫拿神秘宝石；靠岸再互动下船。深水炸船会淹死。',
  tower: '靠近哨塔，点场景旁的「修塔」。需先拿到孤岛宝石；木材不够就先打怪。',
  advance: '本章完成。稍等或在提示里进入下一章，进度会存档。',
  craft: '按「匠」去铁匠。背包和身上的材料都能拿来合成。',
  orin: '找到奥林。智力英雄的普攻是法术，适合打重甲。',
  survive: '守在传送门旁。危急时按「召」回营地，但有冷却。',
  boss2: '领主血量下降会进入下一阶段，并叫来小怪。',
  win: '战役目标已经完成。',
};
function contextTip() {
  if (Object.values(state.heroes).some((h) => h.joined && h.downed)) return '有人倒地：队友走近，或回村庄牧师处救起。全灭超过 15 秒会失败。';
  const hero = state.heroes[state.selected];
  if ((hero?.attrPts || 0) > 0) return '有属性点：点角色卡右上 + 或底部「角」打开角色界面加点。';
  if ((hero?.skillPts || 0) > 0) return '有技能点：点灰色技能学习，或金色 + / 角色界面升级。大招要 4 级。';
  return QUEST_TIPS[state.quest?.key] || '点这里打开本章任务清单。';
}

function skillName(hero, slot) {
  const id = hero?.skills?.[slot];
  return L.SKILLS[id]?.name || '技能';
}

let bagSig = '';
let gearSig = '';
let partySig = '';
let heroPanelFocusId = null;
let heroPanelSig = '';
const ATTR_ROWS = [
  { id: 'str', name: '力量', ico: 'ico-str', tip: '每点力量提高攻击，并额外增加生命上限。加点时生命也会同步提升。' },
  { id: 'agi', name: '敏捷', ico: 'ico-agi', tip: '每点敏捷提高攻击与攻速。加点时攻速会同步提升。' },
  { id: 'int', name: '智力', ico: 'ico-int', tip: '每点智力提高攻击，并额外增加法力上限。加点时法力也会同步提升。' },
];
const COMBAT_ROWS = [
  { id: 'atk', name: '攻击', ico: 'ico-atk', tip: '综合攻击力：基础攻击 + 装备 + 增益 + 三维换算（力/敏/智）。' },
  { id: 'def', name: '防御', ico: 'ico-def', tip: '物理减伤相关防御。装备与增益会叠加到此数值。' },
  { id: 'asp', name: '攻速', ico: 'ico-asp', tip: '攻击速度。数值越高，普攻间隔越短。' },
  { id: 'spd', name: '移速', ico: 'ico-spd', tip: '战场移动速度。受装备、增益与祝福影响。' },
  { id: 'mdef', name: '魔抗', ico: 'ico-mdef', tip: '法术减伤。部分装备与护盾会提供魔抗。' },
  { id: 'armor', name: '护甲', ico: 'ico-armor', tip: '护甲类型：重甲更抗物理、怕法术；轻甲相反；中甲均衡。' },
];
let heroTipHideTimer = 0;

function hideHeroTipboard() {
  if (ui.heroTipboard) ui.heroTipboard.hidden = true;
  clearTimeout(heroTipHideTimer);
}

function showHeroTipboard(anchor, title, body) {
  const board = ui.heroTipboard;
  if (!board || !anchor) return;
  board.hidden = false;
  board.innerHTML = `<b>${title || ''}</b><p>${body || ''}</p>`;
  const ar = anchor.getBoundingClientRect();
  const bw = Math.min(240, Math.max(160, innerWidth * 0.42));
  board.style.width = `${bw}px`;
  let left = ar.right + 8;
  let top = ar.top;
  if (left + bw > innerWidth - 8) left = Math.max(8, ar.left - bw - 8);
  if (top + 120 > innerHeight - 8) top = Math.max(8, innerHeight - 140);
  board.style.left = `${left}px`;
  board.style.top = `${top}px`;
  clearTimeout(heroTipHideTimer);
  heroTipHideTimer = setTimeout(hideHeroTipboard, 3200);
}

function bindHeroTip(el, title, body) {
  if (!el) return;
  el.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    showHeroTipboard(el, title, body);
    beep(280, 0.02);
  });
}

function skillTipText(sk, hero) {
  if (!sk) return '此栏位没有技能。';
  const tick = L.meta?.tickRate || 20;
  const lines = [];
  if (sk.ult) lines.push('大招：需角色达到 4 级后学习。');
  if (sk.mana) lines.push(`耗蓝 ${sk.mana}`);
  if (sk.cd) lines.push(`冷却 ${(sk.cd / tick).toFixed(1)} 秒`);
  if (sk.dmg) lines.push(`基础伤害约 ${sk.dmg}${sk.school === 'magic' ? '（法术）' : '（物理）'}`);
  if (sk.range) lines.push(`射程 ${sk.range}`);
  if (sk.shape === 'line') lines.push('直线范围');
  else if (sk.shape === 'circle' || sk.shape === 'ally_circle') lines.push('圆形范围');
  if (sk.stun) lines.push(`眩晕 ${((sk.stun || 0) / tick).toFixed(1)} 秒`);
  if (!lines.length) lines.push('主动技能。升级可增强效果。');
  return lines.join('\n');
}

function shadeHex(hex, amt) {
  const h = String(hex || '#6a8').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return '#445566';
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function fillAvatarEl(el, hero, large) {
  if (!el || !hero) return;
  const color = hero.color || '#7ec8a0';
  el.className = 'avatar' + (large ? ' lg' : '');
  el.dataset.role = hero.role || 'none';
  el.style.setProperty('--av0', shadeHex(color, 36));
  el.style.setProperty('--av1', shadeHex(color, -48));
  const initial = (hero.name || '?').slice(0, 1);
  el.innerHTML = `<b>${initial}</b>`;
}
let bagSelectedId = null;
const SLOT_LABELS = { weapon: '武器', shield: '盾牌', armor: '护甲', boots: '靴子', ring: '戒指', relic: '徽记' };
const SLOT_SHORT = { weapon: '武', shield: '盾', armor: '甲', boots: '靴', ring: '戒', relic: '徽' };
const DOLL_ORDER = ['weapon', 'shield', 'armor', 'boots', 'ring', 'relic'];

function partyEquipSig() {
  return Object.values(state.heroes || {}).map((h) => `${h.id}:${JSON.stringify(h.equip || {})}`).join(';');
}

function itemAffixHint(id) {
  const raw = L.GAME_DATA?.()?.items?.[id];
  if (!raw?.affixes?.length) return '';
  return raw.affixes.map((a) => a.text).filter(Boolean).join(' · ');
}

function syncBagActions() {
  if (!ui.bagActions) return;
  const id = bagSelectedId;
  const it = id ? L.ITEMS[id] : null;
  const n = id ? (state.bag?.[id] || 0) : 0;
  if (!id || n <= 0 || !it) {
    ui.bagActions.hidden = true;
    bagSelectedId = null;
    return;
  }
  ui.bagActions.hidden = false;
  const ax = itemAffixHint(id);
  if (ui.bagSelName) ui.bagSelName.textContent = `${it.name} ×${n}${it.infinite ? ' · 无限' : ''}${ax ? ` · ${ax}` : ''}`;
  if (ui.bagActUse) {
    ui.bagActUse.hidden = !it.consumable;
    ui.bagActUse.onpointerdown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      send({ type: 'use', itemId: id });
    };
  }
  if (ui.bagActEq) {
    ui.bagActEq.hidden = !it.slot;
    ui.bagActEq.onpointerdown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      send({ type: 'equip', itemId: id, heroId: state.selected });
    };
  }
  if (ui.bagActSell) ui.bagActSell.hidden = true;
  // 血印重抽词条：只有带词条的装备才显示，价格与拒绝原因都由逻辑层判定
  if (ui.bagActReroll) {
    const hasAffix = !!it.affixes?.length;
    ui.bagActReroll.hidden = !hasAffix;
    if (hasAffix) {
      const cost = L.BALANCE?.meta?.rerollBloodSeal ?? 3;
      ui.bagActReroll.textContent = `重抽词条（${cost} 血印）`;
      ui.bagActReroll.onpointerdown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const before = readBloodSeal();
        send({ type: 'reroll', itemId: id, index: 0 });
        const got = state._metaProfile?.bloodSeal | 0;
        if (got < before) {
          beep(700, 0.1);
          showAchToast(`词条已重抽 · 剩余血印 ${got}`);
        } else {
          showDenyToast(`血印不足（需要 ${cost}，现有 ${before}）`);
        }
        renderBag(true);
      };
    }
  }
}
let consumeSig = '';

function listQuickConsumables() {
  const order = L.CONSUMABLE_ORDER || [];
  const rank = (id) => {
    const i = order.indexOf(id);
    return i < 0 ? 999 : i;
  };
  return Object.entries(state.bag || {})
    .filter(([id, n]) => n > 0 && L.ITEMS[id]?.consumable)
    .map(([id, n]) => ({ id, n, it: L.ITEMS[id] }))
    .sort((a, b) => {
      const ai = a.it?.infinite ? 0 : 1;
      const bi = b.it?.infinite ? 0 : 1;
      if (ai !== bi) return ai - bi;
      return rank(a.id) - rank(b.id);
    });
}

function renderConsumables() {
  if (!ui.consumables) return;
  const rows = listQuickConsumables();
  const sig = rows.map((r) => `${r.id}:${r.n}:${r.it?.infinite ? 1 : 0}`).join('|');
  if (sig === consumeSig) return;
  consumeSig = sig;
  ui.consumables.innerHTML = '';
  for (const row of rows) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'consume-btn' + (row.it?.infinite ? ' infinite' : '');
    const name = row.it?.name || row.id;
    const ico = `<span class="ico"><img src="${itemIcon(row.it || { id: row.id })}" alt=""></span>`;
    if (row.it?.infinite) {
      btn.innerHTML = `${ico}<span class="consume-txt"><b>${name}</b></span>`;
    } else {
      btn.innerHTML = `${ico}<span class="consume-txt"><b>${name}</b><small>×${row.n}</small></span>`;
    }
    btn.setAttribute('aria-label', row.it?.infinite ? name : `${name} ×${row.n}`);
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      send({ type: 'use', itemId: row.id });
      beep(300, 0.04);
    });
    ui.consumables.appendChild(btn);
  }
}

function hideBag() {
  if (ui.bag) ui.bag.hidden = true;
  bagSelectedId = null;
  if (ui.bagActions) ui.bagActions.hidden = true;
}
function hideHeroPanel() {
  if (ui.heroPanel) ui.heroPanel.hidden = true;
  hideHeroTipboard();
  heroPanelSig = '';
}
function hideJournal() { if (ui.journal) ui.journal.hidden = true; }
function hideMapPanel() { if (ui.mapPanel) ui.mapPanel.hidden = true; }
function hideBadgeWall() { if (ui.badgeWall) ui.badgeWall.hidden = true; }
let achToastTimer = 0;
function showAchToast(title) {
  if (!ui.achToast) return;
  ui.achToast.hidden = false;
  ui.achToast.textContent = `功绩 · ${title}`;
  clearTimeout(achToastTimer);
  achToastTimer = setTimeout(() => { if (ui.achToast) ui.achToast.hidden = true; }, 2800);
}
function openBadgeWall() {
  hideBag();
  hideHeroPanel();
  hideJournal();
  hideMapPanel();
  hideHelp();
  if (ui.badgeWall) ui.badgeWall.hidden = false;
  renderBadgeWall();
}
function renderBadgeWall() {
  if (!ui.badgeGrid) return;
  const profile = savedCp?.profile
    || state?._metaProfile
    || {};
  const rows = L.Ach?.wallRows?.(profile) || [];
  const equippedId = profile.equippedBadge || null;
  const eqMeta = equippedId ? L.Ach.badgeMeta(equippedId) : null;
  if (ui.badgeEquipped) {
    ui.badgeEquipped.textContent = eqMeta
      ? `展示徽章：${eqMeta.glyph} ${eqMeta.title}`
      : '展示徽章：尚未装备（点已解锁徽章装备）';
  }
  if (ui.badgeSeal) {
    ui.badgeSeal.textContent = `血印 ${profile.bloodSeal | 0} · 徽章 ${profile.badges?.length || 0}`;
  }
  ui.badgeGrid.innerHTML = '';
  for (const row of rows) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'badge-cell'
      + (row.unlocked ? ' unlocked' : ' locked')
      + (row.equipped ? ' equipped' : '');
    const glyph = row.badge?.glyph || '?';
    const tint = row.badge?.tint || '#c9a45a';
    const prog = row.need > 1 ? `${row.progress}/${row.need}` : (row.unlocked ? '已解锁' : '未达成');
    btn.innerHTML = `<span class="badge-glyph" style="color:${tint};border-color:${tint}88">${glyph}</span>`
      + `<b>${row.title}</b><small>${prog}</small>`;
    btn.title = row.desc;
    btn.addEventListener('click', () => {
      if (!row.unlocked || !row.badge) {
        beep(90, 0.03);
        return;
      }
      if (!savedCp) {
        savedCp = { v: 4, profile: { ...(state?._metaProfile || {}) }, campaign: {}, flags: {} };
      }
      if (!savedCp.profile) savedCp.profile = {};
      savedCp.profile = L.Ach.equipBadge(savedCp.profile, row.badge.id);
      if (state) {
        state._metaProfile = { ...(state._metaProfile || {}), ...savedCp.profile };
      }
      saveCheckpoint(savedCp);
      renderBadgeWall();
      beep(420, 0.04);
    });
    ui.badgeGrid.appendChild(btn);
  }
}
function openBag() {
  if (state.dialogue || state.cutscene || state.panel) return;
  hideHeroPanel();
  hideJournal();
  hideMapPanel();
  hideBadgeWall();
  bagSig = '';
  bagSelectedId = null;
  ui.bag.hidden = false;
  renderBagPanel();
  beep(360, 0.04);
}
function openHeroPanel(heroId) {
  if (!state || state.dialogue || state.cutscene || state.panel) return;
  const heroes = Object.values(state.heroes || {}).filter((h) => h.joined);
  if (!heroes.length) return;
  const id = heroId && state.heroes?.[heroId]?.joined ? heroId : (state.selected || heroes[0].id);
  heroPanelFocusId = id;
  hideBag();
  hideJournal();
  hideMapPanel();
  hideBadgeWall();
  heroPanelSig = '';
  if (ui.heroPanel) ui.heroPanel.hidden = false;
  renderHeroPanel();
  beep(360, 0.04);
}
function openJournal() {
  if (state.dialogue || state.cutscene || state.panel) return;
  hideBag();
  hideHeroPanel();
  hideMapPanel();
  hideBadgeWall();
  ui.journal.hidden = false;
  renderJournal();
  beep(340, 0.04);
}
function openMapPanel() {
  if (!state || state.dialogue || state.cutscene || state.panel) return;
  if (lobbyActive || !running || state.result) return;
  hideBag();
  hideHeroPanel();
  hideJournal();
  hideBadgeWall();
  hideHelp();
  if (ui.mapPanel) ui.mapPanel.hidden = false;
  guideSignal('map');
  drawMinimap();
  beep(340, 0.04);
}
function renderJournal() {
  if (!ui.journalList) return;
  const diff = L.Diff?.DIFFICULTIES?.[state.difficulty]?.short || '';
  ui.journalCh.textContent = `第 ${state.chapter} 章${diff ? ` · ${diff}` : ''} · 主线 / 支线 / 契约 / 挑战`;
  const rows = state.questLog || L.buildQuestLog(state);
  const questHtml = rows.map((r) => {
    const mark = r.status === 'done' ? '✓' : r.status === 'current' ? '►' : '○';
    const sec = r.section === 'contract'
      ? '<em class="sec">契约</em>'
      : r.section === 'challenge'
        ? '<em class="sec challenge">挑战</em>'
        : r.section === 'side'
          ? '<em class="sec side">支线</em>'
          : '';
    const cls = r.section === 'contract' ? ' contract'
      : r.section === 'challenge' ? ' challenge'
        : r.section === 'side' ? ' side' : '';
    return `<li class="${r.status}${cls}"><i>${mark}</i><span>${sec}${r.text}</span></li>`;
  }).join('');
  const log = (state._metaProfile?.journalLog || savedCp?.profile?.journalLog || []).slice(-12).reverse();
  const logHtml = log.length
    ? `<li class="journal-sep"><span>—— 出征日志 ——</span></li>`
      + log.map((e) => `<li class="done journal-log"><i>·</i><span>${e.text}</span></li>`).join('')
    : '';
  ui.journalList.innerHTML = questHtml + logHtml;
}

function drawMapOnto(ctx, w, h) {
  if (!ctx || !w || !h || !state) return;
  const ms = Math.max(0.9, Math.min(w / 168, h / 126));
  ctx.fillStyle = '#040608';
  ctx.fillRect(0, 0, w, h);
  const sx = w / L.config.W, sz = h / L.config.H;
  const terrain = state.terrain;
  if (terrain?.type) {
    const TILE = L.Terrain.TILE;
    for (let z = 0; z < terrain.H; z++) {
      for (let x = 0; x < terrain.W; x++) {
        const fogV = state.fog?.[`${x},${z}`] || 0;
        if (!fogV) continue;
        const t = terrain.type[z * terrain.W + x];
        if (t === TILE.WATER) ctx.fillStyle = fogV === 2 ? '#5a9ec8' : '#1a3048';
        else if (t === TILE.FOREST) ctx.fillStyle = fogV === 2 ? '#1e3a24' : '#0e1a12';
        else if (t === TILE.BLOCK) ctx.fillStyle = fogV === 2 ? '#5a5e5c' : '#2a2c2b';
        else ctx.fillStyle = fogV === 2 ? '#2a4a30' : '#142018';
        ctx.fillRect(x * sx, z * sz, Math.ceil(sx), Math.ceil(sz));
      }
    }
  } else {
    for (const key of Object.keys(state.fog || {})) {
      const [x, z] = key.split(',').map(Number);
      ctx.fillStyle = state.fog[key] === 2 ? '#2a4a30' : '#142018';
      ctx.fillRect(x * sx, z * sz, Math.ceil(sx), Math.ceil(sz));
    }
  }
  for (const it of state.interactives || []) {
    if (it.type === 'gate' && state.flags?.gateOpen) continue;
    if (it.type === 'rockfall' && state.flags?.rockCleared) continue;
    if (it.type === 'beacon' && state.flags?.fogCleared) continue;
    if (it.type === 'winch' && state.flags?.bridgeFixed) continue;
    if (it.type === 'seal' && state.flags?.sealOpen) continue;
    if (it.type === 'elevator' && state.flags?.elevatorOpen) continue;
    if (it.type === 'pump' && state.flags?.floodDrained) continue;
    if (it.type === 'cage' && state.flags?.cageOpen) continue;
    if (it.type === 'lever' && state.flags?.moatOpen) continue;
    if (it.type === 'blood_door' && state.flags?.sanctumOpen) continue;
    if (it.type === 'mark' && ((it.wing === 'left' && state.flags?.leftMark) || (it.wing === 'right' && state.flags?.rightMark))) continue;
    if (it.type === 'pillar' && (it.broken || state.flags?.pillarBroken)) continue;
    const cell = `${Math.floor(it.x)},${Math.floor(it.z)}`;
    if (!state.fog?.[cell] && it.type !== 'gate' && it.type !== 'rockfall' && it.type !== 'beacon' && it.type !== 'winch' && it.type !== 'seal'
      && it.type !== 'elevator' && it.type !== 'pump' && it.type !== 'cage'
      && it.type !== 'lever' && it.type !== 'mark' && it.type !== 'blood_door' && it.type !== 'pillar'
      && it.type !== 'race_hub' && it.type !== 'contract_board') continue;
    if (it.type === 'gate') {
      ctx.fillStyle = '#d4a017';
      ctx.fillRect(it.x * sx - 4 * ms, it.z * sz - 2 * ms, 8 * ms, 4 * ms);
      continue;
    }
    if (it.type === 'rockfall') {
      ctx.fillStyle = '#8a8e88';
      ctx.fillRect(it.x * sx - 3 * ms, it.z * sz - 3 * ms, 6 * ms, 6 * ms);
      continue;
    }
    if (it.type === 'race_hub') {
      const fac = it.faction || L.RaceHub?.factionOfKit?.(it.kitId) || 'neutral';
      ctx.fillStyle = L.RaceHub?.FACTION_MINIMAP?.[fac] || '#c9a45a';
      ctx.beginPath();
      ctx.arc(it.x * sx, it.z * sz, 2.6 * ms, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = it.type === 'forge' ? '#c9a45c'
      : it.type === 'contract_board' ? '#88c0a8'
        : it.type === 'contract_totem' ? '#e07090'
          : it.type === 'challenge_gate' ? '#ffab91'
            : it.type === 'portal' ? '#7ec8ff' : it.type === 'crate' ? '#c45c5c' : '#6a8f6a';
    ctx.fillRect(it.x * sx - 1.5 * ms, it.z * sz - 1.5 * ms, 3 * ms, 3 * ms);
  }
  // W3：交战/侦察后才常亮聚落点，防信息过载
  for (const camp of state.camps || []) {
    if (!(camp.revealed || state.revealedCampIds?.[camp.id])) continue;
    ctx.fillStyle = camp.alive ? '#a06040' : '#6a5040';
    ctx.fillRect(camp.x * sx - 1.5 * ms, camp.z * sz - 1.5 * ms, 3 * ms, 3 * ms);
  }
  if (state.scoutMark && (state.tick || 0) < (state.scoutMark.until || 0)) {
    const breath = 0.5 + 0.5 * Math.sin(performance.now() / 280);
    ctx.beginPath();
    ctx.arc(state.scoutMark.x * sx, state.scoutMark.z * sz, (4 + breath * 2) * ms, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 193, 7, ${0.35 + breath * 0.45})`;
    ctx.lineWidth = 2 * ms;
    ctx.stroke();
  }
  for (const e of state.enemies || []) {
    if (!e.alive) continue;
    const cell = `${Math.floor(e.x)},${Math.floor(e.z)}`;
    if (!state.fog?.[cell]) continue;
    ctx.fillStyle = e.boss ? '#ff6b4a' : '#c45c5c';
    ctx.beginPath();
    ctx.arc(e.x * sx, e.z * sz, (e.boss ? 3 : 2) * ms, 0, Math.PI * 2);
    ctx.fill();
  }
  // 支线次级标记（青色，不抢主线黄标）
  const sm = state.sideMarker;
  if (sm && Number.isFinite(sm.x) && Number.isFinite(sm.z)) {
    const breath = 0.5 + 0.5 * Math.sin(performance.now() / 420);
    const cx = sm.x * sx;
    const cy = sm.z * sz;
    ctx.beginPath();
    ctx.arc(cx, cy, (4 + breath * 2.5) * ms, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(100, 210, 220, ${0.3 + breath * 0.4})`;
    ctx.lineWidth = 2 * ms;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 2.4 * ms, 0, Math.PI * 2);
    ctx.fillStyle = '#64d2dc';
    ctx.fill();
  }
  // 当前主线任务点：无视迷雾，呼吸闪烁标记
  const m = state.quest?.marker;
  if (m && Number.isFinite(m.x) && Number.isFinite(m.z)) {
    const breath = 0.5 + 0.5 * Math.sin(performance.now() / 380);
    const cx = m.x * sx;
    const cy = m.z * sz;
    const r = (5 + breath * 3.5) * ms;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3 * ms, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,224,130,${0.25 + breath * 0.45})`;
    ctx.lineWidth = 2 * ms;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2 * ms, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe082';
    ctx.fill();
    ctx.strokeStyle = '#f0c36a';
    ctx.lineWidth = 1.5 * ms;
    ctx.strokeRect(cx - 5 * ms, cy - 5 * ms, 10 * ms, 10 * ms);
  }
  for (const boat of state.vehicles || []) {
    if (!boat.alive) continue;
    ctx.fillStyle = '#7ec8ff';
    ctx.fillRect(boat.x * sx - 2 * ms, boat.z * sz - 1.2 * ms, 4 * ms, 2.4 * ms);
  }
  for (const hero of Object.values(state.heroes || {})) {
    if (!hero.joined) continue;
    ctx.fillStyle = hero.alive ? (hero.id === state.selected ? '#f0c36a' : hero.color || '#8dffb0') : '#666';
    ctx.beginPath();
    ctx.arc(hero.x * sx, hero.z * sz, (hero.id === state.selected ? 3.5 : 2.2) * ms, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMinimap() {
  if (mmap && ui.minimap) drawMapOnto(mmap, ui.minimap.width, ui.minimap.height);
  if (ui.mapPanel && !ui.mapPanel.hidden && mmapLarge && ui.mapLarge) {
    drawMapOnto(mmapLarge, ui.mapLarge.width, ui.mapLarge.height);
  }
}

function renderBagPanel() {
  if (!ui.bag || ui.bag.hidden) return;
  const hero = state.heroes[state.selected];
  const eq = hero?.equip || L.emptyEquip();
  if (ui.bagPts) ui.bagPts.textContent = hero?.skillPts ? `技能点 ${hero.skillPts}` : '';
  const sig = JSON.stringify(state.bag) + '|' + partyEquipSig() + '|' + state.gold + '|' + state.selected + '|' + (hero?.skillPts || 0) + '|' + bagSelectedId;
  if (sig === bagSig) return;
  bagSig = sig;

  if (ui.equipHeroName) {
    const armorName = ({ heavy: '重甲', medium: '中甲', unarmored: '轻甲' })[L.unitPower(hero || {}, eq).armor] || '';
    ui.equipHeroName.textContent = hero ? `${hero.name} · ${armorName}` : '—';
  }
  if (ui.equipDoll) {
    ui.equipDoll.innerHTML = '';
    for (const slot of DOLL_ORDER) {
      const id = eq[slot];
      const it = id ? L.ITEMS[id] : null;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'equip-slot' + (id ? '' : ' empty');
      const ax = id ? itemAffixHint(id) : '';
      const ico = id ? itemIcon(it || { id }) : slotIcon(slot);
      b.innerHTML = `<span class="ico${id ? '' : ' ghost'}"><img src="${ico}" alt=""></span><b>${it ? it.name.slice(0, 5) : SLOT_LABELS[slot]}</b>`;
      b.title = it ? `${it.name}${ax ? `（${ax}）` : ''}（点此卸下）` : `${SLOT_LABELS[slot]}空槽`;
      b.disabled = !id;
      if (id) bindPanelButton(b, () => send({ type: 'unequip', slot, heroId: state.selected }));
      ui.equipDoll.appendChild(b);
    }
  }
  if (ui.equipStats && hero) {
    const pow = L.unitPower(hero, eq);
    ui.equipStats.textContent = `攻 ${pow.atk.toFixed(0)} · 防 ${pow.def.toFixed(0)} · 移速 ${pow.spd.toFixed(2)}`;
  }

  const entries = Object.entries(state.bag || {}).filter(([, n]) => n > 0);
  if (bagSelectedId && !(state.bag?.[bagSelectedId] > 0)) bagSelectedId = null;
  const capacity = L.BAG_CAPACITY || 30;
  if (ui.bagGrid) {
    ui.bagGrid.innerHTML = '';
    for (let i = 0; i < capacity; i++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      const entry = entries[i];
      if (!entry) {
        cell.className = 'bag-cell empty';
        cell.textContent = '';
        cell.disabled = true;
        ui.bagGrid.appendChild(cell);
        continue;
      }
      const [id, n] = entry;
      const it = L.ITEMS[id];
      cell.className = 'bag-cell filled' + (bagSelectedId === id ? ' selected' : '');
      cell.innerHTML = `<span class="ico"><img src="${itemIcon(it || { id })}" alt=""></span><small>${(it?.name || id).slice(0, 4)}</small>${it?.infinite ? '' : `<span class="qty">${n}</span>`}`;
      const ax = itemAffixHint(id);
      cell.title = `${it?.name || id}${ax ? ` · ${ax}` : ''}${it?.infinite ? '（无限）' : ` ×${n}`}`;
      bindPanelButton(cell, () => {
        bagSelectedId = bagSelectedId === id ? null : id;
        bagSig = '';
        renderBagPanel();
      });
      ui.bagGrid.appendChild(cell);
    }
  }
  syncBagActions();
}

function renderSkills(hero) {
  const keys = ['Q', 'F', 'R', 'T'];
  ui.skills.forEach((btn, slot) => {
    if (!btn) return;
    const sid = hero?.skills?.[slot];
    const sk = sid ? L.SKILLS[sid] : null;
    const lv = hero?.skillLv?.[slot] || 0;
    const cd = Math.max(0, (hero?.cds?.[slot] || 0) - state.tick);
    const cdMax = Math.max(1, sk?.cd || 1);
    const cdRatio = cd > 0 ? Math.min(1, cd / cdMax) : 0;
    btn.querySelector('b').textContent = keys[slot];
    btn.querySelector('small').textContent = sk ? sk.name.slice(0, 2) : '—';
    const meta = btn.querySelector('em');
    if (lv <= 0) meta.textContent = (hero?.skillPts || 0) > 0 ? '学' : '锁';
    else if (cd > 0) meta.textContent = Math.max(1, Math.ceil(cd / L.meta.tickRate)) + 's';
    else meta.textContent = `${sk?.mana || 0}蓝`;
    const max = sk?.ult ? 1 : 3;
    const canLearn = !!(hero?.alive && (hero.skillPts || 0) > 0 && lv < max && (!sk?.ult || hero.level >= 4));
    const plus = btn.querySelector('.plus');
    if (plus) plus.hidden = !canLearn;
    const ring = btn.querySelector('.cd-ring');
    if (ring) {
      if (cdRatio > 0) {
        ring.hidden = false;
        ring.style.setProperty('--cd-deg', `${(cdRatio * 360).toFixed(1)}deg`);
      } else {
        ring.hidden = true;
        ring.style.removeProperty('--cd-deg');
      }
    }
    const manaShort = lv > 0 && cd <= 0 && (hero?.mana || 0) < (sk?.mana || 0);
    btn.classList.toggle('ult', !!sk?.ult);
    btn.classList.toggle('locked', lv <= 0);
    btn.classList.toggle('cooling', cdRatio > 0);
    btn.classList.toggle('dim', !!hero && manaShort);
    btn.setAttribute('aria-label', `${skillName(hero, slot)} ${meta.textContent}`);
  });
}

function shortQuestText(text) {
  if (!text) return '进行中';
  return String(text).replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}

function collectActiveSidePreviews() {
  const rows = [];
  const active = state.contracts?.active;
  if (active && active.status !== 'done') {
    const progress = `${active.progress | 0}/${active.need | 0}`;
    const ready = active.status === 'ready';
    const title = active.title || '契约';
    const blurb = L.Contract?.offerBlurb?.(active, state.mapBlueprint) || title;
    const track = ready
      ? '▲ 回契约板交令'
      : (state.quest?.marker?.label && state.quest.marker.label === active.title
        ? `▲ ${active.title} · ${progress}`
        : `▲ ${shortQuestText(blurb)} · ${progress}`);
    rows.push({
      kind: 'contract',
      head: ready ? '契约 · 可交令' : '契约',
      goal: shortQuestText(title),
      track,
    });
  }
  const sideRows = (state.questLog || L.buildQuestLog?.(state) || [])
    .filter((r) => r.section === 'side' && (r.status === 'current' || r.status === 'todo')
      && !String(r.text || '').includes('可接'));
  // 只预览进行中/可交令的支线；「可接」未接取不占 HUD
  for (const r of sideRows) {
    const ent = L.SideQuest?.entryOf?.(state, r.id);
    if (!ent || (ent.status !== 'active' && ent.status !== 'ready')) continue;
    const ready = ent.status === 'ready';
    const marker = state.sideMarker?.label === (L.SideQuest?.defById?.(r.id)?.title)
      ? state.sideMarker.label
      : (L.SideQuest?.defById?.(r.id)?.title || r.text);
    rows.push({
      kind: 'side',
      head: ready ? '支线 · 可交令' : '支线',
      goal: shortQuestText(L.SideQuest?.defById?.(r.id)?.title || r.text),
      track: ready ? '▲ 回枢纽交令' : `▲ ${shortQuestText(marker)}${ent.need ? ` · ${ent.progress | 0}/${ent.need}` : ''}`,
    });
  }
  return rows.slice(0, 3);
}

function renderSideQuestHud() {
  if (!ui.sideQuest) return;
  if (lobbyActive || !running || state.result) {
    ui.sideQuest.hidden = true;
    return;
  }
  const rows = collectActiveSidePreviews();
  if (!rows.length) {
    ui.sideQuest.hidden = true;
    ui.sideQuest.innerHTML = '';
    return;
  }
  ui.sideQuest.hidden = false;
  ui.sideQuest.innerHTML = rows.map((r) => (
    `<div class="side-row"><b>${r.head}</b><span class="goal">${r.goal}</span>`
    + (r.track ? `<div class="track">${r.track}</div>` : '')
    + `</div>`
  )).join('');
}

function renderHud() {
  const q = state.quest;
  const tip = ui.coach?.hidden === false ? '' : contextTip();
  // 主线卡：有进行中契约时仍显示章节主线文本；标记留给支线卡
  const activeContract = state.contracts?.active;
  const contractStealsMarker = !!(activeContract && activeContract.status === 'active'
    && q?.marker?.label && q.marker.label === activeContract.title);
  const marker = (!contractStealsMarker && q?.marker?.label) ? `▲ ${q.marker.label}` : '';
  const sub = marker || (tip ? tip.slice(0, 18) : '');
  ui.quest.innerHTML = `<b>第${state.chapter}章</b><span class="goal">${shortQuestText(q?.text)}</span>${sub ? `<div class="track">${sub}</div>` : ''}`;
  renderSideQuestHud();
  const recallCd = Math.max(0, (state.recallReady || 0) - state.tick);
  const phaseLabel = ({ day: '昼', night: '夜', dawn: '黎明', dusk: '黄昏' })[state.dayPhase] || '昼';
  const ap = heroAttrPts(state);
  ui.res.textContent = `金${state.gold} 木${state.wood} 技${heroPts(state)}${ap ? ` 属${ap}` : ''} 分${state.score} · ${phaseLabel}视${Math.round(state.visionR || 5)}`;
  if (ui.btnRecall) {
    ui.btnRecall.disabled = recallCd > 0;
    const label = ui.btnRecall.querySelector('b');
    const sub = ui.btnRecall.querySelector('small');
    if (label) label.textContent = recallCd > 0 ? String(Math.ceil(recallCd / L.meta.tickRate)) : '召';
    if (sub) sub.textContent = recallCd > 0 ? '冷却' : '回营';
  }
  if (ui.btnLeave) {
    const formal = typeof state.chapter === 'number';
    // 已通关章 HUD 常驻；未通关也可经 Esc 二次确认撤离
    ui.btnLeave.hidden = !formal || !running || !!state.result;
    ui.btnLeave.classList.toggle('leave-farm', !!state.instanceCleared);
  }
  if (!ui.journal?.hidden) renderJournal();
  drawMinimap();
  renderPartyHud();
  renderHeroXp();
  renderHeroPanel();

  const hero = state.heroes[state.selected];
  renderSkills(hero);
  renderConsumables();
  renderGear();
  renderBagPanel();

  ui.log.innerHTML = (state.log || []).slice(-3).reverse().map((l) => `<div>· ${l.text}</div>`).join('');
}

function renderPartyHud() {
  if (!ui.party) return;
  const heroes = Object.values(state.heroes || {}).filter((h) => h.joined);
  const struct = heroes.map((h) => {
    const main = state.selected === h.id;
    const stance = h.stance === 'guard' ? 'guard' : 'follow';
    const hasAttr = (h.attrPts | 0) > 0 ? 1 : 0;
    return `${h.id}:${h.alive ? 1 : 0}:${main ? 1 : 0}:${stance}:${h.level}:${h.name}:${hasAttr}`;
  }).join('|');
  if (struct !== partySig) {
    partySig = struct;
    ui.party.innerHTML = '';
    for (const h of heroes) {
      const card = document.createElement('div');
      const main = state.selected === h.id;
      const stance = h.stance === 'guard' ? 'guard' : 'follow';
      card.className = 'party-card' + (main ? ' active' : '') + (h.alive ? '' : ' down');
      card.dataset.hero = h.id;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'portrait' + (main ? ' active' : '') + (h.alive ? '' : ' down');
      el.title = main ? '当前主控' : '点此切换主控';
      const tag = !h.alive ? '倒地' : main ? '主控' : (stance === 'guard' ? '守卫' : '跟随');
      const av = document.createElement('span');
      fillAvatarEl(av, h, false);
      const body = document.createElement('div');
      body.className = 'portrait-body';
      body.innerHTML = `<div class="row"><span class="nm">${h.name} Lv${h.level}</span><em>${tag}</em></div>
        <div class="bar"><i style="width:${Math.max(0, h.hp / h.maxHp * 100)}%"></i></div>
        <div class="bar mp"><i style="width:${Math.max(0, h.mana / h.maxMana * 100)}%"></i></div>`;
      el.appendChild(av);
      el.appendChild(body);
      el.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!h.alive) {
          showDenyToast(`${h.name}已倒地，无法切换`);
          beep(90, 0.03);
          return;
        }
        send({ type: 'select', unitId: h.id });
        beep(420, 0.03);
      }, { capture: true });
      card.appendChild(el);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'party-plus';
      plus.textContent = '+';
      plus.title = '有属性点可分配';
      plus.hidden = !((h.attrPts | 0) > 0);
      plus.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openHeroPanel(h.id);
      }, { capture: true });
      card.appendChild(plus);
      if (h.alive && !main) {
        const col = document.createElement('div');
        col.className = 'stance-col';
        for (const [id, label] of [['follow', '跟随'], ['guard', '守卫']]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'stance-btn' + (stance === id ? ' on' : '');
          b.textContent = label;
          b.title = id === 'guard' ? '以当前位置为原点警戒' : '跟随主控并肩作战';
          b.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            send({ type: 'stance', heroId: h.id, stance: id });
            beep(360, 0.03);
          }, { capture: true });
          col.appendChild(b);
        }
        card.appendChild(col);
      }
      ui.party.appendChild(card);
    }
  }
  // 血蓝条 / 角标每帧热更新，避免重建按钮导致点不中
  for (const h of heroes) {
    const card = ui.party.querySelector(`[data-hero="${h.id}"]`);
    if (!card) continue;
    const hp = card.querySelector('.bar:not(.mp) > i');
    const mp = card.querySelector('.bar.mp > i');
    if (hp) hp.style.width = `${Math.max(0, h.hp / h.maxHp * 100)}%`;
    if (mp) mp.style.width = `${Math.max(0, h.mana / h.maxMana * 100)}%`;
    const plus = card.querySelector('.party-plus');
    if (plus) plus.hidden = !((h.attrPts | 0) > 0);
  }
}

function heroPts(s) {
  const h = s.heroes?.[s.selected];
  return h?.skillPts || 0;
}

function heroAttrPts(s) {
  const h = s.heroes?.[s.selected];
  return h?.attrPts || 0;
}

function renderHeroXp() {
  if (!ui.heroXpFill || !ui.heroXpLabel) return;
  const hero = state?.heroes?.[state.selected];
  if (!hero) {
    ui.heroXpFill.style.width = '0%';
    ui.heroXpLabel.textContent = '—';
    return;
  }
  const need = L.xpToNext?.(hero.level) || Math.max(1, (hero.level | 0) * 40);
  const xp = Math.max(0, hero.xp | 0);
  const pct = Math.max(0, Math.min(100, (xp / need) * 100));
  ui.heroXpFill.style.width = `${pct}%`;
  ui.heroXpLabel.textContent = `Lv${hero.level} · ${xp}/${need}`;
  if (ui.heroXp) {
    ui.heroXp.title = `${hero.name} 经验 ${xp}/${need}`;
  }
}

function updateHeroPanelVitals(hero) {
  if (!hero) return;
  const hp = Math.max(0, hero.hp | 0);
  const maxHp = Math.max(1, hero.maxHp | 0);
  const mp = Math.max(0, hero.mana | 0);
  const maxMp = Math.max(1, hero.maxMana | 0);
  const need = L.xpToNext?.(hero.level) || Math.max(1, (hero.level | 0) * 40);
  const xp = Math.max(0, hero.xp | 0);
  if (ui.heroHpFill) ui.heroHpFill.style.width = `${Math.min(100, hp / maxHp * 100)}%`;
  if (ui.heroHpText) ui.heroHpText.textContent = `${hp}/${maxHp}`;
  if (ui.heroMpFill) ui.heroMpFill.style.width = `${Math.min(100, mp / maxMp * 100)}%`;
  if (ui.heroMpText) ui.heroMpText.textContent = `${mp}/${maxMp}`;
  if (ui.heroPanelXpFill) ui.heroPanelXpFill.style.width = `${Math.min(100, xp / need * 100)}%`;
  if (ui.heroPanelXpText) ui.heroPanelXpText.textContent = `${xp}/${need}`;
}

function renderHeroPanel() {
  if (!ui.heroPanel || ui.heroPanel.hidden) return;
  const heroes = Object.values(state.heroes || {}).filter((h) => h.joined);
  if (!heroes.length) { hideHeroPanel(); return; }
  if (!heroPanelFocusId || !state.heroes?.[heroPanelFocusId]?.joined) {
    heroPanelFocusId = state.selected || heroes[0].id;
  }
  const hero = state.heroes[heroPanelFocusId];
  if (!hero) { hideHeroPanel(); return; }
  const pow = L.unitPower(hero, hero.equip || L.emptyEquip());
  const armorName = ({ heavy: '重甲', medium: '中甲', unarmored: '轻甲' })[pow.armor] || '中甲';
  const sig = [
    heroPanelFocusId,
    hero.level, hero.xp, hero.attrPts | 0, hero.skillPts | 0,
    hero.str, hero.agi, hero.int, hero.maxHp, hero.maxMana, hero.asp, hero.hp | 0, hero.mana | 0,
    Math.round(pow.atk), Math.round(pow.def), pow.asp.toFixed(1), pow.spd.toFixed(2),
    Math.round(pow.magicDef || 0), pow.armor,
    JSON.stringify(hero.skillLv || {}),
    heroes.map((h) => `${h.id}:${h.attrPts | 0}:${h.skillPts | 0}`).join(','),
  ].join('|');
  // 血蓝经验每帧热更新；结构变化才重建
  updateHeroPanelVitals(hero);
  if (sig === heroPanelSig) return;
  heroPanelSig = sig;

  if (ui.heroPanelPts) {
    const bits = [];
    if ((hero.attrPts | 0) > 0) bits.push(`属性点 ${hero.attrPts}`);
    if ((hero.skillPts | 0) > 0) bits.push(`技能点 ${hero.skillPts}`);
    ui.heroPanelPts.textContent = bits.join(' · ') || '无可用点数';
  }
  if (ui.heroPanelTabs) {
    ui.heroPanelTabs.innerHTML = '';
    for (const h of heroes) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = h.id === heroPanelFocusId ? 'on' : '';
      const mark = ((h.attrPts | 0) > 0 || (h.skillPts | 0) > 0) ? ' +' : '';
      tab.textContent = `${h.name}${mark}`;
      tab.addEventListener('click', () => {
        heroPanelFocusId = h.id;
        heroPanelSig = '';
        hideHeroTipboard();
        renderHeroPanel();
        beep(320, 0.03);
      });
      ui.heroPanelTabs.appendChild(tab);
    }
  }
  fillAvatarEl(ui.heroPanelAvatar, hero, true);
  if (ui.heroPanelName) ui.heroPanelName.textContent = hero.name;
  if (ui.heroPanelMeta) {
    const role = ({ str: '力量型', agi: '敏捷型', int: '智力型' })[hero.role] || '英雄';
    ui.heroPanelMeta.textContent = `Lv${hero.level} · ${role}`;
  }

  if (ui.heroAttrList) {
    ui.heroAttrList.innerHTML = '';
    for (const row of ATTR_ROWS) {
      const el = document.createElement('div');
      el.className = 'stat-card';
      const ico = document.createElement('button');
      ico.type = 'button';
      ico.className = 'stat-ico tippable';
      ico.innerHTML = `<i class="${row.ico}"></i>`;
      ico.setAttribute('aria-label', `${row.name}说明`);
      bindHeroTip(ico, row.name, row.tip);
      const nm = document.createElement('span');
      nm.className = 'nm';
      nm.textContent = row.name;
      const val = document.createElement('span');
      val.className = 'val';
      val.textContent = String(hero[row.id] | 0);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plus-btn';
      btn.textContent = '+';
      const can = hero.alive && (hero.attrPts | 0) > 0;
      btn.disabled = !can;
      btn.title = can ? `消耗 1 属性点提高${row.name}` : '没有属性点';
      btn.addEventListener('click', () => {
        send({ type: 'alloc_attr', attr: row.id, heroId: hero.id });
        beep(440, 0.04);
      });
      el.append(ico, nm, val, btn);
      ui.heroAttrList.appendChild(el);
    }
  }

  if (ui.heroCombatList) {
    ui.heroCombatList.innerHTML = '';
    const combatVals = {
      atk: Math.round(pow.atk),
      def: Math.round(pow.def),
      asp: Number(pow.asp).toFixed(1),
      spd: Number(pow.spd).toFixed(2),
      mdef: Math.round(pow.magicDef || 0),
      armor: armorName,
    };
    for (const row of COMBAT_ROWS) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'stat-tile tippable';
      tile.innerHTML = `<span class="stat-ico"><i class="${row.ico}"></i></span>`
        + `<span class="nm">${row.name}</span>`
        + `<span class="val">${combatVals[row.id]}</span>`;
      bindHeroTip(tile, row.name, row.tip);
      ui.heroCombatList.appendChild(tile);
    }
  }

  if (ui.heroSkillList) {
    ui.heroSkillList.innerHTML = '';
    const keys = ['Q', 'F', 'R', 'T'];
    for (let slot = 0; slot < 4; slot++) {
      const skId = hero.skills?.[slot];
      const sk = skId ? L.SKILLS[skId] : null;
      const lv = hero.skillLv?.[slot] || 0;
      const max = sk?.ult ? 1 : 3;
      const el = document.createElement('div');
      el.className = 'skill-tile' + (sk?.ult ? ' ult' : '');
      const ico = document.createElement('button');
      ico.type = 'button';
      ico.className = 'sk-ico tippable';
      ico.innerHTML = `<i class="ico-sk">${keys[slot]}</i>`;
      ico.setAttribute('aria-label', `${sk?.name || '空栏'}说明`);
      bindHeroTip(ico, sk?.name || '空栏', skillTipText(sk, hero));
      const body = document.createElement('div');
      body.className = 'sk-body';
      body.innerHTML = `<div class="sk-name">${sk?.name || '空栏'}</div>`
        + `<div class="sk-lv">${sk ? (sk.ult ? `大招 · ${lv}/${max}` : `Lv ${lv}/${max}`) : '未装备'}</div>`;
      const canLearn = !!(hero.alive && (hero.skillPts | 0) > 0 && sk && lv < max && (!sk.ult || hero.level >= 4));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plus-btn';
      btn.textContent = '+';
      btn.disabled = !canLearn;
      btn.title = canLearn ? '消耗 1 技能点升级' : (sk?.ult && hero.level < 4 ? '4 级后可学大招' : '无法升级');
      btn.addEventListener('click', () => {
        send({ type: 'learn', slot, heroId: hero.id });
        beep(480, 0.05);
      });
      el.append(ico, body, btn);
      ui.heroSkillList.appendChild(el);
    }
  }
}

function renderGear() {
  // HUD 不再显示 6 格装备；装备只在背包面板里查看/装卸
  if (ui.gear) {
    ui.gear.innerHTML = '';
    ui.gear.hidden = true;
  }
  gearSig = 'hud-gear-removed';
}

function beginNextChapterFromWin(nextCh) {
  unlockAudio();
  if (state.checkpoint) {
    savedCp = state.checkpoint;
    saveCheckpoint(state.checkpoint);
    state.checkpointDirty = false;
  }
  ui.card.hidden = true;
  if (ui.continueBtn) ui.continueBtn.hidden = true;
  hideBag(); hideHeroPanel(); hideJournal(); hideMapPanel(); hideHelp();
  ended = false;
  paused = false;
  running = true;
  L.startChapter(state, nextCh, {
    preserveProfile: true,
    difficulty: state.difficulty || lobbyDifficulty || 'normal',
  });
  // 换章清空事件缓冲后对齐游标，避免残留旧 id 干扰
  seenEvent = Math.max(0, (state.serial | 0) - 1);
  fxRoot.visible = true;
  if (state.checkpoint) {
    savedCp = state.checkpoint;
    state.checkpointDirty = true;
    persistCheckpoint();
  }
  try { state.cutAuto = localStorage.getItem(STORE_CUT_AUTO) !== '0'; } catch { state.cutAuto = true; }
  L.enableCinematics(state);
  syncCutsceneUi();
  hideCoach();
  if (state.dialogue) openModal(state.dialogue);
  if (!hostPaused) signalGameplayStart();
  stick.setPaused?.(false);
  beep(520, 0.05);
}

function beginChapter2FromWin() { beginNextChapterFromWin(2); }
function beginChapter3FromWin() { beginNextChapterFromWin(3); }
function beginChapter4FromWin() { beginNextChapterFromWin(4); }

function requestLeaveChapter() {
  if (!running || state.result || lobbyActive) return;
  const cleared = !!state.instanceCleared || chapterCleared(state.chapter, savedCp);
  const title = cleared ? '结束本次出征？' : '返回战役大厅？';
  const body = cleared
    ? '成长已写入存档，确认撤离本章？'
    : '进度已写入存档，确定返回大厅？';
  state.dialogue = {
    id: 'leave_confirm',
    title: `${title}\n${body}`,
    choices: [
      { id: 'leave_yes', label: '确认撤离' },
      { id: 'leave_no', label: '继续战斗' },
    ],
  };
  openModal(state.dialogue);
}

function performLeaveToLobby() {
  if (state?.checkpoint) {
    savedCp = state.checkpoint;
    saveCheckpoint(state.checkpoint);
    state.checkpointDirty = false;
  } else if (state) {
    const cp = L.exportCheckpoint(state);
    savedCp = cp;
    saveCheckpoint(cp);
  }
  ended = false;
  hideModal();
  hideBag(); hideHeroPanel(); hideJournal(); hideMapPanel(); hideHelp();
  ui.card.hidden = true;
  if (ui.continueBtn) ui.continueBtn.hidden = true;
  showLobby();
  beep(280, 0.04);
}

function showEnd() {
  signalGameplayStop();
  stick.setPaused(true);
  state.best = Math.max(state.best, state.score);
  saveBest(state.best);
  // 通关立刻落盘，避免只点「返回战役」时下一章仍锁
  if (state.checkpoint) {
    savedCp = state.checkpoint;
    saveCheckpoint(state.checkpoint);
    state.checkpointDirty = false;
  }
  if (state.result === 'leave') {
    performLeaveToLobby();
    return;
  }
  ui.card.hidden = false;
  // 评级 + 战报：一个字母给"这一局打得怎么样"，几行数字给分享和复盘
  const gr = L.gradeRun(state);
  if (state.breakout) L.recordBreakoutBest(state);
  lastReport = gr;
  if (ui.cardGrade && ui.cardGradeLetter && ui.cardReport) {
    ui.cardGrade.hidden = false;
    ui.cardGrade.dataset.grade = gr.grade;
    ui.cardGradeLetter.textContent = gr.grade;
    ui.cardReport.innerHTML = `${gr.lines.map((s) => `<li>${s}</li>`).join('')}<li>评分 ${gr.score}</li>`;
    if (ui.cardShare) ui.cardShare.hidden = false;
  }
  if (ui.adBonus) {
    const amt = state._adReward?.amount;
    ui.adBonus.hidden = false;
    ui.adBonus.disabled = !!state._adReward;
    ui.adBonus.textContent = amt ? `已领取 金币 +${amt}` : '看广告 · 金币翻倍';
  }
  bridge.track(state.result === 'win' ? 'chapter_clear' : 'chapter_lose', {
    chapter: String(state.chapter), difficulty: String(state.difficulty || ''), score: state.score | 0, kills: state.kills | 0,
  });
  const canGoCh2 = state.result === 'win' && state.chapter === 1 && !!state.flags?.ch1Done;
  const canGoCh3 = state.result === 'win' && state.chapter === 2 && !!state.flags?.ch2Done;
  const canGoCh4 = state.result === 'win' && state.chapter === 3 && !!state.flags?.ch3Done;
  if (state.result === 'win') {
    if (canGoCh2) {
      ui.title.textContent = '第一章落幕';
      ui.sub.textContent = `暮村血契已了 · 得分 ${state.score} · 最高 ${state.best}`;
      ui.btn.textContent = '返回战役选择';
      if (ui.continueBtn) {
        ui.continueBtn.hidden = false;
        ui.continueBtn.textContent = '进入第2章 · 断桥夜戍';
      }
    } else if (canGoCh3) {
      ui.title.textContent = '第二章落幕';
      ui.sub.textContent = `断桥夜戍告捷 · 得分 ${state.score} · 最高 ${state.best}`;
      ui.btn.textContent = '返回战役选择';
      if (ui.continueBtn) {
        ui.continueBtn.hidden = false;
        ui.continueBtn.textContent = '进入第3章 · 锈蚀矿脉';
      }
    } else if (canGoCh4) {
      ui.title.textContent = '第三章落幕';
      ui.sub.textContent = `锈蚀矿脉肃清 · 得分 ${state.score} · 最高 ${state.best}`;
      ui.btn.textContent = '返回战役选择';
      if (ui.continueBtn) {
        ui.continueBtn.hidden = false;
        ui.continueBtn.textContent = '进入第4章 · 猩红祭坛';
      }
    } else if (state.chapter === 4 && state.flags?.ch4Done) {
      const toast = state._diffUnlockToast;
      ui.title.textContent = toast ? '血契加深' : '血誓已成';
      ui.sub.textContent = toast
        ? `${toast} · 得分 ${state.score}`
        : `战役终章告捷 · 得分 ${state.score} · 最高 ${state.best}`;
      ui.btn.textContent = '返回战役选择';
      if (ui.continueBtn) ui.continueBtn.hidden = true;
    } else {
      ui.title.textContent = '血誓已成';
      ui.sub.textContent = `战役胜利 · 得分 ${state.score} · 最高 ${state.best}`;
      ui.btn.textContent = '返回战役选择';
      if (ui.continueBtn) ui.continueBtn.hidden = true;
    }
  } else {
    ui.title.textContent = '远征失败';
    ui.sub.textContent = `队伍覆灭 · 得分 ${state.score} · 最高 ${state.best}`;
    ui.btn.textContent = '返回战役选择';
    if (ui.continueBtn) ui.continueBtn.hidden = true;
  }
}

let acc = 0, last = performance.now(), ended = false;
function frame(now) {
  requestAnimationFrame(frame);
  try {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    applyStickMove(now);
    if (lobbyActive) {
      lobbyDiorama?.update(dt);
      updateLobbyCamera();
      renderer.render(scene, camera);
      return;
    }
    if (running && !paused && !hostPaused && !state.result) {
      stick.setPaused(false);
      acc += dt;
      const step = 1 / L.meta.tickRate;
      while (acc >= step) {
        acc -= step;
        ctx.tick += 1;
        ctx.now = now;
        state = L.applyAction(state, null, { type: 'tick' }, ctx);
        if (state.dialogue) openModal(state.dialogue);
        else if (!ui.modal.hidden) hideModal();
        if (state.panel) syncTradePanels();
        persistCheckpoint();
      }
    }
    ensureWorld(state);
    applyDayNight(state);
    updateFogOverlay(state);
    updatePixelWater(pixelWaterMesh?.material || waterMat, now * 0.001);
    syncEntities(dt);
    if (skillAim.active) refreshSkillAimPreview();
    pixelFx.update(dt);
    followCam();
    pumpEvents();
    updateFloaters(now);
    updateQuestBeacon(now);
    updateWorldPrompt();
    syncCutsceneUi();
    syncBubbles();
    if (state.panel === 'forge') renderForgePanel(false);
    if (state.panel === 'shop') renderShopPanel(false);
    renderHud();
    // 调试：?debugResult=win|lose 强制结算，验收结算卡与激励视频
    if (window.__omDebugResult && !state.result) state.result = window.__omDebugResult;
    // 落幕演出播完再结算，避免结算卡与空白对话框叠在一起
    if (state.result && !ended && !state.cutscene) { ended = true; showEnd(); }
    if (!state.result) ended = false;
    syncAudioScene();
    renderer.render(scene, camera);
    // 帧率采样：连续掉帧就降一档（只降不升，避免画面抖动）
    frameSampler.push(dt * 1000);
    if (perfDowngrades < 2 && perf.tier > 0 && shouldDowngrade(frameSampler.toArray(), 38, 60)) {
      perf = tierConfig(perf.tier - 1);
      applyTierToRenderer(THREE, renderer, sun, perf);
      resize();
      frameSampler.clear();
      perfDowngrades += 1;
      bridge.track('perf_downgrade', { to: perf.name, fps: Math.round(frameSampler.fps) });
      console.warn('[perf] 掉帧，降档到', perf.name);
    }
  } catch (err) {
    if (!window.__terrainFrameErr) {
      window.__terrainFrameErr = String(err && (err.stack || err.message || err));
      console.error('[terrain-frame]', err);
    }
  }
}
requestAnimationFrame(frame);

let savedCp = null;
let bestScore = 0;

/* ---------- 上线合规层：健康忠告 / 适龄提示 / 隐私说明 ----------
 * 各家小游戏审核都要求"开始画面显著位置"可见，文案与开关在 data/balance.json 的 compliance 段
 * （物编「数值」页签可直接改）。首次进入拦一层，同意后写 localStorage，不再打扰。
 * 跳过条件：?autostart=1 等自动环境、?nocomply=1（调试）、compliance.enabled=false。
 */
const COMPLY = (L.BALANCE && L.BALANCE.compliance) || {};
const COMPLY_KEY = COMPLY.storageKey || 'scarlet-oath-compliance-v1';
function complianceAccepted() {
  try { return localStorage.getItem(COMPLY_KEY) === '1'; } catch { return false; }
}
function initComplianceGate() {
  if (!COMPLY.enabled || !ui.compliance) return;
  try {
    const u = new URL(location.href);
    if (u.searchParams.get('nocomply') === '1') return;
  } catch {}
  if (isAutoPlayEnv() || complianceAccepted()) return;
  if (ui.complianceAge) ui.complianceAge.textContent = COMPLY.ageRating || '12+';
  if (ui.complianceHealth) ui.complianceHealth.textContent = COMPLY.healthAdvice || '';
  if (ui.compliancePrivacy) ui.compliancePrivacy.textContent = COMPLY.privacy || '';
  // 审批信息行（版号 / 软著登记号 / 出版单位）：拿到证号前留空则不显示
  const ap = COMPLY.approval || {};
  const approvalText = [ap.publisher, ap.isbn && `版号 ${ap.isbn}`, ap.copyright && `软著 ${ap.copyright}`]
    .filter(Boolean).join(' · ');
  if (ui.complianceApproval) {
    ui.complianceApproval.textContent = approvalText;
    ui.complianceApproval.hidden = !approvalText;
  }
  ui.compliance.hidden = false;
}
let complianceBound = false;
function bindCompliance() {
  if (complianceBound || !ui.complianceOk) return;
  complianceBound = true;
  ui.complianceOk.addEventListener('click', () => {
    try { localStorage.setItem(COMPLY_KEY, '1'); } catch {}
    if (ui.compliance) ui.compliance.hidden = true;
    try { audio.cue('ui.confirm'); } catch {}
  });
}
bindCompliance();

/* ---------- 防沉迷本地兜底 ----------
 * 平台有实名/防沉迷接口时以平台为准，这里只做"连续游玩提醒"这一层，
 * 数值与文案在 data/balance.json 的 guard 段（物编「数值」页可改）。
 */
const GUARD = L.BALANCE?.guard || {};
let playMinutes = 0;
let guardFired = false;
if ((GUARD.reminderMinutes | 0) > 0) {
  setInterval(() => {
    if (!running || paused || hostPaused) return;
    playMinutes += 1;
    if (playMinutes >= (GUARD.reminderMinutes | 0) && !guardFired) {
      guardFired = true;
      const msg = String(GUARD.remindText || '已连续游玩 {m} 分钟，注意休息。').replace('{m}', String(playMinutes));
      showAchToast(msg);
      bridge.track('guard_remind', { minutes: playMinutes });
    }
  }, 60000);
}

// 先立刻进入战役主界面，避免首帧闪战场
try { showLobby(); } catch (e) { console.warn('[lobby]', e); }
try { initComplianceGate(); } catch (e) { console.warn('[compliance]', e); }

Promise.all([loadBest(), loadSavedCheckpoint()]).then(([b, cp]) => {
  bestScore = b || 0;
  state.best = bestScore;
  savedCp = normalizeSave(cp);
  // URL 调试：?unlock=3 刷新后直接解锁到第3章（含落盘）
  try {
    const u = new URL(location.href);
    const unlock = u.searchParams.get('unlock');
    if (unlock != null && unlock !== '') debugUnlock(unlock);
  } catch {}
  // 按存档刷新默认选中章与解锁
  if (lobbyActive) showLobby();
  // 无头 playtest / ?autostart=1：跳过大厅直接进当前选中章，避免 autoStart 超时
  if (isAutoPlayEnv() && lobbyActive && !running) {
    markCoach();
    hideCoach();
    lobbyPickLab = false;
    lobbyChapter = chapterUnlocked(1) ? 1 : lobbyChapter;
    beginFromLobby();
  }
  // 调试：?debugResult=win|lose 直接进结算页，用于验收结算卡/激励视频链路
  try {
    const dr = new URL(location.href).searchParams.get('debugResult');
    if (dr) {
      if (!running) { lobbyPickLab = false; beginFromLobby(); }
      state._playCuts = false;
      window.__omDebugResult = dr; // tick 会重算 result，所以在帧里兜住
      state.result = dr;
    }
  } catch {}
});

// 刷新 __omGame 绑定（依赖后续定义的 send/stick）
window.__omGame.getState = () => L.summarize(state);
window.__omGame.sendAction = (action) => {
  if (!running) beginFromLobby();
  send(action);
};
window.__omGame.restart = () => {
  continueMode = false;
  ended = false;
  hideCoach();
  showLobby();
};
window.__omGame.debugUnlock = debugUnlock;
window.__omGame.debugClearSave = debugClearSave;
window.__omGame.debugGetSave = debugGetSave;
window.__omGame.getSave = debugGetSave;
window.__omGame.getPerf = () => ({
  tier0: PERF_TIER0,
  tier: perf.tier,
  name: perf.name,
  antialias: perf.antialias,
  maxDpr: perf.maxDpr,
  shadows: perf.shadows,
  shadowSize: perf.shadowSize,
  fps: +frameSampler.fps.toFixed(1),
  downgrades: perfDowngrades,
});
window.__omGame.getAudio = () => audio.health();
window.__omGame.getAudioStats = () => audio.stats();
window.__omGame.getGuide = () => guide.progress();
window.__omGame.getAnalytics = () => ({ counts: bridge.analyticsCounts(), tail: bridge.analyticsTail(20) });
window.__omGame.getPlatform = () => ({ host: bridge.host, mockAds: bridge.mockAds, ads: bridge.adHistory.slice(-5) });

try {
  getSdk()?.lifecycle?.onPauseChange?.((p) => {
    hostPaused = !!p;
    stick.setPaused(hostPaused || paused);
    audio.setPaused(hostPaused);
    if (hostPaused) {
      signalGameplayStop();
      bridge.track('app_pause');
    } else if (running && !state.result) {
      signalGameplayStart();
      bridge.track('app_resume');
    }
  });
  getSdk()?.platform?.onAudioChange?.((a) => {
    if (typeof a?.muted === 'boolean') {
      muted = audio.setMuted(a.muted);
      ui.mute.textContent = muted ? '🔇' : '🔊';
    }
  });
} catch {}

bridge.track('app_start', {
  host: bridge.host, tier: perf.name, dpr: +(devicePixelRatio || 1).toFixed(2), w: innerWidth, h: innerHeight,
});

if (!readySignaled) {
  readySignaled = true;
  try { getSdk()?.lifecycle?.ready?.(); } catch {}
}
