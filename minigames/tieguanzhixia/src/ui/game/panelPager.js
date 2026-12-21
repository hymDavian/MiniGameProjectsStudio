// 面板分页器：把长列表按固定格数分页，手机端一屏只看固定几张卡片，用翻页替代滚动。
const OFF_ATTR = 'data-pager-off';

export function createPager(host, options) {
    if (!host || !host.parentNode) return null;
    const config = options || {};
    const size = Math.max(1, Number(config.size) || 6);
    const item = config.item || '';
    const label = config.label || '';
    let page = 0;

    const nav = document.createElement('div');
    nav.className = 'cc-pager';
    nav.hidden = true;
    nav.innerHTML = '<button type="button" class="cc-pager-btn" data-pager-prev aria-label="上一页">\u2039</button>'
        + '<span class="cc-pager-info" data-pager-info></span>'
        + '<button type="button" class="cc-pager-btn" data-pager-next aria-label="下一页">\u203a</button>';
    const prev = nav.querySelector('[data-pager-prev]');
    const next = nav.querySelector('[data-pager-next]');
    const info = nav.querySelector('[data-pager-info]');

    const items = () => Array.prototype.filter.call(host.children, node => node.nodeType === 1 && (!item || (node.matches && node.matches(item))));

    function apply() {
        const nodes = items();
        const pages = Math.max(1, Math.ceil(nodes.length / size));
        if (page > pages - 1) page = pages - 1;
        nodes.forEach((node, index) => {
            const visible = index >= page * size && index < (page + 1) * size;
            if (visible) node.removeAttribute(OFF_ATTR);
            else node.setAttribute(OFF_ATTR, '1');
        });
        if (pages <= 1) { nav.hidden = true; return; }
        nav.hidden = false;
        info.textContent = (label ? label + ' ' : '') + (page + 1) + '/' + pages;
        prev.disabled = page === 0;
        next.disabled = page >= pages - 1;
    }

    prev.addEventListener('click', () => { page = Math.max(0, page - 1); apply(); });
    next.addEventListener('click', () => { page = page + 1; apply(); });

    host.parentNode.insertBefore(nav, host.nextSibling);

    let observer = null;
    if (typeof MutationObserver === 'function') {
        observer = new MutationObserver(apply);
        observer.observe(host, { childList: true });
    }
    apply();

    return {
        nav, refresh: apply,
        first() { page = 0; apply(); },
        destroy() { if (observer) observer.disconnect(); nav.remove(); },
    };
}
