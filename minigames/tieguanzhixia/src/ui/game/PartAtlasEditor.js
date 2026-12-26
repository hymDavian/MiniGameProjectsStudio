import { UiComponent } from '../componentBase.js';
import { manifestPathToUrl } from '../publicAsset.js';
import {
    extractComponents, fitReferenceToSpace, isLoosePartAtlasPath, looseAtlasPartScale,
} from '../../world/partAtlasComponents.js';
import {
    BONE_OPTIONS, DEFAULT_BONES, RIG_SPACE, attackStyleForKey, displayHeightForKey, buildRigDefFromBindings,
} from '../../world/partAtlasDefaults.js';
import { clearDraftUnit, persistBindingToRigBindingsFile, readDraftStore, writeDraftStore } from '../../world/partAtlasBindingStore.js';
import { drawUnitRigEntry, reloadUnitRigsFromBindings } from '../../world/unitRig.js';

const INDEX_PATH = 'public/characters/units/part-atlas-index.json';
const MANIFEST_PATH = 'public/characters/units/unit-rigs.json';
const BINDINGS_PATH = 'public/characters/units/rig-bindings.json';
const EDITOR_STATE_KEY = 'tgx-part-atlas-editor-v1';

const PREVIEW_RIG_FOOT = 3;

function previewMetrics(canvas, def) {
    const foot = def.foot || [128, 234];
    const contentHeight = Math.max(1, def.contentHeight || RIG_SPACE);
    // 编辑器里按 256 逻辑坐标 1:1 对齐参考立绘与部件；战场里的身高缩放不参与预览对齐
    const displayScale = 1;
    const viewScale = Math.min(canvas.width, canvas.height) / RIG_SPACE * 0.88;
    return {
        foot,
        contentHeight,
        displayScale,
        viewScale,
        cx: canvas.width / 2,
        cy: canvas.height * 0.9,
        rigFootOffset: PREVIEW_RIG_FOOT,
    };
}

/** 预览用装配：把 height 抬到 contentHeight，使 drawUnitRigEntry 内 displayScale≈1 */
function defForPreview(def) {
    const contentHeight = Math.max(1, def.contentHeight || RIG_SPACE);
    return Object.assign({}, def, { height: contentHeight });
}

function rigWorldToCanvas(at, m) {
    const lx = (at[0] - m.foot[0]) * m.displayScale;
    const ly = (at[1] - m.foot[1]) * m.displayScale + m.rigFootOffset;
    return [m.cx + lx * m.viewScale, m.cy + ly * m.viewScale];
}

function canvasClientToPixel(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return [
        (clientX - rect.left) * (canvas.width / rect.width),
        (clientY - rect.top) * (canvas.height / rect.height),
    ];
}

function canvasPixelToRigWorld(lx, ly, m) {
    const wx = (lx - m.cx) / m.viewScale;
    const wy = (ly - m.cy) / m.viewScale;
    return [
        Math.round(m.foot[0] + wx / m.displayScale),
        Math.round(m.foot[1] + (wy - m.rigFootOffset) / m.displayScale),
    ];
}

const BONE_HINT_AT = {
    head: [128, 88],
    torso: [128, 148],
    armFront: [92, 132],
    armBack: [162, 128],
    legFront: [148, 198],
    legBack: [96, 200],
    weapon: [78, 160],
    shield: [168, 150],
    cloth: [128, 140],
};

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('图片加载失败'));
        image.src = url;
    });
}

function readEditorStore() {
    try {
        const raw = localStorage.getItem(EDITOR_STATE_KEY);
        if (!raw) return { version: 1, units: {} };
        const data = JSON.parse(raw);
        return data && data.units ? data : { version: 1, units: {} };
    } catch (_) {
        return { version: 1, units: {} };
    }
}

function writeEditorStore(store) {
    localStorage.setItem(EDITOR_STATE_KEY, JSON.stringify(store));
}

function bindingFromPart(part, index) {
    return { id: part.id || `p${index}`, box: part.box.slice(), bone: part.bone, at: part.at.slice(), z: index };
}

