# Particle 粒子素材 × 程序化特效匹配评估（2026-12-23）

> 素材源：公共库 `shared/art/vfx/kn/particle/`（512×512、P 调色板、带 alpha，透明区 RGB 为黑，加法叠加友好，可 `color` 着色）；`rotated/` 为部分旋转变体。
> 评估范围：游戏内仍为程序化色块/几何的特效 type，判断哪些可用这批贴图优化；本轮只出对照与缺口，未复制、未转格式、未改代码。
> 原则：所有新贴图走「表层叠加 + 程序化几何回退」，贴图未就绪不黑屏、不阻断玩法；`lowPower` 下纳入降级关闭。

## 1. 素材目检结论（按类别）

| 类别 | 文件 | 目检形态 | 叠加适用性 |
|---|---|---|---|
| 实心径向盘 | circle-01 | 中心亮、外圈柔晕的渐变圆盘 | 地面底盘、爆点底光 |
| 空心环 / 双环 | circle-02、circle-03 | 环带光晕；03 为内环实线+外环晕 | 地面环、光环边框 |
| 淡细环晕 | circle-05 | 弱中心晕 + 细环，低对比 | 缓冲底盘、淡光环、残影 |
| 法阵连线 | magic-01（五边）、magic-02（八边） | 顶点小圆环 + 连线 + 中心光晕，外圈花瓣 | 召唤/光环/传送底盘 |
| 火雾团 | flame-01..06 | 不定形模糊火焰云团 | 火焰粒子、火柱贴图 |
| 爆燃火团 | fire-01/02 | 中心亮团 + 周围火星碎屑 | 爆裂中心、火焰起手 |
| 喷发爆点 | muzzle-01..05（含 rotated） | 底部一团 + 向上羽流 + 碎屑 | 击中/震地/喷发起手 |
| 电弧爆点 | spark-01（灰雾+电弧）、spark-02（网状分叉电弧） | 灰雾底 + 分叉白色电弧 | 雷链命中、电环绕、暴击电 |
| 星芒 / 准星 | star-01（四向放射）、star-03（环+十字准星）、star-02/04..09 | 放射星芒、十字光点、准星 | 光点、星芒、拾取 mote、治疗 |
| 水平耀斑 | flare-01 | 中心星芒 + 水平拉丝 + 外圈晕 | 命中闪光、格挡、光束端耀斑 |
| 拖尾长条 | trace-01（竖长光条）、trace-07（竖长光带，含 rotated） | 两端渐隐的竖/斜长条 | 冲锋/投射物/光柱拖尾 |
| 柔和光晕盘 | light-01..03 | 螺旋/柔光环圆盘 | 旋涡底盘、护盾辉光、光环叠层 |
| 旋涡 C 形 | twirl-01..03 | 半环雾旋（开口 C 形） | 旋涡、传送门边缘、旋盘 |
| 絮状烟雾 | smoke-01..10 | 不规则灰白云雾团 | 雾团、死亡溃散、雪雾、余烟 |
| 泥块碎屑 | dirt-01..03 | 飞溅碎块 + 散点 | 震地扬尘、击退碎块 |
| 放射焦痕 | scorch-01..03 | 中心爆点 + 放射刺光 + 碎屑 | 地面焦痕、震地残留 |
| 月牙刀光 | slash-01（月牙）、slash-02（下半弯月）、slash-03/04 | 不同弧度/朝向的 C 形刀光 | 斧风、主刀光、旋风边缘 |
| 三道爪痕 | scratch-01 | 斜向三道亮痕 | 爪击（可对比现有 claw 图集） |
| 符号 | symbol-01 心形、symbol-02 五角星 | 纯色符号 | 回血标记、buff/等级角标 |
| 窗格条 | window-01..04 | 横竖条网格 | 无直接对应，**暂不采用** |

> 除上表代表图外，同前缀其余变体按命名推断同类；接入前需补目检待选变体，确认朝向/透明度/碎边。

## 2. 现有特效分档

### 2.1 已叠贴图表层（程序几何 + 贴图 sprite 叠加）

`fxKeyForEffect` 已有映射，表层贴图可继续用这批素材对比升级：

slash、claw、crit、slam、death / bossDeath、hurt_flash、hit_shadow、hit / spark、blood、nova（三系）、frost_nova、magma_burst / fireball_burst、lava、lightning、summon、heal、barrier、block、stun、charge、shout、whirl、portal、grayblood。

