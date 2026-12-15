/**
 * 配置容器兜底：作为入口第一个副作用导入。
 * 若其它模块在 boot.js 主体执行前就读取 project-meta，
 * 这里先建立容器，避免读到 undefined 导致整页停在加载页。
 */
if (typeof window !== "undefined") {
    window.__PM_PROJECT_CONFIGS__ = window.__PM_PROJECT_CONFIGS__ || Object.create(null);
}