function defToEditorState(def) {
    if (!def) return null;
    const root = (def.bones || []).find(b => b.id === 'root');
    return {
        bindings: (def.parts || []).map(bindingFromPart),
        bones: JSON.parse(JSON.stringify(def.bones || DEFAULT_BONES)),
        foot: def.foot ? def.foot.slice() : (root ? [root.x, root.y] : [128, 234]),
        height: def.height,
        contentHeight: def.contentHeight,
        attackStyle: def.attackStyle,
        atlasPartScale: def.atlasPartScale,
        animationMode: def.animationMode === 'sprite' ? 'sprite' : 'parts',
    };
}

function emptyEditorState(key) {
    const root = DEFAULT_BONES.find(b => b.id === 'root');
    return {
        bindings: [],
        bones: JSON.parse(JSON.stringify(DEFAULT_BONES)),
        foot: root ? [root.x, root.y] : [128, 234],
        height: displayHeightForKey(key),
        contentHeight: 200,
        attackStyle: attackStyleForKey(key),
        animationMode: 'parts',
    };
}

export class PartAtlasEditor extends UiComponent {
    constructor(onVisibilityChange) {
        super('iron-crown.part-atlas-editor', {});
        this.onVisibilityChange = onVisibilityChange;
        this.isOpen = false;
        this.index = null;
        this.key = '';
        this.components = [];
        this.selectedId = '';
        this.unitState = emptyEditorState('');
        this.atlasImage = null;
        this.referenceImage = null;
        this.atlasPartScale = 1;
        this.referenceCanvas = null;
        this.previewPhase = 0;
        this.previewAttackPhase = 0;
        this.previewAction = 'idle';
        this.previewPlaying = true;
        this.previewSpeed = 1;
        this.status = '';
        this._raf = 0;
    }

    renderRoot() {
        const el = document.createElement('section');
        el.className = 'ic-part-atlas';
        el.id = 'part-atlas-editor';
        el.hidden = true;
        el.innerHTML = `
<header class="ic-part-atlas-header">
  <div><span class="ic-eyebrow">开发工具</span><h2>部位图集装配</h2></div>
  <button type="button" class="ic-small" id="part-atlas-close">关闭</button>
</header>
<div class="ic-part-atlas-actions ic-part-atlas-actions-top">
  <button type="button" class="ic-primary" id="part-atlas-save-top">保存</button>
  <button type="button" class="ic-small" id="part-atlas-save-sprite-top">保存·立绘整体活动</button>
  <button type="button" class="ic-small" id="part-atlas-restore-parts-top" hidden>恢复部件动画</button>
  <button type="button" class="ic-small" id="part-atlas-apply-top">应用运行时</button>
  <label class="ic-small ic-part-atlas-import">导入 JSON<input type="file" id="part-atlas-import-top" accept="application/json,.json" hidden></label>
</div>
<div class="ic-part-atlas-scroll">
  <p class="ic-part-atlas-note">包内已预填 <code>rig-bindings.json</code>。本地 dev 点<strong>保存</strong>写回文件。部件骨骼不理想时用<strong>保存·立绘整体活动</strong>：战场改贴整图呼吸/行走/出手，不再拆件摆动（装配数据仍保留，可恢复部件动画）。</p>
  <p class="ic-part-atlas-status" id="part-atlas-status"></p>
  <div class="ic-part-atlas-toolbar">
    <label>角色 <select id="part-atlas-key"></select></label>
    <label>骨骼 <select id="part-atlas-bone">${BONE_OPTIONS.map(o => `<option value="${o.id}">${o.label}</option>`).join('')}</select></label>
    <button type="button" class="ic-small" id="part-atlas-assign">指定到选中块</button>
    <button type="button" class="ic-small" id="part-atlas-raise">绘制层级+1</button>
    <button type="button" class="ic-small" id="part-atlas-detect">重新识别连通块</button>
    <button type="button" class="ic-small" id="part-atlas-load-manifest">载入自动骨骼</button>
    <button type="button" class="ic-small" id="part-atlas-clear-unit">清空本角色</button>
  </div>
  <div class="ic-part-atlas-meta">
    <label>身高 <input type="number" id="part-atlas-height" min="20" max="120" step="1"></label>
    <label>脚底 X <input type="number" id="part-atlas-foot-x" step="1"></label>
    <label>脚底 Y <input type="number" id="part-atlas-foot-y" step="1"></label>
    <label>内容高 <input type="number" id="part-atlas-content-h" step="1"></label>
    <label>攻击曲线 <select id="part-atlas-attack">
      <option value="swing">挥砍 swing</option><option value="melee">突刺 melee</option>
      <option value="bow">弓 bow</option><option value="cast">施法 cast</option>
    </select></label>
    <label>预览动作 <select id="part-atlas-motion"><option value="idle">待机</option><option value="walk">行走</option><option value="attack">攻击</option></select></label>
    <button type="button" class="ic-small" id="part-atlas-play" aria-pressed="true">暂停动画</button>
    <button type="button" class="ic-small" id="part-atlas-phase-reset">重置相位</button>
    <label class="ic-part-atlas-speed">速度 <input type="range" id="part-atlas-speed" min="25" max="200" value="100" aria-label="预览速度"></label>
    <span id="part-atlas-phase-label" class="ic-part-atlas-phase"></span>
  </div>
  <div class="ic-part-atlas-panels">
    <figure><figcaption>源图集（点击选块）</figcaption><canvas id="part-atlas-source" width="320" height="280"></canvas></figure>
    <figure><figcaption>256 装配预览（拖曳移动锚点）</figcaption><canvas id="part-atlas-preview" width="320" height="320"></canvas></figure>
    <figure><figcaption>参考立绘</figcaption><canvas id="part-atlas-ref" width="160" height="160"></canvas></figure>
  </div>
  <table class="ic-part-atlas-table"><thead><tr><th>块</th><th>源区域</th><th>骨骼</th><th>锚点</th><th>层级</th><th></th></tr></thead><tbody id="part-atlas-rows"></tbody></table>
</div>`;
        return el;
    }

