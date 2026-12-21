import { h, p, button, image, number, list, find, materials, costText, ring, stability, catalog, describe, definitionImage, meter, materialIcon, MATERIAL_NAMES } from './emberParts.js';
import { towerSpecializations } from '../systems/defense/tower.js';
import { tutorialStep } from '../systems/run/index.js';

const TOWERS = [['arrow', '箭塔'], ['frost', '冰霜塔'], ['cannon', '炮塔'], ['repair', '修理塔'], ['amp', '采集增幅塔'], ['sorcery', '法术塔']];
// 首局教学只展开主力箭塔；其余塔种第二趟起再开放，避免一上来五种概念压给新手。
const STARTER_TOWERS = ['arrow'];
const ROLES = { damage:'单体 · 对空', control:'魔法 · 减速', area:'地面 · 群攻', repair:'设施 · 修复', harvest:'采集 · 增幅' };
// 地面工事：墙改路 + 三类陷阱。第二趟起随塔坞一起开放，首局教学保持纯粹。
const FORTIFY = [
  { key: 'wall', kind: 'fortify:wall', name: '墙壁', role: '阻挡 · 改路', glyph: '墙', tip: '在格子上铺墙，配合岩石让敌人绕路；封死时敌人会拆墙开路' },
  { key: 'damage', kind: 'fortify:damage', name: '伤害陷阱', role: '爆发 · 魔法', glyph: '伤', tip: '敌人踩中瞬间造成无视护甲魔法伤害，可对空' },
  { key: 'slow', kind: 'fortify:slow', name: '减速陷阱', role: '控场 · 减速', glyph: '缓', tip: '大幅减缓范围内地面敌人，延长其在塔射界内的停留' },
  { key: 'root', kind: 'fortify:root', name: '定身陷阱', role: '硬控 · 定身', glyph: '定', tip: '短时间完全锁住地面敌人；精英减时，飞行免疫' }
];
function fortifyDef(view, key) {
  const f = view.catalog && view.catalog.balance && view.catalog.balance.fortify || {};
  if (key === 'wall') return f.wall || {};
  return (f.traps || {})[key] || {};
}
/** 首局（runs=0）只展示推荐塔种；其余塔种返回空列表。 */
function visibleTowers(view) {
  const run = view.run;
  if (run && run.firstWindowOnlyExtract) return TOWERS.filter(([kind]) => STARTER_TOWERS.includes(kind));
  return TOWERS;
}
export function towerDefinition(view, kind) {
  return find(catalog(view, 'towers'), kind) || { id: kind, name: (TOWERS.find(x => x[0] === kind) || [kind, '防御塔'])[1] };
}
function towerCost(view, kind, operation = 'build', tower) {
  const quotes = view.defenseQuotes || {};
  const q = quotes[operation + ':' + (tower ? tower.slotId : kind)] || quotes[kind];
  if (q) return q.cost || q;
  const def = towerDefinition(view, kind);
  return operation === 'upgrade' ? def.levels && def.levels[tower && tower.level || 1] && def.levels[tower && tower.level || 1].cost || def.upgradeCosts && def.upgradeCosts[(tower && tower.level || 1) - 1] : def.levels && def.levels[0] && def.levels[0].cost || def.cost || def.buildCost;
}
function insufficient(view, cost) {
  if (!cost || typeof cost !== 'object') return true;
  const available = view.run && view.run.temporary || {};
  return Object.keys(cost).some(id => typeof cost[id] === 'number' && (available[id] || 0) < cost[id]);
}
function shortTowerName(def, name) {
  return (def.name || name).replace(/防御塔|采集增幅塔/, m => m === '采集增幅塔' ? '增幅' : m);
}
function selectedSlot(view) { return view.selectedSlot && typeof view.selectedSlot === 'object' ? view.selectedSlot.id : view.selectedSlot; }
function canEdit(view) {
  return ['prepare', 'defense', 'extractDefense'].includes(view.run.phase) && view.run.heroPresent !== false && !view.paused && !view.busy;
}

