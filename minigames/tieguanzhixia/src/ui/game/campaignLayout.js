// 战役界面版式真源：大厅分区页签、战场顶部条与图标坞抽屉、结算卡片。
// 版式要点：信息按功能分区收进固定面板，一格一图一数，长列表翻页，不使用滚动容器。
import { MARKET_RULES } from '../../config/campaign.js';
import { publicAsset } from '../publicAsset.js';
import { uiArtUrl } from './uiArt.js';

const svg = body => '<svg class="cc-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">' + body + '</svg>';

export const ICON = {
    order: svg('<path d="M4.6 19.6l4.6-1.2 8.4-8.4-3.4-3.4-8.4 8.4-1.2 4.6z"/><path d="M15.2 3.8l5 5-1.9.6-3.7-3.7z"/>'),
    work: svg('<path d="M4.2 20l7.6-7.6 1.5 1.5L5.7 21.5z"/><path d="M6.6 10.6c3-2.9 7-3.4 10.6-1.4l-2.4 2.4c-2.1-.9-4.3-.4-5.7 1z"/>'),
    army: svg('<path d="M12 3.2l6.8 2.4v5.6c0 3.9-2.6 7.1-6.8 8.6-4.2-1.5-6.8-4.7-6.8-8.6V5.6z"/>'),
    posts: svg('<rect x="5.2" y="3" width="1.8" height="18" rx=".9"/><path d="M7.2 4.8h10.4l-2.3 3.4 2.3 3.4H7.2z"/>'),
    dev: svg('<path d="M4 11.2h5.8l.6-3.2h3.2l.6 3.2H20l1.6 2.4H2.4z"/><rect x="10.4" y="13.6" width="3.2" height="7" rx="1"/>'),
    field: svg('<path d="M12 3.4a8.6 8.6 0 100 17.2 8.6 8.6 0 000-17.2zm0 2.2a6.4 6.4 0 016.4 6.4h-6.4V5.6zm0 12.8a6.4 6.4 0 01-6.4-6.4h6.4v6.4z"/>'),
    hero: svg('<path d="M4 18.4V7.8l4.2 3.4L12 4.8l3.8 6.4L20 7.8v10.6z"/>'),
    market: svg('<path d="M8.4 4.6h7.2L20 10l-8 9.4L4 10z"/>'),
    coin: svg('<path d="M12 4a8 8 0 100 16 8 8 0 000-16zm0 2.6a5.4 5.4 0 110 10.8 5.4 5.4 0 010-10.8z"/>'),
    wood: svg('<rect x="3.4" y="7.4" width="17.2" height="9.2" rx="4.6"/><circle cx="8.2" cy="12" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/>'),
    stone: svg('<path d="M4.8 17l2.4-7.4L12 4.8l4.4 3.6L19.2 17z"/>'),
    food: svg('<path d="M12 20.4V8.2"/><path d="M12 9.6c0-2.6 2-4.6 4.6-4.6 0 2.6-2 4.6-4.6 4.6z"/><path d="M12 12.8c0-2.6-2-4.6-4.6-4.6 0 2.6 2 4.6 4.6 4.6z"/>'),
    pop: svg('<path d="M5 17.4c0-3.7 3.1-6.7 7-6.7s7 3 7 6.7z"/><rect x="3.8" y="17.4" width="16.4" height="2" rx="1"/>'),
    worker: svg('<circle cx="12" cy="8" r="3.2"/><path d="M5.6 20.4c0-3.6 2.9-6.4 6.4-6.4s6.4 2.8 6.4 6.4z"/>'),
    keep: svg('<path d="M4 20.4V8.6h2.2l.9-2.2.9 2.2h2.2V6.4h2.2v2.2h3.2V6.4h2.2v2.2H20v11.8z"/>'),
    levels: svg('<path d="M4 19.6V9.4h4.2v10.2z"/><path d="M10 19.6V4.4h4.2v15.2z"/><path d="M16 19.6v-7.2h4v7.2z"/>'),
    relic: svg('<circle cx="12" cy="12" r="6.6"/><circle cx="12" cy="12" r="2.2" fill="#0b1a20"/>'),
    talent: svg('<path d="M12 3.2l2.7 5.7 6.1.8-4.5 4.3 1.1 6.2L12 17.3 6.6 20.2l1.1-6.2L3.2 9.7l6.1-.8z"/>'),
    growth: svg('<path d="M12 3.6l5.8 6.2h-3.5v9.4H9.7V9.8H6.2z"/>'),
    archive: svg('<rect x="5" y="4" width="14" height="16" rx="2.4"/><rect x="8" y="8" width="8" height="1.6"/><rect x="8" y="12.4" width="8" height="1.6"/>'),
    shop: svg('<path d="M4 8.4h16l-1.4 11H5.4z"/><path d="M8.4 8.4a3.6 3.6 0 017.2 0h-1.8a1.8 1.8 0 00-3.6 0z"/>'),
    system: svg('<path d="M12 8.8a3.2 3.2 0 100 6.4 3.2 3.2 0 000-6.4z"/><path d="M11 3.2h2l.4 2.4 2 .8 2.1-1.3 1.4 1.4-1.3 2.1.8 2 2.4.4v2l-2.4.4-.8 2 1.3 2.1-1.4 1.4-2.1-1.3-2 .8-.4 2.4h-2l-.4-2.4-2-.8-2.1 1.3-1.4-1.4 1.3-2.1-.8-2-2.4-.4v-2l2.4-.4.8-2-1.3-2.1 1.4-1.4 2.1 1.3 2-.8z"/>'),
    map: svg('<path d="M3.6 6.2l5.2-1.8 6.4 2 5.2-2v13.4l-5.2 2-6.4-2-5.2 1.8z"/>'),
    more: svg('<circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/>'),
};