    mount(parent) {
        this.el = this.renderRoot();
        parent.appendChild(this.el);
        this.wireEvents();
        return this;
    }

    wireEvents() {
        const q = id => this.el.querySelector(id);
        q('#part-atlas-close').addEventListener('click', () => this.close());
        q('#part-atlas-key').addEventListener('change', () => this.switchKey(q('#part-atlas-key').value));
        q('#part-atlas-assign').addEventListener('click', () => this.assignBone());
        q('#part-atlas-raise').addEventListener('click', () => this.raiseSelectedZ());
        q('#part-atlas-detect').addEventListener('click', () => this.detectComponents());
        q('#part-atlas-load-manifest').addEventListener('click', () => this.loadFromManifest());
        q('#part-atlas-clear-unit').addEventListener('click', () => this.clearCurrent());
        const bindTopBottom = (suffix, fn) => {
            const top = q(`#part-atlas-${suffix}-top`);
            const bottom = q(`#part-atlas-${suffix}`);
            if (top) top.addEventListener('click', () => fn());
            if (bottom) bottom.addEventListener('click', () => fn());
        };
        bindTopBottom('save', () => void this.saveBindings());
        bindTopBottom('apply', () => this.applyRuntime());
        const saveSprite = q('#part-atlas-save-sprite-top');
        const restoreParts = q('#part-atlas-restore-parts-top');
        if (saveSprite) saveSprite.addEventListener('click', () => void this.saveBindings('sprite'));
        if (restoreParts) restoreParts.addEventListener('click', () => void this.saveBindings('parts'));
        const onImport = e => this.importJson(e.target.files && e.target.files[0]);
        const importTop = q('#part-atlas-import-top');
        const importBottom = q('#part-atlas-import');
        if (importTop) importTop.addEventListener('change', onImport);
        if (importBottom) importBottom.addEventListener('change', onImport);
        q('#part-atlas-motion').addEventListener('change', e => {
            this.previewAction = e.target.value;
            this.previewAttackPhase = 0;
            this.updatePhaseLabel();
        });
        q('#part-atlas-play').addEventListener('click', () => this.togglePreviewPlay());
        q('#part-atlas-phase-reset').addEventListener('click', () => {
            this.previewPhase = 0;
            this.previewAttackPhase = 0;
            this.updatePhaseLabel();
            this.redrawPreviewOnly();
        });
        q('#part-atlas-speed').addEventListener('input', e => {
            this.previewSpeed = Math.max(0.25, Number(e.target.value) / 100 || 1);
        });
        ['height', 'foot-x', 'foot-y', 'content-h', 'attack'].forEach(suffix => {
            const el = q(`#part-atlas-${suffix}`);
            if (el) el.addEventListener('change', () => this.readMetaFromUi());
        });
        q('#part-atlas-preview').addEventListener('pointerdown', e => this.onPreviewPointer(e));
        q('#part-atlas-source').addEventListener('click', e => this.onSourceClick(e));
        q('#part-atlas-rows').addEventListener('click', e => {
            const row = e.target.closest('[data-part-id]');
            if (!row) return;
            if (e.target.matches('[data-remove]')) {
                this.unitState.bindings = this.unitState.bindings.filter(b => b.id !== row.dataset.partId);
                this.selectedId = '';
                this.syncUi();
                return;
            }
            this.selectedId = row.dataset.partId;
            this.redraw();
        });
    }