/** Only critical state stays on screen; the world itself is the object picker. */
export function hud(ui, view, key = 'hud') {
  const run = view.run || {}, core = run.core || {}, pack = view.pack || {};
  const status = view.battleStatus || {};
  const phaseLabel = run.phase === 'prepare' ? '布防' : run.phase === 'extractDefense' ? '撤离 ' + number(status.extractSeconds) + '秒' : '远行';
  return h('header', key, { class: 'em-scene-hud', 'data-ui-id': 'battle-hud' }, [
    h('div', 'health', { class: 'em-hud-chip em-core-chip' }, [
      h('span', 'game-status', { class: 'em-scene-phase', 'data-ui-id': 'game-status' }, [phaseLabel]),
      meter('core', '法核', core.hp, core.maxHp)
    ]),
    h('div', 'progress', { class: 'em-hud-chip em-wave-chip' }, [
      h('span', 'depth', {}, ['深度 ' + number(run.depth)]),
      h('span', 'wave', {}, [run.phase === 'extractDefense' ? '守住撤离' : '第 ' + number(run.waveIndex) + ' 波']),
      h('span', 'tower-count', { 'data-ui-id': 'tower-count', class: 'em-sr-only' }, ['防线 ' + (run.towers || []).length + ' 座'])
    ]),
    h('div', 'ring', { class: 'em-hud-chip em-ring-chip' }, [image(ui, 'ui_icon_ring', '', 'em-tiny-icon'), number(pack.used) + '/' + number(pack.capacity !== undefined ? pack.capacity : view.stats && view.stats.capacity)]),
    h('div', 'income', { class: 'em-hud-chip em-income-chip', 'data-ui-id': 'harvest-income', 'aria-label': '本趟已采集收益' }, [
      h('span', 'income-label', { class: 'em-income-label' }, ['收益']),
      ...['metal', 'wood', 'herb', 'crystal'].map(id => h('span', id, { class: 'em-income-currency', 'data-ui-id': 'harvest-income-' + id }, [
        image(ui, materialIcon(id), '', 'em-tiny-icon'),
        h('span', 'amount', { class: 'em-income-amount' }, [number((run.cargo && run.cargo.materials && run.cargo.materials[id]) || 0)])
      ]))
    ]),
    status.hasNextWave ? h('div', 'next-wave', { class: 'em-hud-chip em-next-wave-chip', 'data-ui-id': 'next-wave-chip' }, [
      h('span', 'scale', { class: 'em-next-wave-scale' }, ['下波 ' + (status.nextWaveThreat || '—')]),
      h('span', 'wait', { class: 'em-next-wave-wait' }, [run.phase === 'prepare' ? '点击开始防守' : status.nextWaveSeconds > 0 ? number(status.nextWaveSeconds) + '秒后来袭' : '即将来袭'])
    ]) : run.phase === 'defense' ? h('div', 'next-wave', { class: 'em-hud-chip em-next-wave-chip is-final', 'data-ui-id': 'next-wave-chip' }, [
      h('span', 'scale', { class: 'em-next-wave-scale' }, ['当前末波']),
      h('span', 'wait', { class: 'em-next-wave-wait' }, [
        status.aliveEnemies + status.pendingEnemies > 0
          ? '剩余 ' + number(status.aliveEnemies + status.pendingEnemies) + ' 敌'
          : status.activeHarvestPct !== null && status.activeHarvestPct !== undefined
            ? '采集中 ' + number(status.activeHarvestPct) + '%（满即收工）'
            : '即将收工'
      ])
    ]) : null,
    h('div', 'actions', { class: 'em-scene-tools' }, [
      button('battle-settings', [image(ui, 'ui_icon_settings', '', 'em-tiny-icon')], null, {}, { local: 'settings', class: 'em-scene-icon', ariaLabel: '设置' }),
      button('battle-speed', number(view.speed || 1) + '×', 'speed', {}, {
        class: 'em-scene-icon em-scene-speed' + ((view.speed || 1) > 1 ? ' is-fast' : ''),
        ariaLabel: '切换战斗速度，当前 ' + number(view.speed || 1) + ' 倍',
        reason: '点击在 1 / 2 / 3 倍速之间循环'
      }),
      button('pause', [image(ui, 'ui_icon_pause', '', 'em-tiny-icon')], 'pause', {}, { disabled: !!view.busy, class: 'em-scene-icon', ariaLabel: '暂停远行' })
    ])
  ]);
}

