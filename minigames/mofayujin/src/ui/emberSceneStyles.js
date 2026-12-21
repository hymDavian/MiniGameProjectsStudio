/** Scene-first HUD. Safe area belongs to .em-safe; object menus are placed from
 * measured DOM bounds and controller-projected client coordinates, not a camera copy. */
export const emberSceneStyles = `
.ember-ui .em-scene-hud{display:flex;flex:0 0 44px;align-items:center;width:100%;height:44px;min-height:44px;pointer-events:none;margin-bottom:6px}
.ember-ui .em-hud-chip{display:flex;align-items:center;flex:0 1 auto;min-height:36px;margin-right:6px;padding:5px 9px;border:1px solid rgba(152,135,180,.6);border-radius:9px;background:rgba(25,22,41,.83);color:var(--pm-ember-ink);font-size:12px;line-height:1.2;pointer-events:none}
.ember-ui .em-core-chip{width:184px}.ember-ui .em-core-chip .em-meter-wrap{width:auto;flex:1 1 auto}.ember-ui .em-core-chip .em-meter-label{font-size:11px;margin:0 0 3px;white-space:nowrap}.ember-ui .em-core-chip .em-meter{height:8px;padding:0}.ember-ui .em-core-chip .em-meter-track{top:1px;bottom:1px;left:3px;right:3px}.ember-ui .em-core-chip .em-meter-fill{border-radius:2px}
.ember-ui .em-scene-phase{font-size:11px;color:var(--pm-ember-accent);margin-right:9px}.ember-ui .em-wave-chip{flex-direction:column;align-items:flex-start;min-width:68px}.ember-ui .em-wave-chip>span+span{margin-top:2px}.ember-ui .em-ring-chip{white-space:nowrap}.ember-ui .em-ring-chip .em-tiny-icon{width:18px;height:18px}
.ember-ui .em-income-chip{display:flex;align-items:center;gap:2px;white-space:nowrap;border-color:rgba(255,216,92,.5);background:rgba(46,38,24,.9)}
.ember-ui .em-income-label{color:#ffd85c;font-size:11px;font-weight:700;margin-right:3px}
.ember-ui .em-income-currency{display:inline-flex;align-items:center;margin-right:6px;font-weight:700;color:#fff3d0}
.ember-ui .em-income-currency:last-child{margin-right:0}
.ember-ui .em-income-currency .em-tiny-icon{width:16px;height:16px;margin-right:2px}
.ember-ui .em-income-amount{font-variant-numeric:tabular-nums}
.ember-ui.em-narrow .em-income-label{display:none}.ember-ui.em-narrow .em-income-currency{margin-right:3px}.ember-ui.em-narrow .em-income-currency .em-tiny-icon{width:14px;height:14px;margin-right:1px}
.ember-ui.em-short .em-income-chip{padding:3px 6px}
.ember-ui .em-next-wave-chip{flex-direction:column;align-items:flex-start;white-space:nowrap;border-color:rgba(240,174,106,.55)}.ember-ui .em-next-wave-scale{color:#ffd08f;font-weight:700}.ember-ui .em-next-wave-wait{color:#d7d2e8;font-size:11px;margin-top:2px}.ember-ui .em-next-wave-chip.is-final{border-color:rgba(130,224,185,.5)}.ember-ui .em-next-wave-chip.is-final .em-next-wave-scale{color:#9bf0c9}
.ember-ui.em-short .em-next-wave-chip{padding:3px 7px;min-height:34px;font-size:11px}
.ember-ui.em-short .em-battle-wallet{top:46px;font-size:11px;padding:2px 7px}
.ember-ui .em-scene-tools{display:flex;flex:0 0 auto;margin-left:auto;pointer-events:none}.ember-ui .em-scene-tools>.em-button{margin-left:4px}
.ember-ui .em-scene-icon{width:44px;height:44px;min-width:44px;min-height:44px;padding:3px;border-width:4px 5px;font-size:19px}.ember-ui .em-scene-icon .em-tiny-icon{width:22px;height:22px;margin:0}
.ember-ui .em-scene-speed{font-weight:800;font-size:17px;font-variant-numeric:tabular-nums;letter-spacing:-.5px;color:var(--pm-ember-accent,#ffd08f)}
.ember-ui .em-scene-speed.is-fast{background-color:#6b4318;color:#fff3d0;box-shadow:0 0 0 1px rgba(255,216,92,.55),0 0 12px rgba(255,184,60,.35)}
.ember-ui.em-short .em-scene-speed{font-size:15px}
.ember-ui .em-scene-first{display:block;overflow:hidden;pointer-events:none}.ember-ui .em-scene-first>.em-scene-hud{position:absolute;top:0;left:0;margin:0;z-index:3}
.ember-ui .em-scene-first>.em-scene-window{position:absolute;top:50px;right:0;bottom:50px;left:0;min-height:0;pointer-events:none}
.ember-ui .em-scene-objective{position:absolute;top:50px;left:0;max-width:58%;padding:4px 8px;border-radius:7px;background:rgba(25,22,41,.76);pointer-events:none;z-index:2}.ember-ui .em-scene-objective .em-note{font-size:11px;line-height:1.35;margin:0!important}
.ember-ui .em-tutorial-step{position:absolute;top:50px;left:12px;display:flex;align-items:flex-start;gap:7px;max-width:56%;padding:6px 9px;border:1px solid rgba(255,216,92,.5);border-radius:9px;background:rgba(25,22,41,.9);pointer-events:none;z-index:3}
.ember-ui .em-tutorial-badge{flex:0 0 22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--pm-ember-warm,#ffd08f);color:#241d12;font-size:12px;font-weight:700}
.ember-ui .em-tutorial-copy{min-width:0}.ember-ui .em-tutorial-title{display:block;font-size:12px;font-weight:700;line-height:1.25;color:#ffd08f}.ember-ui .em-tutorial-hint{font-size:11px;line-height:1.35;margin:2px 0 0!important}
.ember-ui.em-short .em-tutorial-step{max-width:70%;padding:5px 8px}.ember-ui.em-narrow .em-tutorial-step{max-width:74%}
.ember-ui .em-scene-controls{position:absolute;bottom:0;left:0;right:0;height:44px;display:flex;align-items:flex-end;justify-content:space-between;pointer-events:none;z-index:5}
.ember-ui .em-scene-cluster{display:flex;align-items:center;flex:0 0 auto;pointer-events:none}.ember-ui .em-scene-cluster>.em-button+.em-button{margin-left:5px}
.ember-ui .em-scene-button{min-height:38px;height:38px;padding:3px 9px;border-width:4px 6px;font-size:11.5px;white-space:nowrap}.ember-ui .em-scene-button .em-tiny-icon{width:19px;height:19px;margin-right:3px}
.ember-ui .em-edge-actions{position:absolute;right:0;bottom:50px;display:flex;flex-direction:column;align-items:stretch;max-width:100%;pointer-events:none;z-index:5}.ember-ui .em-edge-actions>.em-button+.em-button{margin-top:5px}.ember-ui .em-edge-actions>.em-button{min-width:70px}
.ember-ui .em-scene-hint{margin:0 8px!important;padding:5px 9px;border-radius:7px;background:rgba(25,22,41,.88);font-size:12px;line-height:1.3;color:var(--pm-ember-ink);text-align:center;pointer-events:none}.ember-ui .em-battle-feedback{position:absolute;bottom:50px;left:50%;transform:translateX(-50%);max-width:70%;white-space:normal}
.ember-ui .em-object-menu{position:absolute;left:0;top:50px;width:280px;max-width:100%;max-height:230px;display:flex;flex-direction:column;border:1px solid var(--pm-ember-edge);border-radius:10px;background:rgba(32,26,48,.97);box-shadow:0 5px 22px rgba(0,0,0,.3);overflow:hidden;pointer-events:auto;z-index:4}
.ember-ui .em-object-head{display:flex;align-items:center;justify-content:space-between;flex:0 0 36px;min-height:36px;padding:0 2px 0 10px;border-bottom:1px solid rgba(152,135,180,.45)}.ember-ui .em-object-head h2{font-size:12px;line-height:1.3;margin:0}.ember-ui .em-object-head>.em-scene-icon{flex:0 0 32px;width:32px;height:32px;min-width:32px;min-height:32px;padding:2px;font-size:15px;border:0;border-image:none;background:transparent;border-radius:8px}
.ember-ui .em-object-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:4px 6px 6px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}.ember-ui .em-object-body>.em-button{width:100%;margin:3px 0}.ember-ui .em-object-body .em-note{font-size:10.5px;line-height:1.35;margin-top:4px!important}.ember-ui .em-object-body>.em-emphasis{font-size:11.5px}.ember-ui .em-object-body .em-materials{font-size:11px}.ember-ui .em-object-body .em-materials>span{margin:2px 6px 2px 0}.ember-ui .em-object-body .em-materials .em-tiny-icon{width:16px;height:16px}
.ember-ui .em-fan-menu{width:300px;max-height:200px}.ember-ui .em-fan-menu .em-object-body{padding:4px 6px 6px}
.ember-ui .em-object-actions{margin:4px -3px 0}.ember-ui .em-object-actions>.em-button{flex:1 1 90px;font-size:11.5px;padding:3px}.ember-ui .em-sell-confirm{margin-top:6px;padding:5px;border:1px solid var(--pm-ember-edge);border-radius:8px}.ember-ui .em-sell-confirm .em-emphasis{font-size:11.5px}.ember-ui .em-sell-confirm .em-button{font-size:11.5px}
.ember-ui .em-object-details{margin-top:4px;border-top:1px solid rgba(152,135,180,.4)}.ember-ui .em-object-details>summary{display:list-item;min-height:34px;padding:7px 4px;font-size:11px;font-weight:700;cursor:pointer;touch-action:manipulation}.ember-ui .em-object-details>summary:focus{outline:2px solid var(--pm-ember-warm);outline-offset:-2px}.ember-ui .em-object-details>.em-materials{padding-bottom:4px}.ember-ui .em-build-extra{margin-top:0}.ember-ui .em-build-extra>summary{padding-top:6px;padding-bottom:6px}.ember-ui .em-drag-tools{display:flex;flex-wrap:wrap;gap:6px;margin:5px 0}
.ember-ui .em-drag-tools>.em-button.em-drag-handle{flex:1 1 64px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:54px;margin:0;padding:4px;font-size:11px;border-radius:8px;cursor:grab}
.ember-ui .em-drag-art{width:28px;height:28px;object-fit:contain;pointer-events:none}
.ember-ui .em-drag-ghost{position:fixed;z-index:999;width:54px;height:54px;transform:translate(-50%,-75%);pointer-events:none;opacity:.85;filter:drop-shadow(0 4px 10px rgba(0,0,0,.65))}
.ember-ui .em-drag-ghost>img{width:100%;height:100%;object-fit:contain}
.ember-ui .em-locked-platform{display:flex;flex-direction:column;gap:6px;padding:4px 4px}
.ember-ui .em-compact-action{width:100%;min-height:38px;height:38px;flex:0 0 auto;font-size:12.5px}
.ember-ui .em-anchor-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}
.ember-ui .em-anchor-chip{flex:1 1 calc(33% - 4px);min-width:80px;min-height:36px;height:36px;padding:3px 7px;font-size:11px;margin:0}.ember-ui .em-collector-links{display:flex;flex-direction:column}.ember-ui .em-collector-links>.em-button{font-size:11.5px;min-height:36px;margin:2px 0}.ember-ui .em-object-collector>.em-button{width:100%;font-size:11.5px;margin-top:4px}.ember-ui .em-object-collector>.em-meter-wrap{margin-top:4px}.ember-ui .em-object-body .em-meter{height:9px;padding:0}.ember-ui .em-object-body .em-meter-track{top:1px;bottom:1px}.ember-ui .em-object-body .em-meter-label{font-size:10.5px}.ember-ui .em-object-body .em-ring-cell{width:25px;height:25px;flex-basis:25px}
.ember-ui .em-effect-detail{display:flex;align-items:flex-start;margin:5px 0}.ember-ui .em-effect-detail>.em-icon{width:34px;height:34px;margin-right:6px}.ember-ui .em-effect-detail>div{flex:1 1 auto}.ember-ui .em-effect-detail .em-emphasis{font-size:12px;margin-bottom:0!important}
.ember-ui.em-short .em-core-chip{width:160px}.ember-ui.em-short .em-hud-chip{margin-right:4px;padding:4px 6px}.ember-ui.em-short .em-scene-button{padding:2px 6px}.ember-ui.em-short .em-object-body{padding-top:4px;padding-bottom:5px}.ember-ui.em-short .em-fan-menu .em-object-body{padding-top:0}.ember-ui.em-short .em-tower-fan{padding-top:2px;padding-bottom:4px}.ember-ui.em-short .em-edge-actions>.em-button+.em-button{margin-top:3px}.ember-ui.em-short .em-dock-tower{width:80px;min-height:80px;height:80px;padding:3px 2px 2px}.ember-ui.em-short .em-dock-card-art{width:30px;height:30px;flex-basis:30px}.ember-ui.em-short .em-dock-tower-art{width:28px;height:28px}.ember-ui.em-short .em-dock-card-role{display:none}.ember-ui.em-short .em-tower-popover{bottom:88px}
.ember-ui.em-narrow .em-hud-chip{margin-right:3px;padding:4px 5px}.ember-ui.em-narrow .em-core-chip{width:130px}.ember-ui.em-narrow .em-scene-phase{display:none}.ember-ui.em-narrow .em-wave-chip{min-width:53px;font-size:11px}.ember-ui.em-narrow .em-ring-chip{font-size:11px}.ember-ui.em-narrow .em-ring-chip .em-tiny-icon{display:none}.ember-ui.em-narrow .em-scene-tools>.em-button{margin-left:2px}.ember-ui.em-narrow .em-scene-hint:not(.em-battle-feedback){display:none}.ember-ui.em-narrow .em-scene-button{padding:2px 5px;font-size:11px}.ember-ui.em-narrow .em-scene-objective{max-width:70%}.ember-ui.em-narrow .em-edge-actions>.em-button{min-width:66px}.ember-ui.em-narrow .em-dock-towers{max-width:68%;gap:4px}.ember-ui.em-narrow .em-dock-tower{width:72px;min-height:74px;height:74px;padding:3px 2px 2px}.ember-ui.em-narrow .em-dock-card-art{width:26px;height:26px;flex-basis:26px}.ember-ui.em-narrow .em-dock-tower-art{width:24px;height:24px}.ember-ui.em-narrow .em-dock-card-name{font-size:10px}.ember-ui.em-narrow .em-dock-card-stats{display:none}.ember-ui.em-narrow .em-tower-popover{bottom:82px}
.ember-ui.em-scene-active>.em-safe>.em-status{position:absolute;right:92px;bottom:50px;width:290px;max-width:45%;max-height:24%;z-index:6;pointer-events:none}.ember-ui.em-scene-active .em-status .em-message{font-size:11px;margin:4px 0 0;padding:5px 8px;pointer-events:none}.ember-ui.em-scene-active .em-status .em-message button{pointer-events:auto}
.ember-ui .em-battle-wallet{position:absolute;top:48px;right:0;left:auto;display:flex;align-items:center;min-height:26px;padding:3px 9px;border:1px solid rgba(152,135,180,.45);border-radius:8px;background:rgba(20,18,31,.88);color:#fff7e8;z-index:5;pointer-events:none;font-size:12px;line-height:20px}
.ember-ui .em-battle-wallet.is-previewing{border-color:#ffd85c;box-shadow:0 0 12px rgba(255,216,92,.25)}
.ember-ui .em-wallet-label{font-size:10px;color:#c7b7d6;margin-right:8px}
.ember-ui .em-battle-currency{display:flex;align-items:center;min-width:48px;margin-right:8px;font-weight:700;white-space:nowrap}
.ember-ui .em-battle-currency:last-child{margin-right:0}
.ember-ui .em-battle-currency .em-tiny-icon{width:18px;height:18px;margin-right:4px}
.ember-ui .em-battle-currency.is-deduct .em-currency-delta{color:#ffd85c;font-size:11px;margin-left:3px;font-weight:700}
.ember-ui .em-battle-currency.is-short .em-currency-delta{color:#ff867c;font-size:11px;margin-left:3px;font-weight:700}
.ember-ui .em-dock-towers{gap:6px;pointer-events:auto;align-items:flex-end;max-width:72%;overflow-x:auto;overflow-y:hidden;padding:2px 2px 0;scrollbar-width:none}
.ember-ui .em-dock-towers::-webkit-scrollbar{display:none}
.ember-ui .em-dock-tower{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:1px;flex:0 0 auto;width:96px;min-height:96px;height:96px;padding:4px 3px 3px;border:1px solid rgba(152,135,180,.7);border-image:none;border-radius:10px;background:linear-gradient(180deg,rgba(48,40,68,.96),rgba(28,23,43,.96));color:#fff7e8;cursor:grab;touch-action:none;box-shadow:0 3px 10px rgba(0,0,0,.35)}
.ember-ui .em-dock-tower[aria-pressed="true"]{border-color:#ffd85c;background:linear-gradient(180deg,rgba(82,64,40,.97),rgba(44,34,24,.97));box-shadow:inset 0 0 0 1px #ffd85c,0 3px 12px rgba(255,200,80,.22)}
.ember-ui .em-dock-tower.is-short{opacity:.62}
.ember-ui .em-dock-card-art{display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex:0 0 36px}
.ember-ui .em-dock-tower-art{width:34px;height:34px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}
.ember-ui .em-dock-card-name{width:100%;font-size:11.5px;font-weight:700;line-height:14px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
.ember-ui .em-dock-card-role{font-size:9.5px;line-height:12px;color:#c9bada;white-space:nowrap;pointer-events:none}
.ember-ui .em-dock-card-cost{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:0 5px;min-height:14px;font-size:10px;font-weight:700;color:#bcf0d3;pointer-events:none}
.ember-ui .em-dock-card-price{display:inline-flex;align-items:center;white-space:nowrap}
.ember-ui .em-dock-card-price .em-tiny-icon{width:13px;height:13px;margin-right:1px}
.ember-ui .em-dock-card-price.is-short{color:#ff9d90}
.ember-ui .em-dock-card-stats{font-size:9px;line-height:11px;color:#a99dbe;white-space:nowrap;pointer-events:none}
.ember-ui .em-fortify-card{border-color:rgba(120,196,214,.55);background:linear-gradient(180deg,rgba(34,48,66,.96),rgba(22,28,44,.96))}
.ember-ui .em-fortify-card[aria-pressed="true"]{border-color:#7ec8f7}
.ember-ui .em-fortify-card-art{position:relative}
.ember-ui .em-fortify-glyph{display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:8px;background:radial-gradient(circle at 40% 35%,rgba(126,200,247,.35),rgba(30,44,66,.9));border:1px solid rgba(126,200,247,.6);color:#d9f0ff;font-size:18px;font-weight:800;text-shadow:0 1px 3px rgba(0,0,0,.6);pointer-events:none}
.ember-ui .em-drag-ghost-glyph{display:flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:10px;background:radial-gradient(circle at 40% 35%,rgba(126,200,247,.4),rgba(24,34,54,.95));border:2px solid #7ec8f7;color:#eaf7ff;font-size:26px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.5)}
.ember-ui .em-tower-popover{position:absolute;left:8px;bottom:104px;width:280px;max-width:calc(100% - 16px);padding:8px;border:1px solid var(--pm-ember-edge);border-radius:10px;background:rgba(28,22,44,.97);box-shadow:0 8px 24px rgba(0,0,0,.45);z-index:6;pointer-events:auto}
.ember-ui .em-tower-pop-head{display:flex;align-items:center;gap:8px}
.ember-ui .em-tower-pop-art{width:38px;height:38px;object-fit:contain;flex:0 0 38px}
.ember-ui .em-tower-pop-copy{flex:1 1 auto;min-width:0}
.ember-ui .em-tower-pop-copy h3{margin:0 0 2px;font-size:13px}
.ember-ui .em-tower-pop-copy .em-note{margin:0!important;font-size:10.5px;line-height:1.3}
.ember-ui .em-pop-tip{margin:4px 0 0!important;font-size:10.5px;color:#d9c6a5}
.ember-ui .em-scene-first .em-scene-objective{top:78px}
.ember-ui .em-object-menu.em-build-picker{width:300px;height:208px;min-height:0}
.ember-ui .em-build-picker .em-object-head h2{flex:1 1 auto;min-width:0}
.ember-ui .em-build-extra-toggle{flex:0 0 auto;height:36px;min-width:80px;padding:3px 6px;border:0;border-image:none;background:none;color:#d9c6a5;font-size:11px}
.ember-ui .em-build-picker:not(.is-extras) .em-object-body{display:block;overflow-y:auto;overflow-x:hidden;padding:4px 6px}
.ember-ui .em-build-bubble{display:flex;flex-direction:column;gap:6px;width:100%;height:100%;min-height:0;min-width:0}
.ember-ui .em-build-types{display:flex;flex:0 0 auto;flex-wrap:wrap;gap:4px;align-content:flex-start}
.ember-ui .em-build-type{display:flex;flex:1 1 calc(18% - 4px);flex-direction:row;align-items:center;justify-content:center;gap:3px;height:34px;min-height:34px;min-width:44px;padding:2px 4px;border:1px solid #756385;border-image:none;border-radius:7px;background:#30293e;font-size:10px;line-height:13px;white-space:nowrap}
.ember-ui .em-build-type .em-build-type-art{width:20px;height:20px;object-fit:contain;max-width:none}
.ember-ui .em-build-type[aria-pressed="true"]{background:#4d4546;border-color:#ffd85c;box-shadow:inset 0 0 0 1px #ffd85c}
.ember-ui .em-build-type:active:not(:disabled){border-image:none;background:#55454a}
.ember-ui .em-build-detail{display:flex;flex:1 1 auto;flex-direction:column;min-width:0;min-height:0;border-top:1px solid #5d506e;padding-top:6px}
.ember-ui .em-build-preview{display:flex;align-items:center;flex:0 0 auto;min-height:34px;min-width:0}
.ember-ui .em-build-preview-art{flex:0 0 32px;width:32px;height:32px;object-fit:contain;margin-right:8px}
.ember-ui .em-build-copy{flex:1 1 auto;min-width:0}
.ember-ui .em-build-copy h3{font-size:13px;line-height:16px}
.ember-ui .em-build-picker .em-build-copy .em-note{font-size:10.5px;line-height:13px;margin-top:2px!important}
.ember-ui .em-build-stats{font-size:10px;line-height:13px;color:#c9bada;margin-top:2px!important}
.ember-ui .em-build-costs{display:flex;flex:0 0 auto;align-items:center;flex-wrap:wrap;min-height:20px;font-size:11px;line-height:16px;margin:3px 0}
.ember-ui .em-build-costs:before{content:'持有 / 所需';font-size:10px;color:#c7b7d6;margin-right:8px}
.ember-ui .em-build-price{display:flex;align-items:center;margin-right:10px;white-space:nowrap;color:#bcf0d3}
.ember-ui .em-build-price .em-tiny-icon{width:16px;height:16px;margin-right:3px}
.ember-ui .em-build-price.is-short{color:#ffb5a8}
.ember-ui .em-build-confirm{flex:0 0 38px;height:38px;min-height:38px;width:100%;font-size:12.5px;padding:3px 8px}
.ember-ui .em-build-picker.is-extras .em-build-extra{margin-top:0;border-top:0}
@media(max-width:700px){.ember-ui .em-build-type{flex-basis:30%}.ember-ui .em-build-preview-art{flex-basis:36px;width:36px;height:36px;margin-right:6px}.ember-ui .em-build-detail{padding-top:5px}.ember-ui .em-build-copy h3{font-size:12px}.ember-ui .em-build-picker .em-build-copy .em-note{font-size:10px}.ember-ui .em-build-costs:before{margin-right:5px}.ember-ui .em-build-price{margin-right:6px}.ember-ui .em-dock-towers{max-width:66%;gap:4px}.ember-ui .em-dock-tower{width:78px;min-height:78px;height:78px;padding:3px 2px 2px}.ember-ui .em-dock-card-art{width:28px;height:28px;flex-basis:28px}.ember-ui .em-dock-tower-art{width:26px;height:26px}.ember-ui .em-dock-card-role,.ember-ui .em-dock-card-stats{display:none}.ember-ui .em-tower-popover{bottom:86px}}
.ember-ui .em-zone-badges{display:flex;align-items:center;margin-left:8px;gap:4px;pointer-events:auto}
.ember-ui .em-zone-chip{min-height:24px;height:24px;padding:0 6px;border:1px solid rgba(152,135,180,.55);border-image:none;border-radius:6px;background:rgba(44,36,64,.85);color:#d7cee6;font-size:10px;line-height:22px;white-space:nowrap}
.ember-ui .em-zone-chip.is-active{border-color:#7eddb4;color:#aaf5d0;background:rgba(28,62,54,.9)}
.ember-ui .em-zone-chip.is-warn{border-color:#ff7a7a;color:#ffb4b4;background:rgba(74,28,36,.9)}
.ember-ui .em-spec-options{display:flex;flex-wrap:wrap;gap:6px;margin-top:5px}
.ember-ui .em-spec-options>.em-button{flex:1 1 120px;font-size:11px;min-height:38px;padding:3px 6px}
.ember-ui .em-gate-panel,.ember-ui .em-hero-station{margin-bottom:6px;padding-bottom:5px;border-bottom:1px solid rgba(152,135,180,.35)}
.ember-ui .em-gate-panel>.em-button{width:100%;margin-top:4px}
.ember-ui .em-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
/* 收益漂浮奖励层：独立于 reconcile 树，挂在 host 上，动画飞向常显收益栏。 */
.em-reward-float-layer{position:fixed;top:0;right:0;bottom:0;left:0;z-index:3;pointer-events:none;overflow:hidden}
.em-reward-float{position:absolute;display:inline-flex;align-items:center;gap:3px;padding:5px 10px;border:1px solid #ffd85c;border-radius:18px;background:linear-gradient(135deg,rgba(78,58,26,.96),rgba(42,32,20,.96));color:#fff3c4;font-size:13px;font-weight:800;white-space:nowrap;box-shadow:0 3px 16px rgba(255,200,80,.35);transform:translate(0,0) scale(1);opacity:1;transition:transform .95s cubic-bezier(.25,.7,.25,1),opacity .95s ease-in;will-change:transform,opacity}
.em-reward-float .em-tiny-icon{width:18px;height:18px;margin:0}
.em-reward-float.is-rare{border-color:#ff9ce0;color:#ffe6fa;background:linear-gradient(135deg,rgba(96,32,74,.96),rgba(46,20,44,.96));box-shadow:0 3px 18px rgba(255,120,210,.45)}
`;