// 作战大厅树状导航：根级只保留配置分组；「战役模式」作为顶栏标题，不再占右栏入口。
const NAV_ROOTS = [];
const NAV_PREPARE = {
    key: 'prepare', label: '出战准备', icon: ICON.hero,
    children: [
        ['hero', '英雄配置', ICON.hero],
        ['relic', '圣物配置', ICON.relic],
        ['talent', '天赋提升', ICON.talent],
        ['growth', '成长培养', ICON.growth],
        ['archive', '收藏', ICON.archive],
    ],
};
const NAV_AFTER = [
    ['shop', '军需处', ICON.shop],
    ['system', '设置', ICON.system],
];

// 战斗主界面只保留三个操作入口：指挥、军务、情报；广告/补给收进右上角「补给」。
// 兵种/发展/分点/设施/英雄与采运/战况/台账都从这两个图标棋盘进入子页。
const HUD_DOCK = [
    ['order', '指挥', '<img class="cc-dock-art" src="' + uiArtUrl('icons/sy-ui-hall.svg') + '" alt="">'],
    ['military', '军务', '<img class="cc-dock-art" src="' + uiArtUrl('icons/sy-ui-party.svg') + '" alt="">'],
    ['intel', '情报', '<img class="cc-dock-art" src="' + uiArtUrl('icons/sy-ui-codex.svg') + '" alt="">'],
];
const HUD_MORE = [
    ['stratagem', '计策', ICON.order],
    ['market', '补给站', ICON.market],
];

// 战斗 UI 图像：图标来自已复制的 shared/art（sy-ui、tgx buildings），不改变任何玩法资源。
const artImg = (path, alt = '', extra = '') => '<img class="cc-art" src="' + uiArtUrl(path) + '" alt="' + alt + '" loading="lazy" draggable="false"' + extra + '>';
const hubBanner = (title, sub) => '<div class="cc-hub-banner" style="background-image:url(\'' + uiArtUrl('ui/tgx/bg/night-battlefield.webp') + '\')">'
    + '<span class="cc-hub-banner-title">' + title + '</span><span class="cc-hub-banner-sub">' + sub + '</span></div>';
const hubCard = (key, target, image, title, sub, attrs = '', building = '') => '<button class="cc-hub-card" type="button" data-hub-card="' + key + '" data-hud-more="' + target + '" data-hud-parent="' + (key === 'work' || key === 'field' || key === 'ledger' ? 'intel' : 'military') + '" ' + attrs + ' aria-label="' + title + '">'
    + '<span class="cc-hub-art">' + artImg(image, title, building ? ' data-hub-building="' + building + '"' : '') + '</span><b>' + title + '</b><small>' + sub + '</small></button>';

const RES = [
    ['gold', '金币', ICON.coin],
    ['wood', '木材', ICON.wood],
    ['stone', '石料', ICON.stone],
    ['food', '口粮', ICON.food],
    ['pop', '编制', ICON.pop],
    ['worker', '工人', ICON.worker],
    ['keep', '王城', ICON.keep],
];

// 城主储备线：四项公共库存各一条绝对水位；与英雄金库分页放在同一个弹窗里，避免顶部再挤入口。
const RESERVE_RES = [
    ['gold', '金', '金币', ICON.coin],
    ['wood', '木', '木材', ICON.wood],
    ['stone', '石', '石料', ICON.stone],
    ['food', '粮', '口粮', ICON.food],
];
const reserveRow = item => '<div class="cc-reserve-row" data-reserve-row="' + item[0] + '">'
    + '<span class="cc-reserve-name"><i class="cc-reserve-ico">' + item[3] + '</i>' + item[1]
    + '<small>公共 <b id="campaign-reserve-stock-' + item[0] + '">0</b></small></span>'
    + '<span class="cc-reserve-stepper">'
    + '<button type="button" data-reserve-kind="' + item[0] + '" data-reserve-step="-10" aria-label="减少' + item[2] + '储备线">−</button>'
    + '<b id="campaign-reserve-value-' + item[0] + '">0</b>'
    + '<button type="button" data-reserve-kind="' + item[0] + '" data-reserve-step="10" aria-label="增加' + item[2] + '储备线">+</button>'
    + '</span></div>';

const resource = item => '<span class="cc-pill cc-pill-' + item[0] + '" aria-label="' + item[1] + '" title="' + item[1] + '">'
    + '<i class="cc-pill-ico">' + item[2] + '</i><b id="campaign-' + item[0] + '">'
    + (item[0] === 'pop' ? '0/12' : item[0] === 'worker' ? '0/6' : item[0] === 'keep' ? '100%' : '0') + '</b></span>';

const chips = list => '<div class="cc-chips" data-chip-group>'
    + list.map((item, index) => '<button type="button" class="cc-chip' + (index === 0 ? ' is-active' : '') + '" data-chip="' + item[0] + '">' + item[1] + '</button>').join('')
    + '</div>';

const chipBody = (key, html, open) => '<div class="cc-chip-body' + (open ? ' is-open' : '') + '" data-chip-body="' + key + '">' + html + '</div>';

function postBody(kind, name, open) {
    const id = 'campaign-post-' + kind;
    return '<div class="cc-chip-body' + (open ? ' is-open' : '') + '" data-chip-body="post-' + kind + '" data-post-body="' + kind + '">'
        + '<p class="cc-hint">占下并留兵后可设守备、就地招兵与工事。</p>'
        + '<label class="cc-slider" id="' + id + '-row" hidden>' + name + ' <b id="' + id + '-quota">0</b>'
        + '<input type="range" id="' + id + '-quota-slider" min="0" max="6" step="1" value="0" aria-label="' + name + '编制"></label>'
        + '<div class="cc-actions cc-inline" id="' + id + '-mode-row" hidden>'
        + '<button class="cc-order" type="button" id="' + id + '-mode-support" aria-pressed="false">就近支援</button>'
        + '<button class="cc-order" type="button" id="' + id + '-mode-hold" aria-pressed="false">死守</button>'
        + '<span class="cc-note" id="' + id + '-mode-note">—</span></div>'
        + '<div class="cc-actions cc-inline" id="' + id + '-recruit-row" hidden>'
        + '<button class="cc-order" type="button" id="' + id + '-recruit">本地招兵</button>'
        + '<span class="cc-note" id="' + id + '-recruit-note">—</span></div>'
        + '<div class="cc-actions cc-inline" id="' + id + '-build-row" hidden>'
        + '<button class="cc-order" type="button" id="' + id + '-build-tower">箭塔</button>'
        + '<button class="cc-order" type="button" id="' + id + '-build-barracks">兵营</button>'
        + '<button class="cc-order" type="button" id="' + id + '-build-barricade">拒马</button>'
        + '<span class="cc-note" id="' + id + '-build-note">工事：未选</span></div></div>';
}

