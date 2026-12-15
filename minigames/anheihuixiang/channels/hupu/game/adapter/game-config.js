const raw = (typeof window !== 'undefined' && window.__PM_PROJECT_CONFIGS__
  && window.__PM_PROJECT_CONFIGS__['src/config/game.json']) || {};

export default { ...raw };