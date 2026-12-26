// 小兵分部件骨骼动画：按既有资源方案（静态分件图片 + 程序驱动的 2D 骨骼）驱动。
// 装配清单来自 public/characters/units/unit-rigs.json（由分件拆层结果派生，见 scripts/build_unit_rigs.py）。
// 清单或图集缺失时这里直接返回 false，绘制方继续用原来的单张静态图，不影响可玩性。
import { manifestPathToUrl } from '../ui/publicAsset.js';

const MANIFEST_PATH = 'public/characters/units/unit-rigs.json';
const BINDINGS_PATH = 'public/characters/units/rig-bindings.json';
const EMPTY_POSE = { angle: 0, x: 0, y: 0 };
const rigs = {};
let started = false;
let loadPromise = null;

function mergeBindingLayers(base, bindings, drafts) {
    if (!base || base.version !== 1 || !base.units) return base;
    const units = Object.assign({}, base.units);
    const apply = (layer) => {
        if (!layer || layer.version !== 1 || !layer.units) return;
        Object.keys(layer.units).forEach(key => {
            const def = layer.units[key];
            if (def && def.atlas && Array.isArray(def.parts) && def.parts.length) units[key] = def;
        });
    };
    apply(bindings);
    apply(drafts);
    return { version: 1, units };
}

function multiply(a, b) {
    return [
        a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
        a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
        a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
    ];
}
function smooth(t) { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); }
function easeOut(t) { const x = Math.max(0, Math.min(1, t)); return 1 - (1 - x) * (1 - x); }

// 采集动作循环：抬手蓄力 → 快速落下 → 回收。负数朝后抬臂，正数朝前劈下；
// 只在动作相位内取值，不修改工人状态，方便骨骼与单张静态图共用同一节拍。
export function workerGatherPose(t, period = 0.56, strength = 1) {
    const time = Number.isFinite(t) ? t : 0;
    const span = period > 0 ? period : 0.56;
    const ph = ((time / span) % 1 + 1) % 1;
    let swing;
    let lean;
    if (ph < 0.45) {
        const windup = smooth(ph / 0.45);
        swing = -0.95 * windup;
        lean = -0.06 * windup;
    } else if (ph < 0.64) {
        const strike = easeOut((ph - 0.45) / 0.19);
        swing = -0.95 + strike * 2.0;
        lean = -0.06 + 0.26 * strike;
    } else {
        const recover = smooth((ph - 0.64) / 0.36);
        swing = 1.05 * (1 - recover);
        lean = 0.20 * (1 - recover);
    }
    const hit = ph >= 0.45 && ph < 0.64 ? Math.sin(((ph - 0.45) / 0.19) * Math.PI) : 0;
    return { phase: ph, swing: swing * strength, lean: lean * strength, hit };
}

function indexBones(bones) {
    const map = {};
    for (let i = 0; i < bones.length; i++) {
        const bone = bones[i];
        if (bone && bone.id) map[bone.id] = bone;
    }
    return map;
}

function loadRigImages(data) {
    if (!data || data.version !== 1 || !data.units) return;
    Object.keys(data.units).forEach(key => {
        const def = data.units[key];
        if (!def || def.animationMode === 'sprite') return;
        if (!def.atlas || !Array.isArray(def.bones) || !Array.isArray(def.parts) || !def.parts.length) return;
        const image = new Image();
        image.onload = () => {
            try {
                if (image.naturalWidth > 0 && image.naturalHeight > 0) rigs[key] = { def, image, bones: indexBones(def.bones) };
            } catch (_) { /* 图集不可用时保留单图绘制 */ }
        };
        image.onerror = () => { };
        image.src = manifestPathToUrl(def.atlas, { cacheBust: true });
    });
}

