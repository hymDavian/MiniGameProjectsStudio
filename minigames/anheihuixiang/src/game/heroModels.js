/**
 * 生产英雄 GLB 模型加载、摆位与动作状态机。
 *
 * 模型由平台图生 3D 生成并绑骨，包含待机、行走、攻击和通用施法动作。
 * 加载失败时调用方保留程序化英雄作为回退，不阻塞玩法。
 */

import { publicAsset } from '../ui/publicAsset.js';
import { loadModelWithProgress } from './loadModelProgress.js';
import { applyTextureBudget, textureBudgetSize } from '../utils/textureBudget.js';

// Three.js 与 addons 由 index.html 先加载的本地经典脚本建立；原生 ESM 与平台
// legacy/SystemJS 入口共用同一实例，避免原始 ESM 说明符被 legacy 加载器误解析。
const THREE = window.THREE;
if (!THREE) throw new Error('THREE_NOT_LOADED: 本地 Three.js 脚本未先于游戏模块执行');
const { GLTFLoader } = THREE;
const cloneSkeleton = THREE.SkeletonUtils.clone;

/** 四职业模型配置。frontAxis 来自平台模型来源信息，统一为 +X。 */
export const HERO_MODEL_CONFIG = {
    sorceress: {
        path: 'public/models/hero-sorceress-970b3d13.glb',
        yawOffset: -Math.PI / 2,
        targetHeight: 2.0,
        clips: { idle: 'idle', walk: 'walk', attack: 'shoot', cast: 'cast_a_spell' },
        oneShotSeconds: { attack: 1.0, cast: 1.25 },
    },
    paladin: {
        path: 'public/models/hero-paladin-c76c79eb.glb',
        yawOffset: -Math.PI / 2,
        targetHeight: 2.0,
        clips: { idle: 'idle', walk: 'walk', attack: 'slash', cast: 'cast_a_spell' },
        oneShotSeconds: { attack: 1.0, cast: 1.25 },
    },
    berserker: {
        path: 'public/models/hero-berserker-d18dc3a2.glb',
        yawOffset: -Math.PI / 2,
        targetHeight: 2.05,
        clips: { idle: 'idle', walk: 'walk', attack: 'chop', cast: 'cast_a_spell' },
        oneShotSeconds: { attack: 1.0, cast: 1.25 },
    },
    druid: {
        path: 'public/models/hero-druid-b2d835c3.glb',
        yawOffset: -Math.PI / 2,
        targetHeight: 2.0,
        clips: { idle: 'idle', walk: 'walk', attack: 'shoot', cast: 'cast_a_spell' },
        oneShotSeconds: { attack: 1.0, cast: 1.25 },
    },
};

/** 德鲁伊变形术（狼人）形态：双足骨骼，仅含 walk 与 slash，待机回退行走循环。 */
export const WEREWOLF_MODEL_CONFIG = {
    path: 'public/models/hero-werewolf-e7aa00b9.glb',
    contentSha256: 'a2306e30b6984f315b77f8839a041cb77760a8e88edd5c8bf03d92ecff87505e',
    yawOffset: -Math.PI / 2,
    targetHeight: 2.0,
    clips: { idle: 'walk', walk: 'walk', attack: 'slash', cast: 'slash' },
    oneShotSeconds: { attack: 1.0, cast: 1.0 },
};

const loader = new GLTFLoader();
const loadCache = new Map();

function markShared(model) {
    model.traverse((child) => {
        if (child.geometry) child.geometry.userData.shared = true;
        if (!child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
            mat.userData.shared = true;
            if (mat.map) mat.map.userData.shared = true;
        }
    });
}

function tuneMaterials(model) {
    model.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = false;
        child.receiveShadow = false;
        child.frustumCulled = false;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
            if (!mat) continue;
            if (mat.isMeshStandardMaterial) {
                // 场景没有环境贴图，降低金属度避免金属件整片发黑。
                mat.metalness = Math.min(mat.metalness ?? 0, 0.35);
                mat.roughness = Math.max(mat.roughness ?? 0.55, 0.5);
                mat.needsUpdate = true;
            }
        }
    });
}

function findClip(clips, key) {
    if (!key) return null;
    const lower = key.toLowerCase();
    return clips.find((clip) => clip.name === key)
        || clips.find((clip) => clip.name.toLowerCase() === lower)
        || clips.find((clip) => clip.name.toLowerCase().includes(lower))
        || null;
}

/** 按职业加载 GLB（带缓存），失败返回 null。 */
export function loadHeroModel(classId) {
    const def = HERO_MODEL_CONFIG[classId];
    if (!def || !def.path) return Promise.resolve(null);
    if (loadCache.has(classId)) return loadCache.get(classId);
    const url = publicAsset(def.path);
    const promise = loadModelWithProgress(loader, url, '当前职业三维模型')
        .then((gltf) => {
            markShared(gltf.scene);
            tuneMaterials(gltf.scene);
            // 只降低内嵌贴图尺寸，模型、骨骼、动作和材质参数保持不变。
            applyTextureBudget(gltf.scene, textureBudgetSize());
            return { gltf, def };
        })
        .catch((error) => {
            console.warn('[hero3d] 英雄模型加载失败，使用程序化回退', classId, error);
            // 当前页面保留失败终态，避免刚启用回退又在首帧重复发起同一请求。
            return null;
        });
    loadCache.set(classId, promise);
    return promise;
}

