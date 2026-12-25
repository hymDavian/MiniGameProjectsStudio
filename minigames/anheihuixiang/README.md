# 《暗黑回响》

现行设计与任务入口见 [`docs/README.md`](docs/README.md)。V2.0 第一批任务是阶段 A 稳定基线，见 [`docs/design/v2-task-01-stable-baseline.md`](docs/design/v2-task-01-stable-baseline.md)。

## 工程模板：开始编码所需的信息

新游戏先读本文件。需求和风格已明确时，下面的入口与接口已足够接通首版；工程索引 `docs/project-index.json` 仅在需要定位其它模块时查询。遇到缺失接口、现有业务代码或编译错误，再针对性读对应源码，不把通读模板当作编码前置。本文不替代用户明确要求或平台规范。

## 入口与首批修改

- `index.html` 提供 `#app`，通过 `src/boot.js` 预加载配置后导入 `src/main.js`。当前已是可玩的四职业地牢游戏，不是占位页。
- `src/main.js` 保留现有 APM 最先导入、游戏标题、素材注册和预览自测注册。移除 `#app` 内占位内容，为游戏区域和 UI 创建挂载点；游戏区域必须有实际宽高。
- 入口只组装 `GameApp`、玩法系统、渲染与 UI。先接主要操作、玩法反馈和最小 UI，保存后查看首次自动预览；结束/阶段目标、重玩与其它明确需求随后在可运行版本上补齐。
- 业务文件按职责放入 `src/systems/`、`src/adapters/`、`src/ui/game/`；可调玩法数值放 `src/config/*.json`。无需先建通用框架或完整数值体系。

## 已有接口，可直接使用

| 文件 / 导出 | 必要用法 |
|---|---|
| `src/core/gameApp.js` / `GameApp` | `new GameApp({ host, initialWorld, renderer })`；`addSystem(system)` 在 `start()` 前调用；`await start()`；退出时 `destroy()`。它持有 `store`、`events`、`state`，并管理唯一主循环、尺寸变化和预览暂停。 |
| `src/systems/systemPort.js` / `SystemPort` 对象约定 | 实现 `id`、`init(ctx)`、`update(deltaMs)`、`teardown()`。`ctx` 为 `{ store, events, state }`；`deltaMs` 单位毫秒。系统处理输入指令和玩法，不能操作 DOM/canvas。 |
| `src/core/store.js` / `Store` | `get()` 读取状态；仅玩法系统通过 `mutate(draft => ...)` 写入；`subscribe(listener)` 返回取消订阅函数。 |
| `src/core/eventBus.js` / `EventBus` | 输入/UI 用 `emit('域:动作', payload)` 发指令，系统用 `on(event, handler)` 接收；`on` 返回取消函数。监听与订阅在退出时清理。 |
| `src/core/stateMachine.js` / `StateMachine` | 状态为 `loading/menu/playing/paused/gameOver/result`；用 `setState(next)` 切换、`is(state)` 判断。只有 `playing` 更新玩法。启动初态为 `loading`，启动后显式进入 `playing` 或菜单。结束可进入 `gameOver/result`，重玩重置业务状态后进入 `playing`。 |
| `src/adapters/canvas2dRendererAdapter.js` / `Canvas2dRendererAdapter` | `new Canvas2dRendererAdapter((ctx, world, view) => ...)`，只读状态作画；`view` 含 `width/height/topInsetPx/deltaMs`。背景铺满，角色与 HUD 避开 `topInsetPx`，不要自行另开主循环。 |
| `src/adapters/rendererPort.js` / `RendererPort` 对象约定 | 自定义渲染实现 `init(host)`、`render(world, deltaMs)`、`resize(width, height)`、`dispose()`。DOM 默认实现见 `src/adapters/domRendererAdapter.js`；特殊引擎需要时才查专项说明。 |
| `src/ui/componentBase.js` / `UiComponent` | 子类实现 `createElement()` 与 `render()`；构造 `super('game.hud', initialState)`；`mount(parent)`、`setState(patch)`、`destroy()`。UI 只读业务状态，通过事件发指令；清理函数放 `disposers`。样式用 CSS 类与主题变量。 |

入口接线顺序（`host/initialWorld/renderer/playSystem` 是本游戏创建的对象）：

```js
const app = new GameApp({ host, initialWorld, renderer })
app.addSystem(playSystem)
await app.start()
app.state.setState('playing')
```

触摸/键盘监听位于输入、UI 或渲染接入层，向系统发事件；配置字段可能是原始值或 `{ value: ... }`，按实际配置取值。素材使用现有注册与清单接口，资源就绪后再使用。大量实体查询、池化、音频、云存档、联机等只有接入时才读对应文件，位置见工程索引。

## 检查、试玩与完成

新项目为 JavaScript 直接模式，保存后自动预览，无需编译。`project.check` 执行真实语法、模块引用和配置检查，不能代替试玩。需要 npm/旧设备转换的项目可保留构建模式。

预览自测扩展点是 `src/self-test/projectSelfTestContract.js`：已有 `app.ready` 和 `app.root` 只表示页面就绪，不能证明玩法成功。随着核心玩法接入，补真实状态观察、输入动作和稳定 UI 目标；保留 `src/runtime/selfTestAdapter.js` 平台桥接。验证进入、核心动作、结束或阶段反馈、重玩，再交付可打开的预览；编译通过不等于试玩通过。

`RendererPort` / `SystemPort` 是 JSDoc 约定，不是运行时构造器；实现具有对应方法的对象即可。SDK 可附带 `.d.ts` / `.d.mts` 保持旧 TS 消费者的接口信息，类型声明不会触发游戏构建。