    async open() {
        if (this.isOpen) return;
        this.isOpen = true;
        this.el.hidden = false;
        this.setStatus('正在读取图集索引…');
        if (!this.index) {
            const res = await fetch(manifestPathToUrl(INDEX_PATH, { cacheBust: true }), { cache: 'no-store' });
            this.index = await res.json();
            const sel = this.el.querySelector('#part-atlas-key');
            sel.innerHTML = (this.index.entries || []).map(e => `<option value="${e.key}">${e.key}</option>`).join('');
        }
        const first = this.index.entries && this.index.entries[0];
        await this.switchKey((first && first.key) || '');
        if (this.onVisibilityChange) this.onVisibilityChange();
        this.loop();
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.el.hidden = true;
        cancelAnimationFrame(this._raf);
        if (this.onVisibilityChange) this.onVisibilityChange();
    }

    togglePreviewPlay() {
        this.previewPlaying = !this.previewPlaying;
        const btn = this.el.querySelector('#part-atlas-play');
        if (btn) {
            btn.textContent = this.previewPlaying ? '暂停动画' : '播放动画';
            btn.setAttribute('aria-pressed', String(this.previewPlaying));
        }
        this.updatePhaseLabel();
    }

    updatePhaseLabel() {
        const el = this.el.querySelector('#part-atlas-phase-label');
        if (!el) return;
        const t = this.previewPhase.toFixed(2);
        const attack = this.previewAction === 'attack' ? ` · 攻击进度 ${(this.previewAttackPhase % 1).toFixed(2)}` : '';
        el.textContent = (this.previewPlaying ? '播放中' : '已暂停') + ` · 时间 ${t}s` + attack;
    }

    loop() {
        if (!this.isOpen) return;
        if (this.previewPlaying) {
            const dt = 0.016 * this.previewSpeed;
            this.previewPhase += dt;
            if (this.previewAction === 'attack') this.previewAttackPhase += dt * 0.9;
        }
        this.drawPreview(this.el.querySelector('#part-atlas-preview').getContext('2d'));
        this.updatePhaseLabel();
        this._raf = requestAnimationFrame(() => this.loop());
    }

    entryForKey(key) {
        return (this.index.entries || []).find(e => e.key === key);
    }

    bindingBuildOptions() {
        const entry = this.entryForKey(this.key);
        if (!entry || !isLoosePartAtlasPath(entry.atlas)) return {};
        return { atlasPartScale: this.atlasPartScale };
    }

    buildDefForCurrent() {
        const entry = this.entryForKey(this.key);
        return buildRigDefFromBindings(this.key, entry, this.unitState, this.bindingBuildOptions());
    }

