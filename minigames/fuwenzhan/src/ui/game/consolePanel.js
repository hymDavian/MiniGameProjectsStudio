// 界面总装：营地大厅 / 配比台 / 装备台 / 传送站 / 章节门 / 手册 / 战斗 HUD。
// 设计依据 docs/design-ui-landscape.md（v3）：图形优先，长文本统一收进悬浮黑板。
import { UiComponent } from '../componentBase.js';
import { ELEMENTS, ELEMENT_LIST, TAG_NAMES } from '../../game/elements.js';
import { resolveSpell, RULES } from '../../game/tags.js';
import { AREAS } from '../../game/areas.js';
import { currentSlot, pressureTotal, PRESSURE_LIMIT } from '../../game/world.js';
import { materialOf, slotName, enchantText, gearOverload, MATERIALS, SLOTS } from '../../game/gear.js';
import { CHAPTERS, chapterOf } from '../../game/chapters.js';
import { riftUnlocked } from '../../game/rift.js';
import { AFFIXES, affixesForFloor, affixDetail, affixLabel } from '../../game/affixes.js';
import { playSfx, unlockAudio, isMuted, toggleMuted, setBgmScene } from '../../runtime/audio.js';
import { publicAsset } from '../publicAsset.js';

// 生成素材统一登记在这里，键名不变、换图只改路径。
const ART = {
  bgHub: 'images/character/generated_20261213_100850_a6e4c0.webp',
  bgForge: 'images/character/generated_20261213_100850_5f7127.webp',
  bgGear: 'images/character/generated_20261213_100850_6ac196.webp',
  hero: 'images/character/generated_20261213_101010_56f6a6.webp',
  board: 'images/character/generated_20261213_101017_834c3c.webp',
  orbIce: 'images/generated-assets/orb-ice-b275e04683.webp',
  orbFire: 'images/generated-assets/orb-fire-ddfd436ac9.webp',
  orbBolt: 'images/generated-assets/orb-bolt-1f0d2b311d.webp',
  orbBody: 'images/generated-assets/orb-body-3a08f18b0f.webp',
  gemIron: 'images/generated-assets/gem-iron-873b5d122d.webp',
  gemSteel: 'images/generated-assets/gem-steel-158fe955ec.webp',
  gemFrost: 'images/generated-assets/gem-frost-4ad03082fe.webp',
  gemMithril: 'images/generated-assets/gem-mithril-1c8aa8c647.webp',
  gemStarfall: 'images/generated-assets/gem-starfall-57efb580d7.webp',
  gearStaff: 'images/generated-assets/gear-staff-b03a8e5ce7.webp',
  gearArmor: 'images/generated-assets/gear-armor-286e8faaf5.webp',
  medal1: 'images/generated-assets/medal-ch1-70ba351597.webp',
  medal2: 'images/generated-assets/medal-ch2-090d170dff.webp',
  medal3: 'images/generated-assets/medal-ch3-0ef640d151.webp',
  medalRift: 'images/generated-assets/medal-rift-359eecf896.webp',
  socket: 'images/generated-assets/socket-plate-68bd2f8944.webp',
  plateForge: 'images/generated-assets/plate-forge-a1d78fd8d7.webp',
  plateGear: 'images/generated-assets/plate-gear-2954186843.webp',
  plateTravel: 'images/generated-assets/plate-travel-af456d454e.webp',
  plateChapter: 'images/generated-assets/plate-chapter-15a8075f4a.webp',
  plateRift: 'images/generated-assets/plate-rift-5aba903f2a.webp',
  card: 'images/character/generated_20261213_101948_48177f.webp',
  iconScroll: 'images/generated-assets/icon-scroll-10a1b6c3de.webp',
  iconEye: 'images/generated-assets/icon-eye-af5df97f9b.webp',
  iconMap: 'images/generated-assets/icon-map-c7b93b75d0.webp'
};

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
function art(key) {
  const path = ART[key];
  return path ? publicAsset(path) : BLANK;
}

const EL_COLOR = { ice: ELEMENTS.ice.color, fire: ELEMENTS.fire.color, bolt: ELEMENTS.bolt.color, body: '#ffd9a8' };
const EL_NAME = { ice: ELEMENTS.ice.name, fire: ELEMENTS.fire.name, bolt: ELEMENTS.bolt.name, body: '人体' };
const EL_ART = { ice: 'orbIce', fire: 'orbFire', bolt: 'orbBolt', body: 'orbBody' };
const GEM_ART = { iron: 'gemIron', steel: 'gemSteel', frost: 'gemFrost', mithril: 'gemMithril', starfall: 'gemStarfall' };
const MEDAL = { 1: 'medal1', 2: 'medal2', 3: 'medal3' };
const EL_ORDER = ['ice', 'fire', 'bolt', 'body'];

const TIPS = {
  cast: '按住可连续施放',
  swap: '凝滞：拖一个对象到另一个上，松手完成置换',
  next: '切换到下一个法术槽',
  slot: '点一下切换，长按看详情',
  slotPick: '点一下选为装备目标，或把右侧「装备」按钮拖到这里直接装上',
  apply: '点一下装进选中的技能槽，也可以直接拖到任意技能槽',
  element: '拖到熔盘上，或直接点一下',
  menu: '手册：法术、元素规则、敌人、装备、行程',
  start: '带着这四个法术进入区域',
  bin: '拖到这里拆掉'
};

const GUIDE_KEY = 'spell-forge:v1:guide';
const GUIDE_STEPS = [
  { text: '左侧按住拖动，移动角色', need: function (w) { return Math.abs(w.player.x - 1.3) > 0.08 || Math.abs(w.player.y - 1.62) > 0.08; } },
  { text: '按住右下大按钮施放法术', need: function (w) { return w.castCount > 0; } },
  { text: '按凝滞，把一个对象拖到另一个上', need: function (w) { return w.swapCount > 0; } },
  { text: '回法术台，把元素球拖到一起融合', need: function (w) { return w.mode === 'loadout'; } }
];

function unitText(parts) {
  const names = [];
  for (const id of EL_ORDER) {
    const n = parts[id] || 0;
    if (n > 0) names.push(EL_NAME[id] + (n > 1 ? n : ''));
  }
  return names.join('·') || '空';
}

function pips(parts) {
  let out = '';
  for (let i = 0; i < EL_ORDER.length; i += 1) {
    const id = EL_ORDER[i];
    const n = parts[id] || 0;
    for (let k = 0; k < n; k += 1) {
      out += '<i class="pip" style="background:' + EL_COLOR[id] + '"></i>';
    }
  }
  return out || '<i class="pip empty"></i>';
}

function meter(v, max) {
  const ratio = max > 0 ? v / max : 0;
  return Math.max(5, Math.min(100, Math.round(ratio * 100)));
}

function tagChips(spell) {
  if (!spell) return '';
  return spell.tags.slice(0, 5).map(function (t) {
    return '<i class="tchip ' + (t.tier === 'major' ? 'gold' : t.tier === 'trace' ? 'dim' : '') + '">' +
      t.name + '<b>' + Math.round((t.ratio || 0) * 100) + '</b></i>';
  }).join('');
}

function ruleChips(spell) {
  if (!spell || !spell.rules || !spell.rules.length) return '<i class="tchip dim">基础形态</i>';
  return spell.rules.map(function (r) { return '<i class="tchip hot">' + r.name + '</i>'; }).join('');
}