/** Full-bleed world, object-anchored menus and a small right-edge action column. */
export function battle(ui, view) {
  const run = view.run, editable = canEdit(view), tray = ui.local.battlePanel || '';
  const tutorial = tutorialStep(run);
  const status = view.battleStatus || {};
  const seconds = status.skillCooldownSeconds === undefined ? Math.ceil(Math.max(0,run.skillCooldown || 0)/60) : status.skillCooldownSeconds;
  const target = '';
  const dragKind = view.dragPreview && view.dragPreview.kind;
  const dragCost = dragKind ? (towerCost(view, dragKind) || {}) : {};
  const hasEnemyTarget = (run.enemies || []).some(enemy => enemy.hp > 0 && !enemy.dying);
  const hasRepairTarget = [run.core, ...(run.collectors || []), ...(run.towers || [])].some(target => target && target.hp > 0 && (target.hp < target.maxHp || target.corrosion > 0));
  const hasOpenCollector = (run.collectors || []).some(site => site && site.hp > 0 && !site.closed);
  return h('section', 'defense', { class: 'em-screen em-scene-first', 'data-ui-id': 'defense-screen', 'data-tray': tray || 'closed' }, [
    hud(ui, view),
    tutorial ? h('div','tutorial-step',{class:'em-tutorial-step','data-ui-id':'tutorial-step',role:'status','aria-label':'首局引导'},[
      h('span','badge',{class:'em-tutorial-badge'},[number(tutorial.index)]),
      h('div','copy',{class:'em-tutorial-copy'},[
        h('strong','title',{class:'em-tutorial-title'},[tutorial.title]),
        p('hint',tutorial.hint,'em-tutorial-hint')
      ])
    ]) : null,
    h('div', 'battle-space', { class: 'em-battle-space em-scene-window', 'data-ui-id': 'scene-window', 'aria-label': '战场操作区域' }, []),
    h('div','battle-wallet',{class:'em-battle-wallet'+(dragKind ? ' is-previewing' : ''),'data-ui-id':'battle-wallet','aria-label':'当前可用于建塔的局内补给与区域状态'},[
      h('span','label',{class:'em-wallet-label'},['补给']),
      ...['metal','wood','herb','crystal'].map(id=>{
        const current = run.temporary[id] || 0;
        const delta = dragCost[id] || 0;
        const after = current - delta;
        return h('span',id,{class:'em-battle-currency'+(delta > 0 ? (after < 0 ? ' is-short' : ' is-deduct') : ''),'aria-label':MATERIAL_NAMES[id]+' '+number(current)},[
          image(ui,materialIcon(id),'','em-tiny-icon'),
          h('span','amount',{'data-ui-id':'battle-material-'+id},[number(current)]),
          delta > 0 ? h('span','delta',{class:'em-currency-delta'},['-' + number(delta) + '→' + number(after)]) : null
        ]);
      }),
      ...(run.zonesEnabled && Array.isArray(run.zones) ? [h('span', 'zone-badges', { class: 'em-zone-badges', title: '全部采集区同时开采，点击可查看各区进度' }, run.zones.map(z => {
        const col = (run.collectors || []).find(c => c.id === z.collectorId);
        const pct = col ? Math.round(Math.max(0, Math.min(1, col.progress || 0)) * 100) : 0;
        const tag = col?.hp <= 0 ? '毁' : col?.closed ? '封' : col?.threatened ? '危' : '采' + pct + '%';
        return button('zone-chip-' + z.id, z.name.slice(0, 2) + '·' + tag, 'selectCollector', { collectorId: z.collectorId }, { class: 'em-zone-chip' + (z.active && col && !col.closed && col.hp > 0 ? ' is-active' : '') + (col?.threatened ? ' is-warn' : ''), disabled: !!view.busy, reason: '点击查看此采集区进度' });
      }))] : [])
    ]),
    (run.phase === 'defense' || run.phase === 'extractDefense') ? h('nav','edge-actions',{class:'em-edge-actions','aria-label':'即时战场操作'},[
      button('skill', [image(ui, 'ui_icon_skill', '', 'em-tiny-icon'), seconds > 0 ? number(seconds) + '秒' : (run.hero?.resting ? '休整中' : '技能')], 'skill', {}, { disabled: !editable || run.skillCooldown > 0 || run.hero?.resting || !hasEnemyTarget, class: 'em-scene-button', ariaLabel:seconds>0 ? '技能冷却剩余'+seconds+'秒' : '释放英雄主动攻击技能（需场上存在敌人）', reason: !hasEnemyTarget ? '当前场上无敌人，敌人出现后即可释放' : run.hero?.resting ? '英雄休整中暂不可用' : '立即对场内敌人释放英雄技能' }),
      button('repair', [image(ui, 'ui_icon_repair', '', 'em-tiny-icon'), run.repairUsed ? '已手修' : '手修'], 'repair', {}, { disabled: !editable || run.repairUsed || !hasRepairTarget, class:'em-scene-button', reason: !hasRepairTarget ? '当前所有建筑满血，无需修理' : '本批一次手动抢修受损法核/采集器/防御塔，费用：'+costText(view.catalog.balance.repairCost) }),
      run.phase === 'defense' && hasOpenCollector ? button('manual-close', '结束本批', 'close', {}, { disabled: !editable, class:'em-scene-button', reason:'封存全部未收工采集器并准备进入下阶段；需等残敌清完后才会弹出下一层选择' }) : null,
      run.phase === 'defense' ? button('request-extract', '停采撤离', null, {}, { local: 'openExtractConfirm', disabled: !editable, class:'em-scene-button', reason:'预览当前货物与撤离代价后再确认撤离' }) : null
    ]) : null,
    h('footer', 'scene-controls', { class: 'em-scene-controls' }, [
      h('div', 'left', { class: 'em-scene-cluster em-dock-towers', 'data-ui-id': 'dock-towers', 'aria-label': '防御塔快捷栏：卡片展示造价与数值，点击查看详情，拖放直接建造' }, [
        ...visibleTowers(view).map(([kind, name]) => dockTowerCard(ui, view, kind, name, ui.local.towerPopover === kind)),
        ...(run.firstWindowOnlyExtract ? [] : FORTIFY.map(item => dockFortifyCard(ui, view, item)))
      ]),
      ui.local.battleFeedback ? h('div','battle-feedback',{class:'em-scene-hint em-battle-feedback',role:'status','aria-live':'polite'},[ui.local.battleFeedback]) : null,
      h('div', 'right', { class: 'em-scene-cluster' }, [
        run.zonesEnabled && (run.mapMechanic || (run.heroAnchors && run.heroAnchors.length)) ? button('battle-gate', run.mapMechanic ? '机关' : '驻守', null, {}, { local: 'battleGate', selected: tray === 'gate', class: 'em-scene-button' }) : null,
        button('battle-info', '本趟', null, {}, { local: 'battleInfo', selected: tray === 'info', class: 'em-scene-button' }),
        run.phase === 'prepare' ? button('start-defense', '开始防守', 'startDefense', {}, { primary: true, disabled: !editable || !run.towers.some(tower=>tower.hp>0), class: 'em-scene-button' }) : null,
        button('battle-more', '策略', null, {}, { local: 'battleTools', selected: tray === 'tools', class: 'em-scene-button', ariaLabel:'预测、护符与收工规则' })
      ])
    ]),
    ui.local.towerPopover ? towerPopover(ui, view, ui.local.towerPopover) : null,
    tray ? objectMenu(ui,view,tray) : null
  ]);
}

