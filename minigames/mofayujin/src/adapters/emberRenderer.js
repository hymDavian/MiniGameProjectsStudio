import { FrameBudget } from '../utils/frameBudget.js';
import { EnemyAssembly } from './enemyAssembly.js';
import { drawBattleTerrain, drawGroundedSprite, groundShadow } from './emberTerrain.js';
import { S } from './battleSizes.js';
import { ROOM_ARENA, roomArenaPoint } from './roomArena.js';
import { CHEST_STAGE, chestPerformance } from './chestPerformance.js';
import { PixelFxImages, pixelFxKey, pixelFxSheet, pixelFxFrame, pixelFxScale, pixelFxRect,
    makeBurst, stepBursts, burstLife, burstDraw } from './pixelFx.js';

const W = 1920, H = 1080;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const num = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const colors = { arrow: '#f8b057', cannon: '#ff7667', frost: '#72e0f6', amp: '#c299ff', repair: '#c3ed82', heal: '#c3ed82', hit: '#ffe2a4', blast: '#ff9769', skill: '#8ae9ff', upgrade: '#ffd77c' };
const heroIds = { mage: 'hero_mage_battle', second: 'hero_second_battle', third: 'hero_third_battle', blacksmith: 'hero_second_battle', hunter: 'hero_third_battle' };

