# 剩余纯程序化特效盘点（2026-12-23）

> 范围：战斗 / 技能 / 状态特效。角色建模、地形地砖、场景摆件、道具外观不计入。
> 判定口径：
> - **已接贴图**：`fxKeyForEffect` 映射到 C 类既有图集，或 E 类 particle 表层叠加；贴图未就绪时仍回退程序绘制。
> - **程序纹理**：用 Canvas 程序画出来的 `CanvasTexture`（glow / flame / vortex / shield），不是外部美术贴图。
> - **纯几何 / 路径**：纯色 Mesh 几何（ring/disc/sphere/shard/box/cone/torus/beam）或 2D canvas 路径描边 / 渐变，无任何贴图。

## 1. 已接真实贴图（本轮不再动）

### 1.1 C 类既有图集（`fxKey` 映射，表层贴图）
slash、claw、crit、slam、death / bossDeath、hurt_flash、hit_shadow、hit / spark（火/冰/电/中性四套）、blood、nova（三系冲击波）、frost_nova、magma_burst / fireball_burst、lava、lightning、summon（双套）、heal、barrier（金/灰双套）、block、stun、charge、shout、whirl、portal、grayblood。

### 1.2 E 类 particle 第一批（表层叠加，程序底座保留）
holy_fire（底盘盘）、blizzard_ground（雪雾 3 帧）、aura_cold（底盘盘）、aura（法阵）、inferno_cone（爆燃中心）、aura_light（电弧团）、bloodlust（血气雾 3 帧）、blink（残影环）、levelup（升级长条）、pillar（光柱长条）。
火焰粒子已换 `fx_flame_puff`：火焰环 `spawnFlameRing`、岩浆柱 `column`、火锥 `inferno_cone` 内火焰。

## 2. 仍纯程序化的特效位

### 2.1 程序 CanvasTexture（4 张程序画的图，无外部贴图）

| 程序纹理 | 形态 | 使用位 | 可否换贴图 |
|---|---|---|---|
| glowTexture | 径向柔光盘（128²） | 几乎所有 mote / 火星 / 血滴 / 雪花点 / 电火花 / 周身光点的精灵 | 可由 star / circle 柔光盘替换，但属通用光点，替换收益低；暂留 |
| flameTexture | 三舌竖长火焰（64×96） | 词缀火焰环绕 bit、投射物 / 火灵跟随焰、`attach_fire` 身体附着 | 可续换 `fx_flame_puff`；火环/柱/火锥已换 |
| vortexTexture | 五臂螺旋旋盘（256²） | frost_nova 底盘、whirl 旋风底盘 | 可用 twirl 旋涡 C 形 / light 柔光晕替换 |
| shieldTexture | 六边网格 + 横光环穹顶（256²） | barrier 护盾穹顶罩面 | 素材无半透明罩面，缺口见第 4 节；暂留 |

### 2.2 纯几何 / 纯色片 / 2D 路径（按是否已有表层贴图细分）

#### A. 已有 E/C 类表层贴图，底座仍是程序几何（下一步只强化底座，非空白）

| type | 程序底座构成 | 已叠表层 | 剩余程序部件 |
|---|---|---|---|
| holy_fire | ring + disc + 火焰环 | fx_floor_disc | 环 / 底盘纯色几何 |
| blizzard_ground | disc + ring + 9 条裂纹 box | fx_smoke_puff | 底盘、环、冰裂线段 |
| aura_cold | ring + disc + 12 雪花 sphere | fx_floor_disc | 环、底盘、雪花光点 |
| aura_light | ring + 8 段 beam 折线 + 6 火花 sphere | fx_arc_burst | 环、折线段、火花点 |
| bloodlust | ring + 球壳 + 16 glow 滴点 | fx_smoke_puff | 环、球壳、血滴点 |
| magma_burst / fireball_burst | disc/ring/flash 几何 + 火焰环 + 火星 | shockwave_fire + puff 火焰 | 底盘环、闪光球、火星点 |
| inferno_cone | cone 锥面 + 火焰 | fx_fire_burst + puff 火焰 | 锥面纯色 |
| pillar / levelup | 纯色圆柱 / 竖条 | fx_trail_streak | 柱体本体纯色 |
| barrier | 穹顶 + 双 torus + flash 球 | shield_gold / ash | 双环、闪光球 |
| axe_sweep | 扇形 CircleGeometry + head 精灵 | slash 图集（head 随推进） | 末端扇形纯色面 |

