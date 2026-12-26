import { capturePresence } from './battleRules.js';
import { campaignCanWalk } from '../world/campaignNavigation.js';

function safeSpot(world, x, y) {
    if (campaignCanWalk(world, x, y)) return { x, y };
    for (let r = 24; r <= 240; r += 24) {
        for (let i = 0; i < 16; i++) {
            const a = i * Math.PI / 8;
            const px = x + Math.cos(a) * r;
            const py = y + Math.sin(a) * r;
            if (campaignCanWalk(world, px, py)) return { x: px, y: py };
        }
    }
    return { x: world.hero ? world.hero.x : x, y: world.hero ? world.hero.y : y };
}

function findKind(world, kind) {
    return (world.structures || []).find(item => item.kind === kind && item.alive);
}

/** 战役护送关：在 keep 旁生成辎重车，目的地为 objective.target 对应的分点建筑（默认关隘）。 */
export function setupCampaignEscort(world, level) {
    if (!world || !level || level.objective.type !== 'escort') return;
    const spec = level.objective;
    const origin = findKind(world, spec.from || 'keep');
    const dest = findKind(world, spec.target || 'pass');
    if (!origin || !dest) return;
    const start = safeSpot(world, origin.x + 140, origin.y + 80);
    const maxHp = Math.max(120, Math.floor(Number(spec.hp) || 720));
    world.escort = {
        id: 'escort-wagon',
        kind: 'escort',
        name: '辎重车',
        x: start.x,
        y: start.y,
        destX: dest.x,
        destY: dest.y,
        destName: dest.short || dest.name || '目的地',
        hp: maxHp,
        maxHp,
        speed: Math.max(20, Number(spec.speed) || 58),
        guardRadius: Math.max(80, Number(spec.guardRadius) || 200),
        arriveRadius: Math.max(60, Number(spec.arriveRadius) || 96),
        alive: true,
        arrived: false,
        hurtTime: 0,
        radius: 42,
    };
}

export function escortGuardActive(world) {
    const e = world.escort;
    if (!e || !e.alive || e.hp <= 0) return false;
    return capturePresence(world, e.x, e.y, e.guardRadius) > 0;
}

/** 推进车辆位移；若被毁返回 defeat 信号，供战役主循环处理。 */
export function tickCampaignEscort(world, dt) {
    const e = world.escort;
    if (!e || !e.alive || world.outcome) return '';
    e.hurtTime = Math.max(0, (e.hurtTime || 0) - dt);
    if (e.hp <= 0) {
        e.alive = false;
        return 'defeat';
    }
    if (e.arrived) return '';
    const dist = Math.hypot(e.destX - e.x, e.destY - e.y);
    if (dist <= e.arriveRadius) {
        e.arrived = true;
        return '';
    }
    if (!escortGuardActive(world)) return '';
    const step = Math.min(e.speed * dt, dist);
    const nx = e.x + (e.destX - e.x) / dist * step;
    const ny = e.y + (e.destY - e.y) / dist * step;
    const spot = safeSpot(world, nx, ny);
    e.x = spot.x;
    e.y = spot.y;
    if (Math.hypot(e.destX - e.x, e.destY - e.y) <= e.arriveRadius) e.arrived = true;
    return '';
}