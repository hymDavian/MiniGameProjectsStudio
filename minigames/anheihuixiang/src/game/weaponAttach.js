/**
 * 手持武器挂点装配：把武器 GLB 挂到怪物手骨下，随手骨动画跟随。
 *
 * 本批 4 件武器均为怪物手持件，不装配到英雄。
 * 本地候选武器为占位件，挂点变换（位置/朝向/缩放）先给保守默认，
 * 实机可视后按每件武器在骨局部空间逐件精调。
 * 手骨命名存在两套：生产英雄 `R_Hand/L_Hand`，怪物 `RightHand/LeftHand`，这里做别名匹配。
 */
import { publicAsset } from '../ui/publicAsset.js';
import { loadModelWithProgress } from './loadModelProgress.js';

const THREE = window.THREE;
if (!THREE) throw new Error('THREE_NOT_LOADED: 本地 Three.js 脚本未先于游戏模块执行');
const { GLTFLoader } = THREE;

/** 武器骨骼挂载调试日志：仅自测夹具或预览调试（?gm=1）下开启。 */
const DEBUG_WEAPON_LOG = (typeof window !== 'undefined')
    && (window.__PM_SELF_TEST_ENABLED__ === true
        || (() => {
            try { return new URLSearchParams(window.location.search).get('gm') === '1'; }
            catch { return false; }
        })());

const loader = new GLTFLoader();
const loadCache = new Map();

const HAND_BONES = {
    right: ['R_Hand', 'RightHand', 'rightHand'],
    left: ['L_Hand', 'LeftHand', 'leftHand'],
};

/**
 * 躯干稳定骨候选（胸侧锚点用）：骨架与几何错位、手骨飘在体外时，
 * 把武器挂到脊柱/胸颈骨上贴身悬浮，不随挥臂飞出。按优先级匹配。
 */
const CHEST_BONES = ['Spine1', 'Spine', 'Chest', 'Chest1', 'Neck', 'Neck1'];

/** 锚点类型：`hand` 挂手骨（默认）；`chest` 挂胸侧稳定骨（占位止血用）。 */
function resolveAnchorBone(model, cfg) {
    if (cfg.anchor === 'chest') {
        let chest = null;
        model.traverse((node) => {
            if (chest || !node.isBone) return;
            if (CHEST_BONES.includes(node.name)) chest = node;
        });
        return chest;
    }
    const names = HAND_BONES[cfg.hand] || HAND_BONES.right;
    let found = null;
    model.traverse((node) => {
        if (found || !node.isBone) return;
        if (names.includes(node.name)) found = node;
    });
    return found;
}

/** 武器资源登记。变换均为挂骨局部空间，rotation 为欧拉弧度。 */
export const WEAPON_CONFIG = {
    mirror_blade: {
        path: 'public/models/weapon-mirror-blade.glb',
        hand: 'right',
        position: [-0.216, 0.095, -0.311],
        rotation: [1.8326, 0.5061, -0.7156],
        scale: 1,
    },
    ash_censer: {
        path: 'public/models/weapon-ash-censer.glb',
        hand: 'right',
        position: [-0.054, 0.135, -0.351],
        rotation: [-1.6581, 0.2094, 0.1745],
        scale: 0.5,
    },
    drowned_spear: {
        path: 'public/models/weapon-drowned-spear.glb',
        hand: 'right',
        position: [-0.095, 0.149, -0.297],
        rotation: [-2.042, 0.1745, 0.4189],
        scale: 0.5,
    },
    ethelin_scepter: {
        path: 'public/models/weapon-ethelin-scepter.glb',
        hand: 'right',
        anchor: 'chest', // 占位止血：骨架手骨飘在体外，暂挂胸侧稳定骨贴身悬浮；定稿模型切回 hand
        position: [0, 0, 0.12],
        rotation: [0, 0, 0],
        scale: 0.5,
    },
};