/** 工事卡：墙/陷阱，复用塔卡骨架，图标用字形（无专用美术），拖到战场格子放置。 */
function dockFortifyCard(ui, view, item) {
  const def = fortifyDef(view, item.key);
  const cost = def.cost || {};
  const needed = Object.keys(cost).filter(k => typeof cost[k] === 'number' && cost[k] > 0);
  const short = insufficient(view, cost);
  const stat = item.key === 'wall' ? '耐 ' + number(def.maxHp || 180)
    : item.key === 'damage' ? '伤 ' + number(def.damage || 120)
      : item.key === 'slow' ? '缓 ' + number((def.slow || .5) * 100) + '%'
        : '定 ' + number((def.durationTicks || 90) / 60) + '秒';
  return button('dock-fortify-' + item.key, [
    h('span', 'card-art', { class: 'em-dock-card-art em-fortify-card-art' }, [h('span', 'glyph', { class: 'em-fortify-glyph' }, [item.glyph])]),
    h('span', 'card-name', { class: 'em-dock-card-name' }, [item.name]),
    h('span', 'card-role', { class: 'em-dock-card-role' }, [item.role]),
    h('span', 'card-cost', { class: 'em-dock-card-cost' }, needed.length
      ? needed.map(k => h('span', k, {
        class: 'em-dock-card-price' + ((view.run.temporary[k] || 0) < cost[k] ? ' is-short' : ''),
        'aria-label': (MATERIAL_NAMES[k] || k) + ' 持有 ' + number(view.run.temporary[k] || 0) + '，需要 ' + number(cost[k])
      }, [image(ui, materialIcon(k), '', 'em-tiny-icon'), number(cost[k])]))
      : ['免费']),
    h('span', 'card-stats', { class: 'em-dock-card-stats' }, [stat])
  ], null, {}, {
    drag: { kind: item.kind },
    disabled: !canEdit(view),
    class: 'em-dock-tower em-dock-card em-fortify-card' + (short ? ' is-short' : ''),
    ariaLabel: item.name + '，' + item.role + '，造价' + costText(cost) + '，' + stat + '，拖到战场格子放置',
    reason: item.tip
  });
}

/** 左下角塔种卡：图标 + 名称 + 定位 + 造价 + 关键数值，整卡可点可拖。 */
function dockTowerCard(ui, view, kind, name, activeInfo) {
  const def = towerDefinition(view, kind);
  const cost = towerCost(view, kind);
  const price = cost && typeof cost === 'object' ? cost : {};
  const stats = def.levels && def.levels[0] || {};
  const short = insufficient(view, cost);
  const role = ROLES[def.role] || def.role || '';
  const needed = Object.keys(price).filter(k => typeof price[k] === 'number' && price[k] > 0);
  const damage = stats.damage > 0 ? number(stats.damage) : '—';
  const range = stats.range ? number(stats.range) : '—';
  const hp = stats.hp ? number(stats.hp) : '—';
  return button('dock-tower-' + kind, [
    h('span', 'card-art', { class: 'em-dock-card-art' }, [image(ui, 'tower_' + kind + '_lv1', '', 'em-dock-tower-art')]),
    h('span', 'card-name', { class: 'em-dock-card-name' }, [shortTowerName(def, name)]),
    h('span', 'card-role', { class: 'em-dock-card-role' }, [role]),
    h('span', 'card-cost', { class: 'em-dock-card-cost' }, needed.length
      ? needed.map(k => h('span', k, {
        class: 'em-dock-card-price' + ((view.run.temporary[k] || 0) < price[k] ? ' is-short' : ''),
        'aria-label': (MATERIAL_NAMES[k] || k) + ' 持有 ' + number(view.run.temporary[k] || 0) + '，需要 ' + number(price[k])
      }, [image(ui, materialIcon(k), '', 'em-tiny-icon'), number(price[k])]))
      : ['免费']),
    h('span', 'card-stats', { class: 'em-dock-card-stats' }, ['伤 ' + damage + ' · 射 ' + range + ' · 耐 ' + hp])
  ], null, {}, {
    drag: { kind, tapLocal: { towerPopover: kind } },
    selected: activeInfo,
    disabled: !canEdit(view),
    class: 'em-dock-tower em-dock-card' + (short ? ' is-short' : ''),
    ariaLabel: (def.name || name) + '，' + role + '，造价' + costText(cost) + '，伤害 ' + damage + ' 射程 ' + range + '，点击查看详情，拖拽到战场建造',
    reason: def.description || ''
  });
}

function towerPopover(ui, view, kind) {
  const run = view.run, def = towerDefinition(view, kind), cost = towerCost(view, kind);
  const stats = def.levels && def.levels[0] || {};
  const needed = Object.keys(cost || {}).filter(k => typeof cost[k] === 'number' && cost[k] > 0);
  const short = insufficient(view, cost);
  return h('aside', 'tower-popover', { class: 'em-tower-popover', 'data-ui-id': 'tower-popover', 'aria-label': def.name + '信息' }, [
    h('div', 'pop-head', { class: 'em-tower-pop-head' }, [
      image(ui, 'tower_' + kind + '_lv1', def.name, 'em-tower-pop-art'),
      h('div', 'pop-copy', { class: 'em-tower-pop-copy' }, [
        h('h3', 'name', {}, [def.name]),
        p('role', def.description || ROLES[def.role]),
        p('stats', '射程 ' + number(stats.range) + ' · 耐久 ' + number(stats.hp), 'em-build-stats')
      ])
    ]),
    h('div', 'pop-costs', { class: 'em-build-costs' }, needed.map(k => h('span', k, { class: 'em-build-price' + ((run.temporary[k] || 0) < cost[k] ? ' is-short' : '') }, [
      image(ui, materialIcon(k), '', 'em-tiny-icon'), h('span', 'count', {}, [number(run.temporary[k] || 0) + ' / ' + number(cost[k])])
    ]))),
    p('pop-tip', short ? '当前补给不足 · 拖放需先凑齐材料' : '按住底部图标拖放到战场即可直接建造（点击任意处关闭）', 'em-pop-tip')
  ]);
}

