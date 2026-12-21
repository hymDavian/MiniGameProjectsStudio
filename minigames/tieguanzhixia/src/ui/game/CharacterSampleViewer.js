import { UiComponent } from '../componentBase.js';
import { publicAsset } from '../publicAsset.js';
import { CutoutRig } from '../../characters/cutoutRig.js';
import { IRON_GUARD_SOUTH_RIG, SAMPLE_ACTIONS } from '../../characters/ironGuardSouthRig.js';
import { IRON_GUARD_NORTH_RIG, NORTH_MOTION } from '../../characters/ironGuardNorthRig.js';
import { SOUTH_ATLAS_MANIFEST, validateCutoutAtlasHeader, prepareCutoutAtlasLayers } from '../../characters/southAtlas.js';

const SIZE = 512;
// 正式尺寸口径：设计文档中英雄总高（尖冠顶至足底）约60px（1080p逻辑像素），远景档为0.65。
const HERO_LOGICAL_HEIGHT = 60;
const FAR_SCALE = 0.65;
const COMPARE_WIDTH = 240;
const COMPARE_HEIGHT = 120;
const COMPARE_BASELINE = 92;
const DIRECTIONS = {
    south: {
        direction: 'south', label: '南向', option: '南向',
        sourceDir: 'public/generated/6db40ec7-5c3d-4797-9341-a07050253633/',
        referencePath: 'public/generated/91626cac-5436-4978-bf0c-5357fa4404de/00.webp',
        canvasSize: 1536, excludedIds: [0],
        atlasManifest: SOUTH_ATLAS_MANIFEST,
        profile: { direction: 'south', imagePath: 'public/characters/iron-guard/south/parts-atlas.png', partIds: Array.from({ length: 14 }, (_, i) => i + 1), comparisonIds: [13] },
        definition: IRON_GUARD_SOUTH_RIG, actions: SAMPLE_ACTIONS,
        sizeParts: { head: 12, sword: 13, shield: 14 },
        pendingIds: [4, 5], pendingNote: '（原标，待核）',
        eyebrow: '南向 · 分件动作试验',
        intro: '已有分件驱动，不追加生图；南向试验轴心待校准，未替换实战角色。',
        detail: '整理图集已补透明边并清理剑旁碎片，静态单层保留原始剑对照。腿件语义与隐藏面待核验，不使用整人底图补洞。',
        status: '图集已载入14层 · 原始剑片可对照 · 装配仍待校准',
    },
    north: {
        direction: 'north', label: '北向', option: '北向试装',
        sourceDir: 'public/generated/a4d8914a-0358-41c8-ad06-1e6f13fe917c/',
        referencePath: 'public/generated/6ceb771f-2864-48bf-a798-e83741c2bc04/00.webp',
        canvasSize: 1536, excludedIds: [0, 1],
        atlasManifest: 'public/characters/iron-guard/north/parts-atlas.json',
        profile: { direction: 'north', imagePath: 'public/characters/iron-guard/north/parts-atlas.png', partIds: Array.from({ length: 14 }, (_, i) => i + 2), comparisonIds: [] },
        definition: IRON_GUARD_NORTH_RIG, motion: NORTH_MOTION, actions: NORTH_MOTION.actions,
        sizeParts: { head: 4, sword: 15, shield: 14 },
        pendingIds: [3, 7], pendingNote: '（03/07同骨试装，待核）',
        eyebrow: '北向 · 独立分件动作试装',
        intro: '北向独立母图与分件试装，含待机、行走、挥剑、盾击、突进、受击、倒地、起身八项；不镜像南向，不替换实战角色。',
        detail: '仅使用02—15共14片候选，排除整人底图与背景。03/07同绑rightArmorGroup试装，不作胸中心；披风下隐藏面与甲片语义待核，不补造隐藏部件。挥剑等为背向试装曲线，尚未接实战命中时点。',
        status: '北向14候选已载入 · 03与07同骨试装 · 隐藏面待核',
    },
};

function loadImage(path, pendingImages) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        const detach = () => { image.onload = null; image.onerror = null; pendingImages.delete(cancel); };
        const cancel = () => { detach(); image.src = ''; reject(new Error('小样已销毁')); };
        pendingImages.add(cancel);
        image.onload = () => { detach(); resolve(image); };
        image.onerror = () => { detach(); image.src = ''; reject(new Error('素材图片加载失败')); };
        try { image.src = publicAsset(path); }
        catch (error) { detach(); image.src = ''; reject(error); }
    });
}

