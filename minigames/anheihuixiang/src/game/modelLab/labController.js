/**
 * 模型工坊控制器（Lab）：独立 3D 场景 + 环绕相机，加载模型 / 武器，
 * 支持动作选择、帧定位定格、手骨挂点实时调参与 WEAPON_CONFIG 导出。
 *
 * 与地牢 / 营地场景完全隔离：不创建 run、不刷怪、不写战斗数值。
 * 渲染调用由 ThreeWorldRenderer 在 area==='lab' 分支驱动；本类只维护场景、实例与交互。
 */
import { loadMonsterModel, createMonsterModelInstance, MONSTER_MODEL_CONFIG } from '../monsterModels.js';
import { loadHeroModel, createHeroModelInstance } from '../heroModels.js';
import { loadWeaponModel, attachWeaponToBone, WEAPON_CONFIG, MONSTER_WEAPON } from '../weaponAttach.js';
import { LAB_DEFAULTS } from './labConfig.js';

const THREE = window.THREE;
if (!THREE) throw new Error('THREE_NOT_LOADED: 本地 Three.js 脚本未先于模型工坊模块执行');

const DEG = Math.PI / 180;

/** 把数组数值夹到有限数，回退默认。 */
function sanitizeVec(arr, fallback) {
    const out = (arr || []).map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0));
    while (out.length < 3) out.push(0);
    return out.slice(0, 3);
}

export class ModelLabController {
    constructor(canvas) {
        this.canvas = canvas || null;
        this.scene = null;
        this.camera = null;
        this.stage = null; // 展示组（模型 / 武器挂这里）
        this.instance = null;
        this.instanceOption = null;
        this.weaponKey = '';
        this.weaponNode = null;
        this.weaponGltf = null;

        this.currentAction = '';
        this.playing = false;
        this.paused = true;
        this.onFrame = null;

        // 环绕相机状态
        const d = LAB_DEFAULTS;
        this.orbit = {
            target: new THREE.Vector3(d.target.x, d.target.y, d.target.z),
            azimuth: d.azimuth,
            pitch: d.pitch,
            distance: d.distance,
        };

        this._drag = null;
        this._onPointerDown = this._onPointerDown.bind(this);
        this._onPointerMove = this._onPointerMove.bind(this);
        this._onPointerUp = this._onPointerUp.bind(this);
        this._onWheel = this._onWheel.bind(this);
        this._bound = false;
    }

    /* ------------------------------------------------------------ */
    /* 场景 / 相机搭建                                               */
    /* ------------------------------------------------------------ */

    ensureScene() {
        if (this.scene) return;
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0a0a0c);
        scene.fog = new THREE.Fog(0x0a0a0c, 8, 22);
        this.scene = scene;