    async switchKey(key) {
        this.key = key;
        const entry = this.entryForKey(key);
        if (!entry) return;
        this.setStatus(`加载 ${key}…`);
        const editorStore = readEditorStore();
        let state = editorStore.units[key];
        if (!state) {
            const bindingsRes = await fetch(manifestPathToUrl(BINDINGS_PATH, { cacheBust: true }), { cache: 'no-store' }).catch(() => null);
            const bindings = bindingsRes && bindingsRes.ok ? await bindingsRes.json() : null;
            state = defToEditorState(bindings && bindings.units && bindings.units[key]);
        }
        if (!state) {
            const manRes = await fetch(manifestPathToUrl(MANIFEST_PATH, { cacheBust: true }), { cache: 'no-store' });
            const manifest = manRes.ok ? await manRes.json() : null;
            const def = manifest && manifest.units && manifest.units[key];
            if (def && String(def.atlas).includes('part-atlases')) state = defToEditorState(def);
        }
        this.unitState = state || emptyEditorState(key);
        this.atlasImage = await loadImage(manifestPathToUrl(entry.atlas, { cacheBust: true }));
        if (entry.reference) {
            const refImg = await loadImage(manifestPathToUrl(entry.reference, { cacheBust: true }));
            this.referenceImage = refImg;
            this.referenceCanvas = fitReferenceToSpace(refImg, RIG_SPACE);
        } else {
            this.referenceImage = null;
            this.referenceCanvas = null;
        }
        const savedScale = this.unitState && this.unitState.atlasPartScale;
        if (savedScale != null && Number.isFinite(savedScale) && savedScale > 0) {
            this.atlasPartScale = savedScale;
        } else if (isLoosePartAtlasPath(entry.atlas)) {
            this.atlasPartScale = looseAtlasPartScale(this.atlasImage, this.referenceImage, RIG_SPACE);
        } else {
            this.atlasPartScale = 1;
        }
        this.detectComponents(false);
        this.el.querySelector('#part-atlas-key').value = key;
        this.syncUi();
        this.syncAnimationModeUi();
        const scaleNote = this.atlasPartScale !== 1
            ? ` · 部件缩放 ×${this.atlasPartScale.toFixed(3)}`
            : '';
        this.setStatus(`已载入 ${key}，共 ${this.components.length} 个连通块${scaleNote}`);
    }

    detectComponents(msg = true) {
        if (!this.atlasImage) return;
        const c = document.createElement('canvas');
        c.width = this.atlasImage.naturalWidth;
        c.height = this.atlasImage.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(this.atlasImage, 0, 0);
        this.components = extractComponents(ctx.getImageData(0, 0, c.width, c.height));
        this.unitState.bindings = this.unitState.bindings.filter(b => this.components.some(cmp => cmp.id === b.id));
        if (msg) this.setStatus(`识别到 ${this.components.length} 个连通块`);
        this.redraw();
        this.renderTable();
    }

    raiseSelectedZ() {
        const binding = this.unitState.bindings.find(b => b.id === this.selectedId);
        if (!binding) {
            this.setStatus('请先选中已指定的块');
            return;
        }
        binding.z = (binding.z || 0) + 1;
        this.syncUi();
    }

    assignBone() {
        const bone = this.el.querySelector('#part-atlas-bone').value;
        const cmp = this.components.find(c => c.id === this.selectedId);
        if (!cmp || !bone) {
            this.setStatus('请先在图集上选中一个连通块');
            return;
        }
        const hint = BONE_HINT_AT[bone] || [128, 150];
        const existing = this.unitState.bindings.find(b => b.id === cmp.id);
        const z = this.unitState.bindings.length;
        const item = {
            id: cmp.id,
            box: cmp.box.slice(),
            bone,
            at: existing && existing.at ? existing.at.slice() : hint.slice(),
            z: existing ? existing.z : z,
        };
        this.unitState.bindings = this.unitState.bindings.filter(b => b.id !== cmp.id).concat(item);
        this.syncUi();
        this.setStatus(`已将 ${cmp.id} 指定为 ${bone}`);
    }

