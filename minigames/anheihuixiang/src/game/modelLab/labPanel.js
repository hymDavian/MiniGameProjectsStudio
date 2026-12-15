/**
 * 模型工坊面板（Lab）：开发期精修工具的 DOM 层。
 *
 * 独立容器与局部样式，不侵入 GameUI 的 de-* 骨架；面板只调用控制器方法，
 * 展示读数由控制器回读。雕像模式（Statue）启用时此面板收起为藏品选择。
 */
import { MODEL_OPTIONS, WEAPON_OPTIONS, LAB_DEFAULTS } from './labConfig.js';

const DEG = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

let styleInjected = false;

function injectStyle() {
    if (styleInjected || typeof document === 'undefined') return;
    styleInjected = true;
    const style = document.createElement('style');
    style.textContent = `
.lab-root { position:absolute; inset:0; z-index:30; pointer-events:none; font-family:"Noto Serif SC", Georgia, serif; }
.lab-panel { position:absolute; top:12px; right:12px; width:300px; max-height:calc(100% - 24px); overflow:auto;
    pointer-events:auto; background:rgba(14,13,17,0.92); border:1px solid rgba(201,162,39,0.4); border-radius:10px;
    padding:12px; color:#e8ddc2; box-shadow:0 8px 28px rgba(0,0,0,0.5); }
.lab-panel h3 { margin:0 0 10px; font-size:14px; color:#f2e6c8; letter-spacing:1px; }
.lab-row { display:flex; flex-direction:column; gap:4px; margin-bottom:10px; }
.lab-row label { font-size:11px; color:#b9ac8a; }
.lab-row select, .lab-row input[type=number] { background:#1d1b21; border:1px solid #3a3540; border-radius:6px;
    color:#f2e6c8; padding:5px 7px; font-size:12px; width:100%; box-sizing:border-box; }
.lab-btns { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px; }
.lab-btn { background:#2a2620; border:1px solid #5a4d2e; color:#e8ddc2; border-radius:6px; padding:6px 10px;
    font-size:12px; cursor:pointer; }
.lab-btn:hover { background:#3a3328; }
.lab-btn--primary { background:#6b531f; border-color:#c9a227; }
.lab-axis { display:grid; grid-template-columns:26px 1fr 72px; gap:6px; align-items:center; margin-bottom:4px; }
.lab-axis span { font-size:11px; color:#b9ac8a; }
.lab-axis input[type=range] { width:100%; }
.lab-axis input[type=number] { background:#1d1b21; border:1px solid #3a3540; border-radius:6px; color:#f2e6c8; padding:3px 5px; font-size:11px; }
.lab-export { width:100%; min-height:70px; background:#121116; border:1px solid #3a3540; border-radius:6px; color:#9fd8a8;
    font-size:10px; padding:6px; box-sizing:border-box; white-space:pre; overflow:auto; }
.lab-hint { font-size:10px; color:#8a8068; margin-top:6px; line-height:1.5; }
.lab-toggle { position:absolute; top:12px; left:12px; pointer-events:auto; }
`;
    document.head.appendChild(style);
}

