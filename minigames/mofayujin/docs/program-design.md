# 《末法余烬》程序设计文档 v1.1（改造增量）

**状态：设计基线已用于主体源码实现，整体尚未验收完成。** 本轮落地与验证状态见 `docs/diagnostics/development-status.md`；本文保留目标契约，不以模块名称或纯规则通过替代运行验收。 范围以 [开发任务清单](dev-task-list.md) M0—M6 为准；规则追溯至 [主线策划](game-design.md) 与 [肉鸽专项](roguelike-module.md)。本文定义代码应如何组织与验证，不替代任务表，不改变任务状态。下文模块名、数据结构和伪代码是拟定契约，不表示已有实现。冲突项见 §8。

## 0. 塔防改造程序边界（2026-12-17，待实现）

新目标以 [塔防玩法改造设计 v1.0](tower-defense-redesign.md) 为准，按R0→R4推进；本次只同步文档，以下工程分工不代表已创建接口或改动源码。原M0—M6实现与未验收状态继续保留。

- `harvest`：实际进度收益、零进度零产出、作业身份/一次封存；`run`：收工/安全窗口/撤离防守/失败优先的状态门禁。现有§4.1“全点收工即冻结”不作为改造目标。
- `cargo`与结算用例：继续统一预览、容量、失败保护与幂等提交；成功前置改为真实完成撤离，不再由停止采集或选择窗口直接成功。长期库存、局内补给、待带回货物三账分离。
- `defense`：从旧slot约束扩展到Scene建造区派生落点、占地和消费校验；保留模块实例、升级/出售真实造价账本。新模式不沿用“始终6塔位/双塔覆盖全图”的旧全局约束。
- 场景适配器和领域路由：Scene拥有稳定区域、机关与路网，领域持有本趟开关状态和合法路线；同一提交同时更新显示与实际行军路由。首版有敌/当前队列时拒绝强切，不删除、瞬移或重置敌人。
- 英雄：增加真实移动/驻守与局部能力，沿现有唯一规则步和输入入口；UI只发命令。探索仍一节点一波，不另开后台模拟；§3、§5、§6.1中的直接撤离在新流程必须汇入同一撤离防守门禁。
- 随机：开启区域、切闸和驻守不触发抽词缀/遗物；只有合法的新批次触发一次。附加采集点必须满足区域和作业约束，见新设计§7.1。
- 所有拟增字段/操作须在实现时核对当前可编辑Scene与应用契约，不把本文概念名称当作平台已有API，不并行搭建第二种场景Schema、寻路坐标、存档或布局来源。

## 1. 框架决策与接线

采用现有 **JavaScript ESM + JSDoc + Vite**，Canvas2D 画世界，DOM 做塔内、HUD、弹窗与无障碍提示。保留模板，不并行搭建引擎、全局状态库或第二套布局。核心要求：同一份规则既能在手机上逐步运行，也能在无浏览器的模拟器中重放。优先打通晶矿废墟一趟，不提前实现后期空页面。

```text
boot.js → main.js（组装依赖、保留 APM、资源注册和自测契约）
             ├─ GameApp：唯一 rAF、Store、StateMachine、EventBus
             │   ├─ RunDriverSystem.update → 局内调度 → 纯规则/受控状态写入
             │   └─ renderer.render ← 只读视图 ← Store → HUD 差量刷新
             ├─ UI / 输入 → CommandRouter → 局内队列或塔内用例
             └─ 用例 → 端口（存档、时钟、平台、统计）← 具体适配器
```

- `src/core/` 复用 `gameApp.js`、`store.js`、`stateMachine.js`、`eventBus.js`、`save.js`；不在骨架写游戏规则。`src/app/` 拟放组装、命令路由、出发与提交用例。`GameApp.addSystem` 注册局内驱动；驱动内部按阶段调用子系统，禁止子系统再独立注册造成双推。
- `src/systems/` 按 §2 分目录。模块只通过目录公开入口导出命令处理、查询、步进；内部文件不跨目录引用。领域依赖方向：调度 → 业务模块 → 共享值对象/数学/随机接口；业务模块之间通过参数和返回值协作，不相互调用写方法。禁止领域导入 DOM、SDK、存储、页面时钟或美术资源。
- `src/config/` 提供已校验只读配置；`src/adapters/` 承接绘制、输入、存储与平台副作用；`src/ui/`、`src/components/` 只依赖视图模型和命令入口。`src/runtime/` 沿用平台生命周期与布局；`src/self-test/` 仅观察真实状态。后续测试拟放 `tests/`，模拟入口拟放 `scripts/`，不入正式包。
- 启动顺序：建立布局与错误页 → 读取版本化存档、校验配置、加载首屏必需资源 → 创建应用并绑定一次监听 → menu 首帧绘制成功 → 自测就绪。必需项失败可重试且不报 ready；可选资源有明确替代图。销毁按相反顺序解绑，过期异步结果用实例代号丢弃。

