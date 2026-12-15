import meta from "./project-meta.js";

function resolveProjectId() {
  try {
    if (window.__PROJECT_ID__) return String(window.__PROJECT_ID__);
  } catch { /* 忽略注入失败 */ }
  return meta?.projectId ? String(meta.projectId) : "numera-idle-local";
}

export const PROJECT_ID = resolveProjectId();
try { window.__PROJECT_ID__ = PROJECT_ID; } catch { /* 不可写时静默 */ }
export function getProjectId() { return PROJECT_ID; }