/** RendererPort: read-only world snapshots, no game rules, image loading or rAF. */
export class EmberRenderer {
    constructor({ assets, onFrame, onPointer } = {}) {
        this.assets = assets;
        this.onFrame = onFrame;
        this.onPointer = onPointer;
        this.enemies = new EnemyAssembly(assets);
        this.budget = new FrameBudget(48, 48);
        this.towerVisuals = new Map();
        this.pixelFx = new PixelFxImages();
        this.pixelFx.preload();
        this.bursts = [];
        this.burstSeq = 0;
        this.time = 0;
        this.width = this.height = 0;
        this.matrix = { scale: 1, x: 0, y: 0 };
        this.pointerDown = (event) => {
            if (event.isPrimary === false || event.button > 0) return;
            const p = this.clientToWorld(event.clientX, event.clientY);
            const run = this.world?.run;
            const hero = run?.hero;
            const heroDragging = Boolean(
                p && run && run.heroPresent !== false && hero && !hero.resting && Number.isFinite(hero.x) && Number.isFinite(hero.y)
                && ['prepare', 'defense', 'extractDefense'].includes(run.phase)
                && Math.hypot(p.x - hero.x, p.y - (hero.y - 45)) <= 78
            );
            this.press = { x: event.clientX, y: event.clientY, id: event.pointerId, heroDrag: heroDragging, heroMoving: false };
            if (heroDragging && this.canvas?.setPointerCapture && event.pointerId !== undefined) {
                try { this.canvas.setPointerCapture(event.pointerId); } catch (e) {}
            }
        };
        this.pointerMove = (event) => {
            const press = this.press;
            if (!press || press.id !== event.pointerId) return;
            if (press.heroDrag) {
                if (!press.heroMoving && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 10) return;
                press.heroMoving = true;
                const p = this.clientToWorld(event.clientX, event.clientY);
                if (p && this.world) {
                    this.world.heroDragPreview = {
                        x: Math.max(120, Math.min(1800, Math.round(p.x))),
                        y: Math.max(180, Math.min(900, Math.round(p.y))),
                        radius: this.world.run?.hero?.stationRadius || 280
                    };
                }
                return;
            }
        };
        this.pointerUp = (event) => {
            const press = this.press;
            this.press = null;
            if (this.world) { this.world.heroDragPreview = null; }
            if (!press || press.id !== event.pointerId) return;
            if (press.heroDrag && press.heroMoving) {
                const p = this.clientToWorld(event.clientX, event.clientY);
                if (p) this.onPointer?.({ type: 'heroDrop', x: p.x, y: p.y, clientX: event.clientX, clientY: event.clientY });
                return;
            }
            if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) return;
            const hit = this.hitTest(event.clientX, event.clientY);
            if (hit) this.onPointer?.({ ...hit, type: 'tap', clientX: event.clientX, clientY: event.clientY });
        };
        this.pointerCancel = () => { this.press = null; if (this.world) { this.world.heroDragPreview = null; } };
    }
    init(host) {
        if (this.canvas) return;
        this.host = host;
        const canvas = document.createElement('canvas');
        canvas.className = 'ember-world-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;z-index:0;display:block;width:100%;height:100%;touch-action:none;';
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d', { alpha: false });
        if (!this.ctx) throw new Error('Canvas2D is unavailable');
        host.appendChild(canvas);
        canvas.addEventListener('pointerdown', this.pointerDown);
        canvas.addEventListener('pointermove', this.pointerMove);
        canvas.addEventListener('pointerup', this.pointerUp);
        canvas.addEventListener('pointercancel', this.pointerCancel);
        window.addEventListener('pointerup', this.pointerCancel);
        window.addEventListener('blur', this.pointerCancel);
        this.resize(host.clientWidth, host.clientHeight);
    }
    resize(width, height, layout) {
        this.width = Math.max(1, num(width, 1));
        this.height = Math.max(1, num(height, 1));
        this.layout = layout;
        this.press = null;
        const scale = Math.min(this.width / W, this.height / H);
        this.matrix = { scale, x: (this.width - W * scale) / 2, y: (this.height - H * scale) / 2 };
        if (!this.canvas) return;
        this.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
        this.canvas.width = Math.round(this.width * this.dpr);
        this.canvas.height = Math.round(this.height * this.dpr);
        this.ctx.imageSmoothingEnabled = true;
    }
    clientToWorld(clientX, clientY) {
        if (!this.canvas) return null;
        const rect = this.canvas.getBoundingClientRect(), m = this.matrix;
        if (!rect.width || !rect.height) return null;
        return { x: ((clientX - rect.left) * this.width / rect.width - m.x) / m.scale,
            y: ((clientY - rect.top) * this.height / rect.height - m.y) / m.scale };
    }
    worldToClient(x, y) {
        if (!this.canvas) return null;
        const rect = this.canvas.getBoundingClientRect(), m = this.matrix;
        const clientX = rect.left + (x * m.scale + m.x) * rect.width / this.width;
        const clientY = rect.top + (y * m.scale + m.y) * rect.height / this.height;
        return { x: clientX, y: clientY, clientX, clientY };
    }
    hitTest(clientX, clientY) {
        const p = this.clientToWorld(clientX, clientY), world = this.world;
        if (!p || !world || world.screen !== 'playing' || this.isRoom(world) || p.x < 0 || p.x > W || p.y < 0 || p.y > H) return null;
        const run = world.run;
        if (!run) return p;
        const radius = 24 / this.matrix.scale;
        // Same node anchor/rotation and world matrix as drawing; no duplicate scene coordinates.
        const inside = (item) => {
            const layer = world.run?.sceneData?.document.layers.find(l => l.id === item.node?.layerId);
            if (item.node?.visible === false || layer?.visible === false) return false;
            const t = item.node?.transform;
            const x = p.x - num(item.x), y = p.y - num(item.y);
            if (!t) return Math.hypot(x, y) <= Math.max(58, radius);
            const angle = -num(t.rotation) * Math.PI / 180;
            const dx = x * Math.cos(angle) - y * Math.sin(angle), dy = x * Math.sin(angle) + y * Math.cos(angle);
            const padX = Math.max(0, radius - t.width / 2), padY = Math.max(0, radius - t.height / 2);
            return dx >= -t.width * t.anchorX - padX && dx <= t.width * (1 - t.anchorX) + padX
                && dy >= -t.height * t.anchorY - padY && dy <= t.height * (1 - t.anchorY) + padY;
        };
        // 开放战场：命中取已有塔 / 采集器 / 空采集槽 / 驻守锚点；固定塔位已取消。
        const hits = (run.towers || []).map(item => ({ item, towerSlotId: item.slotId }))
            .concat((run.collectors || []).map(item => ({ item, collectorId:item.id })))
            .concat((run.collectorSlots || []).filter(s => !s.occupied).map(item => ({ item, collectorSlotId: item.id })))
            .concat(run.zonesEnabled && Array.isArray(run.heroAnchors) ? run.heroAnchors.map(item => ({ item, anchorId: item.id })) : [])
            .filter(hit => inside(hit.item));
        hits.sort((a,b) => Math.hypot(p.x-a.item.x,p.y-a.item.y)-Math.hypot(p.x-b.item.x,p.y-b.item.y));
        const hit=hits[0];
        if (!hit) return p;
        const payload = hit.towerSlotId ? { slotId: hit.towerSlotId }
            : hit.collectorId ? { collectorId: hit.collectorId }
            : hit.collectorSlotId ? { collectorSlotId: hit.collectorSlotId }
            : { anchorId: hit.anchorId };
        return { ...p, ...payload };
    }
    isRoom(world) { return world.run?.phase !== 'autoWave' && world.expedition?.stage === 'room' && !!world.expedition.room; }
    imageId(item) {
        return item?.imageId || (item?.assetId && (this.assets.idForPath?.(item.assetId) || item.assetId));
    }
    drawImage(id, x, y, width, height, anchorX = .5, anchorY = .5) {
        const image = id && this.assets.image(id);
        if (!image) return false;
        this.ctx.drawImage(image, x - width * anchorX, y - height * anchorY, width, height);
        return true;
    }
    nodeImage(item, id, multiplier = 1) {
        const t = item?.node?.transform;
        const layer = this.world?.run?.sceneData?.document.layers.find(l => l.id === item?.node?.layerId);
        if (!t || item.node.visible === false || layer?.visible === false) return false;
        const ctx = this.ctx, appearance = item.node.appearance || {};
        ctx.save();
        ctx.translate(num(item.x, t.x), num(item.y, t.y));
        ctx.rotate(num(t.rotation) * Math.PI / 180);
        ctx.scale(appearance.flipX ? -1 : 1, appearance.flipY ? -1 : 1);
        ctx.globalAlpha *= num(appearance.opacity, 1);
        const drawn = this.drawImage(id || this.imageId(item), 0, 0, t.width * multiplier, t.height * multiplier, t.anchorX, t.anchorY);
        ctx.restore();
        return drawn;
    }
    cover(id) {
        const image = id && this.assets.image(id);
        if (!image) return false;
        const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
        const scale = Math.max(this.width / iw, this.height / ih);
        this.ctx.drawImage(image, (this.width - iw * scale) / 2, (this.height - ih * scale) / 2, iw * scale, ih * scale);
        return true;
    }
    render(world, deltaMs) {
        if (!this.ctx || !this.width || !world) return;
        const ctx = this.ctx, m = this.matrix;
        const dt = clamp(num(deltaMs, 16), 0, 100);
        this.world = world;
        this.time += dt;
        this.bursts = stepBursts(this.bursts, dt);
        this.budget.beginFrame();
        const run = world.run;
        if (this.lastRun !== run?.runId) { this.towerVisuals.clear(); this.lastRun = run?.runId; }
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.fillStyle = '#171325'; ctx.fillRect(0, 0, this.width, this.height);
        const menu = world.screen === 'menu' || !run;
        const atmosphereEnvMap = { ruins: 'env_ruins', forest: 'env_forest', library: 'env_library', rift: 'env_rift', crypt: 'env_crypt' };
        const fallbackEnv = run?.pointId && atmosphereEnvMap[run.pointId] && this.assets.byId?.[atmosphereEnvMap[run.pointId]] ? atmosphereEnvMap[run.pointId] : null;
        const background = menu ? (this.assets.byId.home_base_landscape ? 'home_base_landscape' : 'home_base_full') : (fallbackEnv || this.imageId(run.background));
        const realBackground = this.cover(background);
        if (menu) {
            const shade = ctx.createLinearGradient(0, 0, this.width, this.height);
            shade.addColorStop(0, 'rgba(16,11,28,.18)'); shade.addColorStop(1, 'rgba(16,11,28,.45)');
            ctx.fillStyle = shade; ctx.fillRect(0, 0, this.width, this.height);
        } else {
            ctx.fillStyle = 'rgba(14,11,24,.18)'; ctx.fillRect(0, 0, this.width, this.height);
            const roomMode = this.isRoom(world);
            // 房间战斗：把铺满宿主的背景也压暗，让中央舞台成为唯一亮区。
            if (roomMode) { ctx.fillStyle = 'rgba(12,9,24,.78)'; ctx.fillRect(0, 0, this.width, this.height); }
            ctx.save();
            ctx.translate(m.x, m.y); ctx.scale(m.scale, m.scale);
            ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
            // 战斗房间：地形只铺中央舞台，不让半截战场露在上下 UI 面板后面。
            if (roomMode) { ctx.save(); ctx.beginPath(); ctx.rect(ROOM_ARENA.x, ROOM_ARENA.y, ROOM_ARENA.w, ROOM_ARENA.h); ctx.clip(); }
            // The old full scene is now a pre-blurred atmosphere only. Never draw
            // its baked platforms again over the independent playable ground.
            if (run.sceneData) drawBattleTerrain(this.assets, ctx, run.sceneData, run);
            if (roomMode) ctx.restore();
            if (roomMode) this.room(world, dt);
            else {
                if (run.sceneData) this.assets.drawScene(ctx, { width: W, height: H }, run.sceneData,
                    { roles: ['slot'], slotIds: (run.slots || []).filter(s=>!(run.towers || []).some(t=>t.slotId===s.id)).map(s => s.id) });
                this.defense(world, dt);
            }
            this.drawBursts(roomMode);
            // 宝箱演出是一段覆盖在战场之上的短过场；时间由控制器喂给 fx.elapsedMs。
            if (world.chestFx) this.chestStage(world);
            ctx.restore();
        }
        if (!this.didFrame && realBackground) { this.didFrame = true; this.onFrame?.(world); }
    }
    ring(x, y, radius, color, alpha = .6) {
        const ctx = this.ctx;
        ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(x, y, radius, radius * .37, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    /** A recently struck target flashes a white ring; hitTick is stamped by the rules layer. */
    hitFlash(item) {
        const run = this.world?.run;
        if (!item || !Number.isFinite(item.hitTick) || item.hitTick < 0) return false;
        return Number.isFinite(run?.tick) && run.tick - item.hitTick <= 3;
    }
    /** Pulsing red wedge above a site that is under attack right now. */
    threatArrow(x, y) {
        const ctx = this.ctx;
        ctx.save();
        ctx.fillStyle = '#ff727c';
        ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x - 9, y - 27); ctx.lineTo(x + 9, y - 27); ctx.closePath(); ctx.fill();
        ctx.restore();
    }
    /** 敌人特性标识：色点 + 可读短标签（精英/护盾/飞行/自爆/盗贼/减速），避免单字牌看不懂。 */
    enemyBadge(enemy, run) {
        const ctx = this.ctx;
        const flags = [];
        if (enemy.elite) flags.push({ label: '精英', color: '#f9cd67' });
        if (num(enemy.shield, 0) > 0) flags.push({ label: '护盾', color: '#7ec8f7' });
        if (enemy.flying) flags.push({ label: '飞行', color: '#8ad8f5' });
        if (enemy.explosion) flags.push({ label: '自爆', color: '#ff9769' });
        if (enemy.thief) flags.push({ label: '盗贼', color: '#c299ff' });
        if (run && Number.isFinite(run.tick) && run.tick < (enemy.slowUntil || 0)) flags.push({ label: '减速', color: '#72e0f6' });
        if (!flags.length) return;
        ctx.save();
        ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const gap = 4, padX = 5, dotR = 3.5;
        const widths = flags.map(f => ctx.measureText(f.label).width);
        const total = flags.reduce((s, _, i) => s + widths[i], 0) + flags.length * (padX * 2 + dotR) + (flags.length - 1) * gap;
        let x = num(enemy.x) - total / 2;
        const y = num(enemy.y) - 66;
        for (let i = 0; i < flags.length; i += 1) {
            const f = flags[i], w = widths[i];
            const bw = dotR + padX + w + padX, bh = 18, bx = x, by = y - 9, br = 9;
            ctx.fillStyle = 'rgba(18,15,30,.82)';
            ctx.strokeStyle = f.color; ctx.lineWidth = 1;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, bh, br);
            else { ctx.moveTo(bx + br, by); ctx.lineTo(bx + bw - br, by); ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + br); ctx.lineTo(bx + bw, by + bh - br); ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - br, by + bh); ctx.lineTo(bx + br, by + bh); ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - br); ctx.lineTo(bx, by + br); ctx.quadraticCurveTo(bx, by, bx + br, by); }
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = f.color;
            ctx.beginPath(); ctx.arc(x + padX + dotR, y, dotR, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#f2ecdf';
            ctx.fillText(f.label, x + padX * 2 + dotR, y + .5);
            x += bw + gap;
        }
        ctx.restore();
    }
    defense(world, dt) {
        const run = world.run, ctx = this.ctx;
        const selected = typeof world.selectedSlot === 'object' ? world.selectedSlot?.id : world.selectedSlot;
        const placingMode = Boolean(world.dragPreview || world.selectedBuildPoint || world.selectedSlot != null);
        // 开放战场：无固定建设区矩形与塔基标记；布防预览时画法核/采集器/岩体的禁建圈，
        // 半径口径与 validateBuildPoint 完全一致（岩体保留 24px 摆放余量）。
        if (placingMode) {
            ctx.save();
            const forbid = (x, y, forbidRadius) => {
                ctx.beginPath();
                ctx.ellipse(x, y, forbidRadius, forbidRadius * 0.48, 0, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(255, 118, 108, 0.12)';
                ctx.fill();
                ctx.strokeStyle = 'rgba(255, 118, 108, 0.48)';
                ctx.lineWidth = 1.5;
                ctx.setLineDash([5, 5]);
                ctx.stroke();
                ctx.setLineDash([]);
            };
            for (const item of [run.core, ...(run.collectors || [])].filter(Boolean)) {
                forbid(item.x, item.y, item === run.core ? 110 : 76);
            }
            for (const obs of run.obstacles || []) {
                forbid(num(obs.x), num(obs.y), (Number(obs.radius) || 64) + 24);
            }
            ctx.restore();
        }
        // 首局教学：备战阶段在推荐落点画呼吸高亮，引导玩家确认防线位置。
        if (run.firstWindowOnlyExtract && run.phase === 'prepare' && (run.towers || []).some(t => t.hp > 0)) {
            const pulse = .5 + .5 * Math.sin(this.time / 260);
            for (const spot of [ { x: 360, y: 380 }, { x: 360, y: 700 } ]) {
                ctx.save();
                ctx.beginPath(); ctx.arc(spot.x, spot.y, 52 + pulse * 10, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(126, 221, 180, ${0.10 + pulse * 0.08})`;
                ctx.fill();
                ctx.strokeStyle = `rgba(126, 221, 180, ${0.55 + pulse * 0.3})`;
                ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
                ctx.restore();
            }
        }
        const selectedTower = (run.towers || []).find(t => t.slotId === selected);
        if (selectedTower) {
            const range = num(selectedTower.range, 300);
            ctx.save();
            ctx.beginPath(); ctx.arc(num(selectedTower.x), num(selectedTower.y), range, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(126,221,180,.06)'; ctx.fill();
            ctx.strokeStyle = 'rgba(176,245,214,.5)'; ctx.lineWidth = 2;
            ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
            ctx.restore();
        }
        if (world.selectedBuildPoint) {
            const bp = world.selectedBuildPoint;
            const kind = ['arrow', 'frost', 'cannon', 'repair', 'amp', 'sorcery'].includes(world.selectedTower) ? world.selectedTower : 'arrow';
            const def = world.catalog?.towers?.find(t => t.id === kind);
            const range = def?.levels?.[0]?.range || 300;
            const valid = bp.valid !== false;
            ctx.save();
            // 射程预览圈
            ctx.beginPath(); ctx.arc(bp.x, bp.y, range, 0, Math.PI * 2);
            ctx.fillStyle = valid ? 'rgba(126, 221, 180, 0.08)' : 'rgba(255, 118, 108, 0.08)';
            ctx.fill();
            ctx.strokeStyle = valid ? 'rgba(126, 221, 180, 0.55)' : 'rgba(255, 118, 108, 0.55)';
            ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
            // 落点准星与半透明塔影
            this.ring(bp.x, bp.y, 34, valid ? '#7eddb4' : '#ff766c', 0.95);
            ctx.globalAlpha = valid ? 0.72 : 0.42;
            const drawn = this.drawImage('tower_' + kind + '_lv1', bp.x, bp.y + 14, S.slotPreview, S.slotPreview, 0.5, 0.85);
            if (!drawn) {
                ctx.fillStyle = valid ? '#7eddb4' : '#ff766c';
                ctx.beginPath(); ctx.arc(bp.x, bp.y, 20, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }
        if (world.heroDragPreview) {
            const hp = world.heroDragPreview;
            ctx.save();
            ctx.beginPath(); ctx.arc(hp.x, hp.y, hp.radius || 280, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(122, 228, 250, 0.1)'; ctx.fill();
            ctx.strokeStyle = 'rgba(122, 228, 250, 0.75)'; ctx.lineWidth = 2.5;
            ctx.setLineDash([10, 6]); ctx.stroke(); ctx.setLineDash([]);
            this.ring(hp.x, hp.y, 36, '#7ae4fa', 0.95);
            ctx.globalAlpha = 0.72;
            const hid = heroIds[run.hero?.id || run.hero?.kind] || 'hero_mage_battle';
            drawGroundedSprite(this.assets, ctx, hid, hp.x, hp.y, S.heroHeight);
            ctx.restore();
        }
        if (world.dragPreview && world.dragPreview.fortify && Number.isFinite(world.dragPreview.x) && Number.isFinite(world.dragPreview.y)) {
            // 工事格子高亮：绿=可放，红=禁放；画出 40px 格框与字形标识。
            const dp = world.dragPreview;
            const cell = 40;
            const hx = cell / 2, hy = cell / 2;
            const color = dp.valid ? '#7eddb4' : '#ff766c';
            ctx.save();
            ctx.fillStyle = dp.valid ? 'rgba(126,221,180,0.20)' : 'rgba(255,118,108,0.18)';
            ctx.fillRect(dp.x - hx, dp.y - hy, cell, cell);
            ctx.strokeStyle = color; ctx.lineWidth = 2.5;
            ctx.strokeRect(dp.x - hx, dp.y - hy, cell, cell);
            const glyph = { 'fortify:wall': '墙', 'fortify:damage': '伤', 'fortify:slow': '缓', 'fortify:root': '定' }[dp.kind] || '工';
            ctx.fillStyle = color; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(glyph, dp.x, dp.y);
            ctx.restore();
        } else if (world.dragPreview && Number.isFinite(world.dragPreview.x) && Number.isFinite(world.dragPreview.y)) {
            const dp = world.dragPreview;
            const def = world.catalog?.towers?.find(t => t.id === dp.kind);
            const range = def?.levels?.[0]?.range || 300;
            ctx.save();
            ctx.beginPath(); ctx.arc(dp.x, dp.y, range, 0, Math.PI * 2);
            ctx.fillStyle = dp.valid ? 'rgba(126, 221, 180, 0.12)' : 'rgba(255, 118, 108, 0.1)';
            ctx.fill();
            ctx.strokeStyle = dp.valid ? 'rgba(126, 221, 180, 0.7)' : 'rgba(255, 118, 108, 0.7)';
            ctx.lineWidth = 2.5; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
            this.ring(dp.x, dp.y, 46, dp.valid ? '#7eddb4' : '#ff766c', 0.95);
            ctx.globalAlpha = 0.78;
            this.drawImage('tower_' + dp.kind + '_lv1', dp.x, dp.y + 18, 120, 120, 0.5, 0.85);
            ctx.restore();
        }
        // 驻守锚点可视化
        if (run.zonesEnabled && Array.isArray(run.heroAnchors)) {
            for (const anchor of run.heroAnchors) {
                const active = run.hero?.anchorId === anchor.id;
                this.ring(anchor.x, anchor.y, active ? 66 : 38, active ? '#7ae4fa' : '#96a8d6', active ? .72 : .35);
            }
        }
        if (run.mapMechanic && (run.mapMechanic.activeTicks || 0) > 0 && run.core) {
            const color = run.mapMechanic.kind === 'forest_purify' ? '#a4f38b' : run.mapMechanic.kind === 'library_resonance' ? '#a5d4ff' : '#e59eff';
            this.ring(run.core.x, run.core.y, 260, color, .45);
        }
        const items=(run.collectors || []).map(item=>({y:item.y,draw:()=>this.collector(item)}))
            .concat((run.collectorSlots || []).filter(s => !s.occupied).map(item=>({y:item.y,draw:()=>this.collectorSlot(item)})));
        if (run.core) items.push({y:run.core.y,draw:()=>{
            const danger=run.core.hp/Math.max(1,run.core.maxHp)<=.35;
            ctx.save();ctx.shadowColor=danger?'#ff727c':'#6ce3fa';ctx.shadowBlur=danger?12:5;
            drawGroundedSprite(this.assets,ctx,danger?'core_crystal_danger':'core_crystal_ok',run.core.x,run.core.y,S.coreHeight);ctx.restore();
            if (this.hitFlash(run.core)) this.ring(run.core.x, run.core.y, 76, '#ff9d9d', .9);
        }});
        for (const tower of run.towers || []) items.push({y:tower.y,draw:()=>this.tower(tower,run)});
        for (const wall of run.walls || []) items.push({y:wall.y,draw:()=>this.wall(wall,run)});
        for (const trap of run.traps || []) items.push({y:trap.y,draw:()=>this.trap(trap,run)});
        if (run.heroPresent!==false && run.hero && run.core) items.push({y:run.hero.y,draw:()=>this.hero(run.hero,num(run.hero.x,run.core.x-180),num(run.hero.y,run.core.y))});
        items.sort((a,b)=>num(a.y,H)-num(b.y,H));
        let cursor=0;
        const drawUntil=y=>{while(cursor<items.length){const it=items[cursor];if(!Number.isFinite(it.y)){cursor++;continue;}if(it.y>y)break;it.draw();cursor++;}};
        this.enemies.draw(ctx,run.enemies,this.time,dt,`defense:${run.id}`,drawUntil);
        drawUntil(Infinity);
        // 战场敌人血条：存活且未满血时画在头顶，精英略宽。
        for (const enemy of run.enemies || []) {
            if (!(enemy.hp > 0 && !enemy.dying) || !(enemy.maxHp > 0)) continue;
            const ratio = clamp(num(enemy.hp) / Math.max(1, num(enemy.maxHp)), 0, 1);
            if (ratio >= 1) continue;
            const bar = enemy.elite ? S.enemyBar + 12 : S.enemyBar;
            const ehalf = bar / 2, ex = num(enemy.x), ey = num(enemy.y) - 110;
            ctx.save();
            ctx.fillStyle = '#34273f'; ctx.fillRect(ex - ehalf, ey, bar, S.enemyBarH);
            ctx.fillStyle = enemy.elite ? '#f9cd67' : '#ed947c';
            ctx.fillRect(ex - ehalf, ey, bar * ratio, S.enemyBarH);
            ctx.restore();
        }
        for (const enemy of run.enemies || []) {
            if (enemy.hp > 0 && !enemy.dying) this.enemyBadge(enemy, run);
        }
        this.effects(run.projectiles, run.effects);
        this.battleAlerts(run);
        if (run.core) {
            const ratio = num(run.core.hp) / Math.max(1, num(run.core.maxHp, 1));
            if (ratio <= .35) {
                const pulse = .5 + .5 * Math.sin(this.time / 220);
                ctx.save();
                const g = ctx.createRadialGradient(run.core.x, run.core.y, 180, run.core.x, run.core.y, 760);
                g.addColorStop(0, 'rgba(255,80,92,0)');
                g.addColorStop(1, `rgba(255,72,88,${0.16 + pulse * 0.12})`);
                ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
                ctx.restore();
            }
        }
    }
    /** 三类战况告警：法核承压 / 采集器受威胁 / 防御塔倒塌，统一在战场顶部横幅 + 目标处提示。 */
    battleAlerts(run) {
        if (!run || (run.phase !== 'defense' && run.phase !== 'autoWave' && run.phase !== 'extractDefense')) return;
        const ctx = this.ctx;
        const alerts = [];
        const ratio = run.core ? num(run.core.hp) / Math.max(1, num(run.core.maxHp, 1)) : 1;
        if (ratio <= .35) alerts.push({ level: 'danger', label: '法核告急', x: run.core.x, y: run.core.y });
        for (const col of (run.collectors || [])) {
            if (col.threatened && col.hp > 0 && !col.closed) alerts.push({ level: 'warn', label: '采集器受威胁', x: col.x, y: col.y });
        }
        for (const tower of (run.towers || [])) {
            if (tower.hp <= 0) alerts.push({ level: 'warn', label: '防御塔被摧毁', x: tower.x, y: tower.y });
        }
        if (!alerts.length) return;
        // 目标处红色三角警示（复用现有箭头，加轻微上下浮动）
        for (const a of alerts) {
            const float = Math.sin(this.time / 180) * 4;
            this.threatArrow(a.x, a.y - 10 + float);
        }
        // 顶部汇总横幅：最高级别取 danger
        const top = 54;
        const danger = alerts.some(a => a.level === 'danger');
        const pulse = .5 + .5 * Math.sin(this.time / 200);
        ctx.save();
        ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const text = alerts.map(a => a.label).join(' · ');
        const w = Math.min(640, ctx.measureText(text).width + 56);
        ctx.fillStyle = danger ? `rgba(120,26,34,${0.86 + pulse * 0.1})` : `rgba(70,40,28,${0.82})`;
        ctx.strokeStyle = danger ? '#ff8a8a' : '#ffce7a'; ctx.lineWidth = 2;
        const bx = W / 2 - w / 2, by = top, bh = 34, r = 10;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, w, bh, r);
        else { ctx.moveTo(bx + r, by); ctx.lineTo(bx + w - r, by); ctx.quadraticCurveTo(bx + w, by, bx + w, by + r); ctx.lineTo(bx + w, by + bh - r); ctx.quadraticCurveTo(bx + w, by + bh, bx + w - r, by + bh); ctx.lineTo(bx + r, by + bh); ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r); ctx.lineTo(bx, by + r); ctx.quadraticCurveTo(bx, by, bx + r, by); }
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = danger ? '#ffe1e1' : '#ffe9c4';
        ctx.fillText(text, W / 2, top + 17);
        ctx.restore();
    }
    /** 墙壁：格状石垒 + 耐久条；档位越高越亮。 */
    wall(wall, run) {
        const ctx = this.ctx;
        const cell = 40, half = cell / 2 - 2;
        const x = num(wall.x), y = num(wall.y);
        const ratio = clamp(num(wall.hp) / Math.max(1, num(wall.maxHp)), 0, 1);
        ctx.save();
        groundShadow(ctx, x, y, 12);
        ctx.fillStyle = '#5b5268'; ctx.strokeStyle = '#9c8fb0'; ctx.lineWidth = 2;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(x - half, y - half, half * 2, half * 2, 5);
        else ctx.rect(x - half, y - half, half * 2, half * 2);
        ctx.fill(); ctx.stroke();
        // 砖缝
        ctx.strokeStyle = 'rgba(30,24,42,.55)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x - half, y); ctx.lineTo(x + half, y);
        ctx.moveTo(x, y - half); ctx.lineTo(x, y); ctx.moveTo(x - half * .5, y); ctx.lineTo(x - half * .5, y + half);
        ctx.moveTo(x + half * .5, y - half); ctx.lineTo(x + half * .5, y); ctx.stroke();
        if (this.hitFlash(wall)) { ctx.strokeStyle = '#ff9d9d'; ctx.lineWidth = 2; ctx.strokeRect(x - half, y - half, half * 2, half * 2); }
        // 耐久条
        const bw = 30;
        ctx.fillStyle = '#34273f'; ctx.fillRect(x - bw / 2, y - half - 8, bw, 4);
        ctx.fillStyle = ratio > .5 ? '#9bb8a6' : ratio > .25 ? '#e0b467' : '#ff7676';
        ctx.fillRect(x - bw / 2, y - half - 8, bw * ratio, 4);
        ctx.restore();
    }
    /** 陷阱：地面发光符文 + 类型字形与耐久点；已耗尽的不再绘制。 */
    trap(trap, run) {
        const ctx = this.ctx;
        if (trap.spent || num(trap.hp) <= 0) return;
        const x = num(trap.x), y = num(trap.y);
        const cfg = { damage: { c: '#ff8a76', g: '伤' }, slow: { c: '#7ec8f7', g: '缓' }, root: { c: '#d6a6ff', g: '定' } }[trap.kind] || { c: '#b0a0c8', g: '陷' };
        const ready = !run.tick || run.tick >= (trap.cooldownUntil || 0);
        ctx.save();
        ctx.globalAlpha = ready ? 1 : .45;
        ctx.strokeStyle = cfg.c; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, y, 20, 9, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(22,18,36,.75)';
        ctx.beginPath(); ctx.ellipse(x, y, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = cfg.c; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(cfg.g, x, y + .5);
        // 剩余耐久比例点
        const ratio = clamp(num(trap.hp) / Math.max(1, num(trap.maxHp)), 0, 1);
        ctx.fillStyle = '#ffe9c4'; ctx.fillRect(x - 10, y - 14, 20 * ratio, 2);
        ctx.restore();
    }
    /** 空采集槽位：虚线占位环 + 加号，点击走 placeCollector 命令。 */
    collectorSlot(slot) {
        const ctx = this.ctx;
        const label = { metal: '金属', wood: '木材', crystal: '魔晶', herb: '草药' }[slot.kind] || slot.kind;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(159,180,200,.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(slot.x, slot.y, S.ring, S.ring * .37, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(22,18,36,.9)';
        ctx.beginPath(); ctx.arc(slot.x, slot.y, S.knob, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#9fb4c8'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff5e1'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('+', slot.x, slot.y + 5);
        ctx.fillStyle = 'rgba(159,180,200,.9)'; ctx.font = '11px sans-serif';
        ctx.fillText(label, slot.x, slot.y + 34);
        ctx.restore();
    }
    collector(collector) {
        const ctx = this.ctx, t = collector.node?.transform;
        if (!Number.isFinite(collector.x) || !Number.isFinite(collector.y)) return;
        const destroyed = collector.hp <= 0 || collector.destroyed;
        const progress = Math.max(0, num(collector.progress));
        const tier = progress > 1 ? 3 : progress >= .66 ? 2 : progress >= .33 ? 1 : 0;
        const color = collector.threatened ? '#ff7a7a' : ['#a6a4b6', '#7eddb4', '#75d9fc', '#dab0ff'][tier];
        const inactive = collector.active === false && !collector.closed;
        ctx.save(); ctx.globalAlpha = destroyed ? .3 : inactive ? .55 : 1;
        groundShadow(ctx,collector.x,collector.y,S.shadow);
        this.ring(collector.x,collector.y,S.ring,color,collector.closed ? .25 : collector.active ? .85 : .4);
        if (t) { this.nodeImage(collector, undefined, S.collectorScale); }
        else {
            const fallbackImg = { metal: 'device_collector_metal', wood: 'device_collector_wood', crystal: 'device_collector_crystal', herb: 'device_collector_herb' }[collector.kind] || 'device_collector_wood';
            drawGroundedSprite(this.assets, ctx, fallbackImg, collector.x, collector.y, 96);
        }
        if (!destroyed) {
            const x = collector.x, y = collector.y + 22;
            const half = S.collectorBar / 2;
            ctx.fillStyle = '#201b31'; ctx.fillRect(x - half, y, S.collectorBar, S.enemyBarH);
            ctx.fillStyle = color; ctx.fillRect(x - half, y, S.collectorBar * clamp(progress, 0, 1), S.enemyBarH);
            for (let i = 0; i <= tier; i++) { ctx.beginPath(); ctx.arc(x - tier * 5 + i * 10, y + 14, 2.5, 0, Math.PI * 2); ctx.fill(); }
            if (collector.active) {
                ctx.fillStyle = collector.threatened ? '#ff9d9d' : '#9ff5cc';
                ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
                ctx.fillText(collector.threatened ? '受威胁' : '开采中', x, y - 34);
            }
        }
        if (this.hitFlash(collector)) {
            this.ring(collector.x, collector.y, S.ring + 4, '#fff3d7', .9);
            this.threatArrow(collector.x, collector.y);
        }
        ctx.restore();
    }
    tower(tower, run) {
        const slot = (run.slots || []).find(s => s.id === tower.slotId);
        const x = num(tower.x, slot?.x), y = num(tower.y, slot?.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const level = clamp(num(tower.level, 1), 1, 3), color = colors[tower.kind] || colors.amp;
        const old = this.towerVisuals.get(tower.id);
        const until = old && old.level !== level ? this.time + 700 : (old?.until || 0);
        this.towerVisuals.set(tower.id, { level, until });
        const ctx = this.ctx;
        ctx.save();
        ctx.shadowColor = color; ctx.shadowBlur = 3 + level * 4 + (until > this.time ? 18 : 0);
        if (tower.hp<=0) ctx.globalAlpha*=.28;
        drawGroundedSprite(this.assets,ctx,`tower_${tower.kind}_lv${level}`,x,y,S.towerBase+S.towerPerLevel*level);
        ctx.restore();
        // 塔血条：仅受损或被毁时显示，满血不占画面。
        const maxHp = Math.max(1, num(tower.maxHp));
        const ratio = clamp(num(tower.hp) / maxHp, 0, 1);
        if (tower.hp > 0 && ratio < 1) {
            const half = S.towerBar / 2, by = y - S.towerBase - S.towerPerLevel * level - 14;
            ctx.save();
            ctx.fillStyle = '#252036'; ctx.fillRect(x - half, by, S.towerBar, S.enemyBarH);
            ctx.fillStyle = ratio <= .35 ? '#ff7a7a' : '#8ce8c0';
            ctx.fillRect(x - half, by, S.towerBar * ratio, S.enemyBarH);
            ctx.restore();
        }
        if (this.hitFlash(tower)) this.ring(x, y, S.ring, '#fff3d7', .9);
        if (until > this.time) this.ring(x, y + 16, S.shadow + (700 - until + this.time) * .05, color, (until - this.time) / 700);
    }
    hero(hero, x, y, room = false) {
        const ctx = this.ctx;
        const id = hero.imageId || heroIds[hero.id || hero.kind] || 'hero_mage_battle';
        const resting = Boolean(hero.resting);
        const auraColor = resting ? '#8d92a0' : hero.id === 'second' ? '#ffbe6b' : hero.id === 'third' ? '#a5d4ff' : '#7ae4fa';
        this.ring(x, y - 3, 32, auraColor, resting ? .26 : .42);
        if (this.hitFlash(hero)) {
            this.ring(x, y - 3, 34, '#fff3d7', .9);
            this.threatArrow(x, y);
        }
        ctx.save();
        if (resting) {
            ctx.filter = 'grayscale(100%) brightness(0.75)';
            ctx.globalAlpha *= 0.8;
        } else {
            ctx.shadowColor = auraColor;
            ctx.shadowBlur = 8;
        }
        drawGroundedSprite(this.assets, ctx, id, x, y + (resting ? 0 : Math.sin(this.time / 210) * 1.2), S.heroHeight);
        ctx.restore();
        if (room || (Number.isFinite(hero.hp) && Number.isFinite(hero.maxHp) && hero.maxHp > 0)) {
            const ratio = clamp(num(hero.hp) / Math.max(1, num(hero.maxHp, 1)), 0, 1);
            const half = S.heroBar / 2;
            ctx.save();
            ctx.fillStyle = '#252036'; ctx.fillRect(x - half, y - 120, S.heroBar, S.enemyBarH);
            ctx.fillStyle = resting ? '#9ba3b4' : ratio <= 0.35 ? '#ff7a7a' : '#8ce8c0';
            ctx.fillRect(x - half, y - 120, S.heroBar * ratio, S.enemyBarH);
            if (resting) {
                const sec = Math.ceil(Math.max(0, num(hero.restTicks)) / 60);
                ctx.fillStyle = '#e8ecf5'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
                ctx.fillText('休整 ' + sec + '秒', x, y - 128);
            }
            ctx.restore();
        }
    }
    /** 中央舞台的暗底与金边，房间战斗与宝箱演出共用。 */
    arenaFrame() {
        const ctx = this.ctx, A = ROOM_ARENA;
        // 舞台之外压成纯暗底：UI 面板后面不再露出半截地形或单位。
        ctx.fillStyle = 'rgba(12,9,24,.94)';
        ctx.fillRect(0, 0, W, A.y);
        ctx.fillRect(0, A.y + A.h, W, H - A.y - A.h);
        ctx.fillRect(0, A.y, A.x, A.h);
        ctx.fillRect(A.x + A.w, A.y, W - A.x - A.w, A.h);
        // 舞台之内：轻微压暗地形 + 金色描边，明确「只占中间这一块」。
        ctx.fillStyle = 'rgba(19,12,34,.30)'; ctx.fillRect(A.x, A.y, A.w, A.h);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,216,92,.5)'; ctx.lineWidth = 3;
        ctx.strokeRect(A.x + 1.5, A.y + 1.5, A.w - 3, A.h - 3);
        ctx.strokeStyle = 'rgba(255,216,92,.18)'; ctx.lineWidth = 1;
        ctx.strokeRect(A.x + 8, A.y + 8, A.w - 16, A.h - 16);
        ctx.restore();
    }
    /** 宝箱实体：贴图分箱盖/箱体两片绘制，开盖时箱盖绕铰链翻起；贴图缺失时画矢量兜底。 */
    drawChest(x, y, { shakeX = 0, shakeRot = 0, lid = 0, glow = .3, bob = 0, alpha = 1 } = {}) {
        const ctx = this.ctx, w = CHEST_STAGE.width, k = w / 256;
        const cx = x + shakeX, hingeY = y - 95 * k + bob, bodyH = 95 * k, lidH = 80 * k;
        ctx.save();
        ctx.globalAlpha *= alpha;
        // 地面接触阴影
        groundShadow(ctx, cx, y + 2, w * .42, .42);
        // 箱口暖光：开盖越开越亮
        const halo = ctx.createRadialGradient(cx, hingeY - 10, 4, cx, hingeY - 10, w * (.6 + lid * .5));
        halo.addColorStop(0, 'rgba(255,214,120,' + (.20 + glow * .42) + ')');
        halo.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.ellipse(cx, hingeY - 8, w * (.6 + lid * .5), w * (.42 + lid * .3), 0, 0, Math.PI * 2); ctx.fill();
        ctx.translate(cx, hingeY); ctx.rotate(shakeRot);
        const image = this.assets.byId?.node_chest ? this.assets.image('node_chest') : null;
        if (image) {
            // 箱体：源图 y=125..220；铰链在源图 y=125。
            ctx.drawImage(image, 0, 125, 256, 95, -w / 2, 0, w, bodyH);
            ctx.save();
            ctx.rotate(-lid * .92);
            ctx.drawImage(image, 0, 45, 256, 80, -w / 2, -lidH, w, lidH);
            ctx.restore();
        } else {
            ctx.fillStyle = '#7a4a26'; ctx.strokeStyle = '#d8b46a'; ctx.lineWidth = 3;
            ctx.fillRect(-w / 2, 0, w, bodyH); ctx.strokeRect(-w / 2, 0, w, bodyH);
            ctx.save(); ctx.rotate(-lid * .5);
            ctx.fillStyle = '#9a6231';
            ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2, -lidH * .4);
            ctx.quadraticCurveTo(0, -lidH * 1.2, w / 2, -lidH * .4);
            ctx.lineTo(w / 2, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.restore();
        }
        // 锁扣点亮，暗示「即将开启」
        if (glow > .35) {
            ctx.fillStyle = 'rgba(255,225,150,' + clamp(glow * .8, 0, .9) + ')';
            ctx.beginPath(); ctx.arc(0, bodyH * .42, 5 + glow * 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
    }
    /** 开箱过场：舞台压暗 → 宝箱晃动 → 掀盖 → 材料抛落并撒在地上。 */
    chestStage(world) {
        const ctx = this.ctx, A = ROOM_ARENA;
        const state = chestPerformance(world.chestFx);
        ctx.save();
        ctx.fillStyle = 'rgba(10,8,20,.86)'; ctx.fillRect(0, 0, W, H);
        this.arenaFrame();
        ctx.beginPath(); ctx.rect(A.x, A.y, A.w, A.h); ctx.clip();
        // 地面横线，让「撒在地上」有明确的落点感
        ctx.save();
        ctx.strokeStyle = 'rgba(255,216,92,.14)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(A.x + 40, CHEST_STAGE.y + 6); ctx.lineTo(A.x + A.w - 40, CHEST_STAGE.y + 6); ctx.stroke();
        ctx.restore();
        // 先画已落地的材料（在箱前），再画宝箱，最后画还在空中的材料（越过箱口）
        for (const drop of state.drops) {
            if (!drop.landed) continue;
            this.chestDrop(drop, state);
        }
        this.drawChest(CHEST_STAGE.x, CHEST_STAGE.y, {
            shakeX: state.shakeX, shakeRot: state.shakeRot, lid: state.lid,
            glow: state.glow, alpha: state.fade
        });
        for (const drop of state.drops) {
            if (drop.landed) continue;
            this.chestDrop(drop, state);
        }
        ctx.restore();
    }
    chestDrop(drop, state) {
        const ctx = this.ctx, size = drop.size;
        ctx.save();
        ctx.globalAlpha *= drop.alpha;
        if (drop.landed) groundShadow(ctx, drop.x, drop.y + size * .32, size * .32, .3);
        ctx.translate(drop.x, drop.y);
        ctx.rotate(drop.rot);
        if (drop.special) {
            ctx.save();
            ctx.globalAlpha *= .55;
            ctx.fillStyle = '#ffd77c';
            ctx.beginPath(); ctx.arc(0, 0, size * .62, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
        const image = this.assets.byId?.[drop.icon] ? this.assets.image(drop.icon) : null;
        if (image) ctx.drawImage(image, -size / 2, -size / 2, size, size);
        else {
            ctx.fillStyle = drop.special ? '#ffe4a0' : '#c7a06a';
            ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(0, 0, size * .35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
    }
    room(world, dt) {
        const exp = world.expedition, room = exp.room, ctx = this.ctx;
        const A = ROOM_ARENA;
        this.arenaFrame();
        // 单位 / 血条 / 特效一律裁剪在舞台内，双保险。
        ctx.save();
        ctx.beginPath(); ctx.rect(A.x, A.y, A.w, A.h); ctx.clip();
        const hero = room.hero || exp.hero || world.run.hero;
        const heroPoint = roomArenaPoint(num(hero?.roomX, room.roomX), num(hero?.roomY, room.roomY), room);
        const hx = heroPoint.x, hy = heroPoint.y;
        const scope = `room:${world.run.runId}:${room.id || exp.nodeId || ''}`;
        const prior = this.roomVisual?.scope === scope ? this.roomVisual : {};
        const skill = num(room.skillCdTicks), attack = num(room.attackCdTicks);
        const skillUntil = skill > num(prior.skill) ? this.time + 650 : num(prior.skillUntil);
        const attackUntil = attack > num(prior.attack) ? this.time + 180 : num(prior.attackUntil);
        this.roomVisual = { scope, skill, attack, skillUntil, attackUntil };
        const foes = (room.enemies || []).map(e => {
            const point = roomArenaPoint(num(e.roomX, e.x), num(e.roomY, e.y), room);
            return { ...e, x: point.x, y: point.y };
        });
        this.enemies.draw(ctx, foes, this.time, dt, scope);
        // 宝箱房间：箱子静置在舞台上，轻微呼吸式晃动，等玩家点「接受」才正式开箱。
        if (room.type === 'chest' && !world.chestFx) this.drawChest(CHEST_STAGE.x, CHEST_STAGE.y, {
            bob: Math.sin(this.time / 280) * 2,
            shakeRot: Math.sin(this.time / 520) * .012,
            glow: .28 + Math.sin(this.time / 420) * .07
        });
        if (hero) this.hero(hero, hx, hy, true);
        if (skillUntil > this.time) this.effects([], [{ kind: 'skill', x: hx, y: hy - 40, radius: 240 * heroPoint.scale, age: 650 - skillUntil + this.time, ttl: 650 }]);
        else if (attackUntil > this.time) this.effects([], [{ kind: 'hit', x: hx + 80, y: hy - 55, radius: 42, age: 180 - attackUntil + this.time, ttl: 180 }]);
        for (const enemy of foes.slice(0, 12)) if (enemy.hp > 0 && enemy.maxHp > 0) {
            const ehalf = S.enemyBar / 2;
            ctx.fillStyle = '#34273f'; ctx.fillRect(enemy.x - ehalf, enemy.y - 110, S.enemyBar, S.enemyBarH);
            ctx.fillStyle = '#ed947c'; ctx.fillRect(enemy.x - ehalf, enemy.y - 110, S.enemyBar * clamp(enemy.hp / enemy.maxHp, 0, 1), S.enemyBarH);
        }
        const project = p => {
            const point = roomArenaPoint(num(p.x), num(p.y), room);
            const from = roomArenaPoint(num(p.fromX, p.x), num(p.fromY, p.y), room);
            const target = roomArenaPoint(num(p.targetX, p.x), num(p.targetY, p.y), room);
            return { ...p, x: point.x, y: point.y,
                fromX: from.x, fromY: from.y, targetX: target.x, targetY: target.y,
                radius: num(p.radius, 18) * point.scale };
        };
        this.effects((room.projectiles || []).map(project), (room.effects || []).map(project));
        ctx.restore();
    }
    /** 渲染层派生特效入口：控制器在快照差值/命令回执处调用，不写规则状态。 */
    burst(kind, x, y, opts = {}) {
        this.burstSeq += 1;
        this.bursts.push(makeBurst(kind, x, y, { ...opts, seq: this.burstSeq }));
        if (this.bursts.length > 24) this.bursts = this.bursts.slice(-24);
    }
    /** 瞬时特效：Canvas 冲击环打底 + pixelfx 序列帧叠在上方；房间模式钳进中央舞台。 */
    drawBursts(roomMode = false) {
        if (!this.bursts.length) return;
        const ctx = this.ctx, room = roomMode ? this.world?.expedition?.room : null;
        ctx.save();
        if (roomMode) { ctx.beginPath(); ctx.rect(ROOM_ARENA.x, ROOM_ARENA.y, ROOM_ARENA.w, ROOM_ARENA.h); ctx.clip(); }
        for (const burst of this.bursts) {
            if (!this.budget.tryAcquire()) break;
            try {
                const point = roomMode ? roomArenaPoint(burst.x, burst.y, room) : { x: burst.x, y: burst.y, scale: 1 };
                const life = burstLife(burst), fade = 1 - life;
                const color = colors[burst.kind] || colors.hit;
                ctx.save();
                ctx.globalAlpha *= fade * .55;
                ctx.strokeStyle = color; ctx.lineWidth = 3 + 4 * fade;
                ctx.beginPath();
                ctx.ellipse(point.x, point.y, burst.radius * point.scale * (.25 + life),
                    burst.radius * point.scale * (.16 + life * .5), 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
                const key = pixelFxKey(burst.kind), sheet = pixelFxSheet(key);
                const visual = sheet ? burstDraw(burst, sheet, this.pixelFx.get(key)) : null;
                if (visual && visual.image && visual.rect) {
                    const r = visual.rect;
                    ctx.save();
                    ctx.globalAlpha *= visual.alpha;
                    ctx.imageSmoothingEnabled = false; // 像素帧保留硬边，不与贴图风混成糊团
                    ctx.drawImage(visual.image, visual.frame.sx, visual.frame.sy, visual.frame.w, visual.frame.h,
                        r.dx + (point.x - burst.x), r.dy + (point.y - burst.y),
                        r.dw * point.scale, r.dh * point.scale);
                    ctx.restore();
                }
            } finally { this.budget.release(); }
        }
        ctx.restore();
    }
    effects(projectiles = [], effects = []) {
        for (const shot of projectiles.slice(0, 24)) {
            if (!this.budget.tryAcquire()) break;
            try {
                const ctx = this.ctx, color = colors[shot.kind] || colors.arrow;
                const angle = Math.atan2(num(shot.targetY) - num(shot.fromY, shot.y), num(shot.targetX) - num(shot.fromX, shot.x));
                ctx.save(); ctx.translate(shot.x, shot.y); ctx.rotate(angle);
                ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = shot.kind === 'arrow' ? 3 : 7;
                ctx.globalAlpha *= .35;
                ctx.beginPath(); ctx.arc(6, 0, 9, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha /= .35;
                ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(6, 0); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(1, -5); ctx.lineTo(1, 5); ctx.closePath(); ctx.fill(); ctx.restore();
            } finally { this.budget.release(); }
        }
        for (const effect of effects.slice(0, 32)) {
            if (!this.budget.tryAcquire()) break;
            try { this.effect(effect); } finally { this.budget.release(); }
        }
    }
    effect(effect) {
        const ctx = this.ctx, life = clamp(num(effect.age) / Math.max(1, num(effect.ttl, 24)), 0, 1);
        if (life >= 1) return;
        if (Number.isFinite(effect.amount)) {
            this.effectSprite(effect, 'number', life, 0.7);
            const rise = life * 26;
            ctx.save();
            ctx.translate(num(effect.x), num(effect.y) - rise);
            ctx.globalAlpha *= 1 - life;
            ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(20,14,28,.85)'; ctx.lineWidth = 3;
            ctx.fillStyle = effect.amount >= 20 ? '#ffd77c' : '#ffe9d6';
            const label = '-' + effect.amount;
            ctx.strokeText(label, 0, 0); ctx.fillText(label, 0, 0);
            ctx.restore();
            return;
        }
        const color = colors[effect.kind] || colors.hit, radius = clamp(num(effect.radius, 35), 10, 260);
        ctx.save(); ctx.translate(num(effect.x), num(effect.y)); ctx.globalAlpha *= 1 - life;
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 4 * (1 - life) + 1;
        if (/blast|frost|heal|skill|upgrade/.test(effect.kind)) {
            ctx.beginPath(); ctx.ellipse(0, 0, radius * (.25 + life), radius * (.18 + life * .5), 0, 0, Math.PI * 2); ctx.stroke();
            // 第二层反向收缩的冲击波，让大招/爆炸不再是单薄一个圈。
            ctx.save(); ctx.globalAlpha *= .55; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(0, 0, radius * (.85 - life * .5), radius * (.5 - life * .28), 0, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
        }
        // Deterministic, bounded rays: no per-hit emitter, timers or external spark dependency.
        for (let i = 0; i < 7; i++) {
            const angle = i * Math.PI * 2 / 7 + life * .4;
            const distance = radius * (.2 + life * .8), x = Math.cos(angle) * distance, y = Math.sin(angle) * distance * .7;
            ctx.beginPath(); ctx.moveTo(x * .65, y * .65); ctx.lineTo(x, y); ctx.stroke();
            // 射线末端的碎片点，命中瞬间有"迸溅"而不是单纯画线。
            ctx.save(); ctx.globalAlpha *= 1 - life;
            ctx.beginPath(); ctx.arc(x, y, 2.5 * (1 - life) + .5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
        ctx.restore();
        this.effectSprite(effect, effect.kind, life, 1);
    }
    /** 规则层特效之上叠一层 pixelfx 序列帧；图片未就绪或该 kind 无登记时静默跳过。 */
    effectSprite(effect, kind, life, weight = 1) {
        const key = pixelFxKey(kind), sheet = pixelFxSheet(key);
        if (!sheet) return;
        const image = this.pixelFx.get(key);
        if (!image) return;
        const frame = pixelFxFrame(sheet, life * sheet.durationMs);
        if (!frame) return;
        const radius = clamp(num(effect.radius, 35), 10, 260);
        const rect = pixelFxRect(sheet, frame, num(effect.x), num(effect.y), pixelFxScale(sheet, radius) * weight);
        if (!rect) return;
        const ctx = this.ctx;
        ctx.save();
        ctx.globalAlpha *= (1 - life * life) * .95;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, frame.sx, frame.sy, frame.w, frame.h, rect.dx, rect.dy, rect.dw, rect.dh);
        ctx.restore();
    }
    dispose() {
        if (this.canvas) {
            this.canvas.removeEventListener('pointerdown', this.pointerDown);
            this.canvas.removeEventListener('pointerup', this.pointerUp);
            this.canvas.removeEventListener('pointercancel', this.pointerCancel);
            this.canvas.remove();
        }
        window.removeEventListener('pointerup', this.pointerCancel);
        window.removeEventListener('blur', this.pointerCancel);
        this.enemies.dispose(); this.towerVisuals.clear(); this.pixelFx.dispose(); this.bursts = [];
        this.canvas = this.ctx = this.host = this.world = this.press = null;
        this.onFrame = this.onPointer = null;
    }
}
