# 生成素材归类与判别清单（2026-12-23）

> 来源目录：`C:\Users\60175\Downloads\新建文件夹`。
> 判别方式：音频解析 WAV 头 + numpy 特征（RMS/有效时长/频谱质心/高低频占比/过零率）+ ffmpeg 频谱图与波形图；图像逐张目检。
> 置信度说明：**高**=客观特征明确；**中**=可分组、用途候选；**待试听**=元素音色/拾取档位/旋律类型无法自动判定，需本地播放确认。

## 1. 总览

| 类别 | 数量 | 结论 |
|---|---|---|
| 图像 | 9 个文件（8 个有效 + 1 重复） | 6 类用途基本齐备；3 张图集为白底需抠图；1 个重复文件待删 |
| BGM | 6 条 | 候选分 Boss / 营地 / 氛围三组；**氛围组是否为无旋律环境音待试听**；3 条存在硬截断 |
| 音效 | 22 条 | 可分低频厚重 / 高频清脆 / 中频混合 / 极弱短音四类；**具体到每条音效用途需试听定档** |

## 2. 图像归类

| 文件 | 对应用途 | 帧/内容 | 置信度 | 处理注意 |
|---|---|---|---|---|
| 暗系命中.webp | 暗系命中（暗影/毒素溅射） | 单张，紫漩涡+毒绿飞溅+少量金黄内芯 | 高 | 背景基本干净，可直接用 |
| 暴击裂光图集.webp | 暴击裂光序列 | 2×2 共 **4 帧**，金白爆裂 | 高 | **白底需抠透明/黑底**；帧大小顺序：左上(小)→右上(最大)→左下(次大)→右下(小)，切帧按此排序 |
| 击杀溃散图集.webp | 击杀溃散/化灰序列 | **3 帧**，灰黑+暗红余烬+少量绿烟 | 高 | 白底需抠图；绿烟边保留 |
| 震地冲击图集.webp | 震地环形尘浪序列 | 2×2 共 **4 帧**（需求 3 帧），环浪+裂纹+中心火光 | 高 | 白底需抠图；多 1 帧，可取前 3 帧或直接用 4 帧；右下绿烟边清理 |
| 受击闪白.webp | 受击闪白 | 单张浅灰白圆晕 | 中 | 白底、对比偏弱；可作半透明白晕，或直接用程序白模替代 |
| 树冠叶蔟图集.webp | 树冠叶簇 6 形态 | 2×3 共 **6 团**：针叶/阔叶团冠/歪颈枯冠/多枝桠/矮丛冠/蕨叶冠 | 中 | 白底需抠图；**洋红/粉色描边杂色需清理**；为整树立绘而非纯叶簇纹理，接入时按 billboard 树冠或裁剪使用 |
| 树皮-青绿苔林.webp | 树皮·青绿苔林 | 深褐灰裂纹+暗绿青苔 | 高 | 接入前验证四方连续平铺是否接边 |
| 树皮-暮秋湿地.webp | 树皮·暮秋湿地 | 暖棕褐干裂 | 高 | 同上，验证平铺 |
| 树皮-暗夜泽地.webp | 树皮·暗夜泽地 | 冷靛紫灰 | 高 | 同上，验证平铺 |
| ai-image-3 (1).webp | **与「震地冲击图集.webp」MD5 完全相同** | 重复 | 高 | 删除其一 |

### 图像缺口 / 待补

- 树冠变色版（秋褐落叶冠、冷霜月苔冠）未出，当前仅深绿版。
- 3 张序列图集 + 树冠图集均为白底，游戏特效为加法叠加，**白底会泛成白光，必须先去背成透明底或纯黑底**。
- 树皮三张需在程序平铺下确认左右/上下边缘无缝。

## 3. BGM 归类（6 条）

### 3.1 客观特征

| 文件 | 响度 LUFS | 有效时长 | 频谱/波形特征 | 候选分组 |
|---|---|---|---|---|
| bgm1 | -16.5 | ~40s | 前 1/3 弱、后 2/3 渐强饱满，推进感强 | **Boss 战（候选）** |
| bgm4 | -12.3（最响） | ~31s | 整段饱满均匀，中部两处鼓包起伏，能量最高 | **Boss 战（候选）** |
| bgm3 | -16.3 | ~27s | 整段平稳均匀，无明显推进 | **营地（候选）** |
| bgm6 | -20.2（最静） | ~26s | 最细最安静，振幅低 | **氛围层（候选）** |
| bgm2 | -17.7 | ~40s | 前半弱、后半强，尾部略收 | 氛围层 / 备选 Boss |
| bgm5 | -15.5 | ~40s | 前半饱满密集、后半明显转弱稀疏，渐弱收尾 | 氛围层（后半转弱可作场景淡出） |

### 3.2 风险与待试听

- **氛围层存疑**：6 条频谱都带明显节拍竖条（打击/节奏成分），未出现均匀无旋律的环境噪声纹理；需试听确认 bgm6/bgm2/bgm5 哪条可作氛围底噪，若都带旋律则氛围层 3 条需重新生成。
- **硬截断**：bgm3、bgm4、bgm6 约 26-28s 处直接切黑场，无淡出；容器虽 45s，有效内容不足。做无缝循环前需补尾音交叉，或重新生成带循环接缝的版本。
- **循环接缝**：所有曲目首尾响度/配器是否衔接需试听确认，提示词要求可无缝循环。
- 建议试听顺序：先定两条 Boss（bgm1 / bgm4），再定营地（bgm3），剩余三条甄别氛围层。

