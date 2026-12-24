// 远程攻击的可见投射物：箭矢（弓手）、弩矢（箭塔 / 王城 / 寨门火力）、投掷物（飞行兵）、治疗光点（医疗兵）。
// 只负责表现：伤害仍在出手那一帧按原规则结算，投射物不参与命中判定、不改射程与数值、不写存档，
// 所以加上它不会改变难度、节奏或任何结算结果，只是让「谁在打谁」看得见。
import { campaignEnemyVisible } from './campaignOrders.js';

// 同一时刻最多留这么多发；超出就丢最老的，长局混战也不会堆积。
const MAX_SHOTS = 72;
// 与战役同一口径：射程达到 100 像素才算远程（见 config/campaign.js 的 RANGED_RANGE）。
export const SHOT_RANGE = 100;
// 各外形的飞行速度（像素/秒）与出手高度（把起点抬到肩高 / 塔顶）。
const SPEED = { arrow: 660, bolt: 820, dart: 540, mote: 420 };
const LIFT = { arrow: 18, bolt: 36, dart: 22, mote: 20 };

/** 这个出手方该发哪种投射物；近战返回空串，不产生投射物。 */
export function shotStyle(source) {
    if (!source) return '';
    // 兵种配置的 projectile 优先（新阵营远程兵也能有正确表现）；以下 kind 兜底保留给敌方模板/工事。
    if (source.projectile && SPEED[source.projectile]) return source.projectile;
    const kind = source.kind || '';
    if (kind === 'archer') return 'arrow';
    if (kind === 'crossbow') return 'bolt';
    if (kind === 'flyer') return 'dart';
    if (kind === 'tower' || kind === 'pointTower' || kind === 'keep') return 'bolt';
    if (Number(source.range) >= SHOT_RANGE) return 'arrow';
    if (Number(source.attackRange) >= SHOT_RANGE) return 'dart';
    return '';
}

function shotOrigin(source, style) {
    const x = Number(source.x) || 0, y = Number(source.y) || 0;
    return { x: x, y: y - (LIFT[style] || 18) };
}

/** 从出手方朝目标发一发投射物。只入列视觉数据，返回这一发本身（近战或贴身时返回 null）。 */
export function fireShot(world, source, target, opts = {}) {
    if (!world || !source || !target) return null;
    const style = opts.style || shotStyle(source);
    if (!style) return null;
    const from = opts.from || shotOrigin(source, style);
    const toX = Number(target.x), toY = Number(target.y);
    if (!Number.isFinite(toX) || !Number.isFinite(toY)) return null;
    const aimY = style === 'bolt' ? 16 : 12;
    const gap = Math.hypot(toX - from.x, (toY - aimY) - from.y);
    // 贴脸时飞行只有几帧，画出来反而闪眼，直接不画。
    if (gap < 16) return null;
    const shots = world.shots || (world.shots = []);
    const ttl = Math.max(0.07, Math.min(0.5, gap / (SPEED[style] || 600)));
    const shot = {
        style: style, foe: Boolean(opts.foe),
        x0: from.x, y0: from.y, x1: toX, y1: toY - aimY,
        // 投掷物走抛物线，箭矢与弩矢走直线，治疗光点轻轻飘一下。
        arc: style === 'dart' ? Math.min(58, gap * 0.22) : style === 'mote' ? Math.min(26, gap * 0.12) : 0,
        life: ttl, ttl: ttl,
    };
    shots.push(shot);
    if (shots.length > MAX_SHOTS) shots.splice(0, shots.length - MAX_SHOTS);
    return shot;
}

/** 每帧推进飞行时间；到点的移除。dt 为秒。 */
export function tickShots(world, dt) {
    const shots = world && world.shots;
    if (!shots || !shots.length || !(dt > 0)) return;
    for (let i = shots.length - 1; i >= 0; i--) {
        shots[i].life -= dt;
        if (shots[i].life <= 0) shots.splice(i, 1);
    }
}

/** 世界重开 / 退出时清空，不把上一局的箭带到下一局。 */
export function clearShots(world) {
    if (world && world.shots) world.shots.length = 0;
}

function arrow(ctx, points, fill, stroke) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) { const p = points[i]; if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = 1.1; ctx.stroke();
}