const navRoot = tab => '<button type="button" class="cc-nav-root" data-hall-tab="' + tab[0] + '"><i class="cc-nav-ico">' + tab[2] + '</i><span>' + tab[1] + '</span></button>';
const navChild = tab => '<button type="button" class="cc-nav-child" data-hall-tab="' + tab[0] + '"><i class="cc-nav-ico">' + tab[2] + '</i><span>' + tab[1] + '</span></button>';

export function hallMarkup() {
    const prepareChildren = NAV_PREPARE.children.map(navChild).join('');
    return '<section class="cc-hall" id="campaign-hall" hidden>'
        + '<header class="cc-hall-top"><span class="cc-crest" aria-hidden="true">&#9822;</span>'
        + '<div class="cc-hall-titles"><b class="cc-hall-name">战役模式</b>'
        + '<p class="cc-hall-summary" id="campaign-summary">战勋 0 · 已通关 0 关 · 威胁等级 0</p></div>'
        + '<button class="cc-close" id="campaign-hall-close" type="button" aria-label="关闭大厅">\u2715</button></header>'
        + '<div class="cc-hall-body">'
        + '<aside class="cc-hall-detail">'
        + '<div class="cc-stage" id="campaign-hall-stage">'
        + '<section class="cc-page" data-hall-page="levels"><div class="cc-level-layout">'
        + '<div class="cc-level-list" id="campaign-levels"></div>'
        + '<aside class="cc-level-detail">'
        + '<div class="cc-level-map"><canvas id="campaign-level-map-canvas" class="cc-level-map-canvas"></canvas><span class="cc-level-map-no" id="campaign-level-map-no"></span></div>'
        + '<div class="cc-level-head"><b id="campaign-level-detail-name"></b><p class="cc-level-params" id="campaign-level-params"></p></div>'
        + '<p class="cc-hint" id="campaign-level-tip"></p>'
        + '</aside></div></section>'
        + '<section class="cc-page" data-hall-page="hero"><div class="cc-hero-layout">'
        + '<div class="cc-hero-grid" id="campaign-heroes"></div>'
        + '<aside class="cc-hero-side">'
        + '<div class="cc-hero-portrait" id="campaign-hero-active"><div class="cc-portrait-ring" id="campaign-hero-active-img"></div><b id="campaign-hero-active-name"></b><span class="cc-portrait-tag" id="campaign-hero-active-role"></span></div>'
        + '<div class="cc-hero-portrait" id="campaign-hero-standby"><div class="cc-portrait-ring" id="campaign-hero-standby-img"></div><b id="campaign-hero-standby-name"></b><span class="cc-portrait-tag" id="campaign-hero-standby-role"></span></div>'
        + '<div class="cc-actions" id="campaign-role-actions"></div>'
        + '<div class="cc-slot" data-hall-slot="hero"></div>'
        + '</aside></div></section>'
        + '<section class="cc-page" data-hall-page="relic"><div class="cc-relic-layout">'
        + '<div class="cc-relic-scroll"><div class="cc-grid cc-relics" id="campaign-relics"></div></div>'
        + '<div class="cc-relic-pager" id="campaign-relic-pager"></div></div></section>'
        + '<section class="cc-page" data-hall-page="talent"><div class="cc-grid cc-talents" id="campaign-talents"></div><p class="cc-hint" id="campaign-talent-note"></p></section>'
        + '<section class="cc-page" data-hall-page="growth"><div class="cc-slot" data-hall-slot="growth"></div></section>'
        + '<section class="cc-page" data-hall-page="archive"><div class="cc-slot" data-hall-slot="archive"></div></section>'
        + '<section class="cc-page" data-hall-page="shop"><div class="cc-slot" data-hall-slot="shop"></div></section>'
        + '<section class="cc-page" data-hall-page="system"><div class="cc-slot" data-hall-slot="system"></div></section>'
        + '</div>'
        + '<footer class="cc-detail-foot">'
        + '<button class="cc-primary" id="campaign-begin" type="button">开始战役</button>'
        + '<span class="cc-note" id="campaign-hall-note"></span>'
        + '<span class="cc-note cc-note-alt" id="campaign-action-note" role="status"></span></footer>'
        + '</aside>'
        + '<nav class="cc-hall-nav" aria-label="作战大厅导航">'
        + NAV_ROOTS.map(navRoot).join('')
        + '<div class="cc-nav-group is-open" data-nav-group="prepare">'
        + '<button type="button" class="cc-nav-parent" data-nav-parent="prepare" aria-expanded="true"><i class="cc-nav-ico">' + NAV_PREPARE.icon + '</i><span>' + NAV_PREPARE.label + '</span><i class="cc-nav-caret" aria-hidden="true">▾</i></button>'
        + '<div class="cc-nav-children">' + prepareChildren + '</div></div>'
        + NAV_AFTER.map(navRoot).join('')
        + '<div class="cc-nav-foot">'
        + '<button type="button" class="cc-nav-chapter" data-hall-tab="levels"><i class="cc-nav-ico">' + ICON.levels + '</i><span>选择章节</span></button>'
        + '<button class="cc-ghost" id="campaign-reset" type="button">重置进度</button>'
        + '</div></nav>'
        + '</div></section>';
}

