/** Fixed-height, scene-facing facility and research pages. Long prose is opened
 * through the shared reading layer; neither the page nor its dossier scrolls. */
export const facilityStyles = `
.ember-ui .em-home-module.em-facilities,.ember-ui .em-home-module.em-research{display:flex;align-items:stretch;gap:16px;min-height:0;height:100%;width:100%;overflow:hidden;background:none;border:0;box-shadow:none;pointer-events:none}
.ember-ui .em-facilities .em-home-art-area,.ember-ui .em-research .em-home-art-area{position:relative;flex:1 1 48%;min-width:0;min-height:0;height:100%;overflow:hidden;background:none;border:0;isolation:isolate}
.ember-ui .em-fac-art-stage{position:absolute;inset:10% 10% 13%;display:flex;align-items:center;justify-content:center;pointer-events:none}
.ember-ui .em-fac-art-stage:before{content:"";position:absolute;inset:10%;border-radius:50%;background:radial-gradient(ellipse,rgba(255,205,109,.18),rgba(41,33,50,.12) 54%,transparent 73%);pointer-events:none}
.ember-ui .em-fac-feature-art{position:relative;display:block;width:70%;height:70%;max-width:300px;max-height:290px;object-fit:contain;filter:drop-shadow(0 9px 12px rgba(8,6,16,.5));opacity:.96}
.ember-ui .em-fac-orbit{position:absolute;inset:0 2px 0;pointer-events:none}
.ember-ui .em-fac-orbit .em-fac-orbit-item{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;width:78px;min-width:44px;min-height:68px;padding:3px 4px;border:1px solid rgba(231,205,157,.24);border-image:none;border-radius:38% 43% 34% 41%;background:rgba(27,23,35,.64);box-shadow:0 3px 12px rgba(7,5,14,.2);color:#fff4dc;font-size:12px;line-height:1.25;transform:translateX(-50%);pointer-events:auto;touch-action:manipulation}
.ember-ui .em-fac-orbit .em-fac-orbit-item[aria-pressed="true"]{border-color:#f4d49a;background:rgba(68,51,48,.9);box-shadow:0 0 0 2px rgba(245,209,149,.18),0 5px 14px rgba(7,5,14,.32)}
.ember-ui .em-fac-selector-art{display:block;flex:0 0 auto;width:42px;height:42px;object-fit:contain}
.ember-ui .em-fac-orbit-item>span:last-child{display:block;max-width:100%;white-space:nowrap}
.ember-ui .em-fac-orbit .em-fac-orbit-0{left:16%;top:10px}
.ember-ui .em-fac-orbit .em-fac-orbit-1{left:50%;top:2px}
.ember-ui .em-fac-orbit .em-fac-orbit-2{left:84%;top:20px}
.ember-ui .em-fac-orbit .em-fac-orbit-3{left:85%;top:46%;transform:translate(-50%,-50%)}
.ember-ui .em-fac-orbit .em-fac-orbit-4{left:73%;bottom:32px}
.ember-ui .em-fac-orbit .em-fac-orbit-5{left:38%;bottom:24px}
.ember-ui .em-fac-orbit .em-fac-orbit-6{left:15%;top:55%;transform:translate(-50%,-50%)}
.ember-ui .em-fac-location{position:absolute;right:0;bottom:1px;left:0;margin:0!important;text-align:center;color:#ead4b4;font-size:12px;line-height:20px;letter-spacing:1px;text-shadow:0 1px 4px #120e20;pointer-events:none}
.ember-ui .em-home-detail.em-fac-detail{position:relative;display:flex;flex:1.08 1 52%;flex-direction:column;gap:8px;min-width:0;min-height:0;max-width:560px;height:100%;padding:12px 16px;overflow:hidden;border:0;border-left:1px solid rgba(241,214,167,.38);border-image:none;border-radius:0 18px 18px 0;background:linear-gradient(90deg,rgba(24,20,34,.9),rgba(24,20,34,.74) 85%,rgba(24,20,34,.2));box-shadow:none;pointer-events:auto}
.ember-ui .em-fac-heading{display:flex;flex:0 0 auto;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:0;background:none;border:0}
.ember-ui .em-fac-heading>div{flex:1 1 auto;min-width:0}
.ember-ui .em-fac-heading h2{margin:0;color:#fff1d4;font:700 23px/1.2 Georgia,"Songti SC","Microsoft YaHei",serif;letter-spacing:1px}
.ember-ui .em-fac-note{margin:0!important;color:#d9d0dd;font-size:13px;line-height:1.45;overflow-wrap:break-word;white-space:pre-line}
.ember-ui .em-fac-notice{color:#f3d29b}
.ember-ui .em-fac-heading .em-fac-note{margin-top:3px!important;font-size:12px;line-height:1.3}
.ember-ui .em-fac-detail .em-button{min-width:44px;min-height:44px;padding:6px 10px;border:1px solid rgba(195,169,190,.5);border-image:none;border-radius:8px;background:rgba(65,48,72,.88);color:#fff4e5;font-size:13px;line-height:1.3;box-shadow:none}
.ember-ui .em-fac-detail .em-button[aria-pressed="true"]{border-color:#e9c78d;background:rgba(103,75,64,.8);color:#ffe5b1}
.ember-ui .em-fac-detail .em-primary{border-color:#e4ba78;background:#825c3d;color:#fff5da}
.ember-ui .em-fac-detail .em-button:disabled{opacity:.56}
.ember-ui .em-fac-detail .em-button:focus-visible,.ember-ui .em-fac-orbit .em-button:focus-visible{outline:2px solid #8be8dc;outline-offset:2px}
.ember-ui .em-fac-mode-nav{display:flex;flex:0 0 44px;align-items:stretch;gap:5px;min-height:44px;overflow:visible}
.ember-ui .em-fac-mode-nav>.em-button{flex:1 1 0;padding:6px 7px;white-space:nowrap;background:rgba(36,29,45,.72)}
.ember-ui .em-fac-page{display:flex;flex:1 1 auto;flex-direction:column;justify-content:space-between;gap:8px;min-width:0;min-height:0;overflow:visible;padding:2px 0 0;background:none;border:0}
.ember-ui .em-fac-passage{display:flex;flex:0 0 auto;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.ember-ui .em-fac-passage>.em-fac-note{flex:1 1 auto;min-width:0}
.ember-ui .em-fac-passage>.em-button,.ember-ui .em-fac-heading>.em-button{flex:0 0 auto}
.ember-ui .em-fac-transaction{display:flex;flex:0 0 auto;flex-direction:column;align-items:stretch;gap:5px;margin-top:auto;padding-top:4px;border:0;border-top:1px solid rgba(219,191,164,.19)}
.ember-ui .em-fac-transaction>.em-button{align-self:stretch;width:100%}
.ember-ui .em-fac-detail .em-cost{display:flex;flex-wrap:wrap;align-items:center;gap:3px 12px;min-height:20px;margin:0;padding:0;font-size:12px;line-height:20px;color:#f5dcb4}
.ember-ui .em-fac-detail .em-cost>span{display:inline-flex;align-items:center;gap:3px;white-space:nowrap;margin:0}
.ember-ui .em-fac-detail .em-cost .em-tiny-icon{width:18px;height:18px;object-fit:contain;margin:0}
.ember-ui .em-fac-action-row{display:flex;flex:0 0 auto;align-items:stretch;justify-content:flex-end;gap:6px;min-height:44px}
.ember-ui .em-fac-action-row>.em-button{flex:1 1 auto;min-width:44px;margin:0}
.ember-ui .em-fac-item-line{display:flex;flex:0 0 auto;align-items:center;gap:8px;min-height:48px;min-width:0}
.ember-ui .em-fac-item-line>div:not(.em-home-pager){flex:1 1 auto;min-width:0}
.ember-ui .em-fac-item-line h3{margin:0;font-size:16px;line-height:1.25;color:#fff1d4}
.ember-ui .em-fac-item-art{display:block;flex:0 0 auto;width:52px;height:52px;object-fit:contain}
.ember-ui .em-fac-detail .em-home-pager{display:flex;flex:0 0 auto;align-items:center;gap:3px;margin:0;min-height:44px}
.ember-ui .em-fac-detail .em-home-pager>.em-button{flex:0 0 44px;width:44px;min-width:44px;height:44px;padding:4px;font-size:22px;line-height:1}
.ember-ui .em-fac-detail .em-home-pager>p{margin:0!important;min-width:30px;color:#e7d9bd;text-align:center;font-size:12px;white-space:nowrap}
.ember-ui .em-fac-rewards{display:flex;flex:0 0 auto;align-items:center;justify-content:flex-start;gap:12px;min-height:48px;min-width:0}
.ember-ui .em-fac-reward{display:flex;align-items:center;gap:7px;min-width:0;font-size:15px;color:#fff0cf}
.ember-ui .em-fac-reward .em-fac-item-art{width:42px;height:42px}
.ember-ui .em-fac-links{display:flex;align-items:stretch;gap:7px;min-height:44px}
.ember-ui .em-fac-links>.em-button{flex:1 1 0;min-width:44px}
.ember-ui .em-fac-page>.em-home-mini{align-self:flex-end}
.ember-ui .em-fac-exchange-pair{display:flex;flex:0 0 auto;align-items:center;justify-content:center;gap:8px;min-height:48px}
.ember-ui .em-fac-detail .em-fac-material-choice{display:flex;flex:1 1 0;align-items:center;justify-content:center;gap:6px;min-width:44px;min-height:48px;padding:4px 6px}
.ember-ui .em-fac-choice-art{flex:0 0 auto;width:34px;height:34px;object-fit:contain}
.ember-ui .em-fac-exchange-arrow{flex:0 0 auto;color:#edcd99;font-size:20px}
.ember-ui .em-fac-amounts{display:flex;flex:0 0 auto;align-items:stretch;gap:5px;min-height:44px}
.ember-ui .em-fac-amounts>.em-button{flex:1 1 0;padding:5px 4px;white-space:nowrap}
.ember-ui .em-research-book:before{border:1px solid rgba(239,212,159,.2);border-radius:42% 52% 47% 40%;transform:rotate(-10deg);background:radial-gradient(ellipse,rgba(240,208,142,.14),rgba(40,34,53,.08) 70%)}
.ember-ui .em-research-book .em-fac-feature-art{width:58%;height:58%;max-width:210px;max-height:210px}
.ember-ui .em-research-navigation{display:flex;flex:0 0 44px;align-items:center;justify-content:space-between;gap:7px;min-height:44px}
.ember-ui .em-research-navigation>.em-fac-note{font-size:12px;text-align:right}
.ember-ui .em-research-navigation>.em-research-active{flex:0 1 auto;max-width:62%;font-size:12px;padding:5px 7px}
.ember-ui .em-research-transaction .em-fac-action-row>.em-primary{flex:1 1 auto}
.ember-ui .em-research-transaction #ad-research,.ember-ui .em-research-transaction [data-ui-id="ad-research"]{flex:0 0 auto;min-width:64px}
@media(max-width:900px){
 .ember-ui .em-home-module.em-facilities,.ember-ui .em-home-module.em-research{gap:9px}
 .ember-ui .em-facilities .em-home-art-area,.ember-ui .em-research .em-home-art-area{flex:0.92 1 43%}
 .ember-ui .em-home-detail.em-fac-detail{flex:1.08 1 57%;padding:9px 10px;gap:6px}
 .ember-ui .em-fac-orbit .em-fac-orbit-item{width:68px;min-height:62px}
 .ember-ui .em-fac-selector-art{width:36px;height:36px}
 .ember-ui .em-fac-item-art{width:44px;height:44px}
 .ember-ui .em-fac-item-line{gap:6px}
 .ember-ui .em-fac-detail .em-home-pager{gap:1px}
 .ember-ui .em-fac-detail .em-home-pager>p{min-width:26px}
}
/* Short landscape changes density and uses the same explicit mode/page controls.
 * No operation, text category or navigation target is hidden at a breakpoint. */
@media(max-height:440px){
 .ember-ui .em-home-module.em-facilities,.ember-ui .em-home-module.em-research{gap:8px}
 .ember-ui .em-home-detail.em-fac-detail{padding:6px 9px;gap:4px;border-radius:0 12px 12px 0}
 .ember-ui .em-fac-heading{min-height:44px}
 .ember-ui .em-fac-heading h2{font-size:20px}
 .ember-ui .em-fac-page{gap:4px;padding-top:0}
 .ember-ui .em-fac-note{font-size:12px;line-height:1.35}
 .ember-ui .em-fac-item-line{min-height:44px;gap:5px}
 .ember-ui .em-fac-item-line h3{font-size:14px}
 .ember-ui .em-fac-item-art{width:40px;height:40px}
 .ember-ui .em-fac-transaction{gap:3px;padding-top:3px}
 .ember-ui .em-fac-detail .em-cost{min-height:18px;line-height:18px;gap:2px 9px}
 .ember-ui .em-fac-detail .em-button{padding:5px 7px;font-size:12px}
 .ember-ui .em-fac-orbit .em-fac-orbit-item{width:64px;min-height:58px;padding:2px 3px;font-size:11px}
 .ember-ui .em-fac-selector-art{width:33px;height:33px}
 .ember-ui .em-fac-orbit .em-fac-orbit-0{top:5px}
 .ember-ui .em-fac-orbit .em-fac-orbit-1{top:0}
 .ember-ui .em-fac-orbit .em-fac-orbit-2{top:12px}
 .ember-ui .em-fac-orbit .em-fac-orbit-4{bottom:25px}
 .ember-ui .em-fac-orbit .em-fac-orbit-5{bottom:22px}
 .ember-ui .em-fac-rewards{min-height:44px;gap:9px}
 .ember-ui .em-fac-reward{gap:4px;font-size:13px}
 .ember-ui .em-fac-reward .em-fac-item-art{width:34px;height:34px}
 .ember-ui .em-fac-material-choice{min-height:44px}
 .ember-ui .em-fac-choice-art{width:30px;height:30px}
 .ember-ui .em-fac-location{font-size:11px;letter-spacing:.5px}
}
`;
