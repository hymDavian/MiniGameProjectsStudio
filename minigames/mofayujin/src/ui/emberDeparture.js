import { h, p, button, image, number, list, find, level, describe, definitionImage, homeAction } from './emberParts.js';
import { POINTS, heroes, heroArt, heroState, ownedHero, moduleDefinitions, modules, moduleKind, pointState, homeState, homeButton, homeRead } from './emberHomeData.js';

// Coordinates belong to the tightly cropped 1427 × 998 image plane, never the viewport.
const MAP_SIZE = { width: 1427, height: 998 };
const LANDMARKS = { ruins: [20, 76], forest: [18, 25], library: [49, 24], rift: [50, 72], crypt: [30, 80] };
const JOURNEY_RULES = '首次远行：点一块战场空地 → 点塔卡建造 → 开始防守 → 采集收工 → 撤离回塔升级。\n\n仅塔内成长会记入营地纪事。本趟不在途中记事；若中途离场，当趟进度将遗失。\n\n带的模块越多，留给战利品的空间越少。模块按件选择，不会自动替换英雄或装入模块。已部署模块撤离即报废，拆塔也不会还原模块；未部署模块成功撤离可带回。';

function finite(value) { return typeof value === 'number' && Number.isFinite(value); }
function mapPlaneStyle(ui) {
  // Read the existing safe body only; render never changes layout or installs listeners.
  // The host refreshes its view on resize. Pixel dimensions avoid aspect-ratio/min()
  // dependencies in Chrome 60 while keeping pins and pixels in exactly one rectangle.
  const body = ui.root?.querySelector?.('.em-home-body');
  const safe = ui.root?.querySelector?.('.em-safe');
  const width = body?.clientWidth || safe?.clientWidth || ui.host?.clientWidth || MAP_SIZE.width;
  const height = body?.clientHeight || Math.max(1, (safe?.clientHeight || ui.host?.clientHeight || MAP_SIZE.height + 48) - 48);
  const scale = Math.min(width / MAP_SIZE.width, height / MAP_SIZE.height);
  return { width: MAP_SIZE.width * scale + 'px', height: MAP_SIZE.height * scale + 'px' };
}
function points(view) { return POINTS.map(base => ({ ...base, ...(find(view.catalog?.points, base.id) || {}) })); }
function selectedHero(view) { return heroes(view).find(def => def.id === (view.selectedHero || view.profile?.selectedHero)); }
function moduleSize(item, def) {
  const value = def.slots ?? def.size ?? item.slots;
  return finite(value) && value >= 0 ? value : null;
}
function packing(view) {
  const loadout = Array.isArray(view.loadout) ? view.loadout : [];
  const items = modules(view);
  const definitions = moduleDefinitions(view);
  const sizes = loadout.map(id => {
    const item = items.find(entry => entry.id === id);
    return item ? moduleSize(item, find(definitions, moduleKind(item)) || item) : null;
  });
  const used = finite(view.loadoutUsed) ? view.loadoutUsed : sizes.every(finite) ? sizes.reduce((sum, value) => sum + value, 0) : null;
  const capacity = finite(view.stats?.capacity) ? view.stats.capacity : null;
  const remaining = finite(capacity) && finite(used) ? capacity - used : null;
  return { loadout, items, definitions, capacity, used, remaining };
}
function cannotDepart(view, point, pack) {
  const state = pointState(view, point);
  const hero = selectedHero(view);
  if (view.busy) return '正在准备，请稍候';
  if (!state.unlocked) return state.reason || '该点位尚未解锁';
  if (view.assetReady === false || view.ready === false) return '远行资源尚未就绪';
  if (!hero || !ownedHero(view, hero.id)) return '请先选择已招募的英雄';
  if (finite(pack.remaining) && pack.remaining < 0) return '戒指超载，请先调整行囊';
  return '';
}
function capacityText(pack) {
  return '戒指 ' + number(pack.used) + ' / ' + number(pack.capacity) + ' 格 · 战利品余位 ' + (finite(pack.remaining) ? number(Math.max(0, pack.remaining)) : '—') + ' 格';
}
function landmark(view, point, open) {
  const state = pointState(view, point);
  const selected = open && view.selectedPoint === point.id;
  const [x, y] = LANDMARKS[point.id];
  const node = button('point-' + point.id, [
    h('span', 'pulse', { class: 'em-departure-pin-pulse', 'aria-hidden': 'true' }, []),
    h('span', 'halo', { class: 'em-departure-pin-halo', 'aria-hidden': 'true' }, []),
    h('span', 'core', { class: 'em-departure-pin-core', 'aria-hidden': 'true' }, [state.unlocked ? '◆' : '◇']),
    h('span', 'label', { class: 'em-departure-pin-label' }, [point.name, h('small', 'status', {}, [state.unlocked ? '可探索' : '未解锁 · 查看条件'])])
  ], 'selectPoint', { id: point.id }, {
    class: 'em-departure-pin em-departure-pin-' + point.id + (state.unlocked ? '' : ' is-locked') + (selected ? ' is-selected' : ''),
    selected, ariaLabel: point.name + (state.unlocked ? '，查看关卡与整备' : '，未解锁，查看解锁条件')
  });
  node.attrs.style = { left: x + '%', top: y + '%' };
  node.attrs['data-point-id'] = point.id;
  node.attrs['data-locked'] = String(!state.unlocked);
  node.attrs['aria-controls'] = 'ember-departure-panel';
  node.attrs['aria-expanded'] = String(selected);
  return node;
}
function destinationPanel(ui, view, point, pack) {
  const state = pointState(view, point);
  const hero = selectedHero(view);
  const reason = cannotDepart(view, point, pack);
  return h('aside', 'destination-panel', {
    id: 'ember-departure-panel', class: 'em-departure-panel', 'data-ui-id': 'departure-panel', 'aria-label': point.name + '远行整备'
  }, [
    h('header', 'heading', { class: 'em-departure-panel-head' }, [
      h('div', 'titles', {}, [p('eyebrow', state.unlocked ? '目的地 · 已开放' : '目的地 · 尚未解锁', 'em-departure-eyebrow'), h('h2', 'name', { class: 'em-departure-name' }, [point.name])]),
      homeButton('departure-panel-close', '×', { departureOpen: false, departureSheet: '' }, { class: 'em-departure-close', ariaLabel: '收起关卡整备，继续查看地图' })
    ]),
    h('div', 'preview-card', { class: 'em-departure-preview-card' }, [
      image(ui, 'env_' + point.id, point.name + '原场景预览', 'em-departure-preview'),
      h('div', 'introduction', { class: 'em-departure-intro-row' }, [
        p('description', describe(point), 'em-departure-intro'),
        homeButton('departure-info-open', '说明', { departureInfoOpen: true, departureInfo: 'point' }, { class: 'em-departure-text-button', ariaLabel: '查看' + point.name + '完整介绍、解锁及远行规则' })
      ])
    ]),
    h('div', 'preparation', { class: 'em-departure-prep-row' }, [
      homeButton('departure-hero-open', [h('strong', 'label', {}, ['出战英雄']), h('small', 'value', {}, [hero?.name || '请选择英雄'])], { departureSheet: 'hero' }, { class: 'em-departure-prep-button', ariaLabel: '整备出战英雄，当前' + (hero?.name || '尚未选择') }),
      homeButton('departure-modules-open', [h('strong', 'label', {}, ['行囊与戒指']), h('small', 'value', {}, [pack.loadout.length + ' 件 · 余 ' + (finite(pack.remaining) ? number(Math.max(0, pack.remaining)) : '—') + ' 格'])], { departureSheet: 'modules' }, { class: 'em-departure-prep-button', ariaLabel: '整备行囊与戒指，' + capacityText(pack) })
    ]),
    p('capacity', capacityText(pack), 'em-departure-capacity'),
    p('departure-status', state.unlocked ? (reason || '整备完毕后，踏入余烬。') : '未解锁 · 点击说明查看条件', 'em-departure-status' + (reason ? ' is-warning' : '')),
    button('start-run', view.busy ? '正在准备…' : state.unlocked ? '踏入余烬 · 出发' : '尚未解锁', 'startRun', {}, { primary: true, class: 'em-departure-start', disabled: !!reason, reason })
  ]);
}
function sheetShell(id, heading, content, className = '') {
  const close = id === 'info' ? { departureInfoOpen: false } : { departureSheet: '' };
  return h('section', 'departure-sheet-' + id, { class: 'em-departure-sheet-layer', 'data-ui-id': 'departure-' + id + '-sheet' }, [
    homeButton('departure-sheet-backdrop', '返回地图整备', close, { class: 'em-departure-sheet-backdrop', ariaLabel: '关闭' + heading }),
    h('section', 'sheet', { class: 'em-departure-sheet ' + className, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'departure-sheet-heading' }, [
      h('header', 'heading', { class: 'em-departure-sheet-head' }, [h('h2', 'title', { id: 'departure-sheet-heading' }, [heading]), homeButton('departure-sheet-close', '×', close, { class: 'em-departure-close', ariaLabel: '关闭' + heading })]),
      ...content
    ])
  ]);
}
function heroSheet(ui, view) {
  const defs = heroes(view);
  const chosen = selectedHero(view);
  return sheetShell('hero', '选择出战英雄 · 左右滑动', [
    h('div', 'heroes', { class: 'em-departure-heroes', 'data-ui-id': 'departure-hero-list', 'data-scroll-kind': 'hero-cards', tabindex: '0', role: 'region', 'aria-label': '英雄卡列表，可左右滑动，点击已招募英雄出战' }, defs.map((def, index) => {
      const owned = ownedHero(view, def.id);
      return button('hero-select-' + def.id, [
        image(ui, def.portraitAsset || 'hero_' + heroArt(def, index) + '_portrait', def.name + '完整立绘', 'em-departure-hero-avatar'),
        h('strong', 'name', {}, [def.name]),
        h('small', 'state', {}, [owned ? '等级 ' + number(level(heroState(view, def.id)) || 1) + (chosen?.id === def.id ? ' · 出战中' : ' · 点击出战') : '尚未招募'])
      ], 'selectHero', { id: def.id }, { class: 'em-departure-hero-choice', disabled: !owned || !!view.busy, selected: chosen?.id === def.id, ariaLabel: def.name + (owned ? '，选择出战' : '，尚未招募') });
    })),
    h('footer', 'hero-footer', { class: 'em-departure-hero-footer' }, [
      p('chosen', '当前出战：' + (chosen?.name || '尚未选择'), 'em-departure-sheet-note'),
      chosen ? homeRead('departure-hero-description', chosen.name, describe(chosen) + (chosen.skill ? '\n主动技能：' + chosen.skill : '') + (chosen.skillCooldown ? '\n技能冷却：' + chosen.skillCooldown + ' 秒' : '') + '\n\n选择英雄不会更改已携带模块。') : null,
      homeButton('departure-hero-done', '完成整备', { departureSheet: '' }, { primary: true, class: 'em-departure-sheet-done' })
    ])
  ], 'em-departure-hero-sheet');
}
function moduleSheet(ui, view, pack) {
  return sheetShell('modules', '行囊与戒指', [
    h('div', 'capacity', { class: 'em-departure-bag-summary' }, [
      p('total', '实际容量 ' + number(pack.capacity) + ' 格 · 已装入 ' + number(pack.used) + ' 格', 'em-departure-sheet-note'),
      p('remaining', finite(pack.remaining) && pack.remaining < 0 ? '已超出容量 ' + number(-pack.remaining) + ' 格，请取消部分模块。' : '为战利品保留 ' + (finite(pack.remaining) ? number(pack.remaining) : '—') + ' 格', 'em-departure-bag-space'),
      p('rule', '模块按件携带；部署即报废，未部署模块成功撤离可带回。', 'em-departure-two-lines')
    ]),
    h('div', 'inventory', { class: 'em-home-bag-list em-departure-bag-list', 'data-ui-id': 'departure-module-inventory', 'data-scroll-kind': 'inventory', tabindex: '0', role: 'region', 'aria-label': '仓库中的模块，可上下滚动' }, pack.items.length ? pack.items.map(item => {
      const kind = moduleKind(item);
      const def = find(pack.definitions, kind) || item;
      const size = moduleSize(item, def);
      const selected = pack.loadout.includes(item.id);
      const full = !selected && finite(pack.remaining) && finite(size) && size > pack.remaining;
      return h('article', 'instance-' + item.id, { class: 'em-departure-module-row' + (selected ? ' is-selected' : ''), 'data-module-instance': item.id }, [
        image(ui, definitionImage(def, 'module_icon_' + kind), '', 'em-departure-module-icon'),
        h('div', 'identity', { class: 'em-departure-module-identity' }, [h('h3', 'name', {}, [def.name || '预置模块']), p('slots', '占用 ' + number(size) + ' 格' + (selected ? ' · 已携带' : full ? ' · 余位不足' : ''), 'em-departure-instance')]),
        button('module-' + item.id, selected ? '取消携带' : '装入戒指', 'toggleModule', { id: item.id }, { class: 'em-departure-module-toggle', disabled: !!view.busy || full, selected, reason: full ? '戒指剩余空间不足，可先取消其他模块' : '' })
      ]);
    }) : [p('empty', '尚无预置模块。前往地下工坊制造；不带模块也可出发。', 'em-departure-empty')]),
    h('footer', 'footer', { class: 'em-departure-bag-footer' }, [homeRead('departure-module-rules', '行囊与戒指规则', JOURNEY_RULES), homeButton('departure-modules-done', '完成整备', { departureSheet: '' }, { primary: true })])
  ], 'em-departure-modules-sheet');
}
function affixText(view) {
  const today = list(view.todayAffixes || view.dailyAffixes || view.catalog?.todayAffixes);
  return today.length ? today.map(item => {
    const def = typeof item === 'string' ? find(view.catalog?.affixes, item) || { id: item } : item;
    return (def.name || def.id || '魔潮词缀') + (describe(def) ? '：' + describe(def) : '');
  }).join('\n\n') : view.todayAffixMessage || '今日词缀池尚未就绪，普通出发不受影响。';
}
function infoSheet(ui, view, home, allPoints, point, pack) {
  const tab = ['point', 'daily', 'rules'].includes(home.departureInfo) ? home.departureInfo : 'point';
  const rift = allPoints.find(def => def.id === 'rift');
  const dailyReason = cannotDepart(view, rift, pack) || (view.daily?.used ? '今日已进入每日裂隙' : !view.service?.dailyReady ? '每日裂隙需待营地历书与每日传讯就绪' : '');
  const content = tab === 'point' ? [
    h('h3', 'point-heading', {}, [point.name]), p('full-description', describe(point), 'em-departure-reading'),
    h('h3', 'unlock-heading', { class: 'em-departure-reading-title' }, ['诸境开放与解锁']),
    ...allPoints.map(def => {
      const state = pointState(view, def);
      return h('section', 'unlock-' + def.id, { class: 'em-departure-unlock' }, [h('h3', 'name', {}, [def.name + (state.unlocked ? ' · 已开放' : ' · 未解锁')]), p('condition', state.unlocked ? '可在地图选择此地远行。' : state.reason || '尚未满足解锁条件', 'em-departure-reading'), !state.unlocked ? homeAction(ui, view, 'unlock-' + def.id, '解锁' + def.name, { type: 'unlock', id: def.id }, def.unlockCost, { namespace: 'unlock', reason: state.reason }) : null]);
    })
  ] : tab === 'daily' ? [
    h('h3', 'daily-title', {}, ['每日裂隙']),
    p('daily-state', view.daily?.used ? '今日已进入，每日机会已使用。' : view.service?.dailyReady ? view.daily?.message || '每日一次，沿用当日历书卜定的路线。' : '暂未开放：需解锁裂隙并待营地历书与每日传讯就绪。', 'em-departure-reading'),
    p('daily-lock', pointState(view, rift).unlocked ? '沿用当前英雄与行囊，不会替你更换整备。' : '裂隙解锁条件：' + pointState(view, rift).reason, 'em-departure-reading'),
    p('daily-save-rule', '仅塔内成长会记入营地纪事，本趟不在途中记事；中途离场会遗失当趟进度。', 'em-departure-reading'),
    h('h3', 'today-title', { class: 'em-departure-reading-title' }, ['今日词缀池']), p('today-affixes', affixText(view), 'em-departure-reading')
  ] : [
    h('h3', 'journey-title', {}, ['远行与离场说明']), p('no-run-save', JOURNEY_RULES, 'em-departure-reading'),
    h('h3', 'affixes-title', { class: 'em-departure-reading-title' }, ['今日词缀池']), p('affixes', affixText(view), 'em-departure-reading')
  ];
  return sheetShell('info', '远行说明', [
    h('nav', 'tabs', { class: 'em-departure-info-tabs', 'aria-label': '分级远行说明' }, [['point', '关卡与解锁'], ['daily', '每日裂隙'], ['rules', '词缀与规则']].map(([id, label]) => homeButton('departure-info-' + id, label, { departureInfo: id }, { selected: tab === id }))),
    h('div', 'reading-' + tab, { class: 'em-departure-info-scroll', 'data-scroll-kind': 'reading', tabindex: '0', role: 'region', 'aria-label': { point: '关卡详细介绍与诸境解锁', daily: '每日裂隙说明与今日词缀', rules: '远行规则与离场说明' }[tab] }, content),
    tab === 'daily' ? button('daily-rift-enter', view.daily?.used ? '今日已进入' : '进入每日裂隙', 'startRun', { daily: true }, { primary: true, class: 'em-departure-sheet-done', disabled: !!dailyReason, reason: dailyReason }) : homeButton('departure-info-done', '返回整备', { departureInfoOpen: false }, { primary: true, class: 'em-departure-sheet-done' })
  ], 'em-departure-info-sheet');
}

