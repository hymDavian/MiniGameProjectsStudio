import { MAP_EXPAND_S } from './MapBlueprintKit.js';

/** 演出剧情：对话/旁白、说话人脚下白圈、运镜、脚本攻击；旁白不指定说话人 */
export const CHATTER = {
  priest: ['愿圣光护佑你。', '伤了就来这里。', '村子不能再失人了。'],
  forge: ['铁还烫手。', '好刀配勇者。', '矿石换刀，童叟无欺。'],
  shop: ['补给管够。', '金币最诚实。', '赶路别忘买药。'],
  forge2: ['前线的铁，更硬。', '把刀磨利再上。'],
  shop2: ['军需告急也得付钱。', '药水比口号管用。'],
  orin_mark: ['传送门在颤。', '跟紧我，别掉队。'],
};

/** 与正常跟机一致：正南斜俯视（无横向偏航），摇杆左右对齐屏幕 */
const CAM_OFF_X = 0;
const CAM_OFF_Z = 16;
const CAM_Y = 22;

/** 脚本里 lookX/Z 写的是蓝图基准坐标；正式章地图放大后需乘 expandS */
function blueprintScale(state) {
  const bp = state?.mapBlueprint;
  if (Number.isFinite(bp?._scaledS) && bp._scaledS > 0) return bp._scaledS;
  if (Number.isFinite(bp?.expandS) && bp.expandS > 0) return bp.expandS;
  const W = state?.terrain?.W || bp?.size?.W;
  if (Number.isFinite(W) && W > 50) return W / 48;
  return 1;
}

function scaleScriptXZ(state, x, z) {
  const s = blueprintScale(state);
  if (!Number.isFinite(s) || Math.abs(s - 1) < 1e-6) return { x, z };
  return {
    x: Number.isFinite(x) ? x * s : x,
    z: Number.isFinite(z) ? z * s : z,
  };
}

/** 开演时把脚本绝对坐标映射到当前地图世界坐标（opts.push 已是世界坐标则跳过） */
function mapScriptSteps(state, steps, opts = {}) {
  const s = blueprintScale(state);
  return steps.map((raw) => {
    const step = { ...raw };
    if (step.type === 'move' && opts.push) {
      step.x = opts.push.x;
      step.z = opts.push.z;
      return step;
    }
    if (Math.abs(s - 1) < 1e-6) return step;
    if (Number.isFinite(step.lookX) || Number.isFinite(step.lookZ)) {
      const p = scaleScriptXZ(state, step.lookX, step.lookZ);
      if (Number.isFinite(step.lookX)) step.lookX = p.x;
      if (Number.isFinite(step.lookZ)) step.lookZ = p.z;
    }
    if (Number.isFinite(step.x) || Number.isFinite(step.z)) {
      const p = scaleScriptXZ(state, step.x, step.z);
      if (Number.isFinite(step.x)) step.x = p.x;
      if (Number.isFinite(step.z)) step.z = p.z;
    }
    if (step.cam && typeof step.cam === 'object') {
      const cam = { ...step.cam };
      if (Number.isFinite(cam.lookX) || Number.isFinite(cam.lookZ)) {
        const p = scaleScriptXZ(state, cam.lookX, cam.lookZ);
        if (Number.isFinite(cam.lookX)) cam.lookX = p.x;
        if (Number.isFinite(cam.lookZ)) cam.lookZ = p.z;
      }
      step.cam = cam;
    }
    return step;
  });
}

function rigFromLook(lx, lz, ly = 0) {
  return {
    x: lx + CAM_OFF_X,
    z: lz + CAM_OFF_Z,
    y: CAM_Y + ly * 0.35,
    lookX: lx,
    lookZ: lz,
    lookY: ly + 0.2,
  };
}

