# 设计文档（策划与契约）

本目录存放**活的设计规格**，不含程序 API（见 [implementation/](../implementation/README.md)）。

## 文档分工（整合说明）

| 文件 | 角色 | 与另一份的关系 |
|---|---|---|
| [GDD.md](GDD.md) | 总策划案：机制、养成、阵营 AI、章节结构概念 | 上位概念；细节数值以 DESIGN_CONTRACTS 为准 |
| [DESIGN_CONTRACTS.md](DESIGN_CONTRACTS.md) | **已定契约**：成长曲线方案 A、tempLevel、商店/碎片、触发器作者格式 | 实施 M4+ 内容前必读；重复段落以本文为准 |

**重复内容处理原则**：

- GDD 中的表格若与 DESIGN_CONTRACTS §2 章节等级/遗物 tier **不一致**，以 DESIGN_CONTRACTS + 当前 `M*.lua` 为准。
- 契约中「已落地」声明以 [STATUS.md](../STATUS.md) §三、§六 二次确认。

## 何时读

| 场景 | 文档 |
|---|---|
| 新机制是否允许 | GDD 对应章 |
| 填数值、商店、经验 | DESIGN_CONTRACTS §2 |
| 临时 Lv.10 演练区 | DESIGN_CONTRACTS §1 |
| 敌人 AI 与 stateFlags | GDD §8 |

归档里程碑中的旧数值讨论见 [archive/](../archive/README.md)，不作实施依据。