## 4. 音效归类（22 条）

### 4.1 客观特征与聚类

> 特征：质心=频谱明亮度；低频=200Hz 以下占比；高频=4000Hz 以上占比；有效时长=超出噪声门限的区间。

| 文件 | 有效s | 质心Hz | 低频 | 高频 | 过零率 | 波形包络 | 聚类 | 候选方向（待试听） |
|---|---|---|---|---|---|---|---|---|
| 音效1 | 0.30 | 10304 | 0 | .93 | .741 | 双脉冲短突发 | 高频清脆 | 轻击 / 金属碎裂 |
| 音效2 | 0.88 | 5643 | .02 | .51 | .316 | 稀疏细碎持续 | 高频持续 | 元素附着（电/毒） |
| 音效3 | 0.41 | 131 | .96 | 0 | .009 | 低频重击长尾 | 低频厚重 | 重击 / 物理钝击 |
| 音效4 | 0.62 | 433 | .03 | 0 | .029 | 晚起音持续块 | 低频持续 | 药水 / 穿戴 / 持续闷响 |
| 音效5 | 0.53 | 5293 | .36 | .50 | .193 | 突发后长拖尾 | 中频混合 | 元素爆发（火） |
| 音效6 | 0.30 | 407 | .32 | 0 | .020 | 双脉冲中频 | 低频混合 | 拾取递进 / 轻击 |
| 音效7 | 0.54 | 4778 | .09 | .43 | .237 | 三段稀疏 | 中频混合 | 穿戴 / 元素附着 |
| 音效8 | 0.78 | 2168 | .70 | .27 | .224 | 回声+右侧重击 | 低频厚重 | 合成 / 重击 / 碰撞 |
| 音效9 | 0.16 | 967 | .01 | .03 | .033 | 尖锐短爆 | 中频混合 | 暴击 / 短促爆裂 |
| 音效10 | 0.80 | 6137 | 0 | .55 | .494 | 起音+细碎持续 | 高频清脆 | 格挡金属 / 电流 |
| 音效11 | 0.24 | 1024 | .70 | .09 | .039 | 紧凑低频团 | 低频厚重 | 开门宝箱 / 闷击 |
| 音效12 | 0.59 | 7256 | 0 | .98 | .616 | 弱高频持续 | 高频清脆 | 金币叮当 / 冰霜 |
| 音效13 | 0.79 | 120 | .90 | 0 | .004 | 低频长轰鸣 | 低频厚重 | 击杀溃散 / 坠地轰鸣 |
| 音效14 | 0.31 | 2628 | 0 | .19 | .121 | 突发拖尾 | 中频混合 | 轻伤受击 / 轻击 |
| 音效15 | 0.90 | 10539 | .01 | .86 | 1.024 | 高频持续嘶声 | 高频持续 | 元素附着（电） |
| 音效16 | 0.73 | 6245 | .01 | .69 | .428 | 起音+持续 | 高频清脆 | 格挡 / 金属 |
| 音效17 | 0.17 | 3898 | .01 | .28 | .208 | 弱短三角 | 极弱短音 | UI 点击 / 闪避脚步 |
| 音效18 | 0.80 | 3884 | .08 | .36 | .113 | 平稳持续噪声 | 中频持续 | 元素（火/环境） |
| 音效19 | 0.42 | 5991 | .01 | .68 | .501 | 弱小团 | 高频清脆 | UI 切换 / 金币 / 冰霜 |
| 音效20 | 0.95 | 94 | .96 | 0 | .004 | 起伏低频轰鸣 | 低频厚重 | 击杀 / 大地震动 / 宝箱 |
| 音效21 | 0.38 | 6917 | .01 | .73 | .357 | 突发拖尾 | 高频清脆 | 拾取普通 / UI 切换 |
| 音效22 | 0.92 | 5616 | .14 | .50 | .139 | 递进上扬 | 中频混合 | 拾取珍藏 / 稀有提示 |

### 4.2 试听定档对照（22 用途位）

> 下表用途来自素材提示词清单；候选列是脚本初判，**最终以试听为准**。试听时按「打击突发感 / 元素音色 / 提示音递进 / 低频轰鸣」四类对号入座。

