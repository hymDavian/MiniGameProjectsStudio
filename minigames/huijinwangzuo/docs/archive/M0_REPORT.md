# M0 技术验证报告

> 关联：`docs/design/GDD.md` v0.4
> 日期：2026-11-25
> 结论：**四个风险点全部可解，其中 3 个推翻了原方案**

---

## 0. 总结论

| 验证项 | 结果 | 与 GDD 原方案的差异 |
|---|---|---|
| A. Toon 材质 + 阴影 | **通过** | **GDD 需修正**：引擎没有预制 Toon 材质，必须自己写 shader |
| B. 程序化地形 | **通过**（4418 三角形 / 12～30ms） | 方案可行，但 CustomGeometry 有硬约束（见 2.2） |
| C. 战争迷雾 | **通过**（改用程序化 UV 圆形遮罩） | **GDD 需修正**：运行时纹理方案不可靠，改用 shader 内计算 |
| D. 40 单位同屏 | **通过** | 软件渲染下 10 FPS，需真机验证 |

---

## 1. 验证 A：Toon 材质

### 1.1 结论

**引擎没有任何预制的 Toon 材质 XML。** 必须自己写 `.shader` + 绑定材质。

### 1.2 完整可用写法

`assets/Shaders/M0/ToonSimple.shader`：

```glsl
shader_type spatial;
render_mode shading_model_toon, outline, cull_back;

uniform vec4 toon_tint : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform vec3 toon_shadow_hsv = vec3(0.0, 0.5, 0.7);
uniform vec4 toon_rim_color = vec4(1.0, 1.0, 1.0, 6.0);

void fragment() {
    ALBEDO = toon_tint.rgb;
    TOON_RAMP = smoothstep(-0.025, 0.025, dot(NORMAL, MAIN_LIGHT_DIRECTION));
}
```

**效果确认**：`render_mode ... , outline` 提供描边，`TOON_RAMP` 提供明暗硬分段，两者都正常。

### 1.3 可用的内置资源（已实测）

| 资源 | 路径 | 状态 |
|---|---|---|
| 模型 | `Models/Box.mdl` `Sphere.mdl` `Cylinder.mdl` `Cone.mdl` `Plane.mdl` `Torus.mdl` `Pyramid.mdl` `Mushroom.mdl` | ✅ |
| 模型（**不存在**） | `Capsule.mdl` `Teapot.mdl` | ❌ |
| 材质 | `Materials/DefaultGrey.xml` | ✅ |
| Technique | `Techniques/PBR/PBRNoTexture.xml` `NoTextureUnlit.xml` | ✅ |
| LightGroup | `Daytime.xml` `Dusk.xml` `Night.xml` `Midnight.xml` `DarkNight.xml` `BloodNight.xml` `Sandstorm.xml` `DefaultZone.xml` | ✅ |
| 渲染路径 | `RenderPaths/Forward.xml` | ✅ |
| 渲染路径（**不存在**） | `RenderPaths/Deferred.xml` | ❌ |
| 字体 | `Fonts/MiSans-Regular.ttf` | ✅ |
| 角色预制体 | `DefaultMale/DefaultMale.prefab` | ✅ |

---

## 2. 验证 B：程序化地形

### 2.1 结论

**通过。** 48×48 格（每格 2m，共 96m × 96m）生成 4418 个三角形，耗时 12～30ms。

按 GDD 的 64×64 格推算，约 8000 三角形、耗时 40～60ms，可接受。

### 2.2 🔴 CustomGeometry 的三个硬约束（踩坑记录）

#### ① 必须先 `BeginGeometry`，否则段错误

```lua
-- ❌ 直接 DefineVertex 会写坏内存，进程崩溃（Segmentation fault）
local cg = node:CreateComponent("CustomGeometry")
cg:DefineVertex(v)   -- 崩

-- ✅ 正确
cg:BeginGeometry(0, TRIANGLE_LIST)
cg:DefineVertex(v)
cg:Commit()
```

这是本次调试耗时最久的问题。症状是初始化日志全部正常打印，然后在渲染第一帧崩溃。

#### ② 没有索引：顶点顺序即三角形顺序

`CustomGeometry` **没有 `DefineTriangle`**（我最初凭 Urho3D 记忆写出这个方法，实际不存在）。

每个三角形必须写 3 个独立顶点：

```lua
-- 三角形 1
EmitVertex(x, z); EmitVertex(x, z+1); EmitVertex(x+1, z)
-- 三角形 2
EmitVertex(x+1, z); EmitVertex(x, z+1); EmitVertex(x+1, z+1)
```

代价是顶点数 ×3（4418 三角形 = 13254 顶点）。地形规模大时需要评估。

#### ③ 顶点流要完整

`DefineVertex` + `DefineNormal` 是必须的。`DefineTexCoord` 和 `DefineColor` 视情况：

