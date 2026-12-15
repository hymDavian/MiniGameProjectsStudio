# 怪物模型视觉升级：当前状态（2026-11-16）

## 已采用的骷髅测试模型

用户上传并确认动作的骷髅模型已纳入项目：

- 文件：`public/models/monster-skeleton-c1.glb`（源上传名 `unit__kulou__c1_anim_normal.glb`）
- 约 4,500 三角面，单个蒙皮网格，约 1.6 世界单位高，脚底在 y=0，正面朝 +Z
- Unity 侧动作：`idle`（0–72 帧）、`walk`（0–24 帧）、`attack`（0–20 帧），根节点 `LW_Humanoid`
- 外观：暗黑写实骷髅战士，带剑、盾、背弓和箭袋，装备随蒙皮移动
- 无平台模型创作记录，因此平台绑骨/动作库不能直接重定向；游戏直接播放 GLB 内烘焙片段

接入配置：

- `src/game/monsterModels.js` 的 `skeleton` 模型路径已指向上述 GLB
- `front: '+z'`，目标高度 2.0，动作映射 `idle` / `walk` / `attack`
- 普通怪 `skeleton`、`bone_archer` 复用该模型；Boss `azrael` 使用同一模型放大
- 原程序化低模保留为加载失败或必需动作缺失时的回退

## 本轮验证证据

- 浏览器真实流程：创建圣骑士角色、进入第 1 层、近距离放置骷髅、等待模型加载、触发一次攻击。
- 结果：6/6 检查通过；模型实例存在且可见，`root.visible=true`、`model.visible=true`、原低模身体已隐藏，脚底 y=0，高度约 2.0，攻击序号已递增。
- 游戏内截图可见真实骷髅外观和攻击预备姿态；未见黑块、贴图缺失、明显漂浮或镜头异常。
- 该模型的独立视觉结论仍为 `unverified`（低分辨率俯视截图不足以精细评价贴图与动作全周期），不能把本次截图当作完整动画验收。

## 追加接入：7 个基于图片生成的怪物模型

用户上传的 7 个 GLB 已全部导入并接入。每个模型约 4,500 三角面、1 个材质、3 张贴图，均含 `idle` 3.00s、`walk` 1.00s、`attack` 0.83s，正面统一校准为 `+Z`。

| 模型文件 | 接入怪物键 | 视觉尺寸 |
| --- | --- | --- |
| public/models/unit-gargoyle-brute.glb | fallen、brute | 蛮兽 2.6 高；堕落者按 0.52 缩小 |
| public/models/unit-zombie-ogre.glb | zombie | 2.15 高 |
| public/models/unit-goat-demon.glb | goatman、shaman，Boss charon 放大 | 2.1 高 |
| public/models/unit-hooded-archer.glb | cultist、archer、wraith | 1.95 高 |
| public/models/unit-giant-spider.glb | spider | 2.4 长 |
| public/models/unit-hellhound.glb | hellhound | 2.0 长 |
| public/models/unit-treant-elder.glb | treant，Boss grove 放大 | 3.0 高 |

浏览器真实流程验证（创建角色进入第 1 层，同屏放置 8 个代表怪物并等待加载）：

- 8/8 模型实例创建成功，`dataset.monsterModels=8`；
- 8 个实例均为 `root.visible=true`、`model.visible=true`，原低模身体已隐藏；
- 实例包围盒高度约 1.4–2.6，骷髅 2.0、石像鬼蛮兽 2.6、腐尸巨怪 2.1、羊头恶魔 2.1、兜帽弓手 1.9、巨蛛 1.2、地狱犬 1.4；
- 未出现模型加载失败日志或页面脚本错误；
- 同一截图显示 8 个怪物已替换原程序化身体，但俯视距离下仍是低模风格；独立视觉结论为 `unverified`，脚底接地和完整攻击循环仍需更近距离与真实设备复核。

所有普通怪物键现在都映射到生产 GLB；Boss 复用同系列模型放大。`imp` 配置项未直接使用，`fallen` 使用石像鬼缩小版。若后续观察到脚底悬浮，应优先检查武器/尾巴等最低点是否被当作包围盒基准，并按足端或根骨重新校准，而不是整体下压。

## 资源检查与参考图

- 已检索个人库和免费公共库：公共库仅一个二次元女剑士 GLB，不符合本项目怪物风格；骷髅等命中项为图片，未导入作怪物模型。
- 已生成 8 种暗黑写实怪物参考图并保留；本轮使用用户上传的对应 GLB 替代，参考图继续作为造型依据：

| 原型 | 参考图片 | 采用状态 |
| --- | --- | --- |
| 骷髅战士 | public/images/character/generated_20261116_150510_82be31.webp | 已由上传骷髅模型替代 |
| 堕落小恶魔 | public/images/character/generated_20261116_150510_849122.webp | 已由石像鬼蛮兽缩小版替代 |
| 腐尸 | public/images/character/generated_20261116_150510_45eaf7.webp | 已由腐尸巨怪替代 |
| 羊头恶魔 | public/images/character/generated_20261116_150630_73ba93.webp | 已由羊头恶魔替代 |
| 黑暗弓手 | public/images/character/generated_20261116_150632_fa43c2.webp | 已由兜帽弓手替代 |
| 洞穴巨蛛 | public/images/character/generated_20261116_150223_124e21.webp | 已由巨蛛替代 |
| 地狱犬 | public/images/character/generated_20261116_150647_47bf92.webp | 已由地狱犬替代 |
| 腐化树魔 | public/images/character/generated_20261116_150804_35a4f2.webp | 已由树魔长老替代 |

## 模型生成阻塞记录

图生3D提交返回内部错误，没有返回可继续查询的任务或有效GLB；原骷髅生成任务 `81d655ca-77bc-4ed2-97b5-7487c82a1dcc` 停在90%后进入结果待核实状态并已取消；恢复任务 `43f0e2ec-0afa-4361-8928-f9cf5d8bb161` 长时间停在75%后已取消；本轮另一次测试任务同样进入待核实状态。没有新增平台生成的可用GLB，不再自动重复付费生成。用户本地绑定的骷髅模型是当前采用的替代路径；本轮另有 7 个基于图片生成的模型（石像鬼蛮兽、树魔长老、地狱犬、巨蛛、兜帽弓手、羊头恶魔、腐尸巨怪）已由用户上传并接入，平台生成服务不再是本批模型的唯一来源。

## 未完成项

- 所有普通怪物键已映射到生产 GLB，Boss 复用同系列模型放大；剩余工作是脚底接地、完整动作循环和真实设备性能的复核，不再是模型接入。
- 用户上传的无动作测试模型 `public/models/monster-skeleton-test.glb` 保留备查，未接入。
- 其它怪物恢复时优先使用同一规格：GLB 2.0、Y-up、脚底 y=0、正面轴明确、至少 `idle`+`attack`、建议 `walk`、动作原地无根位移、普通怪 3k–5k 面、贴图内嵌且避免 Draco/KTX2。
- 接入前继续检查实际根平移轨道，防止动画位移偏离逻辑碰撞；四足保留足端接地与原地移动处理。

## 接入边界

- 只替换视觉，不改变怪物数量、伤害、攻击距离、碰撞、掉落与成长规则。
- 开局加载本层所有怪物原型并为所有存活怪物挂载生产模型；远处仍显示新模型，但 Mixer 动画只在已探索且近距离更新，暂停时冻结。
- 动作缺失（idle 或 attack）拒绝采用并保留回退，不以“模型已挂载”冒充动作通过。