// 仅核验“端点解释”是否自洽；不把未声明语义的原始四元组升级成生产坐标合同。
function candidateLayers(manifest, config) {
    const size = config.canvasSize, ids = config.profile.partIds;
    if (!manifest || manifest.kind !== 'layer_stack' || !manifest.canvas || manifest.canvas.width !== size || manifest.canvas.height !== size || !Array.isArray(manifest.artifacts)) {
        throw new Error('小样画幅不符合预期');
    }
    const seenIds = new Set(), seenPaths = new Set(), layers = [];
    manifest.artifacts.forEach(item => {
        if (!item || !Number.isInteger(item.z_index) || (!ids.includes(item.z_index) && !config.excludedIds.includes(item.z_index)) || typeof item.path !== 'string' || item.path !== config.sourceDir + String(item.z_index).padStart(2, '0') + '.webp' || seenIds.has(item.z_index) || seenPaths.has(item.path)) {
            throw new Error('小样图层编号或路径重复、越界');
        }
        seenIds.add(item.z_index);
        seenPaths.add(item.path);
        if (config.excludedIds.includes(item.z_index)) return;
        const box = item.bounding_box && item.bounding_box.absolute;
        if (typeof item.name !== 'string' || !Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite) || !Number.isFinite(item.width) || !Number.isFinite(item.height) || item.width <= 0 || item.height <= 0 || item.has_transparency !== true) {
            throw new Error('小样图层资料不完整');
        }
        const width = box[2] - box[0], height = box[3] - box[1];
        if (box[0] < 0 || box[1] < 0 || box[2] > size || box[3] > size || width <= 0 || height <= 0 || Math.abs((width / height) / (item.width / item.height) - 1) > 0.015) {
            throw new Error('候选坐标未通过边界或比例检查');
        }
        layers.push({ path: item.path, name: item.name, width: item.width, height: item.height, z: item.z_index, box });
    });
    if (layers.length !== 14 || ids.length !== 14 || !ids.every(id => layers.some(layer => layer.z === id))) throw new Error('14个候选图层编号不完整');
    return layers.sort((a, b) => a.z - b.z);
}

// Rig拥有动作纹理；其余静态/母图Canvas由Viewer拥有。同一对象只释放一次。
function releaseCache(cache) {
    if (!cache || cache.released) return;
    cache.released = true;
    const canvases = new Set([cache.referenceCanvas]);
    cache.layers.forEach(layer => { canvases.add(layer.texture); canvases.add(layer.preparedTexture); });
    if (cache.rig) {
        Object.values(cache.rig.textures).forEach(item => canvases.delete(item.texture));
        cache.rig.destroy();
    }
    canvases.forEach(canvas => { if (canvas) { canvas.width = 0; canvas.height = 0; } });
}

