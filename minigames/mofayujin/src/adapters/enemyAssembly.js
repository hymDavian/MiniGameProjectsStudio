// Manifest rectangles share one 288px space; animation never changes simulation state.
import { S } from './battleSizes.js';
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const hash = (s) => String(s).split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 0);
const number = (v, fallback) => Number.isFinite(v) ? v : fallback;
const rank = (id) => /wing|tail|tentacle|leg|foot|limb/.test(id) ? 0 : /body/.test(id) ? 1 : 2;

export class EnemyAssembly {
    constructor(assets) {
        this.assets = assets;
        this.groups = new Map();
        this.previous = new Map();
        this.ghosts = [];
        this.white = new Map();
    }
    parts(group) {
        if (this.groups.has(group)) return this.groups.get(group);
        const records = this.assets.byId || {};
        const slots = records instanceof Map ? Array.from(records.values()) : Object.values(records);
        const parts = slots.filter((s) => s.assembly && s.assembly.group === group)
            .sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
        if (parts.length) this.groups.set(group, parts);
        return parts;
    }
    group(enemy) {
        const id = enemy.group || enemy.kind || enemy.type || enemy.assetId || 'bone_walker';
        return String(id).replace(/_(body|arm_\d|leg_\d|foot_\d|wing_\d|limb_\d|tail_\d|tentacle_\d|shield_\d|cap_\d|stalk_\d)$/, '')
            .replace(/^(?!enemy_)/, 'enemy_');
    }
    flashImage(part, image, color = '#fff3d7') {
        const key = `${part.id}:${color}`;
        if (this.white.has(key)) return this.white.get(key);
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth || image.width;
        canvas.height = image.naturalHeight || image.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return image;
        ctx.drawImage(image, 0, 0);
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        this.white.set(key, canvas);
        return canvas;
    }
    draw(ctx, enemies, timeMs, deltaMs, scope = 'defense', drawBefore = null) {
        if (this.scope !== scope) {
            this.previous.clear();
            this.ghosts.length = 0;
            this.scope = scope;
        }
        const current = new Map();
        const list = (enemies || []).slice(0, 120).sort((a, b) => number(a.y, 0) - number(b.y, 0));
        for (let index = 0; index < list.length; index++) {
            const enemy = list[index];
            const key = enemy.id ?? index;
            const last = this.previous.get(key);
            const hp = number(enemy.hp, 1);
            const hitUntil = last && (hp < last.hp || enemy.hitTick > last.hitTick) ? timeMs + 130 : (last ? last.hitUntil : 0);
            const attackUntil = last && enemy.attackTick > last.attackTick ? timeMs + 230 : (last ? last.attackUntil : 0);
            const dead = hp <= 0 || enemy.dead || enemy.dying > 0;
            const deathAge = dead ? (last && last.dead ? last.deathAge + deltaMs : 0) : 0;
            const moving = !last || Math.abs(enemy.x - last.x) + Math.abs(enemy.y - last.y) > .05;
            const pose = { ...enemy, hp, hitUntil, attackUntil, moving, dead, deathAge };
            current.set(key, pose);
            if (drawBefore) drawBefore(number(enemy.y,0));
            this.unit(ctx, pose, timeMs, dead ? clamp(deathAge / 360, 0, 1) : 0);
        }
        for (const [id, last] of this.previous) {
            if (!current.has(id) && !last.dead && this.ghosts.length < 16) {
                this.ghosts.push({ enemy: last, age: 0 });
            }
        }
        this.previous = current;
        for (let i = this.ghosts.length - 1; i >= 0; i--) {
            const ghost = this.ghosts[i];
            ghost.age += deltaMs;
            if (ghost.age >= 360) this.ghosts.splice(i, 1);
            else this.unit(ctx, ghost.enemy, timeMs, ghost.age / 360);
        }
    }
    unit(ctx, enemy, timeMs, death = 0) {
        const parts = this.parts(this.group(enemy));
        if (!parts.length || death >= 1) return;
        const body = parts.find((p) => /_body$/.test(p.id)) || parts[0];
        const box = body.assembly;
        const canvas = box.canvas || 288;
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        const phase = timeMs / 115 + (hash(enemy.id || this.group(enemy)) & 31);
        const attack = enemy.attackUntil > timeMs || enemy.attacking || enemy.state === 'attack' || enemy.attackMs > 0;
        const motion = enemy.state === 'idle' || enemy.frozen || enemy.moving === false ? 0.15 : 1;
        const baseScale = number(enemy.renderSize, number(enemy.size, 170)) / canvas * S.enemyScale;
        const scale = baseScale * (enemy.elite ? S.eliteScale : 1);
        const hit = enemy.hitUntil > timeMs || enemy.hitMs > 0;
        ctx.save();
        ctx.translate(number(enemy.x, 0), number(enemy.y, 0));
        ctx.save();ctx.fillStyle='rgba(7,9,17,.28)';ctx.beginPath();ctx.ellipse(0,2,24,7,0,0,Math.PI*2);ctx.fill();ctx.restore();
        ctx.scale(scale * (1 - death * .65), scale * (1 - death * .65));
        ctx.globalAlpha *= 1 - death;
        if (enemy.facing === -1 || enemy.direction === -1) ctx.scale(-1, 1);
        ctx.translate(-canvas / 2 + (hit ? Math.sin(timeMs / 12) * 5 : 0), -canvas * .88);
        if (enemy.elite) {
            ctx.shadowColor = '#f9cd67';
            ctx.shadowBlur = 11;
        }
        for (const part of parts) {
            const image = this.assets.image(part.id);
            if (!image) continue;
            const r = part.assembly;
            const name = part.id.slice(r.group.length + 1);
            const bodyPart = name === 'body';
            const side = /_2$/.test(name) ? -1 : 1;
            // Pivot at the inward joint, not the corner of the exported cropped image.
            const px = bodyPart ? cx : clamp(cx, r.x + r.w * .16, r.x + r.w * .84);
            const py = bodyPart ? cy : clamp(cy, r.y + r.h * .16, r.y + r.h * .84);
            let angle = bodyPart ? Math.sin(phase / 2) * .025 : Math.sin(phase + side) * .14 * motion;
            if (/wing/.test(name)) angle *= 2.2;
            if (attack && /arm|shield|tentacle|limb/.test(name)) angle += side * .32 * Math.sin(timeMs / 85);
            ctx.save();
            ctx.translate(px, py + (bodyPart ? Math.sin(phase * 2) * 2 * motion : 0));
            ctx.rotate(angle);
            // Original placement retained; a 2px overlap hides moving joint seams.
            if (enemy.elite) {
                const gold = this.flashImage(part, image, '#f9cd67');
                ctx.drawImage(gold, r.x - px - 4, r.y - py - 4, r.w + 8, r.h + 8);
            }
            ctx.drawImage(hit ? this.flashImage(part, image) : image, r.x - px - 1, r.y - py - 1, r.w + 2, r.h + 2);
            ctx.restore();
        }
        ctx.restore();
    }
    dispose() {
        this.groups.clear();
        this.previous.clear();
        this.white.clear();
        this.ghosts.length = 0;
        this.assets = null;
    }
}
