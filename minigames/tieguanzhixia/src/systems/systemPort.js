/**
 * 玩法系统约定：经 store.mutate 修改世界，使用 EventBus 收发指令；不操作 DOM、画布或引擎。
 * 配置取自 src/config/*.json；空间查询使用 spatialHash.js，热路径复用 objectPool.js。
 * @template {object} TWorld
 * @typedef {object} SystemContext
 * @property {import('../core/store.js').Store<TWorld>} store
 * @property {import('../core/eventBus.js').EventBus} events
 * @property {import('../core/stateMachine.js').StateMachine} state
 */
/**
 * @template {object} TWorld
 * @typedef {object} SystemPort
 * @property {string} id 唯一的小驼峰系统标识。
 * @property {function(SystemContext<TWorld>): void} init 注册事件并保存清理函数。
 * @property {function(number): void} update GameApp 在 playing 等状态调用，单位毫秒。
 * @property {function(): void} teardown 释放订阅及内部资源，必须与 init 成对。
 *
 * 这是 JSDoc 契约，不提供可实例化的 SystemPort 运行时导出。
 */
export {};
