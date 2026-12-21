/**
 * 音效与 BGM。
 *
 * 战斗音效走 WebAudio：进战后第一次点击就把音效解码成 AudioBuffer，之后每次播放只创建
 * 轻量的 BufferSource。不要退回「每次播放 new Audio + currentTime=0 + play」的写法——
 * 在手机 WebView 上那会在交战中临时创建/seek 媒体元素，是 0.15~0.5s 长停顿的主要来源。
 * 没有 WebAudio 或解码失败时，才回落到单例媒体元素池。
 */

const urlMap = import.meta.glob('../../art/audio/*.m4a', {
  eager: true,
  query: '?url',
  import: 'default',
});

const files = new Map();
for (const [path, url] of Object.entries(urlMap)) {
  const name = path.replace(/\\/g, '/').split('/').pop();
  files.set(name, url);
}

const SFX = {
  click: 'sy-sfx-ui_click.m4a',
  back: 'sy-sfx-ui_back.m4a',
  hit: 'sy-sfx-hit.m4a',
  bite: 'sy-sfx-enemy_bite.m4a',
  die: 'sy-sfx-enemy_die.m4a',
  arrow: 'sy-sfx-piercing_arrow.m4a',
  bolt: 'sy-sfx-enemy_arrow.m4a',
  heal: 'sy-sfx-heal_direct.m4a',
  oil: 'sy-sfx-fireball.m4a',
  hammer: 'sy-sfx-hammer_smash.m4a',
  coin: 'sy-sfx-coin.m4a',
  chest: 'sy-sfx-chest_open.m4a',
  win: 'sy-sfx-victory.m4a',
  lose: 'sy-sfx-defeat.m4a',
  recruit: 'sy-sfx-gacha_draw.m4a',
  start: 'sy-sfx-start_game.m4a',
  dawn: 'sy-sfx-bell_chime.m4a',
  night: 'sy-sfx-story-story-wind.m4a',
  impact: 'sy-sfx-story-story-impact.m4a',
  work: 'sy-sfx-shield_bash.m4a',
  lamp: 'sy-sfx-vigil_lantern.m4a',
};

const BGM = {
  hub: 'sy-bgm-bgm-hub.m4a',
  dawn: 'sy-bgm-bgm-explore.m4a',
  night: 'sy-bgm-bgm-battle.m4a',
  boss: 'sy-bgm-bgm-boss.m4a',
  result: 'sy-bgm-bgm-result.m4a',
};

const SFX_VOLUME = 0.42;
const BGM_VOLUME = 0.28;
// 同时发声上限，避免密集溅射时一次堆出几十个音源。
const MAX_VOICES = 6;
// 接战最常用的一批音效，首次解锁立即解码；其余等空闲再解。
const PRIORITY_SFX = ['hit', 'bite', 'arrow', 'die', 'heal', 'oil', 'impact', 'click', 'back', 'start'];

let bgmEl = null;
let bgmKey = '';
let bgmTried = false;
let unlocked = false;
const lastPlay = new Map();

let ac = null;
let master = null;
let voices = 0;
const buffers = new Map();
const failed = new Set();
const loading = new Set();
const elementPool = new Map();

function urlOf(file) {
  return files.get(file) || '';
}

function ensureContext() {
  if (ac) return ac;
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  try {
    ac = new Ctor();
    master = ac.createGain();
    master.gain.value = 1;
    master.connect(ac.destination);
  } catch {
    ac = null;
    master = null;
  }
  return ac;
}

function resumeContext() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

function loadSfx(name) {
  if (buffers.has(name) || failed.has(name) || loading.has(name)) return;
  const file = SFX[name];
  const url = file ? urlOf(file) : '';
  if (!url) {
    failed.add(name);
    return;
  }
  const ctx = ensureContext();
  if (!ctx) {
    failed.add(name);
    return;
  }
  loading.add(name);
  fetch(url)
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`http ${res.status}`))))
    .then((data) => ctx.decodeAudioData(data))
    .then((buffer) => {
      buffers.set(name, buffer);
    })
    .catch(() => {
      // 宿主拦截 fetch 或解码失败：该音效回落到媒体元素池。
      failed.add(name);
    })
    .finally(() => {
      loading.delete(name);
    });
}

function preloadSfx() {
  for (const name of PRIORITY_SFX) loadSfx(name);
  const rest = Object.keys(SFX).filter((name) => !PRIORITY_SFX.includes(name));
  if (!rest.length) return;
  setTimeout(() => {
    for (const name of rest) loadSfx(name);
  }, 400);
}