/** 加载德鲁伊狼人变身模型（独立缓存），失败返回 null。 */
export function loadWerewolfModel() {
    const def = WEREWOLF_MODEL_CONFIG;
    const cacheKey = 'werewolf';
    if (loadCache.has(cacheKey)) return loadCache.get(cacheKey);
    const url = publicAsset(def.path);
    // 狼人是可选变身形态、懒加载，不登记首帧前台阻塞任务，避免其下载未完成时卡住关门判定。
    const promise = loadModelWithProgress(loader, url, '狼人变形模型', false)
        .then((gltf) => {
            markShared(gltf.scene);
            tuneMaterials(gltf.scene);
            applyTextureBudget(gltf.scene, textureBudgetSize());
            return { gltf, def };
        })
        .catch((error) => {
            console.warn('[hero3d] 狼人模型加载失败，保留人形态', error);
            return null;
        });
    loadCache.set(cacheKey, promise);
    return promise;
}

/**
 * 创建可挂载到场景的英雄实例与动画控制器。
 * root 负责逻辑位姿，visual 负责固定朝向、等比缩放与落脚。
 */
export function createHeroModelInstance(loaded) {
    const { gltf, def } = loaded;
    const root = new THREE.Group();
    const visual = new THREE.Group();
    root.add(visual);

    const model = cloneSkeleton(gltf.scene);
    markShared(model);
    tuneMaterials(model);
    model.rotation.y = def.yawOffset;
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const height = Math.max(0.001, size.y);
    const scale = def.targetHeight / height;
    visual.scale.setScalar(scale);
    visual.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    visual.add(model);

    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map();
    const clipInfo = new Map();
    for (const [key, clipName] of Object.entries(def.clips || {})) {
        const clip = findClip(gltf.animations || [], clipName);
        if (!clip) continue;
        const action = mixer.clipAction(clip);
        const oneShot = key === 'attack' || key === 'cast';
        if (oneShot) {
            const target = def.oneShotSeconds?.[key] || 1.1;
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
            action.timeScale = Math.min(6, Math.max(0.75, clip.duration / target));
        } else {
            action.setLoop(THREE.LoopRepeat, Infinity);
        }
        actions.set(key, action);
        clipInfo.set(key, { name: clip.name, duration: clip.duration, timeScale: action.timeScale, oneShot });
    }

    const controller = new HeroModelController(mixer, actions, clipInfo);
    return { root, visual, model, mixer, actions, clipInfo, controller, def };
}

/** 局部动作混合：待机/行走循环 + 攻击/施法一次性动作。 */
export class HeroModelController {
    constructor(mixer, actions, clipInfo) {
        this.mixer = mixer;
        this.actions = actions;
        this.clipInfo = clipInfo;
        this.currentAction = null;
        this.oneShotAction = null;
        this.locomotion = 'idle';
        this.pendingLocomotion = 'idle';
        // Lab 等外部查看器接管动作时置 false，禁用单次动作播完自动回切待机。
        this.autoSwitch = true;
        this.mixer.addEventListener('finished', (event) => {
            if (!this.autoSwitch) return;
            if (!this.oneShotAction || event.action !== this.oneShotAction) return;
            try { this.oneShotAction.fadeOut(0.14); } catch (e) { /* ignore */ }
            this.oneShotAction = null;
            this.currentAction = null;
            this.playLoop(this.pendingLocomotion || this.locomotion);
        });
        if (actions.has('idle')) {
            const idle = actions.get('idle');
            idle.reset().setEffectiveWeight(1).play();
            this.currentAction = idle;
        }
    }

    setLocomotion(name) {
        this.locomotion = name === 'walk' ? 'walk' : 'idle';
        this.pendingLocomotion = this.locomotion;
        if (this.oneShotAction) return;
        this.playLoop(this.locomotion);
    }

    playLoop(name) {
        const action = this.actions.get(name) || this.actions.get('idle');
        if (!action || action === this.currentAction) return;
        const previous = this.currentAction;
        action.reset().setEffectiveWeight(1).fadeIn(0.18).play();
        if (previous && previous !== action) previous.fadeOut(0.18);
        this.currentAction = action;
    }

    playOneShot(kind) {
        const action = this.actions.get(kind);
        if (!action) return false;
        if (this.oneShotAction) {
            try { this.oneShotAction.stop(); } catch (e) { /* ignore */ }
            this.oneShotAction = null;
        }
        if (this.currentAction) {
            try { this.currentAction.fadeOut(0.1); } catch (e) { /* ignore */ }
            this.currentAction = null;
        }
        action.reset();
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.setEffectiveWeight(1);
        action.fadeIn(0.1).play();
        this.oneShotAction = action;
        return true;
    }

    update(dt) {
        this.mixer.update(dt);
    }

    /** 外部查看器（Lab）接管动作控制：停用播完自动回切，清空内部动作引用。 */
    detachAutoSwitch() {
        this.autoSwitch = false;
        this.oneShotAction = null;
        this.currentAction = null;
    }

    getClipNames() {
        return Array.from(this.clipInfo.keys());
    }

    getDebugState() {
        let oneShot = '';
        if (this.oneShotAction) {
            for (const [key, action] of this.actions) {
                if (action === this.oneShotAction) oneShot = key;
            }
        }
        return {
            clips: this.getClipNames().join(','),
            locomotion: this.locomotion,
            oneShot,
        };
    }
}
