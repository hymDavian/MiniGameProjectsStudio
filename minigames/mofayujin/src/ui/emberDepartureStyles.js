/** Full-bleed atlas; only the inventory and long-form reading regions may scroll. */
export const departureStyles = `
.ember-ui .em-departure{position:relative;isolation:isolate;width:100%;height:100%;min-height:0;overflow:hidden;pointer-events:auto;background:#121c25;color:#fff4db}
.em-departure-map-stage{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);overflow:visible}
.em-departure-map-image,.em-departure-map-pending,.em-departure-map-shade{position:absolute;top:0;right:0;bottom:0;left:0;inset:0;width:100%;height:100%;pointer-events:none}
/* The stage is measured at 1427:998, with no crop or deformation. The image and
   all landmark percentages share this stage, including any viewport letterboxing. */
.ember-ui .em-departure-map-image{display:block;max-width:none;object-fit:contain;user-select:none}
.em-departure-map-pending{background:radial-gradient(ellipse at 18% 25%,#284b40,transparent 24%),radial-gradient(ellipse at 20% 76%,#6c5344,transparent 25%),radial-gradient(ellipse at 49% 24%,#34435a,transparent 23%),radial-gradient(ellipse at 50% 72%,#4e355a,transparent 24%),#15262a}
.em-departure-map-shade{background:linear-gradient(90deg,rgba(8,15,19,.12) 45%,rgba(8,15,19,.18) 65%,rgba(8,15,19,.66)),linear-gradient(0deg,rgba(7,14,20,.2),transparent 25%,transparent 78%,rgba(7,14,20,.25))}
.em-departure-map-caption{position:absolute;top:18px;left:20px;max-width:42%;text-shadow:0 2px 8px #081014;pointer-events:none}
.ember-ui .em-departure-eyebrow{margin:0;font-size:10px;line-height:1.4;letter-spacing:2px;color:#d8c398}
.ember-ui .em-departure-map-caption h2{margin:5px 0;font-size:24px;font-weight:600;letter-spacing:4px;line-height:1.2}
.ember-ui .em-departure-caption-note{margin:0;font-size:12px;line-height:1.6;color:#e1dccd}
.em-departure-landmarks{position:absolute;top:0;right:0;bottom:0;left:0;inset:0;pointer-events:none}
.ember-ui .em-departure-pin{position:absolute;width:48px;height:48px;min-width:48px;min-height:48px;margin:0;padding:0;transform:translate(-50%,-50%);border:0;border-image:none;border-radius:50%;background:transparent;color:#fce3a3;box-shadow:none;outline-offset:3px;overflow:visible;pointer-events:auto;touch-action:manipulation}
.ember-ui .em-departure-pin:hover,.ember-ui .em-departure-pin:active:not(:disabled){border:0;border-image:none;background:transparent;transform:translate(-50%,-50%)}
.ember-ui .em-departure-pin[aria-pressed="true"]{outline:none}
.ember-ui .em-departure-pin:focus-visible{outline:2px solid #fff1bd;outline-offset:3px}
.em-departure-pin-core{position:absolute;left:12px;top:12px;width:24px;height:24px;display:flex;align-items:center;justify-content:center;border:1px solid #ebc977;border-radius:50%;background:#49392a;color:#fff3c7;box-shadow:0 0 10px rgba(248,205,106,.7);font-size:14px;line-height:1;z-index:2}
.em-departure-pin-pulse,.em-departure-pin-halo{position:absolute;left:4px;top:4px;width:40px;height:40px;display:block;border:1px solid rgba(255,221,143,.9);border-radius:50%;pointer-events:none}
.em-departure-pin-pulse{animation:ember-departure-pulse 2.8s ease-out infinite}
.em-departure-pin-forest .em-departure-pin-pulse{animation-delay:.7s}.em-departure-pin-library .em-departure-pin-pulse{animation-delay:1.4s}.em-departure-pin-rift .em-departure-pin-pulse{animation-delay:2.1s}
.em-departure-pin-halo{opacity:0;background:rgba(251,216,127,.2);box-shadow:0 0 22px 8px rgba(255,218,126,.36);transition:opacity .2s ease}
.em-departure-pin.is-selected .em-departure-pin-halo{opacity:1}
.em-departure-pin.is-selected .em-departure-pin-core{background:#9b7131;color:#fff9db;border-color:#fff1b6}
.em-departure-pin.is-locked .em-departure-pin-core{background:#29323d;border-color:#bdc1c6;color:#e0e6eb;box-shadow:0 0 8px rgba(187,204,219,.3)}
.em-departure-pin.is-locked .em-departure-pin-pulse{border-color:rgba(202,211,220,.65);animation-duration:4s}
.em-departure-pin.is-locked .em-departure-pin-halo{background:rgba(173,192,211,.12);box-shadow:0 0 22px 8px rgba(174,196,220,.25)}
.em-departure-pin-label{position:absolute;left:50%;top:47px;transform:translateX(-50%);width:max-content;max-width:150px;padding:5px 9px;border:1px solid rgba(212,185,130,.5);border-radius:3px;background:rgba(17,25,29,.88);color:#fff1d3;font-size:13px;line-height:1.2;white-space:nowrap;text-shadow:0 1px 2px #060c12;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.28)}
.em-departure-pin-label small{display:block;margin-top:3px;font-size:10px;font-weight:400;line-height:1.25;color:#d8ccb0}
.em-departure-pin.is-selected .em-departure-pin-label{border-color:#f1d08c;color:#fff7dc;background:rgba(49,39,27,.94)}
@keyframes ember-departure-pulse{0%{transform:scale(.62);opacity:.85}78%,100%{transform:scale(1.65);opacity:0}}
.em-departure-idle{position:absolute;right:3%;top:37%;width:29%;padding:16px 0 16px 16px;border-left:1px solid rgba(235,209,156,.55);text-shadow:0 2px 6px #081014}
.ember-ui .em-departure-idle-title{font-size:18px;line-height:1.5;margin:0 0 8px;letter-spacing:2px;color:#ffedc6}
.ember-ui .em-departure-map-help{margin-top:15px;min-height:40px;border:1px solid rgba(213,189,139,.55);border-image:none;border-radius:3px;background:rgba(20,31,36,.85);padding:7px 9px;font-size:11px;line-height:1.5;font-weight:400;color:#f1e1be}
.ember-ui .em-departure-panel{position:absolute;top:12px;right:12px;bottom:12px;width:calc(35% - 18px);min-height:0;display:flex;flex-direction:column;gap:8px;overflow:hidden;padding:14px;border:1px solid rgba(225,198,142,.7);border-radius:6px;background:linear-gradient(150deg,rgba(33,39,43,.97),rgba(18,26,32,.98));box-shadow:-10px 0 35px rgba(0,0,0,.3),inset 0 0 0 3px rgba(217,187,126,.06);animation:ember-departure-slide .28s ease-out;z-index:3}
@keyframes ember-departure-slide{from{transform:translateX(28px);opacity:0}to{transform:translateX(0);opacity:1}}
.em-departure-panel-head,.em-departure-sheet-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:0 0 auto}
.ember-ui .em-departure-name{font-size:22px;line-height:1.25;letter-spacing:2px;font-weight:600;margin:3px 0 0}
.ember-ui .em-departure-close{flex:0 0 36px;min-width:36px;min-height:36px;width:36px;height:36px;padding:0;border:1px solid rgba(210,192,153,.55);border-image:none;border-radius:50%;background:rgba(33,42,49,.9);font-size:24px;line-height:1;color:#e8d6af;font-weight:400}
.ember-ui .em-departure-preview{display:block;flex:1 1 128px;min-height:36px;height:128px;max-height:190px;width:100%;max-width:100%;object-fit:cover;object-position:center;border:1px solid rgba(197,172,120,.45);border-radius:3px;background:#18212b}
.em-departure-intro-row{display:flex;align-items:flex-start;gap:6px;flex:0 0 auto}
.ember-ui .em-departure-intro{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;flex:1 1 auto;margin:0;height:36px;color:#e7dfce;font-size:12px;line-height:18px}
.ember-ui .em-departure-text-button{flex:0 0 auto;min-width:38px;min-height:36px;padding:3px;border:0;border-image:none;background:transparent;border-radius:2px;color:#efcf8a;font-size:11px;font-weight:400;text-decoration:underline;text-underline-offset:3px}
.em-departure-prep-row{display:flex;gap:8px;flex:0 0 auto}
.ember-ui .em-departure-prep-button{display:flex;flex:1 1 0;flex-direction:column;gap:3px;min-width:0;min-height:53px;margin:0;padding:7px 4px;border:1px solid #7b755e;border-image:none;border-radius:3px;background:rgba(57,62,58,.65);color:#f7ecd2;font-size:12px;line-height:1.25;white-space:nowrap}
.em-departure-prep-button small{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:10px;font-weight:400;color:#cfcdbf}
.ember-ui .em-departure-capacity{flex:0 0 auto;margin:0;font-size:10px;line-height:15px;color:#c9c8bc;white-space:nowrap}
.ember-ui .em-departure-status{flex:0 0 auto;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;height:16px;margin:0;font-size:11px;line-height:16px;color:#b9d0be}
.ember-ui .em-departure-status.is-warning{color:#f1cd96}
.ember-ui .em-departure-start{flex:0 0 auto;width:100%;min-height:44px;margin:0;font-size:14px}
.em-departure-sheet-layer{position:absolute;top:0;right:0;bottom:0;left:0;inset:0;z-index:8;overflow:hidden;pointer-events:auto}
.ember-ui .em-departure-sheet-backdrop{position:absolute;top:0;right:0;bottom:0;left:0;inset:0;display:block;width:100%;height:100%;max-width:none;min-height:0;margin:0;padding:0;border:0;border-image:none;border-radius:0;background:rgba(5,12,17,.7);color:transparent;font-size:0;box-shadow:none;outline-offset:-5px}
.ember-ui .em-departure-sheet-backdrop:active:not(:disabled){transform:none;border:0;border-image:none;background:rgba(5,12,17,.7)}
.ember-ui .em-departure-sheet{position:absolute;top:12px;bottom:12px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:10px;width:580px;max-width:calc(100% - 32px);min-height:0;padding:16px;border:1px solid #b79e6d;border-radius:6px;background:linear-gradient(145deg,#263139,#171f29);box-shadow:0 12px 50px rgba(0,0,0,.55);overflow:hidden}
.ember-ui .em-departure-sheet-head h2{font-size:20px;line-height:1.3;font-weight:600;letter-spacing:2px}
.ember-ui .em-departure-sheet-note{flex:0 0 auto;margin:0;font-size:12px;line-height:18px;color:#d6d4c8}
.ember-ui .em-departure-two-lines{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin:0;font-size:12px;line-height:18px;max-height:36px;color:#c4c9c7}
.ember-ui .em-departure-sheet-done{flex:0 0 auto;align-self:stretch;min-height:44px;margin:0}
.em-departure-heroes{flex:1 1 auto;display:flex;gap:12px;min-height:0;overflow:hidden}
.ember-ui .em-departure-hero-choice{display:flex;flex:1 1 0;flex-direction:column;gap:7px;min-width:0;min-height:0;margin:0;padding:10px 7px;border:1px solid #788278;border-image:none;border-radius:4px;background:#303d42;overflow:hidden;font-size:13px}
.ember-ui .em-departure-hero-choice[aria-pressed="true"]{outline:2px solid #e8cb85;outline-offset:-2px;background:#42504a}
.ember-ui .em-departure-hero-avatar{display:block;flex:1 1 auto;width:100%;height:96px;min-height:28px;max-height:190px;object-fit:contain;background:rgba(11,21,27,.4);border-radius:3px}
.em-departure-hero-choice strong,.em-departure-hero-choice small{flex:0 0 auto;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.em-departure-hero-choice small{font-size:10px;font-weight:400;color:#d3d6cd}
.em-departure .em-home-pager{display:flex;align-items:center;justify-content:center;gap:12px;flex:0 0 auto;min-height:36px;margin:0}
.ember-ui .em-departure .em-home-pager .em-button{min-width:36px;min-height:36px;padding:2px 6px}
.ember-ui .em-departure .em-home-pager .em-note{margin:0!important;font-size:12px;color:#e0d6bc}
.em-departure-hero-summary{flex:0 0 auto;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;align-items:center}
.em-departure-hero-summary>.em-departure-sheet-note{grid-column:1}
.em-departure-hero-summary>.em-departure-two-lines{grid-column:1}
.em-departure-hero-summary>.em-button{grid-column:2;grid-row:1/3}
.em-departure-bag-summary{flex:0 0 auto;display:flex;flex-direction:column;gap:5px}
.ember-ui .em-departure-bag-space{margin:0;font-size:16px;font-weight:600;line-height:22px;color:#efd59c}
.ember-ui .em-departure .em-home-bag-list.em-departure-bag-list{flex:1 1 0;min-height:0;max-height:none;margin:0;padding:3px 5px 3px 0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#9b926e #15212a}
.em-departure-module-row{display:flex;align-items:center;gap:10px;margin-bottom:7px;padding:9px;border:1px solid #596b69;border-radius:4px;background:rgba(42,57,62,.8)}
.em-departure-module-row.is-selected{border-color:#d2b97b;background:rgba(77,76,56,.55)}
.ember-ui .em-departure-module-icon{flex:0 0 42px;width:42px;height:42px;object-fit:contain}
.em-departure-module-identity{flex:1 1 auto;min-width:0}
.ember-ui .em-departure-module-identity h3{font-size:13px;line-height:1.4}
.ember-ui .em-departure-instance{margin:3px 0 0;font-size:10px;line-height:1.35;color:#cbd1c8;overflow-wrap:anywhere}
.ember-ui .em-departure-module-toggle{flex:0 0 auto;min-height:40px;min-width:70px;padding:4px 7px;font-size:11px}
.ember-ui .em-departure-empty{margin:12px;font-size:13px;line-height:1.7;color:#d3d6cd}
.em-departure-bag-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:0 0 auto}
.em-departure-bag-footer>.em-primary{min-width:130px}
.em-departure-info-tabs{display:flex;gap:6px;flex:0 0 auto}
.ember-ui .em-departure-info-tabs .em-button{flex:1 1 0;min-width:0;min-height:40px;padding:4px;font-size:12px}
.em-departure-info-scroll{flex:1 1 0;min-height:0;padding:4px 8px 8px 0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#9b926e #15212a}
.ember-ui .em-departure-reading{margin:8px 0 0;font-size:13px;line-height:1.8;white-space:pre-line;color:#dce0d8;overflow-wrap:anywhere}
.ember-ui .em-departure-reading-title{margin-top:20px;color:#f0d7a3}
.em-departure-unlock{padding:14px 0;border-bottom:1px solid #53615b}
.em-departure-unlock .em-action{margin-top:8px}
.em-departure-unlock .em-note{font-size:12px}
.em-departure button:focus-visible,.em-departure [tabindex]:focus-visible{outline:2px solid #fff0b0;outline-offset:-2px}
@media(max-height:600px){
 .em-departure-map-caption{top:12px;left:16px}
 .ember-ui .em-departure-map-caption h2{font-size:20px;margin:3px 0}
 .ember-ui .em-departure-panel{top:8px;right:8px;bottom:8px;width:calc(35% - 12px);padding:10px;gap:6px}
 .ember-ui .em-departure-name{font-size:19px;letter-spacing:1px}
 .ember-ui .em-departure-panel .em-departure-eyebrow{font-size:9px;letter-spacing:1px}
 .ember-ui .em-departure-preview{flex-basis:88px;max-height:150px}
 .ember-ui .em-departure-sheet{top:8px;bottom:8px;padding:12px;gap:8px}
 .em-departure-heroes{gap:8px}
 .ember-ui .em-departure-hero-choice{padding:7px;gap:5px}
}
@media(max-height:460px){
 .ember-ui .em-departure-panel{padding:8px;gap:4px}
 .ember-ui .em-departure-panel-head{min-height:32px}
 .ember-ui .em-departure-name{font-size:17px}
 .ember-ui .em-departure-panel .em-departure-close{width:30px;height:30px;min-width:30px;min-height:30px;flex-basis:30px}
 .ember-ui .em-departure-preview{flex-basis:50px;min-height:24px;max-height:90px}
 .ember-ui .em-departure-prep-button{min-height:44px;padding:4px 2px;gap:2px;font-size:11px}
 .ember-ui .em-departure-capacity{font-size:9px;line-height:13px}
 .ember-ui .em-departure-status{font-size:10px;height:14px;line-height:14px}
 .ember-ui .em-departure-start{min-height:38px;font-size:12px;padding:3px 6px}
 .ember-ui .em-departure-sheet{gap:5px;padding:10px}
 .ember-ui .em-departure-sheet-head h2{font-size:17px}
 .ember-ui .em-departure-sheet .em-departure-close{width:30px;height:30px;min-width:30px;min-height:30px;flex-basis:30px}
 .ember-ui .em-departure-sheet-note,.ember-ui .em-departure-two-lines{font-size:11px;line-height:15px}
 .ember-ui .em-departure-hero-summary>.em-departure-two-lines{display:none}
 .em-departure-hero-summary>.em-button{grid-row:1}
 .ember-ui .em-departure-hero-choice{gap:3px;padding:5px}
 .ember-ui .em-departure-sheet-done{min-height:38px}
 .em-departure .em-home-pager{min-height:30px}
 .ember-ui .em-departure .em-home-pager .em-button{min-height:30px;min-width:32px}
 .em-departure-module-row{padding:6px;margin-bottom:5px}
}
@media(max-width:760px){
 .ember-ui .em-departure-panel{padding:7px;gap:5px}
 .ember-ui .em-departure-name{font-size:17px;letter-spacing:0}
 .ember-ui .em-departure-panel .em-departure-eyebrow{font-size:8px;letter-spacing:0}
 .ember-ui .em-departure-panel .em-departure-close{width:28px;height:28px;min-width:28px;min-height:28px;flex-basis:28px;font-size:20px}
 .ember-ui .em-departure-capacity{font-size:8px;white-space:normal;line-height:12px}
 .em-departure-prep-row{gap:4px}
 .ember-ui .em-departure-prep-button{font-size:10px;padding:5px 2px}
 .em-departure-prep-button small{font-size:9px}
 .em-departure-pin-label{font-size:11px;padding:4px 6px;max-width:120px}
 .em-departure-pin-label small{font-size:9px}
 .ember-ui .em-departure-idle-title{font-size:15px;letter-spacing:1px}
 .ember-ui .em-departure-idle .em-departure-caption-note{font-size:11px}
 .ember-ui .em-departure-map-help{font-size:10px;padding:5px}
}
@media(max-width:540px) and (orientation:portrait){
 .em-departure-map-caption{left:10px;top:12px;max-width:48%}
 .ember-ui .em-departure-map-caption h2{font-size:17px;letter-spacing:2px}
 .ember-ui .em-departure-map-caption .em-departure-caption-note{font-size:10px}
 .em-departure-map-caption .em-departure-eyebrow{font-size:8px;letter-spacing:1px}
 .ember-ui .em-departure-panel{top:10px;right:6px;bottom:10px;width:calc(35% - 8px);padding:5px;gap:7px}
 .em-departure-panel-head{gap:2px;flex-wrap:wrap}
 .ember-ui .em-departure-name{font-size:15px}
 .ember-ui .em-departure-preview{max-height:155px}
 .em-departure-intro-row{display:block}
 .ember-ui .em-departure-intro{height:36px;font-size:10px}
 .ember-ui .em-departure-text-button{min-height:30px;min-width:34px}
 .em-departure-prep-row{gap:3px}
 .ember-ui .em-departure-prep-button{font-size:9px;min-height:52px}
 .em-departure-prep-button small{font-size:8px;max-width:100%}
 .ember-ui .em-departure-start{font-size:10px;padding:3px 2px;border-width:4px}
 .em-departure-pin-label{top:45px;max-width:94px;font-size:10px;padding:4px}
 .em-departure-pin-label small{font-size:8px}
 .em-departure-pin-library .em-departure-pin-label{top:auto;bottom:45px}
 .em-departure-pin-rift .em-departure-pin-label{left:auto;right:4px;transform:none}
 .em-departure-idle{right:3%;width:29%;padding:8px 0 8px 8px}
 .ember-ui .em-departure-idle-title{font-size:13px}
 .ember-ui .em-departure-sheet{max-width:calc(100% - 16px);padding:10px;gap:8px}
 .em-departure-heroes{gap:5px}
 .ember-ui .em-departure-hero-choice{font-size:11px;padding:5px 3px}
 .em-departure-hero-choice small{font-size:8px}
 .ember-ui .em-departure-module-icon{width:32px;height:32px;flex-basis:32px}
 .em-departure-module-row{gap:6px;padding:6px}
 .ember-ui .em-departure-module-toggle{min-width:60px;padding:3px;font-size:10px}
 .ember-ui .em-departure-info-tabs .em-button{font-size:11px;padding:3px}
}
@media(max-height:380px) and (orientation:landscape){
 .ember-ui .em-departure-panel{padding:6px;gap:3px}
 .em-departure-panel .em-departure-eyebrow{display:none}
 .ember-ui .em-departure-panel-head{min-height:28px}
 .ember-ui .em-departure-panel .em-departure-close{width:28px;height:28px;min-width:28px;min-height:28px;flex-basis:28px}
 .ember-ui .em-departure-preview{min-height:18px;flex-basis:28px}
 .ember-ui .em-departure-intro{height:28px;line-height:14px;font-size:10px}
 .ember-ui .em-departure-text-button{min-height:28px}
 .ember-ui .em-departure-prep-button{min-height:40px;padding:3px 2px}
 .ember-ui .em-departure-status{display:none}
 .ember-ui .em-departure-capacity{line-height:12px}
 .ember-ui .em-departure-start{min-height:36px}
 .em-departure-map-caption .em-departure-caption-note{display:none}
 .ember-ui .em-departure-sheet{gap:4px;padding:8px}
 .em-departure-hero-sheet>.em-departure-sheet-note{display:none}
 .ember-ui .em-departure-hero-avatar{min-height:18px}
}
/* Chrome 60 has no flex gap. Use adjacent-child margins in every flex group;
   grid spacing retains its older grid-gap spelling. No @supports(gap) guesswork. */
.ember-ui .em-departure .em-departure-panel,.ember-ui .em-departure .em-departure-sheet,.ember-ui .em-departure .em-departure-panel-head,.ember-ui .em-departure .em-departure-sheet-head,.ember-ui .em-departure .em-departure-intro-row,.ember-ui .em-departure .em-departure-prep-row,.ember-ui .em-departure .em-departure-prep-button,.ember-ui .em-departure .em-departure-heroes,.ember-ui .em-departure .em-departure-hero-choice,.ember-ui .em-departure .em-departure-bag-summary,.ember-ui .em-departure .em-departure-bag-footer,.ember-ui .em-departure .em-departure-module-row,.ember-ui .em-departure .em-departure-info-tabs,.ember-ui .em-departure .em-home-pager{gap:0}
.ember-ui .em-departure-panel>*+*{margin-top:8px}
.ember-ui .em-departure-sheet>*+*{margin-top:10px}
.em-departure-panel-head>*+*,.em-departure-sheet-head>*+*{margin-left:8px}
.em-departure-intro-row>*+*{margin-left:6px}
.em-departure-prep-row>*+*{margin-left:8px}
.em-departure-prep-button>*+*{margin-top:3px}
.em-departure-heroes>*+*{margin-left:12px}
.ember-ui .em-departure-hero-choice>*+*{margin-top:7px}
.em-departure-hero-summary{grid-gap:4px 8px}
.ember-ui .em-departure-bag-summary>*+*{margin-top:5px}
.em-departure-bag-footer>*+*{margin-left:12px}
.em-departure-module-row>*+*{margin-left:10px}
.em-departure-info-tabs>*+*{margin-left:6px}
.ember-ui .em-departure .em-home-pager>*+*{margin-left:12px!important}
/* Keep real hit targets >=44px even when compact media rules reduce their art. */
.ember-ui .em-departure .em-departure-close{flex:0 0 44px;width:44px;height:44px;min-width:44px;min-height:44px}
.ember-ui .em-departure .em-departure-map-help{min-height:44px}
@media(max-height:600px){
 .ember-ui .em-departure-panel>*+*{margin-top:6px}
 .ember-ui .em-departure-sheet>*+*{margin-top:8px}
 .em-departure-heroes>*+*{margin-left:8px}
 .ember-ui .em-departure-hero-choice>*+*{margin-top:5px}
}
@media(max-height:460px){
 .ember-ui .em-departure-panel>*+*{margin-top:4px}
 .ember-ui .em-departure-sheet>*+*{margin-top:5px}
 .ember-ui .em-departure-hero-choice>*+*{margin-top:3px}
}
@media(max-width:760px){
 .ember-ui .em-departure-panel>*+*{margin-top:5px}
 .em-departure-prep-row>*+*{margin-left:4px}
}
@media(max-width:540px) and (orientation:portrait){
 .ember-ui .em-departure-panel>*+*{margin-top:7px}
 .em-departure-panel-head>*+*{margin-left:2px}
 .em-departure-intro-row>*+*{margin-left:0}
 .em-departure-prep-row>*+*{margin-left:3px}
 .em-departure-heroes>*+*{margin-left:5px}
 .em-departure-module-row>*+*{margin-left:6px}
}
@media(max-height:380px) and (orientation:landscape){
 .ember-ui .em-departure-panel>*+*{margin-top:3px}
 .ember-ui .em-departure-sheet>*+*{margin-top:4px}
}
/* Preview and its short caption share one area instead of adding another row.
   All actions keep their actual 44px hit region, including short landscapes. */
.ember-ui .em-departure-preview-card{position:relative;flex:1 1 90px;min-height:52px;overflow:hidden;border-radius:3px}
.ember-ui .em-departure-preview-card .em-departure-preview{position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;min-height:0;max-height:none;object-fit:cover}
.ember-ui .em-departure-preview-card .em-departure-intro-row{position:absolute;left:0;right:0;bottom:0;min-height:44px;align-items:center;background:linear-gradient(0deg,rgba(12,18,26,.96),rgba(12,18,26,.68));padding-left:5px}
.ember-ui .em-departure-preview-card .em-departure-intro{height:auto;max-height:36px;line-height:16px;font-size:10px}
.ember-ui .em-departure .em-departure-text-button{min-width:44px;min-height:44px}
.ember-ui .em-departure .em-departure-start,.ember-ui .em-departure .em-departure-prep-button,.ember-ui .em-departure .em-departure-sheet-done,.ember-ui .em-departure .em-departure-info-tabs .em-button,.ember-ui .em-departure .em-departure-module-toggle{min-height:44px;flex-shrink:0}
.ember-ui .em-departure .em-home-pager .em-button{width:44px;height:44px;min-width:44px;min-height:44px}
@media(max-height:460px){.ember-ui .em-departure .em-departure-panel{padding:6px}.ember-ui .em-departure .em-departure-panel-head{min-height:44px}.ember-ui .em-departure .em-departure-status{display:none}.ember-ui .em-departure-preview-card{flex-basis:52px}}
/* Hero cards use one horizontal track. Header and footer never compress it
   into a row of labels; no whole-sheet vertical scrolling is introduced. */
.ember-ui .em-departure .em-departure-hero-sheet{width:680px;top:4px;bottom:4px;padding:8px 10px}
.ember-ui .em-departure-hero-sheet .em-departure-sheet-head{min-height:44px;flex:0 0 44px}
.ember-ui .em-departure-hero-sheet .em-departure-sheet-head h2{font-size:17px;letter-spacing:1px}
.ember-ui .em-departure .em-departure-heroes{display:flex;flex:1 1 0;min-height:128px;align-items:stretch;overflow-x:auto;overflow-y:hidden;padding:3px 3px 9px;gap:0;touch-action:pan-x;-webkit-overflow-scrolling:touch;scroll-snap-type:x proximity;scrollbar-width:thin}
.ember-ui .em-departure-heroes::-webkit-scrollbar{height:6px}
.ember-ui .em-departure-heroes::-webkit-scrollbar-thumb{background:#9b926e;border-radius:3px}
.ember-ui .em-departure .em-departure-heroes>.em-departure-hero-choice{display:flex;flex:0 0 184px;width:184px;min-width:184px;min-height:0;max-height:none;align-items:stretch;padding:6px;gap:0;scroll-snap-align:start;touch-action:pan-x}
.ember-ui .em-departure .em-departure-heroes>.em-departure-hero-choice+*{margin-left:12px}
.ember-ui .em-departure .em-departure-hero-choice>.em-departure-hero-avatar{flex:1 1 0;width:100%;height:0;min-height:64px;max-height:none;margin:0;object-fit:contain;object-position:center}
.ember-ui .em-departure .em-departure-hero-choice>strong,.ember-ui .em-departure .em-departure-hero-choice>small{flex:0 0 auto;margin-top:3px;line-height:16px;text-align:center}
.ember-ui .em-departure .em-departure-hero-choice>strong{font-size:13px}
.ember-ui .em-departure .em-departure-hero-choice>small{font-size:10px}
.ember-ui .em-departure-hero-footer{display:flex;flex:0 0 44px;align-items:center;min-height:44px}
.ember-ui .em-departure-hero-footer>.em-departure-sheet-note{display:block;flex:1 1 auto;font-size:11px;line-height:16px}
.ember-ui .em-departure-hero-footer>.em-button{flex:0 0 auto;min-height:44px;margin-left:8px}
.ember-ui .em-departure-hero-footer>.em-departure-sheet-done{width:auto;min-width:110px;align-self:stretch}
@media(max-height:350px) and (orientation:landscape){.ember-ui .em-departure .em-departure-hero-sheet{padding:4px 8px;top:0;bottom:0}.ember-ui .em-departure .em-departure-heroes{min-height:110px}.ember-ui .em-departure .em-departure-hero-choice>.em-departure-hero-avatar{min-height:48px}}
@media(prefers-reduced-motion:reduce){.em-departure-pin-pulse{animation:none;transform:scale(1.05);opacity:.5}.em-departure-pin-halo{transition:none}.em-departure-panel{animation:none}}
`;