## 2. 模块边界与代码责任

每行是一个维护边界，不要求每个名词单建类。表中路径默认相对 `src/systems/`，标明其他层的除外。

| 模块 / 任务 | 公开操作 → 输出 | 唯一责任与约束 |
|---|---|---|
| `app/`、`run/` · M0-01/03/07/10，M1-06/10 | startRun、accept、advance、finish → 阶段及结果 | 管根状态、批次、教学门禁、暂停原因、终局锁；不算伤害和货币 |
| `adapters/`、`ui/` · M0-02/04/05/09，M1-12/13，M2-08，M3-11，M4-09 | hitTest、selectView、render → 命令或画面 | 战场与 UI 分层；资源 ID、部件锚点、等级外观和动画只影响表现 |
| `config/`、`point/` · M0-06，M1-01，M5-01/07/08 | loadCatalog、generateMap → 关卡实例 | 晶矿 6 塔位、3 采集器、1 核；四点位共用骨架，毒雾、护盾、飞行、自爆走特性表 |
| `defense/` · M1-02，M3-03 | quote、build、upgrade、sell、planAuto → 防线变更 | 五塔三级、槽位及成本校验、模块消费、拆返台账；自动策略也走合法命令 |
| `wave/`、`combat/` · M1-04/05 | planWave、stepCombat → 生成队列、伤亡与掉落 | 波次负责预算与出场；战斗负责移动、目标合法性、射程、护甲、AOE、减速、维修、增幅与死亡去重 |
| `harvest/`、`stability/` · M1-03，M2-03 | stepHarvest、closeSite、estimate → 产物、档位 | 每点独立进度；稳定度只做预估和门禁，不能代替战斗结果 |
| `cargo/`、`settlement/` · M1-07/08，M3-08，M4-04/07 | pack、quoteResult → 入环方案、结算差量 | 统一预览与结算；不调存储，不修改库存 |
| `rogue/` · M2-01/02/04—07 | drawAffix、offerRelics、rollIncident、deriveStats → 候选和修正 | 只写本趟效果与随机计数；历史由开局快照传入 |
| `hero/`、`expedition/` · M3-01/02/04—07/09/10，M5-03/04 | deriveHero、makeGraph、resolveNode → 节点结果、伤病和推进请求 | 三英雄共享等级、装备与技能计算；房图不直接改防线、图纸或永久英雄 |
| `home/`、`progress/` · M1-09，M4-01—03/05/06/08，M5-02/05/06 | purchase、craft、claim、unlock、enterDaily → 存档差量 | 七建筑、六科技分支、戒指、兑换、挂机、招募、图鉴、圣所与每日次数；不读活动实体 |
| `app/` + `adapters/` · M0-08，M1-11，M6-01—04/09 | commit、requestReward、verifyOrder、share、track → 回执 | 串行存档、平台隔离、次数与幂等、统计；外部回调不得直接发奖 |
| 发布与模拟 · M6-05—08 | 校验报告、模拟摘要、复现样本 | 资料与提审素材属发布输入，不进玩法包；兼容和数值验证见 §7 |

### 数据与通信契约

