/** 暗黑回响 · 界面样式（注入 <style>，兼容直接 JS 预览）。 */

export const GAME_CSS = `
#de-root {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  color: #e9e2d2;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-user-drag: none;
  pointer-events: none;
  --gold: #c9a227;
  --gold-bright: #f2d45c;
  --panel: rgba(10, 11, 16, 0.94);
  --panel-2: rgba(18, 19, 26, 0.96);
  --line: rgba(201, 162, 39, 0.34);
  --muted: #9a9486;
  --danger: #d64b3c;
  --life: #c73a3a;
  --mana: #3f6fd6;
}
#de-root * {
  box-sizing: border-box;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-user-drag: none;
  -webkit-tap-highlight-color: transparent;
}
#de-root input,
#de-root textarea,
#de-root [contenteditable]:not([contenteditable="false"]) {
  -webkit-user-select: text;
  user-select: text;
  -webkit-touch-callout: default;
}
#de-root img { -webkit-user-drag: none; user-drag: none; pointer-events: none; }
#de-root button {
  font-family: inherit;
  color: inherit;
  cursor: pointer;
}
/* 只清理没有类名的按钮，不覆盖 .de-btn / .de-inv-cell 等显式边框与背景。 */
#de-root button:not([class]) {
  border: none;
  background: none;
}
#de-root button:focus { outline: none; }
.de-serif { font-family: "Noto Serif SC", "Songti SC", "STSong", Georgia, serif; }

/* ---------------------------- 菜单 ---------------------------- */
.de-menu {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  overflow-y: auto;
  touch-action: pan-y;
  -webkit-overflow-scrolling: touch;
  pointer-events: auto;
  padding: 24px 18px 40px;
  background:
    radial-gradient(circle at 50% 18%, rgba(201, 162, 39, 0.07), transparent 42%),
    linear-gradient(180deg, rgba(5, 6, 9, 0.45), rgba(5, 6, 9, 0.82) 62%, rgba(5, 6, 9, 0.96));
  display: none;
}
.de-menu.is-visible { display: block; }
.de-menu__inner {
  width: min(1040px, 100%);
  margin: 0 auto;
  padding-top: 18px;
  padding-top: max(18px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 8px));
}
.de-kicker {
  color: var(--gold);
  letter-spacing: 0.32em;
  font-size: 11px;
  text-align: center;
  text-transform: uppercase;
}
.de-title {
  font-family: "Noto Serif SC", "Songti SC", "STSong", Georgia, serif;
  font-size: clamp(40px, 8vw, 78px);
  line-height: 1.05;
  letter-spacing: 0.18em;
  text-align: center;
  margin: 8px 0 4px;
  color: #f4ead1;
  text-shadow: 0 0 28px rgba(201, 162, 39, 0.28), 0 3px 0 rgba(0, 0, 0, 0.65);
}
.de-subtitle {
  text-align: center;
  color: #b9b2a2;
  font-size: 13px;
  line-height: 1.7;
  max-width: 680px;
  margin: 0 auto 18px;
}
.de-menu__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-bottom: 18px;
}
.de-btn {
  border: 1px solid var(--line);
  background: linear-gradient(180deg, rgba(36, 31, 24, 0.9), rgba(15, 14, 18, 0.95));
  color: #e9e2d2;
  padding: 9px 18px;
  font-size: 13px;
  letter-spacing: 0.06em;
  border-radius: 2px;
  transition: border-color .16s, color .16s, background .16s, transform .16s;
  pointer-events: auto;
}
.de-btn:hover { border-color: rgba(242, 212, 92, 0.75); color: #fff4cf; background: linear-gradient(180deg, rgba(56, 47, 32, 0.95), rgba(22, 19, 20, 0.95)); }
.de-btn:active { transform: translateY(1px); }
.de-btn--primary {
  border-color: rgba(201, 162, 39, 0.72);
  background: linear-gradient(180deg, #4a3a1b, #20170c);
  color: #ffe9a8;
  box-shadow: 0 0 18px rgba(201, 162, 39, 0.15);
}
.de-btn--ghost { background: rgba(12, 12, 16, 0.55); color: #b9b2a2; }
.de-btn--danger { border-color: rgba(214, 75, 60, 0.55); color: #ffb0a0; }
.de-btn--small { padding: 5px 10px; font-size: 12px; }
.de-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.de-continue {
  width: 100%;
  max-width: 560px;
  margin: 0 auto 16px;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  gap: 14px;
  border: 1px solid rgba(201, 162, 39, 0.45);
  background: linear-gradient(90deg, rgba(41, 32, 17, 0.88), rgba(13, 13, 17, 0.9));
  border-radius: 3px;
  text-align: left;
  pointer-events: auto;
}
.de-continue__glyph {
  width: 42px; height: 42px; border-radius: 50%;
  display: grid; place-items: center;
  border: 1px solid var(--line);
  color: var(--gold-bright);
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 20px;
  flex: 0 0 auto;
}
.de-continue__main { flex: 1; min-width: 0; }
.de-continue__name { font-size: 14px; color: #f4ead1; }
.de-continue__meta { font-size: 11px; color: var(--muted); margin-top: 3px; }
.de-class-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.de-class-card {
  text-align: left;
  padding: 14px 14px 12px;
  border: 1px solid rgba(201, 162, 39, 0.2);
  background: linear-gradient(180deg, rgba(24, 23, 29, 0.92), rgba(10, 11, 15, 0.95));
  border-radius: 3px;
  transition: transform .16s, border-color .16s, box-shadow .16s;
  pointer-events: auto;
  position: relative;
  overflow: hidden;
}
.de-class-card::after {
  content: "";
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  background: radial-gradient(circle at 80% 0%, rgba(255, 255, 255, 0.06), transparent 45%);
  pointer-events: none;
}
.de-class-card:hover { transform: translateY(-2px); border-color: rgba(242, 212, 92, 0.55); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45); }
.de-class-card__head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.de-class-card__glyph {
  width: 38px; height: 38px; border-radius: 50%;
  display: grid; place-items: center;
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 18px;
  border: 1px solid currentColor;
  background: rgba(0, 0, 0, 0.35);
  flex: 0 0 auto;
}
.de-class-card__name { font-family: "Noto Serif SC", Georgia, serif; font-size: 17px; letter-spacing: 0.08em; }
.de-class-card__title { font-size: 10px; color: var(--muted); letter-spacing: 0.16em; margin-top: 2px; }
.de-class-card__role { font-size: 11px; color: var(--gold); margin-bottom: 6px; }
.de-class-card__desc {
  font-size: 11px; line-height: 1.75; color: #cfc8b8;
  min-height: 72px; height: auto; max-height: none;
  white-space: normal; overflow: visible; word-wrap: break-word;
}
.de-class-card__meta { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; font-size: 10px; color: #8f897c; }
.de-class-card__skills { display: flex; gap: 5px; margin-top: 9px; }
.de-class-card__footer { display: flex; justify-content: flex-end; margin-top: 8px; }
.de-class-card__demo {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 24px; padding: 3px 9px; border: 1px solid rgba(242, 212, 92, 0.42);
  border-radius: 3px; background: rgba(0, 0, 0, 0.38); color: var(--gold-bright);
  font-size: 10px; letter-spacing: 0.06em; cursor: pointer; pointer-events: auto;
}
.de-class-card__demo:hover, .de-class-card__demo:focus { border-color: var(--gold); background: rgba(242, 212, 92, 0.14); outline: none; }
.de-skill-chip {
  width: 22px; height: 22px; border: 1px solid rgba(201, 162, 39, 0.24);
  display: grid; place-items: center; font-size: 11px; color: #cfc7b4;
  background: rgba(0, 0, 0, 0.3);
}
.de-menu__hint {
  text-align: center;
  color: #817b6e;
  font-size: 11px;
  line-height: 1.7;
  margin-top: 18px;
}
.de-menu__trade {
  margin-top: 10px;
  text-align: center;
  font-size: 10px;
  color: #776f62;
}

/* ---------------------------- HUD ---------------------------- */
.de-hud {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  pointer-events: none;
  display: none;
}
.de-hud.is-visible { display: block; }
.de-hud__top {
  position: absolute;
  top: 0; left: 0; right: 0;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px 0;
  padding-top: max(12px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 8px));
}
.de-location { display: flex; align-items: baseline; gap: 8px; }
.de-depth {
  font-family: "Noto Serif SC", Georgia, serif;
  color: var(--gold-bright);
  font-size: 16px;
  letter-spacing: 0.08em;
  text-shadow: 0 1px 4px #000;
}
.de-theme { color: #b9b2a2; font-size: 11px; letter-spacing: 0.12em; }
.de-mobile-gold { display: none; color: #f2d45c; font-size: 10px; margin-left: 6px; }
.de-kills { color: #9a9486; font-size: 10px; margin-left: 8px; text-shadow: 0 1px 3px #000; }
.de-title-badge { display: none; margin-left: 8px; color: #f2d45c; font-size: 10px; letter-spacing: 0.08em; text-shadow: 0 1px 4px #000; }
.de-title-badge.is-visible { display: inline; }
.de-challenge-badge {
  display: none;
  margin-left: 6px;
  padding: 1px 6px;
  border: 1px solid rgba(214, 120, 60, 0.45);
  border-radius: 2px;
  color: #f2a45c;
  font-size: 10px;
  letter-spacing: 0.06em;
  background: rgba(40, 18, 10, 0.55);
  text-shadow: 0 1px 3px #000;
  white-space: nowrap;
}
.de-challenge-badge.is-visible { display: inline-flex; align-items: center; }
@media (max-width: 900px), (pointer: coarse) {
  .de-kills { margin-left: 6px; font-size: 9px; }
  .de-title-badge { margin-left: 6px; font-size: 9px; }
}
.de-resources { display: flex; gap: 12px; align-items: center; font-size: 11px; color: #cfc7b4; text-shadow: 0 1px 3px #000; }
.de-resources b { color: var(--gold-bright); font-weight: 600; }
.de-hud__right { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; pointer-events: none; }
.de-hud__buttons { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; pointer-events: auto; }
.de-hud__radar {
  position: relative;
  width: 96px;
  height: 96px;
  pointer-events: none;
  opacity: 0.97;
  filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.55));
}
#de-root .de-hud__radar canvas { display: block; width: 96px; height: 96px; }
/* 回程卷轴：挪到小地图（雷达）左侧，远离右下技能球，避免手机误触。桌面端仍用 HUD 药水槽 T 键。 */
.de-radar-town {
  display: none;
  position: absolute;
  right: calc(100% + 6px);
  top: 50%;
  transform: translateY(-50%);
  width: 40px; height: 40px;
  border: 1px solid rgba(201, 162, 39, 0.32);
  background: rgba(8, 9, 13, 0.86);
  color: #f2d45c;
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 12px;
  place-items: center;
  pointer-events: auto;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.de-radar-town:active { background: rgba(201, 162, 39, 0.22); }
@media (max-width: 900px), (pointer: coarse) {
  .de-radar-town { display: grid; }
}
.de-hud-btn {
  border: 1px solid rgba(201, 162, 39, 0.28);
  background: rgba(8, 9, 13, 0.68);
  color: #cfc7b4;
  font-size: 11px;
  padding: 6px 9px;
  border-radius: 2px;
  pointer-events: auto;
}
.de-hud-btn:hover { border-color: rgba(242, 212, 92, 0.65); color: #fff4cf; }
.de-hud-btn[data-panel="quest"] {
  min-width: 44px;
  min-height: 44px;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
}

/* 目标卡：贴左上角下方，可收起；不阻挡摇杆/技能/药水/Boss 雷达。 */
.de-quest-card {
  position: absolute;
  z-index: 20;
  left: max(8px, env(safe-area-inset-left, 0px));
  top: max(64px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 4px));
  width: min(286px, 40vw);
  max-height: 116px;
  overflow: hidden;
  padding: 3px 6px 4px;
  border: 1px solid rgba(201, 162, 39, 0.26);
  background: linear-gradient(180deg, rgba(8, 10, 14, 0.76), rgba(5, 6, 9, 0.58));
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.34);
  color: #cfc7b4;
  font-size: 10px;
  line-height: 1.35;
  pointer-events: none;
  display: none;
}
.de-quest-card.is-visible { display: block; }
.de-quest-card.is-collapsed { max-height: 36px; }
.de-quest-card.is-collapsed .de-quest-card__rows { display: none; }
.de-quest-card__head {
  display: flex; align-items: center; justify-content: space-between; gap: 3px;
  color: var(--gold-bright, #f2d45c);
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 10px;
  line-height: 1.2;
  margin-bottom: 2px;
  white-space: nowrap;
  overflow: hidden;
}
.de-quest-card__head > span:first-child { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.de-quest-card__progress {
  flex: 0 0 auto; color: #f2d45c; font-size: 9px;
  font-family: "PingFang SC", "Microsoft YaHei", sans-serif;
  font-variant-numeric: tabular-nums;
}
.de-quest-card__btn {
  /* 移动摇杆的透明触控区在 DOM 后段，按钮需单独抬层，避免点击被摇杆截获。 */
  position: relative;
  z-index: 4;
  pointer-events: auto;
  min-width: 36px;
  min-height: 26px;
  padding: 1px 5px;
  border: 1px solid rgba(201, 162, 39, 0.3);
  background: rgba(8, 9, 13, 0.8);
  color: #e9e2d2;
  font-size: 10px;
  line-height: 1.1;
  border-radius: 2px;
  flex: 0 0 auto;
}
.de-quest-card__toggle { min-width: 24px; padding: 0 2px; font-size: 12px; line-height: 1; }
.de-quest-card__rows { white-space: normal; pointer-events: none; }
.de-quest-card__head > span { pointer-events: none; }
.de-quest-row { display: flex; align-items: baseline; gap: 5px; min-height: 13px; font-size: 10px; line-height: 1.3; }
.de-quest-row__mark { color: #8f897c; flex: 0 0 auto; }
.de-quest-row__label { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.de-quest-row__value { flex: 0 0 auto; color: #f2d45c; font-size: 9px; }
.de-quest-row.is-done .de-quest-row__mark,
.de-quest-row.is-done .de-quest-row__value { color: #8adfa5; }
.de-quest-row.is-locked { opacity: 0.62; }
.de-quest-row--side .de-quest-row__mark { color: #7cc8ff; }
.de-quest-row--pending .de-quest-row__mark { color: #f2a45c; }
@media (max-width: 900px), (pointer: coarse) {
  /* 移动端顶部还有生命/法力细条；目标卡从细条下方开始，避免遮住血量。
     窄屏限宽 min(220px, 42vw)、限高；卡体不拦截触控，只有头部按钮可点。 */
  .de-quest-card {
    width: min(220px, 42vw);
    max-height: 100px;
    top: max(64px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 4px));
  }
  .de-quest-card.is-collapsed { max-height: 36px; }
  .de-quest-card__btn { min-width: 36px; min-height: 26px; }
}

/* 目标详情与待领取 */
.de-quest-detail-row {
  display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
  padding: 5px 0; border-bottom: 1px dashed rgba(201, 162, 39, 0.12);
  font-size: 12px; color: #d8d0b8;
}
.de-quest-detail-row b { color: #f2d45c; font-weight: 600; }
.de-quest-detail-row.is-done, .de-quest-detail-row.is-done b { color: #8adfa5; }
.de-quest-pending-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 5px 0; border-bottom: 1px dashed rgba(201, 162, 39, 0.12);
  font-size: 12px; color: #d8d0b8;
}
/* 二选一奖励：选项较多时换行，不压缩玩家可读的装备名。 */
.de-quest-choice-row { flex-wrap: wrap; align-items: flex-start; }
.de-quest-choice-actions { flex: 1 1 100%; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.de-quest-choice-btn { max-width: 100%; white-space: normal; text-align: left; }

/* 营地 HUD：独立区域身份；隐藏战斗专有部件，保留移动、快捷入口与交互。 */
.de-camp-banner {
  display: none;
  position: absolute;
  left: max(12px, env(safe-area-inset-left, 0px));
  top: max(96px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 30px));
  min-width: 190px;
  padding: 7px 10px 8px;
  border-left: 2px solid rgba(216, 180, 95, 0.85);
  background: linear-gradient(90deg, rgba(9, 9, 8, 0.78), rgba(9, 9, 8, 0.28));
  pointer-events: none;
  color: #e9e2d2;
}
.de-camp-banner.is-visible { display: block; }
.de-camp-banner__title {
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 18px;
  letter-spacing: 0.16em;
  color: #f2d45c;
  text-shadow: 0 1px 4px #000;
}
.de-camp-banner__sub { font-size: 10px; color: #b9b2a2; letter-spacing: 0.14em; margin-top: 2px; }
.de-camp-banner__hint { font-size: 10px; color: #8f897c; margin-top: 5px; line-height: 1.45; }
.de-hud.is-camp .de-orbs,
.de-hud.is-camp .de-skillbar,
.de-hud.is-camp .de-mobile-skills,
.de-hud.is-camp .de-mobile-potions,
.de-hud.is-camp .de-aim,
.de-hud.is-camp .de-hud__radar,
.de-hud.is-camp .de-mobile-bars,
.de-hud.is-camp .de-xpbar,
.de-hud.is-camp .de-aura-badge,
.de-hud.is-camp .de-buffs,
.de-hud.is-camp .de-quest-card { display: none !important; }
.de-hud.is-camp .de-pickup-btn {
  border-color: rgba(242, 212, 92, 0.55);
  background: rgba(32, 26, 12, 0.88);
  color: #ffe9a8;
  font-size: 11px;
}
@media (max-width: 900px), (pointer: coarse) {
  .de-camp-banner { top: max(118px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 42px)); }
}
@media (orientation: landscape) and (max-height: 520px) {
  .de-camp-banner { top: max(62px, calc(var(--pm-header-top, 0px) + var(--pm-safe-top, 0px) + 54px)); }
}

.de-orbs {
  position: absolute;
  bottom: 16px;
  left: 18px;
  right: 18px;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  pointer-events: none;
}
.de-orb {
  width: 92px; height: 92px; border-radius: 50%;
  position: relative;
  overflow: hidden;
  border: 2px solid rgba(201, 162, 39, 0.45);
  background: radial-gradient(circle at 38% 30%, rgba(255, 255, 255, 0.1), rgba(0, 0, 0, 0.78) 70%);
  box-shadow: 0 0 24px rgba(0, 0, 0, 0.8), inset 0 0 18px rgba(0, 0, 0, 0.85);
}
.de-orb__fill {
  position: absolute; left: 0; right: 0; bottom: 0;
  transition: height .18s linear;
  opacity: 0.88;
}
.de-orb--life .de-orb__fill { background: linear-gradient(180deg, #ef5b4e, #8e1a1a); }
.de-orb--stamina { width: 76px; height: 76px; border-color: rgba(232, 196, 92, 0.42); }
.de-orb--stamina .de-orb__fill { background: linear-gradient(180deg, #e8c45c, #6b5a22); }
.de-orb--mana .de-orb__fill { background: linear-gradient(180deg, #5b9bff, #1c3f9a); }
.de-orb::after {
  content: "";
  position: absolute;
  left: 12%; top: 8%;
  width: 55%; height: 32%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.18), transparent 70%);
  pointer-events: none;
}
.de-orb__text {
  position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  display: flex; align-items: center; justify-content: center;
  flex-direction: column;
  font-size: 10px; color: #fff3dd; text-shadow: 0 1px 3px #000;
  font-variant-numeric: tabular-nums;
  z-index: 2;
}
.de-orb__text b { font-size: 12px; }
.de-cloud-status { margin-top: 8px; font-size: 11px; color: #b9b2a2; text-shadow: 0 1px 2px #000; min-height: 16px; }
.de-cloud-status--ready { color: #9bd8a0; }
.de-cloud-status--offline { color: #f2a45c; }
.de-cloud-status--anonymous { color: #cfc8b8; }
.de-cloud-status--logging, .de-cloud-status--loading { color: #f2d45c; }
.de-mobile-bars { display: none; }

.de-xpbar {
  position: absolute;
  left: 50%; bottom: 78px;
  transform: translateX(-50%);
  width: min(460px, calc(100% - 260px));
  height: 12px;
  border: 1px solid rgba(201, 162, 39, 0.25);
  background: rgba(5, 6, 9, 0.76);
  overflow: hidden;
  pointer-events: none;
}
.de-xpbar__fill { height: 100%; background: linear-gradient(90deg, #5b4a1a, #c9a227); opacity: 0.8; transition: width .2s; }
.de-xpbar__text {
  position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  display: flex; align-items: center; justify-content: center;
  font-size: 9px; color: #e9e2d2; text-shadow: 0 1px 2px #000;
  letter-spacing: 0.06em;
}
.de-aura-badge {
  position: absolute;
  left: 50%; bottom: 98px;
  transform: translateX(-50%);
  font-size: 10px;
  color: #f2d45c;
  text-shadow: 0 1px 3px #000;
  display: none;
  letter-spacing: 0.12em;
}
.de-aura-badge.is-visible { display: block; }
.de-buffs {
  position: absolute;
  left: 50%; bottom: 116px;
  transform: translateX(-50%);
  display: flex; gap: 6px; flex-wrap: wrap; justify-content: center;
  pointer-events: none;
}
.de-buff {
  font-size: 9px; padding: 2px 6px;
  border: 1px solid rgba(201, 162, 39, 0.22);
  background: rgba(5, 6, 9, 0.6);
  color: #d8d0b8;
}

.de-skillbar {
  position: absolute;
  left: 50%; bottom: 18px;
  transform: translateX(-50%);
  display: flex;
  gap: 7px;
  align-items: flex-end;
  pointer-events: auto;
}
.de-skill-slot {
  width: 54px; height: 54px;
  border: 1px solid rgba(201, 162, 39, 0.35);
  background: linear-gradient(180deg, rgba(21, 20, 26, 0.94), rgba(8, 8, 12, 0.96));
  position: relative;
  display: grid;
  place-items: center;
  pointer-events: auto;
  touch-action: none;
}
.de-skill-slot:hover { border-color: rgba(242, 212, 92, 0.7); }
.de-skill-slot__icon { font-family: "Noto Serif SC", Georgia, serif; font-size: 20px; color: #f2e6c8; }
.de-skill-slot__key {
  position: absolute; left: 3px; top: 2px;
  font-size: 9px; color: #8f897c;
}
.de-skill-slot__cd {
  position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  z-index: 4;
  border-radius: inherit;
  background: rgba(0, 0, 0, 0.76);
  display: none;
  align-items: center; justify-content: center;
  font-size: 12px; font-weight: 700; color: #fff4cf;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 3px #000;
  pointer-events: none;
}
.de-mobile-skill__cd { font-size: 12px; }
.de-skill-slot.is-cooling, .de-mobile-skill.is-cooling { cursor: default; }
.de-skill-slot__cd.is-visible { display: flex; }
.de-skill-slot__rank {
  position: absolute; right: 3px; bottom: 2px;
  font-size: 9px; color: var(--gold-bright);
}
.de-skill-slot.is-locked { opacity: 0.38; }
.de-potions { display: flex; gap: 6px; margin-left: 4px; }
.de-potion-slot {
  width: 46px; height: 46px;
  border: 1px solid rgba(201, 162, 39, 0.28);
  background: rgba(8, 8, 12, 0.9);
  position: relative; display: grid; place-items: center;
  pointer-events: auto;
}
.de-potion-slot__icon { font-size: 16px; max-width: 28px; max-height: 28px; object-fit: contain; }
.de-potion-slot__count {
  position: absolute; right: 2px; bottom: 1px;
  font-size: 10px; color: #f2e6c8; text-shadow: 0 1px 2px #000;
}
.de-potion-slot__key { position: absolute; left: 3px; top: 2px; font-size: 9px; color: #8f897c; }

/* ---------------------------- 移动端控制 ---------------------------- */
.de-mobile-controls { display: none; }
.de-move-pad {
  position: absolute;
  left: 0;
  bottom: 0;
  width: min(44%, 300px);
  height: 220px;
  pointer-events: auto;
  touch-action: none;
  z-index: 1;
}
@media (max-width: 900px), (pointer: coarse) {
  .de-orbs { display: none; }
  .de-mobile-bars {
    display: flex; gap: 8px;
    position: absolute; left: 12px; right: 12px;
    top: max(58px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 42px));
    pointer-events: none;
  }
  .de-mobile-bar { flex: 1; height: 8px; background: rgba(5, 6, 9, 0.7); border: 1px solid rgba(201, 162, 39, 0.22); position: relative; overflow: hidden; }
  .de-mobile-bar__fill { height: 100%; transition: width .18s; }
  .de-mobile-bar--life .de-mobile-bar__fill { background: linear-gradient(90deg, #8e1a1a, #ef5b4e); }
  .de-mobile-bar--mana .de-mobile-bar__fill { background: linear-gradient(90deg, #1c3f9a, #5b9bff); }
  .de-mobile-bar--stamina { border-color: rgba(232, 196, 92, 0.5); }
  .de-mobile-bar--stamina .de-mobile-bar__fill { background: linear-gradient(90deg, #6b5a22, #e8c45c); }
  /* 祝福条让开移动端血/法力细条（细条在头部 +42px）。选择器提权，避免被文件后部的基础规则覆盖。 */
  .de-hud .de-blessing-bar { top: max(64px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 58px)); }
  .de-mobile-bar__text { position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  inset: 0; font-size: 8px; display: flex; align-items: center; justify-content: center; text-shadow: 0 1px 2px #000; }
  .de-xpbar { bottom: 176px; width: calc(100% - 32px); }
  .de-aura-badge { bottom: 194px; }
  .de-buffs { bottom: 208px; }
  .de-skillbar { display: none; }
  .de-resources { display: none; }
  .de-mobile-gold { display: inline; }
  .de-hud__top { padding-left: 10px; padding-right: 10px; }
  .de-hud-btn { padding: 5px 6px; font-size: 9px; }
  .de-hud__buttons { gap: 4px; }
  .de-hud__right { gap: 4px; }
  .de-hud__radar { width: 84px; height: 84px; }
  #de-root .de-hud__radar canvas { width: 84px; height: 84px; }
  .de-mobile-controls { display: block; }
}
.de-joystick, .de-aim {
  position: absolute;
  bottom: 24px;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  width: 116px; height: 116px;
  border-radius: 50%;
  border: 1px solid rgba(201, 162, 39, 0.28);
  background: radial-gradient(circle, rgba(30, 30, 38, 0.42), rgba(5, 6, 9, 0.42) 72%);
  touch-action: none;
}
.de-joystick { left: 18px; pointer-events: none; }
.de-aim { right: 18px; border-color: rgba(111, 140, 255, 0.36); pointer-events: auto; }
.de-joystick::before, .de-aim::before {
  content: "";
  position: absolute; inset: 12%;
  border-radius: 50%;
  border: 1px dashed rgba(255, 255, 255, 0.12);
}
.de-joystick__thumb, .de-aim__thumb {
  position: absolute;
  left: 50%; top: 50%;
  width: 46px; height: 46px;
  margin: -23px 0 0 -23px;
  border-radius: 50%;
  border: 1px solid rgba(201, 162, 39, 0.45);
  background: radial-gradient(circle at 38% 32%, rgba(242, 212, 92, 0.3), rgba(20, 20, 26, 0.9) 70%);
  box-shadow: 0 0 18px rgba(201, 162, 39, 0.16);
  pointer-events: none;
}
.de-aim .de-aim__thumb {
  width: 50px; height: 50px; margin: -25px 0 0 -25px;
  border-color: rgba(111, 140, 255, 0.5);
  background: radial-gradient(circle at 38% 32%, rgba(111, 140, 255, 0.34), rgba(20, 20, 30, 0.92) 70%);
}
.de-attack {
  position: absolute;
  right: 150px;
  bottom: 46px;
  bottom: calc(46px + env(safe-area-inset-bottom, 0px));
  width: 70px; height: 70px;
  border-radius: 50%;
  border: 1px solid rgba(214, 75, 60, 0.55);
  background: radial-gradient(circle at 40% 35%, rgba(214, 75, 60, 0.5), rgba(30, 8, 8, 0.86) 70%);
  color: #ffd8c8;
  font-size: 12px;
  pointer-events: auto;
  touch-action: none;
  display: flex;
  align-items: center;
  justify-content: center;
}
.de-attack__glyph { width: 28px; height: 28px; display: block; }
.de-mobile-skills {
  position: absolute;
  right: 16px;
  bottom: 150px;
  bottom: calc(150px + env(safe-area-inset-bottom, 0px));
  display: grid;
  grid-template-columns: repeat(2, 46px);
  gap: 6px;
  pointer-events: auto;
  z-index: 3;
}
.de-mobile-skill {
  width: 46px; height: 46px;
  border: 1px solid rgba(201, 162, 39, 0.32);
  background: rgba(8, 8, 12, 0.86);
  display: grid; place-items: center;
  position: relative;
  touch-action: none;
}
.de-mobile-skill__icon { font-family: "Noto Serif SC", Georgia, serif; font-size: 17px; color: #f2e6c8; text-shadow: 0 1px 3px #000; }
.de-mobile-skill__rank { position: absolute; right: 2px; bottom: 1px; font-size: 8px; color: var(--gold-bright); }
.de-mobile-skill.is-locked { opacity: 0.52; }
.de-mobile-potions {
  position: absolute;
  left: 18px;
  bottom: 150px;
  bottom: calc(150px + env(safe-area-inset-bottom, 0px));
  display: flex; flex-direction: column; gap: 6px;
  pointer-events: auto;
  z-index: 3;
}
.de-mobile-small {
  width: 42px; height: 42px;
  border: 1px solid rgba(201, 162, 39, 0.3);
  background: rgba(8, 8, 12, 0.86);
  display: grid; place-items: center;
  font-size: 11px;
  position: relative;
  touch-action: none;
}
.de-mobile-small__count { position: absolute; right: 2px; bottom: 1px; font-size: 9px; color: #f2e6c8; }
.de-pickup-btn {
  position: absolute;
  left: 146px;
  bottom: 34px;
  bottom: calc(34px + env(safe-area-inset-bottom, 0px));
  width: 54px; height: 54px;
  z-index: 3;
  border-radius: 50%;
  border: 1px solid rgba(70, 224, 138, 0.4);
  background: rgba(8, 24, 14, 0.82);
  color: #b8ffd0;
  font-size: 11px;
  pointer-events: auto;
  touch-action: none;
  display: none;
}
.de-pickup-btn.is-visible {
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ---------------------------- 技能拖拽瞄准 ---------------------------- */
.de-skill-slot.is-dragging, .de-mobile-skill.is-dragging {
  border-color: rgba(242, 212, 92, 0.92);
  box-shadow: 0 0 20px rgba(242, 212, 92, 0.3);
}
.de-skill-drag {
  position: absolute;
  left: 0; top: 0;
  width: 104px; height: 104px;
  margin: -52px 0 0 -52px;
  display: none;
  z-index: 46;
  pointer-events: none;
  --aim-x: 0px;
  --aim-y: 0px;
  --aim-angle: 0deg;
  --aim-power: 0;
}
.de-skill-drag.is-visible { display: block; }
.de-skill-drag__ring {
  position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  border-radius: 50%;
  border: 2px solid rgba(242, 212, 92, 0.62);
  background: radial-gradient(circle, rgba(201, 162, 39, 0.2), rgba(5, 6, 9, 0.7) 70%);
  box-shadow: 0 0 28px rgba(0, 0, 0, 0.55), 0 0 14px rgba(242, 212, 92, 0.16);
}
.de-skill-drag__ring::before {
  content: "";
  position: absolute; inset: 18%;
  border-radius: 50%;
  border: 1px dashed rgba(255, 255, 255, 0.16);
}
.de-skill-drag__thumb {
  position: absolute;
  left: 50%; top: 50%;
  width: 32px; height: 32px;
  margin: -16px 0 0 -16px;
  border-radius: 50%;
  border: 1px solid rgba(242, 212, 92, 0.72);
  background: radial-gradient(circle at 38% 32%, rgba(242, 212, 92, 0.5), rgba(20, 20, 26, 0.94) 70%);
  box-shadow: 0 0 18px rgba(242, 212, 92, 0.2);
  transform: translate(var(--aim-x), var(--aim-y));
}
.de-skill-drag__arrow {
  position: absolute;
  left: 50%; top: 50%;
  width: 3px; height: 42px;
  margin-left: -1.5px;
  transform-origin: 50% 100%;
  transform: translateY(-100%) rotate(var(--aim-angle));
  opacity: 0;
  background: linear-gradient(180deg, rgba(242, 212, 92, 0), rgba(242, 212, 92, 0.95));
}
.de-skill-drag.is-aiming .de-skill-drag__arrow {
  opacity: calc(0.35 + var(--aim-power) * 0.65);
}
.de-skill-drag__label {
  position: absolute;
  left: 50%; bottom: 3px;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 8px;
  color: #f2e6c8;
  text-shadow: 0 1px 3px #000;
  letter-spacing: 0.03em;
}

/* ---------------------------- 面板 ---------------------------- */
.de-panel-layer {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  z-index: 40;
  display: none;
  pointer-events: auto;
  background: rgba(3, 4, 7, 0.84);
  backdrop-filter: blur(2px);
}
.de-panel-layer.is-visible { display: flex; align-items: center; justify-content: center; padding: 14px; }
/* 触摸设备去掉整屏 backdrop-filter：面板打开时不再每帧模糊 3D 画布，点击更跟手且明显降温。 */
@media (pointer: coarse), (max-width: 900px) {
  .de-panel-layer {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: rgba(3, 4, 7, 0.9);
  }
  #de-root .de-blessing {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: rgba(3, 4, 7, 0.9);
  }
}

/* ---- 技能详情悬浮窗：点技能图标弹出，点遮罩/任意处关闭 ---- */
.de-skill-pop {
  position: absolute; inset: 0; z-index: 45;
  display: flex; align-items: center; justify-content: center;
  padding: 14px;
  /* #de-root 默认 pointer-events:none；此层挂在面板层外，必须显式开启才能接收点击。 */
  pointer-events: auto;
}
.de-skill-pop__scrim {
  position: absolute; inset: 0;
  background: rgba(3, 4, 7, 0.72);
  backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);
}
.de-skill-pop__card {
  position: relative; z-index: 1;
  width: min(460px, 100%);
  max-height: min(84vh, 720px); overflow: auto;
  border: 1px solid rgba(201, 162, 39, 0.55);
  background:
    linear-gradient(180deg, rgba(24, 22, 29, 0.99), rgba(9, 10, 14, 0.99)),
    radial-gradient(circle at 50% 0%, rgba(201, 162, 39, 0.1), transparent 50%);
  box-shadow: 0 24px 90px rgba(0, 0, 0, 0.85), inset 0 0 0 1px rgba(0, 0, 0, 0.5);
  padding: 16px 18px 18px;
  animation: de-skill-pop-in 0.14s ease-out;
}
@keyframes de-skill-pop-in {
  from { opacity: 0; transform: translateY(8px) scale(0.985); }
  to { opacity: 1; transform: none; }
}
.de-skill-pop__close {
  position: absolute; top: 8px; right: 10px; z-index: 2;
  width: 28px; height: 28px; line-height: 1;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.3); color: #b9b2a2;
  font-size: 18px; cursor: pointer;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
.de-skill-pop__close:hover { color: #f4ead1; border-color: rgba(201, 162, 39, 0.5); }
.de-skill-pop__head { border-bottom: 1px solid rgba(201, 162, 39, 0.22); padding: 0 30px 9px 0; }
.de-skill-pop__title { font-family: "Noto Serif SC", Georgia, serif; font-size: 17px; color: #f4ead1; letter-spacing: 0.05em; }
.de-skill-pop__lv { font-size: 12px; color: #c9a227; margin-left: 4px; }
.de-skill-pop__meta { font-size: 9px; color: var(--muted); margin-top: 4px; line-height: 1.5; }
.de-skill-pop__mech { font-size: 10px; color: #b9b2a2; line-height: 1.65; margin: 10px 0 12px; }
.de-skill-pop__section-title {
  font-size: 10px; color: #c9a227; letter-spacing: 0.04em;
  margin: 10px 0 5px; padding-top: 8px; border-top: 1px dashed rgba(201, 162, 39, 0.22);
}
.de-skill-pop__empty { font-size: 10px; color: #6f6652; padding: 4px 0; }
.de-skill-pop__branches { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.de-skill-pop__branch {
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(0, 0, 0, 0.22); padding: 8px;
}
.de-skill-pop__branch.is-active { border-color: rgba(201, 162, 39, 0.5); background: rgba(201, 162, 39, 0.08); }
.de-skill-pop__branch-name { font-size: 11px; color: #e9e2d2; margin-bottom: 5px; }
.de-skill-pop__branch.is-active .de-skill-pop__branch-name { color: #f2d45c; }
.de-skill-pop__tag { font-size: 8px; color: #8adfa5; border: 1px solid rgba(138, 223, 165, 0.4); padding: 1px 4px; margin-left: 3px; }
@media (max-width: 720px) {
  .de-skill-pop__branches { grid-template-columns: 1fr; }
  .de-skill-pop__card { padding: 13px 13px 15px; }
}
.de-panel {
  width: min(1000px, 100%);
  max-height: min(88vh, 860px);
  overflow: auto;
  border: 1px solid rgba(201, 162, 39, 0.42);
  background:
    linear-gradient(180deg, rgba(21, 20, 27, 0.97), rgba(8, 9, 13, 0.98)),
    radial-gradient(circle at 50% 0%, rgba(201, 162, 39, 0.08), transparent 45%);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.75);
  padding: 16px 18px 18px;
  position: relative;
}
.de-panel__head {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid rgba(201, 162, 39, 0.2);
  padding-bottom: 10px;
  margin-bottom: 13px;
}
/* 面板头部左侧区：放「返回角色选择」等主导航按钮，紧挨标题。 */
.de-panel__head-start { display: flex; align-items: center; gap: 12px; min-width: 0; }
.de-panel__lead-btn { flex: 0 0 auto; white-space: nowrap; }
.de-panel__title {
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 19px;
  letter-spacing: 0.12em;
  color: #f4ead1;
}
.de-panel__sub { color: var(--muted); font-size: 11px; margin-top: 3px; }
.de-panel__close {
  width: 30px; height: 30px;
  border: 1px solid rgba(201, 162, 39, 0.28);
  background: rgba(0, 0, 0, 0.28);
  color: #cfc7b4;
  font-size: 16px;
  line-height: 1;
  pointer-events: auto;
}
.de-panel__close:hover { border-color: var(--gold-bright); color: #fff; }
.de-panel__grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(260px, 0.9fr); gap: 16px; }
.de-panel__section { border: 1px solid rgba(255, 255, 255, 0.05); background: rgba(255, 255, 255, 0.018); padding: 10px 11px; margin-bottom: 10px; }
.de-panel__section-title { font-size: 11px; letter-spacing: 0.16em; color: var(--gold); margin-bottom: 8px; }
.de-panel__hint { font-size: 11px; line-height: 1.6; color: var(--muted); }
.de-panel__row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.de-panel__spacer { flex: 1; }

/* 装备 / 背包 */
.de-equip-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  margin-bottom: 10px;
}
.de-equip-slot {
  aspect-ratio: 1 / 1;
  min-height: 52px;
  border: 1px solid rgba(201, 162, 39, 0.18);
  background: rgba(0, 0, 0, 0.28);
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  gap: 2px;
  position: relative;
  pointer-events: auto;
  overflow: hidden;
}
.de-equip-slot:hover { border-color: rgba(242, 212, 92, 0.55); }
.de-equip-slot.is-selected { border-color: var(--gold-bright); box-shadow: inset 0 0 12px rgba(242, 212, 92, 0.18); }
.de-equip-slot__label {
  position: absolute;
  top: 3px; left: 0; right: 0;
  z-index: 3;
  font-size: 10px;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-align: center;
  color: #b6ae9c;
  text-shadow: 0 1px 2px #000, 0 0 4px #000;
  pointer-events: none;
}
.de-equip-slot:not(.is-empty) .de-equip-slot__label { color: #e4dac2; }
.de-equip-slot__glyph {
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 20px;
  line-height: 1;
  color: #77716470;
  text-shadow: 0 1px 2px #000;
  pointer-events: none;
}
.de-equip-slot.is-empty { opacity: 0.7; border-style: dashed; }
.de-inv-grid {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: 5px;
}
.de-inv-cell {
  aspect-ratio: 1 / 1;
  min-height: 34px;
  border: 1px solid rgba(201, 162, 39, 0.14);
  background: rgba(0, 0, 0, 0.28);
  display: flex; align-items: center; justify-content: center;
  position: relative;
  pointer-events: auto;
  overflow: hidden;
}
.de-inv-cell:hover { border-color: rgba(242, 212, 92, 0.5); }
.de-inv-cell.is-selected { border-color: var(--gold-bright); box-shadow: inset 0 0 12px rgba(242, 212, 92, 0.18); }
.de-inv-cell__glyph { font-family: "Noto Serif SC", Georgia, serif; font-size: 15px; line-height: 1; }
.de-inv-cell__stack { position: absolute; right: 2px; bottom: 1px; font-size: 9px; color: #f2e6c8; text-shadow: 0 1px 2px #000; }
.de-inv-cell__dot { position: absolute; left: 3px; top: 3px; width: 3px; height: 3px; border-radius: 50%; }
.de-item-name { font-family: "Noto Serif SC", Georgia, serif; font-size: 16px; letter-spacing: 0.04em; }
.de-item-sub { font-size: 10px; color: var(--muted); margin-top: 3px; }
.de-item-line { font-size: 11px; line-height: 1.75; color: #cfc7b4; }
.de-item-line--good { color: #6fe08a; }
.de-item-line--bad { color: #e07a6b; }
.de-item-line--gold { color: #f2d45c; }
.de-item-line--muted { color: #8f897c; }
.de-item-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.de-item-card { border: 1px solid rgba(201, 162, 39, 0.14); background: rgba(0, 0, 0, 0.22); padding: 10px 11px; min-height: 180px; }
.de-item-card__empty { color: #777164; font-size: 11px; display: flex; align-items: center; justify-content: center; min-height: 160px; text-align: center; line-height: 1.8; }
.de-sockets { display: flex; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
.de-socket {
  width: 26px; height: 26px; border-radius: 50%;
  border: 1px solid rgba(201, 162, 39, 0.35);
  display: grid; place-items: center;
  font-size: 10px; color: #b9b2a2;
  background: rgba(0, 0, 0, 0.35);
}
.de-socket.is-filled { color: #f2e6c8; }
.de-compare { margin-top: 8px; border-top: 1px dashed rgba(201, 162, 39, 0.2); padding-top: 8px; font-size: 10px; color: #a9a294; line-height: 1.7; }
.de-compare b { color: #f2e6c8; }
.de-item-compare {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0 10px;
  margin-top: 8px;
  border-top: 1px dashed rgba(201, 162, 39, 0.2);
  padding-top: 8px;
}
.de-item-compare__col { min-width: 0; position: relative; }
.de-item-compare__col + .de-item-compare__col { border-left: 1px dashed rgba(201, 162, 39, 0.16); padding-left: 10px; }
.de-item-compare__label { font-size: 9px; letter-spacing: 0.14em; color: var(--gold); }
.de-item-compare__name {
  font-size: 10px;
  line-height: 1.5;
  margin: 2px 0 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.de-item-compare__lines .de-item-line { font-size: 10px; line-height: 1.65; overflow-wrap: anywhere; }

/* 角色 */
.de-stat-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 16px; }
.de-stat-row { display: flex; justify-content: space-between; gap: 10px; font-size: 11px; padding: 3px 0; border-bottom: 1px dashed rgba(255, 255, 255, 0.05); }
.de-stat-row span:first-child { color: var(--muted); }
.de-stat-row span:last-child { color: #e9e2d2; font-variant-numeric: tabular-nums; }
.de-skill-row {
  display: flex; align-items: flex-start; gap: 9px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  background: rgba(0, 0, 0, 0.2);
  padding: 8px 9px;
  margin-bottom: 6px;
}
.de-skill-row__icon {
  width: 34px; height: 34px; flex: 0 0 auto;
  border: 1px solid rgba(201, 162, 39, 0.28);
  display: grid; place-items: center;
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 16px; color: #f2e6c8;
}
/* 技能图标即「详情」按钮：点它弹出完整数值悬浮窗。 */
.de-skill-row__icon--btn {
  padding: 0; cursor: pointer; background: rgba(0, 0, 0, 0.25);
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
  transition: border-color 0.15s, background 0.15s;
}
.de-skill-row__icon--btn:hover { border-color: rgba(201, 162, 39, 0.75); background: rgba(201, 162, 39, 0.14); }
.de-skill-row__icon--btn:active { background: rgba(201, 162, 39, 0.24); }
.de-skill-row__name[data-action="skillDetail"] { cursor: pointer; }
.de-skill-row__name[data-action="skillDetail"]:hover { color: #f2d45c; }
.de-skill-row__main { flex: 1; min-width: 0; }
/* 图标右侧简单排列的分支 chip：只显示路线名，装配中的高亮。 */
.de-branch-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
.de-branch-chip {
  font-size: 9px; line-height: 1; padding: 4px 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(0, 0, 0, 0.28); color: #a9a294;
  cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
.de-branch-chip:hover { border-color: rgba(201, 162, 39, 0.5); color: #e9e2d2; }
.de-branch-chip.is-active { border-color: rgba(201, 162, 39, 0.65); background: rgba(201, 162, 39, 0.16); color: #f2d45c; }
.de-branch-chip:disabled { cursor: default; opacity: 0.72; }
.de-passive-row { display: flex; gap: 10px; align-items: flex-start; }
.de-passive-row__badge {
  width: 34px; height: 34px; flex: 0 0 auto;
  border: 1px solid rgba(201, 162, 39, 0.28);
  display: grid; place-items: center;
  font-size: 16px; color: var(--gold);
  object-fit: cover;
}
.de-passive-row__text { flex: 1; font-size: 10px; color: #a9a294; line-height: 1.55; }
.de-skill-row__name { font-size: 12px; color: #f4ead1; }
.de-skill-row__meta { font-size: 9px; color: var(--muted); margin-top: 2px; }
.de-skill-row__desc { font-size: 10px; color: #a9a294; line-height: 1.55; margin-top: 3px; }
.de-skill-detail__title { font-size: 9px; color: #c9a227; margin-top: 6px; padding-top: 5px; border-top: 1px dashed rgba(201, 162, 39, 0.22); letter-spacing: 0.02em; }
.de-skill-detail { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 10px; margin-top: 4px; }
.de-skill-detail__item { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; min-width: 0; }
.de-skill-detail__k { font-size: 9px; color: var(--muted); flex: 0 0 auto; }
.de-skill-detail__v { font-size: 9px; color: #e9e2d2; font-variant-numeric: tabular-nums; text-align: right; overflow: hidden; }
.de-skill-detail__item.is-bonus .de-skill-detail__v { color: #8adfa5; }
.de-branch-option__stats { font-size: 9px; color: #8adfa5; line-height: 1.5; margin-top: 2px; }
.de-skill-row__plus {
  /* 保持 44px 触控命中区，避免手机上点小加号多次才命中。 */
  width: 44px; height: 44px; min-width: 44px; min-height: 44px;
  flex: 0 0 auto;
  border: 1px solid rgba(201, 162, 39, 0.4);
  background: rgba(0, 0, 0, 0.22);
  color: #f2d45c;
  font-size: 20px; font-weight: 600;
  align-self: center;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.de-skill-row__plus:active { background: rgba(201, 162, 39, 0.24); }
.de-skill-row__plus:disabled { color: #6f6652; border-color: rgba(201, 162, 39, 0.18); }
.de-skill-row__plus:hover { background: rgba(201, 162, 39, 0.15); }
.de-skill-row.is-locked { opacity: 0.55; }
.de-skill-row__branches { margin-top: 6px; border-top: 1px dashed rgba(255, 255, 255, 0.08); padding-top: 6px; }
.de-skill-row__branches-title { font-size: 9px; color: var(--muted); margin-bottom: 5px; }
.de-branch-options { display: flex; flex-direction: column; gap: 5px; }
.de-branch-option {
  display: flex; flex-direction: column; gap: 2px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(0, 0, 0, 0.22);
  color: #c9c0ae; padding: 6px 8px; text-align: left;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
.de-branch-option__name { font-size: 11px; color: #f4ead1; }
.de-branch-option__desc { font-size: 9px; color: #9a927f; line-height: 1.5; }
.de-branch-option.is-active { border-color: rgba(201, 162, 39, 0.6); background: rgba(201, 162, 39, 0.12); }
.de-branch-option.is-active .de-branch-option__name { color: #f2d45c; }
.de-branch-option:disabled { cursor: default; opacity: 0.75; }
.de-skill-row__branches.is-locked .de-branch-option:disabled { opacity: 0.75; }
.de-bear-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 6px; }
.de-bear-slot {
  position: relative; overflow: hidden;
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  border: 1px dashed rgba(255, 255, 255, 0.14); border-radius: 8px;
  padding: 8px 6px; background: rgba(0, 0, 0, 0.18);
  font: inherit; color: inherit; cursor: pointer;
}
.de-bear-slot:not([data-action]) { cursor: default; }
.de-bear-slot__label { font-size: 9px; color: var(--muted); }
.de-bear-slot .de-item-art--equip {
  position: static; inset: auto;
  width: 38px; height: 38px; flex: 0 0 38px;
}
.de-bear-slot .de-item-art--equip .de-item-art__img { width: 82%; height: 82%; }
.de-set-row { font-size: 10px; color: #8adfa5; line-height: 1.7; }

/* 营地 */
.de-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
.de-tab {
  padding: 6px 12px; font-size: 11px;
  border: 1px solid rgba(201, 162, 39, 0.2);
  background: rgba(0, 0, 0, 0.25);
  color: #a9a294;
}
.de-tab.is-active { border-color: rgba(242, 212, 92, 0.65); color: #fff4cf; background: rgba(60, 48, 24, 0.4); }
.de-camp-sections .de-panel__grid { grid-template-columns: minmax(0, 1fr); }
.de-camp-sections--expedition [data-ui-id="camp.weeklyRift"],
.de-camp-sections--expedition [data-ui-id="camp.emberLevel"],
.de-camp-sections--expedition [data-ui-id="camp.expedition.quest"],
.de-camp-sections--expedition [data-ui-id="camp.pendingList"],
.de-camp-sections--expedition [data-ui-id="camp.growth"],
.de-camp-sections--quests [data-ui-id="camp.weeklyRift"],
.de-camp-sections--quests [data-ui-id="camp.emberLevel"],
.de-camp-sections--quests [data-ui-id="camp.resumeCheckpoint"],
.de-camp-sections--quests [data-ui-id="camp.expedition.next"],
.de-camp-sections--quests [data-ui-id="camp.gate"],
.de-camp-sections--quests [data-ui-id="camp.growth"],
.de-camp-sections--progress [data-ui-id="camp.resumeCheckpoint"],
.de-camp-sections--progress [data-ui-id="camp.expedition.next"],
.de-camp-sections--progress [data-ui-id="camp.gate"],
.de-camp-sections--progress [data-ui-id="camp.expedition.quest"],
.de-camp-sections--progress [data-ui-id="camp.pendingList"] { display: none; }
.de-depth-picker { display: flex; align-items: center; gap: 8px; margin: 8px 0 12px; flex-wrap: wrap; }
.de-depth-value { font-family: "Noto Serif SC", Georgia, serif; font-size: 22px; color: #f2d45c; min-width: 42px; text-align: center; }
.de-select {
  border: 1px solid rgba(201, 162, 39, 0.3);
  background: rgba(8, 9, 13, 0.92);
  color: #e9e2d2;
  font-family: inherit;
  font-size: 11px;
  padding: 5px 7px;
  max-width: 100%;
  pointer-events: auto;
}
.de-select:focus { outline: 1px solid rgba(242, 212, 92, 0.55); }
.de-shop-row, .de-stash-row {
  display: flex; align-items: center; gap: 9px;
  border-bottom: 1px dashed rgba(255, 255, 255, 0.06);
  padding: 7px 0;
  font-size: 11px;
}
.de-shop-row__main { flex: 1; min-width: 0; }
.de-shop-row__name { font-family: "Noto Serif SC", Georgia, serif; font-size: 12px; }
.de-shop-row__meta { font-size: 9px; color: var(--muted); margin-top: 2px; }
.de-price { color: #f2d45c; font-size: 11px; white-space: nowrap; }
.de-cube-slots { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; margin-bottom: 10px; }
.de-cube-slot {
  aspect-ratio: 1 / 1;
  border: 1px solid rgba(201, 162, 39, 0.18);
  background: rgba(0, 0, 0, 0.3);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  position: relative; pointer-events: auto;
  min-height: 46px;
}
.de-cube-slot__glyph { font-family: "Noto Serif SC", Georgia, serif; font-size: 14px; }
.de-cube-slot__x { position: absolute; right: 2px; top: 1px; font-size: 10px; color: #b06b5f; }
.de-recipe {
  border: 1px solid rgba(70, 224, 138, 0.18);
  background: rgba(20, 50, 30, 0.16);
  padding: 9px 10px;
  font-size: 11px; line-height: 1.65;
  color: #b8d8c0;
  margin-bottom: 8px;
}
.de-recipe.is-invalid { border-color: rgba(255, 255, 255, 0.08); background: rgba(0, 0, 0, 0.2); color: #8f897c; }
.de-recipe-list { font-size: 10px; line-height: 1.85; color: #9a9486; }
.de-recipe-list b { color: #cfc7b4; }
.de-stash-grid {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 5px;
  width: 100%;
  max-width: 400px;
  margin-left: auto;
  margin-right: auto;
}
.de-stash-grid .de-inv-cell {
  aspect-ratio: 1 / 1;
  height: auto;
  min-height: 30px;
}
@media (orientation: landscape) and (max-height: 520px) {
  .de-stash-grid { max-width: 330px; }
}

/* 帮助 / 结算 / 确认 */
.de-help { font-size: 12px; line-height: 1.9; color: #b9b2a2; }
.de-help h3 { font-family: "Noto Serif SC", Georgia, serif; color: #f2d45c; font-size: 14px; margin: 14px 0 5px; letter-spacing: 0.08em; }
.de-help b { color: #e9e2d2; }

/* 设置面板：开关行与状态按钮 */
.de-setting-rows { display: flex; flex-direction: column; gap: 6px; }
.de-setting-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 8px 10px;
  border: 1px solid rgba(201, 162, 39, 0.16);
  background: rgba(0, 0, 0, 0.22);
}
.de-setting-row__text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.de-setting-row__text b { font-size: 12px; color: #f0e6cf; font-weight: 600; }
.de-setting-row__text span { font-size: 10px; color: #8f887a; line-height: 1.5; }
.de-setting-toggle {
  flex: 0 0 auto; min-width: 62px; padding: 5px 12px;
  font: inherit; font-size: 11px; letter-spacing: 0.1em;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.35); color: #908a7c;
  cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
.de-setting-toggle:hover { border-color: rgba(201, 162, 39, 0.5); color: #e9e2d2; }
.de-setting-toggle.is-on {
  border-color: rgba(201, 162, 39, 0.7);
  background: rgba(201, 162, 39, 0.16); color: #f2d45c;
}
.de-death {
  position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  display: none;
  align-items: center; justify-content: center;
  background: radial-gradient(circle at 50% 45%, rgba(80, 0, 0, 0.32), rgba(0, 0, 0, 0.82) 70%);
  pointer-events: auto;
  padding: 16px;
}
.de-death.is-visible { display: flex; }
.de-death__card {
  width: min(460px, 100%);
  border: 1px solid rgba(214, 75, 60, 0.4);
  background: rgba(10, 8, 10, 0.95);
  padding: 22px 20px;
  text-align: center;
  box-shadow: 0 0 60px rgba(100, 0, 0, 0.35);
}
.de-death__title {
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 32px; letter-spacing: 0.2em;
  color: #e07a6b;
  margin-bottom: 4px;
}
.de-death__sub { font-size: 11px; color: #9a9486; margin-bottom: 16px; line-height: 1.7; }
.de-death__stats { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; text-align: left; margin-bottom: 14px; }
.de-death__stat { display: flex; justify-content: space-between; font-size: 11px; color: #b9b2a2; border-bottom: 1px dashed rgba(255,255,255,0.06); padding: 3px 0; }
.de-death__stat b { color: #e9e2d2; }
.de-death__best { font-size: 11px; color: #f2d45c; text-align: center; margin-bottom: 14px; }
.de-death__revive { display: flex; flex-direction: column; align-items: center; gap: 3px; margin: 2px 0 10px; }
.de-death__revive-note { min-height: 14px; max-width: 100%; font-size: 10px; line-height: 1.45; color: #9a9486; }
.de-btn--revive {
  min-height: 34px; padding: 5px 16px; border: 1px solid rgba(224, 120, 70, 0.7);
  background: rgba(58, 20, 12, 0.62); color: #ffd0a0; font-family: "Noto Serif SC", Georgia, serif;
  letter-spacing: 0.08em;
}
.de-btn--revive:hover:not(:disabled) { border-color: #e58a5a; background: rgba(86, 28, 14, 0.72); }
.de-btn--revive:disabled { opacity: 0.55; cursor: not-allowed; filter: grayscale(0.4); }
@media (orientation: landscape) and (max-height: 520px) {
  .de-death__card { padding: 10px 14px; max-height: calc(100% - 12px); overflow-y: auto; }
  .de-death__title { font-size: 22px; margin-bottom: 2px; }
  .de-death__sub { margin-bottom: 7px; }
  .de-death__stats { gap: 3px 10px; margin-bottom: 7px; }
  .de-death__best { margin-bottom: 7px; }
  .de-death__revive { margin: 0 0 7px; }
  .de-death__revive .de-btn { min-height: 28px; padding: 3px 12px; font-size: 11px; }
}
.de-confirm {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  z-index: 50;
  display: flex; align-items: center; justify-content: center;
  background: rgba(3, 4, 7, 0.7);
  pointer-events: auto;
  padding: 16px;
}
.de-confirm__card {
  width: min(380px, 100%);
  border: 1px solid rgba(201, 162, 39, 0.45);
  background: #0b0c10;
  padding: 18px;
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.7);
}
.de-confirm__title { font-family: "Noto Serif SC", Georgia, serif; font-size: 17px; color: #f4ead1; margin-bottom: 8px; }
.de-confirm__msg { font-size: 11px; line-height: 1.75; color: #b9b2a2; margin-bottom: 14px; white-space: pre-line; }
.de-confirm__actions { display: flex; gap: 8px; justify-content: flex-end; }

/* Toast */
.de-toast-stack {
  position: fixed;
  left: 50%;
  top: max(120px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 88px));
  transform: translateX(-50%);
  display: flex; flex-direction: column; gap: 6px;
  pointer-events: none;
  z-index: 60;
  width: min(420px, calc(100% - 28px));
}
/* 普通反馈不再占据战场中央：放在生命/法力条上方，短暂出现后淡出。 */
.de-toast-stack--compact {
  top: auto;
  bottom: 120px;
  width: min(440px, calc(100% - 28px));
  gap: 1px;
  z-index: 59;
}
.de-toast {
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
  padding: 7px 12px;
  border: 1px solid rgba(201, 162, 39, 0.28);
  background: rgba(8, 9, 13, 0.92);
  color: #e9e2d2;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
  animation: de-toast-in .18s ease-out;
}
.de-toast--compact {
  padding: 1px 8px;
  border: 0;
  background: transparent;
  box-shadow: none;
  color: #e9e2d2;
  font-size: 10px;
  line-height: 1.25;
  text-shadow: 0 1px 3px #000, 0 0 5px rgba(0, 0, 0, 0.8);
  animation: de-toast-compact-in .14s ease-out;
}
.de-toast--compact.de-toast--good { color: #b8ffd0; }
.de-toast--compact.de-toast--warn { color: #ffd9a0; }
.de-toast--compact.de-toast--rare { color: #ffe9a8; }
.de-toast--compact.de-toast--rune { color: #ffc28a; }
.de-toast--compact.is-leaving { animation: de-toast-compact-out .28s ease-in forwards; }
.de-toast--good { border-color: rgba(70, 224, 138, 0.4); color: #b8ffd0; }
.de-toast--warn { border-color: rgba(242, 180, 92, 0.45); color: #ffd9a0; }
.de-toast--rare { border-color: rgba(242, 212, 92, 0.55); color: #ffe9a8; }
.de-toast--legend { border-color: rgba(224, 168, 63, 0.85); color: #ffd77a; background: rgba(28, 20, 7, 0.95); font-family: "Noto Serif SC", Georgia, serif; font-size: 13px; box-shadow: 0 0 30px rgba(224, 168, 63, 0.18); }
.de-toast--rune { border-color: rgba(240, 138, 60, 0.6); color: #ffc28a; }
.de-toast.is-big { padding: 11px 16px; font-size: 14px; }
.de-toast.is-big.is-leaving { animation: de-toast-big-out .28s ease-in forwards; }
@keyframes de-toast-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
@keyframes de-toast-compact-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: translateY(0); } }
@keyframes de-toast-compact-out { from { opacity: 1; transform: translateY(0); } to { opacity: 0; transform: translateY(-3px); } }
@keyframes de-toast-big-out { from { opacity: 1; transform: translateY(0); } to { opacity: 0; transform: translateY(-6px); } }

/* 滚动条 */
.de-menu::-webkit-scrollbar, .de-panel::-webkit-scrollbar { width: 8px; height: 8px; }
.de-menu::-webkit-scrollbar-thumb, .de-panel::-webkit-scrollbar-thumb { background: rgba(201, 162, 39, 0.25); }
.de-menu::-webkit-scrollbar-track, .de-panel::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.2); }

@media (max-width: 900px) {
  .de-class-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .de-panel__grid { grid-template-columns: 1fr; }
  .de-inv-grid { gap: 3px; }
  .de-inv-cell { min-height: 28px; }
  .de-equip-grid { grid-template-columns: repeat(5, 1fr); }
  .de-panel { padding: 12px; max-height: 94vh; }
  .de-panel-layer.is-visible { padding: 8px; }
  .de-panel__title { font-size: 16px; }
  .de-title { font-size: 42px; }
  .de-stats { grid-template-columns: 1fr; }
  .de-cube-slots { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .de-death__stats { grid-template-columns: 1fr; }
}
@media (max-width: 520px) {
  .de-class-grid { grid-template-columns: 1fr; }
  .de-class-card__desc { min-height: 0; }
  .de-menu { padding-left: 10px; padding-right: 10px; }
  .de-continue { padding: 10px; }
  .de-menu__hint { font-size: 10px; }
  .de-inv-grid { grid-template-columns: repeat(10, 1fr); }
  .de-equip-grid { grid-template-columns: repeat(5, 1fr); }
  .de-toast-stack { top: max(150px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 112px)); }
}

/* ---------------------------- 横屏布局 ---------------------------- */
@media (orientation: landscape) {
  .de-menu__inner {
    padding-top: 8px;
    padding-top: max(8px, calc(var(--pm-header-top, 0px) + var(--pm-safe-top, 0px) + 6px));
  }
  .de-title { font-size: clamp(34px, 7vw, 56px); margin: 2px 0; }
  .de-subtitle { font-size: 12px; line-height: 1.5; margin-bottom: 12px; max-width: 760px; }
  .de-menu__actions { margin-bottom: 10px; }
  .de-continue { margin-bottom: 10px; padding: 9px 14px; }
  .de-class-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .de-class-card { padding: 10px; }
  .de-class-card__desc { min-height: 72px; max-height: none; overflow: visible; }
  .de-class-card__meta { margin-top: 4px; }
  .de-menu__hint, .de-menu__trade { display: none; }
  .de-panel__grid { grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.9fr); }
  .de-class-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (orientation: landscape) and (max-width: 760px) {
  .de-class-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (orientation: landscape) and (max-height: 520px) {
  .de-hud__top {
    padding-top: 6px;
    padding-top: max(6px, calc(var(--pm-header-top, 0px) + var(--pm-safe-top, 0px) + 6px));
  }
  .de-hud-btn { padding: 5px 7px; font-size: 10px; }
  .de-mobile-bars {
    left: 16px;
    right: auto;
    top: auto;
    bottom: 128px;
    width: 104px;
    transform: none;
    flex-direction: column;
    gap: 4px;
  }
  .de-mobile-bar { width: 100%; height: 8px; }
  .de-xpbar { bottom: 82px; width: min(360px, calc(100% - 320px)); }
  .de-aura-badge { bottom: 96px; }
  .de-buffs { bottom: 110px; }
  .de-skillbar { display: flex; bottom: 14px; gap: 5px; }
  .de-skill-slot { width: 48px; height: 48px; }
  .de-potion-slot { width: 42px; height: 42px; }
  .de-mobile-skills {
    display: block;
    right: 170px;
    bottom: 52px;
    width: 0;
    height: 0;
    pointer-events: none;
  }
  .de-mobile-skills .de-mobile-skill {
    position: absolute;
    left: 0;
    top: 0;
    width: 44px;
    height: 44px;
    margin-left: -22px;
    margin-top: -22px;
    pointer-events: auto;
  }
  .de-mobile-skills .de-mobile-skill:nth-child(1) { transform: translate(-88px, 0); }
  .de-mobile-skills .de-mobile-skill:nth-child(2) { transform: translate(-76px, -44px); }
  .de-mobile-skills .de-mobile-skill:nth-child(3) { transform: translate(-44px, -76px); }
  .de-mobile-skills .de-mobile-skill:nth-child(4) { transform: translate(0, -88px); }
  .de-mobile-potions {
    left: 142px;
    bottom: 16px;
    flex-direction: row;
    gap: 6px;
  }
  .de-mobile-small { width: 42px; height: 42px; }
  .de-joystick, .de-aim { width: 104px; height: 104px; bottom: 16px; }
  .de-joystick { left: 16px; }
  .de-aim { right: 16px; }
  .de-attack { right: 138px; bottom: 20px; width: 64px; height: 64px; }
  .de-attack__glyph { width: 26px; height: 26px; }
  .de-pickup-btn {
    left: 50%;
    right: auto;
    bottom: 38px;
    transform: translateX(-50%);
    width: 44px;
    height: 44px;
  }
  .de-toast-stack {
    top: 52px;
    top: max(52px, calc(var(--pm-header-top, 0px) + var(--pm-safe-top, 0px) + 44px));
    width: min(360px, calc(100% - 220px));
  }
  .de-toast-stack--compact {
    top: auto;
    bottom: 140px;
    width: min(360px, calc(100% - 220px));
  }
  .de-panel-layer.is-visible { padding: 6px; }
  .de-panel { max-height: 96vh; padding: 8px 12px 10px; }
  .de-panel__head { margin-bottom: 6px; padding-bottom: 6px; }
  .de-panel__title { font-size: 15px; }
  .de-panel__sub { font-size: 10px; margin-top: 1px; }
  .de-panel__grid { grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.9fr); gap: 12px; }
  .de-panel__section { padding: 6px 8px; margin-bottom: 6px; }
  .de-panel__section-title { margin-bottom: 4px; }
  .de-inv-hint { display: none; }
  .de-inv-grid { gap: 3px; }
  .de-inv-cell { aspect-ratio: auto; height: 26px; min-height: 26px; }
  .de-equip-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 4px;
    margin-bottom: 6px;
    width: 100%;
    max-width: 320px;
  }
  .de-equip-slot { aspect-ratio: 1 / 1; height: auto; min-height: 52px; }
  .de-item-card { min-height: 100px; }
  .de-item-card__empty { min-height: 84px; }
  .de-death__stats { grid-template-columns: 1fr 1fr; }
  .de-cube-slots { grid-template-columns: repeat(7, minmax(0, 1fr)); }
}

/* 手机横屏：血蓝在底部中央，药水与拾取在右下技能区 */
@media (max-width: 900px) and (orientation: landscape) and (max-height: 520px),
       (pointer: coarse) and (orientation: landscape) and (max-height: 520px) {
  .de-mobile-bars {
    left: 50%;
    right: auto;
    top: auto;
    bottom: 32px;
    width: min(360px, calc(100% - 200px));
    transform: translateX(-50%);
    flex-direction: row;
    gap: 8px;
  }
  /* 矮横屏血蓝条移到底部，祝福条紧贴顶部信息栏下方。选择器提权，避免被文件后部的基础规则覆盖。 */
  .de-hud .de-blessing-bar { top: 34px; }
  .de-move-pad {
    width: min(44%, 300px);
    height: 220px;
  }
  .de-joystick {
    left: 24px;
    bottom: 22px;
    width: 120px;
    height: 120px;
    pointer-events: none;
  }
  .de-mobile-bar {
    width: auto;
    flex: 1 1 0;
    height: 22px;
    min-height: 22px;
    border-color: rgba(201, 162, 39, 0.55);
    background: rgba(5, 6, 9, 0.9);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
  }
  .de-mobile-bars .de-mobile-bar__text {
    font-size: 11px;
    font-weight: 600;
    color: #fff4cf;
    z-index: 2;
    padding-left: 26px;
  }
  .de-mobile-bar--life::before,
  .de-mobile-bar--mana::before,
  .de-mobile-bar--stamina::before,
  .de-mobile-bar--stamina::after {
    position: absolute;
    left: 4px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 3;
    font-size: 9px;
    font-weight: 600;
    text-shadow: 0 1px 2px #000;
    pointer-events: none;
  }
  .de-mobile-bar--life::before { content: "生命"; color: #ffd8d0; }
  .de-mobile-bar--mana::before { content: "法力"; color: #cfe0ff; }
  .de-mobile-bar--stamina::before { content: "体力"; color: #f3e2a8; }
  .de-mobile-bar--stamina::after { content: ""; position: absolute; inset: 0; box-shadow: inset 0 0 0 1px rgba(232, 196, 92, 0.28); pointer-events: none; }
  .de-xpbar { bottom: 14px; width: min(360px, calc(100% - 360px)); }
  .de-skillbar { display: none; }
  .de-mobile-skills {
    display: block;
    right: 68px;
    bottom: 68px;
    width: 0;
    height: 0;
    pointer-events: none;
  }
  .de-mobile-skills::before {
    content: "";
    position: absolute;
    left: -86px;
    top: -86px;
    width: 172px;
    height: 172px;
    border-radius: 50%;
    border: 2px dashed transparent;
    border-top-color: rgba(201, 162, 39, 0.42);
    border-left-color: rgba(201, 162, 39, 0.42);
    clip-path: inset(0 50% 50% 0);
    pointer-events: none;
  }
  .de-mobile-skills .de-mobile-skill {
    position: absolute;
    left: 0;
    top: 0;
    width: 44px;
    height: 44px;
    margin-left: -22px;
    margin-top: -22px;
    border-radius: 50%;
    border: 2px solid rgba(242, 212, 92, 0.72);
    background: radial-gradient(circle at 38% 32%, rgba(201, 162, 39, 0.32), rgba(10, 10, 14, 0.97) 70%);
    box-shadow: 0 0 14px rgba(201, 162, 39, 0.22), inset 0 0 10px rgba(0, 0, 0, 0.55);
    transition: opacity 0.12s;
    pointer-events: auto;
  }
  .de-mobile-skills .de-mobile-skill__icon { font-size: 18px; color: #fff4cf; }
  .de-mobile-skills .de-mobile-skill:nth-child(1) { transform: translate(-86px, 0); }
  .de-mobile-skills .de-mobile-skill:nth-child(2) { transform: translate(-75px, -43px); }
  .de-mobile-skills .de-mobile-skill:nth-child(3) { transform: translate(-43px, -75px); }
  .de-mobile-skills .de-mobile-skill:nth-child(4) { transform: translate(0, -86px); }
  .de-mobile-skills.is-aiming .de-mobile-skill:not(.is-dragging) { opacity: 0.2; }
  .de-mobile-potions {
    display: flex;
    left: auto;
    right: 182px;
    bottom: 60px;
    flex-direction: column;
    gap: 6px;
  }
  .de-mobile-small { width: 42px; height: 42px; }
  .de-pickup-btn {
    left: auto;
    right: 230px;
    bottom: 58px;
    transform: none;
    width: 44px;
    height: 44px;
  }
  .de-toast-stack--compact {
    top: auto;
    bottom: calc(32px + 22px + 8px + env(safe-area-inset-bottom, 0px));
    width: min(360px, calc(100% - 220px));
  }
  .de-attack__glyph { width: 26px; height: 26px; }
}

/* ---------------------------- 竖屏提示 ---------------------------- */
.de-orientation {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  z-index: 140;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  text-align: center;
  pointer-events: auto;
  background:
    radial-gradient(circle at 50% 38%, rgba(201, 162, 39, 0.09), transparent 44%),
    #04050a;
  color: #e9e2d2;
}
@media (orientation: portrait) {
  .de-orientation { display: flex; }
  .de-menu, .de-hud, .de-panel-layer, .de-death, .de-toast-stack { visibility: hidden; }
}
.de-orientation__icon {
  font-size: 58px;
  line-height: 1;
  color: #f2d45c;
  text-shadow: 0 0 24px rgba(201, 162, 39, 0.28);
  animation: de-rotate 2.6s ease-in-out infinite;
}
@keyframes de-rotate {
  0%, 28% { transform: rotate(0deg); }
  58%, 100% { transform: rotate(90deg); }
}
.de-orientation__title {
  font-family: "Noto Serif SC", "Songti SC", "STSong", Georgia, serif;
  font-size: 26px;
  letter-spacing: 0.18em;
  color: #f4ead1;
}
.de-orientation__text {
  max-width: 360px;
  color: #9a9486;
  font-size: 12px;
  line-height: 1.8;
}
.de-orientation__btn { margin-top: 6px; }

/* ---------------------------- 正式美术资源 ---------------------------- */
.de-class-card {
  padding-top: 74px;
  min-height: 240px;
}
.de-class-card__portrait {
  position: absolute;
  left: 0; right: 0; top: 0;
  height: 124px;
  background-size: cover;
  background-position: center 16%;
  background-repeat: no-repeat;
  filter: saturate(0.92) contrast(1.04);
  pointer-events: none;
}
.de-class-card__shade {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  background: linear-gradient(180deg, rgba(10, 11, 15, 0.02) 0%, rgba(10, 11, 15, 0.32) 38%, rgba(10, 11, 15, 0.94) 68%, rgba(10, 11, 15, 0.99) 100%);
  pointer-events: none;
}
.de-class-card > *:not(.de-class-card__portrait):not(.de-class-card__shade) { position: relative; z-index: 1; }
.de-class-card__glyph { overflow: hidden; }
.de-class-card__avatar { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block; }
.de-continue__avatar { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block; }
.de-skill-art__img { width: 84%; height: 84%; object-fit: contain; display: block; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.75)); }
.de-skill-art__img--chip { width: 94%; height: 94%; }
.de-skill-chip { overflow: hidden; }
.de-skill-slot__icon, .de-mobile-skill__icon { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; overflow: hidden; }
.de-skill-row__icon { overflow: hidden; }
.de-skill-slot > .de-skill-slot__key, .de-skill-slot > .de-skill-slot__rank { z-index: 2; }
.de-skill-slot { background-image: linear-gradient(180deg, rgba(21,20,26,0.55), rgba(8,8,12,0.82)), var(--ui-skill-slot, none); background-size: cover; }
.de-mobile-skill { background-image: linear-gradient(180deg, rgba(21,20,26,0.4), rgba(8,8,12,0.78)), var(--ui-skill-slot, none); background-size: cover; }
.de-btn {
  background-image: linear-gradient(180deg, rgba(36, 31, 24, 0.66), rgba(15, 14, 18, 0.86)), var(--ui-button-secondary, none);
  background-size: cover;
}
.de-btn--primary {
  background-image: linear-gradient(180deg, rgba(74, 58, 27, 0.52), rgba(32, 23, 12, 0.86)), var(--ui-button-primary, none);
  background-size: cover;
}
.de-tab { background-image: linear-gradient(180deg, rgba(0,0,0,0.35), rgba(0,0,0,0.62)), var(--ui-tab-idle, none); background-size: cover; }
.de-tab.is-active { background-image: linear-gradient(180deg, rgba(60,48,24,0.32), rgba(60,48,24,0.58)), var(--ui-tab-active, none); background-size: cover; }
.de-inv-cell { background-image: linear-gradient(180deg, rgba(0,0,0,0.22), rgba(0,0,0,0.34)), var(--ui-inventory-cell, none); background-size: cover; }
.de-xpbar { background-image: linear-gradient(90deg, rgba(5,6,9,0.75), rgba(5,6,9,0.45)), var(--ui-xp-bar, none); background-size: cover; }
.de-panel { position: relative; }
.de-panel::after {
  content: "";
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  background-image: var(--panel-art, none);
  background-size: cover;
  background-position: center;
  opacity: 0.12;
  pointer-events: none;
  z-index: 0;
  mix-blend-mode: luminosity;
}
.de-panel > * { position: relative; z-index: 1; }
.de-orb::before {
  content: "";
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  border-radius: 50%;
  background-image: var(--ui-orb-life, none);
  background-size: 100% 100%;
  background-repeat: no-repeat;
  pointer-events: none;
  z-index: 1;
  opacity: 0.85;
}
.de-orb--life .de-orb__fill { z-index: 0; }
.de-orb--mana::before { background-image: var(--ui-orb-mana, none); }

/* 物品图标与品质底图 */
.de-item-art {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
  overflow: hidden;
}
.de-item-art__img {
  width: 74%;
  height: 74%;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.8));
}
.de-item-art__glyph { font-family: "Noto Serif SC", Georgia, serif; font-size: 15px; line-height: 1; }
.de-item-art--cell { position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  inset: 0; width: auto; height: auto; }
.de-item-art--cell .de-item-art__img { width: 84%; height: 84%; }
.de-item-art--equip { position: absolute; inset: 13px 8px 3px; width: auto; height: auto; }
.de-item-art--row { width: 40px; height: 40px; flex: 0 0 auto; }
.de-item-art--cube { position: absolute; inset: 2px; width: auto; height: auto; }
.de-item-art--detail { width: 68px; height: 68px; flex: 0 0 auto; }
.de-item-art--detail .de-item-art__img { width: 80%; height: 80%; }
.de-item-head { display: flex; align-items: center; gap: 10px; }
.de-item-head__text { min-width: 0; flex: 1; }
.de-affix-badges { display: flex; gap: 4px; margin-top: 5px; }
.de-affix-badge {
  width: 18px; height: 18px;
  border-radius: 50%;
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
  border: 1px solid rgba(201, 162, 39, 0.35);
  background-color: rgba(0, 0, 0, 0.4);
}
.de-character-banner {
  position: relative;
  height: 104px;
  margin: -2px 0 12px;
  border: 1px solid rgba(201, 162, 39, 0.28);
  background-size: cover;
  background-position: center 20%;
  background-repeat: no-repeat;
  overflow: hidden;
}
.de-character-banner__shade {
  position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  background: linear-gradient(90deg, rgba(8, 9, 13, 0.94) 0%, rgba(8, 9, 13, 0.62) 46%, rgba(8, 9, 13, 0.1) 100%);
}
.de-character-banner__text {
  position: absolute; left: 16px; top: 50%;
  transform: translateY(-50%);
  display: flex; flex-direction: column; gap: 5px;
  z-index: 1;
}
.de-character-banner__title { font-family: "Noto Serif SC", Georgia, serif; font-size: 18px; color: #f4ead1; letter-spacing: 0.08em; }
.de-character-banner__meta { font-size: 10px; color: #b9b2a2; letter-spacing: 0.06em; }
.de-character-banner__avatar {
  position: absolute; right: 16px; top: 50%;
  transform: translateY(-50%);
  width: 72px; height: 72px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid rgba(201, 162, 39, 0.55);
  box-shadow: 0 0 18px rgba(0, 0, 0, 0.55);
  z-index: 1;
}
.de-character-banner__echo { font-size: 10px; color: #f2d45c; letter-spacing: 0.1em; }
.de-avatar-frame--frame_bronze { border-color: #c9a227 !important; box-shadow: 0 0 20px rgba(201, 162, 39, 0.62); }
.de-avatar-frame--frame_tide { border-color: #6fb6ff !important; box-shadow: 0 0 20px rgba(111, 182, 255, 0.62); }
.de-avatar-frame--frame_ember { border-color: #ff7a3c !important; box-shadow: 0 0 20px rgba(255, 122, 60, 0.62); }
.de-echo-head {
  display: flex; align-items: center; gap: 16px;
  padding: 10px 12px; margin-bottom: 8px;
  border: 1px solid rgba(201, 162, 39, 0.24);
  background: linear-gradient(180deg, rgba(24, 23, 29, 0.86), rgba(10, 11, 15, 0.92));
}
.de-echo-points { display: flex; flex-direction: column; align-items: center; min-width: 64px; }
.de-echo-points b { font-family: "Noto Serif SC", Georgia, serif; font-size: 26px; color: #f2d45c; line-height: 1; }
.de-echo-points span { font-size: 9px; color: #9a9486; letter-spacing: 0.12em; margin-top: 4px; }
.de-echo-meta { font-size: 10px; color: #b9b2a2; line-height: 1.65; }
.de-echo-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 7px 8px; border-bottom: 1px dashed rgba(201, 162, 39, 0.12);
}
.de-echo-row:last-child { border-bottom: 0; }
.de-echo-row.is-owned .de-echo-row__name { color: #f2d45c; }
.de-echo-row__main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.de-echo-row__name { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #e8dfc8; }
.de-echo-row__desc { font-size: 9px; color: #8f897c; }
.de-echo-row__side { flex: 0 0 auto; }
.de-echo-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; box-shadow: 0 0 8px rgba(255, 255, 255, 0.25); }
.de-echo-state { font-size: 10px; color: #8adfa5; letter-spacing: 0.1em; }
.de-slot-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  max-width: 1040px;
  margin: 0 auto 10px;
}
.de-slot-card {
  border: 1px solid rgba(201, 162, 39, 0.24);
  background: linear-gradient(180deg, rgba(24, 23, 29, 0.9), rgba(10, 11, 15, 0.94));
  padding: 8px;
  min-height: 92px;
  cursor: pointer;
  pointer-events: auto;
  position: relative;
  transition: border-color .16s, transform .16s, box-shadow .16s;
}
.de-slot-card:hover { border-color: rgba(242, 212, 92, 0.55); }
.de-slot-card.is-selected { border-color: var(--gold-bright); box-shadow: inset 0 0 16px rgba(242, 212, 92, 0.12); }
.de-slot-card.is-locked { opacity: 0.58; }
.de-slot-card__top {
  display: flex; justify-content: space-between; gap: 6px;
  font-size: 9px; color: #8f897c; letter-spacing: 0.06em;
}
.de-slot-card__body { display: flex; align-items: center; gap: 7px; margin-top: 7px; }
.de-slot-card__avatar {
  width: 34px; height: 34px; flex: 0 0 auto;
  border-radius: 50%; overflow: hidden;
  border: 1px solid var(--slot-color, rgba(201, 162, 39, 0.45));
  background: rgba(0, 0, 0, 0.35);
  display: grid; place-items: center;
  color: var(--slot-color, #f2e6c8);
}
.de-slot-card__avatar-img { width: 100%; height: 100%; object-fit: cover; display: block; }
.de-slot-card__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.de-slot-card__name { font-family: "Noto Serif SC", Georgia, serif; font-size: 12px; }
.de-slot-card__meta { font-size: 8px; color: #9a9486; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.de-slot-card__actions { display: flex; flex-direction: column; gap: 3px; flex: 0 0 auto; }
.de-slot-card__empty, .de-slot-card__locked {
  margin-top: 8px; padding: 8px 2px;
  text-align: center; font-size: 10px; line-height: 1.55;
  color: #cfc7b4;
}
.de-slot-card__empty span, .de-slot-card__locked span { display: block; font-size: 8px; color: #817b6e; }
.de-class-hint {
  max-width: 760px;
  margin: 0 auto 8px;
  text-align: center;
  font-size: 10px;
  line-height: 1.6;
  color: #b9b2a2;
}
.de-class-hint.is-warn { color: #ffd9a0; }

@media (orientation: landscape) {
  .de-slot-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
  .de-slot-card { padding: 6px; min-height: 84px; }
  .de-slot-card__body { gap: 4px; }
  .de-slot-card__actions { flex-direction: column; width: 44px; margin-left: auto; }
  .de-slot-card__actions .de-btn { width: 100%; min-height: 44px; padding: 5px 3px; font-size: 11px; letter-spacing: 0; }
  .de-slot-card__avatar { width: 28px; height: 28px; }
  .de-slot-card__text { min-width: 36px; }
  .de-slot-card__name { white-space: nowrap; }
  .de-slot-card__meta { font-size: 7px; }
}
@media (orientation: landscape) and (max-width: 760px) {
  /* 窄横屏把头像放到名称上方，操作仍独占右侧一列。 */
  .de-slot-card__body { display: grid; grid-template-columns: minmax(36px, 1fr) 44px; gap: 4px; }
  .de-slot-card__avatar { grid-column: 1; grid-row: 1; }
  .de-slot-card__text { grid-column: 1; grid-row: 2; }
  .de-slot-card__actions { grid-column: 2; grid-row: 1 / span 2; }
}
@media (orientation: landscape) and (max-width: 600px) {
  .de-slot-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@media (orientation: landscape) and (max-height: 520px) {
  .de-class-card { padding-top: 58px; min-height: 0; }
  .de-class-card__portrait { height: 92px; }
  .de-character-banner { height: 76px; margin-bottom: 8px; }
  .de-character-banner__avatar { width: 54px; height: 54px; right: 10px; }
  .de-character-banner__title { font-size: 15px; }
}

/* ---------------------------- 背包滚动、格子与商店强化 ---------------------------- */
.de-inv-scroll {
  max-height: clamp(150px, 42vh, 300px);
  overflow: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 5px;
  border: 1px solid rgba(201, 162, 39, 0.22);
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.28), rgba(0, 0, 0, 0.16));
  box-shadow: inset 0 0 18px rgba(0, 0, 0, 0.35);
  scrollbar-width: thin;
  scrollbar-color: rgba(201, 162, 39, 0.45) rgba(0, 0, 0, 0.25);
}
.de-inv-scroll--stash { margin-top: 8px; }
.de-inv-grid, .de-stash-grid {
  display: grid;
  grid-template-columns: repeat(10, minmax(44px, 54px));
  gap: 5px;
  width: 100%;
  min-width: 0;
  align-items: start;
  justify-content: start;
}
.de-stash-grid {
  max-width: none;
  margin-left: 0;
  margin-right: 0;
  grid-template-columns: repeat(10, minmax(44px, 1fr));
}
.de-inv-cell, .de-stash-grid .de-inv-cell {
  aspect-ratio: 1 / 1;
  height: auto;
  min-height: 44px;
  border-color: var(--rarity, rgba(201, 162, 39, 0.28));
  box-shadow: inset 0 0 10px rgba(0, 0, 0, 0.38), inset 0 0 0 1px var(--rarity, transparent);
}
.de-inv-cell__stack, .de-inv-cell__dot, .de-equip-slot__label { z-index: 3; }
.de-equip-slot {
  border-color: var(--rarity, rgba(201, 162, 39, 0.3));
  box-shadow: inset 0 0 10px rgba(0, 0, 0, 0.38), inset 0 0 0 1px var(--rarity, transparent);
}
.de-equip-slot.is-empty { border-color: rgba(201, 162, 39, 0.22); }
/* 品质色条：不依赖品质底图也能区分蓝/黄/绿/暗金。 */
.de-inv-cell::before, .de-equip-slot::before {
  content: "";
  position: absolute;
  left: 3px; right: 3px; bottom: 1px;
  height: 3px;
  border-radius: 2px;
  background: var(--rarity, transparent);
  box-shadow: 0 0 6px var(--rarity, transparent);
  opacity: 0.95;
  z-index: 3;
  pointer-events: none;
}
/* 有装备的格子用更粗的品质边框，和空格的暗金细框区分。 */
.de-inv-cell[style*="--rarity"], .de-equip-slot:not(.is-empty) {
  border-width: 2px;
}
.de-equip-slot__flag, .de-inv-cell__flag {
  position: absolute;
  right: 2px; top: 2px;
  z-index: 4;
  padding: 1px 3px;
  font-size: 9px;
  line-height: 1.1;
  color: #ffd7cf;
  background: rgba(120, 20, 16, 0.92);
  border: 1px solid rgba(255, 120, 100, 0.55);
  border-radius: 2px;
  pointer-events: none;
}
.de-equip-slot.is-broken .de-item-art, .de-inv-cell.is-broken .de-item-art {
  filter: grayscale(1) brightness(0.6);
}
.de-inv-cell::after, .de-equip-slot::after {
  content: "";
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  inset: 0;
  background-image: var(--ui-frame-sheet, none);
  background-size: 300% 200%;
  background-repeat: no-repeat;
  pointer-events: none;
  opacity: 0.34;
  z-index: 2;
}
.de-inv-cell::after { background-position: 50% 0%; }
.de-inv-cell.is-selected::after { background-position: 0% 100%; opacity: 0.72; }
.de-equip-slot::after { background-position: 0% 100%; opacity: 0.38; }
.de-equip-slot.is-selected::after { opacity: 0.72; }
.de-inv-cell:hover::after { opacity: 0.6; }
.de-inv-scroll::-webkit-scrollbar { width: 7px; height: 7px; }
.de-inv-scroll::-webkit-scrollbar-thumb { background: rgba(201, 162, 39, 0.42); border-radius: 6px; }
.de-inv-scroll::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.28); }
.de-panel {
  border-color: rgba(201, 162, 39, 0.55);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.78), inset 0 0 90px rgba(0, 0, 0, 0.55);
}
.de-panel::after { opacity: 0.22; }
.de-panel__section {
  border-color: rgba(201, 162, 39, 0.16);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.03), rgba(255, 255, 255, 0.008));
}
.de-panel__section-title {
  padding: 5px 8px;
  border-left: 2px solid rgba(201, 162, 39, 0.58);
  background-image: linear-gradient(90deg, rgba(9, 10, 14, 0.94), rgba(12, 11, 10, 0.62)), var(--ui-section-header, none);
  background-size: cover;
  background-position: center;
  text-shadow: 0 1px 2px #000;
}
.de-title::before {
  content: "";
  display: inline-block;
  width: clamp(26px, 4vw, 38px);
  height: clamp(26px, 4vw, 38px);
  margin-right: 10px;
  background: var(--ui-rune-icon, none) center / contain no-repeat;
  vertical-align: -5px;
  filter: drop-shadow(0 0 7px rgba(242, 212, 92, 0.3));
}
.de-ember-store .de-shop-row {
  border: 1px solid rgba(201, 162, 39, 0.3);
  background: linear-gradient(135deg, rgba(54, 40, 17, 0.42), rgba(8, 9, 13, 0.78));
  padding: 8px 10px;
  margin-bottom: 7px;
  border-radius: 3px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 2px 8px rgba(0, 0, 0, 0.3);
}
.de-ember-store .de-shop-row:hover { border-color: rgba(242, 212, 92, 0.55); }
.de-ember-store .de-panel__section {
  border-color: rgba(201, 162, 39, 0.22);
  background: linear-gradient(180deg, rgba(48, 36, 17, 0.18), rgba(8, 9, 13, 0.4));
}
.de-ember-store .de-btn {
  border: 1px solid rgba(201, 162, 39, 0.72);
  min-width: 74px;
  min-height: 32px;
  padding: 6px 13px;
  font-weight: 600;
  background-image: linear-gradient(180deg, rgba(56, 45, 22, 0.72), rgba(14, 13, 18, 0.92)), var(--ui-button-secondary, none);
  background-size: cover;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 1px 3px rgba(0, 0, 0, 0.5);
  outline: 1px solid rgba(0, 0, 0, 0.42);
  outline-offset: -3px;
}
.de-ember-store .de-btn:not(:disabled):hover {
  border-color: #fff0b0;
  box-shadow: 0 0 12px rgba(242, 212, 92, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.15);
}
.de-ember-store .de-btn--primary {
  border-color: rgba(242, 212, 92, 0.85);
  background-image: linear-gradient(180deg, rgba(98, 72, 25, 0.72), rgba(42, 29, 11, 0.94)), var(--ui-button-primary, none);
  box-shadow: 0 0 12px rgba(201, 162, 39, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
.de-ember-store .de-btn:disabled {
  opacity: 0.7;
  border-color: rgba(201, 162, 39, 0.42);
  filter: saturate(0.7);
}
.de-ember-store .de-price {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border: 1px solid rgba(201, 162, 39, 0.26);
  background: rgba(0, 0, 0, 0.3);
  color: #ffd77a;
}
.de-ember-store .de-price::before {
  content: "";
  width: 13px;
  height: 13px;
  background: var(--ui-currency-badge, none) center / contain no-repeat;
}
/* 平台支付价格与游戏内余烬消耗明确分色、分图形、分单位。 */
.de-ember-store .de-price::after { content: '余烬币'; font-size: 10px; color: #d5b17c; }
.de-ember-store .de-price.de-price--platform { color: #c4e9ff; border-color: #548cb1; }
.de-ember-store .de-price.de-price--platform::before {
  content: '派'; display: inline-flex; align-items: center; justify-content: center;
  width: 16px; height: 16px; background: #184e75; border: 1px solid #9cd8ff;
  border-radius: 3px; color: #e9f8ff; font-size: 9px; line-height: 1;
}
.de-ember-store .de-price.de-price--platform::after { content: none; }
.de-ember-balance {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px 2px 5px;
  border: 1px solid rgba(201, 162, 39, 0.38);
  background: rgba(0, 0, 0, 0.35);
  color: #ffd77a;
  font-weight: 700;
  letter-spacing: 0.04em;
}
.de-ember-balance::before {
  content: "";
  width: 18px;
  height: 18px;
  background: var(--ui-currency-badge, none) center / contain no-repeat;
}
.de-ember-store .de-tabs--inner { margin-bottom: 8px; }
.de-ember-store .de-tab { border-color: rgba(201, 162, 39, 0.4); }
.de-ember-store .de-tab.is-active { border-color: rgba(242, 212, 92, 0.85); }
@media (orientation: landscape) and (max-height: 520px) {
  .de-inv-scroll { max-height: clamp(158px, 44vh, 190px); padding: 4px; }
  .de-inv-grid, .de-stash-grid { gap: 4px; grid-template-columns: repeat(10, minmax(44px, 48px)); }
  .de-inv-cell, .de-stash-grid .de-inv-cell {
    height: auto;
    min-height: 44px;
    aspect-ratio: 1 / 1;
    border-color: rgba(201, 162, 39, 0.3);
  }
  .de-stash-grid {
    max-width: none;
    grid-template-columns: repeat(10, minmax(44px, 1fr));
  }
  .de-ember-store .de-shop-row { padding: 6px 8px; margin-bottom: 5px; }
  .de-ember-store .de-btn { min-height: 30px; padding: 5px 10px; }
  .de-panel__section-title { padding: 4px 7px; }
}
@media (max-width: 760px) and (orientation: landscape) {
  .de-inv-grid { grid-template-columns: repeat(8, minmax(44px, 48px)); }
}
@media (max-width: 620px) and (orientation: landscape) {
  .de-inv-grid { grid-template-columns: repeat(7, minmax(44px, 48px)); }
}

/* ---------------------------- S06 成长引导与回响录 ---------------------------- */
/* 余烬之声：非模态、可跳过、不拦战场输入；只在顶部中央的空白带显示。 */
.de-voice {
  display: none;
  position: absolute;
  left: 50%;
  top: max(62px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 10px));
  transform: translateX(-50%);
  width: min(380px, calc(100% - 460px));
  min-width: 230px;
  max-height: 92px;
  overflow: visible;
  padding: 5px 8px 7px;
  border: 1px solid rgba(201, 162, 39, 0.36);
  border-left: 2px solid #d8b45f;
  background: linear-gradient(180deg, rgba(15, 13, 9, 0.92), rgba(6, 7, 10, 0.84));
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.48);
  pointer-events: auto;
  z-index: 12;
}
.de-voice.is-visible { display: block; }
.de-voice__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; }
.de-voice__title {
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 11px;
  letter-spacing: 0.12em;
  color: #f2d45c;
  text-shadow: 0 1px 3px #000;
  padding-top: 4px;
}
#de-root .de-voice__close {
  pointer-events: auto;
  width: 44px; height: 44px;
  margin: -8px -9px -12px 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: #b9b2a2;
  font-size: 18px;
  line-height: 1;
}
#de-root .de-voice__close:hover { color: #fff4cf; }
.de-voice__text {
  font-size: 10px;
  line-height: 1.55;
  color: #d8d0b8;
  padding-right: 40px;
  margin-top: -6px;
  max-height: 48px;
  overflow: hidden;
}

/* 营地推荐下一步：紧贴营地横幅下方，按钮保持 44px 触控高度。 */
.de-camp-next {
  display: none;
  position: absolute;
  left: auto;
  right: max(14px, env(safe-area-inset-right, 0px));
  top: max(186px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 136px));
  width: min(308px, 44vw);
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid rgba(201, 162, 39, 0.24);
  border-left: 2px solid rgba(216, 180, 95, 0.9);
  background: linear-gradient(90deg, rgba(12, 11, 8, 0.88), rgba(9, 9, 8, 0.5));
  pointer-events: auto;
}
.de-camp-next.is-visible { display: flex; }
.de-camp-next__main { flex: 1 1 auto; min-width: 0; }
.de-camp-next__label { font-size: 9px; letter-spacing: 0.16em; color: #c9a227; }
.de-camp-next__title {
  font-family: "Noto Serif SC", Georgia, serif;
  font-size: 12px;
  color: #f4ead1;
  margin-top: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.de-camp-next__text {
  font-size: 9px;
  line-height: 1.4;
  color: #9a9486;
  margin-top: 1px;
  max-height: 26px;
  overflow: hidden;
}
/* 非阻塞建议折叠：只留标题与入口按钮，隐藏说明文案。 */
.de-camp-next.is-collapsed .de-camp-next__text { display: none; }
#de-root .de-camp-next__btn {
  flex: 0 0 auto;
  min-width: 64px;
  min-height: 44px;
  pointer-events: auto;
}

/* 营地远征页内的同一建议，便于站到远征门后继续操作。 */
.de-camp-guide {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
  padding: 8px 10px;
  border: 1px solid rgba(201, 162, 39, 0.34);
  border-left: 2px solid #d8b45f;
  background: linear-gradient(90deg, rgba(46, 35, 15, 0.42), rgba(8, 9, 13, 0.72));
}
.de-camp-guide__main { flex: 1 1 auto; min-width: 0; }
.de-camp-guide__label { font-size: 9px; letter-spacing: 0.16em; color: #c9a227; }
.de-camp-guide__title { font-family: "Noto Serif SC", Georgia, serif; font-size: 13px; color: #f4ead1; margin-top: 2px; }
.de-camp-guide__text { font-size: 10px; line-height: 1.55; color: #9a9486; margin-top: 2px; }
#de-root .de-camp-guide__btn { flex: 0 0 auto; min-height: 44px; min-width: 72px; }

/* 任务分类、章节节点、三烬印与奖励物品格。 */
.de-quest-badge {
  display: inline-block;
  margin-right: 6px;
  padding: 1px 5px;
  border: 1px solid rgba(201, 162, 39, 0.4);
  font-size: 9px;
  letter-spacing: 0.1em;
  vertical-align: 1px;
}
.de-quest-badge--main { color: #ffe9a8; border-color: rgba(242, 212, 92, 0.6); background: rgba(201, 162, 39, 0.14); }
.de-quest-badge--side { color: #b8dcff; border-color: rgba(124, 200, 255, 0.45); background: rgba(60, 110, 160, 0.16); }
.de-quest-task { margin-bottom: 8px; }
.de-chapter-strip { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-bottom: 8px; }
.de-chapter-node {
  border: 1px dashed rgba(201, 162, 39, 0.24);
  background: rgba(0, 0, 0, 0.22);
  padding: 6px 7px;
  min-width: 0;
}
.de-chapter-node.is-current { border-style: solid; border-color: rgba(242, 212, 92, 0.72); background: rgba(60, 48, 24, 0.22); }
.de-chapter-node.is-cleared { border-color: rgba(70, 224, 138, 0.4); }
.de-chapter-node.is-sealed { box-shadow: inset 0 0 12px rgba(201, 162, 39, 0.12); }
.de-chapter-node__index {
  display: inline-flex; align-items: center; justify-content: center;
  width: 18px; height: 18px; margin-right: 4px;
  border: 1px solid rgba(201, 162, 39, 0.45); border-radius: 50%;
  font-size: 9px; color: #f2d45c;
}
.de-chapter-node__name { font-family: "Noto Serif SC", Georgia, serif; font-size: 11px; color: #e9e2d2; }
.de-chapter-node__meta, .de-chapter-node__seal { display: block; font-size: 9px; color: #9a9486; line-height: 1.5; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.de-chapter-node.is-cleared .de-chapter-node__meta { color: #8adfa5; }
.de-seal-slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.de-seal-slots--large .de-seal-slot { padding: 10px 8px; }
.de-seal-slot {
  display: flex; flex-direction: column; align-items: center; gap: 3px;
  border: 1px solid rgba(201, 162, 39, 0.18);
  background: rgba(0, 0, 0, 0.22);
  padding: 6px;
  text-align: center;
  min-width: 0;
}
.de-seal-slot.is-owned { border-color: rgba(242, 212, 92, 0.62); background: rgba(60, 48, 24, 0.24); box-shadow: inset 0 0 14px rgba(242, 212, 92, 0.1); }
.de-seal-slot__glyph { font-size: 16px; color: #8f897c; line-height: 1; }
.de-seal-slot.is-owned .de-seal-slot__glyph { color: #f2d45c; text-shadow: 0 0 8px rgba(242, 212, 92, 0.4); }
.de-seal-slot__name { font-family: "Noto Serif SC", Georgia, serif; font-size: 10px; color: #d8d0b8; }
.de-seal-slot__meta { font-size: 9px; color: #8f897c; line-height: 1.4; }
.de-seal-slot.is-owned .de-seal-slot__meta { color: #8adfa5; }
.de-reward-grid { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
.de-reward-cell {
  display: inline-flex; align-items: center;
  padding: 2px 6px;
  border: 1px solid var(--rarity, rgba(201, 162, 39, 0.34));
  background: rgba(0, 0, 0, 0.26);
  color: var(--rarity, #d8d0b8);
  font-size: 10px;
  line-height: 1.5;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.de-reward-cell--gold { --rarity: #f2d45c; }
.de-reward-cell--potion { --rarity: #ff9f8a; }
.de-reward-cell--pending { --rarity: #f2a45c; }
.de-reward-cell--muted { --rarity: #777164; color: #8f897c; }
.de-claim-feedback {
  margin-top: 8px;
  padding: 6px 8px;
  border: 1px solid rgba(201, 162, 39, 0.3);
  background: rgba(201, 162, 39, 0.08);
  font-size: 11px;
  line-height: 1.5;
  color: #d8d0b8;
}
.de-claim-feedback.is-ok { border-color: rgba(70, 224, 138, 0.4); color: #b8ffd0; }
.de-claim-feedback.is-warn { border-color: rgba(242, 180, 92, 0.45); color: #ffd9a0; }

/* 回响录。 */
.de-codex-list { display: flex; flex-direction: column; gap: 5px; }
.de-codex-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 7px 9px;
  border: 1px dashed rgba(201, 162, 39, 0.18);
  background: rgba(0, 0, 0, 0.2);
}
.de-codex-row.is-done { border-color: rgba(70, 224, 138, 0.3); }
.de-codex-row__main { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.de-codex-row__main b { font-family: "Noto Serif SC", Georgia, serif; font-size: 12px; color: #f4ead1; }
.de-codex-row__main span { font-size: 9px; color: #9a9486; }
.de-codex-row__state { flex: 0 0 auto; font-size: 10px; color: #f2d45c; text-align: right; }
.de-codex-row.is-done .de-codex-row__state { color: #8adfa5; }
.de-codex-pager { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 10px; }
#de-root .de-codex-pager .de-btn { min-height: 44px; min-width: 72px; }
/* 回响录/目标的返回与页签、待领取按钮保持 44px 触控命中区。 */
#de-root [data-ui-id="codex.backBtn"],
#de-root [data-ui-id="quest.closeBtn"],
#de-root [data-ui-id="quest.claim"],
#de-root [data-ui-id="camp.quest.claim"] { min-height: 44px; }
#de-root [data-ui-id^="codex.tab."] { min-height: 44px; padding-left: 14px; padding-right: 14px; }

/* 死亡页建议与紧凑布局。 */
.de-death__advice {
  margin-bottom: 12px;
  padding: 8px 10px;
  border: 1px solid rgba(201, 162, 39, 0.26);
  background: rgba(201, 162, 39, 0.07);
  text-align: left;
}
.de-death__advice-title { font-family: "Noto Serif SC", Georgia, serif; font-size: 11px; color: #f2d45c; }
.de-death__advice-text { font-size: 10px; line-height: 1.6; color: #b9b2a2; margin-top: 3px; }
#de-root .de-death__advice + .de-panel__row .de-btn { min-height: 44px; }

@media (max-width: 900px), (pointer: coarse) {
  .de-voice { width: min(320px, calc(100% - 300px)); min-width: 210px; }
  .de-camp-guide { flex-wrap: wrap; }
}
@media (orientation: landscape) and (max-height: 520px) {
  .de-voice {
    top: max(58px, calc(var(--pm-header-top, 0px) + var(--pm-safe-top, 0px) + 52px));
    width: min(340px, calc(100% - 430px));
    min-width: 210px;
    max-height: 78px;
    padding: 3px 7px 5px;
  }
  .de-voice__text { max-height: 34px; font-size: 9px; }
  .de-camp-next { top: max(146px, calc(var(--pm-header-top, 0px) + var(--pm-safe-top, 0px) + 140px)); width: min(300px, 42vw); padding: 4px 7px; }
  .de-camp-next__text { max-height: 22px; }
  .de-chapter-strip { gap: 4px; }
  .de-chapter-node { padding: 4px 5px; }
  .de-chapter-node__name { font-size: 10px; }
  .de-seal-slot { padding: 4px; }
  .de-death__card { padding: 10px 12px; max-height: calc(100vh - 16px); overflow: auto; }
  .de-death__title { font-size: 22px; }
  .de-death__sub { margin-bottom: 6px; }
  .de-death__stats { grid-template-columns: 1fr 1fr; gap: 2px 10px; margin-bottom: 6px; }
  .de-death__best { margin-bottom: 6px; }
  .de-death__advice { margin-bottom: 6px; padding: 5px 8px; }
  .de-camp-guide { margin-bottom: 6px; padding: 6px 8px; }
}
`;

