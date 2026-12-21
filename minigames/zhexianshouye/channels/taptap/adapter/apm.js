/**
 * 替换业务 src/runtime/apm.js：TapTap 包不上报 233 APM。
 * 导出名与业务模块保持一致，避免 main.js 的具名导入在打包期报 missing export。
 */
export function initAPM() {}
export function setUser() {}
export function track() {}
export function trackLevelStart() {}
export function trackLevelComplete() {}
export function trackLevelFail() {}
export function trackStage() {}
export function markContentReady() {}