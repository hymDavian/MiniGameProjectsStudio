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
        // Full-size stage. Only the HUD/controls layer consumes --pm-ui-* or layout.safeRect.
        root.style.boxSizing = 'border-box';
        host.appendChild(root);
        this.root = root;
    }
    render(world, deltaMs) {
        if (!this.root)
            return;
        if (this.syncWorld)
            this.syncWorld(this.root, world, deltaMs, this.layout);
    }
    resize(width, height, layout) {
        this.layout = layout;
    }
    dispose() {
        if (this.root && this.root.parentNode) {
            this.root.parentNode.removeChild(this.root);
        }
        this.root = null;
    }
}
