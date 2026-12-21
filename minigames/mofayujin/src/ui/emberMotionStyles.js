/**
 * 反馈动效层：点击涟漪、面板入场、数值弹跳、状态脉冲、受击抖动。
 * 只做表现，不改 DOM 契约；动画节点由 emberUI.js 独立浮层管理，不进 reconcile 树。
 * 全部遵循 prefers-reduced-motion，系统要求减少动效时自动收敛为静态反馈。
 */
export const emberMotionStyles = `
/* ===== 关键帧 ===== */
@keyframes em-tap-ripple{from{transform:scale(.18);opacity:.72}to{transform:scale(2.6);opacity:0}}
@keyframes em-tap-press{0%{transform:translateY(1px) scale(.97)}55%{transform:translateY(0) scale(1.035)}100%{transform:none}}
@keyframes em-panel-in{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:none}}
@keyframes em-card-in{0%{opacity:0;transform:translateY(10px)}70%{opacity:1;transform:translateY(-2px)}100%{opacity:1;transform:none}}
@keyframes em-reward-pop{0%{opacity:0;transform:translate(0,0) scale(.6)}18%{opacity:1;transform:translate(0,-8px) scale(1.16)}32%{transform:translate(0,-3px) scale(1)}100%{opacity:1;transform:translate(0,0) scale(1)}}
@keyframes em-reward-rare{0%,100%{box-shadow:0 3px 16px rgba(255,200,80,.35)}50%{box-shadow:0 4px 26px rgba(255,216,92,.85),0 0 0 3px rgba(255,216,92,.22)}}
@keyframes em-speed-flare{0%{transform:scale(1);filter:brightness(1)}40%{transform:scale(1.14);filter:brightness(1.5)}100%{transform:scale(1);filter:brightness(1)}}
@keyframes em-speed-glow{0%,100%{box-shadow:0 0 0 1px rgba(255,216,92,.55),0 0 10px rgba(255,184,60,.28)}50%{box-shadow:0 0 0 1px rgba(255,216,92,.8),0 0 20px rgba(255,184,60,.6)}}
@keyframes em-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-4px)}40%{transform:translateX(4px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}
@keyframes em-toast-in{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:none}}
@keyframes em-alert-glow{0%,100%{border-color:#b3945c}50%{border-color:#ffd85c;box-shadow:0 0 12px rgba(255,216,92,.22)}}
@keyframes em-node-bloom{0%,100%{box-shadow:0 0 0 0 rgba(255,216,92,0)}50%{box-shadow:0 0 0 6px rgba(255,216,92,.07),0 0 22px rgba(255,216,92,.4)}}
@keyframes em-flash{0%,100%{opacity:0}35%{opacity:.55}}
@keyframes em-bar-sheen{from{transform:translateX(-120%)}to{transform:translateX(320%)}}

/* ===== 点击反馈 ===== */
.ember-ui .em-tap-ripple{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:radial-gradient(circle,rgba(255,240,190,.85),rgba(255,216,92,.25) 55%,transparent 72%);pointer-events:none;z-index:3;animation:em-tap-ripple .5s cubic-bezier(.2,.7,.3,1) forwards}
.ember-ui .em-button.is-tapped:not(:disabled){animation:em-tap-press .2s ease-out}
.ember-ui .em-button:active:not(:disabled){transition:filter .12s ease}
.ember-ui .em-button:focus-visible{animation:em-tap-press .2s ease-out}

/* ===== 阶段切换：面板与卡片错峰入场 ===== */
.ember-ui .em-screen.is-entering>.em-panel,
.ember-ui .em-screen.is-entering>.em-top,
.ember-ui .em-screen.is-entering>.em-bottom{animation:em-panel-in .42s cubic-bezier(.2,.75,.3,1) both}
.ember-ui .em-screen.is-entering>.em-panel:nth-of-type(2){animation-delay:.06s}
.ember-ui .em-screen.is-entering>.em-panel:nth-of-type(3){animation-delay:.12s}
.ember-ui .em-screen.is-entering .em-card,
.ember-ui .em-screen.is-entering .em-choice-cards>.em-panel,
.ember-ui .em-screen.is-entering .em-choice-cards>.em-card{animation:em-card-in .44s cubic-bezier(.2,.75,.3,1) both}
.ember-ui .em-screen.is-entering .em-card:nth-of-type(2n){animation-delay:.05s}
.ember-ui .em-screen.is-entering .em-card:nth-of-type(3n){animation-delay:.1s}

/* ===== 收益漂浮与常显收益 ===== */
.ember-ui .em-reward-float{animation:em-reward-pop .42s cubic-bezier(.2,.8,.3,1) both}
.ember-ui .em-reward-float.is-rare{animation:em-reward-pop .42s cubic-bezier(.2,.8,.3,1) both,em-reward-rare 1.1s ease-in-out .42s infinite}
.ember-ui .em-reward-float .em-tiny-icon{filter:drop-shadow(0 1px 3px rgba(0,0,0,.6))}
.ember-ui [data-ui-id^="harvest-income"]{transition:color .2s ease,transform .2s ease}
.ember-ui [data-ui-id^="harvest-income"]:hover{transform:translateY(-1px)}

/* ===== 倍速换挡 ===== */
.ember-ui .em-scene-speed.is-fast{animation:em-speed-glow 2.2s ease-in-out infinite}
.ember-ui .em-scene-speed.is-shifting{animation:em-speed-flare .34s ease-out}

/* ===== 提示 / 告警 / 数值条 ===== */
.ember-ui .em-message{animation:em-toast-in .28s ease-out both}
.ember-ui .em-message.em-error{animation:em-toast-in .28s ease-out both,em-shake .34s ease-out .16s}
.ember-ui .em-defense-alert.is-fresh{animation:em-alert-glow 1.6s ease-in-out 2}
.ember-ui .em-meter-fill,.ember-ui .em-exp-bar-fill{transition:width .3s cubic-bezier(.3,.8,.3,1),background-color .2s ease}
.ember-ui .em-meter-wrap{position:relative;overflow:hidden}
.ember-ui .em-meter-wrap:after{content:"";position:absolute;top:0;bottom:0;width:28%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.12),transparent);pointer-events:none;animation:em-bar-sheen 3.6s linear infinite}
.ember-ui .em-route-node.is-ready{animation:em-node-bloom 2.4s ease-in-out infinite}
.ember-ui .em-chest-panel .em-emphasis{animation:em-flash 1.6s ease-in-out infinite}

/* ===== 低动效偏好 ===== */
@media (prefers-reduced-motion:reduce){
  .ember-ui .em-tap-ripple,.ember-ui .em-screen.is-entering>*,.ember-ui .em-screen.is-entering .em-card,
  .ember-ui .em-reward-float,.ember-ui .em-message,.ember-ui .em-scene-speed.is-fast,
  .ember-ui .em-scene-speed.is-shifting,.ember-ui .em-meter-wrap:after,.ember-ui .em-route-node.is-ready,
  .ember-ui .em-chest-panel .em-emphasis,.ember-ui .em-defense-alert.is-fresh{animation:none!important}
  .ember-ui .em-meter-fill,.ember-ui .em-exp-bar-fill{transition:none}
}
`;