| 目标用途 | 音色特征 | 候选（按优先级） |
|---|---|---|
| 物理轻击 | 短、中高频、干脆 | 音效1、音效14、音效17 |
| 物理重击 | 低频闷击、长尾 | 音效3、音效11、音效8 |
| 暴击 | 突发+强冲击、尖锐 | 音效9、音效8、音效3 |
| 火焰命中 | 呼呼噪声偏暖、低频 | 音效5、音效18 |
| 冰霜命中 | 高频叮当碎裂 | 音效12、音效19 |
| 闪电命中 | 滋滋脉冲持续 | 音效2、音效15 |
| 毒素命中 | 黏湿嘶声 | 音效7、音效21 |
| 击杀 | 低沉溃散轰鸣 | 音效13、音效20 |
| 轻伤受击 | 短促闷、偏低频 | 音效14、音效6 |
| 重伤受击 | 低频沉重 | 音效4、音效8 |
| 格挡金属 | 高频铿锵带回响 | 音效10、音效16 |
| 闪避脚步 | 轻量短破风 | 音效17、音效19 |
| 拾取普通 | 轻摩擦+短提示 | 音效21、音效17 |
| 拾取稀有 | 双音递进 | 音效6、音效22 |
| 拾取珍藏 | 华丽和弦上扬 | 音效22、音效5 |
| 金币 | 清脆叮当 | 音效12、音效19 |
| 装备穿戴 | 皮革+扣件轻响 | 音效7、音效4 |
| 喝药 | 拔塞+吞咽 | 音效4、音效18 |
| 开门/宝箱 | 木轴闷响 | 音效11、音效20 |
| 熔炉合成 | 金属敲击+火星 | 音效8、音效9 |
| UI 点击 | 极短轻滴 | 音效17 |
| UI 切换 | 轻划过 | 音效19、音效21 |

### 4.3 音效技术处理

- 每条容器为 1s 立体声 44.1kHz，有效内容 0.17-0.95s，**首尾有静音尾，接入前需裁静音**并按用途压到 0.05-0.3s（击杀/宝箱可放宽到 0.3s）。
- 音效17 音量极低（RMS 0.014），若用作 UI 音需增益；音效13/20 低频轰鸣偏长，注意不要压连招。
- 元素音色（火/冰/电/毒）与拾取档位（普通/稀有/珍藏）客观特征区分度低，必须试听甄辨。

## 5. 待办顺序建议

1. **先删重复**：`ai-image-3 (1).webp`。
2. **图像去背**：暴击/击杀/震地/树冠 4 张白底抠透明或黑底，清理树冠洋红边；验证树皮平铺。
3. **BGM 试听定档**：确认两条 Boss、一条营地、三条氛围；硬截断的三条补循环尾或重生成。
4. **音效试听定档**：按 4.2 对照表逐条打勾，裁静音、压时长、统一响度。
5. 定档后再登记进游戏素材表并接渲染/音频通道，保留程序化回退。

## 6. 重命名后核对（2026-12-23 更新）

> 用户已按试听把音效/BGM 重命名。本节为客观特征复核；特征仅作参考，**最终以试听为准**。

### 6.1 齐全性

- BGM/氛围 6 条：`bgm_boss_epic`、`bgm_boss_pressure`、`bgm_camp`、`amb_forest_lake`、`amb_autumn_swamp`、`amb_night_marsh` —— 2 Boss + 1 营地 + 3 氛围，齐。
- 音效 22 条：战斗 12（`hit_light / hit_heavy / hit_crit / hit_fire / hit_ice / hit_lighting / hit_poison / kill / hurt_light / hurt_heavy / block_metal / dodge_step`）+ 交互 10（`pickup_common / pickup_rare / pickup_treasure / coin / equip / potion / door_chest / forge / ui_click / ui_tab`）—— 22 用途位全覆盖，无遗漏。

### 6.2 必须处理的问题

| 项 | 问题 | 建议 |
|---|---|---|
| `hit_lighting.wav` | **拼写错误**：`lighting`（照明/打光）应为 `lightning`（闪电） | 改名 `hit_lightning.wav`，避免后续音频 key 拼错 |
| `dodge_step.wav` | 客观特征为低频长轰鸣（质心 94Hz、低频占比 0.96、有效 0.95s），与「轻短脚步/破风」反差大，疑似与击杀/震动类错配 | 试听复核；若确为轰鸣，应与 `kill` 或重伤类互换，脚步另选轻短高频条 |

### 6.3 氛围层能量复核（待试听确认）

| 文件 | RMS | 有效时长 | 复核意见 |
|---|---|---|---|
| `amb_autumn_swamp` | 0.050（最静） | 26.4s | 最接近环境底噪，可用 |
| `amb_forest_lake` | 0.129（偏高能） | 30.7s | 能量接近战斗曲，不像纯环境层，需试听确认是否带旋律/节拍 |
| `amb_night_marsh` | 0.122（偏高能） | 40.5s | 前半段密集饱满，需试听确认是否适合做低音量氛围底噪 |

### 6.4 音色档位存疑（建议试听再定，不阻塞）

- `block_metal`：质心 2628Hz、高频占比仅 0.19，金属铿锵感偏弱，可复核是否够「格挡金属」。
- `hit_poison`：高频占比 0.69、偏嘶声，毒素黏湿感不足，可复核。
- `pickup_treasure`：平稳持续噪声包络，缺少上扬和弦/珍藏感，可复核。
- `equip`：递进式包络，偏提示音而非皮革扣件声，可复核。
- `potion`：中高频持续，拔塞/吞咽特征不明显，可复核。
- `forge`：低频厚重轰鸣，金属敲击火星感偏弱，可复核。
- `hit_light`：持续型包络而非突发短击，轻击起音感可复核。
- `hit_crit`：中频混合、冲击力不强，暴击的爆发感可复核。
- `ui_click`：短突发但峰值 1.0，偏响，作 UI 音需压低增益。

