/** 英雄战场名牌/特效用的视觉中心：逻辑坐标在场景锚点，绘制时在 placeProp 后又 translate(width/2)。 */
export function heroVisualCenter(world) {
    const hero = world && world.hero;
    if (!hero) return { x: 0, y: 0 };
    const t = world.map && world.map.player && world.map.player.transform;
    const dx = t && t.width ? t.width * 0.5 : 30;
    return { x: hero.x + dx, y: hero.y };
}