/** 载具：上船 / 下船 / 毁坏后就近卸载（无落脚点则死亡） */
import * as Terrain from './TerrainKit.js';

export function makeBoat(id, x, z) {
  return {
    id,
    kind: 'vehicle',
    vehicleType: 'boat',
    name: '小船',
    x,
    z,
    hp: 90,
    maxHp: 90,
    atk: 0,
    def: 3,
    asp: 1,
    armor: 'medium',
    alive: true,
    amphibious: true,
    waterOnly: true,
    cargo: [],
    capacity: 3,
    tx: null,
    tz: null,
    stunUntil: 0,
    slowUntil: 0,
    slowMul: 1,
    color: 0x8d6e63,
  };
}

export function aliveVehicles(state) {
  return (state.vehicles || []).filter((v) => v.alive);
}

export function findVehicle(state, id) {
  return aliveVehicles(state).find((v) => v.id === id) || null;
}

/** 主控对象：若英雄在船上则返回船 */
export function controlUnit(state) {
  const sel = state.selected;
  const boat = findVehicle(state, sel);
  if (boat) return boat;
  const h = state.heroes?.[sel];
  if (h?.vehicleId) return findVehicle(state, h.vehicleId) || h;
  return h || null;
}

export function heroOnVehicle(state, hero) {
  if (!hero?.vehicleId) return null;
  return findVehicle(state, hero.vehicleId);
}

/** 陆地单位可站立的最近格（BFS） */
export function findLandSpot(terrain, x, z, maxR = 10, preferSide = null) {
  if (!terrain) return null;
  const W = terrain.W;
  const H = terrain.H;
  const sx = Math.floor(x);
  const sz = Math.floor(z);
  const riverAx = Number.isFinite(terrain.riverAx) ? terrain.riverAx : null;
  const seen = new Set();
  const q = [[sx, sz, 0]];
  seen.add(`${sx},${sz}`);
  // 渡河下船：优先朝当前岸别搜，避免船已靠东岸却踩回西岸
  let dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (preferSide === 'east') dirs = [[1, 0], [1, 1], [1, -1], [0, 1], [0, -1], [-1, 0], [-1, 1], [-1, -1]];
  else if (preferSide === 'west') dirs = [[-1, 0], [-1, 1], [-1, -1], [0, 1], [0, -1], [1, 0], [1, 1], [1, -1]];
  while (q.length) {
    const [cx, cz, d] = q.shift();
    if (d > maxR) continue;
    if (cx >= 0 && cz >= 0 && cx < W && cz < H) {
      const t = Terrain.tileAt(terrain, cx + 0.5, cz + 0.5);
      if (t === Terrain.TILE.LAND) {
        if (preferSide && riverAx != null) {
          const east = cx + 0.5 >= riverAx;
          if (preferSide === 'east' && !east) {
            /* keep searching */
          } else if (preferSide === 'west' && east) {
            /* keep searching */
          } else {
            return { x: cx + 0.5, z: cz + 0.5 };
          }
        } else {
          return { x: cx + 0.5, z: cz + 0.5 };
        }
      }
    }
    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      const key = `${nx},${nz}`;
      if (seen.has(key)) continue;
      seen.add(key);
      q.push([nx, nz, d + 1]);
    }
  }
  // 偏好岸别找不到时回退任意陆地
  if (preferSide) return findLandSpot(terrain, x, z, maxR, null);
  return null;
}

/** 与 logic.config.interactRadius 对齐：岸边提示出现即可上船 */
export const BOARD_RADIUS = 2.5;

export function boardRadius() {
  return BOARD_RADIUS;
}

export function canBoard(state, vehicle, hero) {
  if (!vehicle?.alive || vehicle.kind !== 'vehicle') return false;
  if (!hero?.alive || hero.downed || hero.vehicleId) return false;
  if ((vehicle.cargo?.length || 0) >= (vehicle.capacity || 1)) return false;
  return Math.hypot(hero.x - vehicle.x, hero.z - vehicle.z) <= BOARD_RADIUS + 0.05;
}

export function boardVehicle(state, vehicle, hero, helpers) {
  if (!canBoard(state, vehicle, hero)) return false;
  vehicle.cargo = vehicle.cargo || [];
  vehicle.cargo.push(hero.id);
  hero.vehicleId = vehicle.id;
  hero.tx = vehicle.x;
  hero.tz = vehicle.z;
  hero.targetId = null;
  hero.x = vehicle.x;
  hero.z = vehicle.z;
  helpers?.pushLog?.(state, `${hero.name} 登上${vehicle.name}`);
  helpers?.event?.(state, 'board', vehicle.x, vehicle.z, { hero: hero.id, vehicle: vehicle.id });
  return true;
}