const STACK_CSS = `
.de-commerce-result {
  margin: 6px 0; padding: 8px 10px; font-size: 12px; line-height: 1.65;
  color: #ffd9a0; background: rgba(201, 162, 39, .08);
  border: 1px solid rgba(201, 162, 39, .35); white-space: normal;
  word-wrap: break-word; overflow-wrap: break-word;
}
/* 沿用营地面板和安全区，仅列表内部滚动；零库存也保持可读。 */
.de-stack-scroll { max-height: 45vh; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; margin: 8px 0; padding: 2px; }
.de-stack-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-gap: 6px; }
#de-root .de-stack-material { display: flex; align-items: center; min-width: 0; min-height: 52px; padding: 5px; border: 1px solid var(--line); background: rgba(12, 12, 16, .85); text-align: left; border-radius: 2px; }
#de-root .de-stack-material:not(:disabled):hover { border-color: var(--gold-bright); background: #272019; }
#de-root .de-stack-material.is-unavailable { color: var(--muted); cursor: not-allowed; }
#de-root .de-stack-material--shard { border-color: #d4b15a; box-shadow: inset 0 0 0 1px rgba(126, 200, 227, 0.55); }
.de-stack-material .de-item-art { width: 36px; height: 36px; flex: 0 0 36px; margin-right: 5px; }
.de-stack-material__main { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; font-size: 12px; }
.de-stack-material__quantity { display: block; color: #bdb7a8; font-size: 10px; line-height: 1.5; }
.de-stack-material__add { flex: 0 0 auto; font-size: 10px; margin-left: 3px; color: #c9a227; }
.de-stack-footer { font-size: 11px; color: #bdb7a8; }
.de-socket-materials { max-height: 36vh; overflow-y: auto; -webkit-overflow-scrolling: touch; }
.de-socket-materials .de-btn { min-height: 44px; }
@media (orientation: landscape) and (max-height: 520px) {
  .de-stack-scroll { max-height: 32vh; }
  .de-stack-grid { grid-gap: 4px; }
  #de-root .de-stack-material { min-height: 48px; padding: 4px; }
  .de-stack-material__main { font-size: 11px; }
  .de-stack-footer .de-btn { min-height: 36px; }
}
@media (max-width: 700px) { .de-stack-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;

const SKILL_UPGRADE_CSS = `
/* 加点独立于施法按钮及其冷却遮罩，命中区域至少 48px。 */
.de-skill-control { position: relative; flex: 0 0 auto; }
#de-root .de-skill-upgrade {
  position: absolute; width: 48px; height: 48px; padding: 0;
  display: flex; align-items: center; justify-content: center;
  border: 1px solid rgba(242, 212, 92, 0.55); border-radius: 50%;
  color: #2b1d06;
  background: radial-gradient(circle at 38% 32%, rgba(201, 162, 39, 0.30), rgba(10, 10, 14, 0.82) 72%);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
  font-size: 18px; font-weight: 700; line-height: 1;
  z-index: 5; pointer-events: auto; touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