const TEMPLATE = [
  // ---------- 营地大厅 ----------
  '<div class="hub" data-ref="hub" data-test="camp">',
  '  <div class="screen-bg" data-ref="hubBg"></div>',
  '  <div class="screen-scrim"></div>',
  '  <div class="hub-mat" data-ref="hubMat" data-test="camp-mat"></div>',
  '  <div class="hub-tools">',
  '    <button class="tool" data-act="sheet" data-test="camp-help" data-tip="' + TIPS.menu + '" type="button"><span class="tool-glyph">?</span></button>',
  '    <button class="tool" data-act="mute" data-test="mute" data-tip="音效开关" type="button"><span class="tool-glyph" data-ref="muteGlyph">\u266a</span></button>',
  '  </div>',
  '  <div class="hub-stage">',
  '    <div class="hub-circle"></div>',
  '    <img class="hub-hero" data-art="hero" alt="">',
  '  </div>',
  '  <div class="hub-grid" data-ref="hubGrid" data-test="camp-grid">',
  '    <button class="entry e-forge" data-act="screen:forge" data-test="camp-forge" data-tip="把元素球拖到一起融成法术" type="button">',
  '      <img class="entry-plate" data-art="plateForge" alt=""><img class="entry-ico" data-art="orbFire" alt="">',
  '      <b>法术台</b><span>融合元素</span>',
  '    </button>',
  '    <button class="entry e-gear" data-act="screen:gear" data-test="camp-gear" data-tip="装上装备，把平衡的配方刻成铭文" type="button">',
  '      <img class="entry-plate" data-art="plateGear" alt=""><img class="entry-ico" data-art="gearArmor" alt="">',
  '      <b>装备台</b><span>穿上与刻铭</span>',
  '    </button>',
  '    <button class="entry e-travel" data-act="screen:travel" data-test="camp-travel" data-tip="在已解锁的普通小站之间往返" type="button">',
  '      <img class="entry-plate" data-art="plateTravel" alt=""><img class="entry-ico" data-art="medal1" alt="">',
  '      <b>传送站</b><span>小站往返</span>',
  '    </button>',
  '    <button class="entry e-chapter" data-act="screen:chapters" data-test="camp-chapter" data-tip="每章的塔心 BOSS 门" type="button">',
  '      <img class="entry-plate" data-art="plateChapter" alt=""><img class="entry-ico" data-art="medal2" alt="">',
  '      <b>章节门</b><span>挑战塔心</span>',
  '    </button>',
  '    <button class="entry e-rift" data-act="screen:rift" data-test="camp-rift" data-tip="无尽裂缝：一层一层往下打" type="button">',
  '      <img class="entry-plate" data-art="plateRift" alt=""><img class="entry-ico" data-art="medalRift" alt="">',
  '      <b>无尽裂缝</b><span data-ref="riftSub">未开启</span>',
  '    </button>',
  '  </div>',
  '  <div class="hub-go">',
  '    <button class="go-btn" data-act="start" data-test="start" data-tip="' + TIPS.start + '" type="button">',
  '      <span class="go-ring"><img data-art="medal1" alt=""></span>',
  '      <span class="go-text"><b data-ref="goName">塔基</b><em>启程</em></span>',
  '    </button>',
  '  </div>',
  '  <div class="hub-sub" data-ref="campSub" data-test="camp-sub"></div>',
  '</div>',

  // ---------- 传送站 ----------
  ' <div class="scene" data-ref="travel" data-test="travel">',
  '  <div class="screen-bg" data-ref="travelBg"></div><div class="screen-scrim"></div>',
  '  <button class="back" data-act="back" data-test="back-travel" type="button">\u2039</button>',
  '  <div class="scene-head">',
  '    <img class="sh-ico" data-art="plateTravel" alt="">',
  '    <div class="sh-text"><b>传送站</b><span>在走过的普通小站之间往返，塔心 BOSS 走章节门</span></div>',
  '  </div>',
  '  <div class="station-row" data-ref="travelList"></div>',
  '  <div class="scene-go" data-ref="travelGo"></div>',
  '</div>',

  // ---------- 章节门 ----------
  ' <div class="scene" data-ref="chapters" data-test="chapters">',
  '  <div class="screen-bg" data-ref="chapterBg"></div><div class="screen-scrim"></div>',
  '  <button class="back" data-act="back" data-test="back-chapters" type="button">\u2039</button>',
  '  <div class="scene-head">',
  '    <img class="sh-ico" data-art="plateChapter" alt="">',
  '    <div class="sh-text"><b>章节门</b><span>每座塔的心室，只放一只 BOSS</span></div>',
  '  </div>',
  '  <div class="door-row" data-ref="chapterList"></div>',
  '</div>',

  // ---------- 无尽裂缝 ----------
  ' <div class="scene" data-ref="riftScene" data-test="rift">',
  '  <div class="screen-bg" data-ref="riftBg"></div><div class="screen-scrim"></div>',
  '  <button class="back" data-act="back" data-test="back-rift" type="button">\u2039</button>',
  '  <div class="scene-head">',
  '    <img class="sh-ico" data-art="medalRift" alt="">',
  '    <div class="sh-text"><b>无尽裂缝</b><span>打掉带金环的守卫就往下走一层</span></div>',
  '  </div>',
  '  <div class="rift-body" data-ref="riftBody"></div>',
  '</div>',

  // ---------- 配比台 ----------
  ' <div class="forge" data-ref="forge" data-test="forge">',
  '  <div class="screen-bg" data-ref="forgeBg"></div><div class="screen-scrim"></div>',
  '  <button class="back" data-act="back" data-test="back-forge" type="button">\u2039</button>',
  '  <div class="forge-head">',
  '    <img class="sh-ico" data-art="socket" alt="">',
  '    <div class="sh-text"><b data-test="drawer-title">法术台</b><span>元素球在熔盘里融合 · 选中技能槽 · 按「装备」装机</span></div>',
  '    <div class="forge-acts">',
  '      <button class="icon-btn" data-act="undo" data-test="undo" data-tip="撤回最后一次融合" type="button">\u21b6</button>',
  '      <button class="icon-btn" data-act="clear" data-test="clear" data-tip="清空熔盘" type="button">\u2715</button>',
  '      <button class="icon-btn" data-act="board" data-board="forge" data-tip="配比说明" type="button">?</button>',
  '    </div>',
  '  </div>',
  '  <div class="forge-main">',
  '    <div class="altar" data-drop="altar" data-ref="altar">',
  '      <div class="altar-ring"></div>',
  '      <div class="altar-glow"></div>',
  '      <div class="altar-info" data-ref="altarPick"></div>',
  '      <div class="orb-field" data-ref="orbField"></div>',
  '      <div class="altar-bin" data-drop="bin" data-ref="bin" data-tip="' + TIPS.bin + '"><span>\u2692</span></div>',
  '      <div class="altar-empty" data-ref="altarEmpty">拖一颗元素球进来</div>',
  '    </div>',
  '    <div class="pcard" data-test="resolve" data-ref="pcard">',
  '      <img class="pcard-bg" data-art="card" alt="">',
  '      <div class="pc-head">',
  '        <img class="pc-ico" data-ref="pcIco" data-art="orbFire" alt="">',
  '        <div class="pc-title"><b data-ref="pcName" data-test="spell-name">—</b><span data-ref="pcForm"></span></div>',
  '        <button class="pc-info" data-act="board" data-board="spell" data-tip="法术详情" type="button">i</button>',
  '      </div>',
  '      <div class="pc-stage" data-ref="pcStage">',
  '        <canvas class="pc-fx" data-ref="fx"></canvas>',
  '        <span class="pc-tag" data-ref="fxTag">木桩靶场</span>',
  '      </div>',
  '      <div class="pc-meters" data-ref="pcMeters"></div>',
  '      <div class="pc-chips" data-ref="pcChips" data-test="parts"></div>',
  '      <button class="apply-btn" data-act="apply" data-drag-src="apply" data-ref="applyBtn" data-test="apply" data-tip="' + TIPS.apply + '" type="button">',
  '        <i class="ap-dot"></i><b data-ref="applyLabel">装备</b><span data-ref="applySub">先选技能槽</span>',
  '      </button>',
  '    </div>',
  '  </div>',
  '  <div class="forge-dock">',
  '    <div class="dock-group g-source"><span class="dock-label">元素来源</span><div class="spring" data-ref="spring"></div></div>',
  '    <div class="dock-group g-slots"><span class="dock-label">技能槽<b data-ref="targetLabel">未选目标</b></span><div class="slot-row" data-ref="slotRow" data-test="slots"></div></div>',
  '    <div class="dock-group g-gear"><span class="dock-label">装备位</span><div class="gear-row" data-ref="gearRow" data-test="gear-row"></div></div>',
  '  </div>',
  '</div>',

  // ---------- 装备台 ----------
  ' <div class="gear-screen" data-ref="gearScreen" data-test="gear-screen">',
  '  <div class="screen-bg" data-ref="gearBg"></div><div class="screen-scrim"></div>',
  '  <button class="back" data-act="back" data-test="back-gear" type="button">\u2039</button>',
  '  <div class="scene-head">',
  '    <img class="sh-ico" data-art="plateGear" alt="">',
  '    <div class="sh-text"><b>装备台</b><span>把材料拖到身上的装备位就装上，拖回熔炉就卸下</span></div>',
  '  </div>',
  '  <div class="gear-body">',
  '    <div class="gear-col gear-slots">',
  '      <div class="col-head">装备位</div>',
  '      <div class="doll">',
  '        <img class="doll-hero" data-art="hero" alt="">',
  '      <div class="socket big s-staff" data-drop="gear-slot" data-gear="staff" data-act="gear-socket" data-test="gear-slot-staff" data-ref="socketStaff"></div>',
  '      <div class="socket big s-armor" data-drop="gear-slot" data-gear="armor" data-act="gear-socket" data-test="gear-slot-armor" data-ref="socketArmor"></div>',
  '      <div class="doll-bin" data-drop="bin" data-ref="gearBin"><span>\u2692</span></div>',
  '      </div>',
  '      <div class="rune-shelf" data-ref="runeShelf" data-test="rune-shelf"></div>',
  '    </div>',
  '    <div class="gear-col gear-mats">',
  '      <div class="col-head">材料<em>点一下看详情，拖到左边装备位就装上</em></div>',
  '      <div class="mat-groups">',
  '        <div class="mat-group"><b>法杖</b><div class="gear-grid" data-ref="gearGrid" data-test="gear-grid"></div></div>',
  '        <div class="mat-group"><b>护甲</b><div class="gear-grid" data-ref="gearGridArmor" data-test="gear-grid-armor"></div></div>',
  '      </div>',
  '    </div>',
  '    <div class="gear-col gear-side">',
  '      <div class="gcard" data-ref="gcard" data-test="gear-detail"></div>',
  '    </div>',
  '  </div>',
  '</div>',

  // ---------- 手册 ----------
  ' <div class="sheet" data-ref="sheet" data-test="sheet">',
  '  <div class="screen-bg" data-ref="sheetBg"></div><div class="screen-scrim"></div>',
  '  <button class="back" data-act="close-sheet" data-test="close-sheet" type="button">\u2039</button>',
  '  <div class="scene-head"><img class="sh-ico" data-art="iconScroll" alt="">',
  '    <div class="sh-text"><b>手册</b><span>点任意一格，详解在黑板上摊开</span></div></div>',
  '  <div class="sheet-tabs" data-ref="sheetTabs"></div>',
  '  <div class="sheet-body" data-ref="sheetBody" data-test="sheet-body"></div>',
  '</div>',

  // ---------- 悬浮黑板 ----------
  ' <div class="board" data-ref="board" data-test="board" hidden>',
  '  <img class="board-bg" data-art="board" alt="">',
  '  <div class="board-inner"><b data-ref="boardTitle"></b><p data-ref="boardText"></p></div>',
  '  <button class="board-close" data-act="close-board" type="button">\u2715</button>',
  '</div>',

  // ---------- 战斗 HUD ----------
  ' <div class="top-band" data-ref="topBand">',
  '  <div class="hud" data-ref="hud">',
  '    <div class="hud-bars" data-test="hud">',
  '      <div class="hud-bar"><i class="hp" data-ref="hpFill"></i><span class="hb-ico">\u2764</span></div>',
  '      <div class="hud-bar sm"><i class="mana" data-ref="manaFill"></i><span class="hb-ico">\u25c6</span></div>',
  '      <div class="hud-bar sm"><i class="focus" data-ref="focusFill"></i><span class="hb-ico">\u25cf</span></div>',
  '    </div>',
  '    <div class="hud-text" data-ref="hudText" hidden></div>',
  '  </div>',
  '  <div class="enemy-count" data-ref="enemyCount" data-test="enemy-count"></div>',
  '  <div class="rift-tag" data-ref="riftTag" data-test="rift-floor" hidden></div>',
  '  <div class="boss-bar" data-ref="bossBar" data-test="boss-bar" hidden>',
  '    <b data-ref="bossName" data-test="boss-name"></b>',
  '    <div class="boss-hp"><i data-ref="bossFill"></i></div>',
  '  </div>',
  '  <button class="menu-btn" data-act="menu" data-test="menu" data-tip="' + TIPS.menu + '" type="button">\u2261</button>',
  '</div>',
  '<div class="slot-bar" data-ref="slotBar">',
  '  <div class="slot-row battle" data-ref="slotRowBattle" data-test="slotrow"></div>',
  '</div>',
  '<div class="ops" data-ref="ops">',
  '  <button class="o-next" data-act="next" data-test="next" data-tip="' + TIPS.next + '" type="button"><span>\u21af</span></button>',
  '  <button class="o-tune" data-ref="tuneBtn" data-act="tune" data-test="tune" hidden type="button">\u2692</button>',
  '  <button class="o-swap" data-act="swap" data-test="swap" data-ref="swapBtn" data-tip="' + TIPS.swap + '" type="button"><span class="o-label">凝滞</span><span class="o-pct" data-ref="swapPct"></span></button>',
  '  <button class="o-cast" data-act="cast" data-test="cast" data-tip="' + TIPS.cast + '" type="button">',
  '    <svg class="ring" viewBox="0 0 88 88" aria-hidden="true">',
  '      <circle class="ring-bg" cx="44" cy="44" r="40"></circle>',
  '      <circle class="ring-fg" data-ref="castRing" cx="44" cy="44" r="40"></circle>',
  '    </svg>',
  '    <span class="o-label">施放</span><span class="o-pct" data-ref="castPct"></span>',
  '  </button>',
  '</div>',
  '<div class="station-bar" data-ref="stationBar" data-test="station" hidden>',
  '  <button data-act="reset-area" data-test="reset-area" data-tip="重置本区域" type="button">\u21bb</button>',
  '  <button data-act="to-camp" data-test="to-camp" data-tip="回营地" type="button">\u2302</button>',
  '</div>',
  '<button class="rift-exit" data-ref="riftExit" data-act="rift-next" data-test="rift-exit" hidden type="button">\u2193</button>',
  '<div class="log" data-ref="log" data-test="log"></div>',
  '<div class="bubble" data-ref="bubble" data-test="bubble" hidden></div>',
  '<div class="toast" data-ref="toast" data-test="toast" hidden></div>',
  '<div class="overlay" data-ref="overlay" data-test="overlay" hidden></div>',
  '<div class="guide" data-ref="guide" data-test="guide">',
  '  <b data-ref="guideStep" data-test="guide-step">1 / 4</b>',
  '  <span data-ref="guideText" data-test="guide-text"></span>',
  '  <button data-act="guide-skip" data-test="guide-skip" type="button">跳过</button>',
  '</div>',
  '<div class="rotate-hint"><div class="rh-card"><b>请横过手机</b><span>横屏游玩体验最好，转过来自动继续</span></div></div>'
].join('');

const SCREENS = ['hub', 'travel', 'chapters', 'rift', 'forge', 'gear', 'sheet'];
const MODE_SCREEN = { camp: 'hub', loadout: 'forge', battle: 'battle' };

