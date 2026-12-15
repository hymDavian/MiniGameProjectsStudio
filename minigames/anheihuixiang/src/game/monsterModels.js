/**
 * 暗黑回响 · 生产怪物 GLB 加载、实例化与动画状态。
 *
 * 模型来自平台生成并绑定骨骼，至少包含待机与攻击，移动存在时使用行走片段。
 * 加载失败或片段缺失时调用方保留原低模形体，不阻塞玩法。
 */

import { publicAsset } from '../ui/publicAsset.js';
import { placeModel3D } from '../components/controls/Model3D.js';
import { HeroModelController } from './heroModels.js';
import { loadModelWithProgress } from './loadModelProgress.js';
import { applyTextureBudget, textureBudgetSize } from '../utils/textureBudget.js';

const THREE = window.THREE;
if (!THREE) throw new Error('THREE_NOT_LOADED: 本地 Three.js 脚本未先于游戏模块执行');
const { GLTFLoader } = THREE;

/**
 * 资源路径在模型生成完成后填入；空路径表示当前只使用程序化回退。
 * clips 使用动作库真实片段名，加载时会做大小写与包含匹配。
 */
export const MONSTER_MODEL_CONFIG = {
    skeleton: {
        label: '骷髅战士',
        path: 'public/models/monster-skeleton-c1.glb',
        front: '+z', targetSize: 2.0, sizeAxis: 'y', bossScale: 1.75,
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.67,
    },
    imp: {
        label: '堕落小恶魔',
        path: '',
        front: '+x', targetSize: 1.3, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'slash' },
        attackSeconds: 0.7,
    },
    gargoyle: {
        label: '石像鬼蛮兽',
        path: 'public/models/unit-gargoyle-brute.glb',
        front: '+z', targetSize: 2.6, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    zombie: {
        label: '腐尸巨怪',
        path: 'public/models/unit-zombie-ogre.glb',
        front: '+z', targetSize: 2.15, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    goatman: {
        label: '羊头恶魔',
        path: 'public/models/unit-goat-demon.glb',
        front: '+z', targetSize: 2.1, sizeAxis: 'y', bossScale: 1.55,
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    cultist: {
        label: '兜帽黑暗弓手',
        path: 'public/models/unit-hooded-archer.glb',
        front: '+z', targetSize: 1.95, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    treant: {
        label: '腐化树魔',
        path: 'public/models/unit-treant-elder.glb',
        front: '+z', targetSize: 3.0, sizeAxis: 'y', bossScale: 1.15,
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    spider: {
        label: '洞穴巨蛛',
        path: 'public/models/unit-giant-spider.glb',
        front: '+z', targetSize: 2.4, sizeAxis: 'z',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    hellhound: {
        label: '地狱犬',
        path: 'public/models/unit-hellhound.glb',
        front: '+z', targetSize: 2.0, sizeAxis: 'z',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    // —— T10 新怪独立生产模型（本地绑骨动画，定稿后由线上美术产线替换）——
    drowned: {
        label: '溺骸',
        path: 'public/models/unit-drowned.glb',
        front: '+z', targetSize: 2.0, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    leech_swarm: {
        label: '血蛭群',
        path: 'public/models/unit-leech-swarm.glb',
        front: '+z', targetSize: 1.9, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    ash_penitent: {
        label: '灰烬苦修者',
        path: 'public/models/unit-ash-penitent.glb',
        front: '+z', targetSize: 1.85, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    flayer: {
        label: '剥皮者',
        path: 'public/models/unit-flayer.glb',
        front: '+z', targetSize: 2.2, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    mirror_stalker: {
        label: '镜影猎手',
        path: 'public/models/unit-mirror-stalker.glb',
        front: '+z', targetSize: 2.05, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    frost_banshee: {
        label: '霜语女妖',
        path: 'public/models/unit-frost-banshee.glb',
        front: '+z', targetSize: 1.9, sizeAxis: 'y',
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    ethelin: {
        label: '溺冠女皇 娥瑟琳',
        path: 'public/models/boss-ethelin.glb',
        front: '+z', targetSize: 2.4, sizeAxis: 'y', bossScale: 1.3,
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
    sevil: {
        label: '鸦誓主教 塞维尔',
        path: 'public/models/boss-sevil.glb',
        front: '+z', targetSize: 2.4, sizeAxis: 'y', bossScale: 1.25,
        clips: { idle: 'idle', walk: 'walk', attack: 'attack' },
        attackSeconds: 0.83,
    },
};

/** 怪物键 → 复用模型键。相近敌对原型共用一份生产模型，用体型与色调区分。 */
export function monsterModelKey(monster) {
    if (!monster) return '';
    if (monster.isBoss) {
        if (monster.key === 'grove') return 'treant';
        if (monster.key === 'azrael') return 'skeleton';
        if (monster.key === 'charon') return 'goatman';
        if (monster.key === 'warden') return 'goatman';
        // 回响之影复用邪教徒形体，但由渲染器套用幽灵材质与更大体型。
        if (monster.key === 'echo_shadow') return 'cultist';
        // T10 新 Boss 独立生产模型。
        if (monster.key === 'ethelin') return 'ethelin';
        if (monster.key === 'sevil') return 'sevil';
    }
    switch (monster.key) {
        case 'skeleton':
        case 'bone_archer':
            return 'skeleton';
        case 'fallen':
        case 'brute':
            return 'gargoyle';
        case 'zombie':
            return 'zombie';
        case 'goatman':
        case 'shaman':
            return 'goatman';
        case 'cultist':
        case 'archer':
        case 'wraith':
            return 'cultist';
        case 'spider':
            return 'spider';
        case 'hellhound':
            return 'hellhound';
        // T10 新普通怪独立生产模型。
        case 'drowned':
            return 'drowned';
        case 'leech_swarm':
            return 'leech_swarm';
        case 'ash_penitent':
            return 'ash_penitent';
        case 'flayer':
            return 'flayer';
        case 'mirror_stalker':
            return 'mirror_stalker';
        case 'frost_banshee':
            return 'frost_banshee';
        default:
            return '';
    }
}

/** 体型修正：不改碰撞半径，只影响视觉大小。 */
export function monsterModelScale(monster) {
    if (!monster) return 1;
    if (monster.isBoss) {
        if (monster.key === 'warden') return 1.72;
        if (monster.key === 'echo_shadow') return 1.62;
        const def = MONSTER_MODEL_CONFIG[monsterModelKey(monster)];
        return def?.bossScale || 1.4;
    }
    if (monster.key === 'fallen') return 0.52;
    if (monster.key === 'shaman') return 1.04;
    if (monster.key === 'bone_archer') return 0.98;
    return 1;
}

function findClip(clips, key) {
    if (!key) return null;
    const lower = key.toLowerCase();
    return clips.find((clip) => clip.name === key)
        || clips.find((clip) => clip.name.toLowerCase() === lower)
        || clips.find((clip) => clip.name.toLowerCase().includes(lower))
        || null;
}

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
            // 场景没有环境贴图，降低金属度避免金属件整片发黑。
            if (mat.isMeshStandardMaterial) {
                mat.metalness = Math.min(mat.metalness ?? 0, 0.35);
                mat.roughness = Math.max(mat.roughness ?? 0.55, 0.5);
                mat.needsUpdate = true;
            }
        }
    });
}

const loader = new GLTFLoader();
const loadCache = new Map();
const failedKeys = new Set();

/** 按模型键加载并缓存 GLB；失败返回 null，由调用方保留低模回退。 */
export function loadMonsterModel(key, foreground = false) {
    const def = MONSTER_MODEL_CONFIG[key];
    if (!def || !def.path) return Promise.resolve(null);
    if (failedKeys.has(key)) return Promise.resolve(null);
    if (loadCache.has(key)) return loadCache.get(key);
    const promise = loadModelWithProgress(loader, publicAsset(def.path), `怪物模型：${def.label}`, foreground)
        .then((gltf) => {
            markShared(gltf.scene);
            tuneMaterials(gltf.scene);
            // 移动端把过大的内嵌贴图缩到 1024，模型造型与动作不变。
            applyTextureBudget(gltf.scene, textureBudgetSize());
            const missing = ['idle', 'attack'].filter((phase) =>
                !findClip(gltf.animations || [], def.clips?.[phase]));
            if (missing.length) throw new Error(`怪物模型缺少必需动作：${missing.join(',')}`);
            return { gltf, def };
        })
        .catch((error) => {
            console.warn('[monster3d] 怪物模型加载失败，保留程序化回退', key, error);
            failedKeys.add(key);
            loadCache.delete(key);
            return null;
        });
    loadCache.set(key, promise);
    return promise;
}

/** 进入新层时加载本层所有怪物原型；作为加载页任务，模型就绪后再开始战斗。 */
export function loadMonsterModelsForRun(run) {
    if (!run?.monsters?.length) return Promise.resolve([]);
    failedKeys.clear();
    const keys = new Set();
    for (const monster of run.monsters) {
        const key = monsterModelKey(monster);
        if (key && MONSTER_MODEL_CONFIG[key]?.path) keys.add(key);
    }
    return Promise.all(Array.from(keys, (key) => loadMonsterModel(key, true)));
}

/** 后台预取玩家附近的怪物原型，不阻塞首帧，也不为整层远怪提前解包。 */
export function preloadMonsterModels(run, radius = 1800) {
    if (!run?.monsters?.length) return;
    const p = run.player;
    const keys = new Set();
    for (const monster of run.monsters) {
        if (p && Math.hypot(monster.x - p.x, monster.y - p.y) > radius) continue;
        const key = monsterModelKey(monster);
        if (key && MONSTER_MODEL_CONFIG[key]?.path) keys.add(key);
    }
    for (const key of keys) loadMonsterModel(key);
}

function applyInstanceLook(model, tint, ghost) {
    const tintColor = new THREE.Color(tint || '#ffffff');
    const mix = tintColor.lerp(new THREE.Color(0xffffff), 0.7);
    const materials = new Set();
    model.traverse((node) => {
        if (!node.isMesh || !node.material) return;
        const source = Array.isArray(node.material) ? node.material : [node.material];
        const cloned = source.map((mat) => {
            if (!mat) return mat;
            const m = mat.clone();
            if (m.map) m.map.userData.shared = true;
            // 材质归本实例所有，贴图和几何才由资源缓存共享。
            m.userData = { ...(m.userData || {}), shared: false, sharedMap: true };
            if (m.color) m.color.multiply(mix);
            if (m.isMeshStandardMaterial) {
                m.metalness = Math.min(m.metalness ?? 0, 0.35);
                m.roughness = Math.max(m.roughness ?? 0.55, 0.5);
            }
            if (ghost) {
                m.transparent = true;
                m.opacity = 0.68;
                m.depthWrite = false;
                if (m.emissive) m.emissive.setRGB(0.1, 0.22, 0.32);
            }
            if (m.emissive) m.userData.baseEmissive = m.emissive.clone();
            m.needsUpdate = true;
            materials.add(m);
            return m;
        });
        node.material = Array.isArray(node.material) ? cloned : cloned[0];
    });
    return Array.from(materials);
}

/**
 * 创建单只怪物的模型实例。root 只负责世界坐标与朝向，
 * 朝向、缩放和落地由 placeModel3D 固定，避免每帧漂移。
 */
export function createMonsterModelInstance(loaded, options = {}) {
    const { gltf, def } = loaded;
    const placed = placeModel3D(gltf.scene, def);
    const { root, model, visual } = placed;
    const extraScale = Number(options.scale) || 1;
    if (extraScale !== 1) {
        visual.scale.multiplyScalar(extraScale);
        visual.position.multiplyScalar(extraScale);
    }
    const ghost = options.ghost === true;
    const materials = applyInstanceLook(model, options.tint, ghost);

    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map();
    const info = new Map();
    for (const [key, clipName] of Object.entries(def.clips || {})) {
        const clip = findClip(gltf.animations || [], clipName);
        if (!clip) continue;
        const action = mixer.clipAction(clip);
        if (key === 'attack') {
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
            const target = def.attackSeconds || 0.9;
            action.timeScale = Math.min(6, Math.max(0.6, clip.duration / target));
        } else {
            action.setLoop(THREE.LoopRepeat, Infinity);
        }
        actions.set(key, action);
        info.set(key, { name: clip.name, duration: clip.duration, timeScale: action.timeScale, oneShot: key === 'attack' });
    }
    const controller = new HeroModelController(mixer, actions, info);
    let disposed = false;
    return {
        root, model, mixer, actions, info, controller, materials, def,
        update(dt) {
            if (disposed) return;
            controller.update(dt);
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            mixer.stopAllAction();
            mixer.uncacheRoot(model);
            const skeletons = new Set();
            model.traverse((node) => { if (node.isSkinnedMesh) skeletons.add(node.skeleton); });
            skeletons.forEach((skeleton) => skeleton.dispose());
        },
    };
}