### 6.5 技术处理（接入前统一做）

- 22 条音效均为 1s 容器、带静音尾，接入前裁静音并压时长（UI/轻击 ≤0.1s，打击 0.1-0.2s，击杀/宝箱 ≤0.3s）。
- `ui_tab`（RMS 0.014）与 `hit_ice`（峰值 0.26）音量偏低，需增益；`hurt_heavy`、`forge` 偏长偏响，注意不压连招。
- 三条氛围/BGM 硬截断（约 27s 黑场）需补循环尾或重生成无缝版。

## 7. 本轮接入状态（2026-12-23 实施）

### 7.1 已接入

**音频通道**
- 音乐轨登记进 `audioCatalog.js`：`camp`（营地）、`boss_epic`（Boss 战）、`boss_pressure`（备用）、`amb_forest_lake / amb_autumn_swamp / amb_night_marsh`（氛围层，`ambient: true`，gain 0.06）。
- 混音器由「单轨切换」改为「切换轨 + 可叠加氛围轨」：`sync` 增加 `ambient` 参数；氛围轨与切换轨可同时播放，共享暂停/封锁/语音闪避衰减。
- 场景选曲（`createGame.js`）：菜单→`menu`，营地→`camp`，地牢→`dungeon`，存活 Boss→`boss_epic`；地牢按主题叠氛围：crypt→forest_lake、ember→autumn_swamp、abyss→night_marsh。
- 反馈采样表 `FX_AUDIO` 26 条：命中分层（hit/crit/heavy/slam/swingHit/fire/cold/lightning/poison）、受伤格挡闪避（hurt/hurt_heavy/block/dodge）、掉落交互（pickup/rare/legend/coin/equip/potion/craft/door_chest/ui_click/ui_tab）。采样优先播放，未就绪回退原有合成提示音，不重复发声。
- 已接调用点：命中（crit/hit）、格挡、闪避（`dodge_step`）、稀有/珍藏/金币/装备/药水/锻造/拾取。
- `kill.wav` 未复制、未登记；世界击杀处的 `kill` 音效调用已移除（埋点 `game:kill` 保留）。

**图像 / 特效通道**
- 新帧登记进 `FX_TEXTURES`：`crit_burst`(4 帧)、`slam_shock`(4 帧)、`kill_dissolve`(3 帧)、`hit_shadow`(单帧)、`hurt_flash`(单帧)。
- 双通道 `fxKeyForEffect`（3D `renderer3d.js` / 2D `renderer.js`）同规则补映射：`crit→crit_burst`、`slam→slam_shock`、`death/bossDeath→kill_dissolve`、`hurt_flash→hurt_flash`、`hit_shadow→hit_shadow`；3D 侧补对应挂高与尺寸布局。贴图未就绪仍回退程序化绘制。
- `hurt_flash`（玩家受伤白晕）已挂到玩家真实受伤分支（与血溅同批，0.22s，半径 20）；受伤音效按伤害量分档：≥18% 最大生命走 `hurt_heavy`，否则 `hurt`。
- 树皮按主题接线：crypt→`bark-crypt`、ember→`bark-ember`、abyss→`bark-abyss`，替换原共用旧树皮。

### 7.1.1 打击手感底座（阶段 1，纯程序、保留程序化回退）

- **命中停顿 hitStop 分级**：普通 30ms / 暴击 70ms / 重击 100ms；`stopScale 0.12`，仅暂停怪物/盟友/投射物/预警圈/Boss 区/特效/掉落物/通道技能与暴风雪，玩家回血、输入、相机、任务提示仍走原时长；DoT（quiet）不触发。低端粗指针机（`lowPower`）整体关闭停顿。
- **击退与受击硬直**：普通怪/Boss 工厂加 `kbX/kbY/kbUntil`；命中沿玩家指向怪方向击退，力度普通 24 / 暴击 38 / 重击 32；Boss·冠军 ×0.12、精英 ×0.25、大体型（radius>26）再 ×0.55；`kb>2` 才写入，硬直 130ms；反伤/召唤物/队友/祝福守护/反伤反射/血誓不击退。击退位移逐帧 ×0.82 衰减并 `moveCircle` 防穿墙；硬直只锁普通怪追击，Boss 保留自身出招节奏。
- **防御停顿**：闪避 20ms、格挡 40ms，复用原有 block 贴图与 dodge/block 音效。
- 自测契约新增 `hitStop tiers and knockback`：断言普通 30 / 暴击 70 / 重击 100 / DoT 不停顿不击退；`selftest-20261218.mjs` 28 条全过，`vite build` 通过。

### 7.1.2 高难敌人光环与描边（阶段 2，纯程序、保留程序化回退）

