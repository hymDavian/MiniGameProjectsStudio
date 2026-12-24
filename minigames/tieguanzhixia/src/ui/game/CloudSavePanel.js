// TapTap 云存档设置页卡片：仅在渠道注入云存档桥时显示。
import {
    cloudSaveAvailable, cloudSaveStatus, subscribeCloudStatus,
    loginCloud, restoreCloud, uploadCloudNow,
} from '../../services/cloudSave.js';

const esc = value => String(value == null ? '' : value)
    .replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function formatTime(at) {
    if (!at) return '';
    try {
        return new Date(at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
        return '';
    }
}

export class CloudSavePanel {
    constructor(options = {}) {
        this.onChanged = typeof options.onChanged === 'function' ? options.onChanged : null;
        this.el = null;
        this.unsubscribe = null;
        this.destroyed = false;
        this.disposers = [];
    }

    mount(root) {
        const slot = root && root.querySelector ? root.querySelector('[data-hall-slot="system"]') : null;
        if (!slot) return this;
        this.slot = slot;
        this.el = document.createElement('section');
        this.el.className = 'cc-cloud';
        this.el.hidden = true;
        this.el.innerHTML = `<h3>TapTap 云存档</h3>
            <p class="cc-hint" data-cloud-status role="status"></p>
            <p class="cc-hint">登录 TapTap 后，战役进度、广告领取记录、音画设置与 TapTap 本机军需（宝石/券/称号/广告分段）会随存档自动同步到云端；换设备登录可恢复。云端按整份存档的时间取较新一份，不做逐笔合并；它也不是服务端钱包。</p>
            <div class="cc-actions">
                <button type="button" data-cloud="login">TapTap 登录同步</button>
                <button type="button" data-cloud="upload">立即同步云端</button>
                <button type="button" data-cloud="restore">从云端恢复</button>
            </div>
            <p class="cc-hint cc-cloud-detail" data-cloud-detail></p>`;
        slot.appendChild(this.el);
        this.click = event => { void this.handleClick(event); };
        this.el.addEventListener('click', this.click);
        this.unsubscribe = subscribeCloudStatus(() => this.render());
        this.render();
        return this;
    }

    statusText(status) {
        if (status.status === 'logging') return '等待 TapTap 授权…';
        if (status.status === 'loading') return '正在读取云端存档…';
        if (status.status === 'anonymous') return status.message || '未登录 · 登录后进度可跨设备保存';
        if (status.status === 'offline') return status.message || '云端暂不可用，已使用本地存档';
        if (status.status === 'ready') {
            const who = status.authed ? ('已登录' + (status.name ? '：' + status.name : '')) : '未登录';
            return status.message ? who + ' · ' + status.message : who;
        }
        if (status.status === 'unsupported') return '当前环境未注入 TapTap 云存档';
        return status.message || '云存档尚未初始化';
    }

    render() {
        if (!this.el || this.destroyed) return;
        if (!cloudSaveAvailable()) {
            this.el.hidden = true;
            return;
        }
        const status = cloudSaveStatus();
        this.el.hidden = false;
        const busy = status.status === 'logging' || status.status === 'loading' || status.pendingUpload;
        const statusEl = this.el.querySelector('[data-cloud-status]');
        if (statusEl) statusEl.textContent = this.statusText(status);
        const detailEl = this.el.querySelector('[data-cloud-detail]');
        if (detailEl) {
            const bits = [];
            if (status.lastUploadAt) bits.push('上次同步 ' + formatTime(status.lastUploadAt));
            if (!status.authed) bits.push('本地存档持续可用，不受云存档影响');
            else if (!status.pendingUpload) bits.push('提示：存档写入后会自动上传');
            detailEl.textContent = bits.join(' · ');
        }
        const login = this.el.querySelector('[data-cloud="login"]');
        if (login) {
            login.textContent = status.authed ? '重新登录 TapTap' : 'TapTap 登录同步';
            login.disabled = busy;
        }
        const upload = this.el.querySelector('[data-cloud="upload"]');
        if (upload) upload.disabled = busy || !status.authed || !status.supported;
        const restore = this.el.querySelector('[data-cloud="restore"]');
        if (restore) restore.disabled = busy || !status.authed || !status.supported;
    }

    async handleClick(event) {
        const button = event.target.closest ? event.target.closest('[data-cloud]') : null;
        if (!button || button.disabled || this.destroyed) return;
        const action = button.dataset.cloud;
        if (action === 'login') await loginCloud();
        else if (action === 'upload') await uploadCloudNow();
        else if (action === 'restore') {
            const result = await restoreCloud();
            if (result && result.ok && result.restored && this.onChanged) {
                try { this.onChanged(); } catch (_) { /* 刷新界面失败不影响已恢复的存档 */ }
            }
        }
        this.render();
    }

    destroy() {
        this.destroyed = true;
        if (Array.isArray(this.disposers)) this.disposers.splice(0).forEach(dispose => { try { dispose(); } catch (_) { /* 清理失败不阻断 */ } });
        if (this.unsubscribe) { this.unsubscribe(); this.unsubscribe = null; }
        if (this.el) {
            if (this.click) this.el.removeEventListener('click', this.click);
            if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
        }
        this.el = null;
    }
}
