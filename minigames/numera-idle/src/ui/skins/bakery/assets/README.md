# 面包房皮肤资源目录

场景立绘已由本目录 6 张透明底 PNG 提供，`bakery-skin.js` 顶部静态导入并挂到生产者卡片与场景事物；图片缺失或加载失败时自动回退到配置 emoji，音效缺失静默。

## 生产者立绘（256×256，透明底，已接入）
- `p1-oven.png` 小烤箱
- `p2-dough.png` 面团工位（揉面师傅）
- `p3-chef.png` 甜点师
- `p4-line.png` 流水线
- `p5-truck.png` 烘焙车队
- `p6-lighthouse.png` 群岛灯塔

## 动作叠层
立绘为静态帧；揉面 / 挤花起伏、传送带流光、车队往返、灯塔扫光、烤箱蒸汽由 `styles.css` 中的 `.wk-*` 关键帧循环叠加，跟随系统 `prefers-reduced-motion` 关闭。

## 音效（短 WAV，已接入 `audio/`）
- `audio/produce.wav` 点击核心 / 购买生产者（暖柔三角波，低八度）
- `audio/collect.wav` 拾取黄金事件奖励（三音上行钟琴）
- `audio/event.wav` 黄金事件出现（双音暖铃）
- 音频缺失或解码失败时静默回退，不阻塞玩法。

## 降级约定
- 图片缺失：生产者图标回退配置 emoji，卡片框色保留。
- 音频缺失：对应槽位静默，不弹错、不阻塞玩法。
- `prefers-reduced-motion`：关闭漂浮粒子与弹跳动效。