/** 怪物 key → 武器 key（本批武器全部归属怪物，英雄不装配）。 */
export const MONSTER_WEAPON = {
    drowned: 'drowned_spear',            // 溺骸 · 半截锈鱼叉
    ash_penitent: 'ash_censer',          // 灰烬苦修者 · 冒烟铜香炉法杖
    mirror_stalker: 'mirror_blade',      // 镜影猎手 · 狭长镜刃
    ethelin: 'ethelin_scepter',          // 溺冠女皇 · 海藻长权杖
};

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
                mat.metalness = Math.min(mat.metalness ?? 0, 0.35);
                mat.roughness = Math.max(mat.roughness ?? 0.55, 0.5);
                mat.needsUpdate = true;
            }
        }
    });
}

/** 在实例骨架里按别名找手骨（保留导出，兼容旧调用）。 */
export function findHandBone(model, side) {
    const names = HAND_BONES[side] || HAND_BONES.right;
    let found = null;
    model.traverse((node) => {
        if (found) return;
        if (node.isBone && names.includes(node.name)) found = node;
    });
    return found;
}

/** 按武器 key 加载并缓存 GLB；失败返回 null，不阻塞角色表现。 */
export function loadWeaponModel(weaponKey, foreground = false) {
    const cfg = WEAPON_CONFIG[weaponKey];
    if (!cfg) return Promise.resolve(null);
    if (loadCache.has(weaponKey)) return loadCache.get(weaponKey);
    const promise = loadModelWithProgress(loader, publicAsset(cfg.path), `武器模型：${weaponKey}`, foreground)
        .then((gltf) => {
            tuneMaterials(gltf.scene);
            return gltf;
        })
        .catch((error) => {
            console.warn('[weapon] 武器模型加载失败，保留无武器外观', weaponKey, error);
            loadCache.delete(weaponKey);
            return null;
        });
    loadCache.set(weaponKey, promise);
    return promise;
}

/**
 * 把武器网格挂到目标手骨下。克隆共享场景，避免缓存模型被多个父节点抢占。
 * 返回武器节点；找不到手骨时返回 null。
 */
export function attachWeaponToBone(model, gltf, cfg) {
    const bone = resolveAnchorBone(model, cfg);
    if (!bone) {
        console.warn('[weapon] 未找到锚点骨，跳过武器挂载', cfg.anchor || 'hand', cfg.hand);
        return null;
    }
    const weapon = gltf.scene.clone(true);
    weapon.position.set(...(cfg.position || [0, 0, 0]));
    weapon.rotation.set(...(cfg.rotation || [0, 0, 0]));
    weapon.scale.setScalar(cfg.scale ?? 1);
    bone.add(weapon);
    return weapon;
}

/**
 * 异步给实例挂武器。就绪后把节点挂到 instance.model 骨架的手骨下，
 * 并记录到 instance.weaponNode 便于后续销毁/精调。
 */
export function attachWeaponToInstance(instance, weaponKey) {
    if (!instance?.model || !weaponKey) return Promise.resolve(null);
    const cfg = WEAPON_CONFIG[weaponKey];
    if (!cfg) return Promise.resolve(null);
    return loadWeaponModel(weaponKey).then((gltf) => {
        if (!gltf) return null;
        const weapon = attachWeaponToBone(instance.model, gltf, cfg);
        if (weapon) {
            instance.weaponNode = weapon;
            weapon.updateMatrixWorld(true);
            const bone = weapon.parent;
            const wp = new THREE.Vector3();
            const bp = new THREE.Vector3();
            weapon.getWorldPosition(wp);
            bone?.getWorldPosition(bp);
            if (DEBUG_WEAPON_LOG) console.log('[weapon] 挂载完成', weaponKey, 'bone=', bone?.name,
                'weaponWorld=', wp.toArray().map((v) => +v.toFixed(2)).join(','),
                'boneWorld=', bp.toArray().map((v) => +v.toFixed(2)).join(','));
        }
        return weapon;
    });
}
