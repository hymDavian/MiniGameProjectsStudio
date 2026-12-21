import { GameLayout } from '../components/layout/GameLayout.js';

let current;
/** One layout owner for DOM, renderers and touch controls; configurable without a host. */
export function getGameLayout() {
  if (!current || current.disposed) {
    const configs = window.__PM_PROJECT_CONFIGS__ || {};
    current = new GameLayout(document.getElementById('app') || document.documentElement,
      configs['src/config/layout.json'] || {});
  }
  return current;
}