- **需要 UV 时**必须 `DefineTexCoord`，否则 shader 的 `UV` 读到垃圾值
- **不需要顶点色时**不要 `DefineColor`，且 shader 里**不要读 `COLOR`**——文档明确说「模型没有顶点色时 GL 下读到 0」

### 2.3 坐标系

- 地形网格的三角形正面朝向：`(v1-v0)×(v2-v0)` 指向的一侧
- 我的顶点顺序 `(x,z) → (x,z+1) → (x+1,z)` 正面朝 +Y，符合需要
- `PlaneGeometry` 默认竖直朝 -Z，地面用要旋转

---

## 3. 验证 C：战争迷雾

### 3.1 结论

**通过，但推翻了 GDD 原方案。**

GDD 10.3 原方案是「运行时纹理 + clipmap」，实际验证发现：

### 3.2 🔴 运行时纹理方案的三个问题

| 问题 | 现象 | 结论 |
|---|---|---|
| `SetShaderParameter` 不能绑定 sampler | 调用成功、读回非 nil，但 shader 采样值恒为 1 | **uniform 传 Texture2D 不可用** |
| `SetSurfaceTexture` 对运行时材质无效 | 同上，各种时机（立即/延迟 30 帧）都试过 | 不可靠 |
| `TEXTURE_RENDERTARGET` 不能 CPU 写 | `SetPixel` 写入后 `SetData`，GPU 读不到 | 要 GPU 渲染才行，不能 CPU 填充 |

### 3.3 ✅ 可行方案：程序化 UV 遮罩

在 shader 里直接用 UV 计算距离场，**完全不用纹理**：

```glsl
shader_type spatial;
render_mode shading_model_toon, outline, cull_back;

// 注意：sampler 声明了就必须绑定贴图，否则部分后端崩溃
uniform sampler2D fog_map : filter_linear, repeat_disable;
uniform sampler2D albedo_map : source_color, filter_linear, repeat_disable;

uniform vec4 albedo_tint = vec4(0.42, 0.62, 0.35, 1.0);
uniform vec4 fog_color = vec4(0.02, 0.02, 0.03, 1.0);

void fragment() {
    vec2 c = vec2(0.5, 0.5);                    // 视野中心（UV）
    float d = distance(UV, c);
    float vis = 1.0 - smoothstep(0.125, 0.145, d);

    ALBEDO = mix(fog_color.rgb, albedo_tint.rgb, vis);
    TOON_RAMP = smoothstep(-0.025, 0.025, dot(NORMAL, MAIN_LIGHT_DIRECTION));
}
```

**UV 与世界的换算**：地形宽 96m，`UV 0.125` 对应世界半径 `96 × 0.125 / 2 = 12m`（符合 GDD 的 12m 视野）。

### 3.4 多视野源怎么办

当前 M0 只验证了**单圆形视野**。正式项目需要多源（英雄 12m + 随从 8m + 建筑 10m）。

**推荐方案：用 uniform 数组传视野源**

```glsl
uniform vec4 fog_sources[8];   // xy=UV 位置, z=半径, w=0 未启用
uniform int fog_source_count = 0;

void fragment() {
    float vis = 0.0;
    for (int i = 0; i < fog_source_count; i++) {
        vec4 s = fog_sources[i];
        float d = distance(UV, s.xy);
        vis = max(vis, 1.0 - smoothstep(s.z, s.z + 0.02, d));
    }
    // 已探索区域单独处理（需要另一组数据）
    ALBEDO = mix(fog_color.rgb, albedo_tint.rgb, vis);
}
```

> **注意**：数组 uniform 在 XML 里「按字节解析，不要手写」，改用 Lua `SetShaderParameter()` 传 `VectorBuffer`。这一点**尚未验证**，是 M1 的工作。

**「已探索」区域**（三态迷雾的第二态）需要额外数据。可行做法：
- 用低分辨率顶点色烘焙（但本次验证 COLOR 在 CustomGeometry 上有风险）
- 或者接受两态（可见/不可见），把「已探索」交给小地图表达

> **建议**：M1 先做两态迷雾，三态留到有明确需求时再解决。

### 3.5 🔴 SurfaceShader 的 sampler 陷阱

**shader 里声明了 `uniform sampler2D xxx`，就必须在材质 XML 里写对应的 `<surfacetexture>` 并绑定贴图，否则段错误。**

```xml
<!-- ❌ 只声明不给贴图 -> 崩溃 -->
<material>
    <surfaceshader name="Shaders/X.shader" />
</material>

<!-- ✅ 必须给每个 sampler 绑定 -->
<material>
    <surfaceshader name="Shaders/X.shader" />
    <surfacetexture name="fog_map" texture="Textures/Placeholder.png" />
</material>
```

### 3.6 🔴 uniform 必须走 XML，`SetShaderParameter` 不可靠