// ---------- 技能预览绘制：木桩靶场 ----------
// 预览按法术自身解析结果（元素、形态、规则）画不同表现，不再统一成一条飞弹。
function fxRnd(i, seed) {
  const v = Math.sin((i + 1) * 127.1 + (seed || 0) * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function fxGround(ctx, W, GY) {
  const grad = ctx.createLinearGradient(0, GY - 10, 0, GY + 12);
  grad.addColorStop(0, 'rgba(110,160,230,0.10)');
  grad.addColorStop(1, 'rgba(8,14,28,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, GY - 10, W, 22);
  ctx.strokeStyle = 'rgba(150,195,255,0.32)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, GY + 0.5);
  ctx.lineTo(W, GY + 0.5);
  ctx.stroke();
}

function fxCaster(ctx, x, GY, color) {
  const h = Math.max(18, GY * 0.74);
  const bw = h * 0.3;
  const tipX = x + bw * 1.15;
  const tipY = GY - h * 0.92;
  ctx.save();
  ctx.translate(x, GY);
  ctx.beginPath();
  ctx.moveTo(-bw * 0.5, 0);
  ctx.lineTo(-bw * 0.34, -h * 0.66);
  ctx.lineTo(bw * 0.34, -h * 0.66);
  ctx.lineTo(bw * 0.5, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(26,38,68,0.96)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(0, -h * 0.76, h * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(38,54,92,1)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(214,230,255,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(bw * 1.1, -h * 0.02);
  ctx.lineTo(tipX - x, tipY - GY + 2);
  ctx.stroke();
  ctx.restore();
  return { tipX: tipX, tipY: tipY, h: h };
}

function fxDummy(ctx, x, GY, color, state) {
  const h = Math.max(16, GY * 0.56);
  const w = h * 0.2;
  const st = state || {};
  ctx.save();
  ctx.translate(x, GY);
  if (st.tilt) ctx.rotate(st.tilt);
  ctx.fillStyle = '#5f4330';
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(-w / 2, -h, w * 0.35, h);
  ctx.fillStyle = '#795537';
  ctx.fillRect(-w * 1.05, -h * 0.74, w * 2.1, Math.max(2, h * 0.1));
  ctx.fillStyle = '#c9a864';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.9, w * 0.8, h * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(48,32,18,0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h * 0.48);
  ctx.lineTo(w / 2, -h * 0.48);
  ctx.stroke();
  if (st.glow > 0) {
    ctx.globalAlpha = st.glow * 0.7;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -h * 0.6, h * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (st.root > 0) {
    ctx.globalAlpha = 0.55 * st.root;
    ctx.fillStyle = '#b6ecff';
    ctx.beginPath();
    ctx.moveTo(-w * 0.95, 0);
    ctx.lineTo(-w * 0.8, -h * 0.9);
    ctx.lineTo(0, -h * 1.02);
    ctx.lineTo(w * 0.8, -h * 0.9);
    ctx.lineTo(w * 0.95, 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (st.slow > 0) {
    ctx.globalAlpha = 0.4 * st.slow;
    ctx.strokeStyle = '#bfe8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -h * 0.5, w * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  return { chestY: GY - h * 0.58, h: h };
}

function fxProjectile(ctx, x, y, color, spell) {
  ctx.save();
  for (let i = 1; i <= 5; i += 1) {
    ctx.globalAlpha = 0.28 / i;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x - i * 4.5, y + Math.sin(i) * 0.8, Math.max(1, 4 - i * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (spell.dom === 'ice') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + 7, y);
    ctx.lineTo(x - 5, y - 4);
    ctx.lineTo(x - 2, y);
    ctx.lineTo(x - 5, y + 4);
    ctx.closePath();
    ctx.fill();
  } else if (spell.dom === 'bolt') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 8, y + 3);
    ctx.lineTo(x - 2, y - 2);
    ctx.lineTo(x + 2, y + 2);
    ctx.lineTo(x + 8, y - 3);
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9c9';
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function fxCharge(ctx, x, y, color, k) {
  ctx.save();
  const r = 2 + k * 5;
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 2; i += 1) {
    ctx.globalAlpha = 0.5 * (1 - k) + 0.18;
    ctx.beginPath();
    ctx.arc(x, y, r + 4 + i * 5 + k * 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI * 2 * (i / 6) + k * 3;
    const d = 16 * (1 - k) + 4;
    ctx.globalAlpha = 0.7 * k;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function fxImpact(ctx, x, y, color, spell, k) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - k * 2.4);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 8 + k * 5, 0, Math.PI * 2);
  ctx.fill();
  if (spell.noBlast) {
    ctx.globalAlpha = Math.max(0, 0.85 - k * 1.2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 26, y + 2);
    ctx.lineTo(x + 22, y - 2);
    ctx.stroke();
  } else {
    const range = spell.mods && spell.mods.range ? spell.mods.range : 1;
    const r = 8 + k * 26 * range;
    ctx.globalAlpha = Math.max(0, 0.8 - k);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = Math.max(0, 0.3 - k * 0.3);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI * 2 * i) / 8 + fxRnd(i, 3) * 0.6;
    const d = 6 + k * 22 + fxRnd(i, 7) * 8;
    ctx.globalAlpha = Math.max(0, 0.9 - k * 1.2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function fxLightning(ctx, x1, y1, x2, y2, color, seed, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const steps = 5;
  for (let i = 1; i < steps; i += 1) {
    const p = i / steps;
    ctx.lineTo(x1 + (x2 - x1) * p, y1 + (y2 - y1) * p + (fxRnd(i, seed) - 0.5) * 12);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function fxZone(ctx, x, GY, color, alpha, radius) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, GY - 2, radius, radius * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = Math.min(1, alpha + 0.25);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, GY - 2, radius * 1.15, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function fxRune(ctx, x, y, color, t, radius) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, radius, t * Math.PI * 2, t * Math.PI * 2 + Math.PI * 1.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.62, -t * Math.PI * 2.4, -t * Math.PI * 2.4 + Math.PI);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i += 1) {
    const a = t * Math.PI * 2 + (Math.PI * 2 * i) / 3;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * radius, y + Math.sin(a) * radius, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function fxConstruct(ctx, x, y, color, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * Math.PI * 1.2);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(7, 0);
  ctx.lineTo(0, 9);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 发散型：蓄力 → 弹道飞行 → 命中木桩，再按规则追加穿透 / 链闪 / 地面持续 / 追加爆炸
function fxBurst(o) {
  const ctx = o.ctx;
  const sp = o.sp;
  const t = o.t;
  const color = o.color;
  const DX = o.DX;
  const chestY = o.chestY;
  const start = sp.delay > 0 ? 0.3 : 0.15;
  const end = start + 0.24;
  if (t < start) {
    fxCharge(ctx, o.caster.tipX, o.caster.tipY, color, t / start);
    return;
  }
  if (t < end) {
    const p = (t - start) / (end - start);
    const px = o.caster.tipX + (DX - o.caster.tipX) * p;
    const py = o.caster.tipY + (chestY - o.caster.tipY) * p - Math.sin(p * Math.PI) * 4;
    fxProjectile(ctx, px, py, color, sp);
    return;
  }
  const hit = o.hit;
  fxImpact(ctx, DX, chestY, color, sp, hit);
  if (sp.pierceCount && hit < 0.6) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.75 - hit * 1.2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(DX - 16, chestY + 1);
    ctx.lineTo(Math.min(o.W - 4, DX + 24 + hit * 40), chestY - 1);
    ctx.stroke();
    ctx.restore();
  }
  if (sp.extraBurst && hit > 0.22) {
    const k2 = Math.min(1, (hit - 0.22) / 0.6);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.7 - k2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(DX, chestY, 6 + k2 * 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (sp.chain && o.second && hit > 0.18 && hit < 0.72) {
    const kc = (hit - 0.18) / 0.54;
    fxLightning(ctx, DX + 4, chestY, o.DX2 - 4, o.second.chestY, '#ffd35c', Math.floor(o.ts / 90), 0.9 * (1 - kc));
    ctx.save();
    ctx.globalAlpha = 0.65 * (1 - kc);
    ctx.fillStyle = '#ffd35c';
    ctx.beginPath();
    ctx.arc(o.DX2, o.second.chestY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (sp.ground) {
    fxZone(ctx, DX, o.GY, color, 0.2 + 0.12 * Math.sin(t * 14), 16 + sp.ground.damage * 24);
    if (o.ruleIds.thunderRain || o.ruleIds.melt || o.ruleIds.iceField) {
      for (let i = 0; i < 7; i += 1) {
        const px = DX - 26 + fxRnd(i, 5) * 52;
        const phase = (t * 3 + fxRnd(i, 9)) % 1;
        const py = o.GY - 40 + phase * 40;
        ctx.save();
        ctx.globalAlpha = 0.55 * (1 - phase);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py + 5);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  const numAlpha = 1 - Math.max(0, hit - 0.35) / 0.65;
  if (numAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, numAlpha);
    ctx.fillStyle = '#ffe9c9';
    ctx.font = '600 11px -apple-system,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('-' + sp.damage, DX, chestY - 14 - Math.min(10, hit * 26));
    ctx.restore();
  }
}

// 附魔型：符环和粒子流进法杖，不作用于木桩
function fxEnchant(o) {
  const ctx = o.ctx;
  const color = o.color;
  const t = o.t;
  const tipX = o.caster.tipX;
  const tipY = o.caster.tipY;
  const pulse = 0.5 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.5;
  fxRune(ctx, tipX, tipY, color, t, 11);
  ctx.save();
  ctx.globalAlpha = 0.22 + pulse * 0.32;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(tipX, tipY, 6 + pulse * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(tipX + 2, tipY);
  ctx.lineTo(tipX + 6, tipY - 10 - pulse * 4);
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 5; i += 1) {
    const phase = (t * 2 + i / 5) % 1;
    ctx.save();
    ctx.globalAlpha = 0.15 + phase * 0.6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(tipX + (fxRnd(i, 2) - 0.5) * 18, tipY + (1 - phase) * 22, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#9fb6dc';
  ctx.font = '9px -apple-system,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('刻在武器上', o.DX, o.GY - 24);
  ctx.restore();
}

// 塑能型：召唤物飘在场上，向木桩连打两发
function fxSummon(o) {
  const ctx = o.ctx;
  const color = o.color;
  const t = o.t;
  const rise = Math.min(1, t / 0.18);
  const ox = o.caster.tipX + 10 + rise * 14;
  const oy = o.GY - 30 - rise * 8 + Math.sin(t * Math.PI * 4) * 3;
  fxConstruct(ctx, ox, oy, color, t);
  const shots = [0.32, 0.64];
  for (let i = 0; i < shots.length; i += 1) {
    const p = (t - shots[i]) / 0.16;
    if (p < 0 || p > 2) continue;
    if (p <= 1) {
      const px = ox + (o.DX - ox) * p;
      const py = oy + (o.chestY - oy) * p;
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      fxImpact(ctx, o.DX, o.chestY, color, { noBlast: true }, Math.min(1, (p - 1) * 2.4));
    }
  }
}

// 自施型：冰壳 / 护盾半球，或燃血向上飘的火
function fxSelf(o) {
  const ctx = o.ctx;
  const color = o.color;
  const t = o.t;
  const pulse = 0.5 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.5;
  ctx.save();
  if (o.sp.selfKind === 'frenzy') {
    for (let i = 0; i < 7; i += 1) {
      const phase = (t * 2.4 + i / 7) % 1;
      ctx.globalAlpha = (1 - phase) * 0.8;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(o.CX + (fxRnd(i, 4) - 0.5) * 20, o.GY - 2 - phase * 26, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const r = 20 + pulse * 2;
    ctx.globalAlpha = 0.2 + pulse * 0.14;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(o.CX, o.GY - 8, r, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(o.CX, o.GY - 8, r, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(o.CX, o.GY - 2, r * 1.1, r * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = '#9fb6dc';
  ctx.font = '9px -apple-system,sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('施放在自己身上', o.CX + 20, o.GY - 26);
  ctx.restore();
}

export class ConsolePanel extends UiComponent {
  constructor(options) {
    super('game.console', {});
    this.store = options.store;
    this.events = options.events;
    this.key = '';
    this.stick = null;
    this.swapping = false;
    this.ui = { screen: 'hub', tab: 'spells', gearSel: null, campView: 'main', picked: -1, targetSlot: -1 };
    this.units = [];
    this.unitsSig = '';
    this.unitsRev = 0;
    this.unitsDirty = true;
    this.unitSeq = 1;
    this.fxRaf = 0;
    this.fxSpell = null;
    this.drag = null;
    this.ghost = null;
    this.longTimer = 0;
    this.toastTimer = 0;
    this.castPending = false;
    this.castCheckAt = 0;
    this.castCountAtClick = 0;
    this.boardKey = null;
    let guideSeen = false;
    try { guideSeen = window.localStorage.getItem(GUIDE_KEY) === '1'; } catch (error) { guideSeen = false; }
    this.guide = { seen: guideSeen, active: false, step: 0, stepAt: 0, done: [false, false, false, false] };
    this.events.on('sfx', function (p) {
      if (!p || !p.id) return;
      playSfx(p.id, p.gain);
      try {
        if (navigator.vibrate && p.id === 'hurt') navigator.vibrate(35);
        else if (navigator.vibrate && p.id === 'guard') navigator.vibrate([0, 40, 60, 40]);
      } catch (error) { /* 不支持就算了 */ }
    });
  }

  createElement() {
    const root = document.createElement('div');
    root.className = 'sc-panel';
    root.innerHTML = TEMPLATE;
    this.root = root;
    this.refs = {};
    const nodes = root.querySelectorAll('[data-ref]');
    for (let i = 0; i < nodes.length; i += 1) {
      this.refs[nodes[i].getAttribute('data-ref')] = nodes[i];
    }
    const imgs = root.querySelectorAll('img[data-art]');
    for (let i = 0; i < imgs.length; i += 1) {
      imgs[i].src = art(imgs[i].getAttribute('data-art'));
    }

    root.addEventListener('pointerdown', function () { unlockAudio(); }, true);
    root.addEventListener('click', (event) => this.onClick(event));
    root.addEventListener('pointerdown', (event) => this.onPress(event));
    const self = this;
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (type) {
      root.addEventListener(type, function () { self.clearLongPress(); }, true);
    });
    return root;
  }

  onClick(event) {
    const hit = event.target.closest('[data-act]');
    if (!hit || hit.disabled) return;
    if (this.suppressClick) { this.suppressClick = false; return; }
    const act = hit.getAttribute('data-act');
    if (act && act !== 'cast' && act !== 'swap') playSfx('ui', 0.16);
    if (act.indexOf('screen:') === 0) { this.openScreen(act.slice(7)); return; }
    if (act === 'gear-tap') { this.openScreen('gear'); return; }
    if (act === 'add') { this.addUnit(hit.getAttribute('data-el')); return; }
    if (act === 'unit') { this.tapUnit(Number(hit.getAttribute('data-unit'))); return; }
    if (act === 'undo') { this.undoUnit(); return; }
    if (act === 'clear') { this.units = []; this.pushParts(); this.toast('熔盘已清空'); return; }
    if (act === 'slot-pick') {
      const slot = Number(hit.getAttribute('data-slot'));
      if (this.ui.targetSlot === slot) {
        this.ui.targetSlot = -1;
        this.toast('已取消技能槽 ' + (slot + 1) + ' 的装备目标');
      } else {
        this.ui.targetSlot = slot;
        this.toast('已选中技能槽 ' + (slot + 1) + '，按右侧「装备」装入');
      }
      this.forceRender();
      return;
    }
    if (act === 'apply') { this.applyComposition(this.ui.targetSlot, hit); return; }
    if (act === 'board') { this.openBoard(hit.getAttribute('data-board'), hit.getAttribute('data-key')); return; }
    if (act === 'menu') {
      const wm = this.store.get();
      if (wm.mode === 'battle') { this.toast('战斗中不可查阅，胜败后再看'); return; }
      this.openScreen('sheet');
      return;
    }
    if (act === 'close-board') { this.closeBoard(); return; }
    if (act === 'back') { this.back(); return; }
    if (act === 'sheet') { this.openScreen('sheet'); return; }
    if (act === 'close-sheet') { this.back(); return; }
    if (act === 'mute') { toggleMuted(); playSfx('ui', 0.2); this.forceRender(); return; }
    if (act === 'start') { this.events.emit('battle:start', {}); return; }
    if (act === 'cast') { this.onCast(); return; }
    if (act === 'guide-skip') { this.finishGuide(); return; }
    if (act === 'next') { this.events.emit('input:next', {}); return; }
    if (act === 'swap') { this.events.emit('swap:begin', {}); return; }
    if (act === 'tune') { this.events.emit('loadout:pull', {}); this.events.emit('swap:tune', { on: true }); this.ui.screen = 'forge'; this.forceRender(); return; }
    if (act === 'slot') { this.events.emit('input:slot', { index: Number(hit.getAttribute('data-index')) }); return; }
    if (act === 'tab') { this.ui.tab = hit.getAttribute('data-tab') || 'spells'; this.forceRender(); return; }
    if (act === 'travel') { this.events.emit('area:travel', { index: Number(hit.getAttribute('data-index')) }); return; }
    if (act === 'travel-go') { this.events.emit('battle:start', {}); return; }
    if (act === 'boss') { this.events.emit('chapter:boss', { chapter: Number(hit.getAttribute('data-chapter')) }); return; }
    if (act === 'rift-enter') { this.events.emit('rift:enter', {}); return; }
    if (act === 'rift-next') { this.events.emit('rift:next', {}); return; }
    if (act === 'reset-area') { this.events.emit('area:reset', {}); return; }
    if (act === 'to-camp') { this.events.emit('battle:camp', {}); return; }
    if (act === 'restart') { this.events.emit('battle:restart', {}); return; }
    if (act === 'gear-cell') { this.selectGearCell(hit.getAttribute('data-slot-id'), hit.getAttribute('data-material')); return; }
    if (act === 'gear-socket') { this.selectSocket(hit.getAttribute('data-gear')); return; }
    if (act === 'equip') {
      this.events.emit('gear:equip', { slot: hit.getAttribute('data-slot-id'), material: hit.getAttribute('data-material') });
      return;
    }
    if (act === 'unequip') { this.events.emit('gear:unequip', { slot: hit.getAttribute('data-slot-id') }); return; }
    if (act === 'repair') { this.events.emit('loadout:repair', { slot: hit.getAttribute('data-slot-id') }); return; }
    if (act === 'rune') { this.selectRune(Number(hit.getAttribute('data-index'))); return; }
    if (act === 'rune-to') { this.applyRune(hit.getAttribute('data-gear')); return; }
  }

  onPress(event) {
    const hit = event.target.closest('[data-tip], [data-slot], [data-unit], [data-rune], [data-cell], [data-drag-src]');
    if (!hit) return;
    // 元素球、装备按钮、铭文与装备格子自己处理拖拽，长按只对普通控件生效
    if (hit.hasAttribute('data-unit') || hit.hasAttribute('data-rune') || hit.hasAttribute('data-el') || hit.hasAttribute('data-cell') || hit.hasAttribute('data-drag-src')) {
      this.beginDrag(event, hit);
      return;
    }
    this.startLongPress(hit);
  }

  // ---------- 拖拽 ----------
  beginDrag(event, hit) {
    if (event.button !== undefined && event.button > 0) return;
    event.preventDefault();
    const kind = hit.hasAttribute('data-drag-src') ? hit.getAttribute('data-drag-src')
      : (hit.hasAttribute('data-unit') ? 'unit' : (hit.hasAttribute('data-rune') ? 'rune' : (hit.hasAttribute('data-cell') ? 'gear-cell' : 'src')));
    const spec = { kind: kind, x: event.clientX, y: event.clientY, x0: event.clientX, y0: event.clientY, moved: false };
    if (kind === 'unit') spec.index = Number(hit.getAttribute('data-unit'));
    else if (kind === 'rune') spec.index = Number(hit.getAttribute('data-index'));
    else if (kind === 'gear-cell') { spec.slot = hit.getAttribute('data-slot-id'); spec.material = hit.getAttribute('data-material'); }
    else if (kind !== 'apply') spec.el = hit.getAttribute('data-el');
    this.drag = spec;
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    if (kind === 'src') {
      ghost.innerHTML = '<img src="' + art(EL_ART[spec.el]) + '" alt="">';
    } else if (kind === 'apply') {
      ghost.className = 'drag-ghost chip';
      const sp = resolveSpell(this.store.get().editing.parts);
      ghost.innerHTML = '<img src="' + art(EL_ART[sp.dom]) + '" alt=""><span>' + sp.name + '</span>';
    } else if (kind === 'unit') {
      const unit = this.units[spec.index];
      ghost.innerHTML = '<img src="' + art(EL_ART[(unit && unit.main) || 'fire']) + '" alt="">';
    } else if (kind === 'gear-cell') {
      ghost.innerHTML = '<img src="' + art(spec.slot === 'staff' ? 'gearStaff' : 'gearArmor') + '" alt="">';
    } else {
      ghost.innerHTML = '<img src="' + art('socket') + '" alt="">';
    }
    document.body.appendChild(ghost);
    this.ghost = ghost;
    this.moveGhost(event.clientX, event.clientY);
    this.root.classList.add('dragging');
    this.onDragMove = (ev) => this.moveGhost(ev.clientX, ev.clientY);
    this.onDragUp = (ev) => this.endDrag(ev);
    window.addEventListener('pointermove', this.onDragMove, true);
    window.addEventListener('pointerup', this.onDragUp, true);
    window.addEventListener('pointercancel', this.onDragUp, true);
    playSfx('ui', 0.12);
  }

  moveGhost(x, y) {
    if (!this.ghost) return;
    this.ghost.style.left = x + 'px';
    this.ghost.style.top = y + 'px';
    if (this.drag) {
      this.drag.x = x;
      this.drag.y = y;
      const dx = x - this.drag.x0;
      const dy = y - this.drag.y0;
      if (!this.drag.moved && Math.sqrt(dx * dx + dy * dy) > 7) this.drag.moved = true;
    }
  }

  endDrag(event) {
    const spec = this.drag;
    if (this.onDragMove) window.removeEventListener('pointermove', this.onDragMove, true);
    if (this.onDragUp) window.removeEventListener('pointerup', this.onDragUp, true);
    if (this.onDragUp) window.removeEventListener('pointercancel', this.onDragUp, true);
    this.onDragMove = null;
    this.onDragUp = null;
    if (this.ghost && this.ghost.parentNode) this.ghost.parentNode.removeChild(this.ghost);
    this.ghost = null;
    if (this.root) this.root.classList.remove('dragging');
    this.drag = null;
    if (!spec) return;
    // 没拖动就是一次点击：元素球放进熔盘，物质球轻微脉冲，铭文选中看详情
    if (!spec.moved) {
      this.suppressClick = true;
      const self = this;
      window.setTimeout(function () { self.suppressClick = false; }, 80);
      if (spec.kind === 'src') this.addUnit(spec.el);
      else if (spec.kind === 'unit') this.tapUnit(spec.index);
      else if (spec.kind === 'rune') this.selectRune(spec.index);
      else if (spec.kind === 'gear-cell') this.selectGearCell(spec.slot, spec.material);
      else if (spec.kind === 'apply') this.applyComposition(this.ui.targetSlot, this.refs.applyBtn);
      return;
    }
    this.suppressClick = true;
    const self2 = this;
    window.setTimeout(function () { self2.suppressClick = false; }, 80);
    let target = null;
    try { target = document.elementFromPoint(event.clientX, event.clientY); } catch (error) { target = null; }
    const drop = target ? target.closest('[data-drop]') : null;
    if (!drop) {
      if (spec.kind === 'apply') this.toast('把「装备」按钮拖到下方技能槽上');
      return;
    }
    const kind = drop.getAttribute('data-drop');
    if (spec.kind === 'apply') {
      if (kind === 'slot') { this.applyComposition(Number(drop.getAttribute('data-slot')), null); return; }
      if (kind === 'gear') { this.engraveComposition(drop.getAttribute('data-gear')); return; }
      this.toast('把「装备」按钮拖到技能槽上就能装上');
      return;
    }
    if (kind === 'altar') { this.dropOnAltar(spec); return; }
    if (kind === 'unit') { this.dropOnUnit(spec, Number(drop.getAttribute('data-unit'))); return; }
    if (kind === 'slot') { this.dropOnSlot(spec, Number(drop.getAttribute('data-slot'))); return; }
    if (kind === 'gear') { this.dropOnGear(spec, drop.getAttribute('data-gear')); return; }
    if (kind === 'gear-slot') { this.dropGearCell(spec, drop.getAttribute('data-gear')); return; }
    if (kind === 'bin') { this.dropOnBin(spec, drop); return; }
  }

  dropOnAltar(spec) {
    if (spec.kind === 'src') this.addUnit(spec.el);
    else if (spec.kind === 'unit') this.spreadUnit(spec.index);
  }

  // 拖回熔盘空地：把这团物质拆回单颗元素球（元素总量不变）
  spreadUnit(index) {
    const unit = this.units[index];
    if (!unit) return;
    const parts = unit.parts;
    const total = (parts.ice || 0) + (parts.fire || 0) + (parts.bolt || 0) + (parts.body || 0);
    if (total <= 1) { this.toast('这一颗本来就没融合'); return; }
    const list = [];
    for (const id of EL_ORDER) {
      const n = parts[id] || 0;
      for (let i = 0; i < n; i += 1) list.push({ uid: this.unitSeq++, parts: { [id]: 1 }, main: id });
    }
    this.units.splice.apply(this.units, [index, 1].concat(list));
    this.ui.picked = -1;
    this.pushParts();
    this.forceRender();
    playSfx('ui', 0.3);
    this.toast('已拆回 ' + list.length + ' 颗元素球');
  }

  dropOnUnit(spec, index) {
    const target = this.units[index];
    if (!target) return;
    if (spec.kind === 'src') { this.fuseInto(index, { id: spec.el, parts: { [spec.el]: 1 } }); return; }
    if (spec.kind !== 'unit' || spec.index === index) return;
    const source = this.units[spec.index];
    if (!source) return;
    this.units[spec.index] = null;
    const merged = this.mergeParts(target.parts, source.parts);
    merged.uid = target.uid;
    this.units[index] = merged;
    this.compactUnits();
    // 被移除的那颗球可能让下标前移，按对象重新定位刚融合出来的球
    const mergedIndex = this.units.indexOf(merged);
    this.ui.picked = mergedIndex;
    this.pushParts();
    this.forceRender();
    this.burstOrb(mergedIndex);
    playSfx('enchant', 0.4);
    this.toast('融合完成');
  }

  // 元素球只参与熔盘融合；装进技能槽必须用右侧「装备」按钮，避免把半成品装进去
  dropOnSlot() {
    this.toast('元素球只在熔盘里融合，装槽请拖右侧「装备」按钮');
  }

  dropOnGear() {
    this.toast('刻铭文请拖右侧「装备」按钮到装备位');
  }

  // 把当前熔盘配方装进选中的技能槽（不动熔盘里的元素球）
  applyComposition(slot, btn) {
    const parts = this.store.get().editing.parts;
    const total = (parts.ice || 0) + (parts.fire || 0) + (parts.bolt || 0);
    if (total <= 0) {
      this.toast('熔盘还是空的，先放几颗元素球');
      this.shake(btn || this.refs.applyBtn);
      return false;
    }
    if (!(typeof slot === 'number' && slot >= 0 && slot < 4)) {
      this.toast('没有选中目标技能位置');
      this.shake(this.refs.slotRow);
      return false;
    }
    this.events.emit('loadout:place', { slot: slot, parts: parts, keepEditing: true });
    playSfx('enchant', 0.5);
    this.toast('已装备到技能槽 ' + (slot + 1));
    this.forceRender();
    return true;
  }

  // 把当前熔盘配方刻成铭文（附魔只收凝聚与散溢相等的配方）
  engraveComposition(gearSlot) {
    const parts = this.store.get().editing.parts;
    const total = (parts.ice || 0) + (parts.fire || 0) + (parts.bolt || 0);
    if (total <= 0) { this.toast('熔盘还是空的，先放几颗元素球'); return; }
    const spell = resolveSpell(parts);
    if (spell.form !== 'enchant') { this.toast('只有凝聚与散溢相等的配方才能刻成铭文'); return; }
    this.events.emit('gear:rune', { slot: gearSlot, parts: parts });
    playSfx('enchant', 0.6);
    this.toast('铭文已刻上');
  }

  dropGearCell(spec, gearSlot) {
    if (spec.kind !== 'gear-cell') { this.toast('把材料拖到对应的装备位上'); return; }
    if (spec.slot !== gearSlot) { this.toast(slotName(spec.slot) + '的材料装不到' + slotName(gearSlot)); return; }
    this.events.emit('gear:equip', { slot: gearSlot, material: spec.material });
  }

  dropOnBin(spec, drop) {
    if (spec.kind === 'unit') {
      this.units[spec.index] = null;
      this.compactUnits();
      this.pushParts();
      this.toast('已拆掉一团物质');
    } else if (spec.kind === 'gear-cell') {
      const w = this.store.get();
      const g = w.gear[spec.slot];
      if (g && g.material === spec.material) this.events.emit('gear:unequip', { slot: spec.slot });
      else this.toast('这件还没穿上，先把没穿上的卸不下来');
    }
  }

  addUnit(el) {
    if (!el) return;
    if (!this.units) this.units = [];
    const total = this.partsTotal();
    if (el !== 'body' && total >= 8) { this.toast('熔盘最多放 8 个元素'); return; }
    if (el === 'body') {
      if (this.units.some(function (u) { return u && u.parts.body; })) { this.toast('人体已经放进去了'); return; }
    }
    this.units.push({ uid: this.unitSeq++, parts: { [el]: 1 }, main: el });
    this.ui.picked = this.units.length - 1;
    this.pushParts();
    playSfx('ui', 0.3);
  }

  fuseInto(index, extra) {
    const target = this.units[index];
    if (!target) return;
    const parts = this.mergeParts(target.parts, extra.parts);
    if ((parts.ice + parts.fire + parts.bolt) > 8) { this.toast('熔盘最多放 8 个元素'); return; }
    this.units[index] = parts;
    this.pushParts();
    this.burstOrb(index);
    playSfx('enchant', 0.45);
    this.toast('融合完成');
  }

  mergeParts(a, b) {
    const parts = {};
    let main = null;
    let best = 0;
    for (const id of EL_ORDER) {
      const n = (a[id] || 0) + (b[id] || 0);
      if (n) {
        parts[id] = n;
        if (n > best) { best = n; main = id; }
      }
    }
    return { uid: this.unitSeq++, parts: parts, main: main || 'fire' };
  }

  compactUnits() {
    this.units = this.units.filter(function (u) { return !!u; });
  }

  tapUnit(index) {
    const unit = this.units[index];
    if (!unit) return;
    this.ui.picked = this.ui.picked === index ? -1 : index;
    this.burstOrb(index);
    this.forceRender();
    if (this.ui.picked === index) this.toast('选中这团物质：拖到另一颗球上融合，或拖到铁砧拆掉');
  }

  undoUnit() {
    if (!this.units.length) { this.toast('熔盘是空的'); return; }
    this.units.pop();
    this.pushParts();
  }

  partsTotal() {
    let sum = 0;
    for (const u of this.units) {
      if (!u) continue;
      sum += (u.parts.ice || 0) + (u.parts.fire || 0) + (u.parts.bolt || 0);
    }
    return sum;
  }

  sumParts() {
    const parts = { ice: 0, fire: 0, bolt: 0, body: 0 };
    for (const u of this.units) {
      if (!u) continue;
      for (const id of EL_ORDER) parts[id] += (u.parts[id] || 0);
    }
    return parts;
  }

  pushParts() {
    const parts = this.sumParts();
    this.unitsSig = this.sigOf(parts);
    // 融合会把两颗球并成一颗，元素总量可能不变；单独记一次结构变化，界面才会重画
    this.unitsRev += 1;
    this.events.emit('loadout:set', { parts: parts });
  }

  sigOf(parts) {
    return [(parts.ice || 0), (parts.fire || 0), (parts.bolt || 0), (parts.body || 0)].join(',');
  }

  burstOrb(index) {
    const field = this.refs.orbField;
    if (!field) return;
    const orb = field.querySelector('[data-unit="' + index + '"]');
    if (!orb) return;
    orb.classList.remove('pop');
    void orb.offsetWidth;
    orb.classList.add('pop');
  }

  syncUnits(w) {
    const sig = this.sigOf(w.editing.parts);
    if (!this.unitsDirty && sig === this.unitsSig && this.units.length) return;
    const parts = w.editing.parts;
    const list = [];
    for (const id of EL_ORDER) {
      const n = parts[id] || 0;
      for (let i = 0; i < n; i += 1) list.push({ uid: this.unitSeq++, parts: { [id]: 1 }, main: id });
    }
    this.units = list;
    this.unitsSig = sig;
    this.unitsDirty = false;
  }

  // ---------- 界面切换 ----------
  openScreen(screen) {
    this.ui.screen = screen;
    if (screen === 'forge') this.unitsDirty = true;
    if (screen === 'gear') this.ui.gearSel = { kind: 'socket', slot: 'staff' };
    this.forceRender();
  }

  back() {
    const w = this.store.get();
    if (w.mode === 'battle') { this.events.emit('battle:camp', {}); return; }
    if (this.ui.screen === 'sheet') { this.ui.screen = w.mode === 'loadout' ? 'forge' : 'hub'; this.forceRender(); return; }
    if (this.ui.screen === 'forge' && w.mode === 'loadout') { this.events.emit('battle:camp', {}); return; }
    this.ui.screen = 'hub';
    this.forceRender();
  }

  selectGearCell(slot, material) {
    this.ui.gearSel = { kind: 'cell', slot: slot, material: material };
    this.forceRender();
  }

  selectSocket(slot) {
    this.ui.gearSel = { kind: 'socket', slot: slot };
    this.forceRender();
  }

  selectRune(index) {
    this.ui.gearSel = { kind: 'rune', index: index };
    this.forceRender();
  }

  applyRune(gearSlot) {
    const sel = this.ui.gearSel;
    if (!sel || sel.kind !== 'rune') return;
    const w = this.store.get();
    const entry = w.loadout[sel.index];
    if (!entry || !entry.spell) { this.toast('这个槽还没有法术'); return; }
    const spell = entry.spell;
    if (spell.form !== 'enchant') { this.toast('这个配方不均衡，刻不了铭文'); return; }
    this.events.emit('gear:rune', { slot: gearSlot, parts: entry.parts });
    this.toast('铭文已刻上');
  }

  // ---------- 黑板 ----------
  openBoard(kind, key) {
    const w = this.store.get();
    const content = this.boardContent(kind, key, w);
    if (!content) return;
    this.boardKey = kind + ':' + (key || '');
    this.refs.boardTitle.textContent = content.title;
    this.refs.boardText.innerHTML = content.body;
    this.refs.board.hidden = false;
    this.refs.board.style.display = 'block';
    playSfx('ui', 0.2);
  }

  closeBoard() {
    if (!this.refs.board) return;
    this.refs.board.hidden = true;
    this.refs.board.style.display = 'none';
  }

  boardContent(kind, key, w) {
    if (kind === 'forge') {
      return {
        title: '熔盘怎么用',
        body: '把下方的元素球拖进熔盘，或者直接点一下。<br>把一颗球拖到另一颗球上，它们会融合成一团物质，颜色取决于里面最多的元素。<br>把融合好的物质拖到下方技能槽，就装成一条法术；拖到法杖或护甲上，只要凝聚和散溢相等，就会刻成铭文。<br>熔盘最多放 8 个元素，人体只能放一个，放进去就等于把这一发打在自己身上。'
      };
    }
    if (kind === 'spell') {
      const entry = (key !== undefined && key !== null && key !== '') ? w.loadout[Number(key)] : currentSlot(w);
      const sp = entry && entry.spell;
      if (!sp) return { title: '还没有法术', body: '先在熔盘里放几个元素球，融合后再拖进技能槽。' };
      const rows = [
        ['伤害', sp.damage], ['耗魔', sp.cost], ['压力', sp.pressure],
        ['范围', sp.radius !== undefined ? Math.round(sp.radius * 100) + '%' : '—'],
        ['凝聚 / 散溢', sp.cohesion + ' / ' + sp.spread]
      ];
      return {
        title: sp.name + ' · ' + sp.formName,
        body: rows.map(function (r) { return r[0] + '：' + r[1]; }).join('<br>') +
          '<br>命中规则：' + ((sp.rules || []).map(function (r) { return r.name; }).join('、') || '无干涉，基础形态') +
          '<br>标签：' + sp.tags.map(function (t) { return t.name + ' ' + Math.round((t.ratio || 0) * 100) + '%'; }).join('、')
      };
    }
    if (kind === 'gear') {
      return {
        title: '装备与铭文',
        body: '材料只决定耐久、压力容量和重量，不直接加伤害。<br>' +
          MATERIALS.map(function (m) {
            return m.name + '：耐久 ' + m.durability + ' / 容量 ' + m.capacity + ' / 重量 ' + m.weight + '，' + (m.tip || '无附加特性');
          }).join('<br>') +
          '<br>把平衡配方（凝聚等于散溢）刻到装备上会变成铭文，压力超出容量时每秒额外磨损。修复恢复一半耐久，上限永久降一成。'
      };
    }
    if (kind === 'travel') {
      return {
        title: '传送站与章节门',
        body: '传送站：只能在已经走到的普通小站之间往返，用来换地方刷材料、补齐进度，不推进剧情。<br>章节门：每座塔只有一扇，推开就打该章 BOSS，打掉才算通关这一章，并解锁下一章与裂缝。<br>简单说，传送站负责「走过去」，章节门负责「打上去」。'
      };
    }
    if (kind === 'area') {
      const area = AREAS[Number(key)] || w.area;
      return { title: area.name + ' · ' + area.subtitle, body: area.hint };
    }
    if (kind === 'chapter') {
      const c = chapterOf(Number(key));
      if (!c) return null;
      return { title: c.name, body: c.intro + '<br><br>守门者：' + c.bossLine + '<br>结束语：' + c.outro };
    }
    if (kind === 'rift') {
      const floor = w.rift ? (w.rift.floor || 1) : 1;
      return {
        title: '裂缝第 ' + floor + ' 层',
        body: '每层打掉带金环的守卫就开一条小路，可以往下走，也可以回营地补给再来。<br>' +
          '本层词缀：' + (affixesForFloor(floor).length ? affixDetail(affixesForFloor(floor)) : '无（第 3 层起出现，第 6 层起同层两个）') +
          '<br>词缀表：' + AFFIXES.map(function (a) { return a.name + '＝' + a.desc; }).join('；')
      };
    }
    if (kind === 'rule') {
      const rule = RULES[Number(key)];
      if (!rule) return null;
      const effects = [];
      if (rule.mods) {
        for (const k of Object.keys(rule.mods)) effects.push(k + ' ×' + rule.mods[k]);
      }
      if (rule.status) effects.push('附加' + rule.status.kind + ' ' + rule.status.duration + ' 秒');
      if (rule.ground) effects.push('留地面 ' + rule.ground.duration + ' 秒');
      if (rule.chain) effects.push('连锁 ' + rule.chain);
      if (rule.pierceCount) effects.push('穿透 ' + rule.pierceCount);
      return {
        title: rule.name,
        body: '触发条件：' + rule.requires.map(function (t) { return TAG_NAMES[t] || t; }).join(' + ') +
          '<br>效果：' + (effects.join('、') || '改变命中形态') + '<br>三种标签同时达到主体时，还会额外拿到一条没命中的规则。'
      };
    }
    if (kind === 'enemy') {
      const map = {
        melee: ['鳞甲近战 · 六边形', '贴上来碰撞，血量 44、单次伤害 8。移动慢，拉开距离最稳。'],
        ranged: ['漂浮远程 · 圆球', '保持距离并发射暖色弹幕，血量 30、弹幕伤害 6。用走位或凝滞拖开弹幕。'],
        elite: ['精英与词缀', '随无尽裂缝出现，每层带不同词缀。']
      };
      const item = map[key] || map.melee;
      return { title: item[0], body: item[1] };
    }
    return null;
  }

  // ---------- 挂载与触摸 ----------
  mount(parent) {
    this.touch = document.createElement('div');
    this.touch.className = 'touch-layer';
    this.stickEl = document.createElement('div');
    this.stickEl.className = 'stick';
    this.stickEl.innerHTML = '<b></b>';
    this.touch.appendChild(this.stickEl);
    parent.appendChild(this.touch);
    super.mount(parent);
    this.bindTouch();
    this.disposers.push(this.store.subscribe(() => this.render()));
    return this;
  }

  destroy() {
    if (this.fxRaf) window.cancelAnimationFrame(this.fxRaf);
    this.fxRaf = 0;
    if (this.ghost && this.ghost.parentNode) this.ghost.parentNode.removeChild(this.ghost);
    super.destroy();
  }

  toWorld(px, py, world) {
    const cam = world.camera || { x: 0, y: 0 };
    const unit = world.unitPx || 272;
    return { x: (px + cam.x) / unit, y: (py + cam.y) / unit };
  }

  bindTouch() {
    const el = this.touch;
    const onDown = (ev) => {
      const w = this.store.get();
      if (w.mode !== 'battle' || w.phase !== 'fighting') return;
      const rect = el.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      const py = ev.clientY - rect.top;
      if (w.drag.active) {
        this.swapping = true;
        this.events.emit('swap:pick', this.toWorld(px, py, w));
        return;
      }
      this.stick = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY };
      this.stickEl.style.display = 'block';
      this.stickEl.style.left = (ev.clientX - rect.left - 48) + 'px';
      this.stickEl.style.top = (ev.clientY - rect.top - 48) + 'px';
      if (el.setPointerCapture) {
        try { el.setPointerCapture(ev.pointerId); } catch (error) { /* 合成事件没有有效 pointerId */ }
      }
    };
    const onMove = (ev) => {
      const w = this.store.get();
      const rect = el.getBoundingClientRect();
      if (this.swapping && w.drag.active) {
        this.events.emit('swap:move', this.toWorld(ev.clientX - rect.left, ev.clientY - rect.top, w));
        return;
      }
      if (!this.stick) return;
      const dx = ev.clientX - this.stick.x0;
      const dy = ev.clientY - this.stick.y0;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const max = 48;
      const k = Math.min(1, len / max);
      const nx = (dx / len) * k;
      const ny = (dy / len) * k;
      this.events.emit('input:move', { x: nx, y: ny });
      const knob = this.stickEl.firstChild;
      if (knob) knob.style.transform = 'translate(' + (nx * 26) + 'px,' + (ny * 26) + 'px)';
    };
    const onUp = () => {
      if (this.swapping) {
        this.swapping = false;
        this.events.emit('swap:end', {});
      }
      if (this.stick) {
        this.stick = null;
        this.stickEl.style.display = 'none';
        const knob = this.stickEl.firstChild;
        if (knob) knob.style.transform = '';
        this.events.emit('input:move', { x: 0, y: 0 });
      }
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('pointerleave', onUp);
    this.disposers.push(function () {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('pointerleave', onUp);
    });
  }

  // ---------- 长按气泡与提示 ----------
  startLongPress(el) {
    this.clearLongPress();
    const rect = el.getBoundingClientRect();
    const tip = el.getAttribute('data-tip');
    const slot = el.getAttribute('data-slot');
    const self = this;
    this.longTimer = setTimeout(function () {
      self.longTimer = 0;
      const w = self.store.get();
      if (slot !== null && w.mode !== 'battle') {
        self.suppressClick = true;
        self.openBoard('spell', String(slot));
        return;
      }
      if (tip) self.showBubble(rect, tip);
    }, 420);
  }

  clearLongPress() {
    if (this.longTimer) { clearTimeout(this.longTimer); this.longTimer = 0; }
    this.hideBubble();
  }

  showBubble(rect, text) {
    const b = this.refs.bubble;
    if (!b) return;
    b.textContent = text;
    b.hidden = false;
    b.style.display = 'block';
    const width = 200;
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(8, Math.min(window.innerWidth - width - 8, left));
    let top = rect.top - 46;
    if (top < 8) top = rect.bottom + 8;
    b.style.left = left + 'px';
    b.style.top = top + 'px';
  }

  hideBubble() {
    const b = this.refs && this.refs.bubble;
    if (!b || b.hidden) return;
    b.hidden = true;
    b.style.display = 'none';
  }

  toast(text) {
    const t = this.refs.toast;
    if (!t) return;
    t.textContent = text;
    t.hidden = false;
    t.style.display = 'block';
    if (this.toastTimer) clearTimeout(this.toastTimer);
    const self = this;
    this.toastTimer = setTimeout(function () {
      self.toastTimer = 0;
      if (t) { t.hidden = true; t.style.display = 'none'; }
    }, 1800);
  }

  shake(el) {
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    setTimeout(function () { if (el) el.classList.remove('shake'); }, 220);
  }

  onCast() {
    const w = this.store.get();
    this.castPending = true;
    this.castCheckAt = Date.now() + 340;
    this.castCountAtClick = w.castCount;
    this.events.emit('input:cast', {});
  }

  tickCastCheck(w) {
    if (!this.castPending) return;
    if (Date.now() < this.castCheckAt) return;
    this.castPending = false;
    if (w.castCount !== this.castCountAtClick || w.player.casting) return;
    const slot = currentSlot(w);
    const cost = slot && slot.spell ? slot.spell.cost : 0;
    const btn = this.refs.ops ? this.refs.ops.querySelector('.o-cast') : null;
    this.shake(btn);
    this.toast(cost > w.player.mana ? '魔力不足，还差 ' + Math.ceil(cost - w.player.mana) : '这一下没能施放');
  }

  tickGuide(w) {
    if (w.phase === 'cleared' || w.phase === 'dead') {
      this.guide.active = false;
      if (this.refs.guide) this.refs.guide.style.display = 'none';
      return;
    }
    if (!this.guide.seen && !this.guide.active && w.mode === 'battle') {
      this.guide.active = true;
      this.guide.step = 0;
      this.guide.stepAt = Date.now();
    }
    if (!this.guide.active) return;
    let advanced = false;
    for (let i = 0; i < GUIDE_STEPS.length; i += 1) {
      if (!this.guide.done[i] && GUIDE_STEPS[i].need(w)) { this.guide.done[i] = true; advanced = true; }
    }
    let lastDone = -1;
    for (let i = 0; i < GUIDE_STEPS.length; i += 1) { if (this.guide.done[i]) lastDone = i; }
    for (let i = 0; i <= lastDone; i += 1) {
      if (!this.guide.done[i]) { this.guide.done[i] = true; advanced = true; }
    }
    if (advanced) this.guide.stepAt = Date.now();
    let next = -1;
    for (let i = 0; i < GUIDE_STEPS.length; i += 1) { if (!this.guide.done[i]) { next = i; break; } }
    if (next < 0) { this.finishGuide(); return; }
    this.guide.step = next;
    if (Date.now() - this.guide.stepAt > 15000) {
      this.guide.done[next] = true;
      this.guide.stepAt = Date.now();
      return this.tickGuide(w);
    }
    const el = this.refs.guide;
    if (!el) return;
    if (w.mode !== 'battle' || (w.drag && w.drag.tuning)) { el.style.display = 'none'; return; }
    el.style.display = 'flex';
    if (this.refs.guideText) this.refs.guideText.textContent = GUIDE_STEPS[next].text;
    if (this.refs.guideStep) this.refs.guideStep.textContent = (next + 1) + ' / ' + GUIDE_STEPS.length;
  }

  finishGuide() {
    this.guide.active = false;
    this.guide.seen = true;
    try { window.localStorage.setItem(GUIDE_KEY, '1'); } catch (error) { /* 存储不可用时本局跳过 */ }
    const el = this.refs && this.refs.guide;
    if (el) el.style.display = 'none';
  }

  forceRender() {
    this.key = '';
    this.render();
  }

  // ---------- 主渲染 ----------
  render() {
    if (!this.el) return;
    const w = this.store.get();
    const refs = this.refs;
    const inBattle = w.mode === 'battle';
    const live = inBattle && w.phase !== 'cleared' && w.phase !== 'dead';

    if (inBattle) {
      const tuning = !!(w.drag && w.drag.active && w.drag.tuning);
      this.ui.screen = tuning ? 'forge' : 'battle';
    }
    else if (w.mode === 'loadout' && this.prevMode !== 'loadout') { this.ui.screen = 'forge'; this.unitsDirty = true; }
    else if (w.mode === 'camp' && this.prevMode === 'battle') this.ui.screen = 'hub';
    else if (w.mode === 'camp' && this.ui.screen === 'battle') this.ui.screen = 'hub';
    this.prevMode = w.mode;
    // BGM 随场景切换（引擎内部防抖，同场景不重复启动）
    setBgmScene(inBattle ? 'battle' : 'camp');

    // HUD 每帧刷新，其它界面按签名重建
    refs.hpFill.style.width = Math.max(0, (w.player.hp / w.player.maxHp) * 100) + '%';
    refs.manaFill.style.width = Math.max(0, (w.player.mana / w.player.maxMana) * 100) + '%';
    refs.focusFill.style.width = Math.max(0, (w.player.focus / w.player.maxFocus) * 100) + '%';
    if (refs.swapPct) refs.swapPct.textContent = Math.round((w.player.focus / w.player.maxFocus) * 100) + '%';
    if (refs.castPct) {
      const ratio = w.player.casting && w.player.castTotal > 0 ? 1 - w.player.castTimer / w.player.castTotal : 0;
      refs.castPct.textContent = w.player.casting && ratio > 0 ? Math.round(ratio * 100) + '%' : '';
      if (refs.castRing) refs.castRing.style.strokeDashoffset = String(251.3 * (1 - ratio));
    }
    if (refs.swapBtn) {
      const ready = w.swapCd <= 0;
      refs.swapBtn.setAttribute('data-drag', w.drag.active ? '1' : '0');
      refs.swapBtn.setAttribute('data-cd', ready ? '0' : '1');
      const label = refs.swapBtn.querySelector('.o-label');
      if (label) label.textContent = w.drag.active ? w.drag.timer.toFixed(1) : '凝滞';
    }
    if (refs.bossBar) {
      const boss = inBattle ? w.enemies.filter(function (e) { return e.bossKind; })[0] : null;
      refs.bossBar.hidden = !boss;
      if (boss) {
        if (refs.bossName) refs.bossName.textContent = boss.name || 'BOSS';
        if (refs.bossFill) refs.bossFill.style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + '%';
      }
    }

    // 引导条只属于战斗画面
    this.tickCastCheck(w);
    this.tickGuide(w);

    const partsSig = JSON.stringify(w.editing.parts);
    const loadSig = w.loadout.map(function (r, i) {
      return i + ':' + (r && r.spell ? r.spell.name + ':' + r.spell.damage : '-');
    }).join('|');
    const gearSig = ['staff', 'armor'].map(function (id) {
      const g = w.gear[id];
      if (!g) return 'x';
      return g.material + ':' + Math.ceil(g.durability) + ':' + (g.enchant ? g.enchant.name + g.enchant.strength : '0');
    }).join('/');
    const matSig = MATERIALS.map(function (m) { return (w.materials[m.id] || 0); }).join(',');
    const sel = this.ui.gearSel || {};
    const key = [
      w.mode, this.ui.screen, w.slot, w.phase, w.slot, partsSig, this.unitsRev, loadSig, gearSig, matSig,
      w.areaIndex, w.unlocked.length, w.chaptersDone.length, this.ui.tab,
      sel.kind, sel.slot, sel.material, sel.index, this.ui.targetSlot,
      (w.rift && w.rift.inRift) ? 1 : 0, w.rift ? w.rift.floor : 0, w.rift ? w.rift.best : 0,
      w.logs.length, w.enemies.length, refs.board && !refs.board.hidden ? 1 : 0
    ].join('|');

    const show = { hub: false, travel: false, chapters: false, rift: false, forge: false, gear: false, sheet: false };
    if (inBattle) show.forge = !!(w.drag && w.drag.active && w.drag.tuning);
    else {
      if (this.ui.screen === 'battle') this.ui.screen = w.mode === 'loadout' ? 'forge' : 'hub';
      if (!show.hasOwnProperty(this.ui.screen)) this.ui.screen = 'hub';
      show[this.ui.screen] = true;
    }
    if (refs.hub) refs.hub.style.display = show.hub ? 'block' : 'none';
    if (refs.travel) refs.travel.style.display = show.travel ? 'block' : 'none';
    if (refs.chapters) refs.chapters.style.display = show.chapters ? 'block' : 'none';
    if (refs.riftScene) refs.riftScene.style.display = show.rift ? 'block' : 'none';
    if (refs.forge) refs.forge.style.display = show.forge ? 'block' : 'none';
    if (refs.gearScreen) refs.gearScreen.style.display = show.gear ? 'block' : 'none';
    if (refs.sheet) refs.sheet.style.display = show.sheet ? 'block' : 'none';
    refs.forge.classList.toggle('tuning', !!(inBattle && w.drag && w.drag.active && w.drag.tuning));

    // 战斗侧显隐
    refs.topBand.style.display = live ? 'block' : 'none';
    if (refs.hud) refs.hud.style.display = live ? 'block' : 'none';
    refs.slotBar.style.display = live ? 'flex' : 'none';
    refs.ops.style.display = live ? 'flex' : 'none';
    if (refs.stationBar) refs.stationBar.hidden = !(inBattle && w.stationNear && w.phase === 'fighting');
    if (refs.riftExit) refs.riftExit.hidden = !(inBattle && w.rift && w.rift.inRift && w.rift.guardKilled && w.phase === 'fighting');
    if (refs.tuneBtn) refs.tuneBtn.hidden = !(inBattle && w.drag && w.drag.active);
    if (refs.enemyCount) refs.enemyCount.textContent = live ? String(w.enemies.length) : '';
    if (refs.riftTag) {
      refs.riftTag.hidden = !(inBattle && w.rift && w.rift.inRift);
      const rf = w.rift ? w.rift.floor : 1;
      refs.riftTag.textContent = '第 ' + rf + ' 层 · ' + (affixLabel(affixesForFloor(rf)) || '无词缀');
    }

    if (key === this.key) {
      this.tickBoard(w);
      return;
    }
    this.key = key;

    if (show.hub) this.renderHub(w);
    if (show.travel) this.renderTravel(w);
    if (show.chapters) this.renderChapters(w);
    if (show.rift) this.renderRift(w);
    if (show.forge) this.renderForge(w);
    if (show.gear) this.renderGearScreen(w);
    if (show.sheet) this.renderSheet(w);
    if (live) this.renderBattle(w);

    const lines = (w.phase === 'cleared' || w.phase === 'dead') ? [] : w.logs.slice(-1);
    refs.log.innerHTML = lines.map(function (text) { return '<div class="log-line">' + text + '</div>'; }).join('');

    this.renderOverlay(w);
    this.tickFx(show.forge);
  }

  tickBoard(w) {
    // 黑板开着时，法术详情跟着当前槽变化
    if (!this.refs.board || this.refs.board.hidden) return;
    if (this.boardKey && this.boardKey.indexOf('spell') === 0) {
      const content = this.boardContent('spell', this.boardKey.split(':')[1], w);
      if (content) this.refs.boardText.innerHTML = content.body;
    }
  }

  renderHub(w) {
    const refs = this.refs;
    refs.hubBg.style.backgroundImage = 'url(' + art('bgHub') + ')';
    refs.goName.textContent = w.area.name;
    refs.riftSub.textContent = riftUnlocked(w) ? ('最高 ' + (w.rift.best || 0) + ' 层') : '未开启';
    refs.muteGlyph.textContent = isMuted() ? '\u00d7' : '\u266a';
    refs.campSub.innerHTML = '<img class="sub-ico" src="' + art('socket') + '" alt=""><b>' + w.unlocked.length + ' / ' + AREAS.length + '</b>';
    refs.hubMat.innerHTML = MATERIALS.map(function (m) {
      const n = w.materials[m.id] || 0;
      return '<b class="mat-chip"' + (n > 0 ? '' : ' data-empty="1"') + '><img src="' + art(GEM_ART[m.id]) + '" alt=""><i>' + n + '</i></b>';
    }).join('');
    const riftBtn = refs.hubGrid.querySelector('[data-test="camp-rift"]');
    if (riftBtn) {
      const open = riftUnlocked(w);
      riftBtn.disabled = !open;
      riftBtn.classList.toggle('locked', !open);
    }
  }

  renderTravel(w) {
    const refs = this.refs;
    refs.travelBg.style.backgroundImage = 'url(' + art('bgHub') + ')';
    const list = [];
    for (let i = 0; i < AREAS.length; i += 1) {
      const area = AREAS[i];
      const open = !area.boss && w.unlocked.indexOf(i) >= 0;
      const on = i === w.areaIndex;
      list.push('<button class="st-card' + (open ? '' : ' locked') + (on ? ' on' : '') + (area.boss ? ' boss' : '') + '"' +
        (open ? ' data-act="travel" data-index="' + i + '"' : ' disabled') +
        ' data-test="travel-' + i + '" type="button">' +
        '<img class="st-medal" src="' + art(MEDAL[area.chapter] || 'medal1') + '" alt="">' +
        '<b>' + area.name + '</b>' +
        '<span class="st-sub">' + (area.boss ? '章节门 · BOSS' : area.subtitle) + '</span>' +
        '<i class="st-flag">' + (on ? '\u25cf' : (open ? '\u25cb' : '\u2715')) + '</i>' +
        '</button>');
    }
    refs.travelList.innerHTML = list.join('');
    const area = w.area;
    refs.travelGo.innerHTML = '<button class="go-btn small" data-act="travel-go" data-test="travel-go" type="button">' +
      '<span class="go-ring"><img src="' + art(MEDAL[area.chapter] || 'medal1') + '" alt=""></span>' +
      '<span class="go-text"><b>' + area.name + '</b><em>启程</em></span></button>';
  }

  renderChapters(w) {
    const refs = this.refs;
    refs.chapterBg.style.backgroundImage = 'url(' + art('bgHub') + ')';
    const list = [];
    for (const c of CHAPTERS) {
      const done = (w.chaptersDone || []).indexOf(c.id) >= 0;
      const can = c.id === 1 || (w.chaptersDone || []).indexOf(c.id - 1) >= 0;
      const short = c.name.split('\u00b7').pop().trim();
      list.push('<div class="door-card' + (can ? '' : ' locked') + (done ? ' done' : '') + '">' +
        '<button class="door-main"' + (can ? ' data-act="boss" data-chapter="' + c.id + '"' : ' disabled') +
        ' data-test="boss-' + c.id + '" type="button">' +
        '<img class="door-medal" src="' + art(MEDAL[c.id]) + '" alt="">' +
        '<b>' + short + '</b>' +
        '<span class="door-sub">' + (done ? '已通关 · 可再战' : (can ? '推开挑战' : '先打通上一章')) + '</span>' +
        '</button>' +
        '<button class="door-info" data-act="board" data-board="chapter" data-key="' + c.id + '" data-test="chapter-info-' + c.id + '" type="button">i</button>' +
        '</div>');
    }
    refs.chapterList.innerHTML = list.join('');
  }

  renderRift(w) {
    const refs = this.refs;
    refs.riftBg.style.backgroundImage = 'url(' + art('bgHub') + ')';
    const open = riftUnlocked(w);
    const floor = w.rift ? (w.rift.floor || 1) : 1;
    const best = w.rift ? (w.rift.best || 0) : 0;
    refs.riftBody.innerHTML =
      '<div class="rift-card">' +
      '<img class="rift-medal" src="' + art('medalRift') + '" alt="">' +
      '<div class="rift-num"><b>' + floor + '</b><span>当前层</span></div>' +
      '<div class="rift-num"><b>' + best + '</b><span>最高层</span></div>' +
      '<button class="rift-enter' + (open ? '' : ' locked') + '"' + (open ? ' data-act="rift-enter" data-test="rift-enter"' : ' disabled') + ' type="button">' +
      (open ? '往下走' : '先打通一章塔心') + '</button>' +
      '<button class="rift-info" data-act="board" data-board="rift" type="button">i</button>' +
      '</div>';
  }

  orbPos(count, index) {
    if (count <= 1) return { x: 50, y: 50 };
    const angle = (-100 + (200 / (count - 1)) * index) * Math.PI / 180;
    const rx = count > 4 ? 26 : 22;
    const ry = count > 4 ? 20 : 17;
    return { x: 50 + Math.cos(angle) * rx, y: 50 + Math.sin(angle) * ry };
  }

  renderForge(w) {
    const refs = this.refs;
    refs.forgeBg.style.backgroundImage = 'url(' + art('bgForge') + ')';
    this.syncUnits(w);
    const parts = w.editing.parts;
    const total = parts.ice + parts.fire + parts.bolt;
    const spell = total > 0 ? resolveSpell(parts) : null;
    this.fxSpell = spell;

    if (refs.orbField) {
      const list = [];
      const count = this.units.length;
      for (let i = 0; i < count; i += 1) {
        const unit = this.units[i];
        if (!unit) continue;
        const pos = this.orbPos(count, i);
        list.push('<div class="orb' + (this.ui.picked === i ? ' picked' : '') + '" data-unit="' + i + '" data-drop="unit" data-act="unit" ' +
          'style="left:' + pos.x.toFixed(2) + '%;top:' + pos.y.toFixed(2) + '%;animation-delay:' + (-(i % 5) * 0.54).toFixed(2) + 's" ' +
          'data-tip="拖到另一颗球上融合，拖到技能槽装机，拖到铁砧拆掉">' +
          '<div class="orb-body"><img src="' + art(EL_ART[unit.main] || 'orbFire') + '" alt="">' +
          '<i class="orb-pips">' + pips(unit.parts) + '</i></div></div>');
      }
      refs.orbField.innerHTML = list.join('');
      if (refs.altarEmpty) refs.altarEmpty.style.display = count ? 'none' : 'block';
    }
    if (refs.altarPick) {
      const pickedUnit = (this.ui.picked >= 0 && this.units[this.ui.picked]) ? this.units[this.ui.picked] : null;
      const comp = EL_ORDER.filter(function (id) { return (parts[id] || 0) > 0; })
        .map(function (id) { return EL_NAME[id] + (parts[id] > 1 ? parts[id] : ''); }).join(' · ');
      refs.altarPick.textContent = pickedUnit
        ? ('已选 ' + unitText(pickedUnit.parts) + '：拖到另一颗球融合')
        : (total > 0 ? ('熔盘 ' + comp + ' · 共 ' + total + ' 颗') : '熔盘为空');
    }

    if (refs.pcName) {
      refs.pcName.textContent = spell ? spell.name : '空配方';
      refs.pcName.style.color = spell ? (ELEMENTS[spell.dom] ? ELEMENTS[spell.dom].color : '#cfe0ff') : '#7e92b8';
    }
    if (refs.pcIco) refs.pcIco.src = art(EL_ART[spell ? spell.dom : 'fire']);
    if (refs.pcForm) {
      refs.pcForm.textContent = spell ? (spell.formName + (spell.resonance ? ' · 三相共振' : '')) : '把元素拖到一起';
    }
    if (refs.pcMeters) {
      if (!spell) {
        refs.pcMeters.innerHTML = '<div class="pm empty">还没有可预览的法术</div>';
      } else {
        const color = ELEMENTS[spell.dom] ? ELEMENTS[spell.dom].color : '#8EE6FF';
        const rows = [
          ['伤害', Math.round(spell.damage), 60],
          ['耗魔', Math.round(spell.cost), 30],
          ['压力', Math.round(spell.pressure), 20],
          ['范围', spell.radius !== undefined ? Math.round(spell.radius * 100) : 0, 30]
        ];
        refs.pcMeters.innerHTML = rows.map(function (r) {
          return '<div class="pm"><span class="pm-k">' + r[0] + '</span><i class="pm-bar"><b style="width:' +
            meter(r[1], r[2]) + '%;background:' + color + '"></b></i><em>' + r[1] + '</em></div>';
        }).join('');
      }
    }
    if (refs.pcChips) {
      refs.pcChips.innerHTML = pips(parts) + (spell ? tagChips(spell) + ruleChips(spell) : '');
    }

    if (refs.spring) {
      refs.spring.innerHTML = EL_ORDER.map(function (id) {
        return '<button class="src-orb" data-el="' + id + '" data-act="add" data-test="add-' + id + '" data-tip="' + TIPS.element + '" type="button">' +
          '<img src="' + art(EL_ART[id]) + '" alt=""><span>' + EL_NAME[id] + '</span></button>';
      }).join('');
    }

    if (refs.slotRow) {
      const target = this.ui.targetSlot;
      let html = '';
      for (let i = 0; i < 4; i += 1) {
        const entry = w.loadout[i];
        const sp = entry && entry.spell;
        html += '<button class="socket slot' + (i === w.slot ? ' on' : '') + (i === target ? ' target' : '') + '" data-drop="slot" data-slot="' + i + '" data-act="slot-pick" data-test="slot-' + i + '" data-tip="' + TIPS.slotPick + '" type="button">' +
          '<img class="sk-plate" src="' + art('socket') + '" alt="">' +
          (sp ? '<img class="sk-ico" src="' + art(EL_ART[sp.dom]) + '" alt="">' : '<span class="sk-plus">+</span>') +
          '<span class="sk-name">' + (sp ? sp.name : '空') + '</span>' +
          '<i class="sk-idx">' + (i + 1) + '</i>' +
          (i === target ? '<i class="sk-flag">目标</i>' : '') +
          '</button>';
      }
      refs.slotRow.innerHTML = html;
    }

    if (refs.gearRow) {
      let html = '';
      for (const slot of SLOTS) {
        const g = w.gear[slot.id];
        const over = g ? gearOverload(g) : 0;
        html += '<button class="socket gear' + (g ? '' : ' dead') + (over > 0 ? ' warn' : '') + '" data-drop="gear" data-gear="' + slot.id + '" data-act="gear-tap" data-test="to-' + slot.id + '" data-tip="拖一团平衡物质到这里刻铭文，点一下去装备台" type="button">' +
          '<img class="sk-plate" src="' + art('socket') + '" alt="">' +
          '<img class="sk-ico" src="' + art(slot.id === 'staff' ? 'gearStaff' : 'gearArmor') + '" alt="">' +
          (g ? '<img class="sk-gem" src="' + art(GEM_ART[g.material]) + '" alt="">' : '') +
          '<span class="sk-name">' + (g ? (g.enchant ? g.enchant.name : materialOf(g.material).name) : '已损毁') + '</span>' +
          '</button>';
      }
      refs.gearRow.innerHTML = html;
    }

    if (refs.targetLabel) {
      const target = this.ui.targetSlot;
      refs.targetLabel.textContent = target >= 0 ? ('目标 · 槽 ' + (target + 1)) : '未选目标';
      refs.targetLabel.classList.toggle('on', target >= 0);
    }
    if (refs.applyBtn) {
      const ready = total > 0;
      refs.applyBtn.classList.toggle('off', !ready);
      refs.applyBtn.classList.toggle('armed', this.ui.targetSlot >= 0);
      if (refs.applyLabel) refs.applyLabel.textContent = ready ? ('装备' + (spell ? '「' + spell.name + '」' : '')) : '还没有法术';
      if (refs.applySub) refs.applySub.textContent = this.ui.targetSlot >= 0 ? ('装入技能槽 ' + (this.ui.targetSlot + 1)) : '先选下方技能槽';
    }
    if (refs.fxTag) {
      let tag = '木桩靶场';
      if (spell) {
        if (spell.form === 'self') tag = '自身 · 状态预览';
        else if (spell.form === 'enchant') tag = '武器 · 附魔预览';
        else if (spell.form === 'summon') tag = '召唤物 · 打木桩';
        else tag = (spell.noBlast ? '直射木桩' : '弹道打木桩') + ' · 预计 ' + spell.damage + ' 伤害';
      }
      refs.fxTag.textContent = tag;
    }
  }

  renderBattle(w) {
    const refs = this.refs;
    let row = '';
    for (let i = 0; i < 4; i += 1) {
      const entry = w.loadout[i];
      const sp = entry && entry.spell;
      row += '<button class="socket mini-slot' + (i === w.slot ? ' on' : '') + '" data-act="slot" data-index="' + i + '" data-test="use-' + i + '" data-tip="' + TIPS.slot + '" type="button">' +
        '<img class="sk-plate" src="' + art('socket') + '" alt="">' +
        (sp ? '<img class="sk-ico" src="' + art(EL_ART[sp.dom]) + '" alt="">' : '<span class="sk-plus">+</span>') +
        '<i class="sk-idx">' + (i + 1) + '</i></button>';
    }
    refs.slotRowBattle.innerHTML = row;
  }

  renderGearScreen(w) {
    const refs = this.refs;
    refs.gearBg.style.backgroundImage = 'url(' + art('bgGear') + ')';
    for (const slot of SLOTS) {
      const holder = slot.id === 'staff' ? refs.socketStaff : refs.socketArmor;
      if (!holder) continue;
      const g = w.gear[slot.id];
      holder.innerHTML = '<img class="sk-plate" src="' + art('socket') + '" alt="">' +
        (g ? '<img class="sk-ico" src="' + art(slot.id === 'staff' ? 'gearStaff' : 'gearArmor') + '" alt="">' +
          '<img class="sk-gem" src="' + art(GEM_ART[g.material]) + '" alt="">' +
          '<span class="sk-name">' + materialOf(g.material).name + '</span>' : '<span class="sk-plus">+</span>') +
        '<i class="socket-tag">' + slot.name + '</i>';
    }

    const staffCells = [];
    const armorCells = [];
    for (const slot of SLOTS) {
      const bucket = slot.id === 'staff' ? staffCells : armorCells;
      for (const m of MATERIALS) {
        const g = w.gear[slot.id];
        const equipped = !!(g && g.material === m.id);
        const count = w.materials[m.id] || 0;
        bucket.push('<button class="cell' + (equipped ? ' equipped' : '') + (count > 0 ? '' : ' empty') + '" data-act="gear-cell" data-cell="1" data-slot-id="' + slot.id + '" data-material="' + m.id + '" data-test="cell-' + slot.id + '-' + m.id + '" data-tip="' + m.name + '：' + (m.tip || '无附加特性') + '" type="button">' +
          '<img class="cell-gear" src="' + art(slot.id === 'staff' ? 'gearStaff' : 'gearArmor') + '" alt="">' +
          '<img class="cell-gem" src="' + art(GEM_ART[m.id]) + '" alt="">' +
          '<i class="cell-n">' + count + '</i>' +
          (equipped ? '<i class="cell-on">\u25cf</i>' : '') +
          '</button>');
      }
    }
    if (refs.gearGrid) refs.gearGrid.innerHTML = staffCells.join('');
    if (refs.gearGridArmor) refs.gearGridArmor.innerHTML = armorCells.join('');

    if (refs.runeShelf) {
      let html = '<span class="shelf-label">铭文</span>';
      for (let i = 0; i < 4; i += 1) {
        const entry = w.loadout[i];
        const sp = entry && entry.spell;
        const ok = sp && sp.form === 'enchant';
        html += '<button class="rune-chip' + (ok ? '' : ' dim') + '" data-act="rune" data-index="' + i + '" data-test="rune-' + i + '" type="button">' +
          '<img src="' + art(EL_ART[sp ? sp.dom : 'ice']) + '" alt=""><b>' + (sp ? sp.name : '空') + '</b></button>';
      }
      refs.runeShelf.innerHTML = html;
    }

    if (refs.gcard) refs.gcard.innerHTML = this.gearDetailHtml(w);
  }

  gearDetailHtml(w) {
    const sel = this.ui.gearSel || { kind: 'socket', slot: 'staff' };
    if (sel.kind === 'cell') {
      const m = materialOf(sel.material);
      const count = w.materials[sel.material] || 0;
      const equipped = w.gear[sel.slot] && w.gear[sel.slot].material === sel.material;
      return '<img class="gcard-bg" src="' + art('card') + '" alt="">' +
        '<div class="gc-head"><img class="gc-ico" src="' + art(sel.slot === 'staff' ? 'gearStaff' : 'gearArmor') + '" alt="">' +
        '<div><b>' + slotName(sel.slot) + ' · ' + m.name + '</b><span>库存 ' + count + '</span></div></div>' +
        '<div class="gc-rows">' +
        '<div class="gc-row"><span>耐久</span><b>' + m.durability + '</b></div>' +
        '<div class="gc-row"><span>容量</span><b>' + m.capacity + '</b></div>' +
        '<div class="gc-row"><span>重量</span><b>' + m.weight + '</b></div>' +
        '</div>' +
        '<div class="gc-perk">' + (m.tip || '无附加特性') + '</div>' +
        '<div class="gc-acts">' +
        (equipped ? '<span class="gc-badge">已装备</span>' : '<button class="gc-btn" data-act="equip" data-slot-id="' + sel.slot + '" data-material="' + sel.material + '"' + (count > 0 ? '' : ' disabled') + ' type="button">装上</button>') +
        '<button class="gc-btn ghost" data-act="board" data-board="gear" type="button">材料说明</button>' +
        '</div>';
    }
    if (sel.kind === 'rune') {
      const entry = w.loadout[sel.index];
      const sp = entry && entry.spell;
      if (!sp) return '<img class="gcard-bg" src="' + art('card') + '" alt=""><div class="gc-perk">这个槽还没有法术</div>';
      return '<img class="gcard-bg" src="' + art('card') + '" alt="">' +
        '<div class="gc-head"><img class="gc-ico" src="' + art(EL_ART[sp.dom]) + '" alt="">' +
        '<div><b>' + sp.name + '</b><span>' + sp.formName + ' · 压力 ' + sp.pressure + '</span></div></div>' +
        '<div class="gc-rows">' +
        '<div class="gc-row"><span>凝聚</span><b>' + sp.cohesion + '</b></div>' +
        '<div class="gc-row"><span>散溢</span><b>' + sp.spread + '</b></div>' +
        '</div>' +
        '<div class="gc-perk">' + (sp.form === 'enchant' ? '凝聚与散溢相等，可以刻成铭文' : '不均衡，刻不上装备') + '</div>' +
        '<div class="gc-acts">' +
        '<button class="gc-btn" data-act="rune-to" data-gear="staff"' + (sp.form === 'enchant' ? '' : ' disabled') + ' type="button">刻到法杖</button>' +
        '<button class="gc-btn" data-act="rune-to" data-gear="armor"' + (sp.form === 'enchant' ? '' : ' disabled') + ' type="button">刻到护甲</button>' +
        '</div>';
    }
    const slotId = sel.slot || 'staff';
    const g = w.gear[slotId];
    if (!g) {
      return '<img class="gcard-bg" src="' + art('card') + '" alt="">' +
        '<div class="gc-head"><img class="gc-ico" src="' + art(slotId === 'staff' ? 'gearStaff' : 'gearArmor') + '" alt="">' +
        '<div><b>' + slotName(slotId) + '</b><span>空位</span></div></div>' +
        '<div class="gc-perk">从下面的格子里拖一块材料过来装上</div>';
    }
    const m = materialOf(g.material);
    const over = gearOverload(g);
    const dur = Math.max(0, Math.min(100, Math.round((g.durability / g.maxDurability) * 100)));
    return '<img class="gcard-bg" src="' + art('card') + '" alt="">' +
      '<div class="gc-head"><img class="gc-ico" src="' + art(slotId === 'staff' ? 'gearStaff' : 'gearArmor') + '" alt="">' +
      '<div><b>' + slotName(slotId) + ' · ' + m.name + '</b><span>' + (g.enchant ? enchantText(g) : '无附魔') + '</span></div></div>' +
      '<div class="gc-dur"><span>耐久</span><i><b style="width:' + dur + '%"></b></i><em>' + Math.ceil(g.durability) + '/' + g.maxDurability + '</em></div>' +
      '<div class="gc-rows">' +
      '<div class="gc-row"><span>容量</span><b>' + g.capacity + '</b></div>' +
      '<div class="gc-row"><span>附魔压力</span><b' + (over > 0 ? ' class="warn"' : '') + '>' + (g.enchant ? g.enchant.pressure : 0) + '</b></div>' +
      '<div class="gc-row"><span>重量</span><b>' + g.weight + '</b></div>' +
      '</div>' +
      (over > 0 ? '<div class="gc-perk warn">超出容量 ' + over + '，战斗中会额外磨损</div>' : '') +
      '<div class="gc-acts">' +
      '<button class="gc-btn ghost" data-act="unequip" data-slot-id="' + slotId + '" type="button">卸下</button>' +
      '<button class="gc-btn ghost" data-act="repair" data-slot-id="' + slotId + '" type="button">修复</button>' +
      '</div>';
  }

  renderSheet(w) {
    const refs = this.refs;
    refs.sheetBg.style.backgroundImage = 'url(' + art('bgHub') + ')';
    const tabs = [['spells', '法术', 'socket'], ['rules', '规则', 'iconScroll'], ['enemies', '敌人', 'iconEye'], ['gear', '装备', 'gearArmor'], ['route', '行程', 'iconMap']];
    refs.sheetTabs.innerHTML = tabs.map((t) => {
      return '<button class="sheet-tab' + (this.ui.tab === t[0] ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '" data-test="tab-' + t[0] + '" type="button">' +
        '<img src="' + art(t[2]) + '" alt=""><span>' + t[1] + '</span></button>';
    }).join('');

    let html = '';
    if (this.ui.tab === 'spells') {
      html = w.loadout.map(function (entry, i) {
        const sp = entry && entry.spell;
        if (!sp) return '<button class="hcard dim" data-act="board" data-board="spell" data-key="' + i + '" type="button"><span class="hc-plus">+</span><b>空槽</b></button>';
        return '<button class="hcard" data-act="board" data-board="spell" data-key="' + i + '" data-test="detail-' + i + '" type="button">' +
          '<img class="hc-ico" src="' + art(EL_ART[sp.dom]) + '" alt="">' +
          '<b>' + sp.name + '</b><span class="hc-sub">' + sp.formName + '</span>' +
          '<i class="hc-pips">' + pips((w.loadout[i] && w.loadout[i].parts) || {}) + '</i></button>';
      }).join('');
    } else if (this.ui.tab === 'rules') {
      html = RULES.map(function (r, i) {
        return '<button class="hcard rule" data-act="board" data-board="rule" data-key="' + i + '" data-test="rule-' + i + '" type="button">' +
          '<img class="hc-ico" src="' + art('iconScroll') + '" alt="">' +
          '<b>' + r.name + '</b>' +
          '<i class="hc-pips">' + r.requires.map(function (t) {
            const color = t === 'heat' ? EL_COLOR.fire : (t === 'cold' ? EL_COLOR.ice : (t === 'charge' || t === 'swift' ? EL_COLOR.bolt : '#C6B0FF'));
            return '<i class="pip" style="background:' + color + '"></i>';
          }).join('') + '</i></button>';
      }).join('');
    } else if (this.ui.tab === 'enemies') {
      html = ['melee', 'ranged', 'elite'].map(function (k, i) {
        const names = ['鳞甲近战', '漂浮远程', '精英'];
        return '<button class="hcard" data-act="board" data-board="enemy" data-key="' + k + '" data-test="enemy-' + i + '" type="button">' +
          '<img class="hc-ico" src="' + art('iconEye') + '" alt=""><b>' + names[i] + '</b></button>';
      }).join('');
    } else if (this.ui.tab === 'gear') {
      html = SLOTS.map(function (slot) {
        const g = w.gear[slot.id];
        return '<button class="hcard" data-act="board" data-board="gear" type="button">' +
          '<img class="hc-ico" src="' + art(slot.id === 'staff' ? 'gearStaff' : 'gearArmor') + '" alt="">' +
          '<b>' + slot.name + '</b><span class="hc-sub">' + (g ? materialOf(g.material).name : '空位') + '</span></button>';
      }).join('') +
        '<button class="hcard wide" data-act="screen:gear" type="button"><img class="hc-ico" src="' + art('plateGear') + '" alt=""><b>去装备台</b><span class="hc-sub">拖拽装卸</span></button>';
    } else {
      html = AREAS.map(function (area, i) {
        return '<button class="hcard' + (i === w.areaIndex ? '' : ' dim') + '" data-act="board" data-board="area" data-key="' + i + '" data-test="area-' + i + '" type="button">' +
          '<img class="hc-ico" src="' + art(MEDAL[area.chapter] || 'medal1') + '" alt="">' +
          '<b>' + area.name + '</b><span class="hc-sub">' + area.subtitle + '</span></button>';
      }).join('');
    }
    refs.sheetBody.innerHTML = html;
  }

  renderOverlay(w) {
    const refs = this.refs;
    if (w.phase !== 'cleared' && w.phase !== 'dead') {
      refs.overlay.hidden = true;
      refs.overlay.innerHTML = '';
      return;
    }
    const ok = w.phase === 'cleared';
    const inRift = !!(w.rift && w.rift.inRift);
    const riftFloor = w.rift ? (w.rift.floor || 1) : 1;
    const chapterOut = ok && w.chapterCleared ? chapterOf(w.chapterCleared) : null;
    let title = ok ? '区域清空' : '倒下了';
    if (chapterOut) title = '章节完成';
    else if (inRift) title = ok ? ('第 ' + riftFloor + ' 层清空') : ('倒在第 ' + riftFloor + ' 层');
    const sub = chapterOut ? chapterOut.name : (inRift ? ('裂缝第 ' + riftFloor + ' 层') : w.area.name);
    const stats = [
      ['血量', Math.ceil(w.player.hp) + '/' + w.player.maxHp],
      ['施放', String(w.castCount)],
      ['置换', String(w.swapCount)]
    ];
    refs.overlay.hidden = false;
    refs.overlay.innerHTML = [
      '<div class="card ' + (ok ? 'win' : 'fail') + '">',
      '  <i class="rc-badge">' + (ok ? '\u2605' : '\u2715') + '</i>',
      '  <div class="card-title" data-test="overlay-title">' + title + '</div>',
      '  <div class="card-sub">' + sub + '</div>',
      '  <div class="rc-stats">' + stats.map(function (st) {
        return '<div class="rc-stat"><span>' + st[0] + '</span><b>' + st[1] + '</b></div>';
      }).join('') + '</div>',
      '  <div class="card-btns">',
      (inRift && ok)
        ? '    <button class="primary" data-act="rift-next" data-test="rift-next" type="button">下一层</button>'
        : '    <button class="primary" data-act="to-camp" data-test="camp-btn" type="button">回营地</button>',
      (inRift && ok) ? '    <button data-act="to-camp" data-test="camp-btn" type="button">回营地</button>' : '',
      '    <button data-act="restart" data-test="restart" type="button">' + (inRift ? '重打本层' : '重打本区') + '</button>',
      '  </div>',
      '</div>'
    ].join('');
  }

  // ---------- 技能效果小预览 ----------
  tickFx(visible) {
    if (!visible) {
      if (this.fxRaf) window.cancelAnimationFrame(this.fxRaf);
      this.fxRaf = 0;
      return;
    }
    if (this.fxRaf) return;
    const self = this;
    const loop = function (ts) {
      self.fxRaf = window.requestAnimationFrame(loop);
      self.drawFx(ts);
    };
    this.fxRaf = window.requestAnimationFrame(loop);
  }

  drawFx(ts) {
    const canvas = this.refs.fx;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const box = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
    const W = Math.round(box.width || 0);
    const H = Math.round(box.height || 0);
    if (W < 40 || H < 30) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const sp = this.fxSpell;
    const GY = H - Math.max(7, H * 0.12);
    const CX = Math.max(16, W * 0.1);
    const DX = W * 0.66;
    const DX2 = W * 0.88;
    const color = sp && ELEMENTS[sp.dom] ? ELEMENTS[sp.dom].color : '#8fa8cc';

    fxGround(ctx, W, GY);
    if (!sp) {
      ctx.globalAlpha = 0.45;
      fxDummy(ctx, DX, GY, color, {});
      ctx.globalAlpha = 1;
      fxCaster(ctx, CX, GY, color);
      return;
    }

    const t = (ts % 3200) / 3200;
    const ruleIds = {};
    for (let i = 0; i < sp.rules.length; i += 1) ruleIds[sp.rules[i].id] = true;
    let rootStat = null;
    let slowStat = null;
    for (let i = 0; i < sp.statuses.length; i += 1) {
      if (sp.statuses[i].kind === 'root' && !rootStat) rootStat = sp.statuses[i];
      if (sp.statuses[i].kind === 'slow' && !slowStat) slowStat = sp.statuses[i];
    }
    let hit = 0;
    if (sp.form === 'burst') {
      const start = sp.delay > 0 ? 0.3 : 0.15;
      const end = start + 0.24;
      hit = t > end ? (t - end) / (1 - end) : 0;
    }
    const main = fxDummy(ctx, DX, GY, color, {
      glow: hit > 0 ? Math.max(0, 1 - hit * 1.6) : 0,
      root: rootStat && hit > 0.02 ? Math.max(0, 1 - hit * 0.5) : 0,
      slow: slowStat && hit > 0.02 ? Math.max(0, 1 - hit * 0.6) : 0,
      tilt: hit > 0 && hit < 0.25 ? Math.sin(hit * 40) * 0.05 : 0
    });
    let second = null;
    if (sp.chain) {
      second = fxDummy(ctx, DX2, GY, '#ffd35c', { glow: hit > 0.25 ? Math.max(0, 0.9 - (hit - 0.25) * 1.6) : 0 });
    }
    const caster = fxCaster(ctx, CX, GY, color);
    const view = {
      ctx: ctx, W: W, H: H, GY: GY, CX: CX, DX: DX, DX2: DX2, color: color,
      sp: sp, t: t, ts: ts, hit: hit, chestY: main.chestY, second: second,
      caster: caster, ruleIds: ruleIds
    };
    if (sp.form === 'burst') fxBurst(view);
    else if (sp.form === 'enchant') fxEnchant(view);
    else if (sp.form === 'summon') fxSummon(view);
    else fxSelf(view);
  }
}
