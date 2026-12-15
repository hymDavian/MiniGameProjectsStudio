/** Built-in model placement. Keep source assets, rigs and animation tracks unchanged. */
// 与游戏模块共用 index.html 先加载的同一份本地 Three.js 实例。
const THREE = window.THREE;
if (!THREE) throw new Error('THREE_NOT_LOADED: 本地 Three.js 脚本未先于游戏模块执行');
const { Box3, Group, Quaternion, Vector3 } = THREE;
const cloneSkeleton = THREE.SkeletonUtils.clone;
/** Use the complete loaded scene in its reference pose, not an extracted skinned mesh.
 * External scene placement is intentionally not cloned; internal node transforms are.
 * The returned root owns position/yaw; mixer owns model.
 */
export function placeModel3D(source, options) {
    if (!Number.isFinite(options.targetSize) || options.targetSize <= 0)
        throw new Error('Invalid model target size');
    const axes = {
        '+x': new Vector3(1, 0, 0), '-x': new Vector3(-1, 0, 0),
        '+z': new Vector3(0, 0, 1), '-z': new Vector3(0, 0, -1),
    };
    if (!axes[options.front])
        throw new Error('Model front must be explicitly calibrated');
    const up = new Vector3(options.up?.x ?? 0, options.up?.y ?? 1, options.up?.z ?? 0);
    if (![up.x, up.y, up.z].every(Number.isFinite) || up.lengthSq() < 1e-10)
        throw new Error('Invalid model up');
    const correction = new Quaternion().setFromUnitVectors(up.normalize(), new Vector3(0, 1, 0));
    const forward = axes[options.front].clone().applyQuaternion(correction);
    if (Math.hypot(forward.x, forward.z) < 1e-6)
        throw new Error('Model front and up cannot be parallel');
    correction.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.atan2(forward.x, forward.z)));
    const root = new Group(), visual = new Group(), orientation = new Group();
    const model = cloneSkeleton(source);
    model.traverse(node => {
        const mesh = node;
        if (mesh.isSkinnedMesh && mesh.skeleton?.bones.some(bone => !bone))
            throw new Error('Clone the complete model including its skeleton');
    });
    root.add(visual);
    visual.add(orientation);
    orientation.add(model);
    orientation.quaternion.copy(correction);
    root.updateMatrixWorld(true);
    const bounds = new Box3();
    const nodes = options.measureNodes?.length
        ? options.measureNodes.map(name => {
            const node = model.getObjectByName(name);
            if (!node)
                throw new Error(`Missing measurement node: ${name}`);
            return node;
        }) : [model];
    for (const node of nodes)
        bounds.expandByObject(node, true);
    const measured = bounds.getSize(new Vector3());
    const axis = options.sizeAxis ?? 'y';
    if (bounds.isEmpty() || ![measured.x, measured.y, measured.z].every(Number.isFinite) || measured[axis] <= 1e-8) {
        throw new Error('Model has no measurable reference geometry');
    }
    const scale = options.targetSize / measured[axis];
    const pivot = options.pivot ? new Vector3(options.pivot.x, options.pivot.y, options.pivot.z)
        : new Vector3((bounds.min.x + bounds.max.x) / 2, bounds.min.y, (bounds.min.z + bounds.max.z) / 2);
    if (![pivot.x, pivot.y, pivot.z].every(Number.isFinite))
        throw new Error('Invalid model pivot');
    visual.scale.setScalar(scale);
    orientation.position.copy(pivot).negate();
    root.updateMatrixWorld(true);
    return { root, visual, model, scale, dimensions: measured.multiplyScalar(scale), correction };
}
/** Explicitly identified translation root only. Does not erase joint/hip position tracks. */
export function inPlaceLocomotion(clip, rootPositionTrack, modelScale = 1) {
    const source = clip.tracks.find(track => track.name === rootPositionTrack);
    if (!source || source.getValueSize() !== 3 || !rootPositionTrack.endsWith('.position')) {
        throw new Error('Identify the actual locomotion root position track before conversion');
    }
    if (!(clip.duration > 0) || !Number.isFinite(clip.duration) || !(modelScale > 0) || !Number.isFinite(modelScale)
        || source.values.length < 6 || source.values.length !== source.times.length * 3
        || !Array.from(source.values).every(Number.isFinite))
        throw new Error('Invalid locomotion clip');
    const result = clip.clone();
    const track = result.tracks.find(item => item.name === rootPositionTrack);
    const x = source.values[0], z = source.values[2];
    let distance = 0;
    for (let i = 0; i < track.values.length; i += 3) {
        if (i)
            distance += Math.hypot(source.values[i] - source.values[i - 3], source.values[i + 2] - source.values[i - 1]);
        track.values[i] = x;
        track.values[i + 2] = z;
    }
    // A zero result means this is already in-place; it is NOT a usable reference speed.
    return { clip: result, referenceSpeed: distance * modelScale / clip.duration };
}
