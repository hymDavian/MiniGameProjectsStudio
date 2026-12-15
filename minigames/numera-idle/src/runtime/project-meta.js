// 构建期项目元信息；本地无平台注入时回退到 project-meta.json。
const meta = (typeof window !== "undefined" && window.__PM_PROJECT_CONFIGS__?.["src/runtime/project-meta.json"])
  || { projectId: "numera-idle-local", runtimeServices: {} };
export default meta;
