// 南向试验绑定：轴心来自当前静态回贴的人工校准起点，未作为正式角色发布。
// 坐标单位为1536母画幅像素；不是Scene Document，也不改变世界位置/碰撞/伤害。
export const IRON_GUARD_SOUTH_RIG = {
    version: 1,
    status: 'experimental',
    direction: 'south',
    canvasSize: 1536,
    texturePadding: 8,
    swordMaskStartRatio: 1100 / 1303,
    bones: [
        { id: 'root', parent: null, x: 790, y: 1500 },
        { id: 'hips', parent: 'root', x: 790, y: 1030 },
        { id: 'torso', parent: 'hips', x: 795, y: 970 },
        { id: 'cape', parent: 'torso', x: 780, y: 720 },
        { id: 'head', parent: 'torso', x: 800, y: 710 },
        { id: 'rightUpper', parent: 'torso', x: 618, y: 700 },
        { id: 'rightLower', parent: 'rightUpper', x: 560, y: 790 },
        { id: 'sword', parent: 'rightLower', x: 500, y: 845 },
        { id: 'leftUpper', parent: 'torso', x: 980, y: 720 },
        { id: 'leftLower', parent: 'leftUpper', x: 1045, y: 880 },
        { id: 'shield', parent: 'leftLower', x: 1090, y: 930 },
        // 两个原标大腿仍是待核候选；只做小幅关节试验，不宣称隐藏面已补齐。
        { id: 'rightThigh', parent: 'hips', x: 680, y: 1040 },
        { id: 'rightShin', parent: 'rightThigh', x: 665, y: 1110 },
        { id: 'leftThigh', parent: 'hips', x: 880, y: 1040 },
        { id: 'leftShin', parent: 'leftThigh', x: 900, y: 1160 },
    ],
    sprites: [
        { layer: 1, bone: 'cape' },
        { layer: 4, bone: 'rightThigh' },
        { layer: 5, bone: 'leftThigh' },
        { layer: 10, bone: 'rightShin' },
        { layer: 11, bone: 'leftShin' },
        { layer: 2, bone: 'hips' },
        { layer: 3, bone: 'torso' },
        { layer: 6, bone: 'rightUpper' },
        { layer: 7, bone: 'leftUpper' },
        { layer: 8, bone: 'rightLower' },
        { layer: 9, bone: 'leftLower' },
        { layer: 12, bone: 'head' },
        { layer: 13, bone: 'sword' },
        { layer: 14, bone: 'shield' },
    ],
};

export const SAMPLE_ACTIONS = {
    idle: { name: '待机小样', duration: 2.4, loop: true },
    walk: { name: '原地行走小样', duration: 0.8, loop: true },
    attack: { name: '单次挥剑小样', duration: 0.9, loop: false, windupRatio: 0.44, strikeEndRatio: 0.56, windupAngle: 0.58, followThroughAngle: -0.86, impactHoldRatio: 0.045 },
    shield: { name: '盾击小样', duration: 0.65, loop: false, gatherEndRatio: 0.32, windupRatio: 0.55, strikeEndRatio: 0.75, holdRatio: 0.05 },
    dash: { name: '突进小样', duration: 0.48, loop: false, windupRatio: 0.24, strikeEndRatio: 0.46, anticipation: -0.22, holdRatio: 0.06 },
    hurt: { name: '受击小样', duration: 0.46, loop: false, windupRatio: 0.1, strikeEndRatio: 0.23 },
    down: { name: '倒地小样', duration: 0.72, loop: false, windupRatio: 0.1, strikeEndRatio: 0.8 },
    rise: { name: '起身小样', duration: 0.95, loop: false, windupRatio: 0.1, strikeEndRatio: 0.85 },
};

function mix(a, b, t) { return a + (b - a) * t; }
function ease(t) { return t * t * (3 - 2 * t); }

export function sampleActionPhase(action, elapsed, completed) {
    const clip = SAMPLE_ACTIONS[action];
    if (!clip) return 'static';
    if (completed) return 'complete';
    if (clip.loop) return 'loop';
    const p = elapsed / clip.duration;
    if (action === 'shield' && p >= clip.gatherEndRatio && p < clip.windupRatio) return 'guard';
    return p < clip.windupRatio ? 'anticipation' : p < clip.strikeEndRatio ? 'strike' : 'recovery';
}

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

function fallenPose(amount) {
    // 只在检视画幅内调整展示位置；不改变游戏坐标或复活规则。
    return {
        root: { x: -680 * amount, y: -310 * amount, angle: 1.24 * amount },
        head: { angle: 0.035 * amount },
        rightUpper: { angle: -0.16 * amount },
        rightLower: { angle: 0.22 * amount },
        sword: { angle: 0.1 * amount },
        leftUpper: { angle: 0.06 * amount },
        leftLower: { angle: -0.12 * amount },
        cape: { angle: -0.08 * amount },
    };
}