function drawShot(ctx, shot) {
    const progress = Math.max(0, Math.min(1, 1 - shot.life / shot.ttl));
    const dx = shot.x1 - shot.x0, dy = shot.y1 - shot.y0;
    const angle = Math.atan2(dy, dx);
    const length = Math.hypot(dx, dy);
    const arc = shot.arc || 0;
    const pointAt = k => {
        const along = length * k;
        return {
            x: shot.x0 + Math.cos(angle) * along,
            y: shot.y0 + Math.sin(angle) * along - Math.sin(Math.PI * k) * arc,
        };
    };
    const head = pointAt(progress);
    // 快落地时淡出一点，但飞行途中保持清楚。
    const fade = shot.life < shot.ttl * 0.22 ? Math.max(0.15, shot.life / (shot.ttl * 0.22)) : 1;
    ctx.save();
    ctx.globalAlpha *= fade;
    if (shot.style === 'mote') {
        // 治疗光点：绿色小光球从医疗兵飘向伤者。
        const glow = 3.6 + Math.sin(progress * Math.PI) * 2.2;
        ctx.beginPath(); ctx.arc(head.x, head.y, glow + 4.5, 0, Math.PI * 2);
        ctx.fillStyle = shot.foe ? 'rgba(226,150,128,.3)' : 'rgba(159,240,180,.32)'; ctx.fill();
        ctx.beginPath(); ctx.arc(head.x, head.y, glow, 0, Math.PI * 2);
        ctx.fillStyle = shot.foe ? '#f4c4ad' : '#ccf7d6'; ctx.fill();
        ctx.restore();
        return;
    }
    const tail = pointAt(Math.max(0, progress - (shot.style === 'bolt' ? 0.16 : shot.style === 'arrow' ? 0.1 : 0.13)));
    const shaft = shot.foe ? '#e9a184' : '#e8f3d2';
    const tip = shot.foe ? '#f7cdb6' : '#bcdc86';
    const trail = shot.foe ? 'rgba(232,132,104,.34)' : 'rgba(198,232,150,.32)';
    // 尾迹：一根淡淡的飞行线，看得出这一发从哪儿来、飞到哪儿去。
    ctx.strokeStyle = trail;
    ctx.lineWidth = shot.style === 'bolt' ? 3 : 2;
    ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(head.x, head.y); ctx.stroke();
    ctx.save();
    ctx.translate(head.x, head.y);
    // 抛物线上的投射物按切线倾斜。
    ctx.rotate(angle + (arc ? -Math.cos(Math.PI * progress) * 0.55 : 0));
    if (shot.style === 'bolt') {
        ctx.strokeStyle = shaft; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(0, 0); ctx.stroke();
        arrow(ctx, [[3, 0], [-8, -4.8], [-8, 4.8]], tip, 'rgba(36,54,44,.5)');
        ctx.fillStyle = shaft; ctx.fillRect(-26, -3.2, 2.6, 6.4);
    } else if (shot.style === 'dart') {
        ctx.strokeStyle = shaft; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(0, 0); ctx.stroke();
        arrow(ctx, [[3, 0], [-6, -3.8], [-6, 3.8]], tip, 'rgba(36,54,44,.5)');
    } else {
        ctx.strokeStyle = shaft; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-19, 0); ctx.lineTo(0, 0); ctx.stroke();
        arrow(ctx, [[3, 0], [-7, -3.3], [-7, 3.3]], tip, 'rgba(36,54,44,.5)');
        // 尾羽：箭矢才有两片小羽。
        ctx.strokeStyle = shot.foe ? 'rgba(247,205,182,.85)' : 'rgba(232,243,210,.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-18, 0); ctx.lineTo(-23, -3.6);
        ctx.moveTo(-18, 0); ctx.lineTo(-23, 3.6);
        ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
}

const shotPoint = { x: 0, y: 0 };

/** 画出这一帧所有在飞的投射物；落点在迷雾里的不画（与英雄特效同一口径）。 */
export function drawShots(ctx, world) {
    const shots = world && world.shots;
    if (!shots || !shots.length) return;
    for (let i = 0; i < shots.length; i++) {
        const shot = shots[i];
        if (world.fog) {
            shotPoint.x = shot.x1; shotPoint.y = shot.y1;
            if (!campaignEnemyVisible(world, shotPoint)) continue;
        }
        drawShot(ctx, shot);
    }
}