export const SCRIPTS = {
  ch1_intro: [
    { type: 'cam', lookX: 9, lookZ: 29, zoom: 13.5, dur: 10 },
    { type: 'narrate', text: '边境村庄的炊烟还在，狼嚎已经压过钟声。', dur: 48 },
    { type: 'say', speaker: 'lin', text: '再拖下去，哨塔就守不住了。', dur: 42 },
    { type: 'cam', lookX: 11, lookZ: 29, zoom: 13.2, dur: 16 },
    { type: 'say', speaker: 'forge', text: '要刀？拿矿来换。别空着手站着。', dur: 40 },
    { type: 'cam', lookX: 13, lookZ: 31, zoom: 13.2, dur: 14 },
    { type: 'say', speaker: 'shop', text: '金币说话最响——补给都在架上。', dur: 38 },
    { type: 'cam', lookX: 7, lookZ: 30, zoom: 13.2, dur: 14 },
    { type: 'say', speaker: 'priest', text: '受伤了就回来。圣光还亮着。', dur: 38 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 12 },
    { type: 'narrate', text: '凑齐金币、找到凯恩、修好哨塔——河对岸还有未解之谜。', dur: 52 },
    { type: 'end' },
  ],
  ch2_intro: [
    { type: 'cam', lookX: 12, lookZ: 26, zoom: 13.5, dur: 12 },
    { type: 'narrate', text: '前线峡谷的风里全是铁与焦土的味道。', dur: 44 },
    { type: 'say', speaker: 'lin', text: '守住这里，才能谈回家。', dur: 36 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 10 },
    { type: 'end' },
  ],
  formal_ch2_intro: [
    { type: 'cam', lookX: 8, lookZ: 18, zoom: 13.4, dur: 12 },
    { type: 'narrate', text: '夜色压着前线营地。浓雾墙以东，吊桥断成两截。', dur: 48 },
    { type: 'say', speaker: 'kane', text: '先点烽火。雾不退，谁也过不去。', dur: 40 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 10 },
    { type: 'end' },
  ],
  fog_clear: [
    { type: 'cam', lookX: 17, lookZ: 17, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '烽火撕开浓雾，山脊烽火台的轮廓一点点站住。', dur: 42 },
    { type: 'end' },
  ],
  bridge_fix: [
    { type: 'cam', lookX: 31, lookZ: 16, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '绞盘咬合，吊桥落下，河谷乱石滩通向深处。', dur: 42 },
    { type: 'end' },
  ],
  seal_open: [
    { type: 'cam', lookX: 38, lookZ: 11, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '三枚符文齐亮，法阵门裂开一条通往传送门台的缝。', dur: 44 },
    { type: 'end' },
  ],
  ch2_win: [
    {
      type: 'narrate',
      text: '峡谷领主倒下，传送门的颤动平息——断桥夜戍落幕。',
      dur: 56,
      cam: { lookX: 40, lookZ: 6, zoom: 13 },
    },
    { type: 'say', speaker: 'lin', text: '这一夜守住了。回营复命。', dur: 40 },
    { type: 'end' },
  ],
  formal_ch3_intro: [
    { type: 'cam', lookX: 8, lookZ: 18, zoom: 13.4, dur: 12 },
    { type: 'narrate', text: '矿镇废墟锈气扑面。竖井闸死死卡着，下面传来水声与叫喊。', dur: 48 },
    { type: 'say', speaker: 'kane', text: '先找齿轮。没有它，升降闸动不了。', dur: 40 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 10 },
    { type: 'end' },
  ],
  elevator_open: [
    { type: 'cam', lookX: 17, lookZ: 17, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '齿轮咬合，竖井闸缓缓落下，中层矿道的火把链亮起。', dur: 42 },
    { type: 'end' },
  ],
  flood_drain: [
    { type: 'cam', lookX: 31, lookZ: 16, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '水泵轰鸣，淹水路段退去，地下河岸露出湿漉漉的铁轨。', dur: 42 },
    { type: 'end' },
  ],
  cage_open: [
    { type: 'cam', lookX: 38, lookZ: 11, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '钥匙转动，人质牢门敞开——监工厅的火光就在前方。', dur: 44 },
    { type: 'end' },
  ],
  ch3_win: [
    {
      type: 'narrate',
      text: '矿脉监工倒下，锈蚀的锁链散落一地——锈蚀矿脉落幕。',
      dur: 56,
      cam: { lookX: 40, lookZ: 6, zoom: 13 },
    },
    { type: 'say', speaker: 'lin', text: '人质安全了。下一程，祭坛。', dur: 40 },
    { type: 'end' },
  ],
  formal_ch4_intro: [
    { type: 'cam', lookX: 8, lookZ: 18, zoom: 13.4, dur: 12 },
    { type: 'narrate', text: '废寺外廊浸在血色雾里。护城河闸卡死，内殿鼓声沉沉。', dur: 48 },
    { type: 'say', speaker: 'kane', text: '先清外廊，再扳水闸。双翼印记……别漏一个。', dur: 42 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 10 },
    { type: 'end' },
  ],
  moat_open: [
    { type: 'cam', lookX: 17, lookZ: 17, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '水闸落下，护城河桥面接通，内院双翼的火盆次第亮起。', dur: 42 },
    { type: 'end' },
  ],
  sanctum_open: [
    { type: 'cam', lookX: 35, lookZ: 10, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '左右印记嵌入血门，猩红纹路裂开一条通往祭坛的缝。', dur: 44 },
    { type: 'end' },
  ],
  ch4_win: [
    {
      type: 'narrate',
      text: '猩红祭主倒下，祭坛火熄——血誓战役至此落幕。',
      dur: 58,
      cam: { lookX: 40, lookZ: 6, zoom: 13 },
    },
    { type: 'say', speaker: 'lin', text: '结束了。我们回去吧。', dur: 40 },
    { type: 'end' },
  ],
  kane_join: [
    { type: 'cam_follow', unitId: 'kane', zoom: 13.5, dur: 8 },
    { type: 'say', speaker: 'kane', text: '锤子比剑管用。算我一个。', dur: 40 },
    { type: 'say', speaker: 'lin', text: '很好。跟紧，别掉队。', dur: 34 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 8 },
    { type: 'end' },
  ],
  boss1_fall: [
    { type: 'cam_follow', unitId: 'lin', zoom: 13.5, dur: 8 },
    { type: 'narrate', text: '血色头目跪倒在泥里，狼嚎第一次退潮。', dur: 44 },
    { type: 'say', speaker: 'lin', text: '先喘口气……下一站是河对岸。', dur: 40 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 8 },
    { type: 'end' },
  ],
  dock_ready: [
    { type: 'cam', lookX: 25, lookZ: 18, zoom: 13.2, dur: 12 },
    { type: 'narrate', text: '船坞的木板重新咬合，河面映出一线通路。', dur: 42 },
    { type: 'say', speaker: 'lin', text: '上船。孤岛上的东西，不能再拖。', dur: 38 },
    { type: 'end' },
  ],
  island_gem: [
    { type: 'cam', lookX: 40, lookZ: 16, zoom: 13.2, dur: 12 },
    { type: 'narrate', text: '神秘宝石在掌心发冷，像一枚还没说完的誓言。', dur: 44 },
    { type: 'say', speaker: 'lin', text: '回村修哨塔。这一章，该收束了。', dur: 40 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 8 },
    { type: 'end' },
  ],
  tower_done: [
    { type: 'cam', lookX: 18, lookZ: 26, zoom: 13.2, dur: 12 },
    { type: 'narrate', text: '哨塔重新亮起，像把边境的夜重新钉回地上。', dur: 44 },
    { type: 'say', speaker: 'lin', text: '前线峡谷在等我们。走，或不走，自己选。', dur: 42 },
    { type: 'end' },
  ],
  formal_ch1_intro: [
    { type: 'cam', lookX: 8, lookZ: 2.4, zoom: 13.4, dur: 12 },
    { type: 'narrate', text: '暮村盆地笼罩在狼烟里——血契的痕迹指向北方。', dur: 48 },
    { type: 'say', speaker: 'mayor', text: '豺狼人抢走了北门钥匙。想办法夺回它。', dur: 42 },
    { type: 'cam', lookX: 12.5, lookZ: 10, zoom: 13.2, dur: 14 },
    { type: 'narrate', text: '村口镇门前，豺狼还在徘徊。', dur: 36 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 10 },
    { type: 'end' },
  ],
  formal_dock_ready: [
    { type: 'cam', lookX: 24, lookZ: 16, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '船坞复工，河水再次成为道路。', dur: 40 },
    { type: 'end' },
  ],
  gate_open: [
    { type: 'cam', lookX: 12, lookZ: 12, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '木门吱呀敞开，磨坊的风车声追上脚步。', dur: 40 },
    { type: 'end' },
  ],
  rock_blast: [
    { type: 'cam', lookX: 36, lookZ: 23, zoom: 13.2, dur: 10 },
    { type: 'narrate', text: '落石在火光中崩塌，北径林地露出獠牙。', dur: 44 },
    { type: 'end' },
  ],
  // 空气墙：台词 + 往回走（move 坐标由 begin opts.push 注入）
  soft_wall_nudge: [
    { type: 'say', speaker: 'lin', text: '还有事要做不要到处乱跑', dur: 34, auto: true },
    { type: 'move', unitId: 'lin', x: 12, z: 6, dur: 26 },
    { type: 'end' },
  ],
  ch1_win: [
    {
      type: 'narrate',
      text: '血色先锋倒下，血契残页在掌心跳动——第一章落幕。',
      dur: 56,
      cam: { lookX: 36, lookZ: 30, zoom: 13 },
    },
    { type: 'say', speaker: 'lin', text: '血契残页到手。回营复命——本章到此为止。', dur: 40 },
    { type: 'end' },
  ],
  orin_join: [
    { type: 'cam_follow', unitId: 'orin', zoom: 13.2, dur: 10 },
    { type: 'say', speaker: 'orin', text: '传送门在颤。你们来得正好。', dur: 40 },
    { type: 'say', speaker: 'lin', text: '守住它。我们不会让它塌。', dur: 36 },
    { type: 'cam_follow', unitId: 'lin', zoom: 14, dur: 8 },
    { type: 'narrate', text: '奥林加入队伍。波次将至——守住传送门！', dur: 44 },
    { type: 'end' },
  ],
};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function resolveSpeakerPos(state, speakerId) {
  if (!speakerId) return null;
  const h = state.heroes?.[speakerId];
  if (h?.joined) return { x: h.x, z: h.z, y: h.y || 0, name: h.name };
  const e = (state.enemies || []).find((u) => u.id === speakerId && u.alive);
  if (e) return { x: e.x, z: e.z, y: e.y || 0, name: e.name };
  const it = (state.interactives || []).find((u) => u.id === speakerId);
  if (it) return { x: it.x, z: it.z, y: 0, name: it.name || speakerId };
  const boat = (state.vehicles || []).find((v) => v.id === speakerId && v.alive);
  if (boat) return { x: boat.x, z: boat.z, y: 0, name: boat.name || '船' };
  return null;
}