export function ensureUnitRigs() {
    if (started || typeof document === 'undefined' || typeof fetch !== 'function' || typeof Image === 'undefined') return loadPromise;
    started = true;
    loadPromise = Promise.all([
        fetch(manifestPathToUrl(MANIFEST_PATH, { cacheBust: true }), { cache: 'no-store' }).then(r => (r && r.ok ? r.json() : null)),
        fetch(manifestPathToUrl(BINDINGS_PATH, { cacheBust: true }), { cache: 'no-store' }).then(r => (r && r.ok ? r.json() : null)).catch(() => null),
    ]).then(([base, bindings]) => {
        let drafts = null;
        try {
            const raw = localStorage.getItem('tgx-part-atlas-bindings');
            if (raw) drafts = JSON.parse(raw);
        } catch (_) { /* 草稿坏包时忽略 */ }
        const merged = mergeBindingLayers(base, bindings, drafts);
        loadRigImages(merged);
        return merged;
    }).catch(() => { /* 清单不可用时保留单图绘制 */ });
    return loadPromise;
}

/** 部位图集工具保存后调用：合并草稿并刷新已加载骨骼 */
export function reloadUnitRigsFromBindings() {
    Object.keys(rigs).forEach(k => { delete rigs[k]; });
    started = false;
    loadPromise = null;
    ensureUnitRigs();
    return loadPromise;
}

export function unitRigReady(key) { return Boolean(key && rigs[key]); }

// 动作曲线：只输出各骨骼的局部转角与位移，不写玩法状态，也不改世界坐标。
// 动作只有三种：待机循环、行走循环（按实际移动驱动相位）、单次攻击（蓄力—出招—收势）。
function poseFor(def, state) {
    const H = def.size && def.size[1] ? def.size[1] : 256;
    const pose = {};
    const put = (id, angle, x, y) => { pose[id] = { angle: angle || 0, x: x || 0, y: y || 0 }; };
    const t = state.elapsed || 0;
    const action = state.action || 'idle';
    let armFront = 0, armBack = 0, torso = 0, head = 0, hipY = 0, lunge = 0;
    let legFront = 0, legBack = 0;

    if (action === 'attack') {
        const p = Math.max(0, Math.min(1, state.progress || 0));
        const style = def.attackStyle || 'melee';
        // 蓄力 0—0.28，出招 0.28—0.55（快速释放后减速），收势 0.55—1。
        let swing;
        if (p < 0.28) swing = -smooth(p / 0.28) * 0.95;
        else if (p < 0.55) swing = -0.95 + easeOut((p - 0.28) / 0.27) * 2.05;
        else swing = 1.1 * (1 - smooth((p - 0.55) / 0.45));
        const lean = p < 0.28 ? -0.07 * smooth(p / 0.28)
            : p < 0.55 ? -0.07 + 0.24 * easeOut((p - 0.28) / 0.27)
                : 0.17 * (1 - smooth((p - 0.55) / 0.45));
        torso = lean;
        head = -lean * 0.55;
        lunge = p < 0.28 ? -H * 0.012 * smooth(p / 0.28)
            : p < 0.55 ? -H * 0.012 + H * 0.075 * easeOut((p - 0.28) / 0.27)
                : H * 0.063 * (1 - smooth((p - 0.55) / 0.45));
        if (style === 'bow') {
            // 弓手：前臂举弓、后臂拉弦，出招瞬间放箭，弓臂回弹。
            armFront = -0.42 + swing * 0.22;
            armBack = 0.35 - swing * 0.95;
        } else if (style === 'cast') {
            // 医疗兵：双臂抬起施放，提道具的手随之上抬，出手时向前送出。
            armFront = -0.35 + swing * 0.55;
            armBack = -0.5 + swing * 0.85;
        } else if (style === 'swing') {
            // 挥砍（盾兵、重卒、敌方步卒）：主手大弧度挥出。
            armFront = swing;
            armBack = -swing * 0.35;
        } else {
            // 突刺（游骑、涉水佣兵）：持械手前送，幅度收敛。
            armFront = swing * 0.62;
            armBack = -swing * 0.22;
        }
        hipY = -H * 0.006 * (p < 0.55 ? smooth(p / 0.28) : 1 - smooth((p - 0.55) / 0.45));
    } else if (action === 'gather') {
        const g = workerGatherPose(t + (state.phase || 0), state.period || 0.56, state.strength || 1);
        armFront = g.swing;
        armBack = -g.swing * 0.35;
        torso = g.lean;
        head = -g.lean * 0.55;
        hipY = -H * 0.012 * g.hit;
        lunge = H * 0.018 * g.lean;
        legFront = -0.08 * (state.strength || 1);
        legBack = 0.08 * (state.strength || 1);
    } else if (action === 'walk') {
        const period = state.walkPeriod || 0.52;
        const ph = (t / period) * Math.PI * 2;
        const swing = Math.sin(ph) * 0.52;
        legFront = swing;
        legBack = -swing;
        armFront = -swing * 0.72;
        armBack = swing * 0.72;
        torso = 0.06;
        head = -0.04;
        hipY = -Math.abs(Math.cos(ph)) * H * 0.014;
    } else {
        // 待机：2.4 秒呼吸，头与持械手轻微跟随。
        const ph = (t / 2.4) * Math.PI * 2;
        hipY = Math.sin(ph) * H * 0.008;
        torso = Math.sin(ph) * 0.02;
        head = Math.sin(ph + 0.6) * 0.035;
        armFront = Math.sin(ph + 0.4) * 0.05;
        armBack = -armFront * 0.6;
    }

    if (state.hurt) { torso -= 0.08; head += 0.06; }

    put('root', 0, lunge, 0);
    put('hip', torso * 0.35, 0, hipY);
    put('torso', torso, 0, 0);
    put('head', head, 0, 0);
    put('armFront', armFront, 0, 0);
    put('armBack', armBack, 0, 0);
    put('legFront', legFront, 0, 0);
    put('legBack', legBack, 0, 0);
    put('weapon', 0, 0, 0);
    put('shield', 0, 0, 0);
    return pose;
}