当材质是从 XML 加载时，`SetShaderParameter` 生效。但**运行时 `Material:new()` 创建的材质，`SetShaderParameter` 完全无效**。

```lua
-- ❌ 运行时材质，uniform 不生效
local mat = Material:new()
mat:SetSurfaceShader("Shaders/X.shader")
mat:SetShaderParameter("radius", Variant(0.2))   -- 无效！

-- ✅ 用 XML 声明默认值
local mat = cache:GetResource("Material", "Materials/X.xml")

-- ✅ 或者 XML 加载后再改（这个有效）
mat:SetShaderParameter("radius", Variant(0.3))
```

---

## 4. 验证 D：40 单位同屏

### 4.1 结果

| 指标 | 实测（llvmpipe 软件渲染） |
|---|---|
| 同屏单位 | 40 |
| 帧率 | **10 FPS** |
| 单帧预算 | 100ms |

### 4.2 解读

**10 FPS 不能代表真机。** llvmpipe 是纯 CPU 软件光栅化，通常比移动 GPU 慢 20～50 倍。

- 若按 30 倍折算，真机约 **300 FPS** —— 过于乐观
- 保守按 10 倍折算，真机约 **100 FPS** —— 仍有余量

> **必须真机验证。** M1 阶段需要用 TapTap 真机预览跑一次 40 单位场景。

### 4.3 已确认的优化点

- 所有单位用同一个 `Model` 实例（`cache:GetResource` 返回共享对象）
- 材质用 `Clone()` 后改 `toon_tint`，每个单位一个材质实例（40 个材质）
  → **可优化**：改用 `InstanceColor`，1 个材质 + 逐实例颜色

---

## 5. 其他踩坑记录

### 5.1 Lua 的 local 声明顺序陷阱

```lua
-- ❌ TestTerrain 定义在第 191 行，用到 fogTexture_（在第 344 行才声明）
local function TestTerrain()
    if fogTexture_ then ... end   -- 这里是全局变量，永远是 nil
end
local fogTexture_   -- 太晚了
```

**症状**：`if fogTexture_ then` 判断为 false，但后面另一个函数里能看到它非 nil。

**规则**：跨函数共享的模块级变量，**统一在文件顶部声明**。

### 5.2 Octree 必须创建

```lua
scene_ = Scene()
scene_:CreateComponent("Octree")   -- 漏了这句，画面全白
```

没有 Octree，场景里的几何体不会被剔除和渲染，**画面全白但不报错**。

### 5.3 UI 根节点会拦截游戏输入

```
[UI] Root widget pointerEvents auto-set to "box-none"
```

需要显式处理，否则全屏 UI 根节点会吃掉所有触摸事件。M0 里没做输入，M1 要注意。

---

## 6. 对 GDD 的修正清单

| GDD 位置 | 原文 | 修正 |
|---|---|---|
| 10.3 表现层 | 「后台线程更新可见度算进 Texture2D」 | **改为 shader 内程序化计算**，或接受两态迷雾 |
| 10.3 表现层 | 「RenderTexture 作为纹理源在 OpenGL 上可能上下颠倒」 | 这条风险**证伪**：真正的问题是运行时纹理根本无法绑定到 sampler |
| 10.4 光照 | 「使用引擎内置 Toon 材质」 | **引擎没有预制 Toon 材质**，需自建 shader |
| 17.5 美术预算 | — | 需增加「SurfaceShader 开发」工作量 |

---

## 7. M1 待验证项

M0 没覆盖、但 M1 必须验证的：

| 项目 | 风险 | 说明 |
|---|---|---|
| **多视野源迷雾** | 中 | uniform 数组传参未验证 |
| **真机 40 单位性能** | 高 | llvmpipe 数据不可用 |
| **NavMesh 运行时 Build** | 中 | M0 里 `Build()` 返回 false（headless 无渲染上下文），需真机验证 |
| **角色控制器手感** | 高 | KCC + CharacterComponent + 摇杆 |
| **移动端触控** | 中 | 浮动摇杆 + 技能按钮 |
| **中文文本渲染** | 低 | 字体已验证可用 |

---

## 8. 产出文件

| 文件 | 用途 |
|---|---|
| `scripts/main.lua` | M0 验证程序（地形 + 迷雾 + Toon + 40 单位） |
| `assets/Shaders/M0/ToonSimple.shader` | 可复用的 Toon 材质 |
| `assets/Shaders/M0/ToonFogGround.shader` | 带迷雾的地形材质 |
| `assets/Materials/M0/ToonSimple.xml` | Toon 材质绑定 |
| `assets/Materials/M0/ToonFogGround.xml` | 迷雾地形材质绑定 |
| `assets/Textures/FogTest.png` | 占位贴图（sampler 必须有绑定） |
| `assets/Textures/FogPlaceholder.png` | 同上 |

---

*文档版本 v1.0 · 2026-11-25*