// 轻量音效：WebAudio 解码缓存 + 首次手势解锁；文件缺失或旧内核不支持时静默降级，不影响玩法。
import { publicAsset } from '../ui/publicAsset.js';

export const SFX_FILES = {
  cast: 'audio/sfx/ai_sfx_793d96ab0146.wav',
  hit: 'audio/sfx/ai_sfx_6df0fb0ec16b.wav',
  kill: 'audio/sfx/ai_sfx_9f4f4761c1ae.wav',
  hurt: 'audio/sfx/ai_sfx_c23514bd6f55.wav',
  guard: 'audio/sfx/ai_sfx_14c923ece962.wav',
  ui: 'audio/sfx/ai_sfx_c5ee7368b6da.wav',
};

// 每个音效的基础音量，避免混音后互相压制
const GAIN = { cast: 0.42, hit: 0.3, kill: 0.38, hurt: 0.5, guard: 0.55, ui: 0.22 };
const MIN_GAP = 0.045;

const MUTE_KEY = 'spell-forge:v1:mute';

let ctx = null;
let muted = false;
let booting = false;
const buffers = {};
const lastAt = {};

try {
  muted = window.localStorage.getItem(MUTE_KEY) === '1';
} catch (error) {
  muted = false;
}

function audioCtor() {
  return window.AudioContext || window.webkitAudioContext || null;
}

function decode(buffer) {
  return new Promise(function (resolve) {
    let settled = false;
    const done = function (val) { if (!settled) { settled = true; resolve(val || null); } };
    try {
      const ret = ctx.decodeAudioData(buffer, done, function () { done(null); });
      if (ret && typeof ret.then === 'function') ret.then(done, function () { done(null); });
    } catch (error) {
      done(null);
    }
  });
}

function loadOne(id) {
  const path = SFX_FILES[id];
  if (!path) return Promise.resolve();
  const url = publicAsset(path);
  if (!url) return Promise.resolve();
  return fetch(url).then(function (res) {
    if (!res || !res.ok) return null;
    return res.arrayBuffer();
  }).then(function (buf) {
    if (!buf) return null;
    return decode(buf);
  }).then(function (decoded) {
    if (decoded) buffers[id] = decoded;
  }).catch(function () { /* 静默降级 */ });
}

export function preloadSfx() {
  if (booting) return;
  booting = true;
  const Ctor = audioCtor();
  if (!Ctor) return;
  try {
    ctx = new Ctor();
  } catch (error) {
    ctx = null;
    return;
  }
  Object.keys(SFX_FILES).forEach(function (id) { loadOne(id); });
}

// 移动端与 Chrome 都要求首次用户手势后才能出声
export function unlockAudio() {
  if (!ctx) preloadSfx();
  if (!ctx) return;
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    try { ctx.resume(); } catch (error) { /* ignore */ }
  }
  startBgm();
}

export function playSfx(id, gainScale) {
  if (muted || !ctx || !buffers[id]) return;
  if (ctx.state !== 'running') return;
  const now = ctx.currentTime || 0;
  if (lastAt[id] && now - lastAt[id] < MIN_GAP) return;
  lastAt[id] = now;
  try {
    const src = ctx.createBufferSource();
    src.buffer = buffers[id];
    const g = ctx.createGain();
    const base = typeof gainScale === 'number' ? gainScale : (GAIN[id] || 0.35);
    g.gain.value = base;
    src.connect(g);
    g.connect(ctx.destination);
    src.start(0);
  } catch (error) {
    /* 静默降级 */
  }
}

export function setMuted(value) {
  muted = !!value;
  try { window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (error) { /* ignore */ }
  if (muted) {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  } else {
    bgmEnsureRunning();
  }
}

export function isMuted() {
  return muted;
}

export function toggleMuted() {
  setMuted(!muted);
  return muted;
}

// ---------- 程序化 BGM ----------
// 无外部音频资源：用 WebAudio 振荡器合成缓慢琶音，营地/战斗两种情绪。
// 音量压得很低，不盖过 SFX；静音或未解锁时不发声。
const BGM_SCENES = {
  // 半音→频率：C4=261.63。营地用 C 大调五声音阶，战斗用 A 小调。
  camp: {
    notes: [261.63, 329.63, 392.00, 523.25, 392.00, 329.63],
    bass: [130.81, 164.81],
    stepMs: 520,
    gain: 0.055,
    wave: 'sine',
  },
  battle: {
    notes: [220.00, 261.63, 329.63, 440.00, 329.63, 261.63],
    bass: [110.00, 130.81],
    stepMs: 340,
    gain: 0.07,
    wave: 'triangle',
  },
};

let bgmScene = 'camp';
let bgmTimer = null;
let bgmStep = 0;

function bgmNote(freq, at, duration, gain, wave) {
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = wave || 'sine';
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  } catch (error) { /* 静默降级 */ }
}

function bgmTick() {
  if (!ctx || ctx.state !== 'running' || muted) return;
  const scene = BGM_SCENES[bgmScene] || BGM_SCENES.camp;
  const now = ctx.currentTime || 0;
  const i = bgmStep % scene.notes.length;
  bgmNote(scene.notes[i], now, scene.stepMs / 1000 * 1.6, scene.gain, scene.wave);
  // 每 4 拍补一次低音铺底，增加厚度
  if (i % 4 === 0) {
    bgmNote(scene.bass[(bgmStep / 4 | 0) % scene.bass.length], now, scene.stepMs / 1000 * 3.2, scene.gain * 0.7, 'sine');
  }
  bgmStep += 1;
}

function bgmEnsureRunning() {
  if (!ctx || ctx.state !== 'running' || muted) {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    return;
  }
  if (bgmTimer) return;
  bgmTick();
  bgmTimer = setInterval(bgmTick, (BGM_SCENES[bgmScene] || BGM_SCENES.camp).stepMs);
}

/** 切换 BGM 情绪场景；相同场景不重复启动。 */
export function setBgmScene(scene) {
  const next = scene === 'battle' ? 'battle' : 'camp';
  if (next === bgmScene && bgmTimer) return;
  bgmScene = next;
  bgmStep = 0;
  if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  bgmEnsureRunning();
}

/** 首次手势解锁音频后调用，启动 BGM。 */
export function startBgm() {
  bgmEnsureRunning();
}
