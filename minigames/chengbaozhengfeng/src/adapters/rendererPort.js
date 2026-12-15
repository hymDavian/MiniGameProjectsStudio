/**
 * 引擎无关的渲染适配器约定。实现可使用 DOM、Canvas、Phaser 或 Three.js。
 * 适配器只读 world；系统不得依赖具体适配器。GameApp 统一驱动每帧循环。
 * @template {object} TWorld
 * @typedef {object} RendererPort
 * @property {function(HTMLElement): (void|Promise<void>)} init 创建画布、挂载 DOM 或初始化引擎。
 * @property {function(Readonly<TWorld>, number): void} render 按只读快照渲染；时间单位毫秒。
 * @property {function(number, number): void} resize 处理视口、DPR 与平台顶栏预留。
 * @property {function(): void} dispose 释放纹理、事件和引擎资源。
 *
 * 这是 JSDoc 契约，不提供可实例化的 RendererPort 运行时导出。
 */
export {};