// 按当前状态画出整只小兵：调用方已把原点移到单位脚下，并画好影子。
// state: { elapsed, action, progress, dir, foot, hurt }
export function drawUnitRigEntry(ctx, rig, state) {
    if (!rig || !rig.def || !rig.image) return false;
    const def = rig.def;
    const size = def.size || [256, 256];
    const contentHeight = Math.max(1, def.contentHeight || size[1]);
    const scale = (def.height || 36) / contentHeight;
    const foot = def.foot || [size[0] / 2, size[1]];
    const pose = poseFor(def, state || {});
    const matrices = {};
    const bones = rig.bones;
    for (let i = 0; i < def.bones.length; i++) {
        const bone = def.bones[i];
        const parent = bone.parent ? bones[bone.parent] : null;
        const parentMatrix = parent ? matrices[parent.id] : null;
        const p = pose[bone.id] || EMPTY_POSE;
        const c = Math.cos(p.angle), s = Math.sin(p.angle);
        const dx = (parent ? bone.x - parent.x : bone.x) + p.x;
        const dy = (parent ? bone.y - parent.y : bone.y) + p.y;
        const local = [c, s, -s, c, dx, dy];
        matrices[bone.id] = parentMatrix ? multiply(parentMatrix, local) : local;
    }
    ctx.save();
    ctx.translate(0, state && state.foot !== undefined ? state.foot : 3);
    ctx.scale(state && state.dir === -1 ? -1 : 1, 1);
    ctx.scale(scale, scale);
    ctx.translate(-foot[0], -foot[1]);
    const passes = state && state.hurt ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
        if (pass) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; }
        for (let i = 0; i < def.parts.length; i++) {
            const part = def.parts[i];
            const bone = bones[part.bone];
            const matrix = matrices[part.bone];
            if (!bone || !matrix) continue;
            const box = part.box, at = part.at;
            ctx.save();
            ctx.transform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
            const partScale = def.atlasPartScale > 0 ? def.atlasPartScale : 1;
            const dw = box[2] * partScale;
            const dh = box[3] * partScale;
            ctx.drawImage(rig.image, box[0], box[1], box[2], box[3], at[0] - bone.x, at[1] - bone.y, dw, dh);
            ctx.restore();
        }
    }
    ctx.restore();
    return true;
}

export function drawUnitRig(ctx, key, state) {
    const rig = key ? rigs[key] : null;
    return drawUnitRigEntry(ctx, rig, state);
}