| 数据 | 所有者 / 生命期 | 主要字段 |
|---|---|---|
| Catalog | 配置层 / 版本只读 | configVersion、内容 ID 索引、数值曲线、效果定义、资源引用 |
| Profile | 存档用例 / 跨会话 | schemaVersion、revision、库存、模块实例、建筑科技、英雄与伤病、图鉴解锁、教学与首败标记、近两趟词缀摘要、每日计数、已处理交易凭证 |
| StartSnapshot | 出发用例 / 一趟只读 | 点位、难度、种子、配置与算法版本、英雄属性、已解锁池及历史、携带清单、科技与权益快照 |
| RunState | run 组合各模块切片 / 仅内存 | runId、tick、phase、phaseEpoch、depth、waveIndex、随机游标、法核、防线、采集器、临材、战利品、模块台账、词缀遗物、探索与待选项 |
| ViewState / Result | 表现层 / 页面或结算页 | 选择、拖动、动画、公开预测、不可变结果明细与分享种子；不反向写入规则 |

`Command{type,runId,phaseEpoch,seq,payload}` 入队时记录应用步号，执行前再验阶段、资源、目标与权限；拒绝返回稳定错误码（如 `STALE_PHASE`、`NO_SPACE`），不得扣费或消耗随机数。一个决策成功即更新阶段版本，旧按钮连点失效。菜单和结果页用独立用例入口，不等待仅在 playing 执行的 update。`Event{type,runId,tick,seq,data}` 只通知已发生事实，供音画、埋点、观测消费；胜负与发奖不能靠监听顺序。异步回执携带请求 ID 和作用域，订单按账户核验而非按当前局发放。

## 3. 生命周期、输入与时间

根状态 `loading → menu → playing → result → menu`。playing 下设 `prepare → defense → choice`；撤离或失败进入 `settling`，提交成功才切 result。继续走 `affix → relicChoice → incident? → defense`；M1 跳过肉鸽阶段。M3 新增 `choice → map → room → autoWave → nodeChoice`。弹窗是逻辑阶段而非仅遮罩。暂停原因集合（竖持、后台、平台遮挡）正交于阶段，集合清空才恢复；暂停时清输入与时间余量，不追赶后台时间。

```text
RunDriver.update(deltaMs):                         # GameApp 每帧调用一次
  if paused: clearAccumulator(); return
  if waitingForChoiceOrCommit:
    drainAllowedCommandsInSequence(); accumulator = 0; return
  accumulator += clamp(deltaMs, 0, 100)
  repeat at most 6 times while accumulator >= 1000/60:
    consumeCommandsForStep(); if phaseChanged: resetAccumulator(); break
    stepOnlyActiveMode(); tick += 1; accumulator -= 1000/60
    if terminal or phaseChanged: resetAccumulator(); break
  publishDirtyViewsOnce()
```

决策阶段不推进模拟 tick，但必须刷新变更后的 UI；同 tick 的多次选择按 seq 回放。领域时间用整步数，实际会话时长另计。恢复时合并 resize/旋转通知，一次刷新 `runtime/gameLayout`，重置拖动与首帧时间差，不重启应用。1920×1080 设计坐标，左右 56、上下 16，背景与战场铺满；文字、按钮及上下栏底板用统一安全区。DOM只在真实浮动控件和按需局部面板处截获输入，空白区域穿透到全屏战场；战斗默认不保留大底板或重复塔位栏。点塔位经原Controller选择，UI围绕实际世界投影显示五种带费用的直接建造卡，同塔位再次点选也可重开；升级后保留真实对象详情，出售按原台账确认。点采集器定位该机器再查看详情，收工由明确按钮触发，领域阶段校验不放宽。面板开关只属于EmberUI.local，不进入存档或run.phase；战场输入用绘制矩阵的逆变换，DPR只处理一次。按钮热区至少 44 CSS px；拖放取消、失焦、转屏均不提交建造。

## 4. 战场与随机算法

本轮场景构建改为“氛围远景→独立拼接地面→可见道路→地面实体”。地面/道路均为Scene v1 sprite真实实例，资源统一登记；不新增平行tilemap。道路transform中线（扣除两端圆帽）由readBattleRoutes解码为layout.paths，普通/逆潮/回流分别有明确路径且以核心为终点，实际敌人与道路渲染同源。背景的烘焙石圈/水晶不参与碰撞或寻路。呈现紧裁、阴影、脚底锚点与y排序不改变领域位置/射程。详细接线与保留范围见docs/battle-scene-design.md。


### 4.1 固定步与批次（旧版契约，改造见§0）

