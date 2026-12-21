// 北向独立试装，不镜像南向、不补造披风下的隐藏面。
export const IRON_GUARD_NORTH_RIG = {
    version: 2,
    status: 'experimental',
    direction: 'north',
    canvasSize: 1536,
    texturePadding: 8,
    diagnosticReferenceLayer: 2,
    referenceCenterKind: 'visible-collar',
    // 本轮只把旋转支点移到分件可见关节处；整体位置由bind_frame决定，静止画面不变，也不补造隐藏面。
    groups: [
        { id: 'overlap-03-07', layers: [3, 7], bone: 'rightArmorGroup', reason: '疑似同源可见护甲保守同骨试装，不当独立腰胯或完整大腿' },
    ],
    bones: [
        { id: 'root', parent: null, x: 740, y: 1490 },
        { id: 'hips', parent: 'root', x: 740, y: 1090 },
        { id: 'torso', parent: 'hips', x: 710, y: 875 },
        // 领甲可见片中心；仅作领甲观察，不当作完整背甲。
        { id: 'collar', parent: 'torso', x: 669, y: 700 },
        // 披风挂点取肩线中点（披风候选上缘668,566附近），避免侧向偏移摆动。
        { id: 'cape', parent: 'torso', x: 668, y: 590 },
        // 头颈支点放在头盔下缘与领甲之间，不是颅中。
        { id: 'head', parent: 'torso', x: 742, y: 655 },
        { id: 'rightUpper', parent: 'torso', x: 860, y: 600 },
        { id: 'rightLower', parent: 'rightUpper', x: 952, y: 864 },
        // 持剑点取11号可见手套中心，剑绕手转。
        { id: 'sword', parent: 'rightLower', x: 985, y: 1101 },
        { id: 'leftUpper', parent: 'torso', x: 500, y: 505 },
        { id: 'leftLower', parent: 'leftUpper', x: 458, y: 735 },
        // 盾绕背面握把中心转；该手在本批分件中缺失，属素材缺口。
        { id: 'shield', parent: 'leftLower', x: 347, y: 824 },
        { id: 'rightArmorGroup', parent: 'torso', x: 863, y: 950 },
        { id: 'rightThigh', parent: 'hips', x: 835, y: 1120 },
        { id: 'leftThigh', parent: 'hips', x: 583, y: 1128 },
        { id: 'rightShin', parent: 'rightThigh', x: 843, y: 1210 },
        { id: 'leftShin', parent: 'leftThigh', x: 583, y: 1150 },
    ],
    sprites: [
        { layer: 3, bone: 'rightArmorGroup' },
        { layer: 7, bone: 'rightArmorGroup' },
        // 08有膝部隆起，改挂左大腿使膝甲随大腿；10只是护胫且无靴。
        { layer: 8, bone: 'leftThigh' },
        { layer: 9, bone: 'rightShin' },
        { layer: 10, bone: 'leftShin' },
        { layer: 2, bone: 'collar' },
        { layer: 5, bone: 'rightUpper' },
        { layer: 6, bone: 'leftUpper' },
        { layer: 11, bone: 'rightLower' },
        { layer: 12, bone: 'leftLower' },
        { layer: 13, bone: 'cape' },
        { layer: 4, bone: 'head' },
        { layer: 14, bone: 'shield' },
        { layer: 15, bone: 'sword' },
    ],
};

export const NORTH_SAMPLE_ACTIONS = {
    idle: { name: '北向待机试装', duration: 2.4, loop: true },
    walk: { name: '北向行走试装', duration: 0.8, loop: true },
    // 背向挥剑以右肩带动、肘部接力；摆幅小于南向，不拉大已存在的肘缝。
    attack: { name: '北向挥剑试装', duration: 0.9, loop: false, windupRatio: 0.44, strikeEndRatio: 0.58, windupAngle: -0.46, followThroughAngle: 0.34, impactHoldRatio: 0.05 },
    // 盾击与突进沿用南向的阶段划分，但按背向几何重算摆幅与位移方向。
    shield: { name: '北向盾击试装', duration: 0.65, loop: false, gatherEndRatio: 0.32, windupRatio: 0.55, strikeEndRatio: 0.75, holdRatio: 0.05 },
    dash: { name: '北向突进试装', duration: 0.48, loop: false, windupRatio: 0.24, strikeEndRatio: 0.46, anticipation: -0.22, holdRatio: 0.06 },
    hurt: { name: '北向受击试装', duration: 0.46, loop: false, windupRatio: 0.12, strikeEndRatio: 0.26 },
    down: { name: '北向倒地试装', duration: 0.72, loop: false, windupRatio: 0.1, strikeEndRatio: 0.8 },
    rise: { name: '北向起身试装', duration: 0.95, loop: false, windupRatio: 0.1, strikeEndRatio: 0.85 },
};