function applyAfterCut(state, after) {
  if (!after) return;
  if (after.type === 'dialogue' && after.dialogue) {
    state.dialogue = after.dialogue;
  }
}

export function finish(state) {
  if (!state.cutscene) return;
  const after = state.cutscene.after || null;
  state.cutscene = null;
  applyAfterCut(state, after);
}

export function begin(state, scriptId, opts = {}) {
  const steps = SCRIPTS[scriptId];
  if (!steps?.length) return false;
  if (state.cutscene && !opts.force) return false;
  const mapped = mapScriptSteps(state, steps, opts);
  state.cutscene = {
    id: scriptId,
    steps: mapped,
    i: 0,
    waitUntil: state.tick || 0,
    speakerId: null,
    line: null,
    name: null,
    cam: null,
    scriptAtk: null, // { from, to, until }
    skipable: opts.skipable !== false,
    after: opts.after || null,
  };
  state.bubbles = state.bubbles || [];
  advance(state, true);
  return true;
}

function setCam(state, step) {
  const cs = state.cutscene;
  const cur = cs.cam || {};
  const look = resolveSpeakerPos(state, step.unitId || step.speaker);
  // x/z 只作为注视焦点；镜头永远用斜俯视偏移，避免正上方俯视
  const lx = step.lookX ?? look?.x ?? step.x ?? cur.lookX ?? 12;
  const lz = step.lookZ ?? look?.z ?? step.z ?? cur.lookZ ?? 24;
  const ly = step.lookY ?? look?.y ?? 0;
  const rig = rigFromLook(lx, lz, ly);
  const zoom1 = Math.max(12, Math.min(16, step.zoom ?? cur.zoom ?? 14));
  cs.cam = {
    x0: cur.x ?? rig.x,
    z0: cur.z ?? rig.z,
    y0: cur.y ?? rig.y,
    lookX0: cur.lookX ?? lx,
    lookZ0: cur.lookZ ?? lz,
    lookY0: cur.lookY ?? rig.lookY,
    zoom0: cur.zoom ?? 14,
    x1: rig.x,
    z1: rig.z,
    y1: rig.y,
    lookX1: lx,
    lookZ1: lz,
    lookY1: rig.lookY,
    zoom1,
    t0: state.tick,
    dur: Math.max(1, step.dur | 0 || 12),
    followId: step.type === 'cam_follow' ? (step.unitId || null) : null,
  };
}

