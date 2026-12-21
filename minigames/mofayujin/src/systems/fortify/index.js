// @ts-check
/** 防御工事模块入口：墙壁 + 陷阱 + 网格/流场工具。 */
export { buildWall, removeWall, onWallDestroyed } from './walls.js';
export { buildTrap, removeTrap, stepTraps, TRAP_KINDS } from './traps.js';
export {
    GRID, worldToCell, cellToWorld, inBounds, cellKey,
    blockedCells, placementCheck, enemiesOnCell, nudgeEnemiesFromCell, bumpFortify
} from './grid.js';
export { flowFor, flowDirection, pathCostAt, disposeFlow, fortifyConfig } from './flow.js';
