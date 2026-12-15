/**
 * PerfKit —— 设备性能分档 + 运行时降级。
 *
 * 小游戏宿主几乎都是中低端安卓机，桌面浏览器的默认设置（antialias + 2x DPR + 1024 阴影）
 * 直接搬过去会掉到 20fps。这里做两件事：
 *   1. 开局按硬件线索定档（tier 0/1/2），决定抗锯齿、DPR 上限、阴影、阴影贴图尺寸；
 *   2. 运行中连续掉帧就再降一档（只降不升，避免抖动）。
 *
 * 纯函数 + 显式传入依赖，node 侧可以无痛单测。
 */

/** 档位参数：0=低端 1=中端 2=高端 */
export const TIERS = [
  { name: 'low', antialias: false, maxDpr: 1, shadows: false, shadowSize: 512, grassDensity: 0.4, fxBudget: 0.5 },
  { name: 'mid', antialias: false, maxDpr: 1.35, shadows: true, shadowSize: 768, grassDensity: 0.75, fxBudget: 0.8 },
  { name: 'high', antialias: true, maxDpr: 2, shadows: true, shadowSize: 1024, grassDensity: 1, fxBudget: 1 },
];

/** 移动端 UA 判定（小游戏 webview 也会带 Mobile） */
export function isMobileUA(ua = '') {
  return /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(String(ua));
}

/**
 * 定档。hints 全部可选，给测试注入：
 * { cores, memory, dpr, mobile, ua }
 */
export function detectPerfTier(hints = {}) {
  const nav = hints.nav || (typeof navigator !== 'undefined' ? navigator : {});
  const cores = Number(hints.cores ?? nav.hardwareConcurrency ?? 4) || 4;
  const memory = Number(hints.memory ?? nav.deviceMemory ?? 0) || 0;
  const dpr = Number(hints.dpr ?? (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1)) || 1;
  const mobile = hints.mobile != null ? hints.mobile : isMobileUA(hints.ua ?? nav.userAgent ?? '');

  let tier = 1;
  // 低端：内存小或核数少，或手机 + 高 DPR（高 DPR 直接吃掉填充率）
  if ((memory && memory <= 3) || cores <= 4) tier = 0;
  if (mobile && dpr >= 2.5 && cores <= 6) tier = 0;
  // 高端：桌面 + 多核
  if (!mobile && cores >= 8 && (!memory || memory >= 8)) tier = 2;
  if (mobile && cores >= 8 && dpr <= 2 && memory >= 6) tier = 1;
  return tier;
}

/** 取档位配置；越界一律回落到中端，宁可保守 */
export function tierConfig(tier) {
  const i = Math.max(0, Math.min(TIERS.length - 1, Number.isFinite(tier) ? tier : 1));
  return { ...TIERS[i], tier: i };
}

/**
 * 运行时降级判断。
 * samples 是最近若干帧的 dt（毫秒）。返回 true 表示该降档。
 */
export function shouldDowngrade(samples, minFps = 38, minSamples = 45) {
  if (!Array.isArray(samples) || samples.length < minSamples) return false;
  let sum = 0;
  for (const dt of samples) sum += dt;
  const avg = sum / samples.length;
  if (!Number.isFinite(avg) || avg <= 0) return false;
  return 1000 / avg < minFps;
}

/** 帧率采样器：环形缓冲，不分配新数组 */
export function createFrameSampler(capacity = 90) {
  const buf = new Float64Array(capacity);
  let n = 0;
  let i = 0;
  return {
    push(dt) {
      buf[i] = dt;
      i = (i + 1) % capacity;
      if (n < capacity) n += 1;
    },
    get count() { return n; },
    get avg() {
      if (!n) return 0;
      let s = 0;
      for (let k = 0; k < n; k += 1) s += buf[k];
      return s / n;
    },
    get fps() {
      const a = this.avg;
      return a > 0 ? 1000 / a : 0;
    },
    clear() { n = 0; i = 0; },
    toArray() { return Array.from(buf.slice(0, n)); },
  };
}

/** 把档位应用到 THREE 渲染器与阴影光源上（浏览器侧调用） */
export function applyTierToRenderer(THREE, renderer, sun, cfg) {
  if (!renderer) return cfg;
  try {
    renderer.setPixelRatio(Math.min(cfg.maxDpr, (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1) || 1));
  } catch {}
  if (renderer.shadowMap) {
    renderer.shadowMap.enabled = !!cfg.shadows;
    renderer.shadowMap.needsUpdate = true;
  }
  if (sun && sun.shadow) {
    sun.castShadow = !!cfg.shadows;
    const size = cfg.shadowSize;
    if (sun.shadow.mapSize && sun.shadow.mapSize.width !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) {
        sun.shadow.map.dispose?.();
        sun.shadow.map = null;
      }
    }
  }
  return cfg;
}