    async loadFromManifest() {
        const res = await fetch(manifestPathToUrl(MANIFEST_PATH, { cacheBust: true }), { cache: 'no-store' });
        const manifest = res.ok ? await res.json() : null;
        const def = manifest && manifest.units && manifest.units[this.key];
        const state = defToEditorState(def);
        if (!state) {
            this.setStatus('unit-rigs 里没有该键的自动骨骼');
            return;
        }
        this.unitState = state;
        this.syncUi();
        this.setStatus('已从 unit-rigs 导入（若图集为打包图，需改用手指定源图集区域）');
    }

    clearCurrent() {
        this.unitState = emptyEditorState(this.key);
        this.selectedId = '';
        clearDraftUnit(this.key);
        const store = readEditorStore();
        delete store.units[this.key];
        writeEditorStore(store);
        this.syncUi();
        this.setStatus('已清空本角色草稿');
    }

    readMetaFromUi() {
        const q = id => this.el.querySelector(id);
        this.unitState.height = Number(q('#part-atlas-height').value) || displayHeightForKey(this.key);
        this.unitState.foot = [Number(q('#part-atlas-foot-x').value) || 128, Number(q('#part-atlas-foot-y').value) || 234];
        this.unitState.contentHeight = Number(q('#part-atlas-content-h').value) || 200;
        this.unitState.attackStyle = q('#part-atlas-attack').value || attackStyleForKey(this.key);
    }

    syncUi() {
        const q = id => this.el.querySelector(id);
        q('#part-atlas-height').value = String(this.unitState.height || displayHeightForKey(this.key));
        q('#part-atlas-foot-x').value = String((this.unitState.foot || [128, 234])[0]);
        q('#part-atlas-foot-y').value = String((this.unitState.foot || [128, 234])[1]);
        q('#part-atlas-content-h').value = String(this.unitState.contentHeight || 200);
        q('#part-atlas-attack').value = this.unitState.attackStyle || attackStyleForKey(this.key);
        this.renderTable();
        this.redraw();
        this.syncAnimationModeUi();
    }

    syncAnimationModeUi() {
        if (!this.el) return;
        const sprite = this.unitState.animationMode === 'sprite';
        const saveSprite = this.el.querySelector('#part-atlas-save-sprite-top');
        const restore = this.el.querySelector('#part-atlas-restore-parts-top');
        if (saveSprite) saveSprite.hidden = sprite;
        if (restore) restore.hidden = !sprite;
    }

    renderTable() {
        const tbody = this.el.querySelector('#part-atlas-rows');
        const rows = this.unitState.bindings.slice().sort((a, b) => (a.z || 0) - (b.z || 0));
        tbody.innerHTML = rows.map(b => {
            const label = BONE_OPTIONS.find(o => o.id === b.bone);
            return `<tr data-part-id="${b.id}" class="${b.id === this.selectedId ? 'is-selected' : ''}"><td>${b.id}</td><td>${b.box.join(',')}</td><td>${label ? label.label : b.bone}</td><td>${b.at[0]},${b.at[1]}</td><td>${b.z}</td><td><button type="button" data-remove>移除</button></td></tr>`;
        }).join('');
    }

    writeEditorDraft() {
        const store = readEditorStore();
        store.units[this.key] = this.unitState;
        writeEditorStore(store);
    }

    async saveBindings(animationMode = null) {
        this.readMetaFromUi();
        if (animationMode === 'sprite' || animationMode === 'parts') {
            this.unitState.animationMode = animationMode;
        }
        const def = this.buildDefForCurrent();
        const sprite = this.unitState.animationMode === 'sprite';
        if (!sprite && !def.parts.length) {
            this.setStatus('请至少指定一个部位，或使用「立绘整体活动」');
            return;
        }
        if (sprite) def.animationMode = 'sprite';
        else delete def.animationMode;
        this.writeEditorDraft();
        this.syncAnimationModeUi();
        const result = await persistBindingToRigBindingsFile(this.key, def);
        const modeLabel = sprite ? '立绘整体活动' : '部件骨骼';
        if (result.ok) {
            const runtime = readDraftStore();
            runtime.units[this.key] = def;
            writeDraftStore(runtime);
            reloadUnitRigsFromBindings();
            this.setStatus(`已写入 rig-bindings.json：${this.key}（${modeLabel}）`);
            return;
        }
        if (result.reason === 'no_dev_server') {
            this.applyRuntimeFromDef(def);
            this.setStatus(`已应用运行时（${modeLabel}）；不能写盘时请自行用 dev 保存到 rig-bindings.json`);
            return;
        }
        this.setStatus('写入 rig-bindings.json 失败：' + (result.reason || '未知错误'));
    }

