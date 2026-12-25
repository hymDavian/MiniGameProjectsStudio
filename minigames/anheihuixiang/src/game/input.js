/**
 * 手动输入：键盘 + 鼠标 + 双摇杆。
 * 移动由标准 GameControls 负责；右摇杆是“瞄准并攻击”的手动输入，不做自动寻路/自动索敌。
 */

import { GameControls } from '../components/controls/GameControls.js';
import { isLoadingBlocking } from './loading.js';
import { resolveMobilePotionButtons } from './mobilePotionBindings.js';

function norm(x, y) {
    const d = Math.hypot(x, y);
    if (d < 0.0001) return { x: 0, y: 0 };
    return { x: x / d, y: y / d };
}

export class InputController {
    constructor({ root, events, store, state, renderer }) {
        this.root = root;
        this.events = events;
        this.store = store;
        this.state = state;
        this.renderer = renderer || null;
        this.world = null;
        this.canvas = null;
        this.controls = new GameControls(root, {
            actions: {
                attack: ['KeyJ', 'Space'],
                sprint: ['ShiftLeft', 'ShiftRight'],
                // 技能在按下时直投，采样只给持续引导提供 held。
                skill1: ['Digit1'],
                skill2: ['Digit2'],
                skill3: ['Digit3'],
                skill4: ['Digit4'],
            },
            sprintStick: 0.72,
            deadzone: 0.14,
        });
        this.mouseAim = { x: 1, y: 0 };
        this.mouseAimActive = false;
        this.mouseDown = false;
        this.aimStickActive = false;
        this.aimAttackPending = false;
        this.aimStickDir = { x: 1, y: 0 };
        this.aimThumb = null;
        this.aimZone = null;
        this.aimPointer = null;
        this.skillAim = {
            active: false,
            index: -1,
            dir: { x: 0, y: 0 },
            power: 0,
            directional: true,
        };
        this.skillPointer = null;
        this.skillButton = null;
        this.skillOverlay = null;
        this.skillOrigin = { x: 0, y: 0 };
        this.touchChannelIndex = -1;
        this.suppressSkillClick = { index: -1, until: 0 };
        this.disposers = [];
        this.bound = false;
        this.hotkeyDown = (e) => this.onHotkey(e);
        this.rootPointerDown = (e) => this.onSkillPointerDown(e);
        this.onSkillPointerMove = (e) => this.moveSkillPointer(e);
        this.onSkillPointerUp = (e) => this.endSkillPointer(e, true);
        this.onSkillPointerCancel = (e) => this.endSkillPointer(e, false);
        this.onWindowBlur = () => this.cancelPointers();
        this.onVisibility = () => {
            if (document.hidden) this.cancelPointers();
        };
        window.addEventListener('keydown', this.hotkeyDown, { passive: false });
        this.disposers.push(() => window.removeEventListener('keydown', this.hotkeyDown));
        this.root.addEventListener('pointerdown', this.rootPointerDown);
        this.disposers.push(() => this.root.removeEventListener('pointerdown', this.rootPointerDown));
        window.addEventListener('pointermove', this.onSkillPointerMove, { passive: false });
        window.addEventListener('pointerup', this.onSkillPointerUp);
        window.addEventListener('pointercancel', this.onSkillPointerCancel);
        window.addEventListener('lostpointercapture', this.onSkillPointerCancel);
        window.addEventListener('blur', this.onWindowBlur);
        document.addEventListener('visibilitychange', this.onVisibility);
        this.disposers.push(() => {
            window.removeEventListener('pointermove', this.onSkillPointerMove);
            window.removeEventListener('pointerup', this.onSkillPointerUp);
            window.removeEventListener('pointercancel', this.onSkillPointerCancel);
            window.removeEventListener('lostpointercapture', this.onSkillPointerCancel);
            window.removeEventListener('blur', this.onWindowBlur);
            document.removeEventListener('visibilitychange', this.onVisibility);
        });
        this.stateUnsub = this.state.subscribe((next) => {
            this.setPaused(next !== 'playing');
        });
        this.disposers.push(this.stateUnsub);
        this.setPaused(this.state.state !== 'playing');
    }