export class CharacterSampleViewer extends UiComponent {
    constructor(onVisibilityChange) {
        super('iron-crown.character-sample', {});
        this.onVisibilityChange = onVisibilityChange;
        this.isOpen = false;
        this.destroyed = false;
        this.loadPromise = null;
        this.loading = false;
        this.loaded = false;
        this.direction = 'south';
        this.activeDirection = null;
        this.caches = new Map();
        this.pendingCache = null;
        this.pendingImages = new Set();
        this.layers = [];
        this.drawRevision = 0;
        this.rig = null;
        this.compareOn = false;
    }
    createElement() {
        const element = document.createElement('section');
        element.id = 'character-sample';
        element.className = 'ic-sample ic-panel';
        element.hidden = true;
        element.setAttribute('role', 'dialog');
        element.setAttribute('aria-modal', 'true');
        element.setAttribute('aria-labelledby', 'sample-title');
        element.innerHTML = `
            <header class="ic-sample-header">
                <div><span id="sample-eyebrow" class="ic-eyebrow">南向 · 分件动作试验</span><h2 id="sample-title">铁卫分件检视</h2></div>
                <button id="sample-close" data-ui-id="sample.close">返回大厅</button>
            </header>
            <div class="ic-sample-scroll">
                <p id="sample-intro" class="ic-sample-note">已有分件驱动，不追加生图；试验轴心待校准，未替换实战角色。</p>
                <p id="sample-status" role="status" aria-live="polite">尚未加载小样</p>
                <div class="ic-sample-controls">
                    <label for="sample-direction">方向</label>
                    <select id="sample-direction" data-ui-id="sample.direction"><option value="south">南向</option><option value="north">北向试装</option></select>
                    <button id="sample-all" data-ui-id="sample.all" disabled>全部候选层</button>
                    <label for="sample-layer">单层查看</label>
                    <select id="sample-layer" data-ui-id="sample.layer" disabled><option value="all">全部候选层</option></select>
                    <button id="sample-size" data-ui-id="sample.size" aria-pressed="false">放大细看</button>
                    <button id="sample-compare" data-ui-id="sample.compare" aria-pressed="false">正式尺寸对照</button>
                    <button id="sample-retry" hidden>重新加载</button>
                </div>
                <div class="ic-sample-controls ic-sample-motion-controls">
                    <label for="sample-action">动作</label>
                    <select id="sample-action" data-ui-id="sample.action" disabled>
                        <option value="static">静态回贴</option>
                    </select>
                    <button id="sample-play" data-ui-id="sample.play" disabled>播放动作</button>
                    <button id="sample-replay" data-ui-id="sample.replay" disabled>重播</button>
                    <button id="sample-bones" data-ui-id="sample.bones" aria-pressed="false" disabled>关节点</button>
                    <span id="sample-motion-state" aria-live="polite">静态回贴</span>
                </div>
                <div class="ic-sample-scrub">
                    <label for="sample-seek">时点</label>
                    <input id="sample-seek" data-ui-id="sample.seek" type="range" min="0" max="2.4" step="0.05" value="0" disabled>
                    <span id="sample-seek-time">—</span>
                    <span id="sample-phase">阶段：—</span>
                </div>
                <p id="sample-phase-note" class="ic-sample-note">蓄力与出招的秒数按所选动作换算；出招起点仅作命中时点参考，尚未接入实战结算。</p>
                <div class="ic-sample-compare" id="sample-compare-box" hidden>
                    <div class="ic-sample-compare-head"><span class="ic-eyebrow">正式尺寸对照</span><span id="sample-compare-meta">尚未载入</span></div>
                    <canvas id="sample-compare-canvas" width="240" height="120" data-asset-preview="true" aria-label="正式尺寸对照：1.0 档 60px，0.65 远景档约 39px"></canvas>
                    <p id="sample-compare-caption" class="ic-sample-note">口径：角色总高（尖冠顶端至足底）按 1080p 逻辑像素计约 60px；1.0 档即 60px，0.65 远景档约 39px。画布按 1:1 CSS 像素显示，不随“放大细看”或容器缩放，仅用于菜单检视。</p>
                </div>
                <div class="ic-sample-pictures">
                    <figure><figcaption id="sample-reference-caption">原始母图 · 独立对照</figcaption><canvas id="sample-reference" data-asset-preview="true" width="512" height="512" aria-label="南向静态母图"></canvas></figure>
                    <figure><figcaption id="sample-selection">全部候选层 · 尚未加载</figcaption><canvas id="sample-parts" data-asset-preview="true" width="512" height="512" aria-label="透明候选回贴与南向骨骼动作试验"></canvas></figure>
                </div>
                <p id="sample-detail" class="ic-sample-note">整理图集已补透明边并清理剑旁碎片，静态单层保留原始剑对照。腿件语义与隐藏面待核验，不使用整人底图补洞。</p>
            </div>`;
        return element;
    }
    mount(parent) {
        if (this.destroyed || this.el) return this;
        super.mount(parent);
        this.directionSelect = this.el.querySelector('#sample-direction');
        this.select = this.el.querySelector('#sample-layer');
        this.reference = this.el.querySelector('#sample-reference');
        this.parts = this.el.querySelector('#sample-parts');
        this.actionSelect = this.el.querySelector('#sample-action');
        this.seek = this.el.querySelector('#sample-seek');
        this.seekTime = this.el.querySelector('#sample-seek-time');
        this.phaseText = this.el.querySelector('#sample-phase');
        this.phaseNote = this.el.querySelector('#sample-phase-note');
        this.colors = { accent: getComputedStyle(this.el).getPropertyValue('--ic-gold').trim() || '#e8c87b' };
        const close = () => this.close();
        const direction = () => this.setDirection(this.directionSelect.value);
        const all = () => { if (this.canInspect()) { this.select.value = 'all'; this.drawSelection(); } };
        const change = () => this.drawSelection();
        const retry = () => this.ensureLoaded();
        const action = () => this.setMode(this.actionSelect.value);
        const play = () => { if (this.canAnimate()) { this.rig.toggle(); this.drawMotion(); } };
        const seek = () => { if (!this.canAnimate()) return; this.rig.seek(parseFloat(this.seek.value)); this.drawMotion(); this.syncMotionControls(); };
        const replay = () => { if (this.canAnimate()) { this.rig.replay(); this.drawMotion(); } };
        const bones = () => {
            if (!this.canAnimate()) return;
            this.rig.overlay = !this.rig.overlay;
            this.el.querySelector('#sample-bones').setAttribute('aria-pressed', String(this.rig.overlay));
            this.drawMotion();
        };
        const size = () => {
            const expanded = this.el.classList.toggle('is-expanded');
            const button = this.el.querySelector('#sample-size');
            button.textContent = expanded ? '适应窗口' : '放大细看';
            button.setAttribute('aria-pressed', String(expanded));
            this.el.querySelector('.ic-sample-scroll').scrollTop = 0;
        };
        const compare = () => {
            // 正式尺寸对照是独立显示档：画布始终 1:1 CSS 像素，不受“放大细看”影响。
            this.compareOn = !this.compareOn;
            const button = this.el.querySelector('#sample-compare');
            button.setAttribute('aria-pressed', String(this.compareOn));
            this.drawCompare();
            // 横屏可视区较矮，开关打开后把对照区滚入视野，避免只看到数值而看不到画布。
            const box = this.el.querySelector('#sample-compare-box');
            if (this.compareOn && box && !box.hidden && typeof box.scrollIntoView === 'function') box.scrollIntoView(true);
        };
        const key = event => { if (event.key === 'Escape' && this.isOpen) { event.stopPropagation(); this.close(); } };
        [['#sample-close', 'click', close], ['#sample-direction', 'change', direction], ['#sample-all', 'click', all], ['#sample-layer', 'change', change], ['#sample-retry', 'click', retry], ['#sample-size', 'click', size], ['#sample-compare', 'click', compare], ['#sample-action', 'change', action], ['#sample-seek', 'input', seek], ['#sample-play', 'click', play], ['#sample-replay', 'click', replay], ['#sample-bones', 'click', bones]].forEach(([selector, event, handler]) => {
            const target = this.el.querySelector(selector);
            target.addEventListener(event, handler);
            this.disposers.push(() => target.removeEventListener(event, handler));
        });
        const element = this.el;
        element.addEventListener('keydown', key);
        this.disposers.push(() => element.removeEventListener('keydown', key));
        return this;
    }
    render() {}
    canInspect() {
        return !this.destroyed && this.isOpen && this.loaded && !this.loading && Boolean(this.rig);
    }
    canAnimate() {
        return this.canInspect() && Object.prototype.hasOwnProperty.call(DIRECTIONS[this.activeDirection].actions, this.actionSelect.value);
    }
    open() {
        if (this.destroyed || !this.el) return;
        this.returnFocus = document.activeElement;
        this.isOpen = true;
        this.el.hidden = false;
        this.onVisibilityChange();
        this.el.querySelector('#sample-close').focus();
        this.ensureLoaded();
    }
    close(restoreFocus = true, notify = true) {
        if (this.destroyed || !this.el) return;
        if (this.rig) this.rig.stop();
        this.isOpen = false;
        this.syncMotionControls();
        this.el.hidden = true;
        if (notify) this.onVisibilityChange();
        if (restoreFocus && this.returnFocus && document.documentElement.contains(this.returnFocus)) this.returnFocus.focus();
    }
    setDirection(direction) {
        if (this.destroyed || this.loading || !Object.prototype.hasOwnProperty.call(DIRECTIONS, direction)) return;
        this.directionSelect.value = direction;
        if (direction === this.direction) return;
        if (this.rig) this.rig.stop();
        this.direction = direction;
        this.ensureLoaded();
    }
    describeDirection(config) {
        this.directionSelect.value = config.direction;
        this.el.querySelector('#sample-eyebrow').textContent = config.eyebrow;
        this.el.querySelector('#sample-intro').textContent = config.intro;
        this.el.querySelector('#sample-detail').textContent = config.detail;
        this.el.querySelector('#sample-reference-caption').textContent = config.label + '原始母图 · 独立对照';
        this.reference.setAttribute('aria-label', config.label + '静态母图 · 独立对照');
        this.parts.setAttribute('aria-label', '透明候选回贴与' + config.label + '骨骼动作试验');
    }
    clearDisplay() {
        if (this.rig) this.rig.stop();
        this.loaded = false;
        this.activeDirection = null;
        this.layers = [];
        this.rig = null;
        [this.reference, this.parts].forEach(canvas => {
            const context = canvas.getContext('2d');
            if (context) context.clearRect(0, 0, canvas.width, canvas.height);
        });
        while (this.select.options.length > 1) this.select.remove(1);
        while (this.actionSelect.options.length > 1) this.actionSelect.remove(1);
        this.select.value = 'all';
        this.actionSelect.value = 'static';
        const d = this.el.dataset;
        Object.keys(d).forEach(key => {
            if (key.startsWith('motion') || key.startsWith('atlas') || ['direction', 'referenceCenterKind', 'assetMode', 'clearBorders', 'swordPixelsRemoved', 'rigTextureBytes'].includes(key)) delete d[key];
        });
        d.motionMode = 'static';
        d.motionPlaying = 'false';
        d.motionError = 'false';
        this.parts.dataset.drawnLayers = '0';
        this.parts.dataset.selection = 'none';
        this.parts.dataset.drawRevision = String(++this.drawRevision);
        this.el.querySelector('#sample-selection').textContent = '全部候选层 · 尚未加载';
        this.el.querySelector('#sample-bones').setAttribute('aria-pressed', 'false');
        const compareBox = this.el.querySelector('#sample-compare-box');
        if (compareBox) compareBox.hidden = true;
        if (this.seek) { this.seek.value = '0'; this.seek.disabled = true; }
        if (this.seekTime) this.seekTime.textContent = '—';
        if (this.phaseText) this.phaseText.textContent = '阶段：—';
        if (this.phaseNote) this.phaseNote.textContent = '蓄力与出招的秒数按所选动作换算；出招起点仅作命中时点参考，尚未接入实战结算。';
        Object.keys(this.el.dataset).forEach(key => { if (key.startsWith('compare')) delete this.el.dataset[key]; });
        this.el.dataset.compareMode = 'off';
    }
    ensureLoaded() {
        if (this.destroyed || !this.el || this.loadPromise) return this.loadPromise;
        if (this.loaded && this.activeDirection === this.direction) { this.syncMotionControls(); return; }
        const config = DIRECTIONS[this.direction];
        this.clearDisplay();
        this.describeDirection(config);
        this.el.querySelector('#sample-retry').hidden = true;
        const cached = this.caches.get(config.direction);
        if (cached) {
            try { if (this.isOpen) this.activate(config, cached); }
            catch (error) { this.loadFailed(config, error); }
            this.syncMotionControls();
            return;
        }
        this.loading = true;
        this.el.dataset.loadState = 'loading';
        this.el.querySelector('#sample-status').textContent = '正在读取独立母图与' + config.label + '分件图集…';
        this.syncMotionControls();
        const finalize = () => {
            this.loadPromise = null;
            this.loading = false;
            if (!this.destroyed) this.syncMotionControls();
        };
        this.loadPromise = this.load(config).then(cache => {
            if (this.destroyed) { releaseCache(cache); return; }
            this.caches.set(config.direction, cache);
            this.loading = false;
            // 关闭只允许后台缓存完成；不写入展示画面、不重新打开或续播。
            if (this.isOpen && this.direction === config.direction) this.activate(config, cache);
            else this.el.dataset.loadState = 'cached';
        }).catch(error => {
            if (!this.destroyed) this.loadFailed(config, error);
        }).then(finalize, error => { finalize(); throw error; });
        return this.loadPromise;
    }
    loadFailed(config, error) {
        this.loading = false;
        this.clearDisplay();
        this.el.dataset.loadState = 'error';
        this.el.querySelector('#sample-selection').textContent = config.label + '小样未就绪';
        this.el.querySelector('#sample-status').textContent = config.label + '小样加载或坐标检查未完成，可重新加载、切回已载入方向，或返回大厅正常演练。';
        this.el.querySelector('#sample-retry').hidden = false;
        this.syncMotionControls();
        console.warn('[铁卫小样]', error.message);
    }
    async load(config = DIRECTIONS[this.direction]) {
        const cache = { layers: [], rig: null, referenceCanvas: null, atlasMeta: null };
        this.pendingCache = cache;
        let mother = null, atlasImage = null;
        const checkAlive = () => { if (this.destroyed) throw new Error('小样已销毁'); };
        try {
            const responses = await Promise.all([
                fetch(publicAsset(config.sourceDir + 'manifest.json'), { cache: 'no-store' }),
                fetch(publicAsset(config.atlasManifest), { cache: 'no-store' }),
            ]);
            checkAlive();
            if (responses.some(response => !response.ok)) throw new Error('小样资料加载失败');
            const [manifest, atlasManifest] = await Promise.all(responses.map(response => response.json()));
            checkAlive();
            const layers = candidateLayers(manifest, config);
            validateCutoutAtlasHeader(atlasManifest, config.definition, config.profile);
            mother = await loadImage(config.referencePath, this.pendingImages);
            checkAlive();
            if (mother.naturalWidth !== config.canvasSize || mother.naturalHeight !== config.canvasSize) throw new Error('母图尺寸不符');
            cache.referenceCanvas = document.createElement('canvas');
            cache.referenceCanvas.width = SIZE;
            cache.referenceCanvas.height = SIZE;
            const referenceContext = cache.referenceCanvas.getContext('2d');
            if (!referenceContext) throw new Error('无法绘制小样');
            referenceContext.drawImage(mother, 0, 0, SIZE, SIZE);
            mother.src = '';
            mother = null;
            // 每个方向只解码一张图集；准备成功的14片与独立母图一起激活。
            atlasImage = await loadImage(config.profile.imagePath, this.pendingImages);
            checkAlive();
            cache.layers = prepareCutoutAtlasLayers(atlasManifest, layers, atlasImage, config.definition, config.profile);
            cache.atlasMeta = {
                width: atlasImage.naturalWidth, height: atlasImage.naturalHeight,
                partCount: cache.layers.length,
                tileCount: atlasManifest.parts.reduce((count, part) => count + 1 + (part.original_region ? 1 : 0), 0),
            };
            cache.rig = new CutoutRig(config.definition, cache.layers, config.motion);
            cache.rig.stop();
            return cache;
        } catch (error) {
            releaseCache(cache);
            throw error;
        } finally {
            if (mother) mother.src = '';
            if (atlasImage) atlasImage.src = '';
            if (this.pendingCache === cache) this.pendingCache = null;
        }
    }
    activate(config, cache) {
        if (this.destroyed || !this.isOpen) return;
        cache.rig.stop();
        cache.rig.overlay = false;
        const context = this.reference.getContext('2d');
        if (!context) throw new Error('无法绘制母图对照');
        this.layers = cache.layers;
        this.rig = cache.rig;
        this.activeDirection = config.direction;
        while (this.select.options.length > 1) this.select.remove(1);
        this.layers.forEach(layer => {
            const option = document.createElement('option');
            option.value = String(layer.z);
            option.textContent = this.layerLabel(layer, config);
            this.select.appendChild(option);
        });
        while (this.actionSelect.options.length > 1) this.actionSelect.remove(1);
        Object.keys(config.actions).forEach(id => {
            const option = document.createElement('option');
            option.value = id;
            option.textContent = config.actions[id].name;
            this.actionSelect.appendChild(option);
        });
        this.select.value = 'all';
        this.actionSelect.value = 'static';
        this.el.querySelector('#sample-bones').setAttribute('aria-pressed', 'false');
        this.loaded = true;
        this.drawSelection();
        context.clearRect(0, 0, SIZE, SIZE);
        context.drawImage(cache.referenceCanvas, 0, 0);
        const d = this.el.dataset, meta = cache.atlasMeta;
        d.direction = config.direction;
        d.assetMode = 'atlas';
        d.atlasWidth = String(meta.width);
        d.atlasHeight = String(meta.height);
        d.atlasPartCount = String(meta.partCount);
        d.atlasTileCount = String(meta.tileCount);
        d.clearBorders = String(this.rig.clearBorders);
        d.swordPixelsRemoved = String(this.rig.swordPixelsRemoved);
        d.rigTextureBytes = String(this.rig.bytes);
        d.motionError = 'false';
        d.loadState = 'ready';
        this.el.querySelector('#sample-status').textContent = config.status;
        this.syncMotionControls();
    }
    layerLabel(layer, config = DIRECTIONS[this.activeDirection]) {
        return layer.name + (config.pendingIds.includes(layer.z) ? config.pendingNote : '');
    }
    setMode(mode) {
        if (!this.canInspect()) return;
        if (mode === 'static') { this.drawSelection(); return; }
        if (!Object.prototype.hasOwnProperty.call(DIRECTIONS[this.activeDirection].actions, mode)) return;
        this.select.value = 'all';
        this.actionSelect.value = mode;
        this.el.dataset.motionMode = mode;
        this.el.dataset.motionError = 'false';
        this.rig.select(mode);
        this.drawMotion();
    }
    syncMotionControls() {
        if (this.destroyed || !this.el || !this.actionSelect) return;
        const ready = this.canInspect(), active = this.canAnimate();
        this.directionSelect.disabled = this.loading;
        this.select.disabled = !ready;
        this.actionSelect.disabled = !ready;
        this.el.querySelector('#sample-all').disabled = !ready;
        this.el.querySelector('#sample-retry').disabled = this.loading;
        ['sample-play', 'sample-replay', 'sample-bones'].forEach(id => { this.el.querySelector('#' + id).disabled = !active; });
        const rig = this.rig;
        this.el.dataset.motionPlaying = String(Boolean(rig && rig.playing));
        if (rig) {
            this.el.dataset.motionTime = rig.elapsed.toFixed(5);
            this.el.dataset.motionPausedAt = rig.pausedAt.toFixed(5);
            this.el.dataset.motionCompleted = String(rig.completed);
            this.el.dataset.motionReplays = String(rig.replays);
        }
        const playText = !rig || rig.completed ? '播放动作' : rig.playing ? '暂停动作' : '继续动作';
        const status = this.loading ? '正在加载方向小样' : !this.loaded ? '小样尚未就绪' : this.actionSelect.value === 'static' ? '静态回贴' : rig.completed ? '动作已结束，可重播' : rig.playing ? '动作播放中' : '动作已暂停';
        const setText = (id, text) => { const node = this.el.querySelector('#' + id); if (node.textContent !== text) node.textContent = text; };
        setText('sample-play', active ? playText : '播放动作');
        setText('sample-motion-state', status);
        // 时点拖动条：只有一个动作可选时才启用，拖动即暂停并定格到该秒。
        const clip = active ? DIRECTIONS[this.activeDirection].actions[this.actionSelect.value] : null;
        if (this.seek) {
            this.seek.disabled = !clip;
            if (clip && rig) {
                const value = Math.min(clip.duration, rig.elapsed);
                this.seek.max = clip.duration.toFixed(2);
                this.seek.value = String(value.toFixed(2));
                setText('sample-seek-time', value.toFixed(2) + ' / ' + clip.duration.toFixed(2) + ' 秒');
            } else {
                this.seek.value = '0';
                setText('sample-seek-time', '—');
            }
        }
        if (this.phaseText) {
            const names = { anticipation: '蓄力', guard: '架盾', strike: '出招', recovery: '收势', loop: '循环', complete: '已结束', static: '无' };
            const phase = clip && rig && rig.lastState ? rig.lastState.phase : null;
            this.phaseText.textContent = '阶段：' + (phase ? (names[phase] || phase) : '—');
        }
        if (this.phaseNote) {
            if (!clip) this.phaseNote.textContent = '蓄力与出招的秒数按所选动作换算；出招起点仅作命中时点参考，尚未接入实战结算。';
            else if (clip.loop) this.phaseNote.textContent = '循环片段，总长 ' + clip.duration.toFixed(2) + ' 秒，无命中时点。';
            else {
                const total = clip.duration;
                const strike = (clip.windupRatio * total).toFixed(2);
                const end = (clip.strikeEndRatio * total).toFixed(2);
                this.phaseNote.textContent = '蓄力 0.00—' + strike + ' 秒 · 出招 ' + strike + '—' + end + ' 秒 · 收势 ' + end + '—' + total.toFixed(2) + ' 秒 · 命中参考 ' + strike + ' 秒';
            }
        }
    }
    drawMotion() {
        if (!this.canAnimate()) return;
        try {
            const state = this.rig.draw(this.parts, this.colors);
            const d = this.el.dataset;
            const coordinate = (key, value) => { if (Number.isFinite(value)) d[key] = value.toFixed(5); else delete d[key]; };
            d.motionFrames = String(state.frames); d.motionBoneCount = String(state.boneCount);
            coordinate('motionSwordX', state.swordX); coordinate('motionSwordY', state.swordY);
            d.motionAttachmentError = String(state.attachmentError);
            d.motionShieldAttachmentError = String(state.shieldAttachmentError);
            if (typeof state.shieldBehind === 'boolean') d.motionShieldBehind = String(state.shieldBehind);
            else delete d.motionShieldBehind;
            coordinate('motionShieldCenterX', state.shieldCenterX); coordinate('motionShieldCenterY', state.shieldCenterY);
            // 北向参考为可见领甲，不能冒充南向胸中心；所有诊断值均取自实际draw state。
            coordinate('motionChestCenterX', this.activeDirection === 'south' ? state.chestCenterX : null);
            coordinate('motionChestCenterY', this.activeDirection === 'south' ? state.chestCenterY : null);
            if (typeof state.referenceCenterKind === 'string') d.referenceCenterKind = state.referenceCenterKind;
            else delete d.referenceCenterKind;
            coordinate('motionReferenceCenterX', state.referenceCenterX); coordinate('motionReferenceCenterY', state.referenceCenterY);
            if (Number.isFinite(state.groupCount)) d.motionGroupCount = String(state.groupCount);
            else delete d.motionGroupCount;
            if (typeof state.groupBindingValid === 'boolean') d.motionGroupBindingValid = String(state.groupBindingValid);
            else delete d.motionGroupBindingValid;
            d.motionPhase = state.phase;
            coordinate('motionRootX', state.rootX); coordinate('motionRootY', state.rootY); coordinate('motionRootAngle', state.rootAngle);
            d.motionError = 'false';
            this.parts.dataset.drawnLayers = String(state.layerCount);
            this.parts.dataset.selection = 'motion-' + state.action;
            this.parts.dataset.drawRevision = String(++this.drawRevision);
            this.el.querySelector('#sample-selection').textContent = DIRECTIONS[this.activeDirection].actions[state.action].name + ' · 试验绑定';
            this.syncMotionControls();
            this.drawCompare();
        } catch (error) {
            this.rig.stop();
            this.syncMotionControls();
            this.el.dataset.motionError = 'true';
            this.el.querySelector('#sample-motion-state').textContent = '动作绘制未完成，可切回静态查看';
            console.warn('[铁卫动作小样]', error.message);
        }
    }
    update(deltaMs) {
        if (!this.canAnimate() || !this.el || this.el.hidden || document.hidden) return;
        try {
            if (this.rig.update(deltaMs)) this.drawMotion();
        } catch (error) {
            // 隔离样板异常，不能中断GameApp的下一帧或实战入口。
            this.rig.stop();
            this.syncMotionControls();
            this.el.dataset.motionError = 'true';
            this.el.querySelector('#sample-motion-state').textContent = '动作更新未完成，可切回静态查看';
            console.warn('[铁卫动作小样]', error.message);
        }
    }
    drawSelection() {
        if (!this.canInspect()) return;
        this.rig.stop();
        this.actionSelect.value = 'static';
        this.el.dataset.motionMode = 'static';
        this.el.dataset.motionError = 'false';
        this.syncMotionControls();
        const selected = this.select.value;
        const layers = selected === 'all' ? this.layers : this.layers.filter(layer => String(layer.z) === selected);
        const config = DIRECTIONS[this.activeDirection], size = config.canvasSize;
        const context = this.parts.getContext('2d');
        if (!context) throw new Error('无法绘制回贴');
        context.clearRect(0, 0, SIZE, SIZE);
        layers.forEach(layer => {
            const box = layer.box;
            context.drawImage(layer.texture, box[0] * SIZE / size, box[1] * SIZE / size, (box[2] - box[0]) * SIZE / size, (box[3] - box[1]) * SIZE / size);
        });
        this.parts.dataset.drawnLayers = String(layers.length);
        this.parts.dataset.selection = selected;
        this.parts.dataset.drawRevision = String(++this.drawRevision);
        this.el.querySelector('#sample-selection').textContent = selected === 'all' ? '全部候选层 · 14层' : layers.length ? '仅查看：' + this.layerLabel(layers[0], config) : '未选择候选层';
        this.drawCompare();
    }
    compareSpec() {
        const config = DIRECTIONS[this.activeDirection], rig = this.rig;
        if (!config || !rig) return null;
        const bounds = rig.measure();
        const scale = HERO_LOGICAL_HEIGHT / bounds.height;
        const round = value => Math.round(value * scale);
        const head = rig.partExtent(config.sizeParts.head);
        const sword = rig.partExtent(config.sizeParts.sword);
        const shield = rig.partExtent(config.sizeParts.shield);
        return {
            logicalHeight: HERO_LOGICAL_HEIGHT,
            farHeight: Math.round(HERO_LOGICAL_HEIGHT * FAR_SCALE),
            total: round(bounds.height),
            crown: head ? round(head.height) : null,
            sword: sword ? round(Math.max(sword.width, sword.height)) : null,
            shield: shield ? round(shield.height) : null,
        };
    }
    // 菜单内的正式尺寸对照：不动世界坐标、不接入战斗，只把当前姿态画到真实像素高度。
    drawCompare() {
        if (this.destroyed || !this.el) return;
        const box = this.el.querySelector('#sample-compare-box'), canvas = this.el.querySelector('#sample-compare-canvas');
        if (!box || !canvas) return;
        this.el.dataset.compareMode = this.compareOn ? 'on' : 'off';
        if (!this.compareOn || !this.canInspect()) {
            box.hidden = true;
            this.el.querySelector('#sample-compare-meta').textContent = this.compareOn ? '小样尚未就绪' : '尚未开启';
            return;
        }
        const spec = this.compareSpec();
        if (!spec) { box.hidden = true; return; }
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.round(COMPARE_WIDTH * dpr), height = Math.round(COMPARE_HEIGHT * dpr);
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
        const rest = this.actionSelect.value === 'static' || !this.canAnimate();
        this.rig.drawSized(canvas, { heightPx: spec.logicalHeight, dpr, centerX: 70, baselineY: COMPARE_BASELINE, rest });
        this.rig.drawSized(canvas, { heightPx: spec.farHeight, dpr, centerX: 172, baselineY: COMPARE_BASELINE, rest, clear: false });
        const context = canvas.getContext('2d');
        if (!context) return;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.strokeStyle = 'rgba(232,200,123,0.6)';
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(8, COMPARE_BASELINE + 0.5); context.lineTo(COMPARE_WIDTH - 8, COMPARE_BASELINE + 0.5);
        context.moveTo(16.5, COMPARE_BASELINE); context.lineTo(16.5, COMPARE_BASELINE - spec.logicalHeight);
        context.moveTo(12, COMPARE_BASELINE - spec.logicalHeight); context.lineTo(21, COMPARE_BASELINE - spec.logicalHeight);
        context.moveTo(12, COMPARE_BASELINE - spec.farHeight); context.lineTo(21, COMPARE_BASELINE - spec.farHeight);
        context.stroke();
        context.fillStyle = '#e8c87b';
        context.font = '9px sans-serif';
        context.textAlign = 'center';
        context.fillText('1.0', 70, 106);
        context.fillText('0.65', 172, 106);
        context.font = '8px sans-serif';
        context.fillStyle = 'rgba(232,200,123,0.8)';
        context.fillText(spec.logicalHeight + 'px', 70, 116);
        context.fillText(spec.farHeight + 'px', 172, 116);
        context.textAlign = 'left';
        context.fillStyle = '#e8c87b';
        context.fillText(spec.logicalHeight + 'px', 24, COMPARE_BASELINE - spec.logicalHeight + 3);
        context.fillStyle = 'rgba(232,200,123,0.8)';
        context.fillText(spec.farHeight + 'px', 24, COMPARE_BASELINE - spec.farHeight - 3);
        const part = value => value === null ? '—' : value + 'px';
        this.el.querySelector('#sample-compare-meta').textContent = '1.0 档 ' + spec.total + 'px · 0.65 档 ' + spec.farHeight + 'px · 头冠 ' + part(spec.crown) + ' · 剑 ' + part(spec.sword) + ' · 盾 ' + part(spec.shield);
        const d = this.el.dataset;
        d.compareDirection = this.activeDirection;
        d.compareLogicalHeight = String(spec.logicalHeight);
        d.compareFarHeight = String(spec.farHeight);
        d.compareTotal = String(spec.total);
        d.compareRest = String(rest);
        box.hidden = false;
    }
    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.isOpen = false;
        this.loaded = false;
        this.loading = false;
        // 取消尚未完成的图片解码，异步尾部只清理资源，绝不再写DOM。
        Array.from(this.pendingImages).forEach(cancel => cancel());
        releaseCache(this.pendingCache);
        this.pendingCache = null;
        this.caches.forEach(cache => releaseCache(cache));
        this.caches.clear();
        this.rig = null;
        this.layers = [];
        this.activeDirection = null;
        super.destroy();
    }
}
