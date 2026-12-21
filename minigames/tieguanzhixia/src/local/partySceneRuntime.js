/**
 * 本地测试台场景运行时（仅在没有平台注入 PartyMakerSceneRuntime 时启用）。
 *
 * 233 工坊预览/正式环境由宿主注入 window.PartyMakerSceneRuntime；
 * 在总集测试台（vite dev，顶层页面）里没有宿主，这里按同一份
 * src/partymaker-scenes/manifest.json + *.scene.json 提供最小只读实现：
 *   - 接口：ready / getManifest / getDocument / getState / resolveAsset / enter / exit
 *   - 用 DOM 渲染入口与点位场景，入口传送门带 .pm-scene-runtime__node--portal
 *   - 点击传送门派发 partymaker:scene-gameplay（exit-game / entry.start），交给游戏接管
 * 若平台随后注入真实运行时，本实现立即退场。
 */

const STAGE_CLASS = 'pm-local-scene-runtime';
const SCENE_ROOT_CLASS = 'pm-scene-runtime';
const PORTAL_CLASS = 'pm-scene-runtime__node--portal';

function shouldInstall() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (window.top !== window.self) return false; // 平台预览通常在 iframe 宿主里
  if (window.PartyMakerSceneRuntime) return false;
  // 233 构建/预览会注入 __PM_BUILD_PROFILE__，由宿主运行时负责；本地 vite dev 不会注入
  if (typeof window.__PM_BUILD_PROFILE__ !== 'undefined') return false;
  return true;
}

