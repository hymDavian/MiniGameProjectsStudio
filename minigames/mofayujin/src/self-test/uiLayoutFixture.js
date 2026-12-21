// Loaded ONLY by the existing tests/index.html button. No query/debug game entry.
import { EmberUI } from '../ui/emberUI.js';
import { publicAsset, manifestPathToUrl } from '../ui/publicAsset.js';
import { registerAsset, getAsset } from '../utils/assetRegistry.js';
import { loadCatalog } from '../config/emberCatalog.js';
import { getGameLayout } from '../runtime/gameLayout.js';
import { createUiLayoutFixtures, UI_LAYOUT_CASES } from './uiLayoutFixtures.js';

let active = null;
let opening = null;
const EPSILON = 1;
const MAX_NODES = 6000;
const round = number => Math.round(number * 100) / 100;
const clampCount = number => Math.min(MAX_NODES, number);
const scrollOverflow = value => /^(auto|scroll|overlay)$/.test(value);
const clipsOverflow = value => /^(hidden|clip|auto|scroll|overlay)$/.test(value);
const intersects = rect => rect.right > rect.left && rect.bottom > rect.top;
const outside = (rect, bounds) => rect.left < bounds.left - EPSILON || rect.right > bounds.right + EPSILON
  || rect.top < bounds.top - EPSILON || rect.bottom > bounds.bottom + EPSILON;
