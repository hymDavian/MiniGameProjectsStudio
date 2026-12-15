const GAME_CSS = `
:root {
  --cg-gold: #e3b75f;
  --cg-gold-bright: #ffe29a;
  --cg-ink: #0a0d13;
  --cg-panel: #171b26;
  --cg-panel-2: #222838;
  --cg-line: rgba(227, 183, 95, 0.34);
  --cg-line-soft: rgba(255, 240, 210, 0.12);
  --cg-text: #f3ead8;
  --cg-muted: #a9a08d;
  --cg-blue: #73bdff;
  --cg-red: #ff8570;
  --cg-green: #93e3a0;
  --cg-race: #3f7fdd;
  --cg-race-soft: rgba(63, 127, 221, 0.24);
  --cg-safe-left: 0px;
  --cg-safe-right: 0px;
  --cg-safe-bottom: 0px;
  --cg-inset-top: 0px;
  --cg-env-top: 0px;
}
@supports (padding: env(safe-area-inset-bottom, 0px)) {
  :root {
    --cg-inset-top: env(safe-area-inset-top, 0px);
    --cg-env-top: env(safe-area-inset-top, 0px);
    --cg-safe-left: env(safe-area-inset-left, 0px);
    --cg-safe-right: env(safe-area-inset-right, 0px);
    --cg-safe-bottom: env(safe-area-inset-bottom, 0px);
  }
}
* { -webkit-tap-highlight-color: transparent; }
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #05070b;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  color: var(--cg-text);
}
body { overscroll-behavior: none; }
#app {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  justify-content: center;
  align-items: stretch;
  background: #05070b;
}
button { font-family: inherit; }

.cg-root {
  position: relative;
  width: 100%;
  max-width: 560px;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #0b0e15;
  color: var(--cg-text);
  padding-top: var(--cg-inset-top);
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
}
.cg-root button {
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}

/* ---------- 顶部战况 ---------- */
.cg-topbar {
  flex: 0 0 auto;
  position: relative;
  z-index: 20;
  padding: 5px calc(10px + var(--cg-safe-right)) 5px calc(10px + var(--cg-safe-left));
  background: linear-gradient(180deg, rgba(10, 13, 20, 0.98) 0%, rgba(12, 15, 23, 0.86) 100%);
  border-bottom: 1px solid var(--cg-line);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.32);
}
.cg-top-row {
  display: flex;
  align-items: center;
  min-height: 38px;
}
.cg-race-chip {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
}
.cg-emblem {
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  margin-right: 7px;
  border-radius: 50%;
  border: 1px solid var(--cg-gold);
  background: radial-gradient(circle at 34% 28%, rgba(255, 236, 190, 0.32), rgba(20, 24, 34, 0.94) 68%);
  box-shadow: 0 0 10px var(--cg-race-soft), inset 0 0 8px rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  line-height: 1;
}
.cg-race-text { min-width: 0; }
.cg-race-name {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cg-race-sub {
  margin-top: 1px;
  font-size: 9px;
  color: var(--cg-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cg-gold {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  margin: 0 6px;
  padding: 3px 8px 3px 5px;
  border-radius: 14px;
  border: 1px solid rgba(227, 183, 95, 0.4);
  background: rgba(20, 18, 14, 0.85);
}
.cg-gold-coin {
  width: 21px;
  height: 21px;
  border-radius: 50%;
  border: 1px solid #ffe6a0;
  background: radial-gradient(circle at 35% 30%, #fff4c6 0%, #e4b955 52%, #9a6b16 100%);
  color: #3c2a0b;
  font-size: 11px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 6px rgba(255, 210, 110, 0.35);
}
.cg-gold-value {
  margin-left: 5px;
  font-size: 17px;
  font-weight: 800;
  color: var(--cg-gold-bright);
  letter-spacing: 0.5px;
  min-width: 18px;
  text-align: center;
}
.cg-gold-income {
  margin-left: 3px;
  font-size: 9px;
  color: var(--cg-green);
  white-space: nowrap;
}
.cg-pop {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  margin: 0 6px 0 2px;
  padding: 3px 7px;
  border-radius: 14px;
  border: 1px solid rgba(115, 189, 255, 0.32);
  background: rgba(14, 22, 34, 0.85);
  color: #b9d7ff;
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}
.cg-pop-icon { margin-right: 3px; font-size: 11px; line-height: 1; }
.cg-pop-value { color: #e6f2ff; }
.cg-pop.is-full {
  border-color: rgba(255, 170, 120, 0.62);
  color: #ffc7a4;
}
.cg-pop.is-full .cg-pop-value { color: #ffb08a; }
.cg-top-actions { flex: 0 0 auto; display: flex; align-items: center; }
.cg-icon-btn {
  width: 38px;
  height: 38px;
  margin-left: 5px;
  padding: 0;
  border-radius: 10px;
  border: 1px solid var(--cg-line);
  background: linear-gradient(180deg, #2b3242 0%, #181c26 100%);
  color: var(--cg-text);
  font-size: 15px;
  line-height: 1;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 2px 5px rgba(0, 0, 0, 0.3);
}
.cg-icon-btn:active { transform: translateY(1px); background: #141821; }
.cg-hp-row {
  display: flex;
  align-items: flex-end;
  margin-top: 3px;
}
.cg-castle { flex: 1 1 0; min-width: 0; }
.cg-castle.is-enemy { text-align: right; }
.cg-castle-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 9px;
  color: var(--cg-muted);
  line-height: 1.2;
}
.cg-castle.is-enemy .cg-castle-label { flex-direction: row-reverse; }
.cg-castle-bar {
  height: 7px;
  margin-top: 2px;
  border-radius: 4px;
  border: 1px solid rgba(255, 240, 210, 0.15);
  background: #070a10;
  overflow: hidden;
}
.cg-castle-fill {
  height: 100%;
  width: 100%;
  border-radius: 4px;
  background: linear-gradient(90deg, #3b8ef2, #9ad5ff);
  transition: width 0.16s linear;
}
.cg-castle-fill.is-enemy { background: linear-gradient(90deg, #ff9a83, #d44738); }
.cg-timer {
  flex: 0 0 auto;
  width: 52px;
  padding: 0 4px;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  color: var(--cg-gold-bright);
  letter-spacing: 0.5px;
}

/* ---------- 战场 ---------- */
.cg-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  background: #0c1016;
  touch-action: none;
}
.cg-stage canvas { display: block; width: 100%; height: 100%; }
.cg-hint {
  position: absolute;
  z-index: 8;
  left: 50%;
  top: 8px;
  transform: translateX(-50%);
  max-width: calc(100% - 24px);
  padding: 6px 12px;
  border-radius: 14px;
  border: 1px solid rgba(227, 183, 95, 0.4);
  background: rgba(8, 11, 17, 0.82);
  color: #f3e6c8;
  font-size: 10px;
  line-height: 1.5;
  text-align: center;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.25s ease;
}
.cg-hint.is-visible { opacity: 1; }
.cg-alertbar {
  position: absolute;
  z-index: 10;
  left: 50%;
  top: 38px;
  transform: translateX(-50%) translateY(-6px);
  max-width: calc(100% - 26px);
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 176, 110, 0.55);
  background: rgba(24, 14, 10, 0.9);
  color: #ffe3b8;
  font-size: 11px;
  line-height: 1.4;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.cg-alertbar.is-visible { opacity: 1; transform: translateX(-50%) translateY(0); }
.cg-stage.is-shake { animation: cg-shake 0.26s ease; }
@keyframes cg-shake {
  0%, 100% { transform: translate3d(0, 0, 0); }
  25% { transform: translate3d(-3px, 1px, 0); }
  50% { transform: translate3d(3px, -1px, 0); }
  75% { transform: translate3d(-2px, 0, 0); }
}
.cg-mechbar {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
  padding-bottom: 1px;
  overflow-x: auto;
  white-space: nowrap;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.cg-mechbar::-webkit-scrollbar { display: none; }
.cg-mechbar.is-hidden { display: none; }
.cg-mechbar-label {
  flex: 0 0 auto;
  font-size: 10px;
  color: var(--cg-muted);
  letter-spacing: 0.5px;
}
.cg-mechbar-chip {
  flex: 0 0 auto;
  font-size: 10px;
  line-height: 1.6;
  padding: 1px 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 150, 120, 0.42);
  background: rgba(255, 120, 90, 0.12);
  color: #ffd6c2;
}
.cg-toggle { margin-top: 2px; }
.cg-audio-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}
.cg-audio-label {
  flex: 0 0 32px;
  font-size: 11px;
  color: var(--cg-muted);
}
.cg-audio-row input[type="range"] {
  flex: 1 1 auto;
  height: 24px;
  margin: 0;
  accent-color: var(--cg-gold);
}
.cg-result-stars {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin: 4px 0 2px;
}
.cg-result-star {
  font-size: 26px;
  line-height: 1;
  color: rgba(255, 240, 210, 0.18);
}
.cg-result-star.is-on {
  color: #ffd76a;
  text-shadow: 0 0 12px rgba(255, 200, 90, 0.6);
}
.cg-star-hint {
  text-align: center;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--cg-muted);
  margin-bottom: 4px;
}
.cg-task-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cg-task {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 9px;
  border: 1px solid rgba(255, 240, 210, 0.1);
  background: rgba(255, 255, 255, 0.03);
}
.cg-task.is-done {
  border-color: rgba(147, 227, 160, 0.4);
  background: rgba(147, 227, 160, 0.08);
}
.cg-task.is-weekly { border-style: dashed; }
.cg-task-icon {
  flex: 0 0 20px;
  font-size: 14px;
  text-align: center;
}
.cg-task-info {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.cg-task-name {
  font-size: 11.5px;
  color: var(--cg-text);
}
.cg-task-progress {
  font-size: 10px;
  color: var(--cg-muted);
}
.cg-task-state {
  flex: 0 0 auto;
  font-size: 10px;
  color: var(--cg-gold);
}
.cg-task.is-done .cg-task-state { color: var(--cg-green); }
.cg-level-objective {
  margin-top: 6px;
  padding: 6px 9px;
  border-radius: 9px;
  border: 1px solid rgba(255, 214, 106, 0.35);
  background: rgba(255, 214, 106, 0.1);
  font-size: 11px;
  line-height: 1.4;
  color: var(--cg-gold);
}
.cg-mechbar-chip.is-objective {
  border-color: rgba(255, 214, 106, 0.5);
  background: rgba(255, 214, 106, 0.14);
  color: var(--cg-gold);
  font-weight: 600;
}
.cg-deck-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 78vh;
  overflow-y: auto;
}
.cg-deck-slots {
  display: flex;
  gap: 6px;
}
.cg-deck-slot {
  flex: 1 1 0;
  padding: 6px 0;
  border-radius: 8px;
  border: 1px solid rgba(255, 240, 210, 0.18);
  background: rgba(255, 255, 255, 0.04);
  color: var(--cg-muted);
  font-size: 11px;
}
.cg-deck-slot.is-selected {
  border-color: var(--cg-gold);
  color: var(--cg-gold);
  background: rgba(255, 214, 106, 0.12);
}
.cg-deck-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.cg-deck-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 8px;
  border-radius: 9px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: rgba(255, 255, 255, 0.04);
  text-align: left;
  color: var(--cg-text);
}
.cg-deck-card.is-picked {
  border-color: rgba(147, 227, 160, 0.6);
  background: rgba(147, 227, 160, 0.12);
}
.cg-deck-card.is-locked { opacity: 0.45; }
.cg-deck-kind {
  font-size: 9px;
  color: var(--cg-muted);
  letter-spacing: 0.05em;
}
.cg-deck-name {
  font-size: 12px;
  font-weight: 600;
}
.cg-deck-cost {
  font-size: 9.5px;
  color: var(--cg-gold);
}
.cg-deck-hint {
  font-size: 10.5px;
  color: var(--cg-muted);
}
.cg-cloud-status {
  font-size: 10px;
  line-height: 1.4;
  color: var(--cg-muted);
  padding: 2px 2px 0;
}
.cg-help-panel {
  max-height: 82vh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}
.cg-toast {
  position: absolute;
  z-index: 9;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%) translateY(8px);
  max-width: calc(100% - 30px);
  padding: 7px 14px;
  border-radius: 16px;
  border: 1px solid rgba(227, 183, 95, 0.5);
  background: rgba(9, 12, 18, 0.92);
  color: #ffe8b1;
  font-size: 11px;
  line-height: 1.4;
  text-align: center;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.cg-toast.is-visible { opacity: 1; transform: translateX(-50%) translateY(0); }
.cg-toast.is-warn { border-color: rgba(255, 120, 100, 0.6); color: #ffc7b8; }

/* ---------- 手牌区 ---------- */
.cg-cardbar {
  flex: 0 0 auto;
  position: relative;
  z-index: 20;
  background: linear-gradient(180deg, rgba(12, 15, 23, 0.94) 0%, #080b11 100%);
  border-top: 1px solid var(--cg-line);
  padding: 3px calc(6px + var(--cg-safe-right)) 6px calc(6px + var(--cg-safe-left));
  padding-bottom: calc(6px + var(--cg-safe-bottom));
  box-shadow: 0 -6px 20px rgba(0, 0, 0, 0.35);
}
.cg-camrow {
  display: flex;
  align-items: center;
  margin: 0 0 4px 0;
}
.cg-cam-btn {
  flex: 1 1 0;
  min-width: 0;
  height: 34px;
  margin: 0 3px;
  padding: 0 4px;
  border-radius: 9px;
  border: 1px solid rgba(227, 183, 95, 0.22);
  background: linear-gradient(180deg, #232a38 0%, #141822 100%);
  color: #d8cfbc;
  font-size: 10px;
  line-height: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cg-cam-btn:first-child { margin-left: 0; }
.cg-cam-btn:last-child { margin-right: 0; }
.cg-cam-btn:active { background: #10141c; }
.cg-cam-btn.is-help {
  flex: 0 0 36px;
  max-width: 36px;
  font-size: 14px;
  color: var(--cg-gold-bright);
}
.cg-hand {
  display: flex;
  align-items: stretch;
  touch-action: none;
}
.cg-card {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  max-width: 98px;
  height: 108px;
  margin: 0 3px;
  padding: 8px 4px 5px;
  border-radius: 10px;
  border: 1px solid rgba(227, 183, 95, 0.28);
  background:
    radial-gradient(120% 70% at 50% 0%, var(--cg-race-soft) 0%, rgba(20, 24, 34, 0.4) 55%, rgba(12, 15, 22, 0.96) 100%),
    linear-gradient(180deg, #232936 0%, #121620 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 3px 8px rgba(0, 0, 0, 0.35);
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow: hidden;
  touch-action: none;
  transition: transform 0.1s ease, box-shadow 0.15s ease, border-color 0.15s ease;
}
.cg-card:first-child { margin-left: 0; }
.cg-card:last-child { margin-right: 0; }
.cg-card::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 3px;
  background: linear-gradient(90deg, transparent, var(--cg-race), transparent);
  opacity: 0.9;
}
.cg-card:active { transform: scale(0.97); }
.cg-card.is-selected {
  border-color: var(--cg-gold-bright);
  box-shadow: 0 0 0 1px var(--cg-gold-bright), 0 0 16px rgba(255, 220, 140, 0.35), inset 0 0 14px rgba(255, 220, 140, 0.1);
  transform: translateY(-2px);
}
.cg-card.is-disabled { opacity: 0.58; }
.cg-card.is-empty {
  justify-content: center;
  border-style: dashed;
  border-color: rgba(255, 240, 210, 0.2);
  background: rgba(14, 17, 24, 0.8);
}
.cg-card-cost {
  position: absolute;
  top: 5px;
  left: 5px;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  border: 1px solid #ffe6a0;
  background: radial-gradient(circle at 35% 30%, #fff4c6, #d9a83c 62%, #8c6112);
  color: #3a2808;
  font-size: 11px;
  font-weight: 800;
  line-height: 19px;
  text-align: center;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
}
.cg-card-kind {
  position: absolute;
  top: 7px;
  right: 5px;
  padding: 1px 4px;
  border-radius: 5px;
  background: rgba(255, 240, 210, 0.09);
  color: var(--cg-muted);
  font-size: 8px;
  line-height: 1.3;
}
.cg-card-icon {
  margin-top: 11px;
  font-size: 27px;
  line-height: 1;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.5));
}
.cg-card-name {
  margin-top: 4px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--cg-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.cg-card-desc {
  margin-top: 2px;
  font-size: 8px;
  line-height: 1.3;
  color: var(--cg-muted);
  text-align: center;
  max-height: 21px;
  overflow: hidden;
}
.cg-card-refill {
  font-size: 20px;
  line-height: 1;
  color: var(--cg-gold-bright);
}
.cg-card-refill-text {
  margin-top: 5px;
  font-size: 9px;
  color: var(--cg-muted);
  text-align: center;
}
.cg-drag-ghost {
  position: fixed;
  z-index: 300;
  pointer-events: none;
  transform: scale(0.9);
  transform-origin: top left;
  opacity: 0.94;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 220, 140, 0.4);
}
.cg-pointer-dot {
  position: fixed;
  z-index: 302;
  width: 20px;
  height: 20px;
  margin: -10px 0 0 -10px;
  border-radius: 50%;
  border: 2px solid #ffe6a0;
  background: radial-gradient(circle, rgba(255, 250, 220, 0.95) 0 18%, rgba(255, 230, 160, 0.2) 40%, rgba(8, 11, 17, 0.28) 70%);
  box-shadow: 0 0 0 1px rgba(20, 14, 4, 0.55), 0 0 12px rgba(255, 220, 120, 0.85);
  pointer-events: none;
}
.cg-pointer-dot::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 4px;
  height: 4px;
  margin: -2px 0 0 -2px;
  border-radius: 50%;
  background: #fff8dc;
  box-shadow: 0 0 4px #ffe6a0;
}
.cg-pointer-dot::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 1px;
  height: 30px;
  margin-left: -0.5px;
  background: linear-gradient(180deg, rgba(255, 230, 160, 0.85), rgba(255, 230, 160, 0));
  transform: translateY(-100%);
}

/* ---------- 覆盖层 ---------- */
.cg-overlay {
  position: absolute;
  z-index: 60;
  top: var(--cg-inset-top);
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px calc(14px + var(--cg-safe-right)) calc(14px + var(--cg-safe-bottom)) calc(14px + var(--cg-safe-left));
  background: radial-gradient(circle at 50% 18%, rgba(35, 43, 62, 0.975) 0%, rgba(7, 9, 14, 0.997) 62%);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.2s ease;
}
.cg-overlay.is-visible { opacity: 1; visibility: visible; pointer-events: auto; }
.cg-root.is-menu .cg-topbar,
.cg-root.is-menu .cg-cardbar { visibility: hidden; }
.cg-menu-inner {
  width: 100%;
  max-width: 430px;
  max-height: 100%;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding: 4px 2px 12px;
}
.cg-overlay.is-visible .cg-menu-inner { animation: cg-pop 0.24s ease-out; }
.cg-menu-kicker {
  text-align: center;
  font-size: 9px;
  letter-spacing: 3px;
  color: var(--cg-gold);
  text-transform: uppercase;
}
.cg-menu-title {
  margin: 3px 0 0;
  text-align: center;
  font-family: "Songti SC", "STSong", Georgia, serif;
  font-size: 36px;
  line-height: 1.12;
  letter-spacing: 4px;
  color: #ffe3a1;
  text-shadow: 0 2px 0 #6d4b12, 0 0 22px rgba(255, 200, 90, 0.35);
}
.cg-menu-sub {
  margin: 4px 0 12px;
  text-align: center;
  font-size: 10px;
  letter-spacing: 1.5px;
  color: var(--cg-muted);
}
.cg-rule {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 0 10px;
  color: rgba(227, 183, 95, 0.65);
  font-size: 9px;
}
.cg-rule::before, .cg-rule::after {
  content: "";
  flex: 1 1 0;
  height: 1px;
  margin: 0 8px;
  background: linear-gradient(90deg, transparent, rgba(227, 183, 95, 0.5));
}
.cg-rule::after { background: linear-gradient(270deg, transparent, rgba(227, 183, 95, 0.5)); }
.cg-section { margin-bottom: 10px; }
.cg-section-title {
  margin: 0 0 5px 2px;
  font-size: 10px;
  letter-spacing: 1.4px;
  color: #cdbfa5;
}
.cg-section-title b { color: var(--cg-gold-bright); font-weight: 700; }
.cg-races { display: flex; align-items: stretch; }
.cg-race {
  flex: 1 1 0;
  min-width: 0;
  margin: 0 4px;
  padding: 8px 5px 7px;
  border-radius: 12px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: linear-gradient(180deg, rgba(37, 44, 60, 0.96) 0%, rgba(17, 21, 30, 0.96) 100%);
  color: var(--cg-text);
  text-align: center;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
}
.cg-race:first-child { margin-left: 0; }
.cg-race:last-child { margin-right: 0; }
.cg-race.is-selected {
  border-color: var(--cg-gold-bright);
  box-shadow: 0 0 0 1px rgba(255, 226, 154, 0.75), 0 0 16px rgba(255, 210, 110, 0.2), inset 0 0 18px rgba(255, 210, 110, 0.09);
  transform: translateY(-2px);
}
.cg-race-emblem { font-size: 24px; line-height: 1; }
.cg-race-name { margin-top: 3px; font-size: 13px; font-weight: 800; letter-spacing: 1px; }
.cg-race-faction { margin-top: 1px; font-size: 8px; color: var(--cg-gold); }
.cg-race-blurb { margin-top: 4px; font-size: 8px; line-height: 1.35; color: var(--cg-muted); min-height: 22px; }
.cg-race-units { margin-top: 4px; font-size: 8px; color: rgba(255, 236, 190, 0.62); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cg-two-col { display: flex; }
.cg-two-col .cg-section { flex: 1 1 0; min-width: 0; }
.cg-two-col .cg-section:first-child { margin-right: 8px; }
.cg-maps { display: flex; }
.cg-map {
  flex: 1 1 0;
  min-width: 0;
  margin: 0 3px;
  padding: 7px 6px;
  border-radius: 10px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: linear-gradient(135deg, var(--cg-map-a, #2c3a26) 0%, var(--cg-map-b, #11151d) 100%);
  color: var(--cg-text);
  text-align: left;
  position: relative;
  overflow: hidden;
}
.cg-map:first-child { margin-left: 0; }
.cg-map:last-child { margin-right: 0; }
.cg-map.is-selected {
  border-color: var(--cg-gold-bright);
  box-shadow: 0 0 0 1px rgba(255, 226, 154, 0.65), inset 0 0 16px rgba(255, 255, 255, 0.08);
}
.cg-map-name { font-size: 11px; font-weight: 700; letter-spacing: 0.5px; }
.cg-map-sub { margin-top: 2px; font-size: 8px; color: rgba(255, 245, 220, 0.7); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cg-map-tag {
  display: inline-block;
  margin-top: 4px;
  padding: 1px 5px;
  border-radius: 7px;
  background: rgba(6, 8, 12, 0.55);
  border: 1px solid rgba(255, 240, 210, 0.16);
  font-size: 8px;
  color: #ffe7ad;
}
.cg-diffs { display: flex; }
.cg-diff {
  flex: 1 1 0;
  min-width: 0;
  margin: 0 2px;
  padding: 6px 2px;
  border-radius: 8px;
  border: 1px solid rgba(255, 240, 210, 0.13);
  background: rgba(22, 27, 38, 0.9);
  color: #cabfa8;
  font-size: 10px;
  line-height: 1.25;
}
.cg-diff:first-child { margin-left: 0; }
.cg-diff:last-child { margin-right: 0; }
.cg-diff b { display: block; font-size: 11px; color: var(--cg-text); }
.cg-diff.is-selected {
  border-color: var(--cg-gold);
  background: linear-gradient(180deg, rgba(108, 82, 34, 0.6), rgba(47, 35, 14, 0.75));
  color: #ffe6b0;
}
.cg-diff.is-selected b { color: #ffe8b4; }
.cg-diff-desc { margin: 4px 2px 0; font-size: 8px; line-height: 1.35; color: var(--cg-muted); min-height: 22px; }
.cg-rival {
  margin: 6px 0 8px;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px dashed rgba(255, 120, 100, 0.32);
  background: rgba(255, 110, 90, 0.06);
  text-align: center;
  font-size: 9px;
  color: #d6c7ae;
}
.cg-rival b { color: #ffab94; font-weight: 700; }
.cg-start {
  display: block;
  width: 100%;
  min-height: 50px;
  border-radius: 13px;
  border: 1px solid #ffe0a0;
  background: linear-gradient(180deg, #ffe6a6 0%, #e4b65a 45%, #b57f2a 100%);
  color: #3a2708;
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 3px;
  box-shadow: 0 5px 0 #6f4a10, 0 10px 22px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.65);
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.5);
}
.cg-start:active { transform: translateY(3px); box-shadow: 0 2px 0 #6f4a10, 0 5px 12px rgba(0, 0, 0, 0.4); }
.cg-menu-tip {
  margin: 10px 2px 0;
  font-size: 8.5px;
  line-height: 1.55;
  color: var(--cg-muted);
  text-align: center;
}
.cg-panel {
  width: 100%;
  max-width: 370px;
  max-height: 100%;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 20px 18px 18px;
  border-radius: 18px;
  border: 1px solid var(--cg-line);
  background: linear-gradient(180deg, #202633 0%, #11151e 100%);
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  text-align: center;
  animation: cg-pop 0.2s ease-out;
}
.cg-panel-title {
  margin: 0;
  font-family: "Songti SC", "STSong", Georgia, serif;
  font-size: 26px;
  letter-spacing: 3px;
  color: #ffe3a1;
  text-shadow: 0 2px 0 rgba(90, 60, 10, 0.8);
}
.cg-panel-sub { margin: 5px 0 14px; font-size: 10px; line-height: 1.5; color: var(--cg-muted); }
.cg-result-emblem { font-size: 40px; line-height: 1; margin-bottom: 4px; }
.cg-stats { display: flex; flex-wrap: wrap; margin: 0 -4px 14px; }
.cg-stat {
  width: 50%;
  padding: 6px 4px;
  box-sizing: border-box;
}
.cg-stat-inner {
  padding: 7px 4px;
  border-radius: 9px;
  border: 1px solid rgba(255, 240, 210, 0.09);
  background: rgba(8, 11, 17, 0.5);
}
.cg-stat-label { font-size: 8px; color: var(--cg-muted); }
.cg-stat-value { margin-top: 2px; font-size: 15px; font-weight: 800; color: #ffe5ad; }
.cg-actions { display: flex; flex-direction: column; }
.cg-btn {
  width: 100%;
  min-height: 44px;
  margin-top: 8px;
  border-radius: 11px;
  border: 1px solid rgba(255, 240, 210, 0.18);
  background: linear-gradient(180deg, #2b3242 0%, #171b25 100%);
  color: var(--cg-text);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 1px;
}
.cg-btn:active { transform: translateY(1px); }
.cg-btn-primary {
  border-color: #ffe0a0;
  background: linear-gradient(180deg, #ffe4a2 0%, #dfb055 48%, #b07c28 100%);
  color: #372508;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.45);
  box-shadow: 0 3px 0 #6f4a10, 0 6px 14px rgba(0, 0, 0, 0.35);
}
.cg-btn-primary:active { box-shadow: 0 1px 0 #6f4a10; }
.cg-btn-ghost { background: rgba(15, 18, 26, 0.7); color: #c8bca6; }
.cg-btn.is-danger { color: #ff9d8a; border-color: rgba(255, 120, 100, 0.3); }
.cg-help-list { text-align: left; margin: 0 0 12px; padding: 0; }
.cg-help-item {
  display: flex;
  align-items: flex-start;
  margin-bottom: 8px;
  padding: 8px 9px;
  border-radius: 9px;
  background: rgba(8, 11, 17, 0.46);
  border: 1px solid rgba(255, 240, 210, 0.07);
}
.cg-help-icon { flex: 0 0 20px; font-size: 12px; line-height: 1.5; }
.cg-help-text { flex: 1 1 0; font-size: 9.5px; line-height: 1.55; color: #d6cbb6; }
.cg-help-text b { color: var(--cg-gold-bright); }
.cg-empty-note { margin: 20px 0; font-size: 11px; color: var(--cg-muted); }

/* ---------- 模式分页 / 新菜单 ---------- */
.cg-tabs {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  margin: 0 0 9px;
  padding: 3px;
  border-radius: 12px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: rgba(8, 11, 17, 0.88);
}
.cg-tab {
  flex: 1 1 0;
  min-height: 36px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #bfb39c;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
}
.cg-tab.is-active {
  background: linear-gradient(180deg, rgba(255, 226, 154, 0.24), rgba(120, 88, 32, 0.28));
  color: #ffe6b0;
  box-shadow: inset 0 0 0 1px rgba(255, 226, 154, 0.45);
}
.cg-tabpanel.is-hidden { display: none; }
.cg-section-desc { margin: 4px 2px 0; font-size: 8.5px; line-height: 1.45; color: var(--cg-muted); }
.cg-enemys { display: flex; }
.cg-enemy {
  flex: 1 1 0;
  min-width: 0;
  margin: 0 3px;
  padding: 7px 4px;
  border-radius: 10px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: linear-gradient(180deg, rgba(38, 44, 58, 0.96), rgba(15, 18, 26, 0.96));
  color: var(--cg-text);
  text-align: center;
}
.cg-enemy:first-child { margin-left: 0; }
.cg-enemy:last-child { margin-right: 0; }
.cg-enemy.is-selected {
  border-color: var(--cg-red);
  box-shadow: 0 0 0 1px rgba(255, 120, 100, 0.55), inset 0 0 14px rgba(255, 100, 80, 0.08);
}
.cg-enemy-emblem { font-size: 19px; line-height: 1; }
.cg-enemy-name { margin-top: 2px; font-size: 11px; font-weight: 700; }
.cg-enemy-faction { margin-top: 1px; font-size: 7.5px; color: var(--cg-muted); }
.cg-heroes { display: flex; }
.cg-hero-pick {
  flex: 1 1 0;
  min-width: 0;
  margin: 0 4px;
  padding: 7px 5px;
  border-radius: 11px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: linear-gradient(180deg, rgba(37, 44, 60, 0.96), rgba(17, 21, 30, 0.96));
  color: var(--cg-text);
  text-align: center;
}
.cg-hero-pick:first-child { margin-left: 0; }
.cg-hero-pick:last-child { margin-right: 0; }
.cg-hero-pick.is-selected {
  border-color: var(--cg-hero);
  box-shadow: 0 0 0 1px var(--cg-hero), 0 0 16px rgba(255, 226, 154, 0.16), inset 0 0 14px rgba(255, 226, 154, 0.08);
}
.cg-hero-pick-emblem { font-size: 22px; line-height: 1; }
.cg-hero-pick-name { margin-top: 3px; font-size: 11px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cg-hero-pick-role { margin-top: 1px; font-size: 8px; color: var(--cg-gold); }
.cg-hero-pick-skills { margin-top: 3px; font-size: 7.5px; color: rgba(255, 236, 190, 0.65); }
.cg-campaign-progress {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid rgba(227, 183, 95, 0.28);
  background: rgba(20, 18, 14, 0.62);
  font-size: 9.5px;
  line-height: 1.5;
  color: #ffe1a2;
  text-align: center;
}
.cg-start-levels { display: flex; flex-wrap: wrap; margin: 0 -3px; }
.cg-level-btn {
  flex: 0 0 auto;
  min-height: 36px;
  margin: 3px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid rgba(255, 240, 210, 0.16);
  background: rgba(22, 27, 38, 0.92);
  color: #cabfa8;
  font-size: 10px;
  font-weight: 700;
}
.cg-level-btn.is-selected {
  border-color: var(--cg-gold-bright);
  background: linear-gradient(180deg, rgba(108, 82, 34, 0.72), rgba(47, 35, 14, 0.8));
  color: #ffe6b0;
}
.cg-level-preview {
  margin: 8px 0;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 240, 210, 0.13);
  background: linear-gradient(180deg, rgba(30, 36, 50, 0.92), rgba(12, 15, 22, 0.94));
}
.cg-level-head { display: flex; align-items: center; justify-content: space-between; }
.cg-level-title { font-size: 13px; font-weight: 800; color: #ffe5ad; }
.cg-level-tag {
  margin-left: 8px;
  padding: 1px 6px;
  border-radius: 7px;
  border: 1px solid rgba(255, 240, 210, 0.18);
  background: rgba(6, 8, 12, 0.55);
  font-size: 8px;
  color: #ffcf7a;
  white-space: nowrap;
}
.cg-level-sub { margin-top: 3px; font-size: 8.5px; line-height: 1.4; color: var(--cg-muted); }
.cg-level-meta { margin-top: 5px; font-size: 9px; color: #d9cbb2; }
.cg-level-mechs { display: flex; flex-wrap: wrap; margin: 5px -2px 0; }
.cg-mech {
  margin: 2px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(255, 110, 90, 0.12);
  border: 1px solid rgba(255, 130, 110, 0.24);
  font-size: 8px;
  color: #ffbfae;
}
.cg-level-reward { margin-top: 5px; font-size: 8.5px; color: #9fe8a0; }

/* ---------- 成长 ---------- */
.cg-currency {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 0 9px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid rgba(227, 183, 95, 0.34);
  background: linear-gradient(180deg, rgba(50, 42, 24, 0.72), rgba(20, 17, 12, 0.86));
}
.cg-currency-icon { font-size: 18px; line-height: 1; }
.cg-currency-name { margin: 0 5px; font-size: 10px; color: var(--cg-muted); }
.cg-currency-value { font-size: 20px; font-weight: 900; color: #ffe196; }
.cg-talent-list, .cg-shop-list { display: flex; flex-direction: column; }
.cg-talent, .cg-shop-item, .cg-shop-hero {
  margin-bottom: 7px;
  padding: 8px 9px;
  border-radius: 10px;
  border: 1px solid rgba(255, 240, 210, 0.1);
  background: rgba(8, 11, 17, 0.5);
}
.cg-talent { display: flex; flex-direction: column; }
.cg-talent-head { display: flex; align-items: center; }
.cg-talent-icon { font-size: 16px; }
.cg-talent-name { flex: 1 1 0; margin-left: 6px; font-size: 11px; font-weight: 700; }
.cg-talent-level { font-size: 8px; color: var(--cg-gold); }
.cg-talent-desc { margin: 3px 0 5px 22px; font-size: 8.5px; line-height: 1.4; color: var(--cg-muted); }
.cg-shop-item { display: flex; align-items: center; }
.cg-shop-icon { flex: 0 0 26px; font-size: 19px; text-align: center; }
.cg-shop-info { flex: 1 1 0; min-width: 0; margin-left: 5px; }
.cg-shop-name { font-size: 10.5px; font-weight: 700; }
.cg-shop-desc { margin-top: 1px; font-size: 8px; line-height: 1.35; color: var(--cg-muted); }
.cg-shop-buy {
  flex: 0 0 auto;
  min-height: 34px;
  margin-left: 7px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid rgba(255, 226, 154, 0.4);
  background: linear-gradient(180deg, rgba(255, 224, 148, 0.9), rgba(180, 130, 45, 0.9));
  color: #342507;
  font-size: 9px;
  font-weight: 800;
}
.cg-shop-buy:disabled { opacity: 0.45; color: #cdbfa5; background: rgba(30, 36, 48, 0.8); border-color: rgba(255, 240, 210, 0.14); }
.cg-shop-buy.is-small { min-height: 30px; font-size: 8px; padding: 0 6px; }
.cg-shop-hero { display: flex; flex-direction: column; }
.cg-shop-hero-head { display: flex; align-items: center; }
.cg-shop-hero-emblem { font-size: 17px; }
.cg-shop-hero-name { margin-left: 6px; font-size: 11px; font-weight: 800; }
.cg-shop-hero-race { margin-left: 5px; font-size: 8px; color: var(--cg-gold); }
.cg-shop-hero-head .cg-shop-buy { margin-left: auto; }
.cg-shop-skill { display: flex; align-items: center; margin-top: 6px; padding-top: 6px; border-top: 1px dashed rgba(255, 240, 210, 0.1); }
.cg-shop-skill-icon { flex: 0 0 20px; font-size: 14px; text-align: center; }
.cg-shop-skill-info { flex: 1 1 0; min-width: 0; margin-left: 4px; }
.cg-shop-skill-name { display: block; font-size: 9.5px; font-weight: 700; }
.cg-shop-skill-desc { display: block; font-size: 7.5px; line-height: 1.35; color: var(--cg-muted); }

/* ---------- 新版局外菜单 ---------- */
.cg-menu-overlay {
  padding: 0;
  background: #06080d;
}
.cg-menu-screen {
  position: relative;
  width: 100%;
  height: 100%;
  max-width: 560px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.cg-menu-art {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background-size: auto 124%;
  background-position: center 64%;
  background-repeat: no-repeat;
}
.cg-menu-shade {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background:
    linear-gradient(180deg, rgba(5, 8, 13, 0.4) 0%, rgba(5, 8, 13, 0.78) 44%, rgba(5, 8, 13, 0.97) 100%),
    radial-gradient(circle at 50% 10%, rgba(255, 196, 96, 0.14), transparent 58%);
}
.cg-menu-top {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 12px 16px 2px;
}
.cg-menu-brand { min-width: 0; }
.cg-menu-brand .cg-menu-kicker {
  text-align: left;
  font-size: 8px;
  letter-spacing: 2.6px;
}
.cg-menu-brand .cg-menu-title {
  margin: 2px 0 0;
  text-align: left;
  font-size: 30px;
  line-height: 1.1;
  letter-spacing: 3px;
}
.cg-menu-brand .cg-menu-sub {
  margin: 3px 0 0;
  text-align: left;
  font-size: 9px;
  letter-spacing: 0.8px;
  color: #c9bda6;
}
.cg-menu-wallet {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 7px;
  margin-left: 10px;
  padding: 6px 11px 6px 8px;
  border-radius: 999px;
  border: 1px solid rgba(227, 183, 95, 0.5);
  background: rgba(10, 13, 20, 0.82);
  color: var(--cg-text);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 4px 12px rgba(0, 0, 0, 0.35);
}
.cg-menu-wallet:active { transform: translateY(1px); }
.cg-wallet-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
  display: block;
}
.cg-wallet-text { text-align: left; }
.cg-wallet-value {
  font-size: 15px;
  font-weight: 900;
  color: #ffe29a;
  line-height: 1.05;
}
.cg-wallet-hint {
  font-size: 8px;
  color: #b7ab92;
  white-space: nowrap;
}
.cg-menu-tabs {
  position: relative;
  z-index: 2;
  display: flex;
  margin: 10px 16px 0;
  padding: 4px;
  border-radius: 14px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: rgba(8, 11, 17, 0.8);
}
.cg-menu-tab {
  flex: 1 1 0;
  min-height: 38px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #bcb097;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
}
.cg-menu-tab.is-active {
  background: linear-gradient(180deg, rgba(255, 226, 154, 0.26), rgba(120, 88, 32, 0.3));
  color: #ffe6b0;
  box-shadow: inset 0 0 0 1px rgba(255, 226, 154, 0.45);
}
.cg-menu-body {
  position: relative;
  z-index: 2;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 10px 16px calc(18px + var(--cg-safe-bottom));
  touch-action: pan-y;
}
.cg-race-showcase {
  position: relative;
  overflow: hidden;
  padding: 12px 13px;
  border-radius: 16px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: linear-gradient(140deg, rgba(28, 35, 50, 0.92) 0%, rgba(10, 13, 20, 0.94) 72%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
.cg-race-showcase::after {
  content: "";
  position: absolute;
  right: -26px;
  top: -34px;
  width: 138px;
  height: 138px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--cg-race-soft, rgba(227, 183, 95, 0.35)), transparent 68%);
  opacity: 0.6;
  pointer-events: none;
}
.cg-race-showcase-head {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
}
.cg-race-showcase-badge {
  flex: 0 0 auto;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 2px solid var(--cg-gold);
  background: radial-gradient(circle at 35% 30%, rgba(255, 236, 190, 0.3), rgba(16, 20, 28, 0.95) 70%);
  box-shadow: 0 0 14px var(--cg-race-soft, rgba(227, 183, 95, 0.4)), inset 0 0 10px rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  line-height: 1;
}
.cg-race-showcase-name {
  font-size: 19px;
  font-weight: 900;
  letter-spacing: 1px;
}
.cg-race-showcase-faction {
  margin-top: 1px;
  font-size: 9px;
  letter-spacing: 1px;
  color: var(--cg-gold);
}
.cg-race-showcase-blurb {
  position: relative;
  z-index: 1;
  margin-top: 8px;
  font-size: 10px;
  line-height: 1.55;
  color: #cfc3ab;
}
.cg-race-showcase-units {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 7px;
}
.cg-unit-chip {
  padding: 2px 7px;
  border-radius: 8px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: rgba(6, 8, 12, 0.5);
  font-size: 8px;
  color: #e6d9bd;
}
.cg-unit-chip.is-royal {
  border-color: rgba(255, 206, 110, 0.55);
  background: rgba(110, 80, 25, 0.32);
  color: #ffe6a8;
}
.cg-race-chips { display: flex; gap: 6px; }
.cg-race-chip {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 38px;
  padding: 0 6px;
  border-radius: 11px;
  border: 1px solid rgba(255, 240, 210, 0.14);
  background: linear-gradient(180deg, rgba(33, 40, 55, 0.94), rgba(14, 18, 26, 0.94));
  color: var(--cg-text);
  font-size: 11px;
  font-weight: 700;
}
.cg-race-chip.is-selected {
  border-color: var(--cg-race);
  color: #fff2d0;
  box-shadow: 0 0 0 1px var(--cg-race), 0 0 14px rgba(255, 226, 154, 0.12);
}
.cg-race-chip-emblem { font-size: 16px; line-height: 1; }
.cg-race-chip-name { white-space: nowrap; }
.cg-heroes { display: flex; gap: 6px; }
.cg-hero-pick {
  margin: 0;
  padding: 7px 4px;
  border-radius: 11px;
}
.cg-hero-pick-emblem { font-size: 19px; }
.cg-hero-pick-name { font-size: 10px; }
.cg-hero-pick-role { font-size: 7.5px; }
.cg-hero-pick-skills { font-size: 7px; }
.cg-fold {
  margin-top: 9px;
  border-radius: 14px;
  border: 1px solid rgba(255, 240, 210, 0.12);
  background: rgba(10, 13, 20, 0.72);
  overflow: hidden;
}
.cg-fold-head {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: #d8cbb3;
  font-size: 11px;
  font-weight: 700;
  text-align: left;
}
.cg-fold-title { flex: 0 0 auto; }
.cg-fold-summary {
  flex: 1 1 0;
  margin-left: 8px;
  font-size: 8.5px;
  font-weight: 400;
  color: #9e947f;
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cg-fold-arrow {
  flex: 0 0 auto;
  margin-left: 7px;
  font-size: 10px;
  color: var(--cg-gold);
  transition: transform 0.18s ease;
}
.cg-fold.is-open .cg-fold-arrow { transform: rotate(90deg); }
.cg-fold-body { display: none; padding: 0 12px 11px; }
.cg-fold.is-open .cg-fold-body { display: block; }
.cg-setting-block { margin-top: 8px; }
.cg-setting-block:first-child { margin-top: 2px; }
.cg-setting-label {
  margin-bottom: 4px;
  font-size: 8.5px;
  letter-spacing: 1px;
  color: #a89d88;
}
.cg-fold .cg-map {
  margin: 0 3px;
  padding: 6px 6px;
  border-radius: 9px;
}
.cg-fold .cg-map:first-child { margin-left: 0; }
.cg-fold .cg-map:last-child { margin-right: 0; }
.cg-fold .cg-map-name { font-size: 10px; }
.cg-fold .cg-map-sub { display: none; }
.cg-fold .cg-map-tag { margin-top: 3px; font-size: 7.5px; }
.cg-fold .cg-enemys { gap: 5px; }
.cg-fold .cg-enemy {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin: 0;
  padding: 7px 4px;
  border-radius: 9px;
}
.cg-fold .cg-enemy-emblem { font-size: 15px; }
.cg-fold .cg-enemy-name { font-size: 10px; }
.cg-fold .cg-enemy-faction { display: none; }
.cg-fold .cg-diffs { gap: 5px; }
.cg-fold .cg-diff {
  margin: 0;
  padding: 6px 2px;
  border-radius: 9px;
  font-size: 9px;
}
.cg-fold .cg-diff b { font-size: 10px; }
.cg-diff-label { display: block; font-size: 8px; color: #a89d88; }
.cg-menu-cta {
  position: sticky;
  bottom: -2px;
  margin-top: 10px;
  padding-top: 10px;
  background: linear-gradient(180deg, rgba(8, 11, 17, 0), rgba(8, 11, 17, 0.95) 34%);
}
.cg-menu-cta .cg-rival { margin: 0 0 8px; }
.cg-menu-subbtn {
  display: block;
  width: 100%;
  min-height: 34px;
  margin-top: 6px;
  border: 0;
  background: transparent;
  color: #b9ad97;
  font-size: 10px;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.cg-currency-hero {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 15px;
  border: 1px solid rgba(227, 183, 95, 0.32);
  background: linear-gradient(120deg, rgba(52, 43, 24, 0.8), rgba(14, 16, 22, 0.9));
}
.cg-currency-hero-icon {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  object-fit: contain;
}
.cg-currency-hero-text { flex: 1 1 0; min-width: 0; }
.cg-currency-hero-label { font-size: 9px; color: #b7ab92; }
.cg-currency-hero-value {
  font-size: 22px;
  font-weight: 900;
  line-height: 1.1;
  color: #ffe196;
}
.cg-royal-status {
  margin-top: 2px;
  font-size: 8px;
  line-height: 1.4;
  color: #cdbfa5;
}
.cg-currency-shortcut {
  flex: 0 0 auto;
  min-height: 34px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid rgba(255, 226, 154, 0.45);
  background: rgba(90, 68, 28, 0.42);
  color: #ffe6a8;
  font-size: 10px;
  font-weight: 700;
}
.cg-shop-banner {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 104px;
  padding: 12px 14px;
  border-radius: 16px;
  border: 1px solid rgba(255, 240, 210, 0.16);
  background-size: cover;
  background-position: center;
  overflow: hidden;
}
.cg-shop-banner-text { position: relative; z-index: 1; max-width: 68%; }
.cg-shop-banner-kicker {
  font-size: 8px;
  letter-spacing: 2px;
  color: #ffd98a;
}
.cg-shop-banner-title {
  font-size: 24px;
  font-weight: 900;
  letter-spacing: 3px;
  color: #ffe6ae;
  text-shadow: 0 2px 0 rgba(80, 52, 10, 0.8);
}
.cg-shop-banner-sub {
  margin-top: 3px;
  font-size: 9px;
  line-height: 1.5;
  color: #d8ccb4;
}
.cg-shop-banner-art {
  position: relative;
  z-index: 1;
  width: 72px;
  height: 60px;
  object-fit: contain;
  filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.5));
}
.cg-ad-card {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 9px;
  padding: 11px 12px;
  border-radius: 15px;
  border: 1px solid rgba(115, 189, 255, 0.4);
  background: linear-gradient(130deg, rgba(21, 36, 58, 0.92), rgba(10, 14, 22, 0.94));
}
.cg-ad-icon { flex: 0 0 auto; width: 46px; height: 40px; object-fit: contain; }
.cg-ad-info { flex: 1 1 0; min-width: 0; }
.cg-ad-title { font-size: 13px; font-weight: 800; color: #dff0ff; }
.cg-ad-desc {
  margin-top: 2px;
  font-size: 9px;
  line-height: 1.45;
  color: #aebfd6;
}
.cg-btn-ad {
  min-height: 36px;
  margin-top: 7px;
  border: 1px solid rgba(122, 196, 255, 0.6);
  background: linear-gradient(180deg, #4a9be0, #2567b3);
  color: #f2f9ff;
  font-size: 11px;
  box-shadow: 0 3px 0 #174478;
}
.cg-btn-ad:active { transform: translateY(1px); }
.cg-btn-ad:disabled { opacity: 0.5; }
.cg-shop-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 13px 2px 6px;
}
.cg-shop-section-title {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1px;
  color: #e6d7b8;
}
.cg-shop-status { font-size: 8px; color: #9e947f; }
.cg-shop-notice {
  display: none;
  margin-bottom: 7px;
  padding: 7px 9px;
  border-radius: 9px;
  border: 1px solid rgba(255, 170, 120, 0.3);
  background: rgba(120, 60, 30, 0.2);
  font-size: 8.5px;
  line-height: 1.45;
  color: #ffc7a4;
}
.cg-pack-list { display: flex; flex-direction: column; gap: 7px; }
.cg-pack-card {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 10px;
  border-radius: 13px;
  border: 1px solid rgba(255, 240, 210, 0.12);
  background: rgba(10, 13, 20, 0.66);
}
.cg-pack-art { flex: 0 0 auto; width: 46px; height: 42px; object-fit: contain; }
.cg-pack-info { flex: 1 1 0; min-width: 0; }
.cg-pack-name-row { display: flex; align-items: center; gap: 5px; }
.cg-pack-name { font-size: 12px; font-weight: 800; }
.cg-pack-tag {
  padding: 0 5px;
  border-radius: 6px;
  border: 1px solid rgba(255, 206, 110, 0.35);
  background: rgba(255, 206, 110, 0.18);
  font-size: 7.5px;
  color: #ffe1a0;
}
.cg-pack-reward { margin-top: 2px; font-size: 9px; color: #9fe3a2; }
.cg-pack-desc { margin-top: 1px; font-size: 8px; line-height: 1.35; color: #9e947f; }
.cg-buy-btn {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 58px;
  min-height: 40px;
  padding: 0 8px;
  border-radius: 10px;
  border: 1px solid #ffe0a0;
  background: linear-gradient(180deg, #ffe6a6, #d8a84e);
  color: #3a2708;
  box-shadow: 0 2px 0 #6f4a10;
}
.cg-buy-btn:disabled {
  opacity: 0.45;
  box-shadow: none;
  background: #2a3040;
  border-color: rgba(255, 240, 210, 0.14);
  color: #a99d87;
}
.cg-buy-label { font-size: 7px; line-height: 1.1; }
.cg-buy-price { font-size: 13px; font-weight: 900; line-height: 1.15; }
.cg-order-card {
  margin-bottom: 8px;
  padding: 10px 11px;
  border-radius: 12px;
  border: 1px solid rgba(255, 199, 110, 0.42);
  background: rgba(90, 64, 22, 0.28);
}
.cg-order-card.is-hidden { display: none; }
.cg-order-title { font-size: 11px; font-weight: 800; color: #ffe1a0; }
.cg-order-desc { margin-top: 2px; font-size: 8.5px; line-height: 1.45; color: #d8c7a7; }
.cg-order-card .cg-btn { min-height: 36px; font-size: 10px; }
.cg-shop-note {
  margin: 10px 2px 0;
  font-size: 8px;
  line-height: 1.5;
  color: #8e8572;
  text-align: center;
}
.cg-confirm-panel { max-width: 330px; }
.cg-confirm-kicker {
  margin-bottom: 4px;
  font-size: 8px;
  letter-spacing: 2px;
  color: #ffd98a;
}
.cg-confirm-name { font-size: 18px; font-weight: 900; color: #ffe6ae; }
.cg-confirm-reward { margin-top: 3px; font-size: 10px; color: #9fe3a2; }
.cg-confirm-rows {
  margin: 11px 0 9px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid rgba(255, 240, 210, 0.1);
  background: rgba(6, 9, 14, 0.5);
}
.cg-confirm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
  line-height: 1.9;
  color: #b8ac96;
}
.cg-confirm-row b { font-size: 12px; color: #ffe5ad; }
.cg-confirm-note {
  margin: 0 0 4px;
  font-size: 8.5px;
  line-height: 1.45;
  color: #9e947f;
}
.cg-shop-confirm {
  z-index: 90;
  padding: 18px;
  background: rgba(4, 6, 10, 0.9);
  transition: none;
}
.cg-shop-confirm.is-visible { transition: none; }
.cg-shop-confirm .cg-panel {
  background: linear-gradient(180deg, #232a39 0%, #121620 100%);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.cg-gold-coin {
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.cg-gold-coin-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cg-menu-toast {
  z-index: 30;
  bottom: calc(84px + var(--cg-safe-bottom));
  max-width: calc(100% - 32px);
}
.cg-result-toast {
  z-index: 70;
  bottom: calc(18px + var(--cg-safe-bottom));
  max-width: calc(100% - 32px);
}
.cg-card-icon {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.cg-card-icon-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cg-art-img {
  opacity: 0;
  transition: opacity 0.18s ease;
}
.cg-art-img.is-loaded { opacity: 1; }
.cg-art-portrait {
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.cg-art-portrait-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cg-hero-pick-emblem.cg-art-portrait {
  width: 34px;
  height: 34px;
  margin: 0 auto 2px;
}
.cg-shop-hero-emblem.cg-art-portrait {
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
}
.cg-hero-avatar-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.cg-skill-icon,
.cg-shop-skill-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.cg-skill-icon {
  width: 100%;
  height: 17px;
}
.cg-shop-skill-icon {
  flex: 0 0 20px;
  width: 20px;
  height: 20px;
}
.cg-skill-icon img,
.cg-shop-skill-icon img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
/* 旧 WebView（Chrome 60）不支持 flex gap，用外边距兜底 */
.cg-wallet-text { margin-left: 7px; }
.cg-race-showcase-text { margin-left: 10px; }
.cg-race-showcase-units > * { margin: 0 5px 5px 0; }
.cg-race-chips > * + * { margin-left: 6px; }
.cg-heroes > * + * { margin-left: 6px; }
.cg-fold .cg-enemys > * + * { margin-left: 5px; }
.cg-fold .cg-diffs > * + * { margin-left: 5px; }
.cg-pack-list > * + * { margin-top: 7px; }
.cg-pack-card > * + * { margin-left: 9px; }
.cg-pack-name-row > * + * { margin-left: 5px; }
.cg-ad-card > * + * { margin-left: 10px; }
.cg-currency-hero > * + * { margin-left: 10px; }

/* ---------- 英雄 HUD ---------- */
.cg-hero-dock {
  display: flex;
  align-items: center;
  margin-top: 3px;
  padding-top: 3px;
  border-top: 1px solid rgba(255, 240, 210, 0.08);
  min-height: 0;
}
.cg-hero-dock.is-hidden { display: none; }
.cg-hero-dock.is-active { background: linear-gradient(90deg, rgba(255, 214, 110, 0.06), transparent); }
.cg-hero-avatar {
  position: relative;
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 12px;
  border: 1px solid rgba(255, 226, 154, 0.55);
  background: radial-gradient(circle at 35% 28%, rgba(255, 240, 190, 0.2), rgba(18, 22, 32, 0.95) 70%);
  color: var(--cg-text);
  overflow: hidden;
}
.cg-hero-dock.is-active .cg-hero-avatar {
  border-color: #ffe6a0;
  box-shadow: 0 0 0 1px #ffe6a0, 0 0 12px rgba(255, 214, 110, 0.4);
}
.cg-hero-avatar-icon { display: block; font-size: 22px; line-height: 26px; }
.cg-hero-lv {
  position: absolute;
  top: 2px;
  right: 2px;
  padding: 0 3px;
  border-radius: 6px;
  background: rgba(8, 10, 16, 0.82);
  color: #ffe6a0;
  font-size: 7px;
  line-height: 1.5;
}
.cg-hero-respawn-bar {
  position: absolute;
  left: 4px;
  right: 4px;
  bottom: 3px;
  height: 4px;
  border-radius: 2px;
  background: rgba(0, 0, 0, 0.62);
  overflow: hidden;
}
.cg-hero-respawn-fill { width: 0; height: 100%; background: linear-gradient(90deg, #ff9c74, #ffe6a0); }
.cg-hero-info { flex: 1 1 0; min-width: 0; margin-left: 6px; }
.cg-hero-name { font-size: 10px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #ffecc2; }
.cg-hero-state { margin-top: 1px; font-size: 8px; line-height: 1.3; color: var(--cg-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cg-hero-skills { flex: 0 0 auto; display: flex; margin-left: 4px; }
.cg-hero-skills.is-hidden { display: none; }
.cg-skill {
  position: relative;
  flex: 0 0 46px;
  width: 46px;
  height: 40px;
  margin-left: 4px;
  padding: 2px 1px;
  border-radius: 9px;
  border: 1px solid rgba(255, 226, 154, 0.4);
  background: linear-gradient(180deg, rgba(44, 52, 70, 0.96), rgba(15, 18, 26, 0.96));
  color: #ffe9bd;
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow: hidden;
}
.cg-skill-icon { font-size: 15px; line-height: 17px; }
.cg-skill-name { max-width: 100%; font-size: 7px; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cg-skill-cd { margin-top: 1px; font-size: 7px; color: #9fe8a0; }
.cg-skill.is-cooling { opacity: 0.62; }
.cg-skill.is-cooling .cg-skill-cd { color: #ffc7a0; }
.cg-skill.is-disabled { opacity: 0.35; }

/* ---------- 增益 / 教程 / 结算 ---------- */
.cg-buff-panel { max-width: 420px; }
.cg-buff-cards { display: flex; flex-wrap: wrap; margin: 0 -4px; }
.cg-buff-card {
  width: calc(50% - 8px);
  margin: 4px;
  padding: 12px 9px;
  border-radius: 12px;
  border: 1px solid rgba(255, 226, 154, 0.38);
  background: linear-gradient(180deg, rgba(46, 52, 66, 0.98), rgba(16, 19, 27, 0.98));
  color: var(--cg-text);
  text-align: center;
}
.cg-buff-card:active { transform: translateY(1px); }
.cg-buff-icon { font-size: 26px; line-height: 1; }
.cg-buff-name { margin-top: 5px; font-size: 12px; font-weight: 800; color: #ffe6a0; }
.cg-buff-desc { margin-top: 3px; font-size: 9px; line-height: 1.4; color: var(--cg-muted); }
.cg-tutorial-panel { max-width: 380px; }
.cg-tutorial-icon { font-size: 44px; line-height: 1; margin-bottom: 4px; }
.cg-panel-text { margin: 8px 0 6px; font-size: 11.5px; line-height: 1.65; color: #ddd2bd; text-align: left; }
.cg-tutorial-step { margin-bottom: 6px; font-size: 8px; letter-spacing: 1px; color: var(--cg-gold); }

/* ---------- 强引导：挖洞高亮 + 动作门槛 ---------- */
.cg-coach {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 80;
  display: none;
  pointer-events: none;
}
.cg-coach.is-visible { display: block; }
.cg-coach-block {
  position: absolute;
  background: rgba(4, 7, 12, 0.66);
  pointer-events: auto;
}
.cg-coach-ring {
  position: absolute;
  border: 2px solid #ffe29a;
  border-radius: 16px;
  pointer-events: none;
  box-shadow: 0 0 0 3px rgba(255, 226, 154, 0.22), 0 0 28px rgba(255, 200, 90, 0.55);
  animation: cg-coach-pulse 1.4s ease-in-out infinite;
}
@keyframes cg-coach-pulse {
  0%, 100% { box-shadow: 0 0 0 3px rgba(255, 226, 154, 0.18), 0 0 20px rgba(255, 200, 90, 0.4); }
  50% { box-shadow: 0 0 0 4px rgba(255, 226, 154, 0.32), 0 0 34px rgba(255, 200, 90, 0.7); }
}
.cg-coach-bubble {
  position: absolute;
  width: calc(100% - 24px);
  max-width: 320px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid rgba(255, 226, 154, 0.55);
  background: rgba(10, 14, 20, 0.97);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.65);
  pointer-events: auto;
}
.cg-coach-title { font-size: 14px; font-weight: 800; color: #ffe6a0; }
.cg-coach-text { margin-top: 4px; font-size: 11px; line-height: 1.55; color: #e7dcc6; }
.cg-coach-hint { margin-top: 6px; font-size: 8px; color: #a99d88; letter-spacing: 0.4px; }
.cg-coach-skip {
  margin-top: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #b9ad97;
  font-size: 10px;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.cg-pause-info { margin: 0 0 8px; padding: 7px 9px; border-radius: 9px; background: rgba(8, 11, 17, 0.5); border: 1px solid rgba(255, 240, 210, 0.08); font-size: 9px; line-height: 1.6; color: #d6cbb6; text-align: left; white-space: pre-line; }
.cg-result-meta { margin: 2px 0 8px; padding: 6px 8px; border-radius: 9px; background: rgba(8, 11, 17, 0.5); font-size: 9px; line-height: 1.5; color: #d6cbb6; }
.cg-result-reward { margin: 0 0 10px; padding: 6px 8px; border-radius: 9px; border: 1px dashed rgba(159, 232, 160, 0.35); background: rgba(60, 120, 66, 0.1); font-size: 10px; font-weight: 700; color: #a9edb1; }

@keyframes cg-pop {
  from { opacity: 0; transform: translateY(8px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@media (max-width: 360px) {
  .cg-menu-title { font-size: 31px; letter-spacing: 3px; }
  .cg-race-blurb { font-size: 7.5px; }
  .cg-card { height: 102px; }
  .cg-card-icon { font-size: 24px; margin-top: 10px; }
  .cg-card-desc { display: none; }
  .cg-gold-income { display: none; }
  .cg-pop { padding: 3px 5px; }
  .cg-pop-icon { display: none; }
  .cg-hero-info { display: none; }
  .cg-skill { flex-basis: 42px; width: 42px; height: 38px; }
  .cg-tab { font-size: 10px; }
  .cg-buff-card { width: calc(50% - 8px); }
}
@media (max-height: 720px) {
  .cg-menu-title { font-size: 30px; }
  .cg-menu-sub { margin-bottom: 8px; }
  .cg-section { margin-bottom: 7px; }
  .cg-race { padding-top: 6px; padding-bottom: 5px; }
  .cg-race-blurb { min-height: 20px; }
  .cg-menu-tip { display: none; }
  .cg-card { height: 100px; }
  .cg-hero-avatar { flex-basis: 40px; width: 40px; height: 40px; }
  .cg-hero-avatar-icon { font-size: 20px; line-height: 23px; }
  .cg-skill { height: 36px; }
  .cg-hero-dock { margin-top: 2px; padding-top: 2px; }
}
@media (min-width: 560px) {
  .cg-root { border-left: 1px solid rgba(255, 240, 210, 0.06); border-right: 1px solid rgba(255, 240, 210, 0.06); }
}
@media (min-width: 561px) and (max-width: 800px) {
  .cg-root, .cg-menu-screen { max-width: 720px; }
}

/* 成长页：立绘退为背景装饰，内容区独立成板 */
.cg-menu-screen.is-growth .cg-menu-art { background-size: auto 104%; background-position: center 52%; }
.cg-menu-screen.is-growth .cg-menu-shade { background: linear-gradient(180deg, rgba(5, 8, 13, 0.6) 0%, rgba(5, 8, 13, 0.88) 38%, rgba(5, 8, 13, 0.98) 100%), radial-gradient(circle at 50% 6%, rgba(255, 196, 96, 0.12), transparent 58%); }
/* ---------- 成长殿堂 ---------- */
.cg-growth-hero {
  position: relative; display: flex; align-items: center; gap: 12px;
  margin-top: 2px; padding: 12px 13px; border-radius: 18px; overflow: hidden;
  border: 1px solid rgba(227, 183, 95, 0.34);
  background: linear-gradient(135deg, rgba(58, 46, 22, 0.92), rgba(12, 15, 22, 0.95) 64%);
  box-shadow: inset 0 1px 0 rgba(255, 240, 210, 0.12), 0 10px 26px rgba(0, 0, 0, 0.42);
}
.cg-growth-hero::after {
  content: ""; position: absolute; right: -30px; top: -46px; width: 124px; height: 124px;
  border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle, rgba(255, 214, 120, 0.22), rgba(255, 214, 120, 0) 68%);
}
.cg-growth-crest { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 9px; }
.cg-growth-crest-icon { flex: 0 0 auto; width: 40px; height: 40px; object-fit: contain; filter: drop-shadow(0 2px 6px rgba(255, 190, 80, 0.35)); }
.cg-growth-crest-label { font-size: 9px; letter-spacing: 2px; color: #b7ab92; }
.cg-growth-crest-value { font-size: 23px; font-weight: 900; line-height: 1.05; color: #ffe196; text-shadow: 0 2px 0 rgba(90, 60, 10, 0.6); }
.cg-growth-ring { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; }
.cg-growth-ring-face {
  position: relative; width: 52px; height: 52px; border-radius: 50%; flex: 0 0 52px;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: radial-gradient(circle, rgba(255, 226, 154, 0.18), rgba(16, 19, 27, 0.95) 62%);
  box-shadow: 0 0 16px rgba(255, 200, 90, 0.18);
}
.cg-growth-ring-face::before {
  content: ""; position: absolute; top: 4px; right: 4px; bottom: 4px; left: 4px;
  border-radius: 50%; background: #0b0e15; border: 1px solid rgba(255, 240, 210, 0.08);
}
.cg-growth-ring-number { position: relative; font-size: 15px; font-weight: 900; line-height: 1; color: #ffe9b8; }
.cg-growth-ring-unit { position: relative; margin-top: 1px; font-size: 7px; letter-spacing: 1px; color: #a89e8b; }
.cg-growth-ring-text { min-width: 0; }
.cg-growth-ring-title { font-size: 9.5px; font-weight: 700; color: #ffe3a1; }
.cg-growth-ring-sub { font-size: 8px; line-height: 1.4; color: #a89e8b; }
.cg-growth-meta { padding: 3px 2px 0; font-size: 9px; line-height: 1.5; color: var(--cg-muted); }
.cg-growth-rail {
  display: flex; gap: 6px; margin: 10px -2px 0; padding: 2px;
  overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none;
}
.cg-growth-rail::-webkit-scrollbar { display: none; }
.cg-growth-chip {
  flex: 1 0 auto; display: flex; flex-direction: column; align-items: center; gap: 1px;
  min-width: 58px; padding: 7px 8px 6px; border-radius: 13px;
  border: 1px solid rgba(255, 240, 210, 0.12); background: rgba(10, 13, 20, 0.74);
  color: #9e947f; font-size: 10px; font-weight: 700;
}
.cg-growth-chip-icon { font-size: 13px; line-height: 1; }
.cg-growth-chip-label { letter-spacing: 1px; }
.cg-growth-chip-count { font-size: 8px; font-weight: 400; color: #8b8271; }
.cg-growth-chip.is-active {
  border-color: rgba(255, 226, 154, 0.62); color: #ffe6b0;
  background: linear-gradient(180deg, rgba(255, 226, 154, 0.24), rgba(120, 88, 32, 0.34));
  box-shadow: 0 4px 14px rgba(255, 190, 80, 0.18);
}
.cg-growth-chip.is-active .cg-growth-chip-count { color: #ffe0a0; }
.cg-growth-stage { margin-top: 9px; padding: 7px; border-radius: 15px; background: rgba(6, 9, 14, 0.58); border: 1px solid rgba(255, 240, 210, 0.07); }
.cg-growth-page { display: none; }
.cg-growth-page.is-active { display: block; animation: cg-rise 0.26s ease-out; }
@keyframes cg-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.cg-growth-list { display: flex; flex-direction: column; gap: 7px; }
.cg-growth-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 7px; }
.cg-growth-grid--ach { grid-template-columns: repeat(2, 1fr); }
.cg-growth-card {
  padding: 9px 10px; border-radius: 13px; border: 1px solid rgba(255, 240, 210, 0.11);
  background: linear-gradient(180deg, rgba(18, 22, 32, 0.93), rgba(9, 11, 17, 0.92));
}
.cg-growth-card.is-max { border-color: rgba(255, 226, 154, 0.4); }
.cg-growth-card-top { display: flex; align-items: center; gap: 8px; }
.cg-growth-card-icon-cn {
  flex: 0 0 auto; width: 27px; height: 27px; border-radius: 9px;
  display: flex; align-items: center; justify-content: center; font-size: 15px;
  border: 1px solid rgba(255, 226, 154, 0.28);
  background: radial-gradient(circle at 50% 30%, rgba(255, 226, 154, 0.22), rgba(20, 24, 34, 0.92));
}
.cg-growth-card-namewrap { flex: 1 1 0; min-width: 0; }
.cg-growth-card-name { font-size: 11px; font-weight: 800; color: #f0e6d2; }
.cg-growth-card-lv { font-size: 8.5px; color: #e3b75f; }
.cg-growth-card-desc { margin-top: 4px; font-size: 8.5px; line-height: 1.45; color: #9c9382; }
.cg-growth-bar { margin-top: 6px; height: 4px; border-radius: 3px; background: rgba(255, 240, 210, 0.1); overflow: hidden; }
.cg-growth-bar-fill { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #b07f2b, #ffe29a); }
.cg-growth-buy {
  width: 100%; min-height: 30px; margin-top: 7px; border-radius: 9px;
  border: 1px solid rgba(255, 226, 154, 0.42);
  background: linear-gradient(180deg, rgba(255, 224, 148, 0.92), rgba(180, 130, 45, 0.92));
  color: #342507; font-size: 9.5px; font-weight: 800;
}
.cg-growth-buy:active { transform: translateY(1px); }
.cg-growth-buy:disabled {
  opacity: 0.42; color: #cdbfa5; background: rgba(30, 36, 48, 0.8); border-color: rgba(255, 240, 210, 0.13);
}
.cg-growth-tile {
  display: flex; flex-direction: column; align-items: center; padding: 8px 6px 7px;
  border-radius: 13px; border: 1px solid rgba(255, 240, 210, 0.11);
  background: linear-gradient(180deg, rgba(18, 22, 32, 0.93), rgba(9, 11, 17, 0.92));
}
.cg-growth-tile.is-owned { border-color: rgba(255, 226, 154, 0.34); box-shadow: inset 0 0 12px rgba(255, 196, 96, 0.12); }
.cg-growth-tile-art { width: 100%; height: 44px; display: flex; align-items: center; justify-content: center; overflow: hidden; font-size: 24px; }
.cg-growth-tile-art img { display: block; max-width: 100%; max-height: 100%; object-fit: contain; }
.cg-growth-tile-name { margin-top: 4px; font-size: 9.5px; font-weight: 700; line-height: 1.2; text-align: center; color: #ece2cf; }
.cg-growth-tile-stars { margin-top: 2px; font-size: 9px; letter-spacing: 1px; color: #ffe0a0; }
.cg-growth-tile-race { font-size: 7.5px; color: #8b8271; }
.cg-growth-tile-bonus { margin-top: 1px; font-size: 7px; line-height: 1.3; text-align: center; color: #8b8271; }
.cg-growth-tile-desc {
  margin-top: 2px; font-size: 7.5px; line-height: 1.35; text-align: center; color: #9c9280;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.cg-growth-hero-group { margin-bottom: 12px; }
.cg-growth-hero-rail { display: flex; align-items: flex-start; gap: 6px; max-height: 96px; padding-bottom: 2px; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
.cg-growth-hero-rail::-webkit-scrollbar { display: none; }
.cg-growth-hero-chip {
  flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; gap: 2px;
  min-width: 58px; max-width: 86px; padding: 6px 7px; border-radius: 12px;
  border: 1px solid rgba(255, 240, 210, 0.12); background: rgba(10, 13, 20, 0.74);
  color: #a89e8b; font-size: 9px; overflow: hidden;
}
.cg-growth-hero-chip.is-active {
  border-color: rgba(255, 226, 154, 0.6); color: #ffe6b0;
  background: linear-gradient(180deg, rgba(255, 226, 154, 0.2), rgba(120, 88, 32, 0.32));
}
.cg-growth-hero-chip-art { flex: 0 0 34px; width: 34px; height: 34px; font-size: 18px; border-radius: 9px; overflow: hidden; }
.cg-growth-hero-chip-art img { display: block; width: 100%; height: 100%; object-fit: contain; }
.cg-growth-hero-chip-name { font-weight: 700; }
.cg-growth-hero-chip-tag { font-size: 7px; color: #7fd3a0; }
.cg-growth-skill-icon { flex: 0 0 auto; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; overflow: hidden; font-size: 15px; }
.cg-growth-skill-icon img { display: block; width: 100%; height: 100%; object-fit: contain; }
.cg-growth-section { display: flex; align-items: center; gap: 6px; margin: 2px 0 6px; }
.cg-growth-section-title { font-size: 10px; font-weight: 800; letter-spacing: 1.5px; color: #e3b75f; }
.cg-growth-section-note { flex: 1 1 0; font-size: 8px; color: #8b8271; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cg-growth-more {
  flex: 0 0 auto; min-height: 24px; padding: 0 8px; border-radius: 8px;
  border: 1px solid rgba(255, 226, 154, 0.3); background: rgba(30, 36, 48, 0.82);
  color: #e3b75f; font-size: 8px; font-weight: 700;
}
.cg-growth-more:disabled { opacity: 0.5; color: #cdbfa5; }
.cg-growth-quest {
  display: flex; align-items: center; gap: 7px; padding: 8px 9px; border-radius: 11px;
  border: 1px solid rgba(255, 240, 210, 0.1); background: rgba(8, 11, 17, 0.62);
}
.cg-growth-quest.is-done { border-color: rgba(127, 211, 160, 0.36); background: rgba(14, 26, 22, 0.72); }
.cg-growth-quest-icon { flex: 0 0 auto; font-size: 15px; }
.cg-growth-quest-body { flex: 1 1 0; min-width: 0; }
.cg-growth-quest-name { font-size: 10px; font-weight: 700; }
.cg-growth-quest-sub { font-size: 8px; color: #9c9382; }
.cg-growth-quest-state { flex: 0 0 auto; font-size: 8px; font-weight: 700; color: #e3b75f; }
.cg-growth-quest.is-done .cg-growth-quest-state { color: #7fd3a0; }
.cg-growth-ach {
  display: flex; flex-direction: column; gap: 3px; padding: 7px 8px; border-radius: 11px;
  border: 1px solid rgba(255, 240, 210, 0.1); background: rgba(8, 11, 17, 0.62);
}
.cg-growth-ach.is-done { border-color: rgba(255, 226, 154, 0.42); background: rgba(26, 22, 12, 0.74); }
.cg-growth-ach-icon { font-size: 13px; }
.cg-growth-ach-name { font-size: 9px; font-weight: 700; line-height: 1.25; }
.cg-growth-ach-num { font-size: 8px; color: #9c9382; }
.cg-growth-foot { margin-top: 12px; padding-top: 8px; border-top: 1px dashed rgba(255, 240, 210, 0.1); font-size: 8px; letter-spacing: 0.5px; text-align: center; color: #7d7563; }
`;

export function injectGameStyles() {
    if (document.getElementById("cg-game-styles")) return;
    const style = document.createElement("style");
    style.id = "cg-game-styles";
    style.type = "text/css";
    style.appendChild(document.createTextNode(GAME_CSS));
    document.head.appendChild(style);
}