// 等级 + 经验 A/B：挂载时搬进左上英雄状态卡（#hero-level-slot），与生命/技能条合成一张卡。
// 用户反馈旧版塞在右上任务面板 8.5px 小字里根本看不到，又反馈“距下一级/技能点”太长被截断；
// 这里只保留短文本 + 进度条，完整信息放在 aria/title 与队伍页。
const LEVEL_HUD = '<div class="cc-level-hud" id="campaign-level-xp" title="队伍等级与经验全队共享，每局重置；升级获得 1 点技能点" hidden>'
    + '<span class="cc-level-pill" data-level-pill>Lv.1</span>'
    + '<span class="cc-level-main"><span class="cc-level-text" data-level-text> · 经验 0/40</span>'
    + '<span class="cc-level-bar" aria-hidden="true"><i data-level-bar></i></span></span></div>';

// 英雄当前减益（中毒/减速 + 来源）。只在有减益时显示，紧贴英雄状态卡下方，解释“为什么在掉血”。
const HERO_STATUS = '<div class="cc-hero-status" id="campaign-hero-status" role="status" hidden></div>';

// 左上角常驻：兵力条（守备/出战）与横排三键（兵种 / 回防 / 跟随）；回城单独放到右上小地图列顶。
const VITALS = '<div class="cc-vitals" id="cc-vitals">'
    + '<label class="cc-force" for="cc-force-slider"><span class="cc-force-text">守备/出战 <b id="cc-force-count">0/0</b></span>'
    + '<input type="range" id="cc-force-slider" min="0" max="12" step="1" value="4" aria-label="守备编制，拖动改守备与出战配比"></label>'
    + '<div class="cc-vitals-actions cc-quick-row">'
    + '<button class="cc-order cc-vital-btn" id="cc-mix-open" type="button" aria-haspopup="dialog" aria-expanded="false">兵种</button>'
    + '<button class="cc-order cc-vital-btn" id="cc-regroup-btn" type="button" aria-pressed="false">回防</button>'
    + '<button class="cc-order cc-vital-btn" id="cc-follow-btn" type="button" aria-pressed="false">跟随</button>'
    + '</div></div>';

const RECALL_TOP = '<button class="cc-order cc-vital-btn cc-recall-top" id="cc-recall-btn" type="button" title="站定脱战后引导回城补给（移动或受击会中断）">回城</button>';

// 兵种面板：左侧棋盘格兵牌，右侧所选兵种详情与分配；未解锁置灰并标注解锁条件。
const MIX_MODAL = '<div class="cc-mix-modal" id="cc-mix-modal" role="dialog" aria-label="兵种面板" hidden>'
    + '<header class="cc-mix-head"><b>兵种面板</b><button class="cc-close" id="cc-mix-close" type="button" aria-label="收起兵种面板">\u2715</button></header>'
    + '<div class="cc-mix-layout">'
    + '<div class="cc-mix-board" id="campaign-priority" aria-label="兵种棋盘格"></div>'
    + '<aside class="cc-mix-detail" id="cc-mix-detail" aria-label="所选兵种详情"><div class="cc-mix-details" id="campaign-mix-details"></div></aside>'
    + '</div>'
    + '<div class="cc-mix-foot">'
    + '<p class="cc-line" id="campaign-roles">实编：守备 0 · 机动 0</p>'
    + '<label class="cc-slider">守备 <b id="campaign-quota">4</b>'
    + '<input type="range" id="campaign-quota-slider" min="0" max="12" step="1" value="4" aria-label="守备编制"></label>'
    + '<p class="cc-line cc-warn" id="campaign-conversion" hidden>—</p></div></div>';

// 装备栏：直接摆在底部四键左侧，三个栏位对应英雄身上的武器／护甲／饰品，每格带一个丢弃按钮。
const GEAR_SLOTS = [['weapon', '武器'], ['armor', '护甲'], ['trinket', '饰品']];
const GEAR = '<div class="cc-gear" id="cc-gear" hidden>'
    + GEAR_SLOTS.map(slot => '<div class="cc-gear-item">'
        + '<button class="cc-gear-drop" type="button" data-gear-drop="' + slot[0] + '" disabled>丢弃</button>'
        + '<div class="cc-gear-slot" data-gear-slot="' + slot[0] + '">'
        + '<span class="cc-gear-label">' + slot[1] + '</span>'
        + '<img class="cc-gear-icon" id="cc-gear-icon-' + slot[0] + '" alt="" hidden>'
        + '<b class="cc-gear-name" id="cc-gear-' + slot[0] + '">空</b></div></div>').join('')
    + '</div>';

// 点位浮动菜单：英雄靠近可操作的点位时，才在该点旁边冒出能对它下的指令。
const POINT_MENU = '<div class="cc-point-menu" id="cc-point-menu" hidden>'
    + '<button class="cc-close cc-point-close" id="cc-point-close" type="button" aria-label="收起点位操作">\u2715</button>'
    + '<div class="cc-point-row"><div class="cc-point-left">'
    + '<div class="cc-point-head"><img class="cc-point-art" id="cc-point-art" alt=""><div class="cc-point-heading"><b class="cc-point-title" id="cc-point-title">点位</b><small class="cc-point-sub" id="cc-point-sub"></small></div></div>'
    + '<div class="cc-point-actions" id="cc-point-actions"></div></div>'
    + '<div class="cc-point-builds" id="cc-point-builds" hidden></div></div></div>';