function applyStep(state, step, helpers) {
  const cs = state.cutscene;
  if (!step) return;
  if (step.type === 'end') {
    finish(state);
    return;
  }
  if (step.type === 'cam' || step.type === 'cam_follow') {
    setCam(state, step);
    cs.speakerId = step.speaker || (step.type === 'cam_follow' ? step.unitId : cs.speakerId);
    if (step.type === 'cam_follow') {
      const p = resolveSpeakerPos(state, step.unitId);
      if (p) cs.speakerId = step.unitId;
    }
    // 纯运镜：无新台词则按时长自动过；若步骤自带 text 则当台词等点击
    if (step.text) {
      cs.line = step.text;
      cs.name = step.name || cs.name || '旁白';
      cs.awaitClick = true;
    } else {
      cs.awaitClick = false;
    }
    cs.waitUntil = (state.tick || 0) + Math.max(1, step.dur | 0 || 12);
    return;
  }
  if (step.type === 'narrate') {
    cs.speakerId = null;
    cs.name = '旁白';
    cs.line = step.text || '';
    cs.awaitClick = !step.auto; // 台词默认等玩家点继续（自动模式下按 dur 翻页）
    cs.waitUntil = (state.tick || 0) + Math.max(8, step.dur | 0 || 40);
    if (step.cam) setCam(state, { type: 'cam', ...step.cam, dur: Math.min(16, step.dur | 0 || 12) });
    return;
  }
  if (step.type === 'say') {
    cs.speakerId = step.speaker || null;
    const pos = resolveSpeakerPos(state, cs.speakerId);
    cs.name = step.name || pos?.name || (cs.speakerId ? String(cs.speakerId) : '旁白');
    cs.line = step.text || '';
    cs.awaitClick = !step.auto;
    cs.waitUntil = (state.tick || 0) + Math.max(8, step.dur | 0 || 40);
    if (step.focus !== false && cs.speakerId) {
      setCam(state, {
        type: 'cam_follow',
        unitId: cs.speakerId,
        zoom: step.zoom || (cs.cam?.zoom1 ?? 14),
        dur: Math.min(18, step.dur | 0 || 14),
      });
    }
    return;
  }
  if (step.type === 'wait') {
    cs.awaitClick = false;
    cs.waitUntil = (state.tick || 0) + Math.max(1, step.dur | 0 || 10);
    return;
  }
  if (step.type === 'move' && step.unitId) {
    const u = state.heroes?.[step.unitId] || (state.enemies || []).find((e) => e.id === step.unitId);
    if (u) {
      u.tx = step.x ?? u.x;
      u.tz = step.z ?? u.z;
      u.playerMove = true;
      u.hold = false;
    }
    cs.awaitClick = false;
    cs.waitUntil = (state.tick || 0) + Math.max(1, step.dur | 0 || 20);
    return;
  }
  if (step.type === 'attack' && step.from && step.to) {
    cs.scriptAtk = {
      from: step.from,
      to: step.to,
      until: (state.tick || 0) + Math.max(4, step.dur | 0 || 30),
      hits: step.hits | 0 || 2,
    };
    cs.speakerId = step.from;
    cs.name = resolveSpeakerPos(state, step.from)?.name || step.from;
    cs.line = step.text || '……';
    cs.awaitClick = !!step.text;
    cs.waitUntil = cs.scriptAtk.until;
    return;
  }
  // unknown → skip quickly
  cs.awaitClick = false;
  cs.waitUntil = (state.tick || 0) + 1;
}