// 仅产生姿态偏移；所有小样均不结算伤害、不触发技能或复活事件。
export function sampleNorthPose(action, elapsed) {
    const clip = NORTH_SAMPLE_ACTIONS[action];
    if (!clip) return {};
    const p = clip.loop ? (elapsed % clip.duration) / clip.duration : Math.min(1, elapsed / clip.duration);
    const wave = Math.sin(p * Math.PI * 2);
    if (action === 'idle') return {
        torso: { y: -2 * (wave + 1) / 2, angle: wave * 0.004 },
        head: { angle: -wave * 0.004 },
        cape: { angle: wave * 0.012 },
        leftLower: { angle: wave * 0.008 },
        rightLower: { angle: -wave * 0.006 },
    };
    // 摆幅小于旧值：右大腿没有独立可见甲片，腰胯两片必须同骨同向，只做轻微跟随。
    if (action === 'walk') return {
        hips: { y: -3 * Math.abs(wave), angle: wave * 0.005 },
        torso: { angle: -wave * 0.006 },
        rightThigh: { angle: wave * 0.04 },
        leftThigh: { angle: -wave * 0.04 },
        rightShin: { angle: Math.max(0, -wave) * 0.03 },
        leftShin: { angle: Math.max(0, wave) * 0.03 },
        rightUpper: { angle: -wave * 0.03 },
        leftUpper: { angle: wave * 0.026 },
        rightLower: { angle: -wave * 0.008 },
        rightArmorGroup: { angle: wave * 0.01 },
        cape: { angle: -wave * 0.014 },
    };
    if (action === 'attack') {
        // 先抬肩向外蓄力，再快速下落；落点短停后收势，总时长不变。
        let swing, weight;
        if (p < clip.windupRatio) {
            swing = mix(0, clip.windupAngle, ease(p / clip.windupRatio));
            weight = 0;
        } else if (p < clip.strikeEndRatio) {
            const release = (p - clip.windupRatio) / (clip.strikeEndRatio - clip.windupRatio);
            swing = mix(clip.windupAngle, clip.followThroughAngle, 1 - Math.pow(1 - release, 3));
            weight = ease(release);
        } else {
            const recovery = Math.max(0, (p - clip.strikeEndRatio - clip.impactHoldRatio) / (1 - clip.strikeEndRatio - clip.impactHoldRatio));
            swing = mix(clip.followThroughAngle, 0, ease(recovery));
            weight = 1 - ease(recovery);
        }
        return {
            torso: { x: -7 * weight, y: 4 * weight, angle: swing * 0.12 },
            head: { angle: -swing * 0.03 },
            rightUpper: { angle: swing * 0.72 },
            rightLower: { angle: swing * 0.62 },
            sword: { angle: swing * 0.5 },
            leftUpper: { angle: -swing * 0.1 },
            leftLower: { angle: swing * 0.08 },
            shield: { angle: -swing * 0.12 },
            rightArmorGroup: { angle: swing * 0.03 },
            cape: { angle: -swing * 0.16 },
        };
    }
    if (action === 'shield') {
        // 背向：先折肘把盾竖起蓄力，再向左外侧顶出；盾始终跟随左前臂，不拉过躯干中线。
        const guard = {
            root: { y: 2 },
            torso: { y: 3, angle: 0.03 },
            head: { angle: -0.03 },
            // 折肘把盾收到身前（实测盾心落到躯干与披风范围内）；盾改到最底层绘制，从背面看被身体挡住。
            leftUpper: { angle: -0.58 },
            leftLower: { angle: -0.6 },
            shield: { angle: -0.35 },
            rightUpper: { angle: 0.08 },
            cape: { angle: -0.04 },
        };
        const outward = {
            root: { y: 8 },
            torso: { x: 8, y: 4, angle: -0.05 },
            head: { angle: 0.04 },
            leftUpper: { angle: 0.52 },
            leftLower: { angle: 0.06 },
            shield: { angle: 0.42 },
            rightUpper: { angle: 0.12 },
            rightLower: { angle: 0.06 },
            rightArmorGroup: { angle: 0.02 },
            cape: { angle: 0.1 },
        };
        if (p < clip.gatherEndRatio) return blendPose({}, guard, ease(p / clip.gatherEndRatio));
        if (p < clip.windupRatio) return guard;
        if (p < clip.strikeEndRatio) {
            const release = (p - clip.windupRatio) / (clip.strikeEndRatio - clip.windupRatio);
            return blendPose(guard, outward, ease(release));
        }
        const recovery = Math.max(0, (p - clip.strikeEndRatio - clip.holdRatio) / (1 - clip.strikeEndRatio - clip.holdRatio));
        return blendPose(outward, {}, ease(recovery));
    }
    if (action === 'dash') {
        // 背向突进：脚不离地，用下沉蓄力、分腿推进和披风后拖表现冲势。
        const push = thrustPulse(p, clip);
        const charge = Math.max(0, -push) / Math.abs(clip.anticipation);
        const burst = Math.max(0, push);
        return {
            root: { y: 14 * burst },
            hips: { y: 16 * burst, angle: 0.02 * burst },
            torso: { y: 5 * charge + 3 * burst, angle: 0.05 * charge - 0.03 * burst },
            head: { angle: -0.02 * charge + 0.03 * burst },
            rightThigh: { angle: -0.18 * charge + 0.3 * burst },
            leftThigh: { angle: 0.18 * charge - 0.3 * burst },
            rightShin: { angle: 0.08 * charge - 0.14 * burst },
            leftShin: { angle: 0.08 * charge + 0.2 * burst },
            rightUpper: { angle: -0.06 * charge + 0.18 * burst },
            rightLower: { angle: 0.08 * charge + 0.12 * burst },
            leftUpper: { angle: 0.06 * charge - 0.2 * burst },
            leftLower: { angle: -0.08 * charge + 0.08 * burst },
            rightArmorGroup: { angle: 0.02 * burst },
            cape: { angle: 0.32 * burst },
        };
    }
    if (action === 'hurt') {
        const recoil = p < clip.strikeEndRatio ? 1 - Math.pow(1 - p / clip.strikeEndRatio, 3) : 1 - ease((p - clip.strikeEndRatio) / (1 - clip.strikeEndRatio));
        return {
            root: { y: -5 * recoil },
            torso: { y: -3 * recoil, angle: 0.1 * recoil },
            head: { angle: -0.06 * recoil },
            rightUpper: { angle: -0.1 * recoil },
            rightLower: { angle: 0.12 * recoil },
            sword: { angle: 0.08 * recoil },
            leftUpper: { angle: 0.08 * recoil },
            leftLower: { angle: -0.1 * recoil },
            cape: { angle: -0.1 * recoil },
        };
    }
    if (action === 'down') return fallenPose(ease(Math.min(1, p / clip.strikeEndRatio)));
    return fallenPose(1 - ease(p));
}

