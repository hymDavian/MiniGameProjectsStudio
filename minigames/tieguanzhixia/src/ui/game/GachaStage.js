// 招募演出：暗幕 + 召唤法阵 + 卡片翻面。只用 CSS 变换与 Canvas 粒子，兼容旧 WebView。
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function showGachaStage(host, results, options) {
    if (!host || !Array.isArray(results) || !results.length) return null;
    const opts = options || {};
    const overlay = document.createElement('div');
    overlay.className = 'gp-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '招募演出');
    const cards = results.map((r, i) => {
        const epic = r.kind === 'hero';
        const cls = epic ? ' is-epic' : (r.rarity === 'rare' ? ' is-rare' : '');
        return '<div class="gp-card' + cls + '" data-gp-card="' + i + '">'
            + '<div class="gp-card-inner">'
            + '<div class="gp-card-back"><span class="gp-crest">&#9822;</span></div>'
            + '<div class="gp-card-front">'
            + '<span class="gp-rarity">' + esc(epic ? (r.title || '史诗英雄') : (r.title || '填充奖励')) + '</span>'
            + '<b class="gp-name">' + esc(r.name) + '</b>'
            + '<span class="gp-amount">' + (r.amount > 1 ? '×' + r.amount : '') + '</span>'
            + '<small class="gp-note">' + esc(r.note || '') + '</small>'
            + '</div></div></div>';
    }).join('');
    overlay.innerHTML = '<canvas class="gp-canvas" aria-hidden="true"></canvas>'
        + '<div class="gp-stage">'
        + '<p class="gp-pool">' + esc(opts.pool || '王城征募') + '</p>'
        + '<div class="gp-cards' + (results.length > 4 ? ' is-many' : '') + '">' + cards + '</div>'
        + '<p class="gp-summary" data-gp-summary></p>'
        + '<div class="gp-actions">'
        + '<button type="button" class="cc-ghost" data-gp-skip>跳过动画</button>'
        + '<button type="button" class="cc-primary" data-gp-close>收下</button>'
        + '</div></div>';
    // 挂到 body：避免祖先元素的 transform/overflow 影响全屏遮罩。
    (document.body || host).appendChild(overlay);

    const cardEls = Array.prototype.slice.call(overlay.querySelectorAll('[data-gp-card]'));
    const summary = overlay.querySelector('[data-gp-summary]');
    if (summary) summary.textContent = results.map(r => r.name + (r.amount > 1 ? '×' + r.amount : '')).join(' · ');
    const timers = [];
    let closed = false;

    // ── 法阵与光尘 ──
    const canvas = overlay.querySelector('.gp-canvas');
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    let raf = 0, w = 0, h = 0, dpr = 1, start = 0, running = true;
    const embers = [];
    function resize() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        w = overlay.clientWidth || window.innerWidth || 360;
        h = overlay.clientHeight || window.innerHeight || 640;
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function frame(ts) {
        if (!running || !ctx) return;
        if (!start) start = ts;
        const t = (ts - start) / 1000;
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2, cy = h * 0.42;
        const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(w, h) * 0.62);
        glow.addColorStop(0, 'rgba(226,202,131,0.26)');
        glow.addColorStop(0.45, 'rgba(226,202,131,0.07)');
        glow.addColorStop(1, 'rgba(8,14,18,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 3; i++) {
            const r = Math.min(w, h) * (0.16 + i * 0.07);
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(t * (0.35 + i * 0.22) * (i % 2 ? -1 : 1));
            ctx.beginPath();
            if (ctx.ellipse) ctx.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2);
            else ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(226,202,131,' + (0.34 - i * 0.08) + ')';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            for (let k = 0; k < 8; k++) {
                const a = (Math.PI * 2 * k) / 8;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.36);
                ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.42);
                ctx.strokeStyle = 'rgba(244,228,184,' + (0.3 - i * 0.06) + ')';
                ctx.stroke();
            }
            ctx.restore();
        }
        if (embers.length < 90 && Math.random() < 0.7) {
            embers.push({
                x: cx + (Math.random() - 0.5) * w * 0.9,
                y: cy + Math.random() * h * 0.35,
                vx: (Math.random() - 0.5) * 12,
                vy: -22 - Math.random() * 46,
                life: 1.6 + Math.random() * 1.4,
                age: 0,
                size: 1 + Math.random() * 2.2,
            });
        }
        for (let i = embers.length - 1; i >= 0; i--) {
            const p = embers[i];
            p.age += 1 / 60; p.x += p.vx / 60; p.y += p.vy / 60;
            const life = 1 - p.age / p.life;
            if (life <= 0) { embers.splice(i, 1); continue; }
            ctx.globalAlpha = Math.max(0, life) * 0.85;
            ctx.fillStyle = '#f2dca6';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        raf = window.requestAnimationFrame(frame);
    }

    function flash() {
        const el = document.createElement('div');
        el.className = 'gp-flash';
        overlay.appendChild(el);
        timers.push(window.setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 760));
    }
    function flip(el) {
        if (!el || el.classList.contains('is-flipped')) return;
        el.classList.add('is-shown');
        timers.push(window.setTimeout(() => {
            el.classList.add('is-flipped');
            if (el.classList.contains('is-epic')) { el.classList.add('is-burst'); flash(); }
        }, 140));
    }
    function revealAll() {
        cardEls.forEach((el, i) => timers.push(window.setTimeout(() => flip(el), i * 40)));
    }
    cardEls.forEach((el, i) => timers.push(window.setTimeout(() => flip(el), 420 + i * 300)));

    function cleanup() {
        if (closed) return;
        closed = true;
        running = false;
        if (raf) window.cancelAnimationFrame(raf);
        timers.forEach(id => window.clearTimeout(id));
        window.removeEventListener('resize', resize);
        document.removeEventListener('keydown', onKey);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (typeof opts.onClose === 'function') opts.onClose();
    }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); cleanup(); } }
    overlay.addEventListener('click', e => {
        if (e.target.closest('[data-gp-skip]')) { revealAll(); return; }
        if (e.target.closest('[data-gp-close]')) cleanup();
    });
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    resize();
    if (ctx) raf = window.requestAnimationFrame(frame);
    return { close: cleanup };
}
