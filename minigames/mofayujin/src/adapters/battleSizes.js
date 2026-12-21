// R5-B 战场实体呈现尺寸集中常量。
// 口径：只改画面呈现大小，不改射程/攻击范围/碰撞与放置合法性判定（判定半径仍在规则层与 hitTest 中独立维护）。
// 整体 -20%：以下数值为目标设计像素，落 1920×1080 世界坐标。
export const S = {
    // 防御塔贴图高：120 + 10×level（120 / 130 / 140）
    towerBase: 120,
    towerPerLevel: 10,
    // 塔 / 采集器选中与状态光环半径
    ring: 44,
    // 地面接触阴影半径
    shadow: 36,
    // 采集器贴图相对场景 transform 的缩放
    collectorScale: 0.74,
    // 采集器进度条宽
    collectorBar: 56,
    // 法核贴图高
    coreHeight: 190,
    // 敌人装配全局缩放（默认 size 170 / 288 再乘该系数）；精英额外放大系数
    enemyScale: 0.8,
    eliteScale: 1.15,
    // 敌人血条宽 / 高
    enemyBar: 44,
    enemyBarH: 4,
    // 空采集槽位中心圆钮半径
    knob: 17,
    // 英雄贴图高与血条宽
    heroHeight: 116,
    heroBar: 67,
    // 防御塔血条宽（受损时显示）
    towerBar: 56,
    // 空塔位预览贴图边长
    slotPreview: 92
};