### 2.2 纯程序化、无贴图（空白位，素材价值最高）

| type | 现状几何 | 派发场景 |
|---|---|---|
| blade_strike | 无实体（kind none，屏幕层） | 近战挥击主刀光 |
| pillar | 纯色圆柱光柱 | 掉落光柱、Boss 登场、升级光柱 |
| holy_fire | ring + disc + 24 程序 flames | 圣骑士圣火环 / 火焰元素光环 |
| bloodlust | ring + 球壳 + 16 滴点 | 狂战血爆 |
| aura | ring + 程序环 | 灵光切换（职业光环） |
| aura_cold | ring + disc + 12 雪花点 | 冰冷元素光环 |
| aura_light | ring + 8 折线弧 + 6 火花点 | 闪电元素光环 |
| blizzard_ground | disc + ring + 9 冰裂 box | 暴风雪地面冰霜区 |
| ice_shard | 冰锥 + puff 点 | 坠落冰片 |
| thorns | 光盘 + ring + 12 尖刺 + 4 藤蔓 | 荆棘反伤爆发 |
| inferno_cone | 锥面 | 地狱火锥形区域 |
| axe_sweep | 扇形面 + 空纹理 head sprite | 狂战斧横扫 |
| telegraph | 预警圈（3D 预警 Map / 2D 绘制） | Boss 技能前摇提示 |
| blink | 闪现残影 | 怪物/玩家瞬移 |
| levelup | 升级光柱 | 升级演出 |
| 投射物本体 | 基础球体 + 光晕 sprite + 拖尾光点 | 元素法球、箭矢、狼魂 |

## 3. 素材 → 特效匹配对照表

优先级：**P0** 高频、观感提升最直接；**P1** 中频/强化层；**P2** 低频/备选。

| 素材类 | 目标 type / 部位 | 用法建议 | 优先级 |
|---|---|---|---|
| circle-01 实心盘 | lava、blizzard_ground、holy_fire、whirl、frost_nova 的程序 disc 底盘 | 地面底盘贴图，替换纯色 disc；按元素色着色 | P0 |
| circle-02/03 环 | nova、holy_fire、aura、barrier、telegraph 的程序 ring | 地面环贴图，替换细 ring / torus | P0 |
| flame-01..06 火雾 | holy_fire、magma_burst、fireball_burst、inferno_cone、词缀火焰环绕的程序 flames | 替换程序 flameTexture 火焰粒子，环绕轮换 | P0 |
| spark-01/02 电弧 | lightning 命中点、aura_light 电火花、闪电词缀环绕、暴击电 | 电弧贴图叠加在折线雷链两端/中段 | P0 |
| slash-01..04 刀光 | axe_sweep 斧风、blade_strike 主刀光、whirlwind 边缘 | 按朝向选弧度；与现有 slash 图集对比择优 | P0 |
| trace-01/07 长条 | charge 拖尾、axe_sweep 路径、投射物尾迹、pillar 光柱竖条 | 长条贴图沿朝向拉伸；rotated 变体按需取 | P0 |
| smoke-01..10 烟雾 | Boss 雾气、死亡溃散、blizzard 雪雾、岩浆余烟、blink 残影 | 替换/补强程序雾 sprite，慢速绕身漂浮 | P0 |
| magic-01/02 法阵 | summon 法阵、aura 灵光、portal、祝福底盘 | 召唤/光环底盘贴图；与现有 summon_wolves/warden 对比 | P1 |
| fire-01/02 爆燃团 | fireball_burst、magma_burst 中心爆点、火焰暴击 | 爆点贴图叠加中心 flash | P1 |
| muzzle-01..05 喷点 | 震地起手、击中瞬间、火焰喷发、柱体起手 | 起手爆点贴图，配升起动画 | P1 |
| star-01..09 星芒 | heal 光点、暴击星芒、闪电火花、掉落 mote、levelup | 光点/星芒贴图，替代程序 sphere 亮点 | P1 |
| twirl-01..03 旋涡 | whirl 旋涡、frost_nova 旋盘、传送门边缘 | 旋盘底盘贴图，绕 Y 轴旋转 | P1 |
| circle-05 淡环晕 | 普通怪淡环、buff 底盘、blink 残影 | 低透明度底层叠环 | P1 |
| light-01..03 柔光晕 | whirl/frost_nova 底盘、护盾内辉光、aura 底盘 | 柔光晕叠层，不做主轮廓 | P2 |
| dirt-01..03 碎屑 | 震地扬尘、击退碎块 | 碎屑飞溅贴图，低频出现 | P2 |
| scorch-01..03 焦痕 | fireball/magma 地面焦痕、震地残留 | 地面残留贴图，衰减淡出 | P2 |
| flare-01 耀斑 | 命中闪光、暴击爆点、光束端耀斑、block 格挡 | 瞬时闪光贴图 | P2 |
| scratch-01 爪痕 | claw 爪击 | 与现有 claw-1..3 图集对比择优替换 | P2 |
| symbol-01/02 符号 | heal 回血标记、buff/等级角标 | 飘点/角标符号，非战斗主特效 | P2 |
| window-01..04 窗格 | 无对应 | 暂不采用 | — |

