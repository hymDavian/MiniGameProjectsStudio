export function resolveGiftClientId() { return ''; }
export function isGiftServiceConfigured() { return false; }
export function normalizeGiftCode(raw) { return String(raw || '').trim().toUpperCase(); }
export async function redeemGiftCode() {
  return { ok: false, message: '虎扑版暂不支持礼包码兑换。' };
}