export function advance(state, fromBegin = false) {
  const cs = state.cutscene;
  if (!cs) return;
  if (!fromBegin) {
    cs.i += 1;
  }
  while (state.cutscene) {
    const cur = state.cutscene;
    if (cur.i >= cur.steps.length) {
      finish(state);
      return;
    }
    const step = cur.steps[cur.i];
    applyStep(state, step, null);
    if (!state.cutscene) return;
    if (step.type === 'end') return;
    break;
  }
}

export function skip(state) {
  if (!state.cutscene) return;
  finish(state);
}

export function active(state) {
  return !!state.cutscene;
}

/** 运镜插值后的镜头参数（始终斜俯视，与正常跟机同偏移） */
export function cameraPose(state) {
  const cs = state.cutscene;
  if (!cs?.cam) return null;
  const c = cs.cam;
  const t = clamp(((state.tick || 0) - c.t0) / Math.max(1, c.dur), 0, 1);
  const ease = t * t * (3 - 2 * t);
  const lerp = (a, b) => a + (b - a) * ease;
  let lookX = lerp(c.lookX0, c.lookX1);
  let lookZ = lerp(c.lookZ0, c.lookZ1);
  let lookY = lerp(c.lookY0 ?? 0.2, c.lookY1 ?? 0.2);
  if (c.followId) {
    const p = resolveSpeakerPos(state, c.followId);
    if (p) {
      lookX = p.x;
      lookZ = p.z;
      lookY = (p.y || 0) + 0.2;
    }
  }
  const rig = rigFromLook(lookX, lookZ, Math.max(0, lookY - 0.2));
  return {
    x: rig.x,
    z: rig.z,
    y: rig.y,
    lookX,
    lookZ,
    lookY,
    zoom: lerp(c.zoom0, c.zoom1),
    followId: c.followId || null,
  };
}

