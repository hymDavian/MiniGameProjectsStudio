/** Shared port to the early, ES5-compatible startup screen (no engine dependency). */
export function loadingPort() {
    return typeof window !== 'undefined' ? window.__DE_LOADING__ || null : null;
}
export function beginLoading(label) { return loadingPort()?.begin(label); }
export function setLoadingStage(label) { loadingPort()?.stage(label); }
export function startLoadingTask(id, label, stage = 'assets', required = false) {
    return loadingPort()?.start(id, label, stage, required) || null;
}
export function updateLoadingTask(token, loaded, total) { if (token) loadingPort()?.progress(token, loaded, total); }
export function finishLoadingTask(token) { if (token) loadingPort()?.done(token); }
export function failLoadingTask(token, message) { if (token) loadingPort()?.fail(token, message); }
export function failLoading(message) { loadingPort()?.error(message); }
export function completeLoading() { return loadingPort()?.complete() !== false; }
export function isLoadingBlocking() { return loadingPort()?.isBlocking() === true; }
export function loadingSnapshot() { return loadingPort()?.snapshot() || { active: false, blocking: false, ready: false }; }
export function subscribeLoading(listener) { return loadingPort()?.subscribe(listener) || (() => {}); }
export function openLoadingDetails() { loadingPort()?.details(); }