- **档位分级标识**（3D `ensureRankFx` / `updateRankFx`，懒建复用）：普通怪仅保留暗红淡影环；强化冠军蓝环 `#6f8cff`；精英词缀色环（`eliteAura`，缺省金 `#e0a83f`）+ 地面旋转光纹盘 + 周身 5 颗环绕 mote；Boss 金环 `#f2d45c` + 周身 10 颗火焰环。
- **背面壳加法描边**：精英/冠军/Boss 罩一个略放大的 sphere 壳，`BackSide` + 加法混合 + 低透明度，透出边缘轮廓光（免后处理）；壳与光纹挂顶层 group，不进 body 子组，生产 GLB 隐藏身体时不被移除。
- **词缀配色**：8 条精英词缀（狂暴/坚硬/冰冷/火焰/闪电/吸血/幻影/召唤者）色值取自 `ELITE_MODS[*].color`，主词缀色即 `eliteAura`；多条词缀先取主色，地面暂不叠多点。
- **Boss 登场演出**：首次接战非终章 Boss 补金色光柱（`pillar`）+ 地面 `nova` 爆发 + 4 点震动；终章 `echo_shadow` 保留原冷色回声与台词；击杀爆裂/震动/Boss 音/首杀光柱沿用既有 `bossDeath`。
- **降级**：`lowPower`（粗指针机）关闭描边壳、周身 mote、火焰环、冠军残像、词缀形态、Boss 雾气，退回地面单环；2D overlay 冠军补蓝描边，精英/Boss 配色与 3D 对齐。
- **冠军虚影残像**：冠军身后 2 个半透蓝 glow 团，沿 `facingDir` 反方向延迟偏移，相位闪烁淡出。
- **词缀差异化周身形态**：按主词缀 key 分派形态（`affixRankKind`）——狂暴/火焰→绕身火焰 sprite；坚硬→四周立岩刺锥；冰冷→居中上浮寒霜光点；闪电→快闪电弧光点；吸血→慢旋暗红血 mote；幻影→半透大虚影漂浮；召唤者→绿色孢子上浮；未知回退普通 mote。
- **Boss 雾气**：身侧 3 个低透明雾团慢速绕身漂浮 + 一层更大更淡的地面雾盘，颜色取 Boss accent。
- 自测契约新增 `elite affix palette`：断言 8 条词缀 key 齐全、色值为合法 hex；`selftest-20261218.mjs` 28 条全过，`vite build` 通过。

### 7.1.3 Particle 素材接入（E 类贴图，P0+P1 第一批）

- **素材转换**：公共库 `shared/art/vfx/kn/particle` 选定 17 张，512² PNG → 256² webp（quality 80，保留 alpha，透明区黑底、无白背），落 `public/images/fx/fx-*.webp`；帧表登记进 `FX_TEXTURES`（E 类，47 key / 71 帧）。
- **双通道映射**（`renderer3d.js` / `renderer.js` 的 `fxKeyForEffect` 同规则；3D 叠加在程序几何之上，2D 贴图就绪即替代程序绘制、未就绪回退）：

| type | fx key | 角色 |
|---|---|---|
| holy_fire | fx_floor_disc | 火焰光环底盘 |
| blizzard_ground | fx_smoke_puff（3 帧轮换） | 雪雾底盘 |
| aura_cold | fx_floor_disc | 寒霜底盘 |
| aura | fx_magic_circle | 灵光法阵 |
| inferno_cone | fx_fire_burst | 火锥爆燃中心 |
| aura_light | fx_arc_burst | 电弧团 |
| bloodlust | fx_smoke_puff（3 帧轮换） | 血气雾团 |
| blink | fx_floor_ring | 闪现残影环 |
| levelup | fx_trail_streak | 升级光柱 |
| pillar | fx_trail_streak | 掉落 / 登场光柱 |

- **染色**：3D 侧上述元素贴图按特效色乘色（灰白底贴元素配色）；光柱/升级补 `fxLayoutForEffect` 挂高 y=1.2、残影环 y=0.5。2D overlay `drawFxTexture` 同步补元素色乘色：`TINT_FX_TYPES` 与 3D 染色集合对齐，离屏 canvas `multiply` 预染并按 `fxKey:frame:color` 缓存，未就绪回退程序绘制。
- **保留程序回退**：贴图未就绪 `fxKey` 为空 / 纹理 null 时自动回退程序化绘制；程序几何底座未拆。
- **自测**：`selftest-20261218.mjs` 28 条全过；帧表↔磁盘↔渲染器引用一致性校验通过（17 张 webp 全进 dist）；`vite build` 通过（仅既有 chunk>500kB 警告）。

### 7.1.4 火焰粒子换 fx_flame_puff（3 帧火雾）

- **接入范围**：`spawnFlameRing`（火球爆裂 / 岩浆爆裂 / 圣火光环 / Boss 火焰环）、岩浆柱 `column`、火锥 `inferno_cone` 内火焰射线，程序竖舌 `flameTexture` 改为优先绑团状火雾 `fx_flame_puff`（3 帧按精灵相位轮转）。
- **实现**：新增 `makeFlameSprite(color, opacity, phase)`（先绑程序纹理回退、打 `flamePuff` 标记、记 `puffFrame`）与 `applyFlamePuffMap(sprite)`（就绪后覆盖 `material.map`）；`syncEffects` 统一遍历 `entry.parts.flames / column` 补贴图，未就绪保留程序火焰纹理。
- **保留程序回退**：贴图懒加载未命中时全程用 `flameTexture`，不黑屏、不阻断玩法。
- **本轮未替换**：词缀火焰环绕 bit、投射物 / 火灵跟随焰、`attach_fire` 身体附着（已走帧表）仍用程序纹理，留待下批评估。
- **自测**：`node --check` + 28 条自测全过；3 帧 webp 全进 dist；`vite build` 通过（仅既有 chunk>500kB 警告）。