// 目标信息卡：点画布上的可见敌军/野怪/敌方建筑后弹出，展示血量、类型、克制提示与掉落，并可下战术标记。
const TARGET_CARD = '<div class="cc-target-card" id="campaign-target-card" role="dialog" aria-label="目标信息" hidden>'
    + '<header class="cc-target-head"><b id="cc-target-name">—</b><button class="cc-close" id="cc-target-close" type="button" aria-label="关闭目标信息">\u2715</button></header>'
    + '<div class="cc-target-hp"><i id="cc-target-hp-bar"></i><span id="cc-target-hp-text">0/0</span></div>'
    + '<p class="cc-target-types" id="cc-target-types">—</p>'
    + '<p class="cc-target-role" id="cc-target-role" hidden>—</p>'
    + '<p class="cc-target-ultimate" id="cc-target-ultimate" hidden>—</p>'
    + '<p class="cc-target-counter" id="cc-target-counter">—</p>'
    + '<p class="cc-target-drops" id="cc-target-drops">—</p>'
    + '<p class="cc-target-friendly" id="cc-target-friendly" hidden>己方目标，无需下达战术标记</p>'
    + '<div class="cc-target-actions" id="cc-target-actions">'
    + '<button type="button" data-target-action="attack">进攻</button>'
    + '<button type="button" data-target-action="focus">集火</button>'
    + '<button type="button" data-target-action="avoid">绕开</button>'
    + '</div></div>';

// 消耗品栏：商店买到的道具先入栏，再从这里点击使用；空栏也保留入口与图标。
// 消耗品横向并排、名称置于图标下方；其下是「宝物」抽屉按钮，点开后在按钮右侧并排展示本局已获得宝物。
const CONSUMABLES = '<div class="cc-consumables" id="cc-consumables" role="group" aria-label="消耗品">'
    // 消耗品横排：纯图标 + 下方短名，名称文本不参与点击。
    + '<div class="cc-consumables-row">'
    + MARKET_RULES.items.map(item => '<button class="cc-consumable" type="button" data-consumable="' + item.id + '" disabled title="' + item.brief + '">'
        + '<img class="cc-consumable-ico" src="' + publicAsset(item.icon) + '" alt="">'
        + '<span class="cc-consumable-name">' + (item.short || item.name) + '</span>'
        + '<b class="cc-consumable-count" data-consumable-count="' + item.id + '" hidden>0</b></button>').join('')
    + '</div>'
    // 宝物抽屉：折叠按钮（显示本局已获宝物数）；展开后右侧并排展示全部已有宝物，只读点击读说明。
    + '<div class="cc-treasure-drawer">'
    + '<button class="cc-treasure-toggle" id="cc-treasure-toggle" type="button" aria-expanded="false" aria-label="展开本局宝物列表">'
        + '<i class="cc-treasure-toggle-ico">' + ICON.relic + '</i><span class="cc-treasure-toggle-name">宝物</span>'
        + '<b class="cc-treasure-toggle-count" data-treasure-count hidden>0</b></button>'
    + '<div class="cc-treasure-panel" id="cc-treasure-panel" hidden>'
        + '<div class="cc-treasure-row" id="cc-treasure-row"></div>'
        + '</div>'
    + '</div></div>';

