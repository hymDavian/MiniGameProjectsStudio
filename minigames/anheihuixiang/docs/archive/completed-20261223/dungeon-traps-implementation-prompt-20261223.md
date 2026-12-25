# 《暗黑回响》地牢机关系统 · 扩展开发交接提示词（2026-12-23）

> 用途：在新对话中开局直接粘贴本文件全部内容，让接手的 Agent 按既定决议落地机关系统。
> 子游戏：`minigames/anheihuixiang`（H5，three.js r152，轻量 ARPG：自动普攻 + 手动走位）。
> 配套设计文档：`docs/archive/completed-20261223/dungeon-traps-design-20261223.md`（动笔前先通读）。

---

## 一、任务目标

为现有随机地牢接入一套环境机关系统：地面陷阱、定向发射、环境灾害三类，加上可被玩家利用反伤怪群的机制；并新增一条「机关伤害减免」祝福。当前游戏已有完整战斗 / 掉落 / 祝福 / 地牢循环，本次是在既有骨架上做增量，不推翻现有玩法。

### 已确认的产品决议（对应设计文档第 9 节待决策项，已拍板，不要再反问）

1. **机关计入受击**：机关对玩家造成的伤害必须和怪物伤害走同一条受击链路——进入 `damagePlayer`，参与闪避 / 格挡 / 防御 / 元素减免 / 飘字 / 死亡来源记录；被机关击杀时，死亡来源记为机关名，和被怪击杀同等对待，不另设独立受伤口径。
2. **密室靠探索发现**：隐藏房 / 密室不设钥匙、符文或消耗型解锁；靠玩家在地图角落走动、视野走到后自然显露与进入。
3. **允许靠机关刷怪**：机关击杀的怪物正常走统一击杀与掉落链路，给经验、掉装备、计击杀，不截留掉落、不设归属惩罚。但机关对怪伤害档位低于对玩家（60%~80%），Boss / 精英额外减免且不吃硬控，不能让机关完全取代手动战斗。
4. **更明显的机关高亮**：机关预警强度按"新手友好"默认做明显，不做老玩家弱化提示档位。前摇必须有一眼可见的地面高亮 + 蓄势表现 + 提示音，不给无预警瞬发。
5. **新增「机关伤害减免」祝福**：新增防御向祝福原子与一条可掉落配方，直接降低玩家受到的机关伤害；普通怪物伤害不受该祝福影响。

---

## 二、开发边界（必须遵守）

- 业务改动只发生在 `minigames/anheihuixiang/` 目录内；不要改动其他子游戏、`shared/` 公共库、平台接入层。
- 已有跑通的广告 / 存档 / 排行 / 成就链路不要迁移、不要另写第三套封装。
- 机关是当次地牢生成内容，**不进存档**：`profile` 不新增机关相关持久字段，死亡 / 重进按新地牢重新生成。
- 程序化回退优先：机关几何、判定、fx 先走程序占位；贴图 / 音效素材未就绪时不许黑屏、不许阻断地图生成。
- `lowPower`（低性能档）下关闭机关动画冗余与环境投射物，保留判定与最简预警。
- 教学引导期（`tutorial.active`）不投放主动机关。
- 不做重操作解谜：不要求精准平台跳跃、不做复杂连锁机关。

---

## 三、现状基线（动手前自行核对，以下为已确认事实）

### 地牢生成
- 文件：`src/game/dungeon.js`
- 入口：`generateDungeon(rng, depth)`，产出 5~11 个房间 + 走廊，含 `rooms / tiles / startRoom / bossRoom / exitTile / spawnRooms / width / height`。
- 可复用工具：`isWalkable(map,x,y,radius)`、`moveCircle`、`hasLineOfSight`、`reachableRooms`、`randomFloorInRoom`、`openPointInRoom`、`tileCenter`、`worldToTile`。
- 常量：`TILE = 64`，地图 `MAP_W / MAP_H = 66`。
- 三主题：`crypt`（物理/冰冷）、`ember`（火焰）、`abyss`（毒素/光 light）。
- 现有没有独立陷阱 / 机关系统；任务交互物（火盆 / 祭坛 / 宝箱 / 图腾 / 遗物）走支线事件链路，**不属于机关**，不要混入。

