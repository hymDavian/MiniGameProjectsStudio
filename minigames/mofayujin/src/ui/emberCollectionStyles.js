/** Fixed-height collection subpages. No page/list scrolling; complete long copy
 * is opened through homeRead, whose reading overlay is managed by the home UI. */
export const collectionStyles = `
.ember-ui .em-home-module.em-collection{height:100%;min-height:0;min-width:0;overflow:hidden;display:flex;flex-direction:column;gap:8px;pointer-events:auto}
.em-collection .em-collection-head{display:flex;flex:0 0 44px;min-height:44px;align-items:center;justify-content:space-between;gap:10px;padding:0 4px}
.em-collection .em-collection-title{margin:0!important;font-size:18px;line-height:1.2;letter-spacing:1px;color:var(--pm-ember-ink)}
.em-collection .em-collection-modes{display:flex;gap:4px;flex:0 0 auto;align-items:center}
.em-collection .em-collection-modes>.em-button{min-width:48px;min-height:44px;padding:3px 9px;font-size:13px;white-space:nowrap}
.em-collection .em-collection-body{position:relative;flex:1 1 0;min-height:0;min-width:0;overflow:hidden;container-type:size}
.em-collection .em-collection-spread{height:100%;min-height:0;display:grid;grid-template-columns:minmax(0,48fr) minmax(0,52fr);gap:16px}
.em-collection .em-collection-art{position:relative;display:flex;flex-direction:column;min-height:0;min-width:0;height:100%;overflow:hidden;border:0;background:radial-gradient(ellipse at 50% 60%,rgba(116,91,155,.23),transparent 69%)}
.em-collection .em-collection-object{position:relative;display:flex;flex:1 1 0;min-height:0;align-items:center;justify-content:center;padding:10px 18px}
.em-collection .em-collection-focus-image{display:block;width:100%;height:100%;max-height:100%;object-fit:contain;filter:drop-shadow(0 7px 12px rgba(0,0,0,.3))}
.em-collection .em-collection-art-footer{display:flex;flex:0 0 auto;min-height:44px;align-items:center;justify-content:center;gap:8px;padding:0 4px 3px;flex-wrap:wrap}
.em-collection .em-collection-art-footer>.em-emphasis{width:100%;text-align:center;font-size:12px;margin:0!important}
.em-collection .em-collection-detail{height:100%;min-height:0;min-width:0;max-width:none;display:flex;flex-direction:column;gap:8px;padding:14px 16px;background:linear-gradient(105deg,rgba(34,27,49,.92),rgba(34,27,49,.62));border:0;border-left:1px solid rgba(193,164,126,.45);border-radius:0;overflow:hidden}
.em-collection .em-collection-caption{flex:0 0 auto;min-width:0}
.em-collection .em-collection-caption h3{font-size:22px;line-height:1.25;color:var(--pm-ember-ink);overflow-wrap:anywhere}
.em-collection .em-collection-eyebrow{margin:0 0 5px!important;font-size:11px;line-height:1.3;letter-spacing:.6px;color:var(--pm-ember-muted)}
.em-collection .em-collection-copy{display:flex;flex:1 1 0;min-height:0;min-width:0;flex-direction:column;justify-content:center;gap:8px}
.em-collection .em-collection-copy>.em-note,.em-collection .em-collection-copy>.em-emphasis{margin:0!important;font-size:13px;line-height:1.5}
.em-collection .em-collection-summary{overflow-wrap:anywhere}
.em-collection .em-collection-footer{display:flex;flex:0 0 auto;flex-direction:column;gap:5px;padding-top:7px;border-top:1px solid rgba(162,137,175,.28)}
.em-collection .em-collection-inline{display:flex;min-height:44px;gap:6px;align-items:center;justify-content:flex-end}
.em-collection .em-collection-inline>.em-button{flex:1 1 auto;min-height:44px}
.em-collection .em-collection-inline>.em-home-mini{flex:0 0 auto}
.em-collection .em-collection-price{display:flex;min-height:44px;align-items:center;justify-content:space-between;gap:5px}
.em-collection .em-collection-price>.em-note,.em-collection .em-collection-price>.em-emphasis{margin:0!important;line-height:1.35;font-size:12px}
.em-collection .em-collection-price>.em-cost{margin:0;font-size:12px;gap:2px 7px}
.em-collection .em-collection-price .em-cost>span{margin:0;white-space:normal}
.em-collection .em-collection-price .em-tiny-icon{width:19px;height:19px;flex:0 0 19px;margin-right:3px}
.em-collection .em-collection-purchase-row{display:flex;min-height:44px;align-items:center;gap:6px}
.em-collection .em-collection-purchase-row>.em-emphasis{flex:1 1 0;margin:0!important;font-size:12px;line-height:1.35}
.em-collection .em-collection-purchase-row>.em-button{flex:0 0 auto;min-height:44px;padding:3px 7px;font-size:12px}
.em-collection .em-collection-purchase-row>.em-home-mini{flex:0 0 44px}
.em-collection .em-home-mini{flex:0 0 44px;min-width:44px;min-height:44px;padding:2px 4px;font-size:11px}
.em-collection .em-collection-quote{display:grid;grid-template-columns:minmax(0,1fr) minmax(84px,auto);column-gap:8px;row-gap:2px;align-items:center;min-width:0}
.em-collection .em-collection-quote>.em-collection-price{grid-column:1;grid-row:1}
.em-collection .em-collection-quote>.em-note{grid-column:1;grid-row:2;margin:0!important;font-size:11px;line-height:1.3}
.em-collection .em-collection-quote>.em-button{grid-column:2;grid-row:1 / span 2;min-height:44px;max-width:126px;padding:4px 8px;font-size:13px}
.em-collection .em-home-pager{display:flex;min-height:44px;flex:0 0 auto;align-items:center;justify-content:center;gap:7px;margin:0}
.em-collection .em-home-pager>.em-button{flex:0 0 44px;min-width:44px;min-height:44px;padding:2px 5px;font-size:23px;line-height:1}
.em-collection .em-home-pager>p{margin:0!important;font-size:12px;line-height:1.2;color:var(--pm-ember-muted);white-space:nowrap}
.em-collection .em-button:focus-visible{outline:2px solid var(--pm-ember-accent);outline-offset:-3px}
/* A single figure, three intentionally offset numeric slots, and avatar choice.
   These are not inventory items and never imply equipping or unequipping. */
.em-collection .em-hero-chamber{grid-template-columns:minmax(0,50fr) minmax(0,50fr);gap:12px}
.em-collection .em-hero-focus-portrait{position:absolute;top:0;right:5%;bottom:57px;left:5%;inset:0 5% 57px;width:90%;height:calc(100% - 57px);max-width:none;object-fit:contain;object-position:center bottom;pointer-events:none;filter:drop-shadow(0 5px 14px rgba(0,0,0,.35))}
.em-collection .em-hero-equip-orbit{position:absolute;top:0;right:0;bottom:57px;left:0;inset:0 0 57px;pointer-events:none}
.em-collection .em-hero-equipment-slot{position:absolute;width:60px;height:60px;min-width:44px;min-height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:3px;border:1px solid rgba(182,150,108,.6);border-image:none;background:rgba(30,24,45,.89);border-radius:15px;pointer-events:auto;box-shadow:0 3px 12px rgba(0,0,0,.2)}
.em-collection .em-hero-equipment-slot[aria-pressed=true]{border-color:var(--pm-ember-accent);box-shadow:0 0 0 1px var(--pm-ember-accent),0 0 16px rgba(127,242,228,.12)}
.em-collection .em-hero-equipment-slot-0{left:5%;top:16%}.em-collection .em-hero-equipment-slot-1{right:3%;top:39%}.em-collection .em-hero-equipment-slot-2{left:12%;bottom:4%}
.em-collection .em-hero-slot-image{position:absolute;top:3px;right:3px;bottom:3px;left:3px;inset:3px;width:calc(100% - 6px);height:calc(100% - 6px);object-fit:contain;opacity:.45;pointer-events:none}
.em-collection .em-hero-slot-name,.em-collection .em-hero-slot-level{position:relative;z-index:1;font-size:12px;line-height:1.4;text-shadow:0 1px 3px #151020}
.em-collection .em-hero-slot-level{color:var(--pm-ember-accent);font-size:11px}
.em-collection .em-hero-avatars{position:absolute;bottom:0;left:0;right:0;height:54px;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 4px}
.em-collection .em-hero-avatar{position:relative;display:flex;align-items:center;gap:5px;min-height:50px;min-width:44px;flex:0 1 106px;padding:2px 5px;border:1px solid rgba(156,132,173,.55);border-image:none;border-radius:24px;background:rgba(35,28,51,.83);font-size:11px;line-height:1.2;text-align:left}
.em-collection .em-hero-avatar[aria-pressed=true]{border-color:var(--pm-ember-accent);background:rgba(54,67,74,.92)}
.em-collection .em-hero-avatar-image{display:block;width:38px;height:38px;flex:0 0 38px;object-fit:contain;border-radius:50%}
.em-collection .em-hero-avatars>.em-home-pager{gap:2px}.em-collection .em-hero-avatars>.em-home-pager>.em-button{flex-basis:44px}
/* One book spread, not 103 stacked records. The five bookmarks are icon
   navigation; the facing page contains one entry and its own page controls. */
.em-collection .em-book-spread{height:100%;min-height:0;display:grid;grid-template-columns:minmax(0,40fr) minmax(0,60fr);gap:0;border:1px solid rgba(183,155,118,.4);border-radius:7px 14px 14px 7px;background:linear-gradient(90deg,rgba(72,53,52,.73),rgba(42,32,43,.78) 38%,rgba(21,17,31,.95) 40%,rgba(55,41,49,.9) 42%,rgba(47,35,47,.84));box-shadow:inset 0 0 18px rgba(0,0,0,.24)}
.em-collection .em-book-index{min-height:0;min-width:0;display:flex;flex-direction:column;gap:5px;padding:10px 12px 5px 8px}
.em-collection .em-book-index-heading{display:flex;align-items:baseline;justify-content:space-between;gap:6px;flex:0 0 auto}
.em-collection .em-book-index-heading h3{font-size:15px;white-space:nowrap}
.em-collection .em-book-index-heading .em-collection-eyebrow{order:2;font-size:11px;margin:0!important;letter-spacing:0}
.em-collection .em-book-bookmarks{display:flex;flex:1 1 0;min-height:0;min-width:0;align-content:space-evenly;justify-content:space-evenly;align-items:center;gap:4px;flex-wrap:wrap}
.em-collection .em-book-bookmark{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;flex:0 0 29%;min-width:44px;min-height:64px;max-width:114px;padding:3px 2px;border:0;border-image:none;border-bottom:1px solid rgba(200,171,126,.36);background:transparent;font-size:12px;line-height:1.2;border-radius:0}
.em-collection .em-book-bookmark-1,.em-collection .em-book-bookmark-4{transform:translateY(4px)}
.em-collection .em-book-bookmark[aria-pressed=true]{border-bottom:2px solid var(--pm-ember-accent);color:var(--pm-ember-accent);background:radial-gradient(ellipse at center,rgba(127,242,228,.1),transparent 74%)}
.em-collection .em-book-category-icon{width:30px;height:30px;object-fit:contain;margin-bottom:3px}
.em-collection .em-book-category-count{font-size:10px;color:var(--pm-ember-muted);margin-top:3px;font-weight:400}
.em-collection .em-book-record{display:flex;flex-direction:column;height:100%;min-height:0;min-width:0;padding:12px 14px 5px 17px}
.em-collection .em-book-record-focus{display:grid;grid-template-columns:minmax(0,35fr) minmax(0,65fr);gap:12px;align-items:center;flex:1 1 0;min-height:0;min-width:0}
.em-collection .em-book-entry-art{height:100%;min-height:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(203,165,86,.12),transparent 72%)}
.em-collection .em-book-entry-art.is-undiscovered{opacity:.65}
.em-collection .em-book-entry-image{display:block;max-height:100%;height:100%;width:100%;object-fit:contain;padding:5px}
.em-collection .em-book-entry-copy{min-height:0;min-width:0;display:flex;flex-direction:column;gap:9px;align-items:flex-start}
.em-collection .em-book-entry-copy .em-collection-caption h3{font-size:20px}
.em-collection .em-book-entry-copy .em-collection-summary{margin:0!important;font-size:12px;line-height:1.5}
.em-collection .em-book-entry-footer{display:flex;min-height:44px;flex:0 0 auto;align-items:center;justify-content:space-between;gap:6px;border-top:1px solid rgba(177,145,116,.25);padding-top:4px}
.em-collection .em-order-reference{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}
/* Phone landscape keeps controls at 44px. Text is deliberately excerpted in
   the view with an always-reachable full-reading action, never silently cut. */
.ember-ui.em-short .em-home-module.em-collection{gap:4px}
.ember-ui.em-short .em-collection .em-collection-title{font-size:15px}
.ember-ui.em-short .em-collection .em-collection-head{gap:6px;padding:0}
.ember-ui.em-short .em-collection .em-collection-modes{gap:2px}
.ember-ui.em-short .em-collection .em-collection-modes>.em-button{font-size:11px;padding:2px 6px}
.ember-ui.em-short .em-collection .em-collection-detail{gap:5px;padding:7px 10px}
.ember-ui.em-short .em-collection .em-collection-caption h3{font-size:17px}
.ember-ui.em-short .em-collection .em-collection-eyebrow{font-size:10px;margin-bottom:2px!important}
.ember-ui.em-short .em-collection .em-collection-copy{gap:3px}
.ember-ui.em-short .em-collection .em-collection-copy>.em-note,.ember-ui.em-short .em-collection .em-collection-copy>.em-emphasis{font-size:11px;line-height:1.35}
.ember-ui.em-short .em-collection .em-collection-footer{gap:2px;padding-top:3px}
.ember-ui.em-short .em-collection .em-collection-quote{column-gap:4px;grid-template-columns:minmax(0,1fr) minmax(78px,auto)}
.ember-ui.em-short .em-collection .em-collection-quote>.em-button{font-size:11px;padding:2px 5px}
.ember-ui.em-short .em-collection .em-collection-quote>.em-note{font-size:10px;line-height:1.25}
.ember-ui.em-short .em-collection .em-collection-price>.em-note,.ember-ui.em-short .em-collection .em-collection-price>.em-emphasis,.ember-ui.em-short .em-collection .em-collection-price>.em-cost{font-size:10px}
.ember-ui.em-short .em-collection .em-collection-price .em-tiny-icon{width:15px;height:15px;flex-basis:15px}
.ember-ui.em-short .em-collection .em-hero-equipment-slot{width:48px;height:48px;border-radius:12px}
.ember-ui.em-short .em-collection .em-hero-slot-name{font-size:11px}.ember-ui.em-short .em-collection .em-hero-slot-level{font-size:10px}
.ember-ui.em-short .em-collection .em-hero-avatar{padding:2px;min-height:46px;font-size:10px;gap:2px}
.ember-ui.em-short .em-collection .em-hero-avatar-image{width:32px;height:32px;flex-basis:32px}
.ember-ui.em-short .em-collection .em-hero-avatars{height:48px;gap:5px}
.ember-ui.em-short .em-collection .em-hero-focus-portrait{bottom:51px;height:calc(100% - 51px)}
.ember-ui.em-short .em-collection .em-hero-equip-orbit{bottom:51px}
.ember-ui.em-short .em-collection .em-book-index{padding:5px 8px 2px 5px;gap:3px}
.ember-ui.em-short .em-collection .em-book-index-heading h3{font-size:12px}
.ember-ui.em-short .em-collection .em-book-index-heading .em-collection-eyebrow{font-size:10px}
.ember-ui.em-short .em-collection .em-book-bookmark{min-height:44px;padding:1px;font-size:11px}
.ember-ui.em-short .em-collection .em-book-bookmark-1,.ember-ui.em-short .em-collection .em-book-bookmark-4{transform:none}
.ember-ui.em-short .em-collection .em-book-category-icon{width:17px;height:17px;margin-bottom:0}
.ember-ui.em-short .em-collection .em-book-category-count{font-size:9px;margin-top:0}
.ember-ui.em-short .em-collection .em-book-record{padding:6px 8px 2px 11px}
.ember-ui.em-short .em-collection .em-book-record-focus{gap:6px;grid-template-columns:minmax(0,28fr) minmax(0,72fr)}
.ember-ui.em-short .em-collection .em-book-entry-copy{gap:3px}
.ember-ui.em-short .em-collection .em-book-entry-copy .em-collection-caption h3{font-size:15px}
.ember-ui.em-short .em-collection .em-book-entry-copy .em-collection-summary{font-size:11px;line-height:1.35}
.ember-ui.em-short .em-collection .em-book-entry-footer{padding-top:1px}
@container (max-height:210px){
 .em-collection .em-collection-detail{gap:4px;padding:7px 10px}
 .em-collection .em-collection-caption h3{font-size:17px}
 .em-collection .em-collection-copy{gap:3px}
 .em-collection .em-collection-copy>.em-note,.em-collection .em-collection-copy>.em-emphasis{font-size:11px;line-height:1.35}
 .em-collection .em-collection-footer{padding-top:3px;gap:2px}
 .em-collection .em-book-bookmark{min-height:44px;padding:1px;font-size:11px}
 .em-collection .em-book-bookmark-1,.em-collection .em-book-bookmark-4{transform:none}
 .em-collection .em-book-category-icon{width:17px;height:17px;margin-bottom:0}
 .em-collection .em-book-category-count{margin-top:0;font-size:9px}
 .em-collection .em-book-index{padding:5px 8px 2px 5px;gap:3px}
 .em-collection .em-book-index-heading h3{font-size:12px}
 .em-collection .em-book-record{padding:6px 8px 2px 11px}
 .em-collection .em-book-entry-copy{gap:3px}
 .em-collection .em-book-entry-copy .em-collection-caption h3{font-size:15px}
 .em-collection .em-book-entry-copy .em-collection-summary{font-size:11px;line-height:1.35}
 .em-collection .em-book-entry-footer{padding-top:1px}
}
/* Chrome 60 supports grid-gap but not unified/flex gap. Spacing is cosmetic;
   fixed grid columns and real button dimensions remain unchanged. */
@supports not (gap:1px){
 .em-collection .em-collection-spread{grid-gap:16px}
 .em-collection .em-hero-chamber{grid-gap:12px}
 .em-collection .em-book-record-focus{grid-gap:12px}
 .em-collection .em-collection-quote{grid-column-gap:8px;grid-row-gap:2px}
 .em-collection .em-collection-head{margin-bottom:8px}
 .em-collection .em-collection-modes>.em-button+.em-button{margin-left:4px}
 .em-collection .em-collection-copy>*+*{margin-top:6px!important}
 .em-collection .em-collection-detail>.em-collection-copy{margin-top:5px;margin-bottom:5px}
 .em-collection .em-collection-inline>.em-button+.em-button,.em-collection .em-collection-purchase-row>.em-button{margin-left:5px}
 .em-collection .em-collection-price>.em-home-mini{margin-left:5px}
 .em-collection .em-home-pager>.em-button:first-child{margin-right:7px}
 .em-collection .em-home-pager>.em-button:last-child{margin-left:7px}
 .em-collection .em-hero-avatar+.em-hero-avatar{margin-left:6px}
 .em-collection .em-book-bookmark{margin:2px}
 .em-collection .em-book-entry-copy>.em-collection-summary{margin-top:7px!important}
 .em-collection .em-book-entry-footer>.em-home-pager{margin-left:6px}
 .ember-ui.em-short .em-collection .em-collection-head{margin-bottom:4px}
 .ember-ui.em-short .em-collection .em-collection-copy>*+*{margin-top:3px!important}
 .ember-ui.em-short .em-collection .em-book-record-focus{grid-gap:6px}
}
@media(max-width:620px){
 .em-collection .em-collection-spread{gap:6px;grid-template-columns:minmax(0,43fr) minmax(0,57fr)}
 .em-collection .em-collection-title{font-size:14px;letter-spacing:0}
 .em-collection .em-collection-head{gap:4px}
 .em-collection .em-collection-modes>.em-button{padding:2px 4px;font-size:11px;min-width:44px}
 .em-collection .em-collection-detail{padding-left:8px;padding-right:8px}
 .em-collection .em-hero-avatars{gap:3px;padding:0}
 .em-collection .em-hero-avatar{flex-direction:column;justify-content:center;border-radius:16px;font-size:10px;gap:0;padding:1px 3px}
 .em-collection .em-hero-avatar-image{width:28px;height:28px;flex-basis:28px}
 .em-collection .em-hero-equipment-slot-0{left:0}.em-collection .em-hero-equipment-slot-1{right:0}.em-collection .em-hero-equipment-slot-2{left:2%}
 .em-collection .em-book-spread{grid-template-columns:minmax(0,42fr) minmax(0,58fr)}
 .em-collection .em-book-index-heading{flex-wrap:wrap;gap:1px}
 .em-collection .em-book-index-heading .em-collection-eyebrow{font-size:9px}
 .em-collection .em-book-record-focus{grid-template-columns:minmax(0,25fr) minmax(0,75fr);gap:5px}
 .em-collection .em-book-entry-copy .em-collection-caption h3{font-size:15px}
 .em-collection .em-book-entry-copy .em-collection-summary{font-size:11px;line-height:1.35}
 .em-collection .em-collection-quote{grid-template-columns:minmax(0,1fr) 78px;column-gap:4px}
 .em-collection .em-collection-quote>.em-button{font-size:11px;padding:2px 4px}
}
`;