function intersect(rect, clip, x = true, y = true) {
  return { left: x ? Math.max(rect.left, clip.left) : rect.left,
    right: x ? Math.min(rect.right, clip.right) : rect.right,
    top: y ? Math.max(rect.top, clip.top) : rect.top,
    bottom: y ? Math.min(rect.bottom, clip.bottom) : rect.bottom };
}
function clientRect(element) {
  const rect = element.getBoundingClientRect();
  const scaleX = element.offsetWidth ? rect.width / element.offsetWidth : 1;
  const scaleY = element.offsetHeight ? rect.height / element.offsetHeight : 1;
  const left = rect.left + element.clientLeft * scaleX, top = rect.top + element.clientTop * scaleY;
  return { left, top, right: left + element.clientWidth * scaleX, bottom: top + element.clientHeight * scaleY };
}
function selector(element) {
  const id = element.getAttribute('data-ui-id');
  if (id) return '[data-ui-id="' + id.replace(/["\\]/g, '\\$&') + '"]';
  const classes = Array.from(element.classList).filter(value => value.startsWith('em-')).slice(0, 2);
  const base = element.tagName.toLowerCase() + classes.map(value => '.' + value).join('');
  const parent = element.parentElement;
  return base + (parent ? ':nth-child(' + (Array.prototype.indexOf.call(parent.children, element) + 1) + ')' : '');
}

/** Read-only live DOM measurement. No scrolling, focus, input, view or profile writes.
 * Scrollable content is clipped to its scrollPORT before testing hard host edges:
 * offscreen rows, full-height cards and horizontally scrollable maps/navs are legal.
 * Non-scrollable hidden/clip ancestors remain hard clipping evidence, not exemptions.
 * Counts are elements, not de-duplicated visual defects; selectors are bounded hints. */
function measure(host, ui, view, caseInfo, index, total) {
  const win = host.ownerDocument.defaultView, hostRect = host.getBoundingClientRect();
  const cache = new Map();
  const styleFor = element => {
    if (!cache.has(element)) cache.set(element, win.getComputedStyle(element));
    return cache.get(element);
  };
  function geometry(element) {
    if (element.closest('[hidden],[aria-hidden="true"]') || !element.getClientRects().length) return null;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ancestry = [];
    for (let node = element; node; node = node.parentElement) {
      const style = styleFor(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || Number(style.opacity) === 0) return null;
      if (node !== element) ancestry.push({ node, style, rect: clientRect(node) });
      if (node === host) break;
    }
    let reachable = rect;
    // First remove legitimate out-of-scrollport content, independently per axis.
    ancestry.forEach(({ style, rect: port }) => {
      reachable = intersect(reachable, port, scrollOverflow(style.overflowX), scrollOverflow(style.overflowY));
    });
    if (!intersects(reachable)) return null;
    let visible = intersect(reachable, hostRect), hardClipped = false;
    ancestry.forEach(({ style, rect: port }) => {
      const x = clipsOverflow(style.overflowX) && !scrollOverflow(style.overflowX);
      const y = clipsOverflow(style.overflowY) && !scrollOverflow(style.overflowY);
      if (x && (reachable.left < port.left - EPSILON || reachable.right > port.right + EPSILON)
        || y && (reachable.top < port.top - EPSILON || reachable.bottom > port.bottom + EPSILON)) hardClipped = true;
      visible = intersect(visible, port, x, y);
    });
    return { rect, reachable, visible: intersects(visible), hardClipped };
  }
  const nodes = ui.root.querySelectorAll('*');
  let horizontal = 0, panels = 0, smallButtons = 0, dialogCount = 0, dialogsOutside = 0;
  let hardRoots = 0, clippedControls = 0, unreachableControls = 0, visibleButtons = 0;
  const evidence = { horizontal: [], panels: [], buttons: [], dialogs: [], clipped: [] };
  const addEvidence = (group, element) => { if (evidence[group].length < 6) evidence[group].push(selector(element)); };
  let scanned = 0;
  // Include the actual root itself as well as its children, but no test decoration.
  for (let position = -1; position < nodes.length && scanned < MAX_NODES; position++) {
    const element = position < 0 ? ui.root : nodes[position]; scanned++;
    const g = geometry(element);
    if (!g) continue;
    const withinVerticalBand = g.reachable.bottom > hostRect.top && g.reachable.top < hostRect.bottom;
    const hardHorizontal = withinVerticalBand && (g.reachable.left < hostRect.left - EPSILON || g.reachable.right > hostRect.right + EPSILON);
    // Vertical main content may be long, but unintended horizontal scrolling of
    // its shell is a reflow finding. Deliberate nav/map/tower-strip scroll is legal.
    const shellScrollX = g.visible && element.matches('.ember-ui,.em-safe,.em-screen,.em-content,.em-run-scroll,.em-bottom,.em-dialog')
      && element.scrollWidth > element.clientWidth + EPSILON;
    if (hardHorizontal || shellScrollX) {
      horizontal++; addEvidence('horizontal', element);
    }
    const isPanel = element.matches('.em-panel,.em-top,.em-bottom,.em-defense-alert');
    if (isPanel && outside(g.reachable, hostRect)) { panels++; addEvidence('panels', element); }
    if (element.matches('.ember-ui,.em-safe,.em-screen') && outside(g.reachable, hostRect)) hardRoots++;
    if (element.matches('.em-dialog')) {
      if (g.visible) dialogCount++;
      if (outside(g.reachable, hostRect)) { dialogsOutside++; addEvidence('dialogs', element); }
    }
    if (element.tagName === 'BUTTON' && g.visible) {
      visibleButtons++;
      if (g.rect.width < 44 || g.rect.height < 44) {
        smallButtons++; addEvidence('buttons', element);
      }
    }
    if (element.matches('button,input,select,a[href],summary') && !element.disabled) {
      if (g.hardClipped || outside(g.reachable, hostRect)) {
        clippedControls++; addEvidence('clipped', element);
        if (!g.visible) unreachableControls++;
      }
    }
  }
  const scrollCandidates = ui.root.querySelectorAll('.em-dialog,.em-content,.em-run-scroll,.em-bottom');
  let mainScroll = null;
  for (const candidate of scrollCandidates) {
    const g = geometry(candidate), style = styleFor(candidate);
    if (g && g.visible && scrollOverflow(style.overflowY)) { mainScroll = candidate; break; }
  }
  const scrollRect = mainScroll && mainScroll.getBoundingClientRect();
  const modal = ui.root.querySelector('.em-modal-layer[role="dialog"]');
  // Primitive-only, bounded flat result: no DOM, view/profile reference or nested tree.
  return Object.freeze({
    caseName: caseInfo.id, caseTitle: caseInfo.name, caseIndex: index, caseCount: total,
    screen: view.screen, tab: view.screen === 'menu' ? view.tab : '', phase: view.run?.phase || '',
    expeditionStage: view.expedition?.stage || '', dialogLabel: modal?.getAttribute('aria-label') || '',
    paused: !!view.paused, portrait: !!view.portrait, overflowActive: !!view.overflow,
    viewportWidth: win.innerWidth, viewportHeight: win.innerHeight,
    hostWidth: round(hostRect.width), hostHeight: round(hostRect.height),
    horizontalOverflowCount: clampCount(horizontal), panelBoundaryOutOfBoundsCount: clampCount(panels),
    hardRootOutOfBoundsCount: clampCount(hardRoots), visibleButtonCount: clampCount(visibleButtons),
    buttonsUnder44Count: clampCount(smallButtons), visibleDialogCount: clampCount(dialogCount),
    dialogsOutOfHost: dialogsOutside > 0, dialogsOutOfHostCount: clampCount(dialogsOutside),
    clippedControlCount: clampCount(clippedControls), unreachableControlCount: clampCount(unreachableControls),
    imagePendingCount:Array.from(ui.root.querySelectorAll('img')).filter(image=>!image.complete).length,
    imageErrorCount:Array.from(ui.root.querySelectorAll('img')).filter(image=>image.complete&&!image.naturalWidth).length,
    missingAssetCount:ui.root.querySelectorAll('.em-image-missing').length,
    missingAssetIds:Array.from(ui.root.querySelectorAll('.em-image-missing')).slice(0,8).map(element=>element.getAttribute('data-asset-id')).join(','),
    mainScrollSelector: mainScroll ? selector(mainScroll) : '',
    mainScrollWidth: scrollRect ? round(scrollRect.width) : 0, mainScrollHeight: scrollRect ? round(scrollRect.height) : 0,
    mainScrollClientWidth: mainScroll?.clientWidth || 0, mainScrollClientHeight: mainScroll?.clientHeight || 0,
    mainScrollContentWidth: mainScroll?.scrollWidth || 0, mainScrollContentHeight: mainScroll?.scrollHeight || 0,
    mainScrollTop: mainScroll ? round(mainScroll.scrollTop) : 0,
    mainScrollCanScrollY: !!mainScroll && mainScroll.scrollHeight > mainScroll.clientHeight + EPSILON,
    mainScrollCanScrollX: !!mainScroll && scrollOverflow(styleFor(mainScroll).overflowX)
      && mainScroll.scrollWidth > mainScroll.clientWidth + EPSILON,
    horizontalOverflowSelectors: evidence.horizontal.join(' | '), panelBoundarySelectors: evidence.panels.join(' | '),
    buttonsUnder44Selectors: evidence.buttons.join(' | '), dialogsOutOfHostSelectors: evidence.dialogs.join(' | '),
    clippedControlSelectors: evidence.clipped.join(' | '), scannedElementCount: scanned,
    measurementTruncated: nodes.length + 1 > MAX_NODES
  });
}

/** Existing publicAsset/manifestPathToUrl own normalization. Rebase their emitted
 * under-public suffix to the real tests/ parent, including nested preview prefixes.
 * No browser URL ever contains the source directory name public/. */
function testPageUrls(win) {
  const parent = new URL('../', win.location.href), helperBase = publicAsset('');
  return url => {
    if (typeof url !== 'string' || !url.startsWith(helperBase)) throw new Error('夹具资源地址不属于公开资源根');
    const target = new URL(url.slice(helperBase.length), parent);
    if (target.origin !== parent.origin || !target.pathname.startsWith(parent.pathname)) throw new Error('夹具只读取当前测试页项目资源');
    return target.href;
  };
}
async function json(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error('界面夹具资源读取失败（' + response.status + '）：' + new URL(url).pathname);
  return response.json();
}

async function open(initialCase) {
  const doc = document, win = doc.defaultView;
  if (!doc.getElementById('open-ui-layout') || doc.getElementById('app') || doc.querySelector('[data-ui-id="ember-ui"]')) {
    throw new Error('界面布局夹具只允许从现有内部测试页开启，不能附着在运行中的游戏上。');
  }
  if (Object.getOwnPropertyDescriptor(win, '__emberUiLayoutProbe')) throw new Error('已有布局探针，拒绝覆盖其他入口');
  const resolveUrl = testPageUrls(win);
  const [manifest, catalog, layoutConfig, scene] = await Promise.all([
    json(resolveUrl(publicAsset('data/asset_manifest.json'))),
    loadCatalog(url => fetch(resolveUrl(url), { cache: 'no-store' })),
    json(new URL('../config/layout.json', import.meta.url).href),
    json(new URL('../partymaker-scenes/ruins.scene.json', import.meta.url).href)
  ]);
  const fixtures = createUiLayoutFixtures({ catalog, scene });
  // Materialize all cases now: missing API/fields fail explicitly instead of empty UI.
  fixtures.cases.forEach((_, index) => fixtures.create(index));
  const byId = Object.create(null);
  for (const slot of manifest.slots || []) {
    if (!slot.id || !slot.path || byId[slot.id]) throw new Error('真实资源清单槽位无效或重复');
    byId[slot.id] = slot;
    registerAsset(slot.id, { kind: 'image', src: resolveUrl(manifestPathToUrl(slot.path)), assembly: slot.assembly });
  }
  const assets = { byId, url(id) { return byId[id] ? getAsset(id)?.src || '' : ''; } };
  if (!assets.url('home_base_full') || !assets.url('env_ruins')) throw new Error('真实基地/废墟背景未登记');
  // Wait for actual image decoding, not a fixed screenshot delay. World enemy
  // parts and unused maps are intentionally not loaded by this UI-only fixture.
  const fixtureImages=[];
  const imageIds=(manifest.slots || []).filter(slot=>slot.category==='ui' || slot.category==='hero'
    || ['home_base_full','env_ruins'].includes(slot.id)
    || /^(brand_result_|brand_icon|mat_|tower_|module_icon_|node_|tech_|home_module_|relic_|affix_|incident_|item_)/.test(slot.id)).map(slot=>slot.id);
  await Promise.all(imageIds.map(id=>new Promise((resolve,reject)=>{
    const image=new Image();fixtureImages.push(image);
    image.onerror=()=>reject(new Error('界面素材未能载入：'+id));
    image.onload=()=>{
      if(typeof image.decode==='function')image.decode().then(resolve,reject);
      else resolve();
    };
    image.src=assets.url(id);
  })));

  const host = doc.createElement('div');
  host.id = 'ember-ui-layout-fixture'; host.setAttribute('data-ui-id', 'ui-fixture-host');
  host.setAttribute('aria-label', '只读界面布局检查，不是实际游戏流程');
  // Only test-host/background/badge geometry; never override an EmberUI selector.
  host.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;padding:0;margin:0;border:0;overflow:hidden;z-index:2147483000;background-position:center;background-size:cover;';
  const badge = doc.createElement('div');
  badge.setAttribute('data-ui-id', 'ui-fixture-name'); badge.setAttribute('aria-hidden', 'true');
  badge.style.cssText = 'position:absolute;top:0;left:0;max-width:100%;height:12px;overflow:hidden;white-space:nowrap;pointer-events:none;z-index:100;font:9px/12px sans-serif;color:#fff;background:#16121d;';
  // The tests page has an unscoped button margin. Suspend its HEAD style sheets
  // instead of inventing corrective production CSS; restore them exactly on close.
  const pageStyles = Array.from(doc.querySelectorAll('head > style')).map(element => ({ element, disabled: element.disabled }));
  const pageOverflow = [doc.documentElement, doc.body].map(element => ({ element,
    value: element.style.getPropertyValue('overflow'), priority: element.style.getPropertyPriority('overflow') }));
  const previousFocus = doc.activeElement;
  let ui, gameLayout, disposed = false, index = initialCase, view;
  const oldConfigs = Object.getOwnPropertyDescriptor(win, '__PM_PROJECT_CONFIGS__');
  function restoreConfigs() {
    if (oldConfigs) Object.defineProperty(win, '__PM_PROJECT_CONFIGS__', oldConfigs);
    else delete win.__PM_PROJECT_CONFIGS__;
  }
  function paint() {
    if (disposed) return;
    const item = fixtures.cases[index];
    host.style.backgroundImage = 'url("' + assets.url(view.screen === 'playing' ? 'env_ruins' : 'home_base_full').replace(/["\\\n\r]/g, '\\$&') + '")';
    ui.render(view);
    badge.textContent = (index + 1) + '/' + fixtures.cases.length + ' ' + item.name + ' · 仅布局 · F2/F3/Esc';
    badge.title = item.id + ' | screen=' + view.screen + ' | tab=' + (view.tab || '') + ' | phase=' + (view.run?.phase || '')
      + ' | stage=' + (view.expedition?.stage || '') + '；不证明游戏流程';
  }
  function show(next) {
    if (disposed) return;
    index = (next + fixtures.cases.length) % fixtures.cases.length;
    view = fixtures.create(index);
    // A new case is not a new UI implementation. Reset only the UI's local modal.
    ui.local.settings = false; ui.local.settingsPaused = false; ui.local.error = ''; ui.local.revision++;
    paint();
    if (fixtures.cases[index].id === 'menu-codex') {
      Array.from(ui.root.querySelectorAll('.em-codex-group > summary')).slice(0, 2).forEach(summary => {
        if (!summary.parentElement.open) summary.click();
      });
    }
    if (fixtures.cases[index].id === 'settings') ui.root.querySelector('[data-ui-id="settings-open"]')?.click();
  }
  function showId(id) { const next = fixtures.cases.findIndex(item => item.id === id); if (next >= 0) show(next); }
  function command(type, payload = {}) {
    if (disposed) return;
    // Allow-listed presentation navigation only, NEVER a domain/controller dispatch.
    if (type === 'tab' && fixtures.cases.some(item => item.screen === 'menu' && item.tab === payload.tab)) return showId('menu-' + payload.tab);
    if (type === 'pause' && view.screen === 'playing') view = { ...view, paused: !view.paused };
    else if (type === 'settings') view = { ...view, settings: { ...view.settings,
      ...(typeof payload.sound === 'boolean' ? { sound: payload.sound } : {}),
      ...(Number.isFinite(payload.volume) ? { volume: Math.max(0, Math.min(1, payload.volume)) } : {}) } };
    else if (type === 'selectPoint' && catalog.points.some(item => item.id === payload.id)) view = { ...view, selectedPoint: payload.id };
    else if (type === 'selectHero' && view.profile.heroes[payload.id]) view = { ...view, selectedHero: payload.id };
    else if (type === 'selectTower' && catalog.towers.some(item => item.id === payload.kind)) view = { ...view, selectedTower: payload.kind };
    else if (type === 'selectSlot' && view.run?.slots.some(item => item.id === payload.slotId)) view = { ...view, selectedSlot: payload.slotId };
    else if (type === 'toggleModule' && view.profile.modules.some(item => item.id === payload.id)) {
      const loadout = view.loadout.includes(payload.id) ? view.loadout.filter(id => id !== payload.id) : [...view.loadout, payload.id];
      const used = loadout.reduce((sum, id) => sum + (view.moduleDefinitions.find(def => def.id === view.profile.modules.find(item => item.id === id).kind)?.slots || 0), 0);
      if (used <= view.stats.capacity) view = { ...view, loadout, loadoutUsed: used };
    }
    else if (type === 'node' && view.expedition?.stage === 'map') view = fixtures.enterNode(view, payload.id);
    else if (type === 'startRun') return showId('defense-prepare');
    else if (type === 'startDefense') return showId('defense-running');
    else if (type === 'close') return showId('choice');
    else if (type === 'continue') return showId('relicChoice');
    else if (type === 'relic' || type === 'incident') return showId('defense-running');
    else if (type === 'explore' || type === 'exploreContinue') return showId('expedition-map');
    else if (type === 'returnDefense') return showId('choice');
    else if (type === 'extract') return showId('result-success');
    else if (type === 'backHome') return showId('menu-home');
    else if (type === 'overflow') view = { ...view, overflow: null };
    else if (type.startsWith('drag')) return;
    else view = { ...view, message: '只读布局检查：此控件不执行规则、不发奖、不支付、不保存，也不复制或分享。用 F2/F3 检查其他静态界面。' };
    paint();
  }
  function onKey(event) {
    if (disposed || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    if (!['F2', 'F3', 'Escape'].includes(event.key)) return;
    if (event.key !== 'Escape' && event.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.key === 'Escape') destroy(); else show(index + (event.key === 'F2' ? 1 : -1));
  }
  const probe = () => disposed ? null : measure(host, ui, view, fixtures.cases[index], index, fixtures.cases.length);
  function destroy() {
    if (disposed) return;
    disposed = true; win.removeEventListener('keydown', onKey, true);
    if (win.__emberUiLayoutProbe === probe) delete win.__emberUiLayoutProbe;
    delete win.__emberDebugRun;
    if (ui) ui.destroy();
    if (gameLayout) gameLayout.destroy();
    host.remove(); pageStyles.forEach(({ element, disabled }) => { element.disabled = disabled; });
    pageOverflow.forEach(({ element, value, priority }) => {
      if (value) element.style.setProperty('overflow', value, priority); else element.style.removeProperty('overflow');
    });
    if (previousFocus?.isConnected && typeof previousFocus.focus === 'function') previousFocus.focus();
    if (active === handle) active = null;
  }
  const handle = Object.freeze({ next: () => show(index + 1), previous: () => show(index - 1), destroy });
  try {
    pageStyles.forEach(({ element }) => { element.disabled = true; });
    pageOverflow.forEach(({ element }) => { element.style.setProperty('overflow', 'hidden'); });
    doc.body.appendChild(host);
    // The ONLY configuration write is temporary test-page bootstrap for the existing
    // singleton. No safe constants, second layout instance or alternate engine.
    Object.defineProperty(win, '__PM_PROJECT_CONFIGS__', { configurable: true, writable: true,
      value: { ...(win.__PM_PROJECT_CONFIGS__ || {}), 'src/config/layout.json': layoutConfig } });
    try { gameLayout = getGameLayout(); gameLayout.configure(layoutConfig); }
    finally { restoreConfigs(); }
    ui = new EmberUI({ host, assets, command }); // Constructor runs applyEmberTextures.
    host.appendChild(badge);
    show(index);
    Object.defineProperty(win, '__emberUiLayoutProbe', { configurable: true, writable: false, value: probe });
    win.__emberDebugRun = () => disposed ? null : view.run;
    win.addEventListener('keydown', onKey, true);
    active = handle;
    return handle;
  } catch (error) { destroy(); throw error; }
}

/** Start only from tests/index.html. Returns {next(), previous(), destroy()}.
 * No arbitrary view/state setter, evaluation hook or production-game observation. */
export async function startUiLayoutFixture({ initialCase = 0 } = {}) {
  if (active) return active;
  if (opening) return opening;
  if (!Number.isInteger(initialCase) || initialCase < 0 || initialCase >= UI_LAYOUT_CASES.length) throw new RangeError('界面夹具编号超出案例范围');
  opening = open(initialCase);
  try { return await opening; } finally { opening = null; }
}