### 7.1.5 P0 空白位表层贴图（blade_strike / ice_shard / thorns）

- **复核结论**：P0 清单中 charge（charge_trail）、whirl（whirlwind_blade）、frost_nova（shockwave_cold）、aura（fx_magic_circle）、lava（lava_ground）此前已接表层贴图，本轮核实贴图在盘、映射生效，未重复叠加。
- **新接入双通道映射**（`renderer3d.js` / `renderer.js` `fxKeyForEffect` 同规则，复用已登记备用 key，无新转素材）：

| type | fx key | 角色 | 染色 |
|---|---|---|---|
| blade_strike | fx_slash_wide | 近战挥击弯月刀光表层 | 按技能色 |
| ice_shard | fx_star_spark（2 帧） | 坠落冰片落点星芒/雪亮点 | 不染色（冷白） |
| thorns | fx_ring_thin | 荆棘爆发底盘淡环 | 按词缀色 |

- **实现**：blade_strike 原提前 return 跳过末尾通用叠加层，改为只设 `kind='none'`，让表层贴图精灵由 createEffect 末尾通用 fxSprite 层挂载；程序几何 / 2D 路径回退保留。ice_shard 冰片锥、thorns 尖刺藤蔓本体仍为程序几何（素材缺口），仅表层叠贴图。
- **染色集合**：3D `tintTypes` 与 2D `TINT_FX_TYPES` 对齐补 `blade_strike`、`thorns`；`ice_shard` 不染色。
- **自测**：`node --check` 两文件 + 28 条自测全过；三张 webp 全进 dist；`vite build` 通过（仅既有 chunk>500kB 警告）。

### 7.1.6 aura_light 绕圈火花换 fx_star_spark

- **改动**：aura_light 6 颗绕圈电火花由几何 `sphere` 改为 `glowTexture` 精灵（先回退），`applySparkStarMap` 每帧补贴 `fx_star_spark`（2 帧按相位取帧）；明灭 / 环绕动画沿用原 sync 驱动。未就绪保留 glow 柔光点回退。
- **未动**：表层 `fx_arc_burst` 电弧团、8 段折线仍保留；2D 回退路径不变。
- **自测**：`node --check` + 28 条自测全过；`vite build` 通过（仅既有 chunk>500kB 警告）。

### 7.1.7 pillar / levelup 起手叠 fx_muzzle_jet

- **改动**：pillar、levelup 起手阶段（前 45% 生命周期）叠加 `fx_muzzle_jet` 喷发柱精灵，起手炸开、随时间衰减淡出。
  - 3D：createEffect 末尾为两类补 `parts.muzzle` 精灵（先绑 glowTexture 回退），`applyMuzzleJetMap` 补贴贴图；sync 段按 `p=1-t<0.45` 显隐、缩放与透明度。
  - 2D：新增 `drawMuzzleJet`，贴图命中路径与 pillar/levelup 回退分支都叠加；未就绪不绘制。
- **保留**：表层 `fx_trail_streak` 长条、纯色柱体/椭圆环回退不变；muzzle 按元素色染色沿用 tintTypes。
- **自测**：`node --check` 两文件 + 28 条自测全过；`fx-muzzle-jet.webp` 进 dist；`vite build` 通过（仅既有 chunk>500kB 警告）。

### 7.1.8 词缀火焰 bit / 投射物跟随焰续换 fx_flame_puff

- **改动**：
  - 精英词缀 `flame` 环绕 bit：`flameTexture` 精灵改 `makeFlameSprite`，`updateRankFx` 的 `affixBits` 循环内 `applyFlamePuffMap` 补贴 puff 帧。
  - 火球投射物主体 `flame` 与 5 条尾迹 `wisp`：改 `makeFlameSprite`，投射物更新段主体与尾迹循环分别补贴 puff 帧。
- **保留程序回退**：贴图未就绪保留 `flameTexture` 竖舌；`attach_fire` 身体附着（走 attach-fire 帧表）、营地火盆装饰焰不在本轮范围，仍用程序纹理。
- **自测**：`node --check` + 28 条自测全过；`vite build` 通过（仅既有 chunk>500kB 警告）。

### 7.1.9 环境 E1 · 树冠 billboard 挂接（renderer3d.js）

- **改动**：6 张 `canopy-1..6` billboard 从悬空登记接入装饰工厂；**当前仅蕨丛 `canopy_6` 实际启用**，树型已回退（见下）。
  - 分组：整树型 `canopy_1/3`（tree）、冠团型 `canopy_2/5`（crown，叠几何干）、枯枝 `canopy_4`（tree）、蕨丛 `canopy_6`（fern，贴地）。
  - 纹理懒加载：`ensureCanopyTexture(key)`（Image 缓存 → 2D Canvas 中转 → CanvasTexture），`applyCanopyMap(sprite)` 在自然装饰帧循环补贴；贴图未就绪时保留几何兜底树，就绪后隐藏兜底。
  - 遮挡：billboard 大树进 `occluderDecor`，`crownMeshes=[sprite]`，沿用现有轮廓淡出；兜底几何不进遮挡判定。
  - `lowPower` 档不挂 billboard，直接走几何树。
