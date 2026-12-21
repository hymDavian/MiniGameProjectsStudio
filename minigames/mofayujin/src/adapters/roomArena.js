/**
 * 探险房间战斗的「中央舞台」。
 * 世界坐标固定为 1920×1080（与 EmberRenderer 的 W/H 一致，经 matrix 缩放对齐 UI）。
 * 房间逻辑坐标是 960×540；所有单位、血条与特效只映射到这块不被上下 UI 遮挡的矩形内。
 */
export const ROOM_ARENA = Object.freeze({ x: 160, y: 340, w: 1600, h: 450 });
export const ROOM_SIZE = Object.freeze({ width: 960, height: 540 });

/**
 * 房间坐标 → 舞台坐标。越界一律钳到舞台内，保证单位永远出现在可见区域。
 * 返回 scale 供特效半径等比缩放。
 */
export function roomArenaPoint(x, y, room = {}) {
  const w = Number.isFinite(room && room.width) && room.width > 0 ? room.width : ROOM_SIZE.width;
  const h = Number.isFinite(room && room.height) && room.height > 0 ? room.height : ROOM_SIZE.height;
  const sx = ROOM_ARENA.w / w;
  const sy = ROOM_ARENA.h / h;
  const px = Number(x) || 0;
  const py = Number(y) || 0;
  const clampTo = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  return {
    x: clampTo(ROOM_ARENA.x + px * sx, ROOM_ARENA.x, ROOM_ARENA.x + ROOM_ARENA.w),
    y: clampTo(ROOM_ARENA.y + py * sy, ROOM_ARENA.y, ROOM_ARENA.y + ROOM_ARENA.h),
    scale: Math.min(sx, sy)
  };
}