### 战斗与受击链路
- 文件：`src/game/world.js`
- 玩家受击：`damagePlayer(run, amount, element, sourceName)`，内部已处理：无敌帧、闪避（`defense.dodgeChance`）、格挡、防御减免、元素抗性、`reduceDamage`、护盾吸收、不灭余烬免死；并写入 `run.lastDamageSource`。
- 怪物受击：`damageMonster(run, m, parts, opts = {})`，`opts.source` 记录来源；击杀统一走 `killMonster(run, m)`（计杀、经验、`dropLoot`、击杀触发 proc）。
- 机关打玩家 → 调 `damagePlayer`；机关打怪物 → 调 `damageMonster`，击杀仍归 `killMonster`。
- 现有元素枚举：`physical / fire / cold / light / poison / magic`（没有 lightning，闪电用 light）。

### 祝福体系
- 文件：`src/game/data/blessings.js`（数据）、`src/game/blessings.js`（`blessingQuery(runtime, key, ctx)` 查询器）。
- 原子目录 `BLESSING_ATOMS`：每条含 `key / name / unit / mode / cap / stat / text`。
- 配方 `BLESSINGS`：每条含 `id / name / rarity / tags / classes? / flavor / atoms`，原子用 `atom(key, 基准值, 浮动值)`。
- 防御向现有原子：`defense.damageTaken`（通用减伤）、`defense.blockChance`、`defense.dodgeChance`、`defense.allRes`、`defense.finalDamageReduction`。

### 表现层与音频
- 渲染：`src/game/renderer3d.js` 装饰工厂、既有 fx 贴图双通道、环境光点 / 雾团 / 风摆动态层；机关表现复用这些，不另起渲染管线。
- 音频：走现有 mixer / `sfx.play` / `playFx`；缺素材时用 fallback（fire / cold / light / physical），不要硬接不存在的音效名。

---

## 四、需要实现的内容（按分期推进）

### P0 · 骨架与最小可用（本阶段必须落地）

1. **机关数据结构与状态机**
   - 单机关实例字段建议：`id / kind / theme / x / y / tx / ty / radius / element / state / phase / telegraphMs / activeMs / cooldownMs / cooldownUntil / dps / damage / dir / alive`。
   - 状态机：`idle → telegraph → active → cooldown → idle`。
     - `idle`：静态外观，无判定。
     - `telegraph`：预警表现 + 提示音，只提示不结算伤害。
     - `active`：按类型结算伤害 / 状态。
     - `cooldown`：沉寂后回 idle，不永久封路。
   - 同一 active 窗口对同一单位只结算一次（去重）。

2. **投放规则**
   - 在地图生成后作为一步投放；用 `randomFloorInRoom` / `openPointInRoom` 取可行走格。
   - 不得压在出生点、出口点、宝箱 / 任务交互物格子上。
   - 机关带不得封死唯一通路；投放后用 `reachableRooms` 做连通性校验，不合规则移除该批机关。
   - 起始房、Boss 房、出口周围不放贴身陷阱；机关数量单层设硬顶，随层数小幅递增。
   - 新手 1~2 层下调密度与伤害。

3. **首批机关（先做两种地面陷阱）**
   - `spike_trap` 尖刺板：踩发，单次物理中伤 + 短硬直，可绕行。
   - `fire_patch` 余烬火区：周期明灭，站在区内火焰 DoT，离开后短暂残留。
   - 几何 / 高亮先用程序几何 + 现有 fx 柔盘回退。

4. **预警高亮（决议 4，按明显标准做）**
   - telegraph 阶段给出：贴地高亮圈 / 预警区域（按元素变色）+ 蓄势动画 + 提示音。
   - 前摇时长：尖刺 / 落石类约 0.5s，喷射类 0.6~0.8s，期间玩家应能看清并走位。
   - 未探索 / 视野外的机关不显示预警，避免隔墙剧透。

5. **「机关伤害减免」祝福（决议 5）**
   - 在 `BLESSING_ATOMS` 新增原子：key 建议 `defense.trapDamage`，名称「机关防护」，单位 %，mode `add`，cap 建议 40，文本「受到的机关伤害降低」。
   - 在 `BLESSINGS` 新增一条 guard 系配方（普通或稀有，按现有 budget / 权重口径），挂该原子。
   - 在 `damagePlayer` 内识别机关来源（给机关伤害打来源标记，如 `sourceName` 前缀或独立 `isTrap` 标记），在防御减免段叠加：`1 - blessingQuery(run.blessings, 'defense.trapDamage', ctx)/100`；只对机关伤害生效，不影响怪物伤害。
   - 核对祝福描述文案生成逻辑能正确显示新原子。