        this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 60);
        this._applyCamera();

        // 灯光：复用营地 hemi / ambient / key / rim 一套方向。
        const hemi = new THREE.HemisphereLight(0xcfd0c8, 0x2a2018, 0.9);
        const ambient = new THREE.AmbientLight(0x6a6250, 0.5);
        const key = new THREE.DirectionalLight(0xffd9a0, 0.8);
        key.position.set(-6, 10, 7);
        const rim = new THREE.DirectionalLight(0x7f9bd8, 0.35);
        rim.position.set(7, 8, -6);
        scene.add(hemi, ambient, key, rim);

        const stage = new THREE.Group();
        scene.add(stage);
        this.stage = stage;

        this._buildStage();
        this._bindInput();
    }

    /** 地面参考网格 + 圆形展示台。 */
    _buildStage() {
        const grid = new THREE.GridHelper(6, 24, 0x3a3a42, 0x22222a);
        grid.position.y = 0;
        this.stage.add(grid);

        const platformGeo = new THREE.CylinderGeometry(1.15, 1.25, 0.12, 40);
        const platformMat = new THREE.MeshStandardMaterial({
            color: 0x2b2a2e,
            metalness: 0.2,
            roughness: 0.7,
        });
        const platform = new THREE.Mesh(platformGeo, platformMat);
        platform.position.y = 0.06;
        this.stage.add(platform);
    }

    _applyCamera() {
        if (!this.camera) return;
        const o = this.orbit;
        const cp = Math.cos(o.pitch);
        const x = o.target.x + o.distance * cp * Math.sin(o.azimuth);
        const y = o.target.y + o.distance * Math.sin(o.pitch);
        const z = o.target.z + o.distance * cp * Math.cos(o.azimuth);
        this.camera.position.set(x, y, z);
        this.camera.lookAt(o.target);
    }

    resize(width, height) {
        if (!this.camera) return;
        this.camera.aspect = width / Math.max(1, height);
        this.camera.updateProjectionMatrix();
    }

    /* ------------------------------------------------------------ */
    /* 模型 / 武器加载                                               */
    /* ------------------------------------------------------------ */

    /** 加载模型候选；option = { kind, key, label }。返回 { ok, reason? }。 */
    async loadModel(option) {
        if (!option?.key) return { ok: false, reason: 'no_option' };
        this.ensureScene();
        this._clearInstance();

        let loaded = null;
        if (option.kind === 'hero') {
            loaded = await loadHeroModel(option.key);
        } else {
            // 怪物按解析出的复用模型键加载（T10 新怪 / 新 Boss 复用现有占位模型）。
            const modelKey = option.modelKey || option.key;
            loaded = await loadMonsterModel(modelKey, true);
        }
        if (!loaded) {
            return { ok: false, reason: 'model_load_failed' };
        }

        const instance = option.kind === 'hero'
            ? createHeroModelInstance(loaded)
            : createMonsterModelInstance(loaded, {
                  tint: option.tint,
                  scale: option.boss ? (MONSTER_MODEL_CONFIG[option.modelKey]?.bossScale || 1.4) : 1,
              });
        this.instance = instance;
        this.instanceOption = option;
        this.stage.add(instance.root);

        // 外部接管动作：停用单次动作播完自动回切待机，避免覆盖 Lab 的帧定位。
        instance.controller?.detachAutoSwitch?.();

        // 本批武器均归属怪物；英雄实例不挂手持武器，避免误配。
        if (option.kind === 'hero') {
            this._clearWeapon();
        } else {
            // 有专属武器的怪物自动预挂对应手持件，便于直接进入挂点精调。
            const wkey = MONSTER_WEAPON[option.key];
            if (wkey) await this.loadWeapon(wkey);
        }

        // 按体型自适应取景：Boss 体型更大，拉远相机并抬高目标点，避免头部被裁。
        this.orbit.distance = option.boss ? 5.4 : LAB_DEFAULTS.distance;
        this.orbit.target.set(0, option.boss ? 1.5 : LAB_DEFAULTS.target.y, 0);
        this._applyCamera();

        // 回到默认动作并定格在首帧。
        const actions = this.actionEntries();
        const first = actions[0]?.key || '';
        if (first) this.selectAction(first);
        this._refreshMixer(0);
        return { ok: true };
    }

    /** 挂载 / 替换武器；weaponKey 为空时卸下武器。 */
    async loadWeapon(weaponKey) {
        if (!this.instance?.model) return { ok: false, reason: 'no_model' };
        this._clearWeapon();
        if (!weaponKey) return { ok: true, detached: true };

        const cfg = WEAPON_CONFIG[weaponKey];
        if (!cfg) return { ok: false, reason: 'unknown_weapon' };
        const gltf = await loadWeaponModel(weaponKey, true);
        if (!gltf) return { ok: false, reason: 'weapon_load_failed' };

        const weapon = attachWeaponToBone(this.instance.model, gltf, cfg);
        if (!weapon) return { ok: false, reason: 'no_hand_bone' };
        this.weaponKey = weaponKey;
        this.weaponNode = weapon;
        this.weaponGltf = gltf;
        return { ok: true };
    }

    _clearInstance() {
        this._clearWeapon();
        if (this.instance) {
            try { this.instance.root?.parent?.remove(this.instance.root); } catch { /* ignore */ }
            try { this.instance.dispose?.(); } catch { /* ignore */ }
            this._releaseObject(this.instance.model);
            this.instance = null;
        }
        this.instanceOption = null;
        this.currentAction = '';
    }

    _clearWeapon() {
        if (this.weaponNode) {
            try { this.weaponNode.parent?.remove(this.weaponNode); } catch { /* ignore */ }
            this._releaseObject(this.weaponNode);
        }
        this.weaponNode = null;
        this.weaponGltf = null;
        this.weaponKey = '';
    }

    _releaseObject(object) {
        if (!object) return;
        object.traverse((node) => {
            if (!node.isMesh) return;
            if (node.geometry) node.geometry.dispose();
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            for (const mat of mats) {
                if (!mat) continue;
                for (const key of ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap']) {
                    if (mat[key]) mat[key].dispose();
                }
                mat.dispose();
            }
        });
    }

    /* ------------------------------------------------------------ */
    /* 动作与帧定位                                                  */
    /* ------------------------------------------------------------ */

    /** 实例动作表：怪物用 info，英雄用 clipInfo，统一成 Map。 */
    _clipInfo() {
        return this.instance?.clipInfo || this.instance?.info || new Map();
    }

    /** [{ key, name, duration, timeScale, oneShot }] */
    actionEntries() {
        const info = this._clipInfo();
        const out = [];
        for (const [key, meta] of info) {
            out.push({ key, ...meta });
        }
        return out;
    }

    currentClipMeta() {
        const info = this._clipInfo();
        return this.currentAction ? info.get(this.currentAction) || null : null;
    }

    /** 让 mixer 求值一次；dtSec=0 时只重算当前姿态、不推进时间轴（用于定格帧）。 */
    _refreshMixer(dtSec = 0) {
        if (!this.instance) return;
        const tick = this.instance.update || this.instance.controller?.update?.bind(this.instance.controller);
        tick?.(dtSec);
    }

    /** 选择动作：停用其余片段，激活目标；随后按当前播放 / 定格状态处理。 */
    selectAction(key) {
        if (!this.instance?.actions?.has(key)) return false;
        const target = this.instance.actions.get(key);
        for (const [actKey, action] of this.instance.actions) {
            if (actKey === key) continue;
            try { action.setEffectiveWeight(0); action.stop(); } catch { /* ignore */ }
        }
        target.reset();
        // Lab 为精修工具，直接满权重激活，不走 fade 渐入；定格帧 dt=0 时渐入权重不会推进。
        target.setEffectiveWeight(1);
        target.play();
        this.currentAction = key;
        this.playing = false;
        this.paused = true;
        this.seek(0);
        return true;
    }

    /** 定位到指定秒并停住。 */
    seek(timeSec) {
        const action = this.instance?.actions?.get(this.currentAction);
        if (!action) return;
        const meta = this.currentClipMeta();
        const duration = Math.max(0.0001, meta?.duration || action.getClip()?.duration || 1);
        const t = Math.min(Math.max(0, Number(timeSec) || 0), duration);
        action.reset();
        action.time = t;
        action.paused = true;
        this.paused = true;
        this.playing = false;
        action.setEffectiveWeight(1);
        // 暂停态 mixer 不会自动重算姿态，必须主动求值一次让骨骼定格到当前帧。
        this._refreshMixer(0);
    }

    /** 逐帧步进：n 为帧数（可负），按配置帧率换算秒。 */
    stepFrames(n) {
        const action = this.instance?.actions?.get(this.currentAction);
        if (!action) return;
        const meta = this.currentClipMeta();
        const duration = Math.max(0.0001, meta?.duration || action.getClip()?.duration || 1);
        const frameSec = 1 / LAB_DEFAULTS.frameRate;
        const next = (action.time || 0) + Number(n) * frameSec;
        this.seek(next);
    }

    /** 播放 / 暂停当前动作。 */
    setPlaying(on) {
        const action = this.instance?.actions?.get(this.currentAction);
        if (!action) return;
        this.playing = !!on;
        this.paused = !on;
        action.paused = !on;
        if (on) {
            action.setEffectiveWeight(1);
            action.play();
        }
    }

    /* ------------------------------------------------------------ */
    /* 挂点变换读写                                                  */
    /* ------------------------------------------------------------ */

    /** 当前武器挂点数值（骨局部空间；rotation 弧度 + 角度）。 */
    readTransform() {
        if (!this.weaponNode) return null;
        const n = this.weaponNode;
        const rotationDeg = [n.rotation.x, n.rotation.y, n.rotation.z].map((r) => +(r / DEG).toFixed(2));
        return {
            position: [n.position.x, n.position.y, n.position.z].map((v) => +v.toFixed(4)),
            rotation: [n.rotation.x, n.rotation.y, n.rotation.z].map((v) => +v.toFixed(4)),
            rotationDeg,
            scale: +n.scale.x.toFixed(4),
        };
    }

    /** 写回挂点变换；position/rotation 为弧度数组，scale 标量。 */
    applyTransform({ position, rotation, scale }) {
        if (!this.weaponNode) return false;
        if (position) {
            const p = sanitizeVec(position, [0, 0, 0]);
            this.weaponNode.position.set(p[0], p[1], p[2]);
        }
        if (rotation) {
            const r = sanitizeVec(rotation, [0, 0, 0]);
            this.weaponNode.rotation.set(r[0], r[1], r[2]);
        }
        if (Number.isFinite(Number(scale))) {
            this.weaponNode.scale.setScalar(Math.max(0.001, Number(scale)));
        }
        this.weaponNode.updateMatrixWorld(true);
        return true;
    }

    /** 导出 WEAPON_CONFIG 条目 + 标定帧元数据。 */
    exportConfig() {
        if (!this.weaponNode) return { ok: false, reason: 'no_weapon' };
        const t = this.readTransform();
        const meta = this.currentClipMeta();
        const action = this.instance?.actions?.get(this.currentAction);
        const frameTime = action ? +(action.time || 0).toFixed(4) : 0;
        const frame = Math.round(frameTime * LAB_DEFAULTS.frameRate);
        const entry = {
            path: WEAPON_CONFIG[this.weaponKey]?.path || '',
            hand: WEAPON_CONFIG[this.weaponKey]?.hand || 'right',
            anchor: WEAPON_CONFIG[this.weaponKey]?.anchor || 'hand',
            position: t.position.map((v) => +v.toFixed(4)),
            rotation: t.rotation.map((v) => +v.toFixed(4)),
            scale: t.scale,
        };
        return {
            ok: true,
            weaponKey: this.weaponKey,
            config: entry,
            meta: {
                modelKind: this.instanceOption?.kind || '',
                modelKey: this.instanceOption?.key || '',
                clip: this.currentAction || '',
                clipName: meta?.name || '',
                frameTime,
                frame,
                frameRate: LAB_DEFAULTS.frameRate,
            },
        };
    }

    /* ------------------------------------------------------------ */
    /* 帧更新 / 交互                                                 */
    /* ------------------------------------------------------------ */

    update(dtMs) {
        if (!this.scene) return;
        const dtSec = Math.min(dtMs, 50) / 1000;
        // 播放才推进时间轴；暂停时以 dt=0 求值，保持当前定格帧姿态。
        const advancing = this.playing && !this.paused;
        this._refreshMixer(advancing ? dtSec : 0);
        if (advancing) this.onFrame?.();
        this._applyCamera();
    }

    _bindInput() {
        if (this._bound || !this.canvas) return;
        this._bound = true;
        this.canvas.addEventListener('pointerdown', this._onPointerDown);
        window.addEventListener('pointermove', this._onPointerMove);
        window.addEventListener('pointerup', this._onPointerUp);
        this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    }

    _onPointerDown(e) {
        this._drag = { x: e.clientX, y: e.clientY, button: e.button };
        this.canvas?.setPointerCapture?.(e.pointerId);
    }

    _onPointerMove(e) {
        if (!this._drag) return;
        const dx = e.clientX - this._drag.x;
        const dy = e.clientY - this._drag.y;
        this._drag.x = e.clientX;
        this._drag.y = e.clientY;
        const o = this.orbit;
        o.azimuth -= dx * 0.008;
        o.pitch = Math.min(Math.PI / 2 - 0.05, Math.max(-Math.PI / 3, o.pitch + dy * 0.008));
    }

    _onPointerUp() {
        this._drag = null;
    }

    _onWheel(e) {
        e.preventDefault();
        const o = this.orbit;
        o.distance = Math.min(LAB_DEFAULTS.maxDistance, Math.max(LAB_DEFAULTS.minDistance, o.distance + e.deltaY * 0.003));
    }

    dispose() {
        this._clearInstance();
        if (this.canvas) {
            this.canvas.removeEventListener('pointerdown', this._onPointerDown);
            window.removeEventListener('pointermove', this._onPointerMove);
            window.removeEventListener('pointerup', this._onPointerUp);
            this.canvas.removeEventListener('wheel', this._onWheel);
        }
        if (this.scene) {
            this._releaseObject(this.stage);
            this.scene.clear();
        }
        this.scene = null;
        this.camera = null;
        this.stage = null;
        this._bound = false;
    }
}