- **保留回退**：贴图未 complete / 无 naturalWidth 返回 null，几何兜底可见；加载失败兜底不隐藏。
- **树型回退（2026-12-23 复验）**：写实插画风树型 billboard（中心发光 + 洋红杂边 + 高细节）与低多边形几何场景违和，`TREE_BILLBOARD_ENABLED=false`，`tree/maple/dead_tree` 全部走原几何树；仅蕨丛 `canopy_6` 保留。代码分支保留，待补块面俯视风树素材后开启。
- **已知限制**：
  - 三主题写实绿色图乘 `leafTint`，ember/abyss 主题适配有限，三主题专属树色属缺口 C1。
  - billboard Sprite 不参与合批，每棵独立 draw call；装饰密度低，增量可控。
- **黑块修复（2026-12-23 复验，根因定位）**：
  - **真正根因**：遮挡淡出 `applyCrownOpacity` 在 opacity 回到 1（`blended=false`）时会把材质 `transparent` 关回 `false`。three r152 切到不透明程序后片元强制 alpha=1，billboard 贴图精灵退化为实心，透明区黑底露出。时序吻合：未触发遮挡时正常 → 走入遮挡淡出正常 → 走出遮挡 transparent 被关 → 黑块。几何实体冠团本就该不透明，原翻转对它无问题；贴图精灵必须恒透明。
  - **修复**：`occlusionFade.js` `applyCrownOpacity` 对 `mesh.isSprite` 的 billboard 材质恒保持 `transparent=true`、`depthWrite=false`，只随淡出调 opacity，不翻转透明开关。
  - **附带规范化**：`ensureCanopyTexture` 经 2D Canvas 中转再建 CanvasTexture（同 glowTexture 链路）；6 张 canopy webp 用 PIL exact alpha 重存（原图备份工作区 backup-canopy）。
- **悬浮离地修复（2026-12-23 复验）**：
  - **根因**：6 张图四周透明留白不一致（枯枝/蕨丛主体在画布中部，下方留约 30% 空），Sprite 按画布中心对齐导致主体悬空；同时 LAYOUT 宽高比字段被误当比值相除，宽度算错。
  - **修复**：素材按 alpha bbox 裁紧贴边（备份 backup-canopy-trim）；`CANOPY_LAYOUT` 改存 `ratio=宽/高`，整树/枯枝/蕨丛 Sprite 中心 y=H/2 底边落地，冠团挂几何干上方。
- **自测**：`node --check` + 28 条自测全过；`vite build` 通过；6 张 webp 已进 `dist/terrain/prop/`。待浏览器复验黑块消除。

### 7.1.10 环境 E2 · 环境光点动态化（renderer3d.js，纯程序零素材）

- **背景**：萤火虫 / 余烬 / 魂火三类光点原为静态 `makeGlowSprite`（径向柔光盘），无动画。
- **改动**：
  - 新增 `envMotes` 数组（构造 / 场景重建 / 重置三处初始化）；`registerMote(sprite, tx, ty, salt, ampY, drift)` 闭包登记基础位置、基础透明度、随机相位与频率、漂浮幅度与漂移半径。
  - 已登记：`ember_mote` 双光点（ampY 0.06/0.08）、`wisp` 辉光 + `core` 白心（同相位跟随，ampY 0.12）、`firefly` 辉光（ampY 0.08）；`lily` 花苞微光保持稳定，不登记。
  - `updateEnvMotes()` 每帧在 syncEffects/syncTelegraphs 后调用：y 轴正弦上下漂浮、x/z 余弦缓慢漂移，透明度按呼吸曲线在基础值的 0.72~1.0 倍间明暗起伏。
- **降级与回退**：`lowPower` 档直接早退，光点保持静态；无素材依赖，无黑屏/阻断风险。
- **自测**：`node --check` + 28 条自测全过；`vite build` 通过。待浏览器复验漂浮/呼吸节奏。

### 7.1.11 环境 E3 · 植被微风摇摆（renderer3d.js，纯程序零素材）

- **背景**：树冠 / 蕨丛原本静止，无风吹动势。
- **改动**：
  - 新增 `swayNodes` 数组（构造 / 场景重建 / 重置三处初始化）；`registerSway(node, tx, ty, salt, amp)` 闭包登记基准旋转、随机相位与频率、摆动幅度。
  - 已登记：独立树 `tree`/`maple` 的冠团子节点（几何团冠 + billboard sprite 分支）、蕨丛 `canopy_6` Sprite；只摆冠层，树干不动。
  - `updateSway()` 每帧在 `updateEnvMotes` 后调用：冠团绕 z/x 轴小幅正弦摆动（冠团幅度约 0.03~0.045 rad，蕨丛约 0.05 rad），y 轴不转避免整团打转。
- **边界与回退**：
  - 合批 InstancedMesh（几何灌木 `bushA/B`、芦苇 `reed`、蘑菇 `mushroom`、睡莲叶）为 StaticDraw，本轮不逐帧改实例矩阵，保持静态；枯枝 `dead_tree` 不摆。
  - 摆幅极小，冠团水平位移可忽略，不改变遮挡判定；`lowPower` 档早退保持静态；无素材依赖。