    canInput() {
        return this.controls.enabled && this.state.state === 'playing' && !this.store.get().ui.openPanel
            && !isLoadingBlocking() && !(window.innerHeight > window.innerWidth + 8);
    }

    cancelPointers() {
        this.mouseDown = false;
        this.mouseAimActive = false;
        this.aimAttackPending = false;
        this.releaseAimStick?.();
        this.cancelSkillAim();
    }

    attachCanvas(canvas) {
        this.canvas = canvas;
        if (!canvas) return;
        const onMove = (e) => {
            if (e.pointerType === 'touch' || !this.canInput()) return;
            this.updateMouseAim(e.clientX, e.clientY);
        };
        const onDown = (e) => {
            if (e.button !== 0 || !this.canInput()) return;
            if (e.pointerType === 'touch') {
                this.tapWorld(e.clientX, e.clientY);
                return;
            }
            this.updateMouseAim(e.clientX, e.clientY);
            this.mouseDown = true;
        };
        const onUp = (e) => { if (e.pointerType !== 'touch') this.mouseDown = false; };
        const onLeave = () => { this.mouseDown = false; };
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('pointerdown', onDown);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        canvas.addEventListener('pointerleave', onLeave);
        this.disposers.push(() => {
            canvas.removeEventListener('pointermove', onMove);
            canvas.removeEventListener('pointerdown', onDown);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            canvas.removeEventListener('pointerleave', onLeave);
        });
    }

    updateMouseAim(clientX, clientY) {
        if (!this.canvas) return;
        const world = this.store.get();
        const run = world.run;
        if (this.renderer && typeof this.renderer.screenToWorld === 'function' && run?.player) {
            const point = this.renderer.screenToWorld(clientX, clientY);
            if (point) {
                const dir = norm(point.x - run.player.x, point.y - run.player.y);
                if (dir.x || dir.y) {
                    this.mouseAim = dir;
                    this.mouseAimActive = true;
                    return;
                }
            }
        }
        const rect = this.canvas.getBoundingClientRect();
        const dx = clientX - rect.left - rect.width / 2;
        const dy = clientY - rect.top - rect.height / 2;
        const dir = norm(dx, dy);
        if (dir.x || dir.y) {
            this.mouseAim = dir;
            this.mouseAimActive = true;
        }
    }

    tapWorld(clientX, clientY) {
        const world = this.store.get();
        const run = world.run;
        const camp = world.area === 'camp' ? world.camp : null;
        if (!run && !camp) return;
        if (this.renderer && typeof this.renderer.screenToWorld === 'function') {
            const point = this.renderer.screenToWorld(clientX, clientY);
            if (point) {
                this.events.emit('game:tapWorld', { x: point.x, y: point.y });
                return;
            }
        }
        const rect = this.canvas.getBoundingClientRect();
        const camera = camp?.camera || run?.camera || { x: 0, y: 0 };
        const x = camera.x + (clientX - rect.left - rect.width / 2);
        const y = camera.y + (clientY - rect.top - rect.height / 2);
        this.events.emit('game:tapWorld', { x, y });
    }

    bindElements(elements) {
        if (this.bound) return;
        this.bound = true;
        const { movePad, moveZone, moveThumb, aimZone, aimThumb, potionBtns, interactBtn } = elements;
        if (movePad && moveZone) {
            this.disposers.push(this.controls.bindJoystick(movePad, moveThumb, moveZone));
        } else if (moveZone) {
            const unbind = this.controls.bindJoystick(moveZone, moveThumb);
            this.disposers.push(unbind);
        }
        if (aimZone) this.bindAimStick(aimZone, aimThumb);
        // 蓝色瞄准球本身就是攻击输入：按住/拖动时会设置 aimStickActive，主循环持续基础攻击。
        // 技能按钮由 root 上的事件委托处理：触摸按住拖拽瞄准、松开释放；
        // 鼠标点击仍走 UI 的 click 分支，避免按下即施法导致方向固定。
        if (potionBtns) {
            // 按 data-mobile-potion 语义绑定，不能依赖 DOM 顺序（回程按钮在雷达区，排在药水栏之前）。
            for (const [action, button] of resolveMobilePotionButtons(potionBtns)) {
                this.disposers.push(this.controls.bindButton(action, button));
            }
        }
        if (interactBtn) this.disposers.push(this.controls.bindButton('interact', interactBtn));
    }

