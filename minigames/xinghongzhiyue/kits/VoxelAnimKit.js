/**
 * Procedural joint clip library for voxel chibi units.
 * animClass: biped_melee | biped_caster | quadruped | softbody | mounted_melee | mounted_caster
 * clips: idle, walk, attack1..3, crit, cast
 * 骑乘：移动用坐骑四足，攻击/施法用骑手上半身。
 */

const PRI = { idle: 0, walk: 1, attack1: 3, attack2: 3, attack3: 3, crit: 4, cast: 4 };

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
function easeInOut(t) {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

/** Anticipation → strike → follow-through (mirrors HumanoidRigController idea). */
export function sampleActionCurve(t01, windupEnd = 0.28, strikeEnd = 0.46) {
  const t = clamp01(t01);
  if (t <= windupEnd) {
    const u = t / windupEnd;
    const ease = 1 - Math.pow(1 - u, 2.2);
    return { phase: 'anticipation', swing: -0.22 * ease, lunge: -0.15 * ease };
  }
  if (t <= strikeEnd) {
    const u = (t - windupEnd) / (strikeEnd - windupEnd);
    const whip = u * u * (3 - 2 * u);
    const snap = Math.pow(whip, 0.75);
    return { phase: 'strike', swing: -0.22 + 1.22 * snap, lunge: Math.sin(u * Math.PI) };
  }
  const u = (t - strikeEnd) / (1 - strikeEnd);
  const settle = 1 - Math.pow(1 - u, 2.4);
  return { phase: 'follow', swing: 1 - settle * 0.85, lunge: (1 - settle) * 0.25 };
}

export function pickBasicAttack(seed = 0) {
  const n = Math.abs(seed | 0) % 3;
  return n === 0 ? 'attack1' : n === 1 ? 'attack2' : 'attack3';
}

export function shouldCrit(seed = 0) {
  return (Math.abs(seed | 0) % 7) === 0;
}

function restPose() {
  return {
    hips: { rx: 0, ry: 0, rz: 0, y: 0 },
    spine: { rx: 0, ry: 0, rz: 0 },
    head: { rx: 0, ry: 0, rz: 0 },
    armL: { rx: 0, ry: 0, rz: 0 },
    armR: { rx: 0, ry: 0, rz: 0 },
    legL: { rx: 0, ry: 0, rz: 0 },
    legR: { rx: 0, ry: 0, rz: 0 },
    legFL: { rx: 0, ry: 0, rz: 0 },
    legFR: { rx: 0, ry: 0, rz: 0 },
    legBL: { rx: 0, ry: 0, rz: 0 },
    legBR: { rx: 0, ry: 0, rz: 0 },
    core: { sx: 1, sy: 1, sz: 1, y: 0 },
    jiggle: { rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 },
    mount: { rx: 0, ry: 0, rz: 0 },
    mountHead: { rx: 0, ry: 0, rz: 0 },
    rider: { rx: 0, ry: 0, rz: 0, y: 0 },
  };
}

/** 近战双足待机：呼吸/重心，腿几乎锁死，避免被看成原地踏步 */
function sampleBipedMeleeIdle(t) {
  const pose = restPose();
  const w = t * Math.PI * 2 * 0.45;
  const shift = Math.sin(w) * 0.03;
  pose.hips.y = Math.sin(w * 2) * 0.02;
  pose.hips.rz = shift;
  pose.spine.rx = Math.sin(w) * 0.045;
  pose.spine.rz = -shift * 0.5;
  pose.head.rx = Math.sin(w * 0.9) * 0.05;
  pose.head.ry = Math.sin(w * 0.4) * 0.08;
  pose.armL.rx = -0.1 + Math.sin(w) * 0.04;
  pose.armR.rx = -0.16 + Math.sin(w + 1.2) * 0.035;
  pose.armR.rz = 0.06;
  pose.legL.rx = 0.02;
  pose.legR.rx = 0.02;
  return pose;
}

/** 施法双足待机：双手微抬、肩背轻晃，像蓄魔力 */
function sampleBipedCasterIdle(t) {
  const pose = restPose();
  const w = t * Math.PI * 2 * 0.5;
  pose.hips.y = Math.sin(w * 2) * 0.022;
  pose.spine.rx = -0.08 + Math.sin(w) * 0.05;
  pose.head.rx = 0.06 + Math.sin(w * 1.1) * 0.05;
  pose.head.ry = Math.sin(w * 0.4) * 0.12;
  pose.armL.rx = -0.55 + Math.sin(w) * 0.1;
  pose.armR.rx = -0.65 + Math.sin(w + 0.8) * 0.12;
  pose.armL.rz = -0.25 + Math.sin(w * 1.3) * 0.08;
  pose.armR.rz = 0.28 + Math.sin(w * 1.3 + 1) * 0.08;
  pose.legL.rx = 0.05;
  pose.legR.rx = 0.05;
  return pose;
}

function sampleBipedLocomotion(clip, t, speed = 1, animClass = 'biped_melee') {
  if (clip === 'idle') {
    return animClass === 'biped_caster' ? sampleBipedCasterIdle(t) : sampleBipedMeleeIdle(t);
  }
  const pose = restPose();
  const w = t * Math.PI * 2 * 2.1 * speed;
  // walk：加大摆臂迈腿，俯视角也能看清
  const leg = Math.sin(w) * 0.95;
  const arm = Math.sin(w) * 0.75;
  pose.legL.rx = leg;
  pose.legR.rx = -leg;
  pose.armL.rx = -arm;
  pose.armR.rx = arm;
  pose.spine.rx = Math.sin(w * 2) * 0.08;
  pose.spine.rz = Math.sin(w) * 0.06;
  pose.hips.y = Math.abs(Math.sin(w)) * 0.06;
  pose.head.ry = Math.sin(w) * 0.12;
  return pose;
}

function sampleBipedMeleeAction(clip, t01) {
  const pose = restPose();
  const c = sampleActionCurve(t01, clip === 'crit' ? 0.34 : 0.26, clip === 'crit' ? 0.52 : 0.44);
  const amp = clip === 'crit' ? 1.45 : clip === 'attack2' ? 1.1 : clip === 'attack3' ? 0.95 : 1;
  if (clip === 'cast') {
    const u = easeInOut(t01);
    pose.armR.rx = -1.2 * u;
    pose.armL.rx = -0.6 * u;
    pose.spine.rx = -0.15 * u;
    pose.head.rx = 0.1 * u;
    pose.hips.y = 0.03 * Math.sin(t01 * Math.PI);
    return pose;
  }
  if (clip === 'attack2') {
    // overhead smash
    pose.armR.rx = lerp(-1.4, 0.9, clamp01((c.swing + 0.22) / 1.22)) * amp;
    pose.spine.rx = c.lunge * 0.35 * amp;
    pose.hips.y = c.lunge * 0.06;
  } else if (clip === 'attack3') {
    // thrust
    pose.armR.rx = -0.2 + c.swing * 0.35 * amp;
    pose.armR.rz = c.lunge * 0.15;
    pose.spine.rz = c.lunge * 0.08;
    pose.hips.y = c.lunge * 0.04;
  } else {
    // slash / crit slash
    pose.armR.rx = -0.4 + c.swing * 1.1 * amp;
    pose.armR.ry = c.swing * 0.55 * amp;
    pose.spine.ry = c.swing * 0.35 * amp;
    pose.spine.rx = c.lunge * 0.2;
    pose.armL.rx = -c.lunge * 0.25;
    pose.hips.y = c.lunge * 0.05;
    pose.head.ry = -c.swing * 0.15;
  }
  return pose;
}

function sampleBipedCasterAction(clip, t01) {
  const pose = restPose();
  if (clip === 'cast' || clip === 'crit') {
    const u = easeInOut(t01 < 0.7 ? t01 / 0.7 : 1 - (t01 - 0.7) / 0.3);
    pose.armL.rx = -1.35 * u;
    pose.armR.rx = -1.35 * u;
    pose.armL.rz = 0.35 * u;
    pose.armR.rz = -0.35 * u;
    pose.spine.rx = -0.25 * u;
    pose.head.rx = -0.15 * u;
    pose.hips.y = 0.05 * u;
    return pose;
  }
  // staff poke / swipe as "attacks"
  const c = sampleActionCurve(t01);
  pose.armR.rx = -0.8 + c.swing * 0.9;
  pose.armL.rx = -0.3 * c.lunge;
  pose.spine.rx = c.lunge * 0.15;
  pose.head.ry = c.swing * 0.1;
  return pose;
}

function sampleQuadLocomotion(clip, t, speed = 1) {
  const pose = restPose();
  if (clip === 'idle') {
    const w = t * Math.PI * 2 * 0.65;
    // 四足待机：喘息、抬头嗅探，腿几乎不动
    pose.spine.rx = Math.sin(w) * 0.07;
    pose.head.rx = -0.08 + Math.sin(w * 1.2) * 0.14;
    pose.head.ry = Math.sin(w * 0.5) * 0.18;
    pose.hips.y = Math.sin(w * 2) * 0.02;
    pose.legFL.rx = 0.06 + Math.sin(w) * 0.03;
    pose.legFR.rx = 0.06 - Math.sin(w) * 0.03;
    pose.legBL.rx = 0.04;
    pose.legBR.rx = 0.04;
    return pose;
  }
  const w = t * Math.PI * 2 * 2.2 * speed;
  const a = Math.sin(w) * 0.85;
  pose.legFL.rx = a;
  pose.legBR.rx = a;
  pose.legFR.rx = -a;
  pose.legBL.rx = -a;
  pose.spine.rx = Math.sin(w * 2) * 0.08;
  pose.head.ry = Math.sin(w) * 0.14;
  pose.hips.y = Math.abs(Math.sin(w)) * 0.05;
  return pose;
}

function sampleQuadAction(clip, t01) {
  const pose = restPose();
  const c = sampleActionCurve(t01, clip === 'crit' ? 0.32 : 0.24, clip === 'crit' ? 0.5 : 0.42);
  const amp = clip === 'crit' ? 1.4 : 1;
  if (clip === 'cast') {
    const u = easeInOut(t01);
    pose.spine.rx = -0.4 * u;
    pose.head.rx = -0.35 * u;
    pose.hips.y = 0.08 * u;
    return pose;
  }
  if (clip === 'attack2') {
    // body slam
    pose.spine.rx = c.lunge * 0.7 * amp;
    pose.hips.y = c.lunge * 0.12 * amp;
    pose.head.rx = c.swing * 0.3;
  } else if (clip === 'attack3') {
    // rear kick-ish
    pose.legBL.rx = c.swing * 1.1 * amp;
    pose.legBR.rx = c.swing * 1.1 * amp;
    pose.spine.rx = -c.lunge * 0.25;
  } else {
    // lunge bite
    pose.spine.rx = c.lunge * 0.55 * amp;
    pose.head.rx = c.swing * 0.5 * amp;
    pose.legFL.rx = -c.lunge * 0.4;
    pose.legFR.rx = -c.lunge * 0.4;
    pose.hips.y = c.lunge * 0.08;
  }
  return pose;
}

/** 骑乘移动：四足步态 + 骑手轻晃；不摆骑手大臂（留给攻击） */
function sampleMountedLocomotion(clip, t, speed = 1, caster = false) {
  const pose = restPose();
  if (clip === 'idle') {
    const w = t * Math.PI * 2 * 0.55;
    // 坐骑静立喘息，骑手随呼吸轻晃（施法骑手双手略抬）
    pose.mount.rx = Math.sin(w) * 0.05;
    pose.mountHead.rx = -0.05 + Math.sin(w * 1.15) * 0.12;
    pose.mountHead.ry = Math.sin(w * 0.4) * 0.1;
    pose.hips.y = Math.sin(w * 2) * 0.018;
    pose.spine.rx = Math.sin(w) * 0.04;
    pose.head.ry = Math.sin(w * 0.5) * 0.08;
    pose.rider.y = Math.sin(w * 2) * 0.012;
    pose.legFL.rx = 0.05 + Math.sin(w) * 0.025;
    pose.legFR.rx = 0.05 - Math.sin(w) * 0.025;
    pose.legBL.rx = 0.04;
    pose.legBR.rx = 0.04;
    pose.legL.rx = 0.85;
    pose.legR.rx = 0.85;
    if (caster) {
      pose.armL.rx = -0.45 + Math.sin(w) * 0.08;
      pose.armR.rx = -0.55 + Math.sin(w + 0.7) * 0.1;
      pose.armL.rz = -0.2;
      pose.armR.rz = 0.22;
    } else {
      pose.armL.rx = -0.1 + Math.sin(w) * 0.05;
      pose.armR.rx = -0.2 + Math.sin(w + 1) * 0.04;
    }
    return pose;
  }
  const w = t * Math.PI * 2 * 2.15 * speed;
  const a = Math.sin(w) * 0.9;
  pose.legFL.rx = a;
  pose.legBR.rx = a;
  pose.legFR.rx = -a;
  pose.legBL.rx = -a;
  pose.mount.rx = Math.sin(w * 2) * 0.09;
  pose.mountHead.ry = Math.sin(w) * 0.12;
  pose.hips.y = Math.abs(Math.sin(w)) * 0.055;
  pose.rider.y = Math.abs(Math.sin(w)) * 0.03;
  pose.spine.rx = Math.sin(w * 2) * 0.05;
  pose.armL.rx = -0.15 + Math.sin(w) * 0.1;
  pose.armR.rx = -0.15 - Math.sin(w) * 0.1;
  pose.legL.rx = 0.85;
  pose.legR.rx = 0.85;
  return pose;
}

function sampleMountedMeleeAction(clip, t01) {
  const pose = sampleBipedMeleeAction(clip, t01);
  // 坐骑轻冲，骑手主挥
  const c = sampleActionCurve(t01, clip === 'crit' ? 0.34 : 0.26, clip === 'crit' ? 0.52 : 0.44);
  pose.mount.rx = c.lunge * 0.25;
  pose.mountHead.rx = c.lunge * 0.15;
  pose.legL.rx = 0.85;
  pose.legR.rx = 0.85;
  pose.rider.y = c.lunge * 0.04;
  return pose;
}

function sampleMountedCasterAction(clip, t01) {
  const pose = sampleBipedCasterAction(clip, t01);
  const u = easeInOut(t01);
  pose.mount.rx = -0.08 * u;
  pose.mountHead.rx = -0.12 * u;
  pose.legL.rx = 0.85;
  pose.legR.rx = 0.85;
  pose.rider.y = 0.03 * u;
  return pose;
}

function sampleSoftLocomotion(clip, t, speed = 1) {
  const pose = restPose();
  if (clip === 'idle') {
    const w = t * Math.PI * 2 * 0.7;
    // 软体待机：慢呼吸膨胀 + 轻微左右晃，无弹跳迈步
    const b = 1 + Math.sin(w) * 0.1;
    pose.core.sx = 1 / Math.sqrt(b);
    pose.core.sy = b;
    pose.core.sz = 1 / Math.sqrt(b);
    pose.jiggle.ry = Math.sin(w * 0.6) * 0.14;
    pose.jiggle.rz = Math.sin(w * 0.45) * 0.08;
    pose.hips.y = Math.sin(w) * 0.025;
    return pose;
  }
  const w = t * Math.PI * 2 * 1.4 * speed;
  // bounce walk
  const hop = Math.abs(Math.sin(w));
  pose.hips.y = hop * 0.14;
  pose.core.sy = 1 + hop * 0.25;
  pose.core.sx = 1 - hop * 0.12;
  pose.core.sz = 1 - hop * 0.12;
  pose.jiggle.rx = Math.sin(w) * 0.15;
  return pose;
}

function sampleSoftAction(clip, t01) {
  const pose = restPose();
  const c = sampleActionCurve(t01, 0.3, 0.5);
  if (clip === 'cast' || clip === 'crit') {
    const u = easeInOut(t01 < 0.55 ? t01 / 0.55 : 1);
    const inflate = 1 + u * (clip === 'crit' ? 0.55 : 0.4);
    pose.core.sx = inflate;
    pose.core.sy = inflate;
    pose.core.sz = inflate;
    pose.jiggle.ry = Math.sin(t01 * Math.PI * 4) * 0.2 * u;
    pose.hips.y = 0.1 * u;
    if (t01 > 0.55) {
      const release = easeInOut((t01 - 0.55) / 0.45);
      pose.core.sy = lerp(inflate, 0.75, release);
      pose.core.sx = lerp(inflate, 1.25, release);
      pose.core.sz = lerp(inflate, 1.25, release);
    }
    return pose;
  }
  // slap / stretch attacks
  pose.core.sx = 1 + c.swing * 0.45;
  pose.core.sy = 1 - c.swing * 0.2;
  pose.core.sz = 1 + c.lunge * 0.2;
  pose.jiggle.rx = c.swing * 0.4;
  pose.hips.y = c.lunge * 0.1;
  return pose;
}

function samplePose(animClass, clip, t, duration, speed) {
  const loop = clip === 'idle' || clip === 'walk';
  const mounted = animClass === 'mounted_melee' || animClass === 'mounted_caster';
  if (loop) {
    if (mounted) return sampleMountedLocomotion(clip, t, speed, animClass === 'mounted_caster');
    if (animClass === 'quadruped') return sampleQuadLocomotion(clip, t, speed);
    if (animClass === 'softbody') return sampleSoftLocomotion(clip, t, speed);
    return sampleBipedLocomotion(clip, t, speed, animClass);
  }
  const t01 = duration > 0 ? clamp01(t / duration) : 1;
  if (animClass === 'mounted_melee') return sampleMountedMeleeAction(clip, t01);
  if (animClass === 'mounted_caster') return sampleMountedCasterAction(clip, t01);
  if (animClass === 'quadruped') return sampleQuadAction(clip, t01);
  if (animClass === 'softbody') return sampleSoftAction(clip, t01);
  if (animClass === 'biped_caster') return sampleBipedCasterAction(clip, t01);
  return sampleBipedMeleeAction(clip, t01);
}

const CLIP_DUR = {
  idle: Infinity,
  walk: Infinity,
  attack1: 0.42,
  attack2: 0.48,
  attack3: 0.4,
  crit: 0.62,
  cast: 0.7,
};

function cacheJoints(root) {
  const map = {};
  root.traverse((o) => {
    if (o.userData?.isJoint || ['hips', 'spine', 'head', 'armL', 'armR', 'legL', 'legR', 'legFL', 'legFR', 'legBL', 'legBR', 'core', 'jiggle', 'mount', 'mountHead', 'rider'].includes(o.name)) {
      map[o.name] = o;
      if (!o.userData.rest) {
        o.userData.rest = {
          x: o.position.x, y: o.position.y, z: o.position.z,
          sx: o.scale.x, sy: o.scale.y, sz: o.scale.z,
        };
      }
    }
  });
  return map;
}

function applyPose(joints, pose) {
  for (const [name, ch] of Object.entries(pose)) {
    const j = joints[name];
    if (!j || !ch) continue;
    const rest = j.userData.rest || { x: 0, y: j.position.y, z: 0, sx: 1, sy: 1, sz: 1 };
    j.rotation.x = ch.rx || 0;
    j.rotation.y = ch.ry || 0;
    j.rotation.z = ch.rz || 0;
    if (ch.y != null) j.position.y = rest.y + ch.y;
    if (ch.sx != null) j.scale.x = (rest.sx || 1) * ch.sx;
    if (ch.sy != null) j.scale.y = (rest.sy || 1) * ch.sy;
    if (ch.sz != null) j.scale.z = (rest.sz || 1) * ch.sz;
  }
}

export function createAnimator(mesh, animClass = 'biped_melee') {
  const joints = cacheJoints(mesh);
  const state = {
    animClass: animClass || mesh.userData?.animClass || 'biped_melee',
    clip: 'idle',
    t: 0,
    speed: 1,
    locked: false,
    lockName: null,
  };

  function play(name, opts = {}) {
    if (!name || !CLIP_DUR[name]) return;
    const pri = PRI[name] ?? 0;
    const curPri = PRI[state.clip] ?? 0;
    if (state.locked && pri < PRI[state.lockName] && !opts.force) return;
    state.clip = name;
    state.t = 0;
    state.speed = opts.speed || 1;
    const dur = CLIP_DUR[name];
    state.locked = Number.isFinite(dur);
    state.lockName = state.locked ? name : null;
  }

  function update(dt) {
    if (!(dt > 0)) return;
    state.t += dt * (state.speed || 1);
    const dur = CLIP_DUR[state.clip] ?? 0.5;
    const pose = samplePose(state.animClass, state.clip, state.t, dur, state.speed || 1);
    applyPose(joints, pose);
    if (state.locked && Number.isFinite(dur) && state.t >= dur) {
      state.locked = false;
      state.lockName = null;
      state.clip = 'idle';
      state.t = 0;
    }
  }

  function setLocomotion(moving, speed = 1) {
    if (state.locked) return;
    const next = moving ? 'walk' : 'idle';
    if (state.clip !== next) {
      state.clip = next;
      // 切到待机时从呼吸相位中段起，避免看起来像定格走路
      state.t = next === 'idle' ? 0.15 : 0;
    }
    state.speed = next === 'idle' ? 1 : speed;
  }

  return {
    play,
    update,
    setLocomotion,
    get clip() { return state.clip; },
    get animClass() { return state.animClass; },
    playAttack(seed = 0) {
      if (shouldCrit(seed)) play('crit');
      else play(pickBasicAttack(seed));
    },
    playCast() { play('cast'); },
  };
}

export default {
  createAnimator,
  pickBasicAttack,
  shouldCrit,
  sampleActionCurve,
  CLIP_DUR,
};