- **自测**：`node --check` + 28 条自测全过（连跑 3 次稳定）；`vite build` 通过。待浏览器复验风摆节奏。

### 7.1.12 环境 E4 · 地面雾团（renderer3d.js，程序柔盘零素材）

- **背景**：场景仅单色 `THREE.Fog` + 纯色背景，无贴地雾团层次；远景剪影待 C5 素材。
- **改动**：
  - 新增 `groundFog` 数组（三处初始化）；场景重建时按地图范围散布贴地压扁柔盘 Sprite，分远近两层：近层大而淡（scale 2.4~3.6、opacity 0.05~0.08、y 0.16），远层小而略深（scale 1.4~2.2、opacity 0.07~0.11、y 0.22）。
  - 材质：`glowTexture` 径向柔盘、`NormalBlending`（弥合地面、不发光）、`depthWrite=false`、`fog:true`；颜色取主题雾色，近层略提亮、远层略压暗。
  - `updateGroundFog()` 每帧在 `updateSway` 后调用：缓慢水平漂移 + 呼吸明暗；数量按地图面积 `/44` 封顶，控制 Sprite draw call。
- **边界与回退**：`lowPower` 档不生成雾团、不更新；远景剪影层（树影/山脊/雾带）待缺口 C5 素材就绪后接入，本轮未上程序化外围团块（避免边缘穿帮）。
- **自测**：`node --check` + 28 条自测全过（连跑 3 次稳定）；`vite build` 通过。待浏览器复验雾团层次与漂移节奏。

### 7.2 已登记、暂未挂实体（下一轮）

- **Particle 备用贴图**：E 类备用 key 均已挂 type——`fx_ring_thin`→thorns、`fx_star_spark`→aura_light/ice_shard、`fx_slash_wide`→blade_strike、`fx_muzzle_jet`→pillar/levelup；暂无未挂实体的备用 particle key。
- **未接入的程序化位**：axe_sweep（3D/2D 推进 head 已贴现有 `slash` 图集随推进移动，`fx_slash_wide` 单帧弯月备用，未重复接入）、telegraph（预警虚线保留可读性，暂不替换）、投射物本体；冰晶/血滴/荆棘/法球本体素材缺口见 `docs/archive/completed-20261223/particle-fx-matching-20261223.md` 第 4 节，暂不补。
- **备用贴图后续挂接点**：`fx_muzzle_jet` 已用于 pillar/levelup 起手喷发；`fx_star_spark` 已用于 aura_light 绕圈火花与 ice_shard 落点；`fx_flame_puff` 已覆盖火焰环/岩浆柱/火锥/词缀火焰 bit/投射物跟随焰；剩余程序火焰位仅 `attach_fire` 身体附着（走 attach-fire 帧表）与营地火盆装饰焰。下一批评估。

- **树冠 billboard**：6 张 `canopy-1..6` 已在 E1（7.1.9）挂接 tree/maple/dead_tree/bush 位。遗留：边缘洋红/粉色杂边待后处理去边；三主题专属树色、针叶/蕨丛等变体属缺口 C1/C2。
- `hit_shadow`（暗影/毒素命中暗痕）：双通道映射已挂，暂未在普通命中层叠加；留作后续按元素分流的暗影/毒素命中贴图。
- `boss_pressure`：备用 Boss 轨，当前 Boss 战统一用 `boss_epic`，未接第二种触发。
- `ui_click / ui_tab / door_chest`：采样预留，尚未挂到 UI 委托 / 宝箱门交互调用点。

### 7.3 仍待素材后处理（不阻塞代码接入）

- `hit_poison` 已顺滑化：钟形衰减 3kHz 亮峰、低通 7kHz、轻压缩 + tanh 软削波去硬尖峰，峰值 1.0→0.51、RMS 对齐 0.055；原始文件备份在工作区 `audio-backup/hit_poison.orig.wav`。若试听仍偏尖可再加深高频衰减。
- `equip`（穿戴装备）已换声：原素材是拖沓渐强的低频轰鸣、无落位起音；现由 `block_metal` 金属起音派生，补 280Hz 厚度、压 5.5k 以上锋利齿音，收短到 0.5s 带 30ms 尾淡出，峰值 0.32、RMS 0.060；原始版备份 `audio-backup/equip.orig.wav`。格挡 `block` 仍用原 `block_metal`，未改动。
- `hit_light`（轻击）已剪短压低：原 1s 内多段断续爆点、高频削波；裁到 0.28s 单次命中窗口 + 25ms 淡出，钟形压 4k 亮峰、低通 5.5k，轻压缩 + 软削波，RMS 0.045、峰值 0.45；原始版备份 `audio-backup/hit_light.orig.wav`。
- 音效裁静音压时长；`ui_tab`/`hit_ice` 增益，`hurt_heavy`/`forge` 控长度；`ui_click` 峰值偏响需压低。
- 三条 BGM/氛围硬截断循环接缝。
- 树冠 6 帧去洋红杂边；树皮三张验证四方连续平铺接边。
- 表内候选音色（block_metal/hit_poison/pickup_treasure/equip/potion/forge/hit_light/hit_crit）按试听再校增益与档位。

