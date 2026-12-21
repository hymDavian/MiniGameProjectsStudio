# M1-1 地图与镜头接入记录

## 范围与入口

本轮是既有M0工程的增量开发，不是完整重做。保留原菜单、GameApp和输入负责人，首次接入场景使用 `startupMode: "game"`：由玩家点击原菜单开始按钮后等待平台场景运行时就绪，调用enter进入首张地图、读取并校验当前文档，再退出场景渲染层，由现有Canvas适配器消费同一脱离副本。任何时刻不同时呈现场景层和代码玩法层，不保留另一套硬编码地图。

只开发M1-1地图/镜头切片；战斗、城主AI、占点、经济、胜负和正式角色分件仍属于后续任务。D23已确认混合资源路线，本轮地标与角色采用明确的工程演示外观，不把程序化预览当作最终图片资源。正式图片将在M1-A4按同一场景节点绑定，不改变稳定ID。

## 覆盖关系

| 稳定显示对象 | 场景/节点或logicKey | 视觉承接 | 代码职责 |
|---|---|---|---|
| 地图画布、区域地面 | borderlands / terrain、region_* | shape + procedural ground | 从节点变换、颜色和层级绘制，不平行保存地图尺寸 |
| 道路 | borderlands / road_* | shape + procedural road | 消费旋转、尺寸与位置 |
| 主城、矿点、敌哨、敌寨 | borderlands / home、mine、outpost、enemy_keep | shape + procedural building/mine | 读取节点展示与小地图标记；不伪造城主运营、占点或战斗状态 |
| 树木与岩石 | borderlands / tree_*、rock_* | shape + procedural tree/rock | 消费节点；本轮不实现M3可破坏规则 |
| 英雄出生点 | borderlands / player | shape + procedural knight，完整player/collider | 从节点初始化动态英雄，后续位置只属于玩法状态 |
| 镜头初值 | borderlands.camera | 场景原生配置 | 同一主循环实现跟随死区、平滑、缩放、拖动查看与回到英雄 |
| 主菜单、暂停/重开、技能键、目标、小地图 | code_scope | 现有DOM UI，公共GameLayout安全层 | 只读世界状态，发领域指令；小地图位置由同一场景节点派生 |

`presets` 不替代实际实例。当前没有正式场景图片，manifest.resources为空；所有活动可见shape均声明editorPreview。纯碰撞区若新增须显式使用nonvisual标签。建筑碰撞从节点collider读取，不另存几何。

## 数据与可测性约定

- Scene Manifest、入口Scene Document、sceneId/revision/nodeCount在读取时校验；场景来源与消费者身份供只读观察核对。
- 地图宽高、稳定物件变换、初始出生点、基础碰撞及镜头参数只来自当前Scene Document。颜色等程序化参数来自对应editorPreview.params，不能在渲染器重复维护静态布局。
- 英雄移动速度、生命、技能冷却等动态数值仍由现有battle.json配置负责；Scene Document中契约必需的player.moveSpeed仅服务场景原生预览，代码接管后使用全局玩法配置，不宣称修改该原生预览字段会覆盖全局数值。
- 场景资源经runtime.resolveAsset解析；当前无图片不伪造资源路径。
- `scene.integration` 观察消费的sceneId/revision/nodeCount、可见Canvas根数量及交接状态；镜头观察显示真实缩放、跟随/自由模式和可见世界边界。
- 入口加载失败保留可恢复提示，不创建与场景无关的硬编码完整地图兜底。
- M1-1阶段保留原M0输入演练；本轮M1-2以真实清野训练替代无伤输入目标，仍可暂停、返回和重开。地图/清野训练完成不冒充完整RTS战斗胜利。

## M1-2增量（2026-12-15）

当前borderlands文档/清单修订为r2，新增3个隐藏logic-only的wild_spawn出生标记，共20节点。动态野怪只从当前getDocument副本的这些标记派生，不在战斗代码复制固定出生坐标；可见地图与基础碰撞布局不变。铁卫真实战斗、回城/复活与短暂效果属于代码侧，详见 `hero-combat-slice.md`；角色/地标仍是工程外观。

## 王城金矿增量（2026-12-17）

在同一borderlands文档新增home-mine节点（logicKey为home_mine），位于王城附近，初始己方、采用mine预览和独立碰撞；位置、基础视觉与小地图均取该节点。场景修订升至r3，共21节点，清单修订r6。战役读模型建立homeMine，不重用外部mine标识；银脉矿点的位置、中立开局、占领/驻军/反扑和目标判定均保留。工人只从存活且归属己方的矿中派工，来源以mineId稳定绑定并持续复核。无新增图片资源或第二套场景布局；清野演练仍从同一节点显示家矿。

## M1-1历史验收与状态

代码已落地；场景契约、fast语法/模块/JSON检查、同源码release构建与12个关键文件哈希核对通过。首轮568×320、Chrome60诊断任务 `2c0ef54d-5795-406d-9236-875ab0f03759` 的45项操作/断言通过，源摘要为 `f3bff5752abc274eb5f54afd94ddeea7b5d22b78f211adbf77328e64e43bcb41`。

实际观察：场景来源与代码消费者均为borderlands、revision=1、17节点；交接后可见世界Canvas为1；真实向右移动后英雄X=1165、镜头X约1011；两档缩放、小地图定位、拖动自由查看、回到英雄、技能输入演练完成、暂停/继续和返回重开均通过。9个前景操作目标位于安全矩形内，中心命中自身或后代。

以上仅是指定小横屏流程，不替代多视口、同实例真实旋转、配置改值冷启动或正式资源/战斗验收。最终交付以最终工位快照重新绑定的同目标证据为准，不拿旧M0或旧工程摘要冒充当前版本通过。
