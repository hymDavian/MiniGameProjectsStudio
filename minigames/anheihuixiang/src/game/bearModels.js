/** 德鲁伊召唤巨熊：四足骨骼实例、原地行走/扑击与四足接地。 */
import { placeModel3D, inPlaceLocomotion } from '../components/controls/Model3D.js';
import { publicAsset } from '../ui/publicAsset.js';
import { HeroModelController } from './heroModels.js';
import { loadModelWithProgress } from './loadModelProgress.js';
import { isLoadingBlocking } from './loading.js';
import { applyTextureBudget, textureBudgetSize } from '../utils/textureBudget.js';

// 与 heroModels 共用 index.html 先加载的同一份本地 Three.js 实例。
const THREE = window.THREE;
if (!THREE) throw new Error('THREE_NOT_LOADED: 本地 Three.js 脚本未先于游戏模块执行');
const { GLTFLoader } = THREE;

export const BEAR_MODEL_CONFIG = {
    path: 'public/models/bear-f019404d.glb',
    contentSha256: 'c95c29bc86259f50a2ef841417b3518602f041aa33c28fbdf99ec72ec6d8a40b',
    front: '+z', targetSize: 1.7, sizeAxis: 'z',
    // 熊模型无独立待机动作，待机复用四足行走循环；攻击为单次扑击。
    clips: { idle: 'preset:quadruped:walk', walk: 'preset:quadruped:walk', attack: 'Attack' },
    // 来自当前 GLB 的实际节点及轨道检查，不移除其它关节位移。
    translationRoot: 'tripo::Root',
    feet: ['tripo::0_Left_Limb_0', 'tripo::0_Right_Limb_0',
        'tripo::1_Left_Limb_0', 'tripo::1_Right_Limb_0'],
};

let cached = null;
function prepareMeshes(model) {
    model.traverse((node) => {
        if (!node.isMesh) return;
        node.frustumCulled = false;
        node.castShadow = false;
        node.receiveShadow = false;
        node.geometry.userData.shared = true;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of materials) {
            mat.userData.shared = true;
            if (mat.isMeshStandardMaterial) {
                mat.metalness = 0;
                mat.roughness = Math.max(0.75, mat.roughness || 0);
            }
        }
    });
}

export function loadBearModel() {
    if (cached) return cached;
    cached = loadModelWithProgress(new GLTFLoader(), publicAsset(BEAR_MODEL_CONFIG.path), '巨熊模型', isLoadingBlocking()).then((gltf) => {
        prepareMeshes(gltf.scene);
        applyTextureBudget(gltf.scene, textureBudgetSize());
        for (const name of ['preset:quadruped:walk', 'Attack']) {
            if (!gltf.animations.some((clip) => clip.name === name)) throw new Error(`巨熊缺少动作 ${name}`);
        }
        return gltf;
    }).catch((error) => {
        console.warn('[bear3d] 巨熊模型加载失败，暂用原有回退', error);
        cached = null;
        return null;
    });
    return cached;
}

export function createBearModelInstance(gltf) {
    const def = BEAR_MODEL_CONFIG;
    const placed = placeModel3D(gltf.scene, def);
    const { root, model } = placed;
    prepareMeshes(model);
    const sanitize = THREE.PropertyBinding.sanitizeNodeName;
    const feet = def.feet.map((name) => model.getObjectByName(sanitize(name)) || model.getObjectByName(name));
    if (feet.some((foot) => !foot)) throw new Error('巨熊足端骨骼与资源配置不一致');
    const vector = new THREE.Vector3();
    const minFootHeight = () => {
        root.updateWorldMatrix(true, true);
        let lowest = Infinity;
        for (const foot of feet) {
            foot.getWorldPosition(vector);
            root.worldToLocal(vector);
            lowest = Math.min(lowest, vector.y);
        }
        return lowest;
    };
    const restFootHeight = minFootHeight();
    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map();
    const info = new Map();
    for (const [key, name] of Object.entries(def.clips)) {
        const original = gltf.animations.find((clip) => clip.name === name);
        const track = `${sanitize(def.translationRoot)}.position`;
        // 世界系统负责水平位移；仅将已核验的根平移轨道转为原地。
        const clip = inPlaceLocomotion(original, track, placed.scale).clip;
        const action = mixer.clipAction(clip);
        if (key === 'attack') {
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
            action.timeScale = clip.duration / 0.62;
        } else {
            action.setLoop(THREE.LoopRepeat, Infinity);
        }
        actions.set(key, action);
        info.set(key, { name, duration: clip.duration, oneShot: key === 'attack' });
    }
    const controller = new HeroModelController(mixer, actions, info);
    let disposed = false;
    return {
        ...placed, mixer, actions, controller,
        update(dt) {
            if (disposed) return;
            controller.update(dt);
            root.position.y = 0;
            root.position.y = Math.max(0, Math.min(0.3, restFootHeight - minFootHeight()));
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