export function tickScriptAttack(state, helpers) {
  const cs = state.cutscene;
  if (!cs?.scriptAtk) return;
  const a = cs.scriptAtk;
  if ((state.tick || 0) > a.until || a.hits <= 0) {
    cs.scriptAtk = null;
    return;
  }
  if ((state.tick || 0) % 10 !== 0) return;
  const from = helpers.findUnit(state, a.from) || state.heroes?.[a.from];
  const to = helpers.findUnit(state, a.to) || state.heroes?.[a.to]
    || (state.enemies || []).find((e) => e.id === a.to);
  if (!from?.alive || !to?.alive) {
    cs.scriptAtk = null;
    return;
  }
  const dmg = Math.max(4, (from.atk || 10) * 0.85);
  helpers.dealDamage(state, to, dmg, from, 'phys');
  a.hits -= 1;
}

export function tick(state, helpers) {
  const cs = state.cutscene;
  if (!cs) return;
  tickScriptAttack(state, helpers);
  // 跟随说话人刷新 cam follow 目标
  if (cs.cam?.followId) {
    const p = resolveSpeakerPos(state, cs.cam.followId);
    if (p) {
      const rig = rigFromLook(p.x, p.z, p.y || 0);
      cs.cam.lookX1 = rig.lookX;
      cs.cam.lookZ1 = rig.lookZ;
      cs.cam.lookY1 = rig.lookY;
      cs.cam.x1 = rig.x;
      cs.cam.z1 = rig.z;
      cs.cam.y1 = rig.y;
    }
  }
  // 台词默认不自动过：需点「继续」；开启 cutAuto 后才按时长翻页
  if (cs.awaitClick && !state.cutAuto) return;
  if ((state.tick || 0) >= (cs.waitUntil || 0)) {
    advance(state);
  }
}

function mulberry(seed) {
  let t = (seed >>> 0) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 靠近中立单位时弹出短句气泡 */
export function tickChatter(state, focus) {
  if (!focus || state.cutscene || state.dialogue || state.result) return;
  state.bubbles = (state.bubbles || []).filter((b) => (state.tick || 0) < b.until);
  state._chatCd = state._chatCd || {};
  const nearR = 2.6;
  for (const it of state.interactives || []) {
    const lines = CHATTER[it.id];
    if (!lines?.length) continue;
    if (it.type !== 'npc' && it.type !== 'forge' && it.type !== 'shop') continue;
    const d = Math.hypot(focus.x - it.x, focus.z - it.z);
    if (d > nearR) continue;
    const cdUntil = state._chatCd[it.id] || 0;
    if ((state.tick || 0) < cdUntil) continue;
    if ((state.bubbles || []).some((b) => b.who === it.id)) continue;
    const pick = lines[Math.floor(mulberry((state.tick || 1) * 997 + it.id.length * 13) * lines.length) % lines.length];
    state.bubbles.push({
      id: `b${++state.serial}`,
      who: it.id,
      x: it.x,
      z: it.z,
      text: pick,
      until: (state.tick || 0) + 55,
    });
    state._chatCd[it.id] = (state.tick || 0) + 90 + Math.floor(mulberry(state.tick + 3) * 40);
  }
}