    applyRuntimeFromDef(def) {
        const runtime = readDraftStore();
        runtime.units[this.key] = def;
        writeDraftStore(runtime);
        reloadUnitRigsFromBindings();
        this.writeEditorDraft();
    }

    applyRuntime() {
        this.readMetaFromUi();
        const def = this.buildDefForCurrent();
        if (this.unitState.animationMode === 'sprite') def.animationMode = 'sprite';
        if (def.animationMode !== 'sprite' && !def.parts.length) {
            this.setStatus('请至少指定一个部位');
            return;
        }
        this.applyRuntimeFromDef(def);
        const modeLabel = def.animationMode === 'sprite' ? '立绘整体活动' : `部件 ${def.parts.length} 片`;
        this.setStatus(`已应用 ${this.key}（${modeLabel}）`);
    }

    importJson(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const data = JSON.parse(String(reader.result));
                if (data.bindings) {
                    this.unitState = Object.assign(emptyEditorState(this.key), data);
                } else if (data.units && data.units[this.key]) {
                    this.unitState = defToEditorState(data.units[this.key]) || emptyEditorState(this.key);
                } else if (data.parts) {
                    this.unitState = defToEditorState(data);
                } else throw new Error('格式无法识别');
                this.syncUi();
                this.setStatus('导入成功');
            } catch (err) {
                this.setStatus('导入失败：' + (err && err.message ? err.message : err));
            }
        };
        reader.readAsText(file);
    }

    onSourceClick(e) {
        const canvas = this.el.querySelector('#part-atlas-source');
        const rect = canvas.getBoundingClientRect();
        const sx = this.atlasImage.naturalWidth / rect.width;
        const sy = this.atlasImage.naturalHeight / rect.height;
        const x = (e.clientX - rect.left) * sx;
        const y = (e.clientY - rect.top) * sy;
        const hit = this.components.find(c => {
            const b = c.box;
            return x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3];
        });
        this.selectedId = hit ? hit.id : '';
        this.renderTable();
        this.redraw();
    }

    onPreviewPointer(e) {
        e.preventDefault();
        const canvas = this.el.querySelector('#part-atlas-preview');
        const entry = this.entryForKey(this.key);
        if (!entry || !this.unitState.bindings.length) return;
        const def = this.buildDefForCurrent();
        const m = previewMetrics(canvas, defForPreview(def));
        let binding = this.unitState.bindings.find(b => b.id === this.selectedId);
        if (!binding) {
            const [lx, ly] = canvasClientToPixel(canvas, e.clientX, e.clientY);
            let best = null;
            let bestD = 24;
            for (const b of this.unitState.bindings) {
                const [px, py] = rigWorldToCanvas(b.at, m);
                const d = Math.hypot(px - lx, py - ly);
                if (d < bestD) { bestD = d; best = b; }
            }
            binding = best;
            if (binding) this.selectedId = binding.id;
        }
        if (!binding) {
            this.setStatus('请先在图集或表格里选中一个已指定的部位，再拖锚点');
            return;
        }
        const toWorld = (clientX, clientY) => {
            const pix = canvasClientToPixel(canvas, clientX, clientY);
            return canvasPixelToRigWorld(pix[0], pix[1], m);
        };
        binding.at = toWorld(e.clientX, e.clientY);
        const move = ev => {
            binding.at = toWorld(ev.clientX, ev.clientY);
            this.renderTable();
            this.redrawPreviewOnly();
        };
        const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    }

    setStatus(text) {
        this.status = text;
        const el = this.el.querySelector('#part-atlas-status');
        if (el) el.textContent = text;
    }

    redrawPreviewOnly() {
        this.drawPreview(this.el.querySelector('#part-atlas-preview').getContext('2d'));
    }

    redraw() {
        this.drawSource();
        this.drawPreview(this.el.querySelector('#part-atlas-preview').getContext('2d'));
        this.drawRef();
    }

    drawSource() {
        const canvas = this.el.querySelector('#part-atlas-source');
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!this.atlasImage) return;
        const pad = 4;
        const scale = Math.min((canvas.width - pad * 2) / this.atlasImage.naturalWidth, (canvas.height - pad * 2) / this.atlasImage.naturalHeight);
        const dw = this.atlasImage.naturalWidth * scale;
        const dh = this.atlasImage.naturalHeight * scale;
        const ox = (canvas.width - dw) / 2;
        const oy = (canvas.height - dh) / 2;
        ctx.drawImage(this.atlasImage, ox, oy, dw, dh);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(scale, scale);
        this.components.forEach((c, i) => {
            const b = c.box;
            const sel = c.id === this.selectedId;
            ctx.strokeStyle = sel ? '#f5c542' : `hsl(${(i * 47) % 360} 80% 55%)`;
            ctx.lineWidth = sel ? 3 : 1.5;
            ctx.strokeRect(b[0], b[1], b[2], b[3]);
            if (sel) {
                ctx.fillStyle = 'rgba(245,197,66,.15)';
                ctx.fillRect(b[0], b[1], b[2], b[3]);
            }
        });
        ctx.restore();
        canvas.dataset.scale = String(scale);
        canvas.dataset.ox = String(ox);
        canvas.dataset.oy = String(oy);
    }

    drawPreview(ctx) {
        const canvas = ctx.canvas;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#c9d2d3';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const entry = this.entryForKey(this.key);
        if (!entry || !this.atlasImage || !this.unitState.bindings.length) return;
        const def = this.buildDefForCurrent();
        const previewDef = defForPreview(def);
        const temp = { def: previewDef, image: this.atlasImage, bones: indexBones(previewDef.bones) };
        const m = previewMetrics(canvas, previewDef);
        const progress = this.previewAction === 'attack' ? (this.previewAttackPhase % 1) : 0;
        if (this.referenceCanvas) {
            const box = RIG_SPACE * m.viewScale;
            ctx.save();
            ctx.globalAlpha = 0.38;
            // 整幅 256 参考画布：脚底对齐预览区底线，与右侧「参考立绘」同尺度
            ctx.drawImage(this.referenceCanvas, m.cx - box / 2, m.cy - box, box, box);
            ctx.restore();
        }
        ctx.save();
        ctx.translate(m.cx, m.cy);
        ctx.scale(m.viewScale, m.viewScale);
        drawUnitRigEntry(ctx, temp, {
            elapsed: this.previewPhase,
            action: this.previewAction,
            progress,
            dir: 1,
            foot: PREVIEW_RIG_FOOT,
        });
        ctx.restore();
        for (const b of this.unitState.bindings) {
            const [px, py] = rigWorldToCanvas(b.at, m);
            const sel = b.id === this.selectedId;
            ctx.fillStyle = sel ? '#f5c542' : 'rgba(245,197,66,.55)';
            ctx.beginPath();
            ctx.arc(px, py, sel ? 6 : 4, 0, Math.PI * 2);
            ctx.fill();
            if (sel) {
                ctx.strokeStyle = '#23303a';
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        }
    }

    drawRef() {
        const canvas = this.el.querySelector('#part-atlas-ref');
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!this.referenceCanvas) return;
        const scale = Math.min(canvas.width / RIG_SPACE, canvas.height / RIG_SPACE);
        const dw = RIG_SPACE * scale;
        const dh = RIG_SPACE * scale;
        ctx.drawImage(this.referenceCanvas, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    }

    destroy() {
        cancelAnimationFrame(this._raf);
        super.destroy();
    }
}

function indexBones(bones) {
    const map = {};
    bones.forEach(b => { if (b && b.id) map[b.id] = b; });
    return map;
}