# 骑士主角模型「白模 + 无动作」修复报告

> 版本：v1 · 2026-11-27 · A1 后续修复（方案①骨骼别名映射）
> 触发：用户实机截图反馈——主角是纯白无贴图、姿态蜷缩、无动作的模型
> 事实来源：Blender 只读解析 FBX 骨骼/姿态 · MDL 二进制骨骼名 · `ToonSimple.xml` · `CharacterView.lua` · `LegacyModels.lua`

---

## 0. 一句话结论

两个症状都是**确定性工程 bug**，与模型质量无关、与 Tap 积分无关：材质被强制覆盖成纯白占位材质；程序化动画的骨骼名与新骨架完全对不上。均已修复，零积分。

---

## 1. 根因（工具坐实，非推测）

| 症状 | 直接原因 | 证据 |
|---|---|---|
| **纯白无贴图** | `CharacterView.Create` 用 `legacy.material` 覆盖模型材质，骑士条目指向 `Materials/M0/ToonSimple.xml`——该文件只有一行 `toon_tint=1 1 1 1`，**无任何纹理** | 模型自带 `rig-1-..._tripo_material.xml`（`DiffNormal` + 漫反射 UUID + 法线 UUID），贴图全被弃用 |
| **完全没有动作** | 程序化动画写死 `Bip001*` 骨骼名（官方占位模型骨架），骑士是 Tripo 骨架 `Root/Hip/L_Upperarm/Spine01…`，**12 处 `Add()` 全部找不到骨骼，静默跳过** | Blender 读出 41 根骨骼，无一根叫 Bip001；MDL 二进制骨骼名一致 |
| **姿态蜷缩** | FBX 静止姿态本身是站立 A-pose（头 z=0.845 / 脚 z=0.03 / 双手左右展开），并非模型问题；是骨架未被驱动 + `yaw=-90` 朝向叠加的观感 | Blender 骨骼坐标实测 |

额外发现：FBX 自带 4 个动画（`idle / walk / slash / cast_a_spell`），但 Maker 导入**未生成 `.ani`**，引擎侧无法直接播放——记为未来可选路径②，本轮不走。

---

## 2. 改动清单（仅 2 个文件，改前均已备份 `.bak-bone`）

### 2.1 `scripts/Game/Battle/CharacterView.lua`
1. 新增 `TRIPO_BONE_ALIAS` 映射表（12 项），覆盖全部动画用骨：
   `Bip001→Root`、`Bip001 Spine→Spine01`、`Bip001 Spine1→Spine02`、`Bip001 Head→Head`、
   `Bip001 L/R UpperArm→L/R_Upperarm`、`Bip001 L/R Forearm→L/R_Forearm`、
   `Bip001 L/R Thigh→L/R_Thigh`、`Bip001 L/R Calf→L/R_Calf`
2. 骨架采集后注入别名，**守卫条件**：`not self.bones["Bip001"] and self.bones["Hip"]`——官方占位模型已有 Bip001，完全不受影响（零回归风险）
3. 修复回绑定循环：从 `if not acc[name]`（按名字）改为 `touched[bone.node]` 按骨骼对象去重。否则别名与真名指向同一骨骼时，回绑定会把动画旋转擦掉，动画等于白做

### 2.2 `scripts/Game/Data/LegacyModels.lua`
- `HeroModels.hero_knight.material`：`Materials/M0/ToonSimple.xml` → 模型自带的 tripo PBR 材质
  `model/d45ebc9f…/Materials/rig-1-7becc17b…_tripo_material_2559dab6….xml`
- 该材质引用的两张纹理 UUID（`Cg_Lwf…` / `DSFy2…`）已验证在 `Textures/*.meta` 中全部存在

---

## 3. 验证结果

| 项 | 结果 |
|---|---|
| Lua 语法 | ✅ ALL 132 LUA FILES PARSE OK |
| 12 个动画用骨别名覆盖 | ✅ 100%，无遗漏 |
| 别名注入守卫 | ✅ 官方模型跳过 |
| 回绑定按对象去重 | ✅ 旧的名字判定已移除 |
| 材质路径 + 纹理 UUID | ✅ 全部在盘可解析 |
| Maker 预览运行 | ✅ 关卡 m01 实际启动（6 敌人 / 8 交互物 / 初始化完成） |
| 运行期 Lua 日志 | ✅ 无 error / assert / 骨骼相关报错 |

判定：**CONCERNS → 待用户实机视觉验收**。静态与运行期均无异常，但"贴图是否真的显示、动作是否正常驱动"必须由用户在 Maker 预览窗口肉眼确认。

---

## 4. 已知限制与风险

| 项 | 说明 |
|---|---|
| 骨骼轴可能不完全匹配 | 别名解决"能不能动"，但 Bip001 动画的旋转轴设计基于官方骨架，Tripo 骨架轴向可能有差异；若动作幅度怪异，需微调别名映射或逐骨调轴向（零积分） |
| 朝向 `yaw=-90` | 上轮截图里的蜷缩观感可能叠加了朝向问题；若修复后仍姿态不对，先调 `yaw` |
| 冷启动标题无 BGM | 引擎架构限制（Scene 首次战斗才创建），与本次修复无关 |
| 敌人仍是程序化占位 | 9 个敌人存量模型未导入（Maker 工具侧限制），与本轮主角修复无关 |

---

## 5. 用户验收步骤

1. Maker 控制台进入本地预览，打开任意关卡（m01）
2. 观察主角：应为**有石质重甲 + 熔岩橙裂缝贴图**的灰烬骑士（不再是纯白）
3. 观察动作：待机应有呼吸/头部微动，移动应有摆臂迈腿，攻击应有挥剑动作
4. 若仍不对：截图反馈，按上表依次调 `yaw` → 骨骼轴向 → （终极方案）走路径②导入自带 `.ani`

---

*Tap 积分消耗：0 · 未执行任何 create_3d_asset 生成 · 未提交 git*
