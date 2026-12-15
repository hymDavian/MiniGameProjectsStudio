export class DomRendererAdapter {
    constructor(syncWorld) {
        Object.defineProperty(this, "root", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: null
        });
        Object.defineProperty(this, "syncWorld", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        this.syncWorld = syncWorld;
    }
    init(host) {
        const root = document.createElement('div');
        root.className = 'pm-game-stage';
        root.style.position = 'relative';
        root.style.width = '100%';
        root.style.height = '100%';
        root.style.overflow = 'hidden';
        // 平台顶栏 + 安全区预留:内容不被顶栏遮挡;背景请自行绝对定位铺满(可到 top:0)
        root.style.paddingTop = 'calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px))';
        root.style.boxSizing = 'border-box';
        host.appendChild(root);
        this.root = root;
    }
    render(world, deltaMs) {
        if (!this.root)
            return;
        if (this.syncWorld)
            this.syncWorld(this.root, world, deltaMs);
    }
    resize() {
        // DOM 流式布局默认自适应;需要按像素布局的玩法在 syncWorld 里读 root.clientWidth
    }
    dispose() {
        if (this.root && this.root.parentNode) {
            this.root.parentNode.removeChild(this.root);
        }
        this.root = null;
    }
}