#### B. 完全空白：无任何贴图，纯几何或 2D 路径（素材价值最高）

| type | 3D 现状 | 2D 降级路径 | 场景 | 可复用素材 |
|---|---|---|---|---|
| blade_strike | kind none，无实体 | 双段剑形多边形路径 + 白芯 + 横档 | 近战挥击主刀光 | slash 弯月刀光（备选 fx_slash_wide） |
| charge | 纯色 beam 长条 mesh | 直线描边 | 冲锋 / 冲刺拖迹 | trace 长条拖尾 |
| portal | 双层 torus 纯环 | 三段圆弧描边 | 传送门 / 登场环 | magic 法阵 / twirl 旋涡环 |
| frost_nova | vortex 底盘 + 双 ring + 12 冰棱 shard | 双环 + 径向渐变 + 12 冰棱线 | 冰霜爆发 | vortex 旋盘（程序纹理可换）；冰棱缺口 |
| ice_shard | 几何锥 shard + 几何 puff 球 | 三角冰锥 + 雪雾点 | 坠落冰片 | 冰晶单体缺口；雪雾可 smoke |
| thorns | 光盘 + ring + 12 尖刺 shard + 4 藤蔓 mesh | 10 条二次弯线 | 荆棘反伤爆发 | 尖刺 / 藤蔓缺口 |
| whirl | vortex 旋盘 | 三段 C 弧描边 | 旋风 / 回旋斩 | twirl 旋涡 C 形 |
| aura | ring 纯环 | 椭圆环描边 | 职业灵光切换 | magic 法阵 / circle 环 |
| lightning | 3 段抖动 beam + 辉光 + 光点 + 命中环 | 抖动折线 + 白芯描边 | 雷链 | spark 电弧（fx_arc_burst 已用于 aura_light，雷链本体未叠） |
| hit / spark / claw | 6 颗几何 sphere 爆点 | 放射射线描边 | 命中 / 火花 / 爪击 | hit_* / claw 图集已叠表层；底座 sphere 可换 star 星芒 |
| nova | （走 C 类冲击波表层） | 圆环 + 半透明盘 | 通用冲击环 | circle 环 / 盘 |
| heal | （走 C 类图集） | 十字路径 | 回血 | star 星芒 / symbol 心形 |
| summon | （走 C 类图集） | 圆环 + 五边形 | 召唤 | magic 法阵 |
| shout / stun / block / slam | 环 mesh（部分走图集） | 圆环描边 | 战吼 / 眩晕 / 格挡 / 震地 | circle 环 |
| death / bossDeath | （走 kill_dissolve 图集） | 圆盘 + 碎屑点 | 死亡溃散 | smoke 余烟 |
| blink | （走 fx_floor_ring 表层） | — | 闪现残影 | circle-05 淡环晕 |
| telegraph | 预警环 / 虚线 Map | 虚线圆环 + 淡填充 | Boss 前摇提示 | 保留可读性，暂不换 |
| blood | （走 blood_splash 图集） | 5 颗血点 | 地面血迹 | 血滴缺口 |
| lava | 纯色 disc 底盘 | 径向渐变盘 | 熔岩地面 | circle-01 实心盘 |
| 投射物本体 | 几何 sphere + glow 精灵 + 跟随焰 | — | 元素法球 / 箭矢 / 狼魂 | 法球本体缺口 |

### 2.3 非派发特效位（词缀 / 周身 / 投射物，不走 createEffect）