function objectMenu(ui,view,tray) {
  const id=selectedSlot(view), run=view.run;
  const tower=run.towers.find(item=>item.slotId===id);
  const slot=run.slots.find(item=>item.id===id);
  const site=run.collectors.find(item=>item.id===view.selectedCollector);
  const anchored=tray==='build' && !!slot || tray==='collector' && !!site;
  const fan=tray==='build' && !!slot && !tower;
  const title=tray==='build' ? tower ? towerDefinition(view,tower.kind).name+' · '+tower.level+'级' : slot ? '选择防御塔' : '从场景选择落点' : tray==='collector' ? site ? collectorName(site) : '选择采集器' : tray==='gate' ? '地图机关与英雄驻守' : tray==='extractConfirm' ? '确认停采并撤离' : tray==='info' ? '本趟详情' : '策略与保障';
  return h('aside','battle-tray',{class:'em-object-menu'+(fan ? ' em-fan-menu em-build-picker'+(ui.local.buildExtras ? ' is-extras' : '') : ''),'aria-label':title,'data-ui-id':'battle-tray','data-world-menu':String(anchored)},[
    h('header','menu-head',{class:'em-object-head'},[h('h2','title',{},[title]),fan ? button('build-extras',ui.local.buildExtras ? '返回选塔' : '模块 / 拖放',null,{}, {local:'toggleBuildExtras',class:'em-build-extra-toggle',ariaLabel:'切换预置模块与拖放辅助'}) : null,button('battle-tray-close','×',null,{}, {local:'closeBattlePanel',class:'em-scene-icon',ariaLabel:'收起对象菜单，查看战场'})]),
    h('div','menu-body',{class:'em-object-body'},tray==='build' ? fan && ui.local.buildExtras ? [secondaryBuild(ui,view,id,true)] : buildContents(ui,view,tower,slot) : tray==='collector' ? site ? [collector(ui,view,site)] : [p('guide','点战场上的采集器查看真实状态。')] : tray==='gate' ? mechanicAndHeroContents(ui,view) : tray==='extractConfirm' ? extractConfirmContents(ui,view) : tray==='info' ? infoContents(ui,view) : toolContents(ui,view))
  ]);
}
function buildContents(ui, view, tower, slot) {
  const run=view.run, id=selectedSlot(view), editable=canEdit(view);
  if(!slot)return [p('guide','从底部防御塔栏按住图标拖到战场空地即可建造；点击已建塔可升级或出售。'),secondaryBuild(ui,view,null)];
  if(tower){
    const cost=towerCost(view,tower.kind,'upgrade',tower), quote=(view.defenseQuotes || {})['sell:'+id] || {};
    const destroyed=tower.hp<=0 || tower.destroyed;
    const confirming=ui.local.sellConfirm===tower.id;
    const specs=tower.level===2 && tower.moduleId==null ? towerSpecializations(tower.kind) : [];
    return [
      p('role',(tower.specializationName ? '专精：'+tower.specializationName+' · ' : '')+describe(towerDefinition(view,tower.kind))),
      meter('tower-hp','耐久',tower.hp,tower.maxHp),
      tower.moduleId!=null ? p('module-origin','预置模块 · 拆除后报废，不退制造投入') : null,
      specs.length ? h('div','spec-options',{class:'em-spec-options','aria-label':'选择三级专精方向'},specs.map(spec=>button('upgrade-spec-'+spec.id,'升3级·'+spec.name,'upgrade',{slotId:id,specialization:spec.id},{primary:true,disabled:!editable || destroyed || insufficient(view,cost),reason:spec.role+'：'+spec.description+' 费用：'+costText(cost)}))) : null,
      h('div','actions',{class:'em-actions em-object-actions'},[
        !specs.length ? button('upgrade',tower.level>=3 ? '已到三级' : '升级 · '+costText(cost),'upgrade',{slotId:id},{primary:true,disabled:!editable || destroyed || tower.level>=3 || insufficient(view,cost)}) : null,
        button('sell','拆除出售',null,{}, {local:'confirmSell',disabled:!editable || destroyed || quote.available!==true})
      ]),
      confirming ? h('section','sell-confirm',{class:'em-sell-confirm','aria-label':'确认实际返还'},[
        p('refund','实际返还：'+(quote.refund ? refundText(quote.refund) : '账册未就绪，无法估算'),'em-emphasis'),
        quote.module ? p('module-warning','制造投入不返局内材料；模块将报废，升级耗费仅按用料账册拆返。') : null,
        h('div','confirm-actions',{class:'em-actions'},[button('sell-confirm','确认出售','sell',{slotId:id},{disabled:!editable || destroyed || quote.available!==true}),button('sell-cancel','保留此塔',null,{}, {local:'cancelSell'})])
      ]) : null,
      destroyed ? p('destroyed','此塔已毁坏，不能升级或拆返。') : specs.length ? p('guide','二级后可在两条互斥专精中择一升至三级（费用：'+costText(cost)+'）。') : p('guide','升级后保留此塔详情。'),
      h('details','wallet',{class:'em-object-details'},[h('summary','summary',{},['局内材料']),materials(ui,'temporary',run.temporary || {})])
    ];
  }
  const blocked=slot.locked || slot.blocked || slot.enabled===false || slot.open===false || slot.available===false;
  const zone = run.zonesEnabled && slot.zoneId ? (run.zones || []).find(z => z.id === slot.zoneId) : null;
  if (blocked && zone && !zone.platformUnlocked) {
    const uCost = zone.unlockCost || {};
    const uShort = insufficient(view, uCost);
    return [h('div', 'locked-platform', { class: 'em-locked-platform' }, [
      p('locked-note', zone.name + '建设台架尚未修复，当前不可放置防御塔。'),
      p('unlock-cost', '修复所需补给：' + costText(uCost), 'em-emphasis'),
      button('unlock-platform-' + zone.id, uShort ? '补给不足 · 无法修复' : '修复台架 · ' + zone.name, 'unlockPlatform', { zoneId: zone.id }, { primary: true, disabled: !editable || uShort, class: 'em-compact-action' })
    ])];
  }
  const kind=TOWERS.some(item=>item[0]===view.selectedTower) ? view.selectedTower : 'arrow';
  const def=towerDefinition(view,kind), cost=towerCost(view,kind), short=insufficient(view,cost), stats=def.levels && def.levels[0] || {};
  const needed=Object.keys(cost || {}).filter(key=>typeof cost[key]==='number' && cost[key]>0);
  return [h('div','build-bubble',{class:'em-build-bubble','data-ui-id':'build-split'},[
    h('nav','towers',{class:'em-build-types','aria-label':'选择塔种，只查看详情不会消耗材料'},visibleTowers(view).map(([type,name])=>{
      const definition=towerDefinition(view,type);
      return button('tower-'+type,[image(ui,'tower_'+type+'_lv1','','em-build-type-art'),h('span','name',{},[shortTowerName(definition,name)])],'selectTower',{kind:type},{disabled:!editable,selected:kind===type,class:'em-build-type',ariaLabel:'查看'+(definition.name || name)+'详情'});
    })),
    h('section','build-detail',{class:'em-build-detail','data-ui-id':'build-detail','data-tower-kind':kind,'aria-label':'所选防御塔详情'},[
      h('div','preview',{class:'em-build-preview'},[
        image(ui,'tower_'+kind+'_lv1',def.name,'em-build-preview-art'),
        h('div','copy',{class:'em-build-copy'},[h('h3','name',{'data-ui-id':'build-tower-name'},[def.name]),p('role',def.description || ROLES[def.role]),p('stats','射程 '+number(stats.range)+' · 耐久 '+number(stats.hp),'em-build-stats')])
      ]),
      h('div','costs',{class:'em-build-costs','aria-label':'持有材料与建造所需'},needed.map(key=>h('span',key,{class:'em-build-price'+((run.temporary[key] || 0)<cost[key] ? ' is-short' : ''),'aria-label':(MATERIAL_NAMES[key] || key)+'持有'+number(run.temporary[key] || 0)+'，需要'+number(cost[key])},[
        image(ui,materialIcon(key),'','em-tiny-icon'),h('span','count',{},[number(run.temporary[key] || 0)+' / '+number(cost[key])])
      ]))),
      button('build-selected',blocked ? '该位置不可建造' : short ? '材料不足' : '建造'+def.name,'build',{kind,slotId:id},{primary:true,disabled:!editable || blocked || short,class:'em-build-confirm',reason:'持有 / 所需：'+costText(cost),ariaLabel:'建造'+def.name+'，'+costText(cost)})
    ])
  ])];
}
function refundText(refund){
  const entries=Object.keys(refund).filter(key=>refund[key]>0);
  return entries.length ? entries.map(key=>(MATERIAL_NAMES[key] || key)+' '+number(refund[key])).join(' · ') : '无局内材料';
}
function secondaryBuild(ui,view,id,open=false){
  const carries=(view.run.modules || []).filter(item=>item.state==='carried'), editable=canEdit(view);
  return h('details','build-extra',{class:'em-object-details em-build-extra',open},[
    h('summary','summary',{},['预置模块 '+carries.length+' · 拖放辅助']),
    materials(ui,'temporary',view.run.temporary || {}),
    h('div','modules',{class:'em-deploy-options'},carries.length ? carries.map(item=>{
      const def=[item.definitionId,item.moduleId,item.typeId,item.type,item.kind,item.id].map(kind=>find(view.moduleDefinitions || catalog(view,'modules'),kind)).find(Boolean) || {};
      return button('deploy-'+item.id,[image(ui,def.asset || 'module_icon_'+item.kind,'','em-tiny-icon'),'部署'+(def.name || '模块')],'deploy',{slotId:id,moduleId:item.id},{disabled:!editable || id==null,reason:id==null ? '先点选一座已建塔' : ''});
    }) : [p('no-modules','本趟未携带待部署模块。')]),
    p('drag-note','按住下方任意塔图标直接拖到战场地面即可建造（拖拽时面板会自动半透明）。'),
    h('div','drag-tools',{class:'em-drag-tools'},visibleTowers(view).map(([kind,name])=>button('tower-drag-'+kind,[image(ui,'tower_'+kind+'_lv1','','em-drag-art'),h('span','name',{},[name])],null,{}, {drag:{kind},disabled:!editable || insufficient(view,towerCost(view,kind)),class:'em-drag-handle'})))
  ]);
}
function infoContents(ui, view) {
  const run=view.run, estimate=view.estimate || {}, pack=view.pack || {};
  return [stability(ui,view),p('strength','下一波强度 '+number(view.nextStrength!==undefined ? view.nextStrength : estimate.strength || estimate.hpNext)),p('risk','稳定度仅作预估，不保证一定守住。'),materials(ui,'temporary-info',run.temporary || {}),
    h('details','pack',{class:'em-object-details'},[h('summary','summary',{},['戒指占用 '+number(pack.used)+' / '+number(pack.capacity)]),ring(ui,'pack-detail',pack.used,pack.capacity!==undefined ? pack.capacity : view.stats && view.stats.capacity)]),
    h('details','collectors',{class:'em-object-details'},[h('summary','summary',{},['定位采集器']),h('div','collector-links',{class:'em-collector-links'},(run.collectors || []).map(item=>button('collector-select-'+item.id,collectorName(item)+' · '+(item.hp<=0 ? '毁坏' : item.closed ? '收工' : number(item.progress*100)+'%'),'selectCollector',{collectorId:item.id},{disabled:!!view.busy || view.paused}))) ]),
    h('details','effects',{class:'em-object-details'},[h('summary','summary',{},['本趟词缀与遗物 · 效果详情']),h('div','effects-list',{class:'em-effect-list'},['affixes','relics'].reduce((all,group)=>all.concat(list(run[group]).map(item=>{
      const def=typeof item==='string' ? find(catalog(view,group),item) || {id:item} : Object.assign({},find(catalog(view,group),item.id) || {},item);
      return h('div',group+'-'+def.id,{class:'em-effect-detail'},[image(ui,definitionImage(def,def.id),def.name || '本趟效果'),h('div','copy',{},[p('name',def.name || def.id,'em-emphasis'),p('description',describe(def) || '本趟效果已生效')])]);
    })),[]))]),prediction(view)
  ];
}
function prediction(view){
  const run=view.run;
  return run.prediction ? h('details','prediction',{class:'em-object-details','data-ui-id':'wave-prediction'},[h('summary','summary',{},['防线预测 · 来敌阵容']),p('roster',(run.prediction.entries || []).map(entry=>{const def=(view.catalog.balance.enemies || []).find(item=>item.kind===entry.kind);return (def ? def.name : entry.kind)+(entry.elite ? '（精英）' : '');}).join('、'))]) : null;
}
function extractConfirmContents(ui, view) {
  const run = view.run, pack = view.pack || {}, editable = canEdit(view);
  const cargoMats = (run.cargo && run.cargo.materials) || {};
  const matCount = Object.values(cargoMats).reduce((s, v) => s + (v || 0), 0);
  const activeCols = (run.collectors || []).filter(c => !c.closed && c.hp > 0 && (!run.zonesEnabled || c.active));
  const pendingPreview = activeCols.map(c => {
    const pRate = Math.max(0, Math.min(1, c.progress || 0));
    const tierMul = pRate >= 0.66 ? 1.5 : pRate >= 0.33 ? 1.25 : 1;
    const est = pRate <= 0 ? 0 : Math.floor((view.catalog?.balance?.harvest?.baseYield ?? view.catalog?.balance?.harvestYield ?? 20) * pRate * tierMul);
    return (MATERIAL_NAMES[c.kind] || c.kind) + ' +' + number(est);
  }).join('、');
  return [
    p('extract-summary', '当前已入戒：材料 ' + number(matCount) + ' · 宝物 ' + number((run.cargo?.treasures || []).length) + ' · 图纸 ' + number((run.cargo?.blueprints || []).length) + '（占用 ' + number(pack.used) + '/' + number(pack.capacity) + ' 格）', 'em-emphasis'),
    pendingPreview ? p('extract-pending', '未封存作业按当前进度折算：' + pendingPreview) : p('extract-pending', '当前无未封存的进行中作业。'),
    p('extract-cost', '撤离代价：冻结新增开采、已部署防线将在撤离后报废，并须守住法核 12 秒撤离防守（可能触发有限追击）。', 'em-warn'),
    h('div', 'extract-confirm-actions', { class: 'em-actions' }, [
      button('confirm-extract', '确认停采撤离', 'extract', {}, { primary: true, disabled: !editable || run.phase === 'extractDefense' }),
      button('cancel-extract', '继续防守', null, {}, { local: 'closeBattlePanel' })
    ])
  ];
}
function toolContents(ui,view){
  const run=view.run, editable=canEdit(view), phase=run.phase;
  return [p('close-rule','结束本批会让全部存活采集器提前收工；场上残敌不会凭空消失。技能、手修和结束本批始终在战场右侧。'),
    p('repair-rule','手动修复每批一次，费用：'+costText(view.catalog.balance.repairCost)),
    button('ad-predict','观象 · 预判敌潮','ad',{scene:'predict'},{disabled:!!view.busy || !view.service || !view.service.adReady || view.service.predictReady===false || phase!=='prepare'}),
    phase==='prepare' && view.paid && view.paid.insuranceCards>0 ? button('use-insurance',run.insuranceConsumed ? '本趟已启用归魂护符' : '启用归魂护符 · 护持+10%，上限35%','useInsurance',{}, {disabled:!editable || !!run.insuranceConsumed}) : null,prediction(view)
  ];
}
function mechanicAndHeroContents(ui, view) {
  const run = view.run, editable = canEdit(view);
  const anchors = run.heroAnchors || [];
  const mechanic = run.mapMechanic;
  const mechActiveSec = mechanic ? Math.ceil(Math.max(0, mechanic.activeTicks || 0) / 60) : 0;
  const mechCdSec = mechanic ? Math.ceil(Math.max(0, mechanic.cooldownTicks || 0) / 60) : 0;
  return [
    mechanic ? h('section', 'mechanic-panel', { class: 'em-gate-panel' }, [
      p('mechanic-name', mechanic.name + (mechActiveSec > 0 ? ' · 生效中 ' + mechActiveSec + '秒' : mechCdSec > 0 ? ' · 冷却 ' + mechCdSec + '秒' : ' · 就绪'), 'em-emphasis'),
      p('mechanic-desc', mechanic.description),
      button('activate-mechanic', mechActiveSec > 0 ? '生效中（' + mechActiveSec + '秒）' : mechCdSec > 0 ? '冷却中（' + mechCdSec + '秒）' : '激活 · ' + costText(mechanic.cost), 'activateMapMechanic', {}, { primary: true, disabled: !editable || mechActiveSec > 0 || mechCdSec > 0 || insufficient(view, mechanic.cost) })
    ]) : null,
    anchors.length ? h('section', 'hero-station', { class: 'em-hero-station' }, [
      p('hero-pos', '英雄驻守（' + ((view.heroes || []).find(item => item.id === run.hero?.id)?.name || '星环法师') + '）：' + (run.hero?.moving ? '移动中…' : (anchors.find(a => a.id === run.hero?.anchorId)?.name || '自由区域巡逻')), 'em-emphasis'),
      p('hero-station-role', (run.hero?.id === 'second' ? '驻守效果：区域内巡逻并主动攻击来敌，每秒自动维修圈内受损塔/采集器。' : run.hero?.id === 'third' ? '驻守效果：区域内巡逻并主动狙击，圈内塔攻速 +12%，优先压制侧翼来敌，其次偷盗与精英。' : '驻守效果：区域内巡逻并主动施法攻击，圈内塔伤害增幅并减速敌人。') + '（也可直接在战场按住英雄拖动到任意位置）'),
      h('div', 'anchor-list', { class: 'em-anchor-chips' }, anchors.map(a => button('station-' + a.id, (run.hero?.anchorId === a.id ? '✓ ' : '') + a.name.replace('驻守点', ''), 'stationHero', { anchorId: a.id }, { disabled: !editable || run.hero?.anchorId === a.id, selected: run.hero?.anchorId === a.id, class: 'em-anchor-chip' })))
    ]) : null
  ];
}
function collectorName(item){return item.name || (MATERIAL_NAMES[item.kind] ? MATERIAL_NAMES[item.kind]+'采集器' : '采集器 '+item.id);}
function collector(ui,view,item){
  const run=view.run, progress=Math.max(0,Number.isFinite(item.progress) ? item.progress : 0);
  const grade=progress>1 ? '凝晶' : progress>=.66 ? '精粹' : progress>=.33 ? '精选' : '粗采';
  const result=item.harvestResult, status=view.battleStatus || {};
  const zone=run.zonesEnabled ? (run.zones || []).find(z=>z.id===item.zoneId || z.collectorId===item.id) : null;
  const state=item.hp<=0 ? '已毁坏 · 不能收获' : item.closed ? '已封存' : run.phase==='prepare' ? '等待开始防守' : item.threatened || (!run.zonesEnabled && status.harvestPaused) ? '受威胁 · 采集暂停' : '正在采集';
  return h('section','collector-'+item.id,{class:'em-object-collector','aria-label':collectorName(item),'data-ui-id':'collector-info-'+item.id},[
    zone ? p('zone-desc', zone.name + ' · 产出 ' + (MATERIAL_NAMES[zone.resourceKind] || zone.resourceKind) + '（倍率 ×' + zone.yieldMultiplier + '）') : null,
    p('state',state,'em-emphasis'),meter('collector-hp','耐久',item.hp,item.maxHp),
    meter('progress','采集 '+number(progress*100)+'% · '+grade,Math.round(progress*100),100,'harvest'),
    result ? p('result','本器封存：'+(MATERIAL_NAMES[result.kind] || result.kind)+' '+number(result.amount)+(result.rare ? ' · 凝晶宝匣' : '')+(result.blueprint ? ' · 图纸 '+result.blueprint : ''),'em-emphasis') : p('result',item.hp<=0 ? '此器没有可收取的收获。' : '尚未封存；收获以实际结算为准。'),
    p('auto-note','采集器随地图自动预置、全部同时开采，无需手动建造或切换。','em-note'),
    button('close-'+item.id,'此采集器提前封存','close',{collectorId:item.id},{disabled:!canEdit(view) || view.run.phase!=='defense' || item.closed || item.hp<=0 || (run.zonesEnabled && !item.active),reason:view.run.phase==='prepare' ? '开始防守后可主动封存' : ''})
  ]);
}