> 下面伪代码保留历史基线；新目标禁止零进度整档发奖、收工带残敌直接暂停撤离。实际量计算、当前已承诺队列、安全窗口和撤离tick门禁见tower-defense-redesign.md §4。

```text
stepDefense(mode):
  applyAuthorizedBuildOrAutoActions(); spawnDueEnemies()
  moveAndIndex(); selectLegalTargets(distance, pathProgress, stableId)
  resolveEffectsInStableOrder(); resolveDeathsAndSplitsOnce()
  if core.hp <= 0 or allCollectorsDestroyed: finishOnce(FAIL); return
  if mode == AUTO_WAVE: checkSingleWaveComplete(); return
  for site in activeSites ordered by id:
    if livingEnemies == 0 and not harvestBlocked: advance(site, ratePerTick)
    if requestedClose(site) or reachedConfiguredStop(site): closeAndRollOnce(site)
  if every site closed or destroyed: freezeWaveClock(); enter(choice)
```

同一步失败优先于收工；已毁点不产出也不阻塞批次。手动收工请求在存活判定后生效。档位按进度 `[0,33%)、[33%,66%)、[66%,100%)、过采` 查表；100% 未获过采许可按精粹收工。基础读条 18 秒，过采每 10 秒提高稀有概率，最终概率截到 [0,1]。波间隔由配置驱动，不随清场立即刷下一波，否则强防线无法换取采集时间。

### 4.2 可复现波次与风险展示

种子经固定版本的 32 位散列派生分流（地形、波次、掉落、词缀、遗物、变局、房图）；键为 `seed + stream + depth + occurrence + attempt`，明确编码并配已知输入输出测试。候选按 ID 排序后整数加权，表现随机不共享游标。地形保持点位塔数，枚举合法双塔覆盖三点，最多尝试 20 次，否则用校验过的默认图。

```text
planWave(key, context):
  T = round((tutorial ? 80 : 100) * 1.55^(depth-1) * pointMul * nMul * uniform(.85,1.15))
  elite = rollOnce(35%)
  for attempt in [0,1]:
    draft = weightedFillWithPositiveCosts(T, roster, attempt)
    if elite: replaceOneAndRebalance(draft, costMultiplier=2.2)
    if abs(cost(draft)-T) <= .15*T and feasible(draft, context): return freeze(draft,T)
  return validatedFallback(point, depthBand, T, context)
```

`feasible` 检查路线、实体上限、可用反制类型和首批无遗物基准解；不是保证当前布阵获胜。兜底也须通过检查，缺失则配置验收失败，不无限重抽。预算浮动与组怪误差分别记录。预览缓存同一波的计划，普通视图仅给强度、主题、已知词缀；预测授权才显示阵容。若继续后新效果改变预算，明确刷新预估并以最终计划开波，禁止因重绘、看广告或开关弹窗重抽。

`S = DPS_eff / HP_next × clamp(当前耐久/最大耐久,0.5,1) × (在场 ? 1 : 0.72)`。有效输出按塔计入护甲缺口、覆盖与词缀修正；HP 用下一波预计总血量，无合法估计时显示未知并禁离场。未舍入值 ≥1.30 可探索，≥0.90 且 <1.30 高风险，否则不建议。点击时复算，不以显示小数判定；离场后按离场系数更新告警，不能据评分直接判胜负。

### 4.3 继续与效果管线

```text
onContinue(validChoice):
  depth += 1; resetBatchOnly()                # 保留法核损伤和防线
  eligible = unlocked - duplicate - exclusive - depthForbidden
  if layers < 3 and eligible not empty: addWeightedAffix(eligible, history)
  pool = applicableRelicsWithStacksBelowTwo()
  offer = drawOneRelevantThenTwoDistinct(pool); enter(relicChoice)
acceptRelic(choice):
  validateOfferToken(); grantOrSmeltAtSix(); invalidateDerivedStats()
  if not tutorial and incidentCount < 3 and roll(min(.55,.30+.05*(depth-1))):
    enter(incidentWithPaidSkip)
  else: beginBatch()
```