export function disembarkVehicle(state, vehicle, hero, helpers) {
  if (!vehicle || !hero || hero.vehicleId !== vehicle.id) return false;
  const riverAx = state.terrain?.riverAx
    ?? state.mapBlueprint?.barriers?.find((b) => b.kind === 'river')?.anchor?.x;
  const preferSide = Number.isFinite(riverAx)
    ? (vehicle.x >= riverAx ? 'east' : 'west')
    : null;
  const spot = findLandSpot(state.terrain, vehicle.x, vehicle.z, 6, preferSide);
  if (!spot) {
    helpers?.pushLog?.(state, '附近没有可下船的陆地');
    return false;
  }
  vehicle.cargo = (vehicle.cargo || []).filter((id) => id !== hero.id);
  hero.vehicleId = null;
  hero.x = spot.x;
  hero.z = spot.z;
  hero.tx = spot.x;
  hero.tz = spot.z;
  hero.y = Terrain.heightAt(state.terrain, hero.x, hero.z);
  helpers?.pushLog?.(state, `${hero.name} 下船登岸`);
  helpers?.event?.(state, 'disembark', hero.x, hero.z, { hero: hero.id, vehicle: vehicle.id });
  return true;
}

export function disembarkAll(state, vehicle, helpers) {
  if (!vehicle) return;
  for (const id of [...(vehicle.cargo || [])]) {
    const h = state.heroes[id];
    if (h) disembarkVehicle(state, vehicle, h, helpers);
  }
}

/**
 * 载具被毁：乘客落到最近陆地；找不到则直接死亡（如海中炸船）
 */
export function destroyVehicle(state, vehicle, helpers) {
  if (!vehicle) return;
  // 允许外部已将 alive=false（如 dealDamage）后再做卸载结算
  vehicle.alive = false;
  const cargo = [...(vehicle.cargo || [])];
  vehicle.cargo = [];
  helpers?.pushLog?.(state, `${vehicle.name} 被摧毁！`);
  helpers?.event?.(state, 'vehicle_wreck', vehicle.x, vehicle.z, { vehicle: vehicle.id });

  for (const hid of cargo) {
    const h = state.heroes[hid];
    if (!h) continue;
    h.vehicleId = null;
    // 仅紧靠岸边（约 1.6 格内）才能跳帮；深水炸船直接死亡
    const spot = findLandSpot(state.terrain, vehicle.x, vehicle.z, vehicle.waterOnly ? 1 : 8);
    if (!spot) {
      h.hp = 0;
      h.alive = false;
      h.downed = false;
      h.targetId = null;
      helpers?.pushLog?.(state, `${h.name} 坠入水中身亡`);
      helpers?.event?.(state, 'drown', vehicle.x, vehicle.z, { hero: h.id });
    } else {
      h.x = spot.x;
      h.z = spot.z;
      h.tx = spot.x;
      h.tz = spot.z;
      h.y = Terrain.heightAt(state.terrain, h.x, h.z);
      helpers?.pushLog?.(state, `${h.name} 从残骸跳上陆地`);
      helpers?.event?.(state, 'eject', h.x, h.z, { hero: h.id });
    }
  }

  state.vehicles = (state.vehicles || []).filter((v) => v.alive);
}

export function syncCargoPositions(state) {
  for (const v of aliveVehicles(state)) {
    let i = 0;
    for (const hid of v.cargo || []) {
      const h = state.heroes[hid];
      if (!h) continue;
      const ang = i * 0.9;
      h.x = v.x + Math.cos(ang) * 0.15;
      h.z = v.z + Math.sin(ang) * 0.15;
      h.y = Terrain.heightAt(state.terrain, v.x, v.z) + 0.15;
      h.tx = v.x;
      h.tz = v.z;
      i++;
    }
  }
}

export function spawnBoatNearDock(state, dock, helpers) {
  if (!dock) return null;
  const boat = makeBoat('boat1', dock.x + 1.6, dock.z);
  // 尽量落在靠岸水域（近一点方便岸边上船）；河心随地图缩放，勿写死 x=28
  const riverAx = state.terrain?.riverAx
    ?? state.mapBlueprint?.barriers?.find((b) => b.kind === 'river')?.anchor?.x
    ?? (state.terrain?.W ? 28 * (state.terrain.W / 48) : 28);
  const tryPts = [
    [dock.x + 1.4, dock.z],
    [dock.x + 1.6, dock.z + 0.8],
    [dock.x + 1.6, dock.z - 0.8],
    [dock.x + 2.0, dock.z],
    [dock.x + 2.8, dock.z],
    [riverAx - 1.2, dock.z],
    [riverAx - 0.6, dock.z],
    [riverAx - 1.2, dock.z + 1],
    [riverAx - 1.2, dock.z - 1],
  ];
  for (const [x, z] of tryPts) {
    if (Terrain.tileAt(state.terrain, x, z) === Terrain.TILE.WATER) {
      boat.x = x;
      boat.z = z;
      break;
    }
  }
  state.vehicles = state.vehicles || [];
  state.vehicles.push(boat);
  helpers?.pushLog?.(state, '船坞修好，小船可用');
  helpers?.event?.(state, 'boat_spawn', boat.x, boat.z, { boatId: boat.id });
  return boat;
}
