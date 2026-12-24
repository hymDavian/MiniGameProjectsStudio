const ZERO = Object.freeze({ x: 0, y: 0 });
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
/** Logical axes: right +X, up +Y. Circular deadzone continuously remaps magnitude. */
export function radialMove(x, y, deadzone = 0) {
    if (![x, y, deadzone].every(Number.isFinite) || deadzone < 0 || deadzone >= 1)
        throw new RangeError('Invalid movement/deadzone');
    const length = Math.hypot(x, y);
    if (length <= deadzone)
        return ZERO;
    const magnitude = (Math.min(1, length) - deadzone) / (1 - deadzone);
    return Object.freeze({ x: x / length * magnitude, y: y / length * magnitude });
}
/** Deterministic state; browser bindings below only feed this single owner. */
export class InputState {
    constructor(edgeLimit = 64) {
        Object.defineProperty(this, "edgeLimit", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: edgeLimit
        });
        Object.defineProperty(this, "sources", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new Map()
        });
        Object.defineProperty(this, "moves", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new Map()
        });
        Object.defineProperty(this, "edges", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: []
        });
        // 技能按钮的拖动瞄准：原始屏幕位移（dx 向右、dy 向下），按下到抬起期间保留；sample 后清掉已结束项。
        Object.defineProperty(this, "aims", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new Map()
        });
        Object.defineProperty(this, "order", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "dropped", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        if (!Number.isInteger(edgeLimit) || edgeLimit < 1 || edgeLimit > 1024)
            throw new RangeError('Invalid edge limit');
    }
    setAction(action, source, down, options = {}) {
        let held = this.sources.get(action);
        if (!held) {
            held = new Set();
            this.sources.set(action, held);
        }
        const before = held.size > 0;
        if (down)
            held.add(source);
        else
            held.delete(source);
        const after = held.size > 0;
        if (before === after)
            return;
        if (this.edges.length === this.edgeLimit) {
            this.dropped++;
            return;
        }
        // pointercancel/失焦/取消手势产生 cancelled 而不是 released：技能预览只清理、绝不施放。
        this.edges.push({ action, down: after, cancel: !down && Boolean(options && options.cancel) });
    }
    setAim(action, source, data = {}) {
        this.aims.set(action, {
            source,
            x: Number(data.x) || 0,
            y: Number(data.y) || 0,
            originX: Number(data.originX) || 0,
            originY: Number(data.originY) || 0,
            dx: Number(data.dx) || 0,
            dy: Number(data.dy) || 0,
            released: false,
            cancelled: false,
        });
    }
    releaseAim(action, source, options = {}) {
        const aim = this.aims.get(action);
        if (!aim || aim.source !== source)
            return;
        aim.released = true;
        aim.cancelled = Boolean(options && options.cancel);
    }
    setMove(source, x, y, deadzone = 0) {
        const move = radialMove(x, y, deadzone);
        const old = this.moves.get(source);
        if (old && old.move.x === move.x && old.move.y === move.y)
            return;
        if (move.x || move.y)
            this.moves.set(source, { move, order: ++this.order });
        else
            this.moves.delete(source);
    }
    /** Call ONCE before simulation; share the returned frame with all systems. */
    sample() {
        const actions = Object.create(null);
        for (const [action, sources] of this.sources)
            actions[action] = { held: sources.size > 0, pressed: 0, released: 0, cancelled: 0 };
        for (const edge of this.edges) {
            if (!actions[edge.action])
                actions[edge.action] = { held: false, pressed: 0, released: 0, cancelled: 0 };
            if (edge.down)
                actions[edge.action].pressed++;
            else if (edge.cancel)
                actions[edge.action].cancelled++;
            else
                actions[edge.action].released++;
        }
        for (const action of Object.values(actions))
            Object.freeze(action);
        const aims = Object.create(null);
        for (const [action, aim] of this.aims) {
            aims[action] = Object.freeze({
                dx: aim.dx, dy: aim.dy, x: aim.x, y: aim.y,
                originX: aim.originX, originY: aim.originY,
                released: aim.released, cancelled: aim.cancelled,
            });
            if (aim.released || aim.cancelled)
                this.aims.delete(action);
        }
        let latest = { move: ZERO, order: -1 };
        for (const value of this.moves.values())
            if (value.order > latest.order)
                latest = value;
        const frame = Object.freeze({ move: latest.move, actions: Object.freeze(actions), aims: Object.freeze(aims), droppedEdges: this.dropped });
        this.edges = [];
        this.dropped = 0;
        return frame;
    }
    /** Pause/cancel clears pending edges too: never replay an old jump on resume. */
    reset() { this.sources.clear(); this.moves.clear(); this.aims.clear(); this.edges = []; this.dropped = 0; }
}
const DIRECTIONS = {
    ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: 1 }, KeyW: { x: 0, y: 1 },
    ArrowDown: { x: 0, y: -1 }, KeyS: { x: 0, y: -1 },
};
const editable = (target) => target instanceof Element &&
    Boolean(target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'));
// 只打字控件挡移动键；下拉框（战役面板的指挥目标）只抢方向键，不该建英雄的 WASD。
const typing = (target) => target instanceof Element &&
    Boolean(target.closest('input:not([type="range"]),textarea,[contenteditable]:not([contenteditable="false"])'));
const inSelect = (target) => target instanceof Element && Boolean(target.closest('select'));
const inRange = (target) => target instanceof Element && Boolean(target.closest('input[type="range"]'));
export class GameControls {
    constructor(root, options = {}) {
        Object.defineProperty(this, "root", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: root
        });
        Object.defineProperty(this, "state", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new InputState()
        });
        Object.defineProperty(this, "keys", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new Set()
        });
        Object.defineProperty(this, "bindings", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: new Set()
        });
        Object.defineProperty(this, "disposers", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: []
        });
        Object.defineProperty(this, "actions", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "paused", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: false
        });
        Object.defineProperty(this, "hostPaused", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: false
        });
        Object.defineProperty(this, "destroyed", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: false
        });
        Object.defineProperty(this, "nextBinding", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "deadzone", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this.deadzone = options.deadzone ?? 0.12;
        radialMove(0, 0, this.deadzone);
        this.actions = options.actions ?? { jump: ['Space'], action: ['KeyJ'] };
        const win = root.ownerDocument.defaultView;
        const doc = root.ownerDocument;
        const oldTabIndex = root.getAttribute('tabindex');
        if (oldTabIndex === null)
            root.tabIndex = 0;
        this.disposers.push(() => { if (oldTabIndex === null)
            root.removeAttribute('tabindex'); });
        const listen = (target, type, fn) => {
            target.addEventListener(type, fn);
            this.disposers.push(() => target.removeEventListener(type, fn));
        };
        listen(win, 'keydown', ((e) => {
            if (!this.enabled || e.isComposing || typing(e.target) || typing(doc.activeElement))
                return;
            const active = doc.activeElement;
            // 下拉框用方向键选项，方向键不抢；其余按键照常生效，避免选完目标后英雄走不动。
            if ((inSelect(e.target) || inSelect(active) || inRange(e.target) || inRange(active)) && e.code.indexOf('Arrow') === 0)
                return;
            if (active && active !== doc.body && active !== root && !root.contains(active) && !inSelect(active) && !inRange(active))
                return;
            if (!DIRECTIONS[e.code] && !Object.values(this.actions).some(codes => codes.includes(e.code)))
                return;
            e.preventDefault();
            if (this.keys.has(e.code) || e.repeat)
                return;
            this.keys.add(e.code);
            this.updateKeyboard();
        }));
        listen(win, 'keyup', ((e) => {
            if (this.keys.delete(e.code))
                this.updateKeyboard();
        }));
        listen(root, 'pointerdown', ((e) => {
            if (this.enabled && !editable(e.target))
                root.focus({ preventScroll: true });
        }));
        listen(win, 'blur', () => this.reset());
        listen(doc, 'visibilitychange', () => { if (doc.hidden)
            this.reset(); });
        listen(doc, 'focusin', ((e) => {
            if (editable(e.target) || (e.target instanceof Node && !root.contains(e.target)))
                this.reset();
        }));
        // 长按/长按菜单：阻止系统文本选择与上下文菜单；一旦被系统手势打断就复位，避免摇杆卡在某个方向。
        const blockContextMenu = (e) => {
            if (e.target instanceof Node && root.contains(e.target)) {
                e.preventDefault();
                this.reset();
            }
        };
        listen(win, 'contextmenu', blockContextMenu);
        listen(doc, 'selectstart', (e) => {
            if (e.target instanceof Node && root.contains(e.target))
                e.preventDefault();
        });
        listen(win, 'message', ((e) => {
            if (e.source !== win.parent || !e.data || e.data.type !== 'pm-preview-runtime-lifecycle' || e.data.version !== 1)
                return;
            if (e.data.action === 'pause') {
                this.hostPaused = true;
                this.reset();
            }
            else if (e.data.action === 'resume') {
                this.hostPaused = false;
                this.reset();
            }
        }));
    }
    get enabled() {
        return !this.destroyed && !this.paused && !this.hostPaused && !this.root.ownerDocument.hidden;
    }
    updateKeyboard() {
        // Synonyms don't double the axis; opposite keys cancel.
        const axis = (a, b) => Number(this.keys.has(a) || this.keys.has(b));
        this.state.setMove('keyboard', axis('ArrowRight', 'KeyD') - axis('ArrowLeft', 'KeyA'), axis('ArrowUp', 'KeyW') - axis('ArrowDown', 'KeyS'));
        for (const [action, codes] of Object.entries(this.actions))
            this.state.setAction(action, 'keyboard', codes.some(code => this.keys.has(code)));
    }
    sample() { return this.state.sample(); }
    setPaused(paused) {
        // Hosts may synchronize pause state every frame; only transitions clear input.
        if (this.paused === paused)
            return;
        this.paused = paused;
        this.reset();
    }
    reset() {
        this.keys.clear();
        this.state.reset();
        for (const binding of this.bindings)
            binding.reset();
        this.state.reset();
    }
    destroy() {
        if (this.destroyed)
            return;
        this.destroyed = true;
        this.reset();
        for (const binding of [...this.bindings])
            binding.destroy();
        for (const dispose of this.disposers.splice(0))
            dispose();
    }
    /** Fixed circular zone; accepts CSS scaling, not rotated/skewed controls. */
    bindJoystick(zone, thumb) {
        const source = `stick-${++this.nextBinding}`;
        const originalTransform = thumb?.style.transform ?? '';
        const release = () => {
            this.state.setMove(source, 0, 0);
            if (thumb)
                thumb.style.transform = originalTransform;
        };
        return this.bindContact(zone, point => {
            const rect = zone.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) {
                release();
                return;
            }
            const x = (point.x - rect.left - rect.width / 2) / (rect.width / 2);
            const y = -(point.y - rect.top - rect.height / 2) / (rect.height / 2);
            this.state.setMove(source, x, y, this.deadzone);
            if (thumb) {
                const visual = radialMove(x, y);
                thumb.style.transform = `${originalTransform} translate(${visual.x * zone.clientWidth / 2}px, ${-visual.y * zone.clientHeight / 2}px)`;
            }
        }, release);
    }
    /** 触摸分区摇杆：左下任意位置按下即圆心，拖动方向与距离换算移动向量，不再固定圆盘底座。 */
    bindMoveZone(zone, thumb) {
        const source = `move-zone-${++this.nextBinding}`;
        let origin = null;
        const hideThumb = () => {
            if (thumb) {
                thumb.style.display = 'none';
                thumb.style.left = '0px';
                thumb.style.top = '0px';
            }
            zone.classList.remove('is-touching');
        };
        const release = () => {
            origin = null;
            this.state.setMove(source, 0, 0);
            hideThumb();
        };
        return this.bindContact(zone, point => {
            const rect = zone.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) { release(); return; }
            if (!origin) {
                origin = { x: point.x, y: point.y };
                zone.classList.add('is-touching');
                if (thumb) {
                    thumb.style.display = 'block';
                    thumb.style.left = Math.round(point.x - rect.left) + 'px';
                    thumb.style.top = Math.round(point.y - rect.top) + 'px';
                }
            }
            const maxRadius = Math.max(42, Math.min(78, Math.min(rect.width, rect.height) * 0.3));
            const dx = point.x - origin.x, dy = point.y - origin.y;
            const length = Math.hypot(dx, dy);
            const clamped = length > maxRadius ? maxRadius / length : 1;
            this.state.setMove(source, dx / maxRadius, -dy / maxRadius, this.deadzone);
            if (thumb) {
                const visual = radialMove(dx / maxRadius, -dy / maxRadius);
                thumb.style.left = Math.round(origin.x - rect.left + visual.x * maxRadius) + 'px';
                thumb.style.top = Math.round(origin.y - rect.top - visual.y * maxRadius) + 'px';
            }
        }, release);
    }
    /**
     * 普通按钮按下即置 action；options.aim=true 时额外记录按下→拖动的屏幕位移，供技能按下预览、
     * 拖动调整、抬起释放（GameControls 只负责采集，不判定该不该施放）。取消手势走 cancelled 边沿。
     */
    bindButton(action, button, options = {}) {
        const source = `button-${++this.nextBinding}`;
        const original = button.getAttribute('data-pressed');
        const aimEnabled = Boolean(options && options.aim);
        let origin = null;
        return this.bindContact(button, (point) => {
            if (aimEnabled) {
                if (!origin)
                    origin = { x: point.x, y: point.y };
                this.state.setAim(action, source, {
                    x: point.x, y: point.y, originX: origin.x, originY: origin.y,
                    dx: point.x - origin.x, dy: point.y - origin.y,
                });
            }
            this.state.setAction(action, source, true);
            button.setAttribute('data-pressed', 'true');
        }, (reason = 'up') => {
            const cancelled = reason !== 'up';
            if (aimEnabled) {
                origin = null;
                this.state.releaseAim(action, source, { cancel: cancelled });
            }
            // 正常抬起产生 released（heroCombat 在抬起时施放）；取消只清预览、不施放。
            this.state.setAction(action, source, false, { cancel: cancelled });
            if (original === null)
                button.removeAttribute('data-pressed');
            else
                button.setAttribute('data-pressed', original);
        });
    }
    /** Bind a separate look surface (usually the canvas), never the joystick/button overlay.
     * Deltas are fractions of the visible surface, independent of CSS scaling and DPR.
     * Uses the same contact ownership, cancellation, pause and legacy fallback as other controls.
     */
    bindLook(zone, onDelta) {
        let previous;
        return this.bindContact(zone, point => {
            const rect = zone.getBoundingClientRect();
            if (previous && rect.width > 0 && rect.height > 0)
                onDelta((point.x - previous.x) / rect.width, (point.y - previous.y) / rect.height);
            previous = point;
        }, () => { previous = undefined; });
    }
    bindContact(zone, move, release) {
        if (this.destroyed || !this.root.contains(zone))
            throw new Error('Control must belong to live game root');
        const win = zone.ownerDocument.defaultView;
        const listeners = [];
        const touchAction = zone.style.touchAction;
        zone.style.touchAction = 'none';
        let active = null;
        let lastTouch = -Infinity;
        const listen = (target, type, fn, passive = false) => {
            target.addEventListener(type, fn, { passive });
            listeners.push(() => target.removeEventListener(type, fn));
        };
        // reason: 'up' 正常抬起；'cancel' pointercancel/失焦/取消手势（技能不施放）。
        const reset = (reason = 'cancel') => {
            const id = active;
            active = null;
            release(reason);
            if (id !== null)
                try {
                    if (zone.hasPointerCapture?.(id))
                        zone.releasePointerCapture(id);
                }
                catch { /* already cancelled */ }
        };
        const start = (point, event) => {
            if (!this.enabled || active !== null || editable(event.target))
                return;
            active = point.id;
            event.preventDefault();
            event.stopPropagation();
            this.root.focus({ preventScroll: true });
            move(point);
        };
        if ('PointerEvent' in win) {
            listen(zone, 'pointerdown', ((e) => {
                if (e.button !== 0)
                    return;
                start({ id: e.pointerId, x: e.clientX, y: e.clientY }, e);
                if (active === e.pointerId)
                    try {
                        zone.setPointerCapture(e.pointerId);
                    }
                    catch { /* window listeners still release */ }
            }));
            listen(win, 'pointermove', ((e) => {
                if (active === e.pointerId) {
                    e.preventDefault();
                    move({ id: e.pointerId, x: e.clientX, y: e.clientY });
                }
            }));
            for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
                listen(name === 'lostpointercapture' ? zone : win, name, ((e) => {
                    if (active === e.pointerId)
                        reset(name === 'pointerup' ? 'up' : 'cancel');
                }));
            listen(win, 'pointerout', ((e) => {
                if (active !== e.pointerId || e.relatedTarget !== null)
                    return;
                let captured = false;
                try {
                    captured = zone.hasPointerCapture?.(e.pointerId) === true;
                }
                catch { /* unsupported */ }
                if (!captured)
                    reset('cancel');
            }));
        }
        else {
            // One path per browser; touch compatibility mouse events never double-fire.
            listen(zone, 'touchstart', ((e) => {
                lastTouch = Date.now();
                for (const t of Array.from(e.changedTouches)) {
                    if (active !== null)
                        break;
                    start({ id: t.identifier, x: t.clientX, y: t.clientY }, e);
                }
            }));
            listen(win, 'touchmove', ((e) => {
                for (const t of Array.from(e.changedTouches))
                    if (active === t.identifier) {
                        e.preventDefault();
                        move({ id: t.identifier, x: t.clientX, y: t.clientY });
                    }
            }));
            for (const name of ['touchend', 'touchcancel'])
                listen(win, name, ((e) => {
                    lastTouch = Date.now();
                    if (Array.from(e.changedTouches).some(t => t.identifier === active))
                        reset(name === 'touchend' ? 'up' : 'cancel');
                }));
            listen(zone, 'mousedown', ((e) => {
                if (e.button === 0 && Date.now() - lastTouch > 800)
                    start({ id: -1, x: e.clientX, y: e.clientY }, e);
            }));
            listen(win, 'mousemove', ((e) => {
                if (active === -1)
                    move({ id: -1, x: e.clientX, y: e.clientY });
            }));
            listen(win, 'mouseup', () => { if (active === -1)
                reset('up'); });
            listen(win, 'mouseout', ((e) => {
                if (active === -1 && e.relatedTarget === null)
                    reset('cancel');
            }));
        }
        const binding = { reset, destroy: () => {
                if (!this.bindings.delete(binding))
                    return;
                reset();
                for (const dispose of listeners)
                    dispose();
                zone.style.touchAction = touchAction;
            } };
        this.bindings.add(binding);
        return binding.destroy;
    }
}
/** Immediate top-down velocity. Feed the existing collision/physics owner. */
export function topDownVelocity(move, speed, yAxis) {
    if (!Number.isFinite(speed) || speed < 0)
        throw new RangeError('Invalid speed');
    const axis = radialMove(move.x, move.y);
    return { x: axis.x * speed, y: axis.y * speed * (yAxis === 'down' ? -1 : 1) };
}
/** Jump eligibility only; actual grounded/velocity/collision remain game-owned. */
export class PlatformerJump {
    constructor(bufferMs = 100, coyoteMs = 80) {
        Object.defineProperty(this, "bufferMs", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: bufferMs
        });
        Object.defineProperty(this, "coyoteMs", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: coyoteMs
        });
        Object.defineProperty(this, "time", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "lastGrounded", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: -Infinity
        });
        Object.defineProperty(this, "pending", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: -Infinity
        });
        Object.defineProperty(this, "consumed", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: false
        });
        Object.defineProperty(this, "wasGrounded", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: false
        });
        if (![bufferMs, coyoteMs].every(v => Number.isFinite(v) && v >= 0 && v <= 500))
            throw new RangeError('Invalid jump windows');
    }
    step(deltaSeconds, grounded, pressed) {
        if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0)
            throw new RangeError('Invalid delta');
        this.time += deltaSeconds * 1000;
        if (grounded && !this.wasGrounded)
            this.consumed = false;
        if (grounded)
            this.lastGrounded = this.time;
        this.wasGrounded = grounded;
        if (pressed > 0)
            this.pending = this.time;
        if (!this.consumed && this.time - this.pending <= this.bufferMs &&
            (grounded || this.time - this.lastGrounded <= this.coyoteMs)) {
            this.consumed = true;
            this.pending = -Infinity;
            return true;
        }
        return false;
    }
    reset() {
        this.time = 0;
        this.lastGrounded = this.pending = -Infinity;
        this.consumed = this.wasGrounded = false;
    }
}