新手前三关只开温和三词缀与六简单遗物，禁变局，首次窗口仅撤离。连续两趟出现的词缀权重减半；深度 ≥3 惩罚型权重 ×1.5。重摇先验证可选池与一次额度，再原子扣 15% 临材并换候选。池不足三项用经校验的通用相关候选补足；仍不足报告配置错误并允许跳过，不死循环。效果只声明 `hook、stat、op、value、duration、sourceId`；按基础值 → 加法 → 乘法 → 上下限计算，同优先级按来源 ID 排序。过期移除来源后重算，禁止反向除法还原。首条铁壁通过护甲 +30% 验证全链路。

## 5. 英雄探索：一节点一波

房图 3—5 节点、分叉汇合与一条捷径，类型权重 40/25/15/10/10。只展示类型。离场即冻结布局，移除光环、守线主动和手修权限，自动修复效率减半；自动修复、升级、技能、采集四策略受科技和权限共同约束。探索战斗独立计时，自动走位选敌，技能间隔 6—10 秒。防线与房间不同时接收玩家输入。

```text
resolveSlice(token, kind):                       # NODE 或 RETURN
  reject stale or consumed token; consume(token)
  pending = kind == NODE ? resolveRoomOverTicks() : emptyReward
  if heroDefeated: markInjuryForNextTwoRuns(); loseHalfOfUnsecuredLoot()
  enter(autoWave); startExactlyOneWave(token)
  advanceDefenseOverTicksUntilWaveEndsOrFailure()  # 不阻塞主线程，不递归开波
  if defenseFailed: discardPending(); finishOnce(FAIL); return
  mergeSurvivingLootToRunOnly()
  if kind == RETURN: restoreHeroDefense(); enter(choice)
  else: enter(nodeChoice)                        # 继续、返回、直接撤离
```

返回消耗一个无收益切片；直接撤离不额外推进波次。若英雄败而法核仍在，禁止继续探索，保留回防与撤离出口。图纸独立暂存，只在成功撤离生效。测试按 token 对账：一次完成的推进对应一个防守波 ID，重入界面不重复结算。

## 6. 经济、存档与外部服务

### 6.1 物资守恒与提交

- 出发前校验携带容量与所有权，提交扣除所携模块的塔内交易后才开局。预置模块按实例 ID 在 `携带 → 已部署 → 报废` 单向迁移；拆塔不还原模块。临材只用于本趟，稀有材料不得作为一次性防线成本。未部署模块成功撤离原样返还。中断政策见 §8。
- `pack` 先预留未部署模块和玩家锁定件，再按同类合堆（20/26/32），宝物按 1—2 格整件放置。自动打包对剩余格数做有界背包，目标为配置价值最大，同值按稳定 ID 决胜；明确列出未装入项。容量 6→16 每次 +2，临时格在本次装载完成后失效。仓库溢出必须显示明细并按确认政策处理，不静默截断。

```text
finishOnce(reason):
  if terminalLocked: return cachedQuote
  terminalLocked = true; enter(settling); freezeRun()
  if reason == EXTRACT:
    delta = pack(eligibleCargo) + unusedModules + blueprints
    delta += floor(unrefundedEligibleCost * salvageRate)   # 0/8/14/20/25%
  else:
    delta = protectPhysicalMaterialsOnly(firstLoss, insurance, runEffects)
    lost = loot - delta; offerOptionalRescueOnceFrom(lost)
  quote = finalizeAfterDecision(delta, progressChanges, losses, runId)
  commitOnce(quote)

commitOnce(quote):
  serializeByAccount(); profile = readLatestValidated()
  if alreadyApplied(quote.id): return previousReceipt
  validateOwnershipCapsAndRevision(); next = applyDeltaToCopy(profile, quote)
  saveAndVerifyOneEnvelope(next, revision+1, receiptFor(quote.id))
  on failure: keepFrozenQuoteAndRetrySameId(); return
  publishProfileAndReceipt(); disposeRun(); enter(result)
```

失败不扣既存库存；首败保留 20% 实物材料，图纸与宝物不在比例保护内，广告抢救独立且只能从剩余损失中选。残骸按未返还造价计，拆返与回收合计不得超原价。营地升级同样先校验再整笔提交；成功后仅下一趟读取新属性。重伤在后两趟生效，施加当趟不减次数。

### 6.2 持久化与平台边界

