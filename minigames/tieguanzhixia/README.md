# 游戏模板：开始编码所需的信息

新游戏先读本文件。需求和风格已明确时，下面的入口与接口已足够接通首版；工程索引 `docs/project-index.json` 仅在需要定位其它模块时查询。遇到缺失接口、现有业务代码或编译错误，再针对性读对应源码，不把通读模板当作编码前置。本文不替代用户明确要求或平台规范。

## 入口与首批修改

- `index.html` 提供 `#app`，通过 `src/boot.js` 预加载配置后导入 `src/main.js`。当前只是占位页，不是可玩游戏。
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
| `src/adapters/canvas2dRendererAdapter.js` / `Canvas2dRendererAdapter` | `new Canvas2dRendererAdapter((ctx, world, view) => ...)`，只读状态作画；`view` 含完整 `width/height`、四边 `insets`、`safeRect` 和 `deltaMs`。背景/世界铺满；HUD、按钮的绘制与点击命中共用 `safeRect`（CSS 像素，不乘 DPR）。`topInsetPx` 仅为顶部兼容别名，不再固定 100px。 |
| `src/runtime/gameLayout.js` / `getGameLayout` | 已在 boot 首屏初始化，GameApp 自动同步 renderer；DOM、WebGL 或输入层调用 `getGameLayout()` 复用。`getSnapshot()` 为游戏根布局；`forElement(child)` 将同一个安全矩形换算至子容器；`subscribe(fn)` 返回取消函数。禁止再建一套安全区来源。 |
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

玩家可见的自定义文本走平台 SDK `pm-sensitive-filter`，不要在项目里放词表，也不要从旧模板或 Skill 复制 `sensitiveWords.js`。安装该 SDK 后，从 `src/` 下的代码调用它写入的 `src/services/SensitiveWordService.js`：

```js
import { sensitiveWord } from './services/SensitiveWordService.js'
const result = sensitiveWord.validate(text, { scene: 'nickname', required: true })
```

未通过时只用 `result.message` 提示玩家，不要展示命中词。

## 首屏即有安全布局

制作任何游戏时，背景/世界覆盖完整区域；关键文字、菜单、暂停/重玩按钮、摇杆与其真实触摸区域放在安全交互层。DOM 可直接这样接线（容器由现有游戏提供）：

```css
.game-hud-safe {
  position: absolute;
  top: 16px; top: var(--pm-ui-top, 16px);
  right: 16px; right: var(--pm-ui-right, 16px);
  bottom: 16px; bottom: var(--pm-ui-bottom, 16px);
  left: 16px; left: var(--pm-ui-left, 16px);
  pointer-events: none;
}
.game-hud-safe button, .game-hud-safe .touch-control { pointer-events: auto; }
```

控件在该层内用普通局部坐标排布；子控件不要再次加相同安全区。背景不放进这个层，也不给根节点/Canvas 整体 padding。菜单内容较多或横屏高度很小时重排、折叠次要内容或让菜单内容滚动，保留主要操作尺寸。

`src/config/layout.json` 可按玩法调整设计间距。默认按实际容器选择手机竖屏（上56/右16/下28/左16）、手机横屏（16/56/28/56）、平板四边24、电脑四边16，单位 CSS px。这是可调的设计保护策略，不代表测得了摄像头尺寸。浏览器标准安全区和可选明确注入的四边值只作增强，逐边取最大值、不重复相加；无乐园环境、无 env 能力也能工作。不要再读取旧 `--pm-header-top` 或写死“55+45”。

新增 HUD/菜单或修复遮挡时按 `mobile-web-compat` 检查手机横竖屏、平板、电脑的布局与实际点击。已有本模块时直接复用；存量项目缺少统一布局时可用 `resource.feedback.search/prepare` 检索“跨设备游戏安全布局”，不要另装 SDK 或重写游戏。

## 检查、试玩与完成

新项目为 JavaScript 直接模式，保存后自动预览，无需编译。`project.check` 执行真实语法、模块引用和配置检查，不能代替试玩。需要 npm/旧设备转换的项目可保留构建模式。

预览自测扩展点是 `src/self-test/projectSelfTestContract.js`：已有 `app.ready` 和 `app.root` 只表示页面就绪，不能证明玩法成功。随着核心玩法接入，补真实状态观察、输入动作和稳定 UI 目标；保留 `src/runtime/selfTestAdapter.js` 平台桥接。验证进入、核心动作、结束或阶段反馈、重玩，再交付可打开的预览；编译通过不等于试玩通过。

`RendererPort` / `SystemPort` 是 JSDoc 约定，不是运行时构造器；实现具有对应方法的对象即可。SDK 可附带 `.d.ts` / `.d.mts` 保持旧 TS 消费者的接口信息，类型声明不会触发游戏构建。