function install() {
  const base = () => new URL('.', document.baseURI).href;
  const assetUrl = (assetId) => {
    const raw = String(assetId || '').replace(/\\/g, '/').replace(/^\/+/, '');
    const rel = raw.startsWith('public/') ? raw.slice('public/'.length) : raw;
    return new URL(rel, base()).href;
  };

  const manifests = new Map();
  const documents = new Map();
  let manifest = null;
  let documentData = null;
  let state = { sceneId: '', sceneRevision: 0, manifestRevision: 0, nodeCount: 0 };
  let layer = null;
  let layerStage = null;
  let disposed = false;
  let renderToken = 0;

  async function fetchJson(url) {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error('SCENE_FETCH_FAILED: ' + url);
    return response.json();
  }

  async function loadScene(sceneId) {
    if (documents.has(sceneId)) return documents.get(sceneId);
    const entry = (manifest.scenes || []).find((scene) => scene.sceneId === sceneId);
    if (!entry) throw new Error('SCENE_NOT_FOUND: ' + sceneId);
    const doc = await fetchJson(new URL(entry.documentPath, base()).href);
    documents.set(sceneId, doc);
    return doc;
  }

  function ensureLayer() {
    if (layer) return layer;
    layer = document.createElement('div');
    layer.id = 'pm-local-scene-runtime';
    layer.className = STAGE_CLASS;
    layer.style.cssText = 'position:fixed;inset:0;overflow:hidden;z-index:1;background:#172128;';
    layerStage = document.createElement('div');
    layerStage.className = SCENE_ROOT_CLASS;
    layerStage.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;';
    layer.appendChild(layerStage);
    document.body.appendChild(layer);
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    return layer;
  }

  function fit() {
    if (!layerStage || !documentData) return;
    const width = documentData.canvas?.width || 1920;
    const height = documentData.canvas?.height || 1080;
    const scale = Math.min(window.innerWidth / width, window.innerHeight / height);
    const offsetX = (window.innerWidth - width * scale) / 2;
    const offsetY = (window.innerHeight - height * scale) / 2;
    layerStage.style.width = width + 'px';
    layerStage.style.height = height + 'px';
    layerStage.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
  }

  function nodeTransform(node) {
    const t = node.transform || {};
    const w = Number(t.width) || 0;
    const h = Number(t.height) || 0;
    const rotation = Number(t.rotation) || 0;
    const anchorX = Number.isFinite(t.anchorX) ? t.anchorX : 0.5;
    const anchorY = Number.isFinite(t.anchorY) ? t.anchorY : 0.5;
    const flipX = node.appearance?.flipX ? -1 : 1;
    const flipY = node.appearance?.flipY ? -1 : 1;
    return `translate(${Number(t.x) || 0}px, ${Number(t.y) || 0}px) rotate(${rotation}deg) ` +
      `scale(${flipX}, ${flipY}) translate(${-anchorX * w}px, ${-anchorY * h}px)`;
  }

  function createNodeElement(node) {
    const t = node.transform || {};
    const width = Number(t.width) || 0;
    const height = Number(t.height) || 0;
    const el = document.createElement('div');
    el.dataset.nodeId = node.id || '';
    el.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px;` +
      `transform:${nodeTransform(node)};transform-origin:0 0;pointer-events:none;` +
      `opacity:${Number.isFinite(node.appearance?.opacity) ? node.appearance.opacity : 1};`;
    if (node.type === 'text') {
      const content = node.content || {};
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = content.textAlign === 'left' ? 'flex-start' : content.textAlign === 'right' ? 'flex-end' : 'center';
      el.style.color = content.color || '#ffffff';
      el.style.fontSize = (content.fontSize || 32) + 'px';
      el.style.fontWeight = content.fontWeight || 700;
      el.style.fontFamily = 'system-ui, "Microsoft YaHei", sans-serif';
      el.style.whiteSpace = 'nowrap';
      el.textContent = content.text || '';
      return el;
    }
    if (node.resource?.assetId) {
      el.style.backgroundImage = `url("${assetUrl(node.resource.assetId)}")`;
      el.style.backgroundSize = '100% 100%';
      el.style.backgroundRepeat = 'no-repeat';
    }
    const gameplay = node.gameplay || {};
    if (gameplay.role === 'portal' || gameplay.logicKey === 'entry.start') {
      el.classList.add(PORTAL_CLASS);
      el.style.pointerEvents = 'auto';
      el.style.cursor = 'pointer';
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', node.name || '进入游戏');
      el.addEventListener('pointerup', () => activatePortal(node));
      el.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') activatePortal(node);
      });
    }
    return el;
  }

  function activatePortal(node) {
    if (disposed || !documentData) return;
    const gameplay = node.gameplay || {};
    const detail = {
      type: gameplay.portalAction || 'exit-game',
      logicKey: gameplay.logicKey || 'entry.start',
      sceneId: documentData.sceneId,
      nodeId: node.id,
    };
    void api.exit();
    window.dispatchEvent(new CustomEvent('partymaker:scene-gameplay', { detail }));
  }

  function render(doc) {
    ensureLayer();
    layerStage.innerHTML = '';
    const layers = new Map((doc.layers || []).map((item) => [item.id, item]));
    const nodes = [...(doc.nodes || [])].sort((a, b) =>
      ((layers.get(a.layerId)?.order) || 0) - ((layers.get(b.layerId)?.order) || 0) || (a.order || 0) - (b.order || 0));
    for (const node of nodes) {
      if (node.visible === false) continue;
      if (layers.get(node.layerId)?.visible === false) continue;
      layerStage.appendChild(createNodeElement(node));
    }
    layer.style.background = doc.canvas?.backgroundColor || '#172128';
    layer.style.display = 'block';
    fit();
  }

  const ready = (async () => {
    manifest = await fetchJson(new URL('src/partymaker-scenes/manifest.json', base()).href);
    const entrySceneId = manifest.entrySceneId || manifest.scenes?.[0]?.sceneId;
    const doc = await loadScene(entrySceneId);
    documentData = doc;
    state = {
      sceneId: doc.sceneId,
      sceneRevision: doc.revision,
      manifestRevision: manifest.revision,
      nodeCount: (doc.nodes || []).length,
    };
    // 场景层在 runtime.enter() 时才显示，避免开局覆盖游戏菜单。
    return { sceneId: state.sceneId };
  })();
  ready.catch((error) => console.warn('[本地场景运行时] 场景加载失败', error));

  const api = {
    local: true,
    ready,
    getManifest: () => manifest,
    getDocument: () => documentData,
    getState: () => ({ ...state }),
    resolveAsset: (assetId) => assetUrl(assetId),
    async enter(sceneId) {
      const doc = await loadScene(sceneId);
      renderToken += 1;
      documentData = doc;
      state = {
        sceneId: doc.sceneId,
        sceneRevision: doc.revision,
        manifestRevision: manifest?.revision || 0,
        nodeCount: (doc.nodes || []).length,
      };
      if (!disposed) {
        render(doc);
        window.dispatchEvent(new CustomEvent('partymaker:scene-enter', { detail: { sceneId } }));
      }
      return { sceneId };
    },
    async exit() {
      if (layer) layer.style.display = 'none';
      return true;
    },
  };

  function teardown() {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('resize', fit);
    window.removeEventListener('orientationchange', fit);
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    layer = null;
    layerStage = null;
  }

  // 让出给平台随后注入的真实运行时
  let current = api;
  Object.defineProperty(window, 'PartyMakerSceneRuntime', {
    configurable: true,
    enumerable: true,
    get: () => current,
    set: (value) => {
      if (value && value !== api) {
        current = value;
        teardown();
      }
    },
  });
  const platformWatch = setInterval(() => {
    if (disposed) { clearInterval(platformWatch); return; }
    if (window.PartyMakerSceneRuntime !== api) { clearInterval(platformWatch); teardown(); }
  }, 500);
}

export function installLocalSceneRuntime() {
  if (shouldInstall()) {
    try {
      install();
    } catch (error) {
      console.warn('[本地场景运行时] 初始化失败', error);
    }
  }
}

// 被 index.html 直接作为模块引用时（如 TapTap 渠道壳），模块求值即自动兜底安装；
// 业务入口显式调用 installLocalSceneRuntime() 时，shouldInstall 会识别已存在的运行时并幂等跳过。
installLocalSceneRuntime();