`ProfileRepository.load / commit(expectedRevision, txId, delta)` 封装现有 `core/save.js`，使用项目与账户隔离键、白名单序列化、主副本校验和逐版迁移。读取损坏先回退最近有效副本，不以空档覆盖；未来版本只读提示。写入异常或回读不符不宣布成功，重试先查凭证。单写者队列只保证本实例串行，云端要另做版本冲突检查与订单去重，不承诺本地多端原子性。**禁止持久化 RunState、活动种子游标、局内背包、防线、临材、遗物实例或可恢复局面的日志**。模拟回放仅用开发测试夹具。

- 挂机按可信时间差和配置上限计算，负差为零；领取与时间戳同笔提交。每日裂隙使用统一服务日键及种子，24 小时一次，入场记次；离线无可信日键时关闭每日入口，普通本地玩法可启动。
- 广告统一检查场景、每趟/每日额度、总闸及请求锁；抢救和预测各每趟一次、研究每日三次、熔炼每日两次，紧急回防单独配置。不打断读条或撤离决策。仅完成回执发奖并计数，取消、超时无奖，重复回调无副作用。平台缺失时不阻断普通玩法。
- 内购经平台验单与唯一订单号提交，区分永久扩容、保险卡和月卡有效期；月卡仅温室 ×1.5。分享仅输出公开种子与二维码，不带账户或库存。埋点消费 `RunStarted / ChoiceShown / ChoiceMade / RunEnded / RewardGranted`，按事件 ID 去重，失败不阻塞提交。

### 6.3 图鉴扩展（本轮确认）

用户选择扩展真实条目，保留10/25/45/70门槛。目录由只读 Catalog 与经营静态定义派生，不保存一份平行内容表；词缀、遗物、怪物、变局、探索事件、宝箱、商人、陷阱、宝物、图纸、点位、英雄、模块、设施、防御塔按「类别:稳定ID」唯一计数。塔等级、宝物实例ID、同敌人重复生成都不产生新条目。

`buildCodexCatalog(catalog)` 缓存目录，`codexCount(seen,catalog)` 将旧裸词缀/遗物ID与新键去重，未知旧记录保留但不计数。`discover(run,category,id,catalog)` 只由已发生的遭遇调用，暂记 `run.seen`；`discoverProfile` 只对已成功的营地操作/带回物品生成存档差量。打开图鉴或查看未发现占位不会解锁内容。本趟遭遇仍在结算统一提交，不新增可恢复局面存档。

UI只消费派生条目的 `discovered` 与准确进度，不另算 `seen.length`。10/25/45/70档只向下一趟候选池开放对应内容；不发永久属性或额外重摇，4件捐献专属遗物保持独立。数据门槛与计数共用同一目录，防止未知记录或旧新键重复解锁。

## 7. 代码质量与验收基线

以下为后续提交门槛，不是已通过的检查。模板未配置的测试、类型检查和静态规则须在开发阶段接入，不假定已有命令。

| 维度 | 门槛与验证办法 |
|---|---|
| 可维护性 | 新增 JS 模块启用 JSDoc 类型检查；公开入参、返回、单位、错误码齐全。新增类型错误、未使用导入、循环依赖、越层写入均为 0。业务函数超过 60 行或模块超过 400 行须拆分或在评审说明理由。禁止空 catch、隐式全局变量、复制策划常数到 UI |
| 数据 | M0 六表 towers/affixes/relics/points/rooms/balance，M2 增 incidents，后续按域补英雄及经营。校验唯一 ID、引用、正成本、权重和、范围、互斥、效果白名单及资源映射。可选缺项有记录地用默认值，必需项错误阻断对应内容并给表名、ID、字段。货币与数量用非负整数，倍率用基点或显式精度，扣费/返还取整只在结算边界一次 |
| 正确性 | 领域单测行覆盖 ≥85%、分支 ≥80%；状态迁移、保护、扣费、发奖、迁移的成功/拒绝/重试路径必须全覆盖。测试包含双击、乱序回调、容量恰满与超一、同帧终局、损坏档、断网、三档评分边界。不得以总覆盖率替代关键断言 |
| 确定性 | 禁用领域内 Math.random、Date.now 和不稳定遍历。相同版本、开局快照、种子和带步号命令，在 30/60/120Hz 渲染驱动下比对每波状态摘要、随机游标与结算，差异为 0。分享种子不代表不同养成也有相同战果 |
| 性能 | 指定中端机、60Hz、峰值阵容连续采样 3 分钟，目标 60fps，建议门槛平均 ≥58fps、帧间隔 P95 ≤20ms；记录机型、实体峰值与长帧。复用 objectPool、spatialHash、frameBudget；配置敌人/投射物/特效上限，超限先减特效，逻辑实体不得静默丢弃。连续进退 10 局后监听、活动池对象回基线，活动 rAF 仅一条 |
| 兼容 | 开发构建与 `pnpm build:release` 分验，保留 SystemJS legacy。Chrome 60、安卓 8 WebView 实测启动、离线资源、弱网、旋转、后台锁屏、触控、回塔再进；不能只用现代浏览器替代。首帧前 ready 必为假 |

### 里程碑放行样例

1. **M0**：空战场启动，旋转与恢复无多循环，刷新只留 Profile。**M1**：同种子对比少塔与四箭塔清场时刻、有效读条；无预置守过首批。实跑撤离升级再进、首败保留、教学首次只撤离三条路径。P0 缺图可占位联调，不算美术验收完成。
2. **M2**：不同种子有不同候选，同种子重放一致；第二批效果真实生效、回塔清零。固定 10 趟对照预测与实战，明显偏差 ≤2。**M3**：逐节点核对波 ID、少一节点收益的回防、英雄伤病以及图纸成功/失败分流。
3. **M4**：相同操作样本第 3 趟深度中位数高于第 1 趟；回收不超造价，重启存档一致。**M5**：四点位各实跑一趟，覆盖专属机制与每日重复进入拒绝。
4. **M6**：复用实际领域步进跑 2000 趟，记录种子集、养成分层、策略版本和思考时间模型；继续率 = 继续次数 / 可自由选择继续的已决窗口数，目标 35%—65%，平均单局 3—6 分钟。策略不得按目标比例直接掷骰。校验无遗物首批可过、三层词缀无已知无解样本；对疑似无解种子以备选合法布局复核，未找到解则阻断放行。模拟不能证明全局可解或代替真人选择率。另验广告拒绝与重复订单、正式资料和提审预检，上线关注失败率、第二关流失与广告使用率。

每阶段记录 `源码修订 / 配置版本 / 设备 / 种子与输入 / 操作路径 / 预期与实测 / 证据 / 未决问题`。同版复用有效证据；入口、输入、计分、胜负有改动必须重新实跑。按 M0→M6 逐关放行，只有代码落地、预览运行、实际验收通过后才能更新任务表。

## 8. 需策划确认的边界

以下是接口预留和建议口径，不作为已经确定的玩法数值。实现对应模块前须确认并补成测试向量。

| 最晚确认 | 分歧或缺口 | 建议处理 |
|---|---|---|
| M1 | 主线含采集器全毁失败，任务主要写法核；手动全收工时可能仍有敌人 | 采用双失败条件；冻结时保留残敌与生成队列，继续或探索不白送清场，明确剩余波如何并入下一波 |
| M1 | 首败保留与“库存不变”、保护取整及后续基础比例 | 区分原库存无损与新增保护入账；建议按材料种类向下取整，确认首败作用域及科技、遗物、保险卡叠加上限 |
| M2 | DPS/血量有时间量纲，覆盖系数中位数及估算窗口未定；裂隙额外层与三层上限冲突 | 用标准阵容标定时间尺度后再定评分参数；裂隙额外层暂计入三层总限 |
| M3 | 陷阱引一波与一节点一波、受伤损失 50% 的计价范围 | 建议陷阱并入该节点波预算，不另启波；明确未到手收益集合与奇数件取整 |
| M4 | 出发后强退、失败时未部署模块归属、仓库超限 | 建议强退不恢复本趟，出发前明示损失；确认未部署返还条件与超限兑换规则后再开放携带 |
| M5—M6 | 遗物不跨局却可捐献，图鉴只扩池与人格数值并存；每日总闸、可信时钟及验单服务未指定 | 建议仅带回捐献凭证；人格效果与扩池分表独立开关。平台能力和额度确认前禁用相关付费与跨服入口 |
