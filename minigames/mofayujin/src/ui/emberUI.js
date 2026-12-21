import { emberStyles, applyEmberTextures } from './emberStyles.js';
import { h, p, panel, button, image, number, materials, cargo, reconcile, materialIcon, MATERIAL_NAMES } from './emberParts.js';
import { menu } from './emberHome.js';
import { defense, result } from './emberRun.js';
import { exploration } from './emberExplore.js';
import { getGameLayout } from '../runtime/gameLayout.js';
import { homeState } from './emberHomeData.js';

/**
 * DOM presentation only. The host must be an unpadded, full-bleed, positioned overlay.
 * GameLayout is already booted; this UI consumes its four CSS variables once.
 * @param {{host: HTMLElement, assets: {url:(id:string)=>string, byId?:Object}, command:(type:string,payload?:Object)=>unknown, refreshLayout?:()=>void, onFeedback?:(info:Object)=>void}} options
 * render(view) never mutates the view/profile/run, never persists and never schedules a frame.
 * App owns command validation, hit-testing, simulation, pause reasons and platform services.
 */
export class EmberUI {
  constructor({ host, assets, command, refreshLayout, onFeedback }) {
    if (!host || !host.ownerDocument || !assets || typeof assets.url !== 'function' || typeof command !== 'function') throw new TypeError('EmberUI 需要界面容器、资源解析器与命令入口');
    this.host = host;
    this.assets = assets;
    this.command = command;
    this.refreshLayout = refreshLayout;
    this.onFeedback = typeof onFeedback === 'function' ? onFeedback : null;
    this.document = host.ownerDocument;
    this.window = this.document.defaultView;
    this.local = { battlePanel: '', towerPopover: '', settings: false, exchangeFrom: 'metal', exchangeTo: 'wood', exchangeAmount: '10', error: '', revision: 0 };
    this.view = null;
    this.disposed = false;
    this.disposers = [];
    this.signature = '';
    this.drag = null;
    this.root = this.document.createElement('div');
    this.root.className = 'ember-ui';
    this.root.style.zIndex='2';
    this.root.setAttribute('data-ui-id', 'ember-ui');
    this.style = this.document.createElement('style');
    this.style.setAttribute('data-ember-style', 'true');
    this.style.textContent = emberStyles;
    this.host.appendChild(this.style);
    this.host.appendChild(this.root);
    applyEmberTextures(this.root, assets);
    this.listen(this.root, 'click', event => this.onClick(event));
    this.listen(this.root, 'change', event => this.onChange(event));
    this.listen(this.root, 'input', event => this.onInput(event));
    this.listen(this.root, 'keydown', event => this.onKey(event));
    this.listen(this.root, 'toggle', () => this.scheduleLayout(), true);
    if (this.window && this.window.PointerEvent) {
      this.listen(this.root, 'pointerdown', event => this.pointerStart(event));
      this.listen(this.document, 'pointermove', event => this.pointerMove(event));
      this.listen(this.document, 'pointerup', event => this.pointerEnd(event));
      this.listen(this.document, 'pointercancel', () => this.cancelDrag());
      this.listen(this.root, 'lostpointercapture', () => this.cancelDrag());
    } else {
      this.listen(this.root, 'touchstart', event => this.touchStart(event), { passive: false });
      this.listen(this.document, 'touchmove', event => this.touchMove(event), { passive: false });
      this.listen(this.document, 'touchend', event => this.touchEnd(event));
      this.listen(this.document, 'touchcancel', () => this.cancelDrag());
      this.listen(this.root, 'mousedown', event => this.pointerStart(event));
      this.listen(this.document, 'mousemove', event => this.pointerMove(event));
      this.listen(this.document, 'mouseup', event => this.pointerEnd(event));
    }
    this.listen(this.window, 'blur', () => this.cancelDrag());
    this.listen(this.window, 'resize', () => this.cancelDrag());
    this.listen(this.document, 'visibilitychange', () => { if (this.document.hidden) this.cancelDrag(); });
    this.listen(this.window,'resize',()=>this.scheduleLayout());
    this.disposers.push(getGameLayout().subscribe(()=>this.scheduleLayout()));
    if(this.window.ResizeObserver){
      const observer=new this.window.ResizeObserver(()=>this.scheduleLayout());
      observer.observe(host);this.disposers.push(()=>observer.disconnect());
    }
  }
  scheduleLayout(){
    if(this.disposed || this.layoutFrame)return;
    this.layoutFrame=this.window.requestAnimationFrame(()=>{
      this.layoutFrame=0;
      // Re-project through the controller after GameLayout/renderer resize. UI
      // never reconstructs the world's camera matrix from viewport dimensions.
      if(this.refreshLayout)this.refreshLayout();
      this.updateLayout();
    });
  }
  updateLayout(){
    const safe=this.root.querySelector('.em-safe');if(!safe)return;
    const rect=safe.getBoundingClientRect();
    this.root.classList.toggle('em-medium',rect.width<=1000);
    this.root.classList.toggle('em-narrow',rect.width<600);
    this.root.classList.toggle('em-short',rect.height<440 && rect.width>rect.height);
    this.root.setAttribute('data-layout-width',String(Math.round(rect.width)));
    this.root.setAttribute('data-layout-height',String(Math.round(rect.height)));
    const menu=this.root.querySelector('.em-object-menu');
    const screen=this.root.querySelector('.em-scene-first');
    if(!menu || !screen)return;
    const screenRect=screen.getBoundingClientRect();
    const sx=screen.clientWidth && screenRect.width ? screenRect.width/screen.clientWidth : 1;
    const sy=screen.clientHeight && screenRect.height ? screenRect.height/screen.clientHeight : 1;
    const hud=this.root.querySelector('.em-scene-hud');
    const controls=this.root.querySelector('.em-scene-controls');
    const edgeActions=this.root.querySelector('.em-edge-actions');
    const wallet=this.root.querySelector('.em-battle-wallet');
    const top=Math.max(rect.top,hud ? hud.getBoundingClientRect().bottom+4*sy : rect.top,wallet ? wallet.getBoundingClientRect().bottom+4*sy : rect.top);
    const bottom=Math.min(rect.bottom,controls ? controls.getBoundingClientRect().top-4*sy : rect.bottom);
    let right=rect.right;
    // Keep the always-available skill/repair/close column outside the object menu.
    if(edgeActions)right=Math.min(right,edgeActions.getBoundingClientRect().left-6*sx);
    const availableWidth=Math.max(0,(right-rect.left)/sx);
    const availableHeight=Math.max(0,(bottom-top)/sy);
    menu.classList.toggle('em-fan-wrap',availableWidth<350);
    menu.style.maxWidth=availableWidth+'px';
    menu.style.maxHeight=Math.min(availableHeight,menu.classList.contains('em-fan-menu') ? 200 : 230)+'px';
    const measured=menu.getBoundingClientRect();
    const anchor=this.view && this.view.selectedWorldAnchor;
    const anchored=menu.getAttribute('data-world-menu')==='true' && anchor;
    const ax=anchored ? anchor.clientX : right;
    const ay=anchored ? anchor.clientY : bottom;
    const margin = 36 * sy;
    const fitsAbove=ay-margin-measured.height>=top;
    const fitsBelow=ay+margin+measured.height<=bottom;
    const fitsRight = ax + 48 * sx + measured.width <= right;
    const fitsLeft = ax - 48 * sx - measured.width >= rect.left;
    let left, desiredTop;
    if (!anchored) {
      left = right - measured.width;
      desiredTop = bottom - measured.height;
    } else if (fitsAbove || fitsBelow) {
      left = Math.max(rect.left, Math.min(right - measured.width, ax - measured.width / 2));
      desiredTop = fitsAbove ? ay - margin - measured.height : ay + margin;
    } else if (fitsRight || fitsLeft) {
      left = fitsRight ? ax + 48 * sx : ax - 48 * sx - measured.width;
      desiredTop = ay - measured.height / 2;
    } else {
      left = Math.max(rect.left, Math.min(right - measured.width, ax < (rect.left + right) / 2 ? right - measured.width : rect.left));
      desiredTop = bottom - measured.height;
    }
    const y=Math.max(top,Math.min(bottom-measured.height,desiredTop));
    menu.style.left=((left-screenRect.left)/sx)+'px';
    menu.style.top=((y-screenRect.top)/sy)+'px';
    menu.setAttribute('data-placement',!anchored ? 'docked' : fitsAbove ? 'above' : fitsBelow ? 'below' : (fitsRight || fitsLeft) ? 'beside' : 'corner');
  }
  listen(target, name, handler, options) {
    if (!target) return;
    target.addEventListener(name, handler, options || false);
    this.disposers.push(() => target.removeEventListener(name, handler, options || false));
  }
  assetUrl(id) {
    if (!id || typeof id !== 'string') return '';
    const homeArt=this.view && this.view.screen==='menu' && this.assets.byId && this.assets.byId['home_ui_'+id];
    if(homeArt)return this.assets.url('home_ui_'+id) || '';
    if (this.assets.byId && !this.assets.byId[id]) {
      // Hero definitions provide an identity prefix shared by battle/portrait/avatar.
      // A small UI/card requests the real same-hero avatar, never a missing prefix.
      if(id.startsWith('hero_') && this.assets.byId[id+'_avatar'])return this.assets.url(id+'_avatar') || '';
      // Rules use stable gameplay IDs; the existing codex registry owns their
      // illustration mapping. Do not invent another affix/relic asset table.
      const entries=this.view && this.view.codex && this.view.codex.entries || [];
      const targets=Array.from(new Set(entries.filter(entry=>entry.id===id && this.assets.byId[entry.assetId]).map(entry=>entry.assetId)));
      return targets.length===1 ? this.assets.url(targets[0]) || '' : '';
    }
    return this.assets.url(id) || '';
  }
  /** render is safe at <=10Hz. Structural phases are keyed; only changed text/attrs touch DOM. */
  render(view) {
    if (this.disposed || !view) return;
    const previousScreen = this.previousScreen;
    this.previousScreen = view.screen;
    const run = view.run;
    const context = [view.screen, run && run.id, run && run.phase, !!view.expedition].join('|');
    const defenseState = run ? (run.towers || []).map(tower => ({ id:tower.id, slotId:tower.slotId, kind:tower.kind, level:tower.level })) : [];
    if (context !== this.battleContext) {
      this.local.battlePanel = ''; this.local.towerPopover = ''; this.local.sellConfirm = null; this.local.battleFeedback = ''; this.local.revision++;
    } else if (this.battleDefenseState) {
      const added=defenseState.find(tower=>!this.battleDefenseState.some(old=>old.id===tower.id));
      const upgraded=defenseState.find(tower=>this.battleDefenseState.some(old=>old.id===tower.id && old.level!==tower.level));
      const removed=this.battleDefenseState.find(old=>!defenseState.some(tower=>tower.id===old.id));
      if(added || upgraded || removed){
        if(this.local.battlePanel==='build' && (added || removed))this.local.battlePanel='';
        this.local.sellConfirm=null;
        this.battleFeedback(added ? '已部署 · 防线就位' : upgraded ? '升级完成 · 继续查看此塔' : '已拆除 · 材料按用料账册返还');
      }
    }
    this.battleContext = context; this.battleDefenseState = defenseState;
    this.view = view;
    this.updateStatusToast(view);
    const phaseKey = [view.screen, view.run && view.run.id, view.run && view.run.phaseEpoch, view.portrait, view.paused].join('|');
    if (phaseKey !== this.phaseKey) { this.cancelDrag(); this.phaseKey = phaseKey; }
    if (previousScreen && previousScreen !== view.screen) { this.local.settings = false; this.local.settingsPaused = false; this.local.revision++; }
    const signature = this.renderSignature(view);
    if (signature === this.signature) return;
    this.signature = signature;
    this.paint(view);
  }
  renderSignature(view) {
    // Tick, world enemies/projectiles and renderer-only state deliberately excluded.
    const run = view.run;
    const presentation = Object.assign({}, view, {
      dragPreview: view.dragPreview ? { kind: view.dragPreview.kind, valid: view.dragPreview.valid } : null,
      run: run ? {
      id: run.id, phase: run.phase, phaseEpoch: run.phaseEpoch, depth: run.depth, waveIndex: run.waveIndex,
      temporary: run.temporary, core: run.core, collectors: run.collectors, slots: run.slots, towers: run.towers,
      cargo: run.cargo, modules: run.modules, affixes: run.affixes, relics: run.relics, hero: run.hero,
      heroPresent: run.heroPresent, skillCooldown: run.skillCooldown, repairUsed: run.repairUsed,
      offers: run.offers, incident: run.incident, rerollUsed: run.rerollUsed
    } : null, trustedTime: undefined, tick: undefined, renderer: undefined, assets: undefined });
    return JSON.stringify(presentation) + '|' + this.local.revision;
  }
  paint(view) {
    this.root.setAttribute('data-screen',view.screen || 'menu');
    this.root.setAttribute('data-phase',view.run && view.run.phase || 'menu');
    this.root.classList.toggle('em-home-active',view.screen==='menu');
    this.root.classList.toggle('em-scene-active', view.screen === 'playing' && !view.expedition && !!view.run && ['prepare','defense'].includes(view.run.phase));
    const playing = view.screen === 'playing';
    const reading=view.screen==='menu' && !!homeState(this).readingText;
    const overlay = view.portrait || view.paused || this.local.settings || !!view.overflow;
    const bgId = playing ? null : view.screen === 'menu' && this.assets.byId?.home_base_landscape ? 'home_base_landscape' : 'home_base_full';
    const bg = bgId ? this.assetUrl(bgId) : '';
    const content = view.screen === 'result' ? result(this, view) : playing && view.expedition ? exploration(this, view) : playing && view.run ? defense(this, view) : menu(this, view);
    const modal = this.local.settings ? this.settings(view) : view.portrait ? this.portrait(view) : view.overflow ? this.overflow(view) : view.paused && playing ? this.pause(view) : null;
    reconcile(this.root, [h('div', 'backdrop', { class: 'em-backdrop ' + (playing ? 'em-world' : ''), style: bg ? { backgroundImage: 'url("' + bg.replace(/["\\]/g, '\\$&') + '")' } : {} }, []),
      overlay ? h('div', 'veil', { class: 'em-overlay-veil', 'aria-hidden': 'true' }, []) : null,
      h('div', 'safe', { class: 'em-safe' }, [content, this.status(view), modal])]);
    this.updateLayout();
    // Hide background controls from focus and accessibility while a modal is active.
    const screen = this.root.querySelector('.em-screen');
    // 阶段切换时让面板与卡片错峰入场；重排一次以便连切阶段也能重播动画。
    if (screen && this.motionKey !== this.phaseKey) {
      this.motionKey = this.phaseKey;
      screen.classList.remove('is-entering');
      void screen.offsetWidth;
      screen.classList.add('is-entering');
      if (this.motionTimer) this.window.clearTimeout(this.motionTimer);
      this.motionTimer = this.window.setTimeout(() => {
        if (!this.disposed && screen.isConnected) screen.classList.remove('is-entering');
      }, 760);
    }
    if (screen) {
      screen.setAttribute('aria-hidden', modal ? 'true' : 'false');
      const controls = screen.querySelectorAll('button,input,select,a');
      for (let index = 0; index < controls.length; index++) {
        const control = controls[index];
        if (modal) { if (control.__emberTabIndex === undefined) control.__emberTabIndex = control.getAttribute('tabindex'); control.setAttribute('tabindex', '-1'); }
        else if (control.__emberTabIndex !== undefined) { if (control.__emberTabIndex === null) control.removeAttribute('tabindex'); else control.setAttribute('tabindex', control.__emberTabIndex); delete control.__emberTabIndex; }
      }
    }
    const modalKey = this.local.settings ? 'settings' : view.portrait ? 'portrait' : view.overflow ? 'overflow' : view.paused && playing ? 'pause' : reading ? 'home-reading' : '';
    if (modalKey !== this.modalKey) {
      if (modalKey) {
        this.focusBeforeModal = this.document.activeElement;
        const target = this.root.querySelector('.em-dialog button:not(:disabled),.em-dialog input,.em-dialog select,.em-home-reading button:not(:disabled)') || this.root.querySelector('.em-dialog');
        if (target) { if (target.classList.contains('em-dialog')) target.setAttribute('tabindex', '-1'); target.focus(); }
      } else if (this.focusBeforeModal && this.root.contains(this.focusBeforeModal)) this.focusBeforeModal.focus();
      this.modalKey = modalKey;
    }
  }
  battleFeedback(text) {
    this.local.battleFeedback=text; this.local.revision++;
    this.window.clearTimeout(this.feedbackTimer);
    this.feedbackTimer=this.window.setTimeout(()=>{
      this.feedbackTimer=0;
      if(this.disposed)return;
      this.local.battleFeedback=''; this.local.revision++;
      if(this.view)this.render(this.view);
    },1400);
  }
  /** 收益漂浮图文：从采集器屏幕坐标飞向常显收益栏对应材料位。
   * 浮层独立于 reconcile 树，动画节点不会被 render 重建冲掉。 */
  floatHarvestReward(reward) {
    if (this.disposed || !reward || !Number.isFinite(reward.x) || !Number.isFinite(reward.y)) return;
    const doc = this.document;
    let layer = this.rewardLayer;
    if (!layer || !layer.parentNode) {
      layer = doc.createElement('div');
      layer.className = 'em-reward-float-layer';
      layer.setAttribute('aria-hidden', 'true');
      this.host.appendChild(layer);
      this.rewardLayer = layer;
    }
    const kind = reward.kind;
    const amount = Math.max(0, Math.floor(Number(reward.amount) || 0));
    if (!amount) return;
    const float = doc.createElement('div');
    float.className = 'em-reward-float' + (reward.rare ? ' is-rare' : '');
    const url = this.assetUrl(materialIcon(kind));
    if (url) {
      const icon = doc.createElement('img');
      icon.className = 'em-tiny-icon';
      icon.src = url; icon.alt = ''; icon.draggable = false;
      float.appendChild(icon);
    }
    const label = doc.createElement('span');
    label.textContent = '+' + amount + ' ' + (MATERIAL_NAMES[kind] || kind) + (reward.rare ? ' ★' : '');
    float.appendChild(label);
    float.style.left = reward.x + 'px';
    float.style.top = reward.y + 'px';
    layer.appendChild(float);

    // 目标：常显收益栏中该材料的数值节点；找不到则退回整个收益栏，再退回屏幕右上角。
    const target = this.root.querySelector('[data-ui-id="harvest-income-' + kind + '"]')
      || this.root.querySelector('[data-ui-id="harvest-income"]');
    let tx = this.window.innerWidth - 60, ty = 60;
    if (target) {
      const rect = target.getBoundingClientRect();
      tx = rect.left + rect.width / 2;
      ty = rect.top + rect.height / 2;
    }
    const dx = tx - reward.x, dy = ty - reward.y;
    // 双 rAF 保证初始位置先绘制，transition 才会触发。
    const move = () => {
      float.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(.55)';
      float.style.opacity = '0';
    };
    this.window.requestAnimationFrame(() => this.window.requestAnimationFrame(move));
    const cleanup = () => { if (float.parentNode) float.parentNode.removeChild(float); };
    this.window.setTimeout(cleanup, 1100);
  }
  openBattlePanel(panel = 'build') {
    if (this.disposed || !this.view || this.view.screen !== 'playing') return;
    if (!['build','collector','gate','info','tools','extractConfirm',''].includes(panel)) return;
    this.local.battlePanel = panel; this.local.sellConfirm=null; this.local.buildExtras=false; this.local.revision++;
    // Controller owns the subsequent render; this never dispatches a domain command.
  }
  updateStatusToast(view) {
    const message = view.message || '';
    const errText = typeof view.error === 'object' && view.error ? view.error.message || '' : String(view.error || '');
    const key = message + '|' + errText + '|' + (view.profile && view.profile.revision || 0);
    if (key === this.statusToastKey) return;
    this.statusToastKey = key;
    this.statusToastHidden = false;
    this.window.clearTimeout(this.statusToastTimer);
    this.statusToastTimer = 0;
    if (!message && !errText) return;
    this.statusToastTimer = this.window.setTimeout(() => {
      this.statusToastTimer = 0;
      if (this.disposed) return;
      this.statusToastHidden = true;
      if (this.view) this.view.error = '';
      this.local.revision++;
      this.render(this.view);
    }, 3000);
  }
  status(view) {
    const rawError = typeof view.error === 'object' && view.error ? view.error.message || '操作暂未完成，请重试。' : view.error || this.local.error;
    const error = this.statusToastHidden && !(view.run && view.run.phase === 'settling') && !view.saveError ? '' : rawError;
    return h('div', 'status', { class: 'em-status', 'aria-live': 'polite' }, [view.message && !this.statusToastHidden ? h('div', 'message', { class: 'em-message', role: 'status' }, [view.message]) : null,
      error ? h('div', 'error', { class: 'em-message em-error', role: 'alert' }, [String(error), (view.run && view.run.phase === 'settling' || view.saveError) ? button('retry-settlement-error', '重试封存', 'retrySettlement', {}, { disabled: !!view.busy }) : null]) : null]);
  }
  settings(view) {
    const settings = view.settings || view.profile && view.profile.settings || {};
    return h('div', 'settings-layer', { class: 'em-modal-layer', role: 'dialog', 'aria-modal': 'true', 'aria-label': '设置' }, [panel('settings-dialog', '设置', [p('setting-note', '设置由系统统一保存；关闭面板不会放弃本趟。'),
      h('div', 'sound-field', { class: 'em-field' }, [h('label', 'sound-label', { class: 'em-checkbox' }, [h('input', 'sound', { type: 'checkbox', id: 'ember-sound', 'data-ui-id': 'settings-sound', checked: settings.sound !== false }, []), '开启声音'])]),
      h('div', 'volume-field', { class: 'em-field' }, [h('label', 'volume-label', { for: 'ember-volume' }, ['音量']), h('input', 'volume', { type: 'range', id: 'ember-volume', 'data-ui-id': 'settings-volume', min: '0', max: '1', step: '.05', value: settings.volume === undefined ? '.7' : settings.volume, 'aria-label': '音量' }, []), h('output', 'volume-value', { for: 'ember-volume' }, [number((settings.volume === undefined ? .7 : settings.volume) * 100) + '%'])]),
      h('div', 'close-settings', { class: 'em-actions' }, [button('settings-close', '保存设置并返回', null, {}, { local: 'closeSettings', primary: true })])], 'em-dialog')]);
  }
  pause(view) {
    return h('div', 'pause-layer', { class: 'em-modal-layer', role: 'dialog', 'aria-modal': 'true', 'aria-label': '远行已暂停' }, [panel('pause-dialog', '远行已暂停', [p('pause-note', '恢复后从当前阶段继续，不会退出或丢弃本趟。横屏与后台暂停由系统统一管理。'), h('div', 'pause-actions', { class: 'em-actions' }, [button('resume', '恢复远行', 'pause', {}, { primary: true, disabled: !!view.busy }), button('pause-settings', '声音设置', null, {}, { local: 'settings' })])], 'em-dialog')]);
  }
  portrait(view) {
    // The requested semantic hint is ui_prompt_landscape in the shipped 186-slot manifest.
    const id = this.assets.byId && this.assets.byId.ui_portrait_hint ? 'ui_portrait_hint' : 'ui_prompt_landscape';
    return h('div', 'portrait-layer', { class: 'em-modal-layer em-portrait', role: 'dialog', 'aria-modal': 'true', 'aria-label': '请横屏游玩' }, [panel('portrait-dialog', '请横屏游玩', [image(this, id, '将设备转为横屏', 'em-portrait-art'), p('portrait-note', '本趟已暂停，横过来后继续。不会因旋转退出远行。'), button('portrait-settings', '声音设置', null, {}, { local: 'settings' })], 'em-dialog')]);
  }
  overflow(view) {
    const overflow = view.overflow;
    return h('div', 'overflow-layer', { class: 'em-modal-layer', role: 'dialog', 'aria-modal': 'true', 'aria-label': '仓库容量确认' }, [panel('overflow-dialog', '仓库已满 · 请确认超额去向', [p('overflow-number', '超额数量：' + number(overflow.amount), 'em-emphasis'), p('overflow-explain', '仓库按每种材料分别限制容量。只有你确认后，才会保留高价值物资并舍弃超额；不会直接舍弃。'), cargo(this, 'overflow-cargo', overflow.quote && (overflow.quote.overflow || overflow.quote.unpacked) || overflow.items, '请按超额数量确认舍弃'), button('overflow-confirm', '保留高价值物资并舍弃超额', 'overflow', { confirmed: true }, { primary: true, disabled: !!view.busy })], 'em-dialog')]);
  }
  /** 点击反馈：回调交给应用层播音；涟漪/按压缩放是独立 DOM，不进 reconcile 树。 */
  tapFeedback(buttonEl, action, local) {
    try { this.onFeedback && this.onFeedback({ type: action && action.type, local, id: buttonEl.getAttribute('data-ui-id') }); } catch (error) { /* 反馈不影响命令 */ }
    const doc = this.document, win = this.window;
    if (!doc || !win || !buttonEl.appendChild) return;
    try {
      const ripple = doc.createElement('span');
      ripple.className = 'em-tap-ripple';
      ripple.setAttribute('aria-hidden', 'true');
      buttonEl.appendChild(ripple);
      buttonEl.classList.add('is-tapped');
      win.setTimeout(() => {
        if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
        buttonEl.classList.remove('is-tapped');
      }, 520);
    } catch (error) { /* 节点被重建时静默 */ }
    if (action && action.type === 'speed') {
      const speed = this.root.querySelector('.em-scene-speed');
      if (speed) {
        speed.classList.remove('is-shifting');
        void speed.offsetWidth; // 强制重排，让连点换挡也能重播
        speed.classList.add('is-shifting');
        win.setTimeout(() => speed.classList.remove('is-shifting'), 360);
      }
    }
  }
  closestAction(target) {
    let el = target && target.nodeType === 3 ? target.parentNode : target;
    while (el && el !== this.root) { if (el.tagName === 'BUTTON') return el; el = el.parentNode; }
    return null;
  }
  emit(type, payload = {}) {
    if (this.disposed) return;
    try {
      const pending = this.command(type, payload);
      if (pending && typeof pending.catch === 'function') pending.catch(error => this.showError(error));
    } catch (error) { this.showError(error); }
  }
  showError(error) {
    if (this.disposed) return;
    this.local.error = error && error.message || '操作暂未完成，请重试。';
    this.local.revision++;
    if (this.view) this.render(this.view);
  }
  onClick(event) {
    const buttonEl = this.closestAction(event.target);
    if (this.local.towerPopover && (!buttonEl || !buttonEl.__emberdrag)) {
      const insidePopover = event.target && event.target.closest && event.target.closest('.em-tower-popover');
      if (!insidePopover) {
        this.local.towerPopover = '';
        this.local.revision++;
        if (this.view) this.render(this.view);
      } else if (!buttonEl) {
        this.local.towerPopover = '';
        this.local.revision++;
        if (this.view) this.render(this.view);
        return;
      }
    }
    if (!buttonEl || buttonEl.disabled || buttonEl.__emberdrag) return;
    event.stopPropagation();
    const action = buttonEl.__embercommand;
    const local = buttonEl.__emberlocal;
    this.tapFeedback(buttonEl, action, local);
    if(buttonEl.classList.contains('em-hub-entry') && action?.type==='tab'){
      if(this.homeNavTimer)return;
      buttonEl.classList.add('is-triggered');
      this.homeNavTimer=this.window.setTimeout(()=>{this.homeNavTimer=0;if(!this.disposed)this.emit(action.type,action.payload);},220);
      return;
    }
    if(local && typeof local==='object' && local.home){
      const state=homeState(this);
      const allowed=['facilityId','facilityMode','facilityIndex','facilityCraftIndex','facilityStockIndex','facilityDonationIndex','facilityExchangeFrom','facilityExchangeTo','facilityExchangeAmount','facilityExchangeStep','craftIndex','donationIndex','researchBranch','researchIndex','heroId','heroMode','heroSlot','heroAvatarPage','equipmentSlot','codexPage','codexEntry','codexCategory','codexMode','milestoneIndex','milestonePage','sanctuaryPage','smeltPage','marketIndex','shopPage','shopMode','rightPage','orderPage','departureOpen','departureSheet','departureHeroPage','departureInfoOpen','departureInfo','modulePage','readingTitle','readingText','exchangeFrom','exchangeTo','exchangeAmount','heroPage','bookMode','bookPage','bookCategory','bookEntry','sanctuaryIndex','codexCategoryPage'];
      Object.keys(local.home).forEach(key=>{if(allowed.includes(key) && ['string','number','boolean'].includes(typeof local.home[key]))state[key]=local.home[key];});
    } else if (local === 'battleBuild' || local === 'battleInfo' || local === 'battleTools' || local === 'battleGate') {
      const panel = { battleBuild: 'build', battleInfo: 'info', battleTools: 'tools', battleGate: 'gate' }[local];
      this.local.battlePanel = this.local.battlePanel === panel ? '' : panel;
      this.local.sellConfirm=null;
    } else if (local === 'openExtractConfirm') {
      this.local.battlePanel = 'extractConfirm';
      this.local.sellConfirm = null;
    } else if (local === 'toggleBuildExtras') {
      this.local.buildExtras = !this.local.buildExtras;
    } else if (local === 'closeBattlePanel') {
      this.local.battlePanel = ''; this.local.sellConfirm=null;
    } else if (local === 'confirmSell') {
      const id=this.view.selectedSlot && typeof this.view.selectedSlot==='object' ? this.view.selectedSlot.id : this.view.selectedSlot;
      const tower=this.view.run && this.view.run.towers.find(item=>item.slotId===id);
      if(tower)this.local.sellConfirm=tower.id;
    } else if (local === 'cancelSell') {
      this.local.sellConfirm=null;
    } else if (local === 'settings') {
      this.local.settings = true;
      if (this.view.screen === 'playing' && !this.view.paused && !this.view.portrait) { this.local.settingsPaused = true; this.emit('pause'); }
    } else if (local === 'closeSettings') {
      this.local.settings = false;
      if (this.local.settingsPaused) { this.local.settingsPaused = false; if (this.view.paused) this.emit('pause'); }
    } else if (local === 'exchange') {
      const from = this.root.querySelector('#ember-exchange-from');
      const to = this.root.querySelector('#ember-exchange-to');
      const amount = this.root.querySelector('#ember-exchange-amount');
      const count = amount ? Number(amount.value) : 0;
      if (!(count > 0 && isFinite(count) && Math.floor(count) === count)) { this.showError(new Error('请输入整数兑换数量')); return; }
      if (!from || !to || from.value === to.value) { this.showError(new Error('请选择两种不同材料')); return; }
      this.emit('home', { type: 'exchange', from: from.value, to: to.value, amount: count });
    } else if (action) {
      if (action.type === 'selectSlot') this.openBattlePanel('build');
      this.emit(action.type, action.payload);
    }
    if (local) { this.local.revision++; this.render(this.view); }
  }
  onInput(event) {
    const target = event.target;
    if (target.id === 'ember-exchange-amount') this.local.exchangeAmount = target.value;
    if (target.id === 'ember-volume') { const output = this.root.querySelector('output[for="ember-volume"]'); if (output && output.firstChild) output.firstChild.nodeValue = number(Number(target.value) * 100) + '%'; }
  }
  onChange(event) {
    const target = event.target;
    if (target.id === 'ember-exchange-from') this.local.exchangeFrom = target.value;
    else if (target.id === 'ember-exchange-to') this.local.exchangeTo = target.value;
    else if (target.id === 'ember-sound') this.emit('settings', { sound: target.checked });
    else if (target.id === 'ember-volume') this.emit('settings', { volume: Number(target.value) });
    event.stopPropagation();
  }
  onKey(event) {
    if(event.key==='Escape' && this.view?.screen==='menu' && !this.local.settings){
      const state=homeState(this);
      if(state.readingText){state.readingText='';state.readingTitle='';}
      else if(state.departureSheet)state.departureSheet='';
      else if(this.view.tab==='prepare' && state.departureOpen)state.departureOpen=false;
      else if(this.view.tab!=='hub'){this.emit('tab',{tab:'hub'});event.stopPropagation();return;}
      else return;
      this.local.revision++;this.render(this.view);event.stopPropagation();return;
    }
    if (event.key === 'Escape' && this.local.battlePanel && !this.modalKey) {
      this.local.battlePanel = ''; this.local.sellConfirm=null; this.local.revision++; this.render(this.view); event.stopPropagation();
      const target = this.root.querySelector('[data-ui-id="battle-build"]'); if (target) target.focus();
      return;
    }
    if (event.key === 'Escape' && this.local.settings) {
      this.local.settings = false;
      if (this.local.settingsPaused) { this.local.settingsPaused = false; if (this.view.paused) this.emit('pause'); }
      this.local.revision++; this.render(this.view); event.stopPropagation();
    }
    if (event.key === 'Tab' && this.modalKey) {
      const controls = this.root.querySelectorAll('.em-modal-layer button:not(:disabled),.em-modal-layer input,.em-modal-layer select,.em-home-reading button:not(:disabled)');
      if (!controls.length) return;
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && this.document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && this.document.activeElement === last) { event.preventDefault(); first.focus(); }
      else if (!this.document.activeElement || !this.document.activeElement.closest('.em-modal-layer,.em-home-reading')) { event.preventDefault(); first.focus(); }
    }
  }
  pointerStart(event) {
    if (event.button !== undefined && event.button !== 0 || this.drag) return;
    if (!this.window.PointerEvent && this.lastTouch && Date.now() - this.lastTouch < 700) return;
    const target = this.closestAction(event.target);
    if (!target || !target.__emberdrag || target.disabled) {
      if (this.local.towerPopover && !(event.target && event.target.closest && event.target.closest('.em-tower-popover'))) {
        this.local.towerPopover = '';
        this.local.revision++;
        if (this.view) this.render(this.view);
      }
      return;
    }
    event.preventDefault(); event.stopPropagation();
    this.beginDrag(target, event.pointerId !== undefined ? event.pointerId : 'mouse', event.clientX, event.clientY);
    if (target.setPointerCapture && event.pointerId !== undefined) {
      try { target.setPointerCapture(event.pointerId); } catch (error) { this.local.captureUnavailable = true; }
    }
  }
  beginDrag(target, id, x, y) {
    this.drag = { target, id, kind: target.__emberdrag.kind, tapLocal: target.__emberdrag.tapLocal || null, startX: x, startY: y, x, y, moved: false, ghost: null };
    if (!this.drag.tapLocal) {
      this.drag.moved = true;
      this.createDragGhost(this.drag.kind, x, y);
      const menu = this.root.querySelector('.em-object-menu');
      if (menu) menu.style.opacity = '0.18';
      this.emit('dragStart', { kind: this.drag.kind, clientX: x, clientY: y, pointerId: id });
    }
  }
  createDragGhost(kind, x, y) {
    const ghost = this.document.createElement('div');
    ghost.className = 'em-drag-ghost';
    if (typeof kind === 'string' && kind.startsWith('fortify:')) {
      const glyphMap = { 'fortify:wall': '墙', 'fortify:damage': '伤', 'fortify:slow': '缓', 'fortify:root': '定' };
      const mark = this.document.createElement('span');
      mark.className = 'em-drag-ghost-glyph';
      mark.textContent = glyphMap[kind] || '工';
      ghost.appendChild(mark);
    } else {
      const img = this.document.createElement('img');
      img.src = this.assetUrl('tower_' + kind + '_lv1');
      img.alt = '';
      ghost.appendChild(img);
    }
    ghost.style.left = x + 'px';
    ghost.style.top = y + 'px';
    this.root.appendChild(ghost);
    if (this.drag) this.drag.ghost = ghost;
  }
  moveDragGhost(x, y) {
    if (!this.drag || !this.drag.ghost) return;
    this.drag.ghost.style.left = x + 'px';
    this.drag.ghost.style.top = y + 'px';
  }
  removeDragGhost() {
    if (!this.drag) return;
    if (this.drag.ghost && this.drag.ghost.parentNode) this.drag.ghost.parentNode.removeChild(this.drag.ghost);
    this.drag.ghost = null;
    const menu = this.root.querySelector('.em-object-menu');
    if (menu) menu.style.opacity = '';
  }
  pointerMove(event) {
    if (!this.drag || this.drag.id !== (event.pointerId !== undefined ? event.pointerId : 'mouse')) return;
    event.preventDefault();
    this.drag.x = event.clientX; this.drag.y = event.clientY;
    if (!this.drag.moved) {
      if (Math.hypot(event.clientX - this.drag.startX, event.clientY - this.drag.startY) < 8) return;
      this.drag.moved = true;
      if (this.local.towerPopover) { this.local.towerPopover = ''; this.local.revision++; }
      this.createDragGhost(this.drag.kind, event.clientX, event.clientY);
      const menu = this.root.querySelector('.em-object-menu');
      if (menu) menu.style.opacity = '0.18';
      this.emit('dragStart', { kind: this.drag.kind, clientX: event.clientX, clientY: event.clientY, pointerId: this.drag.id });
    } else {
      this.moveDragGhost(event.clientX, event.clientY);
      this.emit('dragMove', { kind: this.drag.kind, clientX: event.clientX, clientY: event.clientY, pointerId: this.drag.id });
    }
  }
  pointerEnd(event) {
    if (!this.drag || this.drag.id !== (event.pointerId !== undefined ? event.pointerId : 'mouse')) return;
    this.finishDrag(event.clientX, event.clientY, false);
  }
  touchStart(event) {
    if (this.drag || !event.changedTouches.length) return;
    const target = this.closestAction(event.target);
    if (!target || !target.__emberdrag || target.disabled) return;
    const touch = event.changedTouches[0]; this.lastTouch = Date.now();
    event.preventDefault(); event.stopPropagation();
    this.beginDrag(target, touch.identifier, touch.clientX, touch.clientY);
  }
  touchMove(event) {
    if (!this.drag) return;
    for (let i = 0; i < event.changedTouches.length; i++) {
      const touch = event.changedTouches[i]; if (touch.identifier !== this.drag.id) continue;
      event.preventDefault(); this.drag.x = touch.clientX; this.drag.y = touch.clientY;
      if (!this.drag.moved) {
        if (Math.hypot(touch.clientX - this.drag.startX, touch.clientY - this.drag.startY) < 8) return;
        this.drag.moved = true;
        if (this.local.towerPopover) { this.local.towerPopover = ''; this.local.revision++; }
        this.createDragGhost(this.drag.kind, touch.clientX, touch.clientY);
        const menu = this.root.querySelector('.em-object-menu');
        if (menu) menu.style.opacity = '0.18';
        this.emit('dragStart', { kind: this.drag.kind, clientX: touch.clientX, clientY: touch.clientY, pointerId: touch.identifier });
      } else {
        this.moveDragGhost(touch.clientX, touch.clientY);
        this.emit('dragMove', { kind: this.drag.kind, clientX: touch.clientX, clientY: touch.clientY, pointerId: touch.identifier });
      }
    }
  }
  touchEnd(event) {
    if (!this.drag) return;
    for (let i = 0; i < event.changedTouches.length; i++) { const touch = event.changedTouches[i]; if (touch.identifier === this.drag.id) { this.lastTouch = Date.now(); this.finishDrag(touch.clientX, touch.clientY, false); break; } }
  }
  finishDrag(x, y, cancelled) {
    if (!this.drag) return;
    this.removeDragGhost();
    const drag = this.drag; this.drag = null;
    if (!cancelled && !drag.moved && drag.tapLocal && drag.tapLocal.towerPopover) {
      const next = this.local.towerPopover === drag.tapLocal.towerPopover ? '' : drag.tapLocal.towerPopover;
      this.local.towerPopover = next;
      this.local.battlePanel = '';
      this.local.revision++;
      if (this.view) this.render(this.view);
    } else if (drag.moved) {
      this.emit('dragEnd', { kind: drag.kind, clientX: x, clientY: y, pointerId: drag.id, cancelled: !!cancelled });
    }
    if (drag.target.releasePointerCapture && typeof drag.id === 'number') {
      try { if (drag.target.hasPointerCapture(drag.id)) drag.target.releasePointerCapture(drag.id); } catch (error) { this.local.captureUnavailable = true; }
    }
  }
  cancelDrag() { if (this.drag) this.finishDrag(this.drag.x, this.drag.y, true); }
  destroy() {
    if (this.disposed) return;
    this.cancelDrag(); this.disposed = true;
    this.window.clearTimeout(this.homeNavTimer);this.homeNavTimer=0;
    if(this.layoutFrame)this.window.cancelAnimationFrame(this.layoutFrame);
    this.window.clearTimeout(this.feedbackTimer);
    this.window.clearTimeout(this.statusToastTimer);this.statusToastTimer=0;
    this.layoutFrame=0; this.refreshLayout=null;
    this.disposers.splice(0).forEach(dispose => dispose());
    if (this.motionTimer) { this.window.clearTimeout(this.motionTimer); this.motionTimer = 0; }
    if (this.rewardLayer && this.rewardLayer.parentNode) this.rewardLayer.parentNode.removeChild(this.rewardLayer);
    if (this.root.parentNode) this.root.parentNode.removeChild(this.root);
    if (this.style.parentNode) this.style.parentNode.removeChild(this.style);
    this.view = null; this.command = null; this.assets = null;
  }
}
