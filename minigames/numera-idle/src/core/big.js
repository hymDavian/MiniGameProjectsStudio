/**
 * 大数系统：尾数 mantissa ∈ [1, 10)，指数 exponent 为整数（十进制幂）。
 * 全链路（成本/产出/阈值/存档/比较）统一使用本表示，避免后期浮点失真。
 * 结构 { m: number, e: number }，序列化时可直接 JSON。
 */

export const ZERO = { m: 0, e: 0 };

function norm(v) {
  let { m, e } = v;
  if (!isFinite(m) || m <= 0) return { m: 0, e: 0 };
  if (m >= 10) {
    while (m >= 10) { m /= 10; e += 1; }
  } else if (m > 0 && m < 1) {
    while (m < 1) { m *= 10; e -= 1; }
  }
  return { m, e };
}

/** 由普通 JS 数构造大数；0 返回 ZERO。 */
export function bn(value) {
  if (value == null || isNaN(value) || value <= 0) return { ...ZERO };
  if (!isFinite(value)) return { m: 9.999999, e: 9999 };
  const e = Math.floor(Math.log10(value));
  const m = value / Math.pow(10, e);
  return norm({ m, e });
}

export function bnZero() { return { ...ZERO }; }
export function bnClone(v) { return { m: v.m, e: v.e }; }
export function isZero(v) { return !v || v.m === 0; }

export function bnAdd(a, b) {
  if (isZero(a)) return bnClone(b);
  if (isZero(b)) return bnClone(a);
  // 对齐到较高指数
  const [lo, hi] = a.e <= b.e ? [a, b] : [b, a];
  const diff = hi.e - lo.e;
  const m = hi.m + lo.m / Math.pow(10, diff);
  return norm({ m, e: hi.e });
}

export function bnMul(a, k) {
  if (isZero(a) || k === 0) return { ...ZERO };
  return norm({ m: a.m * k, e: a.e });
}

export function bnMulB(a, b) {
  if (isZero(a) || isZero(b)) return { ...ZERO };
  return norm({ m: a.m * b.m, e: a.e + b.e });
}

export function bnDiv(a, b) {
  if (isZero(a)) return { ...ZERO };
  if (isZero(b)) return { m: 9.999999, e: 9999 };
  return norm({ m: a.m / b.m, e: a.e - b.e });
}

/** a - b；a < b 时返回 0（资源扣减用，不允许负值）。 */
export function bnSub(a, b) {
  if (isZero(a) || bnLe(a, b)) return { ...ZERO };
  // 对齐指数后尾数相减
  const diff = a.e - b.e;
  const bm = b.m / Math.pow(10, diff);
  let m = a.m - bm;
  let e = a.e;
  if (m < 1) { m *= 10; e -= 1; }
  return norm({ m, e });
}

/** a < b */
export function bnLt(a, b) { return bnCmp(a, b) < 0; }
export function bnGt(a, b) { return bnCmp(a, b) > 0; }
export function bnLe(a, b) { return bnCmp(a, b) <= 0; }

export function bnCmp(a, b) {
  if (isZero(a) && isZero(b)) return 0;
  if (isZero(a)) return -1;
  if (isZero(b)) return 1;
  if (a.e !== b.e) return a.e < b.e ? -1 : 1;
  return a.m < b.m ? -1 : a.m > b.m ? 1 : 0;
}

/** 取以 10 为底的对数（数值内核转生曲线用）。 */
export function bnLog10(a) {
  if (isZero(a)) return -Infinity;
  return a.e + Math.log10(a.m);
}

/** 10^x，x 可为小数。 */
export function bnPow10(x) {
  if (!isFinite(x)) return { m: 9.999999, e: 9999 };
  const e = Math.floor(x);
  const m = Math.pow(10, x - e);
  return norm({ m, e });
}

/** 等比求和：成本(n) = base * growth^n；买 k 个总价 = base * growth^level * (growth^k - 1)/(growth - 1) */
export function geometricCost(base, growth, level, count) {
  if (count <= 0) return { ...ZERO };
  if (Math.abs(growth - 1) < 1e-9) return bnMul(base, count);
  const first = bnMul(base, Math.pow(growth, level));
  const ratio = (Math.pow(growth, count) - 1) / (growth - 1);
  return bnMul(first, ratio);
}

const SUFFIX = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];

/** 显示格式化：带后缀档位，超出退科学计数法。 */
export function bnFormat(v, digits = 2) {
  if (isZero(v)) return "0";
  const log = v.e + Math.log10(v.m);
  if (log < 3) {
    const num = v.m * Math.pow(10, v.e);
    return num >= 100 ? Math.floor(num).toString() : num.toFixed(digits);
  }
  const tier = Math.floor(log / 3);
  if (tier < SUFFIX.length) {
    const scaled = v.m * Math.pow(10, v.e - tier * 3);
    return `${scaled.toFixed(digits)}${SUFFIX[tier]}`;
  }
  return `${v.m.toFixed(2)}e${v.e}`;
}

/** 仅用于数值自检：转回浮点（可能溢出，谨慎使用）。 */
export function bnToNumber(v) {
  if (isZero(v)) return 0;
  return v.m * Math.pow(10, v.e);
}
