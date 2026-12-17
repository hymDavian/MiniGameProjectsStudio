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
    setAction(action, source, down) {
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
        this.edges.push({ action, down: after });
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
            actions[action] = { held: sources.size > 0, pressed: 0, released: 0 };
        for (const edge of this.edges)
            actions[edge.action][edge.down ? 'pressed' : 'released']++;
        for (const action of Object.values(actions))
            Object.freeze(action);
        let latest = { move: ZERO, order: -1 };
        for (const value of this.moves.values())
            if (value.order > latest.order)
                latest = value;
        const frame = Object.freeze({ move: latest.move, actions: Object.freeze(actions), droppedEdges: this.dropped });
        this.edges = [];
        this.dropped = 0;
        return frame;
    }
    /** Pause/cancel clears pending edges too: never replay an old jump on resume. */
    reset() { this.sources.clear(); this.moves.clear(); this.edges = []; this.dropped = 0; }
}
const DIRECTIONS = {
    ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: 1 }, KeyW: { x: 0, y: 1 },
    ArrowDown: { x: 0, y: -1 }, KeyS: { x: 0, y: -1 },
};
const editable = (target) => target instanceof Element &&
    Boolean(target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'));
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
        this.sprintStick = options.sprintStick ?? 0.72;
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
            if (!this.enabled || e.isComposing || editable(e.target))
                return;
            const active = doc.activeElement;
            if (active && active !== doc.body && active !== root && !root.contains(active))
                return;
            if (!DIRECTIONS[e.code] && !Object.values(this.actions).some(codes => Array.isArray(codes) && codes.includes(e.code)))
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
            this.state.setAction(action, 'keyboard', Array.isArray(codes) && codes.some(code => this.keys.has(code)));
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
    /** Fixed circular zone; accepts CSS scaling, not rotated/skewed controls.
     * Passing a separate visualZone makes the stick spawn at the first touch point,
     * while the larger zone remains the touch surface.
     */
    bindJoystick(zone, thumb, visualZone = null) {
        const source = `stick-${++this.nextBinding}`;
        const visual = visualZone || zone;
        const dynamic = !!visualZone && visualZone !== zone;
        const originalTransform = thumb?.style.transform ?? '';
        const originalZoneTransform = visualZone?.style.transform ?? '';
        let origin = null;
        const release = () => {
            this.state.setMove(source, 0, 0);
            if (thumb)
                thumb.style.transform = originalTransform;
            if (visualZone)
                visualZone.style.transform = originalZoneTransform;
            origin = null;
        };
        return this.bindContact(zone, point => {
            const rect = zone.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) {
                release();
                return;
            }
            if (dynamic && !origin) {
                origin = { x: point.x, y: point.y };
                const visualRect = visual.getBoundingClientRect();
                const half = visualRect.width / 2;
                const cx = visualRect.left + half;
                const cy = visualRect.top + half;
                const win = zone.ownerDocument.defaultView;
                const vw = win?.innerWidth || 0;
                const vh = win?.innerHeight || 0;
                const nx = Math.max(half + 6, Math.min(vw - half - 6, point.x));
                const ny = Math.max(half + 6, Math.min(vh - half - 6, point.y));
                visualZone.style.transform = `${originalZoneTransform} translate(${nx - cx}px, ${ny - cy}px)`;
            }
            const centerX = dynamic && origin ? origin.x : rect.left + rect.width / 2;
            const centerY = dynamic && origin ? origin.y : rect.top + rect.height / 2;
            const radiusX = dynamic ? Math.max(1, visual.clientWidth / 2) : rect.width / 2;
            const radiusY = dynamic ? Math.max(1, visual.clientHeight / 2) : rect.height / 2;
            const x = (point.x - centerX) / radiusX;
            const y = -(point.y - centerY) / radiusY;
            this.state.setMove(source, x, y, this.deadzone);
            if (thumb) {
                const visualMove = radialMove(x, y);
                thumb.style.transform = `${originalTransform} translate(${visualMove.x * radiusX}px, ${-visualMove.y * radiusY}px)`;
            }
        }, release);
    }
    bindButton(action, button) {
        const source = `button-${++this.nextBinding}`;
        const original = button.getAttribute('data-pressed');
        return this.bindContact(button, () => {
            this.state.setAction(action, source, true);
            button.setAttribute('data-pressed', 'true');
        }, () => {
            // Actions fire on press; cancellation stops held, without undoing that press.
            this.state.setAction(action, source, false);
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
        const reset = () => {
            const id = active;
            active = null;
            release();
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
                        reset();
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
                    reset();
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
                        reset();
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
                reset(); });
            listen(win, 'mouseout', ((e) => {
                if (active === -1 && e.relatedTarget === null)
                    reset();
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