    bindAimStick(zone, thumb) {
        this.aimZone = zone;
        this.aimThumb = thumb;
        const original = thumb ? thumb.style.transform : '';
        const release = () => {
            this.aimStickActive = false;
            this.aimPointer = null;
            if (thumb) thumb.style.transform = original;
        };
        this.releaseAimStick = release;
        const update = (e) => {
            const rect = zone.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const x = (e.clientX - rect.left - rect.width / 2) / (rect.width / 2);
            // 画面坐标向下为正，与 Canvas/世界坐标一致；不要再取反，否则瞄准会上下颠倒。
            const y = (e.clientY - rect.top - rect.height / 2) / (rect.height / 2);
            const dir = norm(x, y);
            if (dir.x || dir.y) {
                this.aimStickDir = dir;
                this.aimStickActive = true;
            }
            if (thumb) {
                const visual = norm(x, y);
                thumb.style.transform = `${original} translate(${visual.x * zone.clientWidth / 2}px, ${visual.y * zone.clientHeight / 2}px)`;
            }
        };
        const down = (e) => {
            if (!this.canInput() || this.aimPointer !== null) return;
            if (e.button !== undefined && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            this.aimPointer = e.pointerId;
            this.aimStickActive = true;
            this.aimAttackPending = true;
            try { zone.setPointerCapture(e.pointerId); } catch { /* ignore */ }
            update(e);
        };
        const move = (e) => {
            if (this.aimPointer !== e.pointerId) return;
            e.preventDefault();
            update(e);
        };
        const up = (e) => {
            if (this.aimPointer !== e.pointerId) return;
            if (e.type !== 'pointerup') this.aimAttackPending = false;
            release();
        };
        zone.addEventListener('pointerdown', down);
        zone.addEventListener('pointermove', move);
        zone.addEventListener('lostpointercapture', up);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        this.disposers.push(() => {
            zone.removeEventListener('pointerdown', down);
            zone.removeEventListener('pointermove', move);
            zone.removeEventListener('lostpointercapture', up);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            release();
        });
    }

    /* ------------------------------------------------------------------ */
    /* 技能拖拽瞄准（触摸）                                               */
    /* ------------------------------------------------------------------ */

    now() {
        return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    }

    centerOf(el) {
        const rect = el.getBoundingClientRect();
        const rootRect = this.root.getBoundingClientRect();
        return {
            x: rect.left - rootRect.left + rect.width / 2,
            y: rect.top - rootRect.top + rect.height / 2,
            clientX: rect.left + rect.width / 2,
            clientY: rect.top + rect.height / 2,
            buttonWidth: rect.width,
            width: rootRect.width,
            height: rootRect.height,
        };
    }

    onSkillPointerDown(e) {
        if (e.button !== undefined && e.button !== 0) return;
        // 鼠标保留原有的“瞄准后点击”路径；触摸/手写笔进入按住拖拽。
        if (e.pointerType === 'mouse') return;
        if (!this.canInput()) return;
        const btn = e.target instanceof Element ? e.target.closest('[data-skill-trigger]') : null;
        if (!btn || !this.root.contains(btn)) return;
        if (this.skillPointer !== null) return;
        const index = Number(btn.dataset.skillIndex);
        if (!Number.isFinite(index) || index < 0) return;
        e.preventDefault();
        e.stopPropagation();
        const directional = btn.dataset.skillAim !== 'false';
        this.skillPointer = e.pointerId;
        this.skillButton = btn;
        this.skillOrigin = this.centerOf(btn);
        this.skillAim = {
            active: true,
            index,
            dir: { x: 0, y: 0 },
            power: 0,
            directional,
        };
        btn.classList.add('is-dragging');
        const group = btn.closest('.de-mobile-skills');
        if (group) group.classList.add('is-aiming');
        try { btn.setPointerCapture(e.pointerId); } catch { /* window listeners still release */ }
        this.showSkillOverlay(btn, directional);
        this.updateSkillAim(e.clientX, e.clientY);
        // 引导/持续位移分支（地狱火、球状闪现）：按下即开始引导，按住保持 held，抬起结束；
        // 普通技能维持“拖拽瞄准、松开释放”。
        if (this.world?.isChannelSkillIndex?.(index) === true) {
            this.controls.state.setAction(`skill${index + 1}`, 'touch', true);
            this.touchChannelIndex = index;
            const hasDirection = this.skillAim.directional && (this.skillAim.dir.x || this.skillAim.dir.y);
            const aim = hasDirection ? { x: this.skillAim.dir.x, y: this.skillAim.dir.y } : null;
            // 抑制触摸抬起后合成的原生 click，避免引导通道被二次施法立即取消。
            this.suppressSkillClick = { index, until: this.now() + 500 };
            this.events.emit('game:cast', {
                index, aim, assist: this.skillAim.directional && !hasDirection, power: this.skillAim.power,
            });
        }
    }

    moveSkillPointer(e) {
        if (this.skillPointer !== e.pointerId) return;
        e.preventDefault();
        this.updateSkillAim(e.clientX, e.clientY);
    }

    endSkillPointer(e, cast) {
        if (this.skillPointer !== e.pointerId) return;
        // 以松手时的位置决定辅助/手动，不能复用最后一次 move 的过期方向。
        if (cast) this.updateSkillAim(e.clientX, e.clientY);
        const aimState = this.skillAim;
        const index = aimState.index;
        const wasChannel = this.touchChannelIndex === index;
        // 抬起/取消/丢指针都要释放触屏按住态，避免引导技能被卡在 held 通道里。
        this.controls.state.setAction(`skill${index + 1}`, 'touch', false);
        this.touchChannelIndex = -1;
        const hasDirection = aimState.directional && (aimState.dir.x || aimState.dir.y);
        const aim = hasDirection ? { x: aimState.dir.x, y: aimState.dir.y } : null;
        const btn = this.skillButton;
        // 先清 pointer，再释放捕获；lostpointercapture 会再次进入这里并被上面的判断挡掉。
        this.skillPointer = null;
        this.skillAim = { active: false, index: -1, dir: { x: 0, y: 0 }, power: 0, directional: true };
        this.skillButton = null;
        if (btn) {
            btn.classList.remove('is-dragging');
            const group = btn.closest('.de-mobile-skills');
            if (group) group.classList.remove('is-aiming');
            try {
                if (btn.hasPointerCapture?.(e.pointerId)) btn.releasePointerCapture(e.pointerId);
            } catch { /* already released */ }
        }
        this.hideSkillOverlay();
        this.suppressSkillClick = { index, until: this.now() + 500 };
        if (!cast || !this.canInput()) return;
        // 引导分支按下时已施法一次；抬起仅结束按住，不再重复触发。
        if (wasChannel) return;
        this.events.emit('game:cast', {
            index, aim, assist: aimState.directional && !hasDirection, power: aimState.power,
        });
    }

    updateSkillAim(clientX, clientY) {
        if (!this.skillAim.active) return;
        // 手势全部使用 client 坐标；圆盘布局仍使用 root 相对坐标。
        const dx = clientX - this.skillOrigin.clientX;
        const dy = clientY - this.skillOrigin.clientY;
        const distance = Math.hypot(dx, dy);
        // 包含整个按钮和少量手指抖动，轻触边缘也不会被误认为主动选方向。
        const dead = Math.max(28, Math.min(40, this.skillOrigin.buttonWidth * 0.65));
        const manual = this.skillAim.directional && distance > dead;
        // 与 Canvas 世界坐标一致：屏幕向下 = 世界 y 正方向。
        const dir = manual ? { x: dx / distance, y: dy / distance } : { x: 0, y: 0 };
        const power = manual ? Math.min(1, distance / (dead + 64)) : 0;
        this.skillAim.dir = dir;
        this.skillAim.power = power;
        const overlay = this.skillOverlay;
        if (!overlay || !this.skillAim.directional) return;
        overlay.classList.toggle('is-aiming', manual);
        const label = overlay.querySelector('.de-skill-drag__label');
        if (label) label.textContent = manual ? '手动瞄准 · 松开释放' : '辅助施法 · 松开锁定最近敌人';
        const visual = Math.min(54, distance);
        const vx = distance > 0.001 ? (dx / distance) * visual : 0;
        const vy = distance > 0.001 ? (dy / distance) * visual : 0;
        overlay.style.setProperty('--aim-x', `${vx}px`);
        overlay.style.setProperty('--aim-y', `${vy}px`);
        overlay.style.setProperty('--aim-angle', `${(Math.atan2(dy, dx) * 180) / Math.PI + 90}deg`);
        overlay.style.setProperty('--aim-power', String(power));
    }

    showSkillOverlay(btn, directional) {
        const overlay = this.root.querySelector('#de-skill-drag');
        this.skillOverlay = overlay || null;
        if (!overlay) return;
        if (!directional) {
            overlay.classList.remove('is-visible', 'is-aiming');
            return;
        }
        const center = this.centerOf(btn);
        const width = center.width || this.root.clientWidth || 0;
        const height = center.height || this.root.clientHeight || 0;
        let x = center.x;
        // 底部技能栏的按钮接近屏幕底边，把圆盘抬到按钮上方，避免被裁切。
        let y = center.y > height - 92 ? center.y - 96 : center.y;
        x = Math.max(82, Math.min(width - 82, x));
        y = Math.max(82, Math.min(height - 82, y));
        overlay.style.left = `${x}px`;
        overlay.style.top = `${y}px`;
        overlay.style.setProperty('--aim-x', '0px');
        overlay.style.setProperty('--aim-y', '0px');
        overlay.style.setProperty('--aim-angle', '0deg');
        overlay.style.setProperty('--aim-power', '0');
        overlay.classList.add('is-visible');
        overlay.classList.remove('is-aiming');
        const label = overlay.querySelector('.de-skill-drag__label');
        if (label) label.textContent = `${btn.dataset.skillName || '技能'} · 拖拽瞄准，松开释放`;
    }

    hideSkillOverlay() {
        const overlay = this.skillOverlay || this.root.querySelector('#de-skill-drag');
        if (overlay) {
            overlay.classList.remove('is-visible', 'is-aiming');
            overlay.style.setProperty('--aim-x', '0px');
            overlay.style.setProperty('--aim-y', '0px');
        }
        if (this.skillButton) this.skillButton.classList.remove('is-dragging');
        this.skillOverlay = null;
    }

    cancelSkillAim() {
        if (this.skillPointer === null && !this.skillAim.active) {
            this.hideSkillOverlay();
            return;
        }
        const btn = this.skillButton;
        this.suppressSkillClick = { index: this.skillAim.index, until: this.now() + 500 };
        const releaseIndex = this.touchChannelIndex;
        if (releaseIndex >= 0) this.controls.state.setAction(`skill${releaseIndex + 1}`, 'touch', false);
        this.touchChannelIndex = -1;
        this.skillPointer = null;
        this.skillButton = null;
        this.skillAim = { active: false, index: -1, dir: { x: 0, y: 0 }, power: 0, directional: true };
        if (btn) {
            btn.classList.remove('is-dragging');
            const group = btn.closest('.de-mobile-skills');
            if (group) group.classList.remove('is-aiming');
        }
        this.hideSkillOverlay();
    }

    consumeSkillClickSuppression(index) {
        const now = this.now();
        const s = this.suppressSkillClick;
        if (now <= s.until && s.index === index) {
            this.suppressSkillClick = { index: -1, until: 0 };
            return true;
        }
        if (now > s.until) this.suppressSkillClick = { index: -1, until: 0 };
        return false;
    }

    getAimForCast() {
        if (this.aimStickActive) return { x: this.aimStickDir.x, y: this.aimStickDir.y };
        if (this.mouseAimActive) return { x: this.mouseAim.x, y: this.mouseAim.y };
        return null;
    }

    getSkillAim() {
        return {
            active: this.skillAim.active,
            index: this.skillAim.index,
            dir: { x: this.skillAim.dir.x, y: this.skillAim.dir.y },
            power: this.skillAim.power,
            directional: this.skillAim.directional,
        };
    }

    onHotkey(e) {
        if (e.isComposing) return;
        const target = e.target;
        if (target instanceof Element && target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return;
        const code = e.code;
        const skillCodes = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
        const directKeys = [...skillCodes, 'KeyF', 'KeyZ', 'KeyX', 'KeyT'];
        if (directKeys.includes(code)) {
            // 1-4/F/Z/X/T 只直投一次。暂停期间不排队，恢复后不补放。
            e.preventDefault();
            if (e.repeat || !this.canInput()) return;
            if (skillCodes.includes(code)) {
                const index = skillCodes.indexOf(code);
                if (this.world?.requestDirectCast) this.world.requestDirectCast(index);
                else this.events.emit('game:cast', { index });
                return;
            }
            if (code === 'KeyF') {
                if (this.world?.requestDirectInteract) this.world.requestDirectInteract('keyboard');
                else this.events.emit('game:interact');
                return;
            }
            if (code === 'KeyZ' || code === 'KeyX') {
                this.events.emit('game:usePotion', { kind: code === 'KeyZ' ? 'hp' : 'mp' });
                return;
            }
            if (code === 'KeyT') this.events.emit('game:useTownScroll');
            return;
        }
        if (isLoadingBlocking()) return;
        const map = {
            KeyI: 'inventory',
            KeyC: 'character',
            KeyB: 'camp',
            KeyH: 'help',
            KeyO: 'quest',
        };
        if (code === 'Escape') {
            e.preventDefault();
            const w = this.store.get();
            if (w.ui.blessingDraft) this.events.emit('game:blessingClose');
            else if (w.ui.blessingPanel) this.events.emit('game:closeBlessingPanel');
            else if (w.ui.openPanel) this.events.emit('game:closePanel');
            return;
        }
        if (code === 'KeyV') {
            e.preventDefault();
            this.events.emit('game:openBlessingPanel');
            return;
        }
        const panel = map[code];
        if (!panel) return;
        e.preventDefault();
        const current = this.store.get().ui.openPanel;
        if (current === panel) this.events.emit('game:closePanel');
        else this.events.emit('game:openPanel', { panel });
    }

    moveStickSprint(move) {
        if (!move) return false;
        const threshold = Number(this.controls.sprintStick ?? 0.72);
        return Math.hypot(move.x, move.y) >= threshold;
    }

    sample() {
        const frame = this.controls.sample();
        const actions = frame.actions || {};
        let aim = this.aimStickDir;
        let aimActive = this.aimStickActive;
        if (!aimActive && this.mouseAimActive) {
            aim = this.mouseAim;
            aimActive = true;
        }
        if (!aimActive) aim = this.aimStickDir;
        // 蓝色球短点也能保证一次攻击：按下时记一个待处理攻击，下一次采样消费。
        const aimHeld = this.aimStickActive || this.aimAttackPending;
        const attackHeld = this.mouseDown || aimHeld || !!actions.attack?.held;
        this.aimAttackPending = false;
        const result = {
            move: { x: frame.move.x, y: -frame.move.y },
            aim: { x: aim.x, y: aim.y },
            aimActive,
            attackHeld,
            skillAiming: this.skillAim.active,
            attackPressed: (actions.attack?.pressed || 0) > 0,
            skillHeld: [
                !!actions.skill1?.held,
                !!actions.skill2?.held,
                !!actions.skill3?.held,
                !!actions.skill4?.held,
            ],
            potions: [actions.potion1?.pressed || 0, actions.potion2?.pressed || 0],
            sprintHeld: !!actions.sprint?.held || this.moveStickSprint(frame.move),
            townScroll: actions.townScroll?.pressed || 0,
            interact: actions.interact?.pressed ? 1 : 0,
            skillAim: this.skillAim.active && this.skillAim.directional
                ? {
                    index: this.skillAim.index,
                    dir: { x: this.skillAim.dir.x, y: this.skillAim.dir.y },
                    power: this.skillAim.power,
                    directional: true,
                    assisted: !(this.skillAim.dir.x || this.skillAim.dir.y),
                }
                : null,
        };
        return result;
    }

    setPaused(paused) {
        paused = paused || isLoadingBlocking() || window.innerHeight > window.innerWidth + 8;
        this.controls.setPaused(paused);
        if (paused) this.cancelPointers();
    }

    destroy() {
        this.cancelSkillAim();
        this.controls.destroy();
        for (const dispose of this.disposers.splice(0)) {
            try { dispose(); } catch { /* ignore */ }
        }
    }
}