export function mountLabPanel({ host, controller, hooks }) {
    injectStyle();
    const root = document.createElement('div');
    root.className = 'lab-root';

    const panel = document.createElement('div');
    panel.className = 'lab-panel';
    panel.innerHTML = `
        <h3>模型工坊 · 挂点精修</h3>
        <div class="lab-row">
            <label>模型</label>
            <select data-ref="model"></select>
        </div>
        <div class="lab-row">
            <label>武器</label>
            <select data-ref="weapon">
                <option value="">（无武器）</option>
            </select>
        </div>
        <div class="lab-row">
            <label>动作</label>
            <select data-ref="action"></select>
        </div>
        <div class="lab-btns">
            <button class="lab-btn" data-act="play">播放</button>
            <button class="lab-btn" data-act="pause">暂停</button>
            <button class="lab-btn" data-act="prev">−1帧</button>
            <button class="lab-btn" data-act="next">+1帧</button>
            <button class="lab-btn" data-act="prev10">−10帧</button>
            <button class="lab-btn" data-act="next10">+10帧</button>
        </div>
        <div class="lab-row">
            <label>帧时间 <span data-ref="timeLabel"></span></label>
            <input type="range" data-ref="seek" min="0" max="1" step="0.01" value="0">
            <input type="number" data-ref="timeInput" min="0" step="0.01" value="0">
        </div>
        <div class="lab-row">
            <label>挂点 · 位置（骨局部）</label>
            <div class="lab-axis"><span>X</span><input type="range" data-axis="pos" data-i="0" min="-1" max="1" step="${LAB_DEFAULTS.positionStep}"><input type="number" data-num="pos" data-i="0" step="${LAB_DEFAULTS.positionStep}"></div>
            <div class="lab-axis"><span>Y</span><input type="range" data-axis="pos" data-i="1" min="-1" max="1" step="${LAB_DEFAULTS.positionStep}"><input type="number" data-num="pos" data-i="1" step="${LAB_DEFAULTS.positionStep}"></div>
            <div class="lab-axis"><span>Z</span><input type="range" data-axis="pos" data-i="2" min="-1" max="1" step="${LAB_DEFAULTS.positionStep}"><input type="number" data-num="pos" data-i="2" step="${LAB_DEFAULTS.positionStep}"></div>
        </div>
        <div class="lab-row">
            <label>挂点 · 旋转（角度）</label>
            <div class="lab-axis"><span>X</span><input type="range" data-axis="rot" data-i="0" min="-180" max="180" step="${LAB_DEFAULTS.rotationStepDeg}"><input type="number" data-num="rot" data-i="0" step="${LAB_DEFAULTS.rotationStepDeg}"></div>
            <div class="lab-axis"><span>Y</span><input type="range" data-axis="rot" data-i="1" min="-180" max="180" step="${LAB_DEFAULTS.rotationStepDeg}"><input type="number" data-num="rot" data-i="1" step="${LAB_DEFAULTS.rotationStepDeg}"></div>
            <div class="lab-axis"><span>Z</span><input type="range" data-axis="rot" data-i="2" min="-180" max="180" step="${LAB_DEFAULTS.rotationStepDeg}"><input type="number" data-num="rot" data-i="2" step="${LAB_DEFAULTS.rotationStepDeg}"></div>
        </div>
        <div class="lab-row">
            <label>缩放</label>
            <div class="lab-axis"><span>S</span><input type="range" data-axis="scale" min="0.05" max="2" step="${LAB_DEFAULTS.scaleStep}"><input type="number" data-num="scale" step="${LAB_DEFAULTS.scaleStep}"></div>
        </div>
        <div class="lab-btns">
            <button class="lab-btn" data-act="reset">归零挂点</button>
            <button class="lab-btn lab-btn--primary" data-act="export">导出配置</button>
            <button class="lab-btn" data-act="copy">复制 JSON</button>
        </div>
        <textarea class="lab-export" data-ref="export" readonly placeholder="导出的 WEAPON_CONFIG 条目将显示在这里"></textarea>
        <div class="lab-hint">左键拖拽环绕 · 滚轮缩放。变换为手骨局部空间；导出附动作帧元数据。</div>
    `;
    root.appendChild(panel);
    host.appendChild(root);

    const refs = {};
    panel.querySelectorAll('[data-ref]').forEach((el) => { refs[el.dataset.ref] = el; });

    // 填充模型 / 武器下拉
    const modelSel = refs.model;
    for (const opt of MODEL_OPTIONS) {
        const o = document.createElement('option');
        o.value = opt.key;
        o.dataset.kind = opt.kind;
        o.textContent = `[${opt.kind === 'hero' ? '英雄' : '怪物'}] ${opt.label}`;
        modelSel.appendChild(o);
    }
    const weaponSel = refs.weapon;
    for (const opt of WEAPON_OPTIONS) {
        const o = document.createElement('option');
        o.value = opt.key;
        o.textContent = opt.label;
        weaponSel.appendChild(o);
    }

    let lastExport = null;
    controller.onFrame = refreshTime;

    function refreshActionOptions() {
        const sel = refs.action;
        const entries = controller.actionEntries();
        const current = controller.currentAction;
        sel.innerHTML = '';
        for (const entry of entries) {
            const o = document.createElement('option');
            o.value = entry.key;
            o.textContent = `${entry.key}（${entry.oneShot ? '单次' : '循环'} ${entry.duration?.toFixed(2)}s）`;
            sel.appendChild(o);
        }
        if (current) sel.value = current;
    }

    function refreshTime() {
        const action = controller.instance?.actions?.get(controller.currentAction);
        const meta = controller.currentClipMeta();
        const duration = meta?.duration || action?.getClip()?.duration || 1;
        const t = action ? action.time || 0 : 0;
        refs.seek.max = duration;
        refs.seek.value = t;
        refs.timeInput.value = +t.toFixed(3);
        const frame = Math.round(t * LAB_DEFAULTS.frameRate);
        refs.timeLabel.textContent = `${t.toFixed(2)}s / ${duration.toFixed(2)}s · 帧 ${frame}`;
    }

    function refreshTransform() {
        const t = controller.readTransform();
        const disabled = !t;
        setAxis('pos', disabled ? [0, 0, 0] : t.position);
        setAxis('rot', disabled ? [0, 0, 0] : t.rotationDeg);
        const scaleNum = panel.querySelector('[data-num="scale"]');
        const scaleRange = panel.querySelector('[data-axis="scale"]');
        if (scaleNum) scaleNum.value = disabled ? 0 : t.scale;
        if (scaleRange) scaleRange.value = disabled ? 0 : t.scale;
        // 无武器时挂点控件整体置灰，避免残留上一件武器的数值。
        panel.querySelectorAll('[data-axis], [data-num]').forEach((el) => { el.disabled = disabled; });
    }

    function setAxis(kind, values) {
        for (let i = 0; i < 3; i++) {
            const range = panel.querySelector(`[data-axis="${kind}"][data-i="${i}"]`);
            const num = panel.querySelector(`[data-num="${kind}"][data-i="${i}"]`);
            if (range) range.value = values[i];
            if (num) num.value = +values[i].toFixed(kind === 'rot' ? 1 : 3);
        }
    }

    function readAxis(kind) {
        const out = [];
        for (let i = 0; i < 3; i++) {
            const num = panel.querySelector(`[data-num="${kind}"][data-i="${i}"]`);
            out.push(Number(num?.value) || 0);
        }
        return out;
    }

    function applyFromPanel() {
        const pos = readAxis('pos');
        const rotDeg = readAxis('rot');
        const scale = Number(panel.querySelector('[data-num="scale"]').value) || 1;
        controller.applyTransform({
            position: pos,
            rotation: rotDeg.map((d) => d * DEG),
            scale,
        });
        refreshTransform();
    }

    // 事件绑定
    modelSel.addEventListener('change', async () => {
        const opt = MODEL_OPTIONS.find((o) => o.key === modelSel.value);
        if (!opt) return;
        const res = await hooks?.onModel?.(opt);
        if (res?.ok === false) { refs.export.value = `模型加载失败：${res.reason || 'unknown'}`; return; }
        // 英雄不挂怪物武器：切到英雄时强制卸下并清空武器下拉；怪物回填当前已挂武器。
        if (opt.kind === 'hero') {
            weaponSel.value = '';
            await hooks?.onWeapon?.('');
        } else {
            weaponSel.value = controller.weaponKey || '';
        }
        refreshActionOptions();
        refreshTime();
        refreshTransform();
    });

    weaponSel.addEventListener('change', async () => {
        const res = await hooks?.onWeapon?.(weaponSel.value);
        if (res?.ok === false) { refs.export.value = `武器挂载失败：${res.reason || 'unknown'}`; }
        refreshTransform();
    });

    refs.action.addEventListener('change', () => {
        controller.selectAction(refs.action.value);
        refreshTime();
    });

    refs.seek.addEventListener('input', () => {
        controller.seek(Number(refs.seek.value) || 0);
        refreshTime();
    });
    refs.timeInput.addEventListener('change', () => {
        controller.seek(Number(refs.timeInput.value) || 0);
        refreshTime();
    });

    panel.querySelectorAll('[data-axis]').forEach((range) => {
        range.addEventListener('input', () => {
            const num = panel.querySelector(`[data-num="${range.dataset.axis}"][data-i="${range.dataset.i}"]`);
            if (num) num.value = range.value;
            applyFromPanel();
        });
    });
    panel.querySelectorAll('[data-num]').forEach((num) => {
        num.addEventListener('change', applyFromPanel);
    });

    panel.querySelector('[data-act="play"]').addEventListener('click', () => { controller.setPlaying(true); });
    panel.querySelector('[data-act="pause"]').addEventListener('click', () => { controller.setPlaying(false); });
    panel.querySelector('[data-act="prev"]').addEventListener('click', () => { controller.stepFrames(-1); refreshTime(); });
    panel.querySelector('[data-act="next"]').addEventListener('click', () => { controller.stepFrames(1); refreshTime(); });
    panel.querySelector('[data-act="prev10"]').addEventListener('click', () => { controller.stepFrames(-10); refreshTime(); });
    panel.querySelector('[data-act="next10"]').addEventListener('click', () => { controller.stepFrames(10); refreshTime(); });

    panel.querySelector('[data-act="reset"]').addEventListener('click', () => {
        controller.applyTransform({ position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 });
        refreshTransform();
    });

    panel.querySelector('[data-act="export"]').addEventListener('click', () => {
        const res = controller.exportConfig();
        if (!res.ok) { refs.export.value = `导出失败：${res.reason}`; return; }
        lastExport = res;
        refs.export.value = JSON.stringify({ [res.weaponKey]: res.config, '__meta': res.meta }, null, 2);
    });

    panel.querySelector('[data-act="copy"]').addEventListener('click', async () => {
        if (!lastExport) { refs.export.value = '请先点击「导出配置」'; return; }
        const text = refs.export.value;
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            const ta = refs.export;
            ta.select();
            document.execCommand('copy');
        }
    });

    return {
        refresh() { refreshActionOptions(); refreshTime(); refreshTransform(); },
        refreshTime,
        refreshTransform,
        setModel(key) { modelSel.value = key || ''; },
        setWeapon(key) { weaponSel.value = key || ''; },
        destroy() {
            controller.onFrame = null;
            root.remove();
        },
    };
}