### P1 · 定向 / 灾害 / 可利用机关（P0 稳定后再接）

- `arrow_trap` 壁弩（走廊定向投射物）、`flame_jet` 火舌喷口（扇形短距火焰 + 燃烧 DoT）、`falling_rock` 落石（范围预警砸地）。
- 机关对怪物生效：走 `damageMonster`；对怪伤害为对玩家的 60%~80%；Boss / 精英额外减免，不吃硬直 / 麻痹。
- 三主题外观色与元素换皮（同一判定骨架）。
- 奖励机关：`switch_bridge` 压力板闸板（连通密室 / 奖励房）、`healing_spring` 治愈泉眼。

### P2 · 剩余类别与打磨

- `poison_pool` 毒沼、`ice_slick` 湿滑地面、`spore_puff` 孢子云、`shock_ward` 惊魂法阵。
- 奖励房机关环护宝箱；密室按决议 2 走探索发现（不靠钥匙）。
- 机关专属贴图 / 动画 / 音效补齐；难度曲线与层数缩放平衡。

### 数值锚点（起始区间，落地时对齐现有怪物伤害曲线）

- 地面陷阱单次伤害 ≈ 同层普通怪普攻 60%~90%；DoT 单跳低于一次普攻。
- 定向投射物单发接近普通怪普攻，可闪避 / 格挡。
- 冷却：地面陷阱 6~10s，定向 5~8s，环境灾害 8~12s；active 窗口 0.8~1.5s。
- 伤害随 `depth` 与玩家等级参照怪物曲线同步增长，不做独立爆伤曲线。
- 机关施加的硬直 / 麻痹计入现有受控时长上限，不叠加超长控制锁死玩家。

---

## 五、关键实现提示

- **机关击杀归属（决议 3）**：不要在 `damageMonster` 层截留掉落；机关打死怪直接让 `killMonster` 正常结算掉宝 / 经验 / 计杀。`opts.source` 标 `trap:<kind>` 便于溯源，但不改变掉落归属。
- **受击记录（决议 1）**：机关伤害不要绕开 `damagePlayer` 自己扣血；`lastDamageSource` 要能记下机关名，保证死亡结算与任务事实（`player.died`）拿到正确来源。
- **密室发现（决议 2）**：密室作为特殊房间挂在地图角落，初始不显露；玩家视野 / 靠近后显示入口与可行走路径；交互只做"走近进入"，不弹钥匙 / 符文消耗。
- **文件组织建议**：新增独立模块（如 `src/game/traps.js`）承载机关数据结构、生成投放、状态机更新与判定；world.js 只做帧更新驱动与受击 / 击杀接线；不要把机关逻辑堆进既有大函数。
- **自测用例要覆盖**：机关不压关键格、可绕行、冷却复位、教学期不投放、lowPower 降级、机关打玩家走减免链路、机关击杀正常掉宝、新祝福可被抽到并生效。

---

## 六、验收标准

1. `node --check` 改动文件全部通过。
2. 现有自测脚本 `scripts/selftest-20261218.mjs` 全绿（在原有条数上新增机关相关断言）。
3. `npx vite build` 通过（允许既有的 chunk 体积警告）。
4. 手工目检：进地牢能看到预警明显的机关，可绕行；走进火区 / 尖刺有受击反馈；把怪引进机关能借环境打掉并正常掉宝；新祝福出现在祝福池并能减免机关伤害。
5. 不引入存档结构变更；关掉机关后既有战斗、掉落、祝福流程无回归。

---

## 七、开工前先回答自己（不要反过来问用户）

- 现有地牢生成在哪个函数里打房间标签最合适？
- 机关状态机更新挂在世界帧更新的哪一段，才不会和怪物 / 投射物更新冲突？
- `damagePlayer` 里哪一段叠加机关伤害减免最干净，且不影响怪物伤害？
- 新祝福原子如何进入现有祝福抽取 / 权重 / 文案流程而不遗漏？