export function hudMarkup() {
    const dock = HUD_DOCK.map(tab => '<button type="button" class="cc-dock-btn" data-hud-tab="' + tab[0] + '" aria-label="' + tab[1] + '"><i class="cc-dock-ico">' + tab[2] + '</i><span>' + tab[1] + '</span></button>').join('');
    const more = HUD_MORE.map(tab => '<button type="button" class="cc-more-item" data-hud-more="' + tab[0] + '"><i class="cc-ico">' + tab[2] + '</i><span>' + tab[1] + '</span></button>').join('');
    return '<section class="cc-hud" id="campaign-hud" hidden>'
        + '<div class="cc-alarm-edge" id="campaign-alarm-edge" hidden></div>'
        + '<div class="cc-alarm-banner" id="campaign-home-alarm" hidden role="alert">王城遇袭 · 机动部队继续跟随英雄，守备留守王城</div>'
        + '<header class="cc-top">'
        + '<div class="cc-res" id="campaign-res">' + RES.map(resource).join('')
        + '<button class="cc-pill cc-pill-vault" id="campaign-vault" type="button" aria-label="英雄金库" title="英雄金库：工人运回的金币按比例存入；城主只花公共金；你买入时优先用金库">'
        + '<i class="cc-pill-ico">' + ICON.coin + '</i><span class="cc-pill-name">金库</span><b id="campaign-vault-gold">0</b><span class="cc-vault-ratio" id="campaign-vault-ratio">20%</span></button></div>'
        + '<div class="cc-mission"><p class="cc-level-name" id="campaign-level-name">—</p><p class="cc-objective" id="campaign-objective">目标：—</p></div>'
        + '<div class="cc-minimap-rail" id="campaign-minimap-rail">'
        + RECALL_TOP
        + '<div class="cc-minimap" id="campaign-minimap-wrap">'
        + '<canvas id="campaign-minimap" width="80" height="50" aria-label="小地图三态：未探索、已探索、当前可见"></canvas>'
        + '<p class="cc-minimap-note" id="campaign-minimap-note">小地图：—</p></div></div></header>'
        // 草图版式：左列守备+消耗品；底中装备+指挥坞；回城在小地图左侧横排。
        + '<div class="cc-left-stack cc-sketch-column">' + LEVEL_HUD + HERO_STATUS
        + '<div class="cc-sketch-panel">'
        + VITALS
        + '<div class="cc-sketch-section"><span class="cc-sketch-label">消耗品</span>' + CONSUMABLES + '</div>'
        + '</div></div>' + MIX_MODAL + TARGET_CARD
        + '<button class="cc-more-btn" id="campaign-more" type="button" aria-label="补给站"><i class="cc-ico">' + ICON.shop + '</i><span>补给</span></button>'
        + '<div class="cc-guide" id="campaign-guide" hidden>'
        + '<div class="cc-guide-mask" data-guide-mask="top"></div><div class="cc-guide-mask" data-guide-mask="bottom"></div>'
        + '<div class="cc-guide-mask" data-guide-mask="left"></div><div class="cc-guide-mask" data-guide-mask="right"></div>'
        + '<div class="cc-guide-ring" id="campaign-guide-ring"></div>'
        + '<div class="cc-guide-arrow" id="campaign-guide-arrow" aria-hidden="true"></div>'
        + '<div class="cc-coach" id="campaign-coach" role="dialog" aria-live="polite">'
        + '<p class="cc-coach-line"><b id="campaign-coach-step">引导 1/6</b><span class="cc-coach-title" id="campaign-coach-title"></span></p>'
        + '<p class="cc-coach-text" id="campaign-coach-text">—</p>'
        + '<div class="cc-coach-foot"><button class="cc-coach-skip" id="campaign-coach-skip" type="button">跳过引导</button>'
        + '<span class="cc-coach-tip" id="campaign-coach-tip">按高亮处操作，完成后自动进入下一步</span></div></div></div>'
        + '<div class="cc-drawer" id="campaign-drawer" hidden>'
        + '<header class="cc-drawer-head"><button class="cc-drawer-back" id="campaign-drawer-back" type="button" aria-label="返回上一级" hidden>\u2039</button><b id="campaign-drawer-title">指挥</b><button class="cc-close" type="button" data-hud-close aria-label="收起面板">\u2715</button></header>'
        + '<div class="cc-drawer-body">'
        + '<section class="cc-panel" data-hud-page="order">'
        + '<p class="cc-command-target-label">指挥目标</p>'
        + '<div class="cc-command-targets" id="campaign-command-targets" role="group" aria-label="指挥目标"></div>'
        + '<label class="cc-field cc-sr-only" for="campaign-command-target">指挥目标<select id="campaign-command-target" tabindex="-1" aria-hidden="true">'
        + '<option value="keep">王城</option><option value="mine">银脉矿点</option><option value="outpost">敌军前哨</option><option value="nest">敌方主寨</option></select></label>'
        + '<p class="cc-state" id="campaign-command-state">当前命令：—</p>'
        + '<div class="cc-orders cc-command-buttons cc-command-cards">'
        + '<button class="cc-order" id="campaign-command-follow" type="button" aria-pressed="false">跟随英雄</button>'
        + '<button class="cc-order" id="campaign-command-attack" type="button" aria-pressed="false">进攻/占领目标</button>'
        + '<button class="cc-order" id="campaign-command-defend" type="button" aria-pressed="false">驻守目标</button>'
        + '<button class="cc-order" id="campaign-command-regroup" type="button" aria-pressed="false">集合回城</button></div>'
        + '<p class="cc-hint" id="campaign-command-hint">选择目标后点击命令，选择本身不会发令。</p></section>'
        + '<section class="cc-panel cc-hub-page" data-hud-page="military">'
        + hubBanner('军务', '建设 · 招兵 · 设施')
        + '<div class="cc-hub-grid">'
        + '<div class="cc-hub-card cc-hub-card-build" data-hub-card="build">'
        + '<span class="cc-hub-art">' + artImg('characters/tgx/buildings/tower.webp', '箭塔', ' data-hub-building="tower"') + '</span>'
        + '<b>修箭塔</b><small id="campaign-hub-build-note">金 60 · 木 100</small>'
        + '<button class="cc-hub-action" id="campaign-hub-build" type="button" data-hub-action="build-tower">建造</button></div>'
        + hubCard('army', 'army', 'characters/tgx/buildings/barracks.webp', '部队', '招兵 · 配比 · 装备', '', 'barracks')
        + hubCard('dev', 'dev', 'characters/tgx/buildings/keep.webp', '发展', '科技 · 纲领 · 排程', '', 'keep')
        + hubCard('posts', 'posts', 'characters/tgx/buildings/mine.webp', '分点', '守备 · 本地招兵 · 工事')
        + hubCard('facilities', 'facilities', 'icons/sy-ui-camp.svg', '设施', '市场 · 雇佣兵')
        + '<button class="cc-hub-card" type="button" data-hub-card="hero" data-hud-more="hero" data-hud-parent="military" aria-label="英雄">'
        + '<span class="cc-hub-art"><img class="cc-art" data-hub-hero src="' + publicAsset('images/heroes/hero_guard.webp') + '" alt="英雄" loading="lazy" draggable="false"></span>'
        + '<b>英雄</b><small>装备 · 队伍 · 营地</small></button>'
        + '</div></section>'
        + '<section class="cc-panel cc-hub-page" data-hud-page="intel">'
        + hubBanner('情报', '采运 · 战况 · 台账')
        + '<div class="cc-hub-grid cc-hub-grid-intel">'
        + hubCard('work', 'work', 'icons/sy-ui-bag.svg', '采运', '派工 · 在途 · 入库')
        + hubCard('field', 'field', 'icons/sy-ui-codex.svg', '战况', '目标 · 侦察 · 波次')
        + hubCard('ledger', 'dev', 'icons/sy-ui-ticket.svg', '台账', '正在做 · 卡点 · 预计', 'data-chip-jump="ledger"')
        + '</div></section>'
        + '<section class="cc-panel cc-hub-page" data-hud-page="facilities">'
        + hubBanner('设施', '市场 · 雇佣兵营地')
        + '<div class="cc-facility-grid" id="campaign-facilities"></div>'
        + '</section>'
        + '<section class="cc-panel" data-hud-page="work">'
        + '<div class="cc-economy" aria-label="工人派工、运输与已交付资源">'
        + '<p class="cc-line"><b>派工</b>伐木<span id="campaign-dispatch-wood">0</span> 家矿<span id="campaign-dispatch-home">0/0</span> 外矿<span id="campaign-dispatch-outer">0/0</span> 采石<span id="campaign-dispatch-stone">0</span> 收粮<span id="campaign-dispatch-food">0</span></p>'
        + '<p class="cc-line"><b>在途</b>金<span id="campaign-cargo-gold">0</span> 木<span id="campaign-cargo-wood">0</span> 石<span id="campaign-cargo-stone">0</span> 粮<span id="campaign-cargo-food">0</span></p>'
        + '<p class="cc-line"><b>已入库</b>金<span id="campaign-economy-gold-delivered">0</span> 木<span id="campaign-economy-wood-delivered">0</span> 石<span id="campaign-economy-stone-delivered">0</span> 粮<span id="campaign-economy-food-delivered">0</span></p>'
        + '<p class="cc-line cc-danger" id="campaign-economy-loss" hidden><b>损耗</b>金<span id="campaign-economy-gold-lost">0</span> 木<span id="campaign-economy-wood-lost">0</span></p></div>'
        + '<p class="cc-hint" id="campaign-dispatch-note">外矿未占领：采金只到家矿。</p>'
        + '<p class="cc-hint" id="campaign-dispatch-outer-income" hidden>外矿已运回 0 金</p>'
        + '<p class="cc-hint">仅到基地卸货才入库；训练与建造直接扣库存。</p></section>'
        + '<section class="cc-panel" data-hud-page="army">'
        + chipBody('order', '<p class="cc-line" id="campaign-training">下一批：—</p>'
            + '<div class="cc-actions">'
            + '<button class="cc-order" id="campaign-order" type="button">国王令 <b>2</b></button>'
            + '<button class="cc-order" id="campaign-build" type="button">修箭塔</button>'
            + '<button class="cc-order" id="campaign-rush" type="button">插一票完工</button>'
            + '<button class="cc-order" id="campaign-cancel" type="button">取消在建</button>'
            + '<button class="cc-order" id="campaign-cancel-train" type="button">取消训练</button>'
            + '<button class="cc-order cc-danger" id="campaign-surrender" type="button">撤军结算</button>'
            + '</div>'
            // 随机对战招兵按钮按当前阵营的 randomBattle.units 动态生成（见 CampaignUi.buildRecruitButtons），
            // 不再把人族六个兵种 id 写死在版式里；保留 #campaign-recruit-<kind> 的 id 供自检定位。
            + '<div class="cc-actions" id="campaign-recruit-buttons" aria-label="随机对战招兵"></div>'
            + '<p class="cc-hint" id="campaign-recruit-note" hidden>—</p>'
            + '<div id="campaign-officer-row" hidden>'
            + '<p class="cc-line" id="campaign-officer">带队官：—</p>'
            + '<div class="cc-actions">'
            + '<button class="cc-order" id="campaign-officer-follow" type="button">带队官跟随英雄</button>'
            + '<button class="cc-order" id="campaign-officer-hold" type="button">带队官守城</button></div></div>'
            + '<p class="cc-line" id="campaign-gear" hidden>装备：—</p>'
            + '<div id="campaign-gear-actions"></div>', true)
        + '</section>'
        + '<section class="cc-panel" data-hud-page="posts">'
        + chips([['post-mine', '矿点'], ['post-pass', '关隘'], ['post-lumberCamp', '林场']])
        + postBody('mine', '矿点守备', true) + postBody('pass', '关隘守备', false) + postBody('lumberCamp', '林场守备', false)
        + '</section>'
        + '<section class="cc-panel" data-hud-page="dev">'
        + chips([['tech', '科技'], ['plan', '纲领'], ['lane', '排程'], ['ledger', '台账']])
        + chipBody('tech', '<div class="cc-techtree" id="campaign-tech-tree"></div>'
            + '<div class="cc-tech-detail" id="campaign-tech-detail"><p class="cc-hint">点选科技格查看落成建筑与数值；点「优先」用国王令插一票。</p></div>'
            + '<p class="cc-hint" id="campaign-ai-queue">排程：—</p>', true)
        + chipBody('plan', '<div class="cc-plans" id="campaign-plans"></div><p class="cc-line" id="campaign-develop">发展：—</p>'
            + '<div class="cc-actions" id="campaign-build-keep-row"><button class="cc-order" id="campaign-build-keep" type="button">修箭塔</button></div>'
            + '<p class="cc-hint" id="campaign-tower-note">主城箭塔：—</p>'
            + '<div class="cc-actions" id="campaign-accelerate-row"><button class="cc-order" id="campaign-accelerate" type="button">花金币加速</button></div>'
            + '<p class="cc-hint" id="campaign-accelerate-note">—</p>', false)
        + chipBody('lane', '<p class="cc-line" id="campaign-subbase" hidden>分基地：—</p><p class="cc-line" id="campaign-lanes" hidden>建造位：—</p><p class="cc-hint">占下分点后才会有分基地扩建与工事。</p>')
        + chipBody('ledger', '<div class="cc-ledger">'
            + '<p><span>正在做</span><b id="campaign-action">—</b></p>'
            + '<p><span>卡在哪</span><b id="campaign-blocker">—</b></p>'
            + '<p><span>预计</span><b id="campaign-eta">—</b></p>'
            + '<p><span>下一个</span><b id="campaign-next">—</b></p>'
            + '<p><span>最近</span><b id="campaign-recent">—</b></p></div>')
        + '</section>'
        + '<section class="cc-panel" data-hud-page="field">'
        + chips([['target', '目标'], ['env', '环境'], ['proof', '成长']])
        + chipBody('target', '<p class="cc-line cc-warn" id="campaign-scout" hidden>侦察：—</p>'
            + '<p class="cc-line" id="campaign-mine-state" hidden>矿点：—</p>'
            + '<p class="cc-line" id="campaign-ruins" hidden>遗迹：—</p>'
            + '<p class="cc-line" id="campaign-lumber" hidden>林场：—</p>'
            + '<p class="cc-line" id="campaign-pass" hidden>关隘：—</p>'
            + '<p class="cc-hint" id="campaign-target-hint">支线进度看英雄抽屉第一张卡；视野外敌情不显示。</p>', true)
        + chipBody('env', '<p class="cc-line" id="campaign-rocks" hidden>岩石：—</p>'
            + '<p class="cc-line" id="campaign-demolition-line">拆路目击：<span id="campaign-demolition-name">暂无</span> · <span id="campaign-demolition-state">尚未观察到敌军拆路</span></p>'
            + '<p class="cc-line cc-warn" id="campaign-wave"><span id="campaign-wave-status">敌军：—</span> · <span id="campaign-contact">当前未观察到敌军追击英雄</span></p>'
            + '<p class="cc-line" id="campaign-terrain">地形：—</p>')
        + chipBody('proof', '<p class="cc-line" id="campaign-growth">成长：—</p><p class="cc-hint">战勋与天赋在大厅查看；本局成长只在本局生效。</p>')
        + '</section>'
        + '<section class="cc-panel" data-hud-page="hero"><div class="cc-slot" data-hud-slot="hero"></div></section>'
        + '<section class="cc-panel" data-hud-page="stratagem"><div class="cc-slot" data-hud-slot="stratagem"></div></section>'
        + '<section class="cc-panel" data-hud-page="market"><div class="cc-slot" data-hud-slot="market"></div></section>'
        + '<section class="cc-panel" data-hud-page="more"><p class="cc-hint">补给站：广告补给与宝石。市场/雇佣兵在「军务 → 设施」。</p>'
        + '<div class="cc-more-grid">' + more + '</div></section>'
        + '</div></div>'
        + '<div class="cc-vault-pop" id="campaign-vault-pop" hidden>'
        + '<div class="cc-vault-backdrop" id="campaign-vault-backdrop"></div>'
        + '<section class="cc-vault-card" role="dialog" aria-modal="true" aria-label="金库与城主储备">'
        + '<header class="cc-vault-head"><span class="cc-vault-crest">' + ICON.coin + '</span><div><b>金库与储备</b><small>工人金入金库 · 城主只花储备线以上的公共库存</small></div><button class="cc-close" id="campaign-vault-close" type="button" aria-label="关闭金库与储备">\u2715</button></header>'
        + '<div class="cc-vault-bodies">'
        + '<div class="cc-vault-pane" data-vault-pane="gold">'
        + '<p class="cc-vault-pane-title">英雄金库</p>'
        + '<div class="cc-vault-balances"><div><span>公共金</span><b id="campaign-vault-public">0</b></div><div class="is-vault"><span>金库</span><b id="campaign-vault-gold-big">0</b></div></div>'
        + '<p class="cc-vault-note">工人运回的金币按比例直接进入金库；城主只花公共金。你修箭塔、雇佣兵、市场、分点招兵时优先用金库。</p>'
        + '<label class="cc-vault-ratio">存入比例 <b id="campaign-vault-ratio-label">20%</b>'
        + '<input id="campaign-vault-slider" type="range" min="0" max="100" step="10" value="20" aria-label="工人金存入金库的比例"></label>'
        + '<div class="cc-vault-presets">'
        + '<button type="button" data-vault-ratio="0">全留公共</button><button type="button" data-vault-ratio="20">存 20%</button><button type="button" data-vault-ratio="50">存 50%</button><button type="button" data-vault-ratio="100">全存金库</button>'
        + '</div>'
        + '<p class="cc-vault-foot" id="campaign-vault-foot">当前每笔工人金约 20% 入金库。</p>'
        + '</div>'
        + '<div class="cc-vault-pane" data-vault-pane="reserve">'
        + '<p class="cc-vault-pane-title">城主储备</p>'
        + '<p class="cc-vault-note">城主只花储备线以上的公共库存；0 = 不设。你的主动花费不受影响，仍可动用金库与公共库存。</p>'
        + '<div class="cc-reserve-grid">' + RESERVE_RES.map(reserveRow).join('') + '</div>'
        + '<label class="cc-reserve-pause"><input id="campaign-reserve-pause" type="checkbox"><span><b>暂停城主自动花费</b><small>新的训练/招工/发展先停下；在建与你的命令照常</small></span></label>'
        + '<p class="cc-vault-foot" id="campaign-reserve-foot">城主：正常花费 · 储备线内不可动用。</p>'
        + '</div></div>'
        + '</section></div>'
        + '<div class="cc-context-tip" id="campaign-context-tip" role="status" aria-live="polite" hidden>'
        + '<div class="cc-context-art" id="campaign-context-art" aria-hidden="true"></div>'
        + '<div class="cc-context-copy"><b id="campaign-context-title"></b><p id="campaign-context-text"></p></div>'
        + '<button class="cc-context-close" id="campaign-context-close" type="button" aria-label="关闭提示">知道了</button></div>'
        + '<p class="cc-feedback" id="campaign-feedback"></p>'
        + '<div class="cc-sketch-foot" id="campaign-sketch-foot" aria-label="装备与战场功能">'
        + '<div class="cc-sketch-gear-inline">' + GEAR + '</div>'
        + '<nav class="cc-dock cc-sketch-dock" id="campaign-dock" aria-label="战场功能">' + dock + '</nav></div>'
        + POINT_MENU + '</section>';
}

export function resultMarkup() {
    return '<section class="cc-result" id="campaign-result" hidden>'
        + '<button class="cc-result-skip" id="campaign-result-skip" type="button">跳过</button>'
        + '<span class="cc-result-crest" aria-hidden="true">♛</span>'
        + '<h2 id="campaign-result-title">战役结束</h2>'
        + '<p class="cc-result-cause" id="campaign-result-cause"></p>'
        + '<ul class="cc-result-list" id="campaign-result-list"></ul>'
        + '<div class="cc-list cc-result-ledger" id="campaign-result-ledger"></div>'
        + '<div class="cc-result-actions">'
        + '<button class="cc-primary" id="campaign-result-next" type="button">回大厅选下一关</button>'
        + '<button class="cc-ghost" id="campaign-result-retry" type="button">再来一次</button>'
        + '<button class="cc-ghost" id="campaign-result-hall" type="button">返回大厅</button></div></section>';
}

export function campaignMarkup() {
    return hallMarkup() + hudMarkup() + resultMarkup();
}