// 仅产生姿态偏移；所有小样均不结算伤害、不触发技能或复活事件。
export function sampleSouthPose(action, elapsed) {
    const clip = SAMPLE_ACTIONS[action];
    if (!clip) return {};
    const p = clip.loop ? (elapsed % clip.duration) / clip.duration : Math.min(1, elapsed / clip.duration);
    const cycle = Math.sin(p * Math.PI * 2);
    if (action === 'idle') return {
        torso: { y: -4 * (cycle + 1) / 2, angle: cycle * 0.008 },
        head: { angle: -cycle * 0.006 },
        cape: { angle: cycle * 0.018 },
        leftLower: { angle: cycle * 0.012 },
    };
    if (action === 'walk') return {
        hips: { y: -5 * Math.abs(cycle), angle: cycle * 0.01 },
        torso: { angle: -cycle * 0.018 },
        rightThigh: { angle: cycle * 0.09 },
        leftThigh: { angle: -cycle * 0.09 },
        rightShin: { angle: Math.max(0, -cycle) * 0.075 },
        leftShin: { angle: Math.max(0, cycle) * 0.075 },
        rightUpper: { angle: -cycle * 0.065 },
        leftUpper: { angle: cycle * 0.055 },
        cape: { angle: -cycle * 0.035 },
    };
    if (action === 'shield') {
        // 折肘把盾牌主体收至胸前；装备始终跟随前臂，不独立平移盾牌。
        const guard = {
            root: { y: 3 },
            torso: { x: -3, y: 4, angle: 0.04 },
            head: { angle: -0.035 },
            leftUpper: { angle: 2.2 },
            leftLower: { angle: -1.25 },
            shield: { angle: -0.55 },
            rightUpper: { angle: 0.08 },
            cape: { angle: -0.04 },
        };
        const outward = {
            root: { y: 14 },
            torso: { x: 18, y: 6, angle: -0.08 },
            head: { angle: 0.06 },
            leftUpper: { angle: -0.8 },
            leftLower: { angle: -0.25 },
            shield: { angle: 0.65 },
            rightUpper: { angle: 0.14 },
            cape: { angle: 0.12 },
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
        const push = thrustPulse(p, clip);
        const charge = Math.max(0, -push) / Math.abs(clip.anticipation);
        const burst = Math.max(0, push);
        return {
            root: { y: 160 * burst },
            torso: { y: 22 * charge + 8 * burst, angle: 0.08 * charge - 0.24 * burst },
            head: { angle: -0.02 * charge + 0.06 * burst },
            rightThigh: { angle: 0.08 * charge + 0.3 * burst },
            leftThigh: { angle: -0.08 * charge - 0.3 * burst },
            rightShin: { angle: 0.12 * charge + 0.24 * burst },
            leftShin: { angle: 0.12 * charge - 0.12 * burst },
            rightUpper: { angle: -0.08 * charge + 0.22 * burst },
            rightLower: { angle: 0.12 * charge + 0.16 * burst },
            leftUpper: { angle: 0.1 * charge - 0.28 * burst },
            leftLower: { angle: -0.12 * charge + 0.12 * burst },
            cape: { angle: 0.34 * burst },
        };
    }
    if (action === 'hurt') {
        const recoil = p < clip.strikeEndRatio ? 1 - Math.pow(1 - p / clip.strikeEndRatio, 3) : 1 - ease((p - clip.strikeEndRatio) / (1 - clip.strikeEndRatio));
        return {
            root: { x: 18 * recoil, y: -6 * recoil },
            torso: { angle: 0.13 * recoil },
            head: { angle: -0.08 * recoil },
            rightUpper: { angle: -0.12 * recoil },
            rightLower: { angle: 0.16 * recoil },
            sword: { angle: 0.1 * recoil },
            leftLower: { angle: -0.14 * recoil },
            cape: { angle: -0.12 * recoil },
        };
    }
    if (action === 'down') return fallenPose(ease(Math.min(1, p / clip.strikeEndRatio)));
    if (action === 'rise') return fallenPose(1 - ease(p));
    let swing, weight;
    if (p < clip.windupRatio) {
        swing = mix(0, clip.windupAngle, ease(p / clip.windupRatio));
        weight = 0;
    } else if (p < clip.strikeEndRatio) {
        const release = (p - clip.windupRatio) / (clip.strikeEndRatio - clip.windupRatio);
        // 蓄满后快速释放，而非等速摆臂；到落点再减速。
        swing = mix(clip.windupAngle, clip.followThroughAngle, 1 - Math.pow(1 - release, 3));
        weight = ease(release);
    } else {
        // 落点短暂停顿后再收剑；总时长不变，也不影响GameApp时间。
        const recovery = Math.max(0, (p - clip.strikeEndRatio - clip.impactHoldRatio) / (1 - clip.strikeEndRatio - clip.impactHoldRatio));
        swing = mix(clip.followThroughAngle, 0, ease(recovery));
        weight = 1 - ease(recovery);
    }
    return {
        torso: { x: -12 * weight, y: 5 * weight, angle: swing * 0.14 },
        head: { angle: -swing * 0.035 },
        rightUpper: { angle: swing * 0.56 },
        rightLower: { angle: swing * 0.68 },
        sword: { angle: swing * 0.12 },
        leftUpper: { angle: -weight * 0.06 },
        leftLower: { angle: -swing * 0.14 },
        cape: { angle: -swing * 0.14 },
    };
}