#de-root .de-skill-upgrade > span {
  display: flex; align-items: center; justify-content: center;
  width: 26px; height: 26px; border: 1px solid #ffe9a8; border-radius: 50%;
  background: linear-gradient(180deg, #ffe9a8, #d5a332);
  box-shadow: 0 1px 3px #000; pointer-events: none;
}
#de-root .de-skill-upgrade[hidden] { display: none; }
#de-root .de-skill-upgrade:focus { outline: none; }
#de-root .de-skill-upgrade:focus > span { outline: 2px solid #fff4cf; outline-offset: 2px; }
#de-root .de-skill-upgrade:active > span { background: #fff4cf; }
.de-skill-control > .de-skill-upgrade { left: 50%; bottom: calc(100% + 4px); margin-left: -24px; }
.de-mobile-skills > .de-skill-upgrade[data-upgrade-index="0"] { left: 0; top: -48px; }
.de-mobile-skills > .de-skill-upgrade[data-upgrade-index="1"] { left: 52px; top: -48px; }
.de-mobile-skills > .de-skill-upgrade[data-upgrade-index="2"] { left: 0; top: 104px; }
.de-mobile-skills > .de-skill-upgrade[data-upgrade-index="3"] { left: 52px; top: 104px; }
@media (orientation: landscape) and (max-height: 520px) {
  .de-mobile-skills > .de-skill-upgrade { margin: -24px 0 0 -24px; }
  .de-mobile-skills > .de-skill-upgrade[data-upgrade-index="0"] { left: 0; top: 0; transform: translate(-134px, 0); }
  .de-mobile-skills > .de-skill-upgrade[data-upgrade-index="1"] { left: 0; top: 0; transform: translate(-116px, -67px); }
  .de-mobile-skills > .de-skill-upgrade[data-upgrade-index="2"] { left: 0; top: 0; transform: translate(-67px, -116px); }
  .de-mobile-skills > .de-skill-upgrade[data-upgrade-index="3"] { left: 0; top: 0; transform: translate(0, -134px); }
}
@media (max-width: 900px) and (orientation: landscape) and (max-height: 520px),
       (pointer: coarse) and (orientation: landscape) and (max-height: 520px) {
  /* 只在出现加号时为最左侧加点按钮让出药水位置，拾取键同步左移，避免盖住蓝药。 */
  .de-mobile-skills.has-upgrades ~ .de-mobile-potions { right: 242px; }
  .de-mobile-skills.has-upgrades ~ .de-pickup-btn { right: 292px; }
}
`;

/* S07.1：危险支线标识与倒计时；不改变目标卡既有安全区尺寸。 */
const DANGER_SIDE_CSS = `
#de-root .de-quest-badge--danger {
  display: inline-block; margin-right: 4px; padding: 0 5px;
  border: 1px solid #b44632; border-radius: 3px;
  color: #ffd0c8; background: rgba(120, 28, 18, 0.55);
  font-size: 10px; line-height: 16px; letter-spacing: 0.5px;
}
#de-root .de-quest-task--danger {
  border-left: 2px solid rgba(200, 74, 52, 0.9);
  padding-left: 7px; margin-left: 1px;
  background: linear-gradient(90deg, rgba(120, 28, 18, 0.16), transparent 58%);
}
#de-root .de-quest-timer { color: #ffb0a0; font-variant-numeric: tabular-nums; }
#de-root .de-quest-danger-note {
  margin: 4px 0 2px; color: #d9907f; font-size: 10px; line-height: 1.5;
}
#de-root .de-quest-detail-row.is-failed { color: #b89088; opacity: 0.85; }
#de-root .de-quest-row--side.is-danger .de-quest-row__value { color: #ff9f8f; }
#de-root .de-quest-row--side.is-danger .de-quest-row__mark { color: #ff7a66; }
`;

/* 目标实体指引：屏幕内贴实体头顶，屏幕外钉在安全边缘并显示方向箭头。 */
const TARGET_MARKER_CSS = `
#de-root .de-target-markers {
  position: absolute; top: 0; right: 0; bottom: 0; left: 0; inset: 0;
  display: none; overflow: visible; pointer-events: none; z-index: 120;
}
#de-root .de-target-markers.is-visible { display: block; }
#de-root .de-target-marker {
  position: absolute; display: flex; flex-direction: column; align-items: center; gap: 2px;
  transform: translate(-50%, calc(-100% - 8px));
  pointer-events: none; white-space: nowrap;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.85));
  /* 与 10Hz 的目标投影刷新配合，补间到下一次位置，避免逐帧重排和明显跳动。 */
  transition: left .12s linear, top .12s linear;
}
#de-root .de-target-marker.is-edge { transform: translate(-50%, -50%); }
#de-root .de-target-marker__glyph {
  width: 28px; height: 28px; display: grid; place-items: center;
  border: 1px solid currentColor; border-radius: 50%;
  background: rgba(8, 8, 12, 0.8); color: inherit;
  font-size: 15px; line-height: 1;
  box-shadow: 0 0 10px currentColor, inset 0 0 7px rgba(255, 255, 255, 0.08);
}
#de-root .de-target-marker.is-edge .de-target-marker__glyph {
  width: 30px; height: 30px; font-size: 16px;
  background: rgba(14, 12, 16, 0.9);
  animation: de-target-pulse 1.5s ease-in-out infinite;
}
@media (pointer: coarse) {
  /* 移动端用合成层变换代替逐帧重绘阴影，保留呼吸提示但不再持续占据 GPU。 */
  #de-root .de-target-marker { filter: none; }
  #de-root .de-target-marker__glyph { box-shadow: 0 0 8px currentColor; }
}
#de-root .de-target-marker__label {
  max-width: 96px; overflow: hidden; text-overflow: ellipsis;
  padding: 1px 5px; border: 1px solid rgba(201, 162, 39, 0.34); border-radius: 2px;
  background: rgba(8, 8, 11, 0.78); color: #f4ead1;
  font-size: 10px; line-height: 1.45;
}
#de-root .de-target-marker__dist {
  color: #cfc8b8; font-size: 9px; line-height: 1.3;
  text-shadow: 0 1px 2px #000;
}
#de-root .de-target-marker__arrow {
  position: absolute; left: 50%; top: 50%; width: 0; height: 0;
  border-left: 7px solid currentColor;
  border-top: 5px solid transparent; border-bottom: 5px solid transparent;
  transform: translate(-50%, -50%) rotate(var(--marker-angle, 0rad)) translateX(21px);
  display: none; opacity: 0.9;
}
#de-root .de-target-marker.is-edge .de-target-marker__arrow { display: block; }
@keyframes de-target-pulse {
  0%, 100% { transform: scale(1); opacity: 0.9; }
  50% { transform: scale(1.12); opacity: 1; }
}
@media (orientation: landscape) and (max-height: 520px) {
  #de-root .de-target-marker__glyph { width: 24px; height: 24px; font-size: 13px; }
  #de-root .de-target-marker.is-edge .de-target-marker__glyph { width: 26px; height: 26px; font-size: 14px; }
  #de-root .de-target-marker__label { max-width: 78px; font-size: 9px; }
  #de-root .de-target-marker__dist { font-size: 8px; }
}
`;

/* ---------------------------- 回响祝福 ---------------------------- */
const BLESSING_CSS = `
#de-root .is-hidden { display: none !important; }
.de-blessing {
  position: absolute; inset: 0; z-index: 60;
  display: none; align-items: center; justify-content: center;
  padding: max(10px, env(safe-area-inset-top, 0px)) max(10px, env(safe-area-inset-right, 0px))
    max(10px, env(safe-area-inset-bottom, 0px)) max(10px, env(safe-area-inset-left, 0px));
  background: rgba(3, 4, 7, 0.86);
  backdrop-filter: blur(3px);
  pointer-events: auto;
}
.de-blessing.is-visible { display: flex; }
.de-blessing__card {
  width: min(980px, 100%);
  max-height: 92vh;
  overflow: auto;
  border: 1px solid rgba(201, 162, 39, 0.42);
  background:
    linear-gradient(180deg, rgba(21, 20, 27, 0.98), rgba(8, 9, 13, 0.99)),
    radial-gradient(circle at 50% 0%, rgba(201, 162, 39, 0.10), transparent 46%);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.8);
  padding: 16px 18px 18px;
}
.de-blessing-panel { width: min(940px, 100%); margin: 0 auto; }
.de-blessing-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(150px, 1fr));
  gap: 10px;
  margin: 6px 0 12px;
}
.de-blessing-card {
  position: relative;
  display: flex; flex-direction: column; align-items: stretch; gap: 5px;
  min-height: 190px;
  padding: 12px 11px 10px;
  text-align: left;
  color: #d9d3c4;
  border: 1px solid rgba(201, 162, 39, 0.4);
  border-color: color-mix(in srgb, var(--rarity, #cfd6e6) 45%, rgba(255,255,255,0.10));
  border-top: 3px solid var(--rarity, #cfd6e6);
  background: linear-gradient(180deg, rgba(255,255,255,0.035), rgba(0,0,0,0.16));
  pointer-events: auto;
  transition: transform .12s ease, border-color .12s ease, box-shadow .12s ease;
}
.de-blessing-card:hover { box-shadow: 0 8px 26px rgba(0,0,0,0.45); }
.de-blessing-card.is-selected {
  border-color: var(--rarity, #f2d45c);
  box-shadow: 0 0 0 1px var(--rarity, #f2d45c), 0 10px 30px rgba(0,0,0,0.5);
  background: linear-gradient(180deg, rgba(255,255,255,0.07), rgba(0,0,0,0.2));
}
.de-blessing-card__rarity { font-size: 10px; letter-spacing: .14em; color: var(--rarity, #cfd6e6); }
.de-blessing-card__name { font-family: "Noto Serif SC", Georgia, serif; font-size: 18px; color: #f4ead1; letter-spacing: .08em; }
.de-blessing-card__tags { display: flex; gap: 5px; flex-wrap: wrap; min-height: 14px; }
.de-blessing-tag { font-size: 9px; padding: 1px 5px; border: 1px solid currentColor; border-radius: 2px; opacity: .9; }
.de-blessing-card__atoms { display: flex; flex-direction: column; gap: 3px; font-size: 11px; line-height: 1.45; color: #cfe0c8; }
.de-blessing-card__atom { padding-left: 9px; position: relative; }
.de-blessing-card__atom::before { content: '◆'; position: absolute; left: 0; top: 0; color: var(--rarity, #cfd6e6); font-size: 7px; }
.de-blessing-card__rank { font-size: 10px; color: #f2d45c; letter-spacing: .08em; }
.de-blessing-card__flavor { margin-top: auto; font-size: 9px; line-height: 1.5; color: #7e786c; }
.de-blessing-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.de-blessing-actions .de-btn { min-height: 40px; }
.de-blessing-extra {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  margin-top: 10px; padding-top: 10px;
  border-top: 1px solid rgba(255,255,255,0.06);
  font-size: 10px; color: #9a9486;
}
.de-blessing-extra__label { letter-spacing: .08em; color: #c9b98a; }
.de-blessing-extra__chip { padding: 2px 6px; border: 1px solid currentColor; border-radius: 2px; }
.de-blessing-extra__empty { color: #6f6a5f; }
.de-blessing__error { margin: 8px 0; padding: 7px 9px; border: 1px solid rgba(224, 92, 77, 0.45); background: rgba(80, 18, 18, 0.35); color: #ff9a8f; font-size: 11px; }
.de-blessing__busy { margin-top: 8px; font-size: 11px; color: #f2d45c; text-align: center; }
.de-blessing-bar {
  position: absolute; z-index: 18;
  /* 绝对定位贴在顶部信息栏正下方居中横排；不参与顶部右侧按钮/雷达列的行高计算，避免被挤到屏幕中部。 */
  top: max(38px, calc(var(--pm-header-top, 55px) + var(--pm-safe-top, 45px) + 30px));
  left: 0; right: 0;
  width: 100%;
  display: none; align-items: center; justify-content: center; gap: 5px; flex-wrap: wrap;
  pointer-events: none;
}
.de-blessing-bar.is-visible { display: flex; }
.de-blessing-bar__label { font-size: 9px; letter-spacing: .12em; color: #c9b98a; }
.de-blessing-bar__empty { font-size: 9px; color: #7e786c; }
.de-blessing-chip {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 6px; min-height: 26px;
  border: 1px solid rgba(201, 162, 39, 0.4);
  border-color: color-mix(in srgb, var(--rarity, #cfd6e6) 55%, rgba(255,255,255,0.12));
  background: rgba(5, 6, 9, 0.72);
  color: #cfc8b8; font-size: 9px;
  pointer-events: auto;
}
.de-blessing-chip b { color: var(--rarity, #f2d45c); font-weight: 600; }
.de-blessing-chip--more { color: #9a9486; cursor: default; }
.de-blessing-resonance {
  padding: 1px 5px; font-size: 9px;
  border: 1px solid currentColor; border-radius: 2px;
  background: rgba(5,6,9,0.6);
}
.de-blessing-resonance-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.de-blessing-row {
  display: flex; flex-direction: column; gap: 2px;
  padding: 8px 9px; margin-bottom: 6px;
  border-left: 2px solid var(--rarity, #cfd6e6);
  background: rgba(255,255,255,0.022);
}
.de-blessing-row__name { font-size: 13px; }
.de-blessing-row__rarity { font-size: 9px; color: #7e786c; }
.de-blessing-row__atoms { display: flex; flex-direction: column; gap: 2px; font-size: 10px; color: #b9cbb4; }
.de-blessing-tagrow { display: flex; justify-content: space-between; font-size: 11px; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.04); }
.de-blessing-tagrow b { color: #cfc8b8; font-weight: 500; }
.de-death__blessings { margin: 10px 0 6px; text-align: left; }
.de-death__blessing-title { font-size: 11px; letter-spacing: .12em; color: #c9b98a; margin-bottom: 5px; }
.de-death__blessing-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 4px; }
.de-death__blessing-chip { padding: 1px 6px; border: 1px solid currentColor; border-radius: 2px; font-size: 10px; }
.de-death__blessing-line { font-size: 10px; line-height: 1.6; color: #8e8779; }
@media (max-width: 720px), (max-height: 430px) {
  .de-blessing__card { padding: 10px 10px 12px; max-height: 96vh; }
  .de-blessing-cards { grid-template-columns: repeat(3, minmax(140px, 1fr)); gap: 6px; }
  .de-blessing-card { min-height: 168px; padding: 9px 8px; }
  .de-blessing-card__name { font-size: 15px; }
  .de-blessing-card__atoms { font-size: 10px; }
  .de-blessing-card__flavor { display: none; }
  .de-blessing-bar { max-width: 90vw; }
  .de-blessing-actions .de-btn { min-height: 44px; }
}
@media (orientation: portrait) {
  .de-blessing-cards { grid-template-columns: 1fr; }
  .de-blessing-bar { max-width: 92vw; }
}
`;

/* 镶嵌材料按钮：名字后直接显示效果，可用数量改为右上角小角标。 */
const SOCKET_MATERIAL_CSS = `
#de-root .de-socket-materials {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 10px 9px;
  overflow: visible;
  padding-top: 4px;
}
#de-root .de-socket-materials .de-socket-material {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  align-self: flex-start;
  gap: 4px;
  max-width: 100%;
  min-height: 0;
  overflow: visible;
  padding: 3px 22px 3px 8px;
  font-size: 11px;
  line-height: 1.3;
  text-align: left;
}
#de-root .de-socket-material__name { color: #f4ead1; }
#de-root .de-socket-material__effect {
  color: #8adfa5;
  font-size: 10px;
  letter-spacing: 0;
  line-height: 1.4;
}
#de-root .de-socket-material__count {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border: 1px solid rgba(201, 162, 39, 0.85);
  border-radius: 9px;
  background: linear-gradient(180deg, #3a2f14, #14120c);
  color: #ffe9a8;
  font-size: 10px;
  line-height: 15px;
  text-align: center;
  pointer-events: none;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
}
@media (orientation: landscape) and (max-height: 520px) {
  #de-root .de-socket-materials { gap: 10px 9px; }
  #de-root .de-socket-material__effect { font-size: 9px; }
}
`;

const SUBATTR_CSS = `
/* ---- post-40 sub-attribute popup ---- */
.de-attr-pop {
  position: absolute; inset: 0; z-index: 45;
  display: flex; align-items: center; justify-content: center;
  padding: 14px;
  pointer-events: auto;
}
.de-attr-pop__scrim {
  position: absolute; inset: 0;
  background: rgba(3, 4, 7, 0.72);
  backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);
}
.de-attr-pop__card {
  position: relative; z-index: 1;
  width: min(460px, 100%);
  max-height: min(84vh, 720px); overflow: auto;
  border: 1px solid rgba(201, 162, 39, 0.55);
  background:
    linear-gradient(180deg, rgba(24, 22, 29, 0.99), rgba(9, 10, 14, 0.99)),
    radial-gradient(circle at 50% 0%, rgba(201, 162, 39, 0.1), transparent 50%);
  box-shadow: 0 24px 90px rgba(0, 0, 0, 0.85), inset 0 0 0 1px rgba(0, 0, 0, 0.5);
  padding: 16px 18px 16px;
  animation: de-skill-pop-in 0.14s ease-out;
}
.de-attr-pop__close {
  position: absolute; top: 8px; right: 10px; z-index: 2;
  width: 28px; height: 28px; line-height: 1;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.3); color: #b9b2a2;
  font-size: 18px; cursor: pointer;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
.de-attr-pop__close:hover { color: #f4ead1; border-color: rgba(201, 162, 39, 0.5); }
.de-attr-pop__head { border-bottom: 1px solid rgba(201, 162, 39, 0.22); padding: 0 30px 9px 0; }
.de-attr-pop__title { font-family: "Noto Serif SC", Georgia, serif; font-size: 17px; color: #f4ead1; letter-spacing: 0.05em; }
.de-attr-pop__sub { font-size: 9px; color: var(--muted); margin-top: 4px; line-height: 1.5; }
.de-attr-pop__section-title {
  font-size: 10px; color: #c9a227; letter-spacing: 0.04em;
  margin: 10px 0 4px; padding-top: 7px; border-top: 1px dashed rgba(201, 162, 39, 0.22);
}
.de-attr-row {
  display: flex; align-items: center; gap: 10px;
  padding: 7px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}
.de-attr-row__info { flex: 1 1 auto; min-width: 0; }
.de-attr-row__name { font-size: 12px; color: #e9e2d2; }
.de-attr-row__pts { font-size: 10px; color: #c9a227; margin-left: 4px; }
.de-attr-row__effect { font-size: 10px; color: #9a9486; margin-top: 3px; line-height: 1.45; }
.de-attr-row__plus {
  flex: 0 0 auto; width: 34px; height: 34px;
  display: flex; align-items: center; justify-content: center;
  border: 1px solid rgba(201, 162, 39, 0.55);
  background: linear-gradient(180deg, rgba(58, 47, 20, 0.9), rgba(20, 18, 12, 0.9));
  color: #ffe9a8; font-size: 20px; line-height: 1; cursor: pointer;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
.de-attr-row__plus:hover:not(:disabled) { border-color: #f2d45c; color: #fff6d8; }
.de-attr-row__plus:disabled { opacity: 0.32; cursor: not-allowed; }
.de-attr-respec {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(201, 162, 39, 0.3);
}
.de-attr-respec__info { font-size: 10px; color: #b9b2a2; line-height: 1.55; }
.de-attr-respec__wallet { color: #f2d45c; }
.de-attr-respec__btn { flex: 0 0 auto; white-space: nowrap; }
.de-attr-respec__note { font-size: 10px; color: #e0a85c; margin-top: 6px; line-height: 1.5; }
.de-attr-pop__hint { font-size: 9px; color: #6f6652; line-height: 1.6; margin-top: 8px; }
.de-attr-entry { display: inline-flex; align-items: center; white-space: nowrap; }
.de-attr-badge {
  display: inline-block; margin-left: 5px; padding: 1px 5px;
  font-size: 9px; line-height: 1.3; border-radius: 8px;
  border: 1px solid rgba(201, 162, 39, 0.35);
  color: #c9b98c; background: rgba(0, 0, 0, 0.3);
}
.de-attr-badge--ready {
  border-color: rgba(242, 212, 92, 0.9);
  background: linear-gradient(180deg, #f2d45c, #b8891e);
  color: #1a1408; font-weight: 700;
}
.de-attr-summary { margin: 0 0 8px; color: #c9b98c; }
.de-inv-cell.is-restricted .de-item-art { filter: grayscale(0.55) brightness(0.78); }
.de-inv-cell.is-restricted { border-color: rgba(224, 168, 92, 0.35); }

/* 出售设定悬浮窗 */
.de-sell-pop {
  position: absolute; inset: 0; z-index: 45;
  display: flex; align-items: center; justify-content: center;
  padding: 14px;
  pointer-events: auto;
}
.de-sell-pop__scrim {
  position: absolute; inset: 0;
  background: rgba(3, 4, 7, 0.72);
  backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);
}
.de-sell-pop__card {
  position: relative; z-index: 1;
  width: min(360px, 100%);
  max-height: min(84vh, 640px); overflow: auto;
  border: 1px solid rgba(201, 162, 39, 0.55);
  background:
    linear-gradient(180deg, rgba(24, 22, 29, 0.99), rgba(9, 10, 14, 0.99)),
    radial-gradient(circle at 50% 0%, rgba(201, 162, 39, 0.1), transparent 50%);
  box-shadow: 0 24px 90px rgba(0, 0, 0, 0.85), inset 0 0 0 1px rgba(0, 0, 0, 0.5);
  padding: 16px 18px 16px;
  animation: de-skill-pop-in 0.14s ease-out;
}
.de-sell-pop__close {
  position: absolute; top: 8px; right: 10px; z-index: 2;
  width: 28px; height: 28px; line-height: 1;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.3); color: #b9b2a2;
  font-size: 18px; cursor: pointer;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
.de-sell-pop__close:hover { color: #f4ead1; border-color: rgba(201, 162, 39, 0.5); }
.de-sell-pop__head { border-bottom: 1px solid rgba(201, 162, 39, 0.22); padding: 0 30px 9px 0; margin-bottom: 12px; }
.de-sell-pop__title { font-family: "Noto Serif SC", Georgia, serif; font-size: 17px; color: #f4ead1; letter-spacing: 0.05em; }
.de-sell-pop__sub { font-size: 9px; color: var(--muted); margin-top: 4px; line-height: 1.5; }

@media (max-width: 720px) {
  .de-attr-pop__card { padding: 13px 13px 14px; }
  .de-sell-pop__card { padding: 13px 13px 14px; }
  .de-attr-respec { flex-direction: column; align-items: stretch; }
  .de-attr-respec__btn { width: 100%; }
}
`;

export function installStyles(doc = document) {
    if (doc.getElementById('de-styles')) return;
    const style = doc.createElement('style');
    style.id = 'de-styles';
    style.textContent = GAME_CSS + STACK_CSS + SKILL_UPGRADE_CSS + DANGER_SIDE_CSS + TARGET_MARKER_CSS + BLESSING_CSS + SOCKET_MATERIAL_CSS + SUBATTR_CSS;
    (doc.head || doc.documentElement).appendChild(style);
}
