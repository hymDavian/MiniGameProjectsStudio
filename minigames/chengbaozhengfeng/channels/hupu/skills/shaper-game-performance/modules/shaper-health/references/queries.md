# 诊断查询

将查询参数保存为 JSON 文件，在项目根目录执行：

```sh
npx @hupu-tech/shaper-legacy@latest diagnostics search search.json
npx @hupu-tech/shaper-legacy@latest diagnostics timeline timeline.json
npx @hupu-tech/shaper-legacy@latest diagnostics record record.json
npx @hupu-tech/shaper-legacy@latest diagnostics profile profile.json
```

CLI 读取当前项目的服务地址、绑定和授权。可加 `--workspace <项目绝对路径>`。

## 选择第一条查询

| 要找什么 | dataset | query |
| --- | --- | --- |
| 主线程长任务 | `spans` | `span.op:ui.long_task AND span.duration:>500ms` |
| 浏览器长动画帧 | `spans` | `span.op:ui.long_animation_frame` |
| HTTP 失败状态 | `spans` | `span.op:http.client AND http.response.status_code:>=400` |
| 晚更新的画面 | `events` | `event.type:frame_interval AND event.value:>250` |
| 确认白屏 | `events` | `event.type:blank_screen AND event.state:confirmed` |
| 首屏或交互观测 | `events` | `event.type:measurement AND event.name:[FCP,LCP,INP]` |
| 运行错误 | `events` | `event.type:js_error` |

根据专项选择第一条查询。把示例时间替换成问题的实际范围。

```json
{"dataset":"spans","query":"span.op:ui.long_task AND span.duration:>500ms","statsPeriod":"24h","sort":"-span.duration","per_page":10}
```

- `query` 支持 `字段:值`、`字段:[值1,值2]`、数字比较、`AND`、`OR`、括号、`!字段:值` 和 `has:字段`。相邻条件默认 AND。含空格的字符串用双引号。
- `span.duration` 用毫秒，可在比较值后写 `ms`、`s`、`m` 或 `h`。数字观测 `event.value` 的单位见 `event.unit`。处理 FCP、LCP、INP 和 rAF 时用毫秒数。
- `field` 省略时返回默认字段，包括 `id`、`timestamp`、`visit.id` 和 `profile.id`。可指定 1–20 列。排序列必须在返回字段中，`-` 表示降序。收到 `UNKNOWN_FIELD` 时按返回建议调整。
- `field` 可以选 `count()`、`count_unique(visit.id)`、`p95(span.duration)` 等聚合，普通字段就是分组键。统计只覆盖采集记录。看板指标使用看板的统计口径。

## 查这次访问

把搜索结果的 `visit.id` 作为 `visitId` 传给时间线。时间线按发生时间排序，可以筛同一个 `document.id`，以及所需的 `event.type` 或 `span.op`。

```json
{"visitId":"从搜索结果复制 visit.id","query":"event.type:[frame_interval,visibility_change] OR span.op:[ui.long_task,ui.long_animation_frame]","statsPeriod":"24h","per_page":30}
```

页面相对时间 `start_offset` 和 `end_offset` 只在同一文档内比较。看 `meta.coverage`、页面可见性和数据缺口，再判断记录能否解释同一次异常。

打开详情时，将响应的 `links[id]` 原样保存到 `record.json`，运行 `npx @hupu-tech/shaper-legacy@latest diagnostics record record.json`。

有 `profile.id` 时可以打开调用采样。输入 `{"id":"真实采样 ID","statsPeriod":"24h"}`，窗口覆盖采样的实际时间。核对同一文档、版本、构建和采样窗，沿 `trace.samples` 的 `stackId` 查 `trace.stacks` 和 `trace.frames`。只用异常窗内的采样归因。

## 时间与翻页

用 `start` 和 `end` 指定绝对时间，或用 `statsPeriod` 指定相对时间，最长 7 天。收到 `meta.nextCursor` 时保留原参数并传 `cursor`。超时就缩小时间范围。空结果和 `meta.complete` 只说明查询结果，采集有无缺口见覆盖信息。
