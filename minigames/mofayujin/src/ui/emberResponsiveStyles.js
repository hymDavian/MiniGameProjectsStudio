/** Container dimensions are set once on resize from the real safe layer, not UA. */
export const emberResponsiveStyles = `
/* Mid-sized windows/tablets: reflow content, never transform-scale hit targets. */
.ember-ui.em-medium{font-size:13px}.ember-ui.em-medium h1{font-size:21px}
.ember-ui.em-medium .em-columns>.em-panel{flex-basis:270px}.ember-ui.em-medium .em-card{flex-basis:165px;padding:10px}
.ember-ui.em-medium .em-hud-cell{margin-right:6px}
.ember-ui.em-narrow .em-top{flex-wrap:wrap}.ember-ui.em-narrow .em-top>.em-materials{width:100%;order:3;margin-top:3px}
.ember-ui.em-narrow .em-brand{flex:1 1 auto}.ember-ui.em-narrow .em-brand h1{font-size:20px}.ember-ui.em-narrow .em-subtitle{display:none}
.ember-ui.em-narrow .em-columns{display:block;margin:0}.ember-ui.em-narrow .em-columns>.em-panel{margin:0 0 10px}
.ember-ui.em-narrow .em-nav>.em-button{flex:0 0 96px}.ember-ui.em-narrow .em-card{flex-basis:150px}
.ember-ui.em-narrow .em-hud{flex-wrap:wrap}.ember-ui.em-narrow .em-hud-cell{flex-basis:38%;margin-bottom:4px}.ember-ui.em-narrow .em-hud>.em-tools{margin-left:auto}
.ember-ui.em-narrow .em-choice-cards{display:block;margin:0}.ember-ui.em-narrow .em-choice-cards>.em-panel,.ember-ui.em-narrow .em-choice-cards>.em-card{margin:8px 0}
.ember-ui.em-narrow .em-build-detail{flex:1 1 auto;min-width:0;padding:4px 0}
.ember-ui.em-narrow .em-footer-meta{display:block}.ember-ui.em-narrow .em-footer-meta>.em-materials{margin-bottom:4px}
.ember-ui.em-narrow .em-skillbar{justify-content:flex-start}.ember-ui.em-narrow .em-bottom{max-height:47%}
.ember-ui.em-narrow .em-defense-alert>*{flex-basis:100%}.ember-ui.em-narrow .em-defense-alert .em-actions{flex-basis:100%}
/* Phone landscape: a compact HUD, a real battle window, one horizontal action row. */
.ember-ui.em-short{font-size:12px}.ember-ui.em-short h1{font-size:18px;letter-spacing:1px}.ember-ui.em-short h3{font-size:14px}
.ember-ui.em-short .em-subtitle{display:none}.ember-ui.em-short .em-top{padding-top:2px;padding-bottom:2px}
.ember-ui.em-short .em-brand>.em-icon{width:32px;height:32px;margin-right:7px}.ember-ui.em-short .em-brand .em-badge{display:none}
.ember-ui.em-short .em-top>.em-materials{font-size:11px}.ember-ui.em-short .em-top>.em-materials .em-tiny-icon{width:18px;height:18px}
.ember-ui.em-short .em-nav{padding:4px 0}.ember-ui.em-short .em-nav>.em-button{font-size:12px;padding:2px 6px;min-height:44px}
.ember-ui.em-short .em-panel{padding:8px 10px}.ember-ui.em-short .em-section-title{font-size:15px;margin-bottom:7px!important}
.ember-ui.em-short .em-content,.ember-ui.em-short .em-run-scroll{padding-top:3px;padding-bottom:7px}
.ember-ui.em-short .em-card{padding:9px}.ember-ui.em-short .em-point-image{height:72px}.ember-ui.em-short .em-hero-portrait{width:90px;height:124px}
.ember-ui.em-short .em-hud{flex-wrap:nowrap;min-height:0}.ember-ui.em-short .em-hud-cell{flex:1 1 100px;margin:0 5px 0 0}
.ember-ui.em-short .em-hud>.em-tools{flex-wrap:nowrap}.ember-ui.em-short .em-hud .em-button{font-size:11px;padding:1px 4px}
.ember-ui.em-short .em-hud .em-button>.em-tiny-icon{width:18px;height:18px}.ember-ui.em-short .em-hud-cell>.em-badge{font-size:10px;padding:0 3px}
.ember-ui.em-short .em-hud-cell>.em-meter-wrap .em-meter-label{font-size:11px}.ember-ui.em-short .em-hud-cell .em-stability{font-size:11px}
.ember-ui.em-short .em-hud-cell .em-light{width:21px;height:21px}.ember-ui.em-short .em-hud-cell>.em-emphasis{font-size:11px;margin-bottom:1px!important}.ember-ui.em-short .em-hud-cell>.em-note{font-size:10px;margin-top:1px!important}
.ember-ui.em-short .em-bottom{max-height:42%;padding:2px 5px;border-top-width:4px;border-bottom-width:6px}
.ember-ui.em-short .em-build-detail{flex:1 1 auto;min-width:0;padding:0 4px}
.ember-ui.em-short .em-build-detail>.em-cost{margin:0}.ember-ui.em-short .em-build-detail>.em-emphasis{font-size:11px;line-height:1.25;margin-bottom:1px!important}
.ember-ui.em-short .em-build-detail .em-actions{margin-top:0}.ember-ui.em-short .em-build-detail .em-button{font-size:11px;padding:0 4px;min-height:36px}
.ember-ui.em-short .em-footer-meta{display:flex}.ember-ui.em-short .em-footer-meta>.em-materials{flex-basis:160px;margin:0;font-size:10px}
.ember-ui.em-short .em-footer-meta .em-tiny-icon{width:16px;height:16px}.ember-ui.em-short .em-footer-meta .em-materials>span{margin:1px 7px 1px 0}
.ember-ui.em-short .em-skillbar{justify-content:flex-end;padding:0}.ember-ui.em-short .em-skillbar>.em-button{font-size:11px;min-height:44px;padding:0 4px;margin-left:4px;border-width:4px 6px}
.ember-ui.em-short .em-skillbar .em-tiny-icon{width:18px;height:18px}.ember-ui.em-short .em-bottom>.em-build-help{display:none}
.ember-ui.em-short .em-battle-space{min-height:56px}.ember-ui.em-short .em-battle-info-body{max-height:100px}.ember-ui.em-short .em-battle-info>summary{font-size:11px;padding:13px 9px}
.ember-ui.em-short .em-slot-dock{bottom:0}.ember-ui.em-short .em-slot-dock>.em-button{padding:1px 4px;margin:0 3px 0 0;font-size:10px;border-width:4px 5px;min-height:44px}
.ember-ui.em-short .em-slot-dock .em-tiny-icon{width:18px;height:18px}.ember-ui.em-short .em-collector{flex-basis:125px;padding:4px 6px}
.ember-ui.em-short .em-illustration{height:82px}.ember-ui.em-short .em-result-illustration{height:auto}.ember-ui.em-short .em-map{min-height:112px;padding:3px 0}.ember-ui.em-short .em-node{min-height:78px}
.ember-ui.em-short .em-defense-alert{padding:3px 7px}.ember-ui.em-short .em-defense-alert>*{margin-top:1px;margin-bottom:1px;font-size:11px}.ember-ui.em-short .em-status{max-height:18%}
.ember-ui.em-short .em-action-footer{padding:2px 5px;border-width:4px 7px 6px}.ember-ui.em-short .em-action-footer>.em-button{min-height:44px;padding:2px 6px;border-width:4px 6px;font-size:12px}.ember-ui.em-short .em-action-footer>.em-start{font-size:14px}.ember-ui.em-short .em-departure-summary{font-size:11px}
.ember-ui.em-short .em-message{padding:4px 8px;font-size:11px}.ember-ui.em-short .em-codex-entry{padding:8px;flex-basis:200px}.ember-ui.em-short .em-codex-icon{width:34px;height:34px}
/* Keep a true 44px hitbox in very narrow/large-text menus; scroll instead of shrinking. */
@media(max-width:380px){.ember-ui .em-card{flex-basis:100%}.ember-ui .em-panel{padding-left:8px;padding-right:8px}.ember-ui .em-tools>.em-button{font-size:12px}.ember-ui .em-field input[type="range"]{width:130px}.ember-ui .em-portrait-art{height:115px;width:90px}}
@media(prefers-reduced-motion:reduce){.ember-ui *{transition:none!important;animation:none!important}}
@media(forced-colors:active){.em-button,.em-panel,.em-card,.em-meter{border:2px solid CanvasText;border-image:none}.em-meter-fill{background:Highlight}.em-button[aria-pressed="true"]{outline:3px solid Highlight}.em-button:disabled{opacity:1}}
`;
