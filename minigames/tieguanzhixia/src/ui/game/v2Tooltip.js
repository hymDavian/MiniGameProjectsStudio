// V2 长按/悬停释义：战役与随机共用的战斗 HUD，读取 title / data-v2-tip / aria-label。
const LONG_MS = 420;
const HOVER_MS = 520;
const MATCH = '.cc-pill, .cc-gear-slot, .cc-unit-card, .cc-dock-btn, .ic-safe .ic-skill';

let tipEl = null;
let timer = null;
let activeTarget = null;
let finePointer = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

function hudActive() {
    const hud = document.getElementById('campaign-hud');
    return !!(hud && !hud.hidden);
}

function tipText(el) {
    if (!el) return '';
    const explicit = el.getAttribute('data-v2-tip');
    if (explicit) return explicit.trim();
    const title = el.getAttribute('title');
    if (title) return title.trim();
    const label = el.getAttribute('aria-label');
    if (label) return label.trim();
    return '';
}

function ensureTip() {
    if (!tipEl) {
        tipEl = document.createElement('div');
        tipEl.className = 'cc-v2-tooltip';
        tipEl.hidden = true;
        tipEl.setAttribute('role', 'tooltip');
        document.body.appendChild(tipEl);
    }
    return tipEl;
}

function hideTip() {
    if (timer) { clearTimeout(timer); timer = null; }
    activeTarget = null;
    if (tipEl) tipEl.hidden = true;
}

function placeTip(target, text) {
    const el = ensureTip();
    el.textContent = text;
    el.hidden = false;
    const rect = target.getBoundingClientRect();
    const pad = 6;
    let left = rect.left + rect.width / 2;
    let top = rect.top - pad;
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.transform = 'translate(-50%, -100%)';
    requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        if (box.left < 8) left += 8 - box.left;
        if (box.right > window.innerWidth - 8) left -= box.right - (window.innerWidth - 8);
        if (box.top < 8) {
            top = rect.bottom + pad;
            el.style.transform = 'translate(-50%, 0)';
        }
        el.style.left = left + 'px';
        el.style.top = top + 'px';
    });
}

function showFor(target) {
    if (!hudActive()) return;
    const text = tipText(target);
    if (!text) return;
    activeTarget = target;
    placeTip(target, text);
}

function scheduleShow(target, delay) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
        timer = null;
        if (activeTarget === target || !activeTarget) showFor(target);
    }, delay);
}

function matchTarget(node) {
    return node && node.closest ? node.closest(MATCH) : null;
}

export function installV2Tooltips(root) {
    const host = root && root.nodeType === 1 ? root : document.body;

    const onDown = event => {
        const target = matchTarget(event.target);
        if (!target || event.button > 0) return;
        hideTip();
        activeTarget = target;
        scheduleShow(target, LONG_MS);
    };
    const onUp = () => {
        if (timer) { clearTimeout(timer); timer = null; }
        if (!finePointer) hideTip();
    };
    const onEnter = event => {
        if (!finePointer) return;
        const target = matchTarget(event.target);
        if (!target) return;
        // 同一匹配目标内部子节点之间移动时保持当前释义，不要先藏再重新计时。
        if (activeTarget === target) return;
        hideTip();
        activeTarget = target;
        scheduleShow(target, HOVER_MS);
    };
    const onLeave = event => {
        const from = matchTarget(event.target);
        const to = matchTarget(event.relatedTarget);
        if (from && to && from === to) return;
        if (activeTarget && event.relatedTarget && activeTarget.contains(event.relatedTarget)) return;
        hideTip();
    };

    host.addEventListener('pointerdown', onDown, { passive: true });
    host.addEventListener('pointerup', onUp, { passive: true });
    host.addEventListener('pointercancel', onUp, { passive: true });
    host.addEventListener('pointerleave', onUp, { passive: true });
    host.addEventListener('mouseover', onEnter);
    host.addEventListener('mouseout', onLeave);

    return () => {
        hideTip();
        host.removeEventListener('pointerdown', onDown);
        host.removeEventListener('pointerup', onUp);
        host.removeEventListener('pointercancel', onUp);
        host.removeEventListener('pointerleave', onUp);
        host.removeEventListener('mouseover', onEnter);
        host.removeEventListener('mouseout', onLeave);
        if (tipEl) { tipEl.remove(); tipEl = null; }
    };
}