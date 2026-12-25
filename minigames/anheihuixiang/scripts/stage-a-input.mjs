// 假 DOM 回归：键盘只直投一次，暂停/面板/竖屏/加载/后台不补放，触屏药水仍走采样。
import assert from 'node:assert/strict';

class FakeNode {
    constructor() { this.listeners = new Map(); }
    addEventListener(type, fn) {
        const list = this.listeners.get(type) || [];
        list.push(fn);
        this.listeners.set(type, list);
    }
    removeEventListener(type, fn) {
        this.listeners.set(type, (this.listeners.get(type) || []).filter((item) => item !== fn));
    }
    dispatch(event) {
        for (const fn of [...(this.listeners.get(event.type) || [])]) fn(event);
    }
    contains(node) { return node === this || node?.root === this; }
}

class FakeElement extends FakeNode {
    constructor(doc) {
        super();
        this.ownerDocument = doc;
        this.attrs = {};
        this.style = {};
        this.dataset = {};
        this.root = null;
    }
    getAttribute(name) { return this.attrs[name] ?? null; }
    setAttribute(name, value) { this.attrs[name] = String(value); }
    removeAttribute(name) { delete this.attrs[name]; }
    closest() { return null; }
    querySelector() { return null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 200, height: 100 }; }
    focus() {}
    setPointerCapture() {}
    hasPointerCapture() { return false; }
    releasePointerCapture() {}
}

const doc = new FakeNode();
doc.hidden = false;
doc.body = new FakeElement(doc);
doc.activeElement = doc.body;
doc.defaultView = null;

const win = new FakeNode();
win.innerWidth = 844;
win.innerHeight = 390;
win.PointerEvent = function PointerEvent() {};
doc.defaultView = win;

globalThis.Node = FakeNode;
globalThis.Element = FakeElement;
globalThis.window = win;
globalThis.document = doc;
globalThis.performance = { now: () => Date.now() };

const { InputController } = await import('../src/game/input.js');

const root = new FakeElement(doc);
root.root = root;
const events = [];
const ui = { openPanel: null };
const state = {
    state: 'playing',
    listeners: [],
    subscribe(fn) { this.listeners.push(fn); return () => {}; },
    set(next) {
        this.state = next;
        for (const fn of this.listeners) fn(next);
    },
};
const input = new InputController({
    root,
    events: { emit(name, payload) { events.push({ name, payload }); } },
    store: { get: () => ({ ui, run: null }) },
    state,
});

function key(code, extra = {}) {
    const event = {
        type: 'keydown', code, target: doc.body, repeat: false, isComposing: false,
        preventDefault() {}, ...extra,
    };
    win.dispatch(event);
}
function up(code) {
    win.dispatch({ type: 'keyup', code, target: doc.body, preventDefault() {} });
}
function casts() { return events.filter((item) => item.name === 'game:cast'); }

key('Digit1');
assert.equal(casts().length, 1);
assert.equal(casts()[0].payload.index, 0);
assert.equal(input.sample().skills, undefined);
assert.equal(input.sample().skillHeld[0], true);
key('Digit1', { repeat: true });
assert.equal(casts().length, 1);
up('Digit1');
assert.equal(input.sample().skillHeld[0], false);

key('KeyZ');
assert.equal(events.filter((item) => item.name === 'game:usePotion').length, 1);
assert.deepEqual(input.sample().potions, [0, 0]);

state.set('paused');
key('Digit2');
key('KeyX');
assert.equal(casts().length, 1);
state.set('playing');
assert.equal(casts().length, 1);
assert.deepEqual(input.sample().potions, [0, 0]);

ui.openPanel = 'inventory';
key('Digit3');
assert.equal(casts().length, 1);
ui.openPanel = null;

win.innerWidth = 390;
win.innerHeight = 844;
input.setPaused(false);
key('Digit4');
assert.equal(casts().length, 1);
win.innerWidth = 844;
win.innerHeight = 390;
input.setPaused(false);

let blocking = true;
win.__DE_LOADING__ = { isBlocking: () => blocking };
key('Digit1');
assert.equal(casts().length, 1);
blocking = false;

doc.hidden = true;
doc.dispatch({ type: 'visibilitychange' });
key('KeyF');
assert.equal(events.filter((item) => item.name === 'game:interact').length, 0);
doc.hidden = false;

const canvas = new FakeElement(doc);
canvas.root = root;
input.attachCanvas(canvas);
canvas.dispatch({
    type: 'pointerdown', button: 0, pointerType: 'mouse', pointerId: 1, clientX: 10, clientY: 10,
    preventDefault() {},
});
assert.equal(input.mouseDown, true);
win.dispatch({ type: 'blur' });
assert.equal(input.mouseDown, false);
assert.equal(input.sample().attackHeld, false);

const hp = new FakeElement(doc);
hp.root = root;
hp.dataset.mobilePotion = 'hp';
hp.getAttribute = (name) => (name === 'data-pressed' ? null : hp.attrs[name] ?? null);
input.bindElements({ potionBtns: [hp] });
hp.dispatch({
    type: 'pointerdown', button: 0, pointerId: 7, clientX: 4, clientY: 4, target: hp,
    preventDefault() {}, stopPropagation() {},
});
assert.equal(input.sample().potions[0], 1);
assert.equal(input.sample().potions[0], 0);

input.destroy();
console.log('PASS 键盘单次直投、暂停不补放、面板/竖屏/加载/后台拦截、失焦停攻、触屏药水采样');