function elementFor(file) {
  const src = urlOf(file);
  if (!src) return null;
  if (!elementPool.has(file)) {
    const audio = new Audio(src);
    audio.preload = 'auto';
    elementPool.set(file, [audio]);
  }
  const list = elementPool.get(file);
  const idle = list.find((item) => item.paused || item.ended);
  if (idle) return idle;
  if (list.length >= 2) return list[0];
  const extra = new Audio(src);
  extra.preload = 'auto';
  list.push(extra);
  return extra;
}

function playViaElement(file) {
  try {
    const audio = elementFor(file);
    if (!audio) return;
    audio.volume = SFX_VOLUME;
    audio.currentTime = 0;
    void audio.play().catch(() => {});
  } catch {
    /* 没有音频设备时静默 */
  }
}

function tryPlayBgm() {
  // 每个曲目只尝试播放一次：失败（被宿主拦截自动播放等）不每帧重试，避免每帧一次原生 play。
  if (!unlocked || !bgmEl || bgmTried || !bgmEl.paused) return;
  bgmTried = true;
  try {
    void bgmEl.play().catch(() => {});
  } catch {
    /* 忽略 */
  }
}

export function unlockAudio() {
  resumeContext();
  if (unlocked) return;
  unlocked = true;
  preloadSfx();
  bgmTried = false;
  tryPlayBgm();
}

export function playSfx(name, gap = 0.08) {
  if (!unlocked) return;
  const file = SFX[name];
  if (!file) return;
  const now = performance.now();
  if ((lastPlay.get(name) || 0) + gap * 1000 > now) return;
  lastPlay.set(name, now);
  const ctx = ac;
  if (ctx) {
    const buffer = buffers.get(name);
    if (buffer) {
      if (ctx.state !== 'running') {
        resumeContext();
        return;
      }
      if (voices >= MAX_VOICES) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = SFX_VOLUME;
        src.connect(gain);
        gain.connect(master);
        voices += 1;
        src.onended = () => {
          voices -= 1;
          try {
            src.disconnect();
            gain.disconnect();
          } catch {
            /* 忽略 */
          }
        };
        src.start(0);
        return;
      } catch {
        failed.add(name);
      }
    } else if (!failed.has(name)) {
      // 仍在解码：本次跳过，不在战斗中途创建媒体元素。
      loadSfx(name);
      return;
    }
  }
  playViaElement(file);
}

export function playPop() {
  playSfx('die', 0.05);
}

export function setBgm(key) {
  const file = BGM[key];
  const src = file ? urlOf(file) : '';
  if (!src) {
    stopBgm();
    return;
  }
  if (bgmKey === key && bgmEl && !bgmEl.paused) return;
  try {
    if (!bgmEl) {
      bgmEl = new Audio(src);
      bgmEl.loop = true;
      bgmEl.preload = 'auto';
      bgmEl.volume = BGM_VOLUME;
      bgmTried = false;
    } else if (bgmKey !== key) {
      bgmEl.pause();
      bgmEl.src = src;
      bgmEl.volume = BGM_VOLUME;
      bgmTried = false;
    }
    bgmKey = key;
    if (unlocked) tryPlayBgm();
  } catch {
    /* 忽略 */
  }
}

export function stopBgm() {
  if (!bgmEl) return;
  bgmEl.pause();
  bgmKey = '';
  bgmTried = false;
}

export function syncBgm(screen, battle) {
  if (!battle || screen === 'camp') {
    setBgm('hub');
    return;
  }
  if (screen === 'result' || battle.phase === 'result') {
    setBgm('result');
    return;
  }
  if (battle.phase === 'night') {
    const boss = battle.enemies.some((enemy) => enemy.hp > 0 && (enemy.kind === 'king' || enemy.kind === 'abom' || enemy.kind === 'treant'))
      || !!battle.stage?.boss && battle.nightIndex === battle.nightCount - 1;
    setBgm(boss ? 'boss' : 'night');
    return;
  }
  setBgm('dawn');
}

export function drainCues(battle) {
  if (!battle?.cues?.length) return;
  const cues = battle.cues.splice(0, battle.cues.length);
  for (const name of cues) playSfx(name, name === 'hit' || name === 'bite' ? 0.12 : 0.06);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    resumeContext();
    bgmTried = false;
    tryPlayBgm();
  });
}