## 4. 素材缺口（现有素材覆盖不到的程序化形态）

1. **冰晶 / 雪花单体**：aura_cold 雪花、ice_shard 冰片、blizzard 冰裂、frost_nova 冰棱。素材无六角雪花 / 冰锥 / 冰裂；目前只能用 star 白点 + 几何锥替代，需补冰晶单体贴图。
2. **血液 / 血滴**：bloodlust 血爆、吸血词缀。素材无暗红血滴 / 血雾（blood_splash、blood_pool 已接，bloodlust 的程序滴点暂无血滴贴图可换）。
3. **荆棘尖刺 / 藤蔓**：thorns 的 12 根 spike + 4 条藤蔓。素材无刺锥 / 藤蔓，几何锥保留，需补荆棘刺 / 弯藤贴图。
4. **护盾穹顶弧面**：barrier 罩面。素材无半透明罩面，程序 shieldTexture 保留；magic 柔光环仅可作表层叠加。
5. **投射物法球本体**：火/冰/电法球、箭矢、狼魂。素材无球体本体轮廓（glow 圆斑只做光晕），需补元素法球单体。
6. **魔法符文**：召唤底盘可借 magic 法阵；独立符文符号缺（symbol 仅心形/五角星）。
7. **竖向光柱束**：pillar / levelup 光柱。trace 长条可竖向拉伸替代，但素材无明确光柱束；如需锐利光柱需另补。

## 5. 接入流程预案（选定批次后执行）

1. **选批次**：建议 P0 起步（地面底盘/环、火焰粒子、电弧、刀光、拖尾、烟雾）；P1/P2 随后。
2. **复制素材**：候选 PNG 从公共库复制进子游戏 `public/images/fx/`；只服务本游戏的留在子游戏，确有复用价值的再回送 `shared/art/`。
3. **格式与裁切**：512² PNG → webp（项目 fx 统一 webp），保留 alpha；按用途裁掉多余透明边，序列帧切帧；确认透明区为黑底、无白背（加法叠加不泛白光）。
4. **登记帧表**：`artAssets.js` `FX_TEXTURES` 加 key（单帧字符串 / 序列帧数组）。
5. **双通道映射**：`renderer3d.js` 与 `renderer.js` 的 `fxKeyForEffect` 同规则补 case；`fxLayoutForEffect` 补挂高/尺寸；对应 type 分支用 `makeFxSprite` + `ensureFxFrameTexture` 挂贴图叠加，程序化几何保留作回退。
6. **降级与回退**：新贴图 sprite 纳入 `lowPower` 关闭项；贴图未就绪时 `fxKey` 为空，自动回退程序绘制。
7. **验收**：`selftest-20261218.mjs` 全过、`node --check`、`vite build` 通过；目检叠加顺序、着色、透明度与朝向。

## 6. 技术注意

- 素材为 P 调色板模式带 alpha，透明区 RGB 为黑；加法 Sprite 用 `color` 着色，黑底不产生杂色。
- 512² 单张适合底盘/环/爆点；长条、刀光按朝向旋转，`rotated/` 已提供部分旋转版可直接取。
- 当前贴图 sprite 是**叠加层**，不拆程序几何底座；本轮建议先做「空白 type 补贴图 + 已接 type 表层升级」，底座几何暂不动。
- 同前缀变体接入前需逐张目检朝向、透明度与碎边，避免把灰白雾团当成高对比主轮廓用。