/** Presentation only. Local sheets never write profiles or silently alter the loadout. */
export function departureView(ui, view) {
  const home = homeState(ui);
  const allPoints = points(view);
  const current = allPoints.find(def => def.id === view.selectedPoint) || allPoints[0];
  const pack = packing(view);
  const mapUrl = ui.assetUrl('departure_world_map');
  const open = !!home.departureOpen;
  return h('section', 'departure', { class: 'em-departure' + (open ? ' has-panel' : ''), 'data-ui-id': 'departure-map', 'aria-label': '余烬诸境远行地图' }, [
    h('div', 'map-stage', { class: 'em-departure-map-stage', style: mapPlaneStyle(ui), 'data-map-width': MAP_SIZE.width, 'data-map-height': MAP_SIZE.height }, [
      mapUrl ? h('img', 'map', { src: mapUrl, width: MAP_SIZE.width, height: MAP_SIZE.height, alt: '晶矿废墟、腐化森林、古代书库、裂隙与地下石室的远行地图', class: 'em-departure-map-image', draggable: 'false', 'data-asset-id': 'departure_world_map' }, []) : h('div', 'map-pending', { class: 'em-departure-map-pending', role: 'img', 'aria-label': '远行地图底图加载中' }, []),
      h('div', 'map-shade', { class: 'em-departure-map-shade', 'aria-hidden': 'true' }, []),
      h('nav', 'landmarks', { class: 'em-departure-landmarks', 'aria-label': '诸境地标' }, allPoints.map(def => landmark(view, def, open)))
    ]),
    h('div', 'map-caption', { class: 'em-departure-map-caption' }, [p('eyebrow', '余烬诸境', 'em-departure-eyebrow'), h('h2', 'title', {}, ['选择下一站']), p('hint', '轻触地标，查看此地与远行整备。', 'em-departure-caption-note')]),
    !open ? h('aside', 'map-idle', { class: 'em-departure-idle' }, [p('idle-heading', '远行，从此刻开始', 'em-departure-idle-title'), p('idle-note', '选择一处地标，再决定如何出发。', 'em-departure-caption-note'), homeButton('departure-map-rules', '区域解锁 · 每日裂隙 · 远行说明', { departureInfoOpen: true, departureInfo: 'point' }, { class: 'em-departure-map-help' })]) : null,
    open ? destinationPanel(ui, view, current, pack) : null,
    home.departureInfoOpen ? infoSheet(ui, view, home, allPoints, current, pack) : home.departureSheet === 'hero' ? heroSheet(ui, view, home) : home.departureSheet === 'modules' ? moduleSheet(ui, view, pack) : null
  ]);
}