| 部位 | 程序构成 | 说明 |
|---|---|---|
| 词缀 flame bit | flameTexture 精灵 | 火焰词缀环绕火焰 |
| 词缀 shard bit | 几何 shard 锥 | 坚硬 / 召唤词缀尖刺 |
| 词缀 glow bit | glowTexture 精灵 | 幻影 / 吸血 / 闪电 / 冰冷等词缀光点 |
| 词缀 mote 环绕光点 | glowTexture 精灵 | 召唤者词缀绕身小点 |
| 敌人等级光环 / 壳 / 雾气 | torus / disc / sphere 几何 + glowTexture | 阶段 2 已做形态差异化与描边，均为几何 |
| 投射物跟随焰 | flameTexture 精灵 | 火灵 / 火焰法球尾部 |

## 3. 建议批次（按收益 / 素材就绪度）

> 2026-12-23 续：P0 批次已接入——`blade_strike`→fx_slash_wide、`ice_shard`→fx_star_spark、`thorns`→fx_ring_thin；charge/whirl/frost_nova/aura/lava 复核此前已接表层。详见台账 7.1.5。
> 2026-12-23 续 2：aura_light 绕圈火花→fx_star_spark（7.1.6）；pillar/levelup 起手→fx_muzzle_jet（7.1.7）；词缀火焰 bit、投射物跟随焰→fx_flame_puff（7.1.8）。E 类备用 key 已全部挂实体。

**摸底结论（续 2）**：派发特效位的表层贴图已基本接完。剩余程序化位分两类——

### 3.1 现有素材可做，但属第二层叠加、收益偏低（需评估过叠风险）

| 项 | 现状 | 叠什么 | 风险 |
|---|---|---|---|
| whirl / frost_nova 底盘 vortex 螺旋 | 程序五臂螺旋线 | twirl 旋涡盘 / light 柔光盘 | 表层 whirlwind_blade 旋涡环、shockwave_cold 冰刺环已盖住底盘，重复叠加易显脏 |
| death / bossDeath 溃散余烟 | kill_dissolve 表层团 | smoke_puff 第二层余烟 | 表层已覆盖溃散，余烟为强化层 |
| 词缀 / 周身 mote 光点 | glowTexture 柔光盘 | star_spark 星芒 | 小尺寸下星芒与柔光点差异有限，glow 底光更自然 |
| axe_sweep 末端扇形 | 纯色 CircleGeometry 面 | fx_slash_wide | head 已贴 slash 图集随推进，扇形为范围提示 |

### 3.2 受素材缺口限制（现有 particle 覆盖不到，见第 4 节）

冰晶/雪花单体、血滴、荆棘刺藤、护盾穹顶弧面、法球本体、魔法符文、锐利光柱束。

## 4. 素材缺口（现有 particle 覆盖不到，需另补）

1. **冰晶 / 雪花单体**：aura_cold 雪花、ice_shard 冰片、blizzard 冰裂、frost_nova 冰棱——缺六角雪花 / 冰锥 / 冰裂贴图。
2. **血液 / 血滴**：bloodlust 血爆滴点、地面血迹——缺暗红血滴 / 血雾贴图。
3. **荆棘尖刺 / 藤蔓**：thorns 的 12 尖刺 + 4 藤蔓——缺刺锥 / 弯藤贴图。
4. **护盾穹顶弧面**：barrier 罩面——缺半透明罩面贴图（magic 柔光环只能表层叠加）。
5. **投射物法球本体**：火 / 冰 / 电法球、箭矢、狼魂——缺球体本体轮廓贴图。
6. **魔法符文**：独立符文符号（symbol 仅心形 / 五角星）。
7. **锐利竖向光柱束**：pillar / levelup——trace 长条可竖向拉伸替代，需锐利光柱需另补。

## 5. 技术约束（沿用既有规则）

- 新贴图走「表层叠加 + 程序几何回退」，贴图未就绪不黑屏、不阻断玩法；纳入 `lowPower` 降级关闭项。
- 透明区黑底、加法 Sprite 按元素色乘色；贴图 sprite 不拆程序底座。
- 接入流程：选批次 → 复制转 webp → 登记 `FX_TEXTURES` → 双通道 `fxKeyForEffect` 同规则补 case → 挂贴图叠加 → 自测 / 构建验收。
