/** 英雄远征（探险）界面专属视觉：紧凑生命条、世界地图路线、分区告警仪表。 */
export const emberExploreStyles = `
/* ===== 紧凑生命条：替代被 100% 面板拉伸的贴图 meter ===== */
.ember-ui .em-exp-bar{width:100%}
.ember-ui .em-exp-bar-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin-bottom:5px}
.ember-ui .em-exp-bar-label{font-size:11px;color:var(--pm-ember-muted)}
.ember-ui .em-exp-bar-value{font-size:12px;font-weight:700;color:var(--pm-ember-ink);font-variant-numeric:tabular-nums}
.ember-ui .em-exp-bar-track{position:relative;height:11px;border-radius:7px;background:rgba(8,6,16,.62);border:1px solid #57496e;overflow:hidden;box-shadow:inset 0 1px 3px rgba(0,0,0,.5)}
.ember-ui .em-exp-bar-fill{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#37c79c,#7ff2e4);box-shadow:0 0 8px rgba(127,242,228,.45);transition:width .28s ease}
.ember-ui .em-exp-bar-core .em-exp-bar-value{color:#ffe9a8}
.ember-ui .em-exp-bar-core .em-exp-bar-fill{background:linear-gradient(90deg,#ff6b6b,#ffd85c 52%,#7ff2e4)}
.ember-ui .em-exp-bar-enemy .em-exp-bar-fill{background:linear-gradient(90deg,#c0392b,#ff7b6b)}

/* ===== 远征布局：英雄卡 + 路线图 ===== */
.ember-ui .em-expedition-layout{display:flex;gap:16px;align-items:stretch;flex-wrap:wrap}
.ember-ui .em-hero-card{flex:0 0 200px;max-width:100%;position:relative;overflow:hidden;text-align:center;padding:14px 12px;border:1px solid #6b5a87;border-radius:12px;background:radial-gradient(circle at 50% 18%,rgba(127,242,228,.13),transparent 62%),linear-gradient(165deg,#33294f,#221b39);box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 6px 16px rgba(0,0,0,.4)}
.ember-ui .em-hero-avatar-frame{position:relative;width:92px;height:92px;margin:0 auto 8px;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle,#3d3161,#221b39);border:2px solid var(--pm-ember-warm);box-shadow:0 0 0 4px rgba(255,216,92,.1),0 0 22px rgba(255,216,92,.22)}
.ember-ui .em-hero-avatar{width:78px;height:78px;object-fit:contain;filter:drop-shadow(0 6px 10px rgba(0,0,0,.5))}
.ember-ui .em-hero-name{font-size:15px;font-weight:700;line-height:1.3}
.ember-ui .em-hero-level{display:inline-block;margin-left:6px;font-size:10px;color:#1a1528;background:var(--pm-ember-warm);border-radius:5px;padding:1px 5px;font-weight:800;vertical-align:middle}
.ember-ui .em-hero-role{font-size:11px;color:var(--pm-ember-muted);margin:2px 0 10px}
.ember-ui .em-hero-perks{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:10px}
.ember-ui .em-hero-perk{font-size:10px;color:var(--pm-ember-muted);border:1px solid #5a4b74;border-radius:14px;padding:3px 8px;background:rgba(0,0,0,.2)}
.ember-ui .em-hero-perk.is-ready{color:#12221f;background:var(--pm-ember-accent);border-color:var(--pm-ember-accent);font-weight:700}

/* ===== 世界地图路线 ===== */
.ember-ui .em-route-wrap{flex:1 1 420px;min-width:280px;min-height:238px;position:relative;overflow:hidden;border-radius:12px;border:1px solid #4a3d63;background-color:#1b162c;background-position:center;background-size:cover;background-repeat:no-repeat}
.ember-ui .em-route-wrap:before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,transparent 32%,rgba(13,10,22,.62));pointer-events:none}
.ember-ui .em-route-head{position:absolute;top:10px;left:12px;right:12px;z-index:3;font-size:11px;color:var(--pm-ember-muted);letter-spacing:.4px;display:flex;align-items:center;gap:2px;flex-wrap:wrap}
.ember-ui .em-route-count{color:var(--pm-ember-warm)}
.ember-ui .em-route-shortcut-pill{display:inline-block;margin-left:8px;padding:2px 8px;border:1px solid rgba(255,143,177,.45);border-radius:12px;color:#ff8fb1;background:rgba(255,143,177,.08)}
.ember-ui .em-route{position:absolute;inset:34px 8px 10px}
.ember-ui .em-route-lines{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.ember-ui .em-route-link{fill:none;stroke:#6b5a87;stroke-width:1.6;stroke-dasharray:4 5;opacity:.72;vector-effect:non-scaling-stroke}
.ember-ui .em-route-link.is-live{stroke:var(--pm-ember-warm);stroke-width:2.2;opacity:.95;stroke-dasharray:6 6;animation:em-route-flow 1.1s linear infinite}
@keyframes em-route-flow{to{stroke-dashoffset:-24}}
.ember-ui .em-route-node{position:absolute;transform:translate(-50%,-50%);width:84px;text-align:center;z-index:2;appearance:none;-webkit-appearance:none;border:0;background:transparent;padding:0;font:inherit;color:inherit;pointer-events:auto}
.ember-ui .em-route-node:disabled{cursor:default}
.ember-ui .em-route-node.is-ready:hover .em-route-badge{border-color:#fff0b8;box-shadow:0 0 0 6px rgba(255,216,92,.2),0 0 30px rgba(255,216,92,.7),0 5px 12px rgba(0,0,0,.5)}
.ember-ui .em-route-node.is-ready:active{transform:translate(-50%,-48%)}
.ember-ui .em-route-badge{position:relative;width:58px;height:58px;margin:0 auto;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#463a68,#241d3b);border:2px solid #6b5a87;box-shadow:0 5px 12px rgba(0,0,0,.5),inset 0 0 0 3px rgba(0,0,0,.25)}
.ember-ui .em-route-badge img{width:40px;height:40px;object-fit:contain;filter:drop-shadow(0 3px 4px rgba(0,0,0,.45))}
.ember-ui .em-route-cap{font-size:11px;color:var(--pm-ember-ink);margin-top:5px;line-height:1.25}
.ember-ui .em-route-sub{font-size:9px;color:var(--pm-ember-muted);line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ember-ui .em-route-node.is-done .em-route-badge{filter:grayscale(.7) brightness(.7);border-color:#4d4166}
.ember-ui .em-route-node.is-done .em-route-badge:after{content:"✓";position:absolute;right:-4px;bottom:-4px;width:19px;height:19px;background:var(--pm-ember-accent);color:#12221f;border-radius:50%;font-size:12px;font-weight:800;display:grid;place-items:center;border:2px solid #1b162c}
.ember-ui .em-route-node.is-done .em-route-cap{color:#8f83a5}
.ember-ui .em-route-node.is-ready .em-route-badge{border-color:var(--pm-ember-warm);background:radial-gradient(circle at 35% 30%,#5b4a2e,#3a2f1c);box-shadow:0 0 0 4px rgba(255,216,92,.14),0 0 24px rgba(255,216,92,.42),0 5px 12px rgba(0,0,0,.5);animation:em-route-pulse 1.8s ease-in-out infinite}
@keyframes em-route-pulse{50%{box-shadow:0 0 0 7px rgba(255,216,92,.05),0 0 30px rgba(255,216,92,.6),0 5px 12px rgba(0,0,0,.5)}}
.ember-ui .em-route-node.is-ready .em-route-cap{color:var(--pm-ember-warm);font-weight:700}
.ember-ui .em-route-node-tag{position:absolute;top:-11px;left:50%;transform:translateX(-50%);font-size:9px;color:#1a1528;background:var(--pm-ember-warm);padding:1px 7px;border-radius:10px;white-space:nowrap;font-weight:800;z-index:4}
.ember-ui .em-route-node.is-future .em-route-badge{filter:grayscale(.5) brightness(.55);opacity:.62;border-style:dashed}
.ember-ui .em-route-node.is-future .em-route-cap,.ember-ui .em-route-node.is-future .em-route-sub{opacity:.55}
.ember-ui .em-route-node.is-shortcut .em-route-badge{border-color:#ff8fb1;background:radial-gradient(circle at 35% 30%,#5c3350,#331d2d);box-shadow:0 0 0 3px rgba(255,143,177,.12),0 0 18px rgba(255,143,177,.3)}
.ember-ui .em-route-node.is-shortcut .em-route-cap{color:#ff8fb1}
.ember-ui .em-route-node.is-shortcut.is-ready .em-route-badge{box-shadow:0 0 0 4px rgba(255,143,177,.2),0 0 26px rgba(255,143,177,.55)}
.ember-ui .em-route-hint{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:11px;color:var(--pm-ember-muted)}
.ember-ui .em-hint-bulb{width:20px;height:20px;display:grid;place-items:center;border-radius:50%;background:rgba(127,242,228,.12);color:var(--pm-ember-accent);flex:0 0 auto}
.ember-ui .em-route-hint b{color:var(--pm-ember-ink)}
.ember-ui .em-shortcut-action{margin-top:8px}

/* ===== 战斗房间卡片 ===== */
.ember-ui .em-exp-enemies{margin-top:2px;gap:3px}
.ember-ui .em-exp-enemy{flex:0 1 148px;padding:4px 6px;margin:3px;background:linear-gradient(160deg,#33294f,#231c3a);border:1px solid #5a4b74}
.ember-ui .em-exp-enemy h3{font-size:11px;margin:0 0 3px}
.ember-ui .em-exp-enemy .em-exp-bar-head{margin-bottom:2px}
.ember-ui .em-exp-enemy .em-exp-bar-track{height:7px}
/* 技能按钮不占满整行：原先 flex:1 1 170px 把 primary 边框贴图拉成横贯全屏的橙色巨条 */
.ember-ui .em-room-skill{flex:0 1 auto;min-width:190px;max-width:300px;min-height:44px;font-size:13px}
.ember-ui.em-short .em-room-skill{min-width:160px;font-size:12px}
.ember-ui .em-exp-option{border-color:#6b5a87;background:linear-gradient(160deg,rgba(51,41,79,.9),rgba(35,28,58,.9))}
.ember-ui .em-exp-option .em-emphasis{color:var(--pm-ember-warm)}

/* ===== 分区告警 ===== */
.ember-ui .em-exp-alert{display:block;padding:14px 18px;border-radius:12px;background:linear-gradient(160deg,rgba(46,37,71,.94),rgba(30,24,48,.96));border:1px solid #b3945c;box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 8px 24px rgba(0,0,0,.35)}
.ember-ui .em-alert-head{display:flex;align-items:center;gap:9px;margin-bottom:13px}
.ember-ui .em-alert-icon{width:26px;height:26px;display:grid;place-items:center;background:rgba(127,242,228,.12);border:1px solid rgba(127,242,228,.4);border-radius:8px;font-size:14px}
.ember-ui .em-alert-title{font-size:14px;font-weight:700;color:var(--pm-ember-ink)}
.ember-ui .em-alert-auto{margin-left:auto;font-size:10px;color:var(--pm-ember-accent);border:1px solid rgba(127,242,228,.4);border-radius:12px;padding:2px 9px;background:rgba(127,242,228,.08)}
.ember-ui .em-alert-body{display:flex;align-items:center;gap:22px;flex-wrap:wrap}
.ember-ui .em-alert-core{flex:1 1 210px;min-width:170px}
.ember-ui .em-alert-meta{display:flex;align-items:center;gap:18px;flex:0 1 auto}
.ember-ui .em-alert-gauge{text-align:center;min-width:84px}
.ember-ui .em-gauge-ring{width:46px;height:46px;margin:0 auto 4px;border-radius:50%;display:grid;place-items:center;position:relative;background:conic-gradient(var(--pm-ember-accent) 0 78%,rgba(255,255,255,.08) 78% 100%)}
.ember-ui .em-alert-gauge.is-yellow .em-gauge-ring{background:conic-gradient(var(--pm-ember-warm) 0 62%,rgba(255,255,255,.08) 62% 100%)}
.ember-ui .em-alert-gauge.is-red .em-gauge-ring{background:conic-gradient(#ff6b6b 0 42%,rgba(255,255,255,.08) 42% 100%)}
.ember-ui .em-alert-gauge.is-unknown .em-gauge-ring{background:conic-gradient(#8f83a5 0 30%,rgba(255,255,255,.08) 30% 100%)}
.ember-ui .em-gauge-ring:after{content:"";position:absolute;inset:5px;background:#2e2547;border-radius:50%}
.ember-ui .em-gauge-score{position:relative;z-index:1;font-size:13px;font-weight:800;color:var(--pm-ember-accent)}
.ember-ui .em-alert-gauge.is-yellow .em-gauge-score{color:var(--pm-ember-warm)}
.ember-ui .em-alert-gauge.is-red .em-gauge-score{color:#ff8b8b}
.ember-ui .em-gauge-label{font-size:10px;color:var(--pm-ember-muted)}
.ember-ui .em-gauge-label b{display:block;color:var(--pm-ember-accent);font-size:11px}
.ember-ui .em-alert-gauge.is-yellow .em-gauge-label b{color:var(--pm-ember-warm)}
.ember-ui .em-alert-gauge.is-red .em-gauge-label b{color:#ff8b8b}
.ember-ui .em-alert-threat{text-align:center;min-width:84px}
.ember-ui .em-threat-icon{font-size:22px;line-height:1.2}
.ember-ui .em-threat-label{font-size:10px;color:var(--pm-ember-muted);margin-top:2px}
.ember-ui .em-threat-label b{display:block;color:var(--pm-ember-warm);font-size:12px}
.ember-ui .em-alert-actions{flex:1 1 240px;justify-content:flex-end;gap:8px}
.ember-ui .em-alert-risk{width:100%;grid-column:1/-1;font-size:10px;color:#9286a8;margin-top:2px}

/* ===== 宝箱开启过场 ===== */
.ember-ui .em-chest-caption{font-size:13px;color:var(--pm-ember-warm);margin:2px 0 8px!important}
.ember-ui .em-chest-loot{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.ember-ui .em-chest-loot-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border:1px solid rgba(255,216,92,.45);border-radius:12px;background:rgba(255,216,92,.08);font-size:11px;color:#ffe9bd}
.ember-ui .em-chest-loot-chip .em-tiny-icon{width:18px;height:18px;margin:0}
.ember-ui .em-chest-hint{color:#ffd08f!important}
.ember-ui .em-chest-progress{height:5px;border-radius:5px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:10px}
.ember-ui .em-chest-progress-fill{display:block;height:100%;background:linear-gradient(90deg,#f8b057,#ffe9a8);transition:width .1s linear}

/* ===== 响应式 ===== */
.ember-ui.em-short .em-hero-avatar-frame{width:74px;height:74px}
.ember-ui.em-short .em-hero-avatar{width:62px;height:62px}
.ember-ui.em-short .em-route-wrap{min-height:206px}
.ember-ui.em-short .em-route-badge{width:50px;height:50px}
.ember-ui.em-short .em-route-badge img{width:34px;height:34px}
.ember-ui.em-narrow .em-expedition-layout{gap:10px}
.ember-ui.em-narrow .em-hero-card{flex-basis:100%}
.ember-ui.em-narrow .em-route-wrap{flex-basis:100%;min-height:200px}
.ember-ui.em-narrow .em-alert-meta{gap:10px}
.ember-ui.em-narrow .em-alert-actions{flex-basis:100%;justify-content:flex-start}
`;