function mix(a, b, t) { return a + (b - a) * t; }
function ease(t) { return t * t * (3 - 2 * t); }

// 两个关键姿态之间的逐骨插值，避免部分骨骼缺值时突变。
function blendPose(from, to, amount) {
    const result = {};
    new Set(Object.keys(from).concat(Object.keys(to))).forEach(id => {
        result[id] = {};
        ['x', 'y', 'angle'].forEach(key => {
            result[id][key] = mix((from[id] && from[id][key]) || 0, (to[id] && to[id][key]) || 0, amount);
        });
    });
    return result;
}

// 突进冲量：先向后蓄，再一次推满，尾部保持后回位。
function thrustPulse(p, clip) {
    const anticipation = clip.anticipation === undefined ? -0.16 : clip.anticipation;
    if (p < clip.windupRatio) return anticipation * ease(p / clip.windupRatio);
    if (p < clip.strikeEndRatio) {
        const t = (p - clip.windupRatio) / (clip.strikeEndRatio - clip.windupRatio);
        return mix(anticipation, 1, 1 - Math.pow(1 - t, 3));
    }
    const hold = clip.holdRatio || 0;
    const recovery = Math.max(0, (p - clip.strikeEndRatio - hold) / (1 - clip.strikeEndRatio - hold));
    return 1 - ease(recovery);
}

// 倒地只在检视画幅内调整展示位置；不写游戏坐标，也不改复活规则。绕足底轴心旋转后整体平移到画幅中部，实测分件外框保持在 56—1480 内。
function fallenPose(amount) {
    return {
        root: { x: 60 * amount, y: 875 * amount, angle: 1.2 * amount },
        head: { angle: 0.03 * amount },
        rightUpper: { angle: -0.14 * amount },
        rightLower: { angle: 0.18 * amount },
        sword: { angle: 0.08 * amount },
        leftUpper: { angle: 0.06 * amount },
        leftLower: { angle: -0.1 * amount },
        cape: { angle: -0.06 * amount },
        rightThigh: { angle: 0.05 * amount },
        leftThigh: { angle: -0.05 * amount },
    };
}

export function sampleNorthPhase(action, elapsed, completed) {
    const clip = NORTH_SAMPLE_ACTIONS[action];
    if (!clip) return 'static';
    if (completed) return 'complete';
    if (clip.loop) return 'loop';
    const p = elapsed / clip.duration;
    if (action === 'shield' && p >= clip.gatherEndRatio && p < clip.windupRatio) return 'guard';
    return p < clip.windupRatio ? 'anticipation' : p < clip.strikeEndRatio ? 'strike' : 'recovery';
}

export const NORTH_MOTION = {
    actions: NORTH_SAMPLE_ACTIONS,
    samplePose: sampleNorthPose,
    phase: sampleNorthPhase,
    // 盾击时盾在身前蓄力，从背面看应被躯干遮挡，因此把盾牌改到最底层绘制。
    drawBehind: action => action === 'shield' ? [14] : [],
};
