import { h, p, title, panel, button, image, number, text, list, find, catalog, definitionImage, describe, costs, cargo, MATERIAL_NAMES, materialIcon } from './emberParts.js';
import { hud } from './emberRun.js';
import { chestCaption, chestPerformance } from '../adapters/chestPerformance.js';

const NODE_NAMES = { battle: '战斗', event: '事件', chest: '宝箱', merchant: '商人', trap: '陷阱', shortcut: '捷径' };
const NODE_SUBS = { battle: '敌潮来袭', event: '未知遭遇', chest: '宝藏在此', merchant: '以物易物', trap: '危机四伏', shortcut: '直达终点' };
function nodeKind(node) { return node.kind || node.type || 'event'; }
function graphColumns(graph) {
  const columns = graph.columns || [];
  return columns.map(column => Array.isArray(column) ? column : column.nodes || [column]);
}
function completed(graph, id) { return Array.isArray(graph.completed) ? graph.completed.indexOf(id) !== -1 : !!(graph.completed && graph.completed[id]); }
function canSelect(expedition, node, columnIndex) {
  const graph = expedition.graph || {};
  if (expedition.stage !== 'map' || completed(graph, node.id)) return false;
  if (typeof node.available === 'boolean') return node.available;
  if (typeof node.selectable === 'boolean') return node.selectable;
  if (Array.isArray(graph.available)) return graph.available.indexOf(node.id) !== -1;
  if (Array.isArray(graph.selectable)) return graph.selectable.indexOf(node.id) !== -1;
  if (typeof graph.cursor === 'number') return columnIndex === graph.cursor;
  const cursor = graph.cursor && typeof graph.cursor === 'object' ? graph.cursor.id : graph.cursor;
  if (cursor) {
    const current = graphColumns(graph).reduce((all, column) => all.concat(column), []).find(item => item.id === cursor);
    if (current && Array.isArray(current.next)) return current.next.indexOf(node.id) !== -1;
    if (current && Array.isArray(current.children)) return current.children.indexOf(node.id) !== -1;
  }
  return !cursor && columnIndex === 0;
}

/** 紧凑生命条：固定高度、纯 CSS 渐变，不复用会被 100% 面板拉伸的贴图 meter。 */
function vitalBar(key, label, value, maximum, kind = 'hero') {
  const valid = typeof value === 'number' && typeof maximum === 'number' && maximum > 0;
  const percent = valid ? Math.max(0, Math.min(100, value / maximum * 100)) : 0;
  return h('div', key, { class: 'em-exp-bar em-exp-bar-' + kind }, [
    h('div', key + '-head', { class: 'em-exp-bar-head' }, [
      h('span', key + '-label', { class: 'em-exp-bar-label' }, [label]),
      h('span', key + '-value', { class: 'em-exp-bar-value' }, [number(value) + ' / ' + number(maximum)])
    ]),
    h('div', key + '-track', { class: 'em-exp-bar-track', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': valid ? maximum : undefined, 'aria-valuenow': valid ? value : undefined }, [
      h('i', key + '-fill', { class: 'em-exp-bar-fill', style: { width: percent + '%' } }, [])
    ])
  ]);
}

/** 远征路线：以真实节点图为数据，铺世界地图纹理背景 + SVG 发光连线 + 状态徽章。 */
function routeMap(ui, view, expedition) {
  const graph = expedition.graph || {};
  const columns = graphColumns(graph);
  const cursor = typeof graph.cursor === 'number' ? graph.cursor : 0;
  const total = columns.length;
  const canDecide = !view.busy && view.expedition?.stage === 'map' && !view.paused && !expedition.defeated;

  // 节点布局：列沿 x 均分，单节点居中、双节点上下分叉。
  const placed = [];
  columns.forEach((column, ci) => {
    const x = total <= 1 ? 50 : 6 + (ci / (total - 1)) * 88;
    column.forEach((node, bi) => {
      const y = column.length === 1 ? 50 : bi === 0 ? 28 : 72;
      placed.push({ node, ci, bi, x, y });
    });
  });

  // 连线：相邻列全连接；从已完成列出发的线点亮，表示推进方向。
  const links = [];
  for (let ci = 0; ci < placed.length; ci++) {
    for (const a of placed.filter(n => n.ci === ci)) {
      for (const b of placed.filter(n => n.ci === ci + 1)) {
        const live = a.ci < cursor || (a.ci === cursor - 1 && completed(graph, a.node.id));
        links.push({ a, b, live });
      }
    }
  }

  const shortcut = graph.shortcut;
  const shortcutReady = shortcut && !graph.shortcutUsed && Array.isArray(shortcut.fromColumns) && shortcut.fromColumns.indexOf(cursor) !== -1;
  const mapUrl = ui.assetUrl('departure_world_map');

  return h('div', 'route-wrap', { class: 'em-route-wrap', style: mapUrl ? { backgroundImage: 'linear-gradient(180deg,rgba(20,16,34,.42),rgba(20,16,34,.2)),url("' + mapUrl.replace(/["\\]/g, '\\$&') + '")' } : {} }, [
    h('div', 'route-head', { class: 'em-route-head' }, [
      h('span', 'route-progress', {}, ['远征路线 ']),
      h('b', 'route-count', {}, [number(Math.min(cursor + 1, total)) + ' / ' + number(total) + ' 节点']),
      shortcutReady ? h('span', 'route-shortcut-pill', { class: 'em-route-shortcut-pill' }, ['捷径可进入']) : null
    ]),
    h('div', 'route', { class: 'em-route' }, [
      h('svg', 'route-lines', { class: 'em-route-lines', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, links.map((link, i) =>
        h('path', 'link-' + i, { class: 'em-route-link' + (link.live ? ' is-live' : ''), d: 'M' + link.a.x + ',' + link.a.y + ' C' + (link.a.x + 10) + ',' + link.a.y + ' ' + (link.b.x - 10) + ',' + link.b.y + ' ' + link.b.x + ',' + link.b.y })
      )),
      ...placed.map(({ node, x, y, ci }) => {
        const kind = nodeKind(node);
        const done = completed(graph, node.id);
        const allowed = canSelect(expedition, node, ci);
        const state = done ? 'done' : allowed ? 'ready' : 'future';
        const label = NODE_NAMES[kind] || '未知节点';
        const caption = node.name || NODE_SUBS[kind] || '';
        // 节点必须是 <button>：UI 事件分发只从 BUTTON 向上取 __embercommand，
        // 纯 div 只会画出一扇点不开的门。
        return h('button', 'node-' + node.id, {
          type: 'button',
          class: 'em-route-node is-' + state,
          'data-ui-id': 'node-' + node.id,
          'aria-label': label + ' · ' + caption + (state === 'ready' ? '，可进入' : ''),
          title: state === 'ready' ? '点击进入该节点' : state === 'done' ? '已完成' : '尚未解锁',
          disabled: !allowed || !canDecide,
          command: allowed ? { type: 'node', payload: { id: node.id } } : undefined,
          style: { left: x + '%', top: y + '%' }
        }, [
          allowed ? h('span', 'node-tag-' + node.id, { class: 'em-route-node-tag' }, ['可进入']) : null,
          h('div', 'badge-' + node.id, { class: 'em-route-badge' }, [
            image(ui, definitionImage(node, 'node_' + (NODE_NAMES[kind] ? kind : 'event')))
          ]),
          h('div', 'cap-' + node.id, { class: 'em-route-cap' }, [label]),
          h('div', 'sub-' + node.id, { class: 'em-route-sub' }, [caption])
        ]);
      }),
      shortcut ? h('div', 'node-shortcut-visual', { class: 'em-route-node is-shortcut' + (shortcutReady ? ' is-ready' : ''), style: { left: '94%', top: '86%' } }, [
        h('div', 'badge-shortcut', { class: 'em-route-badge' }, [image(ui, 'node_shortcut')]),
        h('div', 'cap-shortcut', { class: 'em-route-cap' }, ['捷径']),
        h('div', 'sub-shortcut', { class: 'em-route-sub' }, ['×1.5 收益'])
      ]) : null
    ])
  ]);
}

export function exploration(ui, view) {
  const expedition = view.expedition;
  const graph = expedition.graph || {};
  const hero = expedition.hero || {};
  const stage = expedition.stage;
  const room = expedition.room || {};
  const phase = view.run && view.run.phase;
  const chestFx = view.chestFx;
  const waveBusy = (stage === 'awaitWave' || phase === 'autoWave') && !chestFx;
  const canDecide = !view.busy && !waveBusy && !view.paused && !chestFx;
  const columns = graphColumns(graph);
  const cursor = typeof graph.cursor === 'number' ? graph.cursor : 0;
  const heroReady = !!(hero && ((hero.skillCooldownTicks || 0) <= 0 && (hero.skillCd || 0) <= 0));

  return h('section', 'exploration', { class: 'em-screen em-exploration', 'data-ui-id': 'exploration-screen' }, [hud(ui, view, 'exploration-hud'), h('main', 'exploration-content', { class: 'em-run-scroll' }, [
    stage === 'map' ? panel('exploration-map', '英雄远征 · 一节一波防守', [
      h('div', 'expedition-layout', { class: 'em-expedition-layout' }, [
        h('div', 'hero-card', { class: 'em-hero-card' }, [
          h('div', 'hero-avatar-frame', { class: 'em-hero-avatar-frame' }, [
            image(ui, hero.asset || 'hero_mage_avatar', '英雄', 'em-hero-avatar')
          ]),
          h('div', 'hero-name', { class: 'em-hero-name' }, [text(hero.name || '探索者'), hero.level ? h('span', 'hero-level', { class: 'em-hero-level' }, ['等级 ' + number(hero.level)]) : null]),
          h('div', 'hero-role', { class: 'em-hero-role' }, [hero.injured ? '负伤 · 光环减弱' : '英雄离场 · 自动作战']),
          vitalBar('hero-hp', '生命', hero.hp, hero.maxHp, 'hero'),
          h('div', 'hero-perks', { class: 'em-hero-perks' }, [
            h('span', 'perk-yield', { class: 'em-hero-perk' }, ['产量 +' + number(Math.round((hero.heroYield || 0) * 100)) + '%']),
            h('span', 'perk-skill', { class: 'em-hero-perk' + (heroReady ? ' is-ready' : '') }, [heroReady ? '技能就绪' : '技能冷却中'])
          ])
        ]),
        routeMap(ui, view, expedition)
      ]),
      h('div', 'route-hint', { class: 'em-route-hint' }, [
        h('span', 'hint-bulb', { class: 'em-hint-bulb' }, ['✦']),
        h('span', 'hint-text', {}, [h('b', {}, ['点击发光的节点']), '进入。每走一节点，防线将独立推进一波；收益需守波成功才可带回。'])
      ]),
      graph.shortcut ? h('div', 'shortcut', { class: 'em-block' }, [
        p('shortcut-rule', '捷径会少走节点，也会放弃沿途收益，但终点收益 ×1.5。只能从指定分叉进入。'),
        h('div', 'shortcut-action', { class: 'em-shortcut-action' }, [
          button('node-shortcut', [image(ui, 'node_shortcut', '', 'em-tiny-icon'), '进入捷径'], 'node', { id: 'shortcut' }, { primary: true, disabled: !canDecide || expedition.defeated || !Array.isArray(graph.shortcut.fromColumns) || graph.shortcut.fromColumns.indexOf(cursor) === -1, reason: '只在当前路线指定的分叉列可进入' })
        ])
      ]) : null
    ]) : null,
    stage === 'map' ? panel('map-instruction', '选择下一步', [p('instruction', expedition.defeated ? '英雄已重伤，不能继续探索。可返回防守或直接撤离。' : '点击亮起的节点进入；进入后的收益与代价会完整展示。')]) : null,
    stage === 'room' ? roomView(ui, view, room, expedition) : null,
    chestFx ? chestOpeningPanel(ui, chestFx) : null,
    waveBusy ? panel('await-wave', '防线正在自动守住这一波', [p('status', '英雄当前节点已结束，等待本次防守结算。不会同时操作两条战线，也不会自动多推一节点。')]) : null,
    stage === 'nodeChoice' || stage === 'done' ? panel('node-result', expedition.defeated ? '英雄重伤 · 及时止损' : stage === 'done' ? '探索路线已走完' : '节点结束 · 收益待带回', [p('result', expedition.message || room.resultText || '先查看防线告警，再决定继续、回防或撤离。'), cargo(ui, 'node-reward', expedition.reward || room.reward), expedition.defeated ? p('injury', '重伤会影响后续远行光环；尚未到手收益的损失由结算明细记录。', 'em-note em-warn') : null,
      h('div', 'node-decisions', { class: 'em-choice-actions' }, [stage !== 'done' ? button('explore-continue', '继续探索 · 再推一节点', 'exploreContinue', {}, { primary: true, disabled: !canDecide || expedition.defeated }) : null, button('return-defense', '返回防守 · 耗一节点时间', 'returnDefense', {}, { disabled: !canDecide }), button('explore-extract', '直接撤离', 'extract', {}, { disabled: !canDecide })])]) : null]),
    defenseAlert(ui, view, canDecide, stage)]);
}

/** 开箱过场面板：无按钮，只反馈阶段与收益，避免过场里还能点出第二套命令。 */
function chestOpeningPanel(ui, fx) {
  const state = chestPerformance(fx);
  const loot = Array.isArray(fx.loot) ? fx.loot : [];
  return panel('chest-opening', (fx.roomName || '远古宝箱') + ' · 开启', [
    p('chest-caption', chestCaption(fx), 'em-note em-chest-caption'),
    h('div', 'chest-loot', { class: 'em-chest-loot', 'data-ui-id': 'chest-loot' },
      loot.length ? loot.map((item, i) => h('span', 'chest-loot-' + i, { class: 'em-chest-loot-chip' }, [
        image(ui, item.icon, item.label || '收益', 'em-tiny-icon'), text(item.label || '收益')
      ])) : [text('箱底散落着零星材料')]),
    p('chest-note', '宝箱开启期间战线暂缓推进；收益已暂存，仍需守住同一波才可带回。', 'em-note'),
    h('div', 'chest-progress', { class: 'em-chest-progress', 'aria-label': '开箱进度' }, [
      h('i', 'chest-progress-fill', { class: 'em-chest-progress-fill', style: { width: Math.round(state.progress * 100) + '%' } }, [])
    ])
  ]);
}

function roomView(ui, view, room, expedition) {
  const kind = room.kind || room.type;
  const combat = kind === 'battle' || kind === 'shortcut';
  const enemies = list(room.enemies);
  const cooldown = room.skillCdTicks !== undefined ? room.skillCdTicks / 60 : room.skillCd !== undefined ? room.skillCd : room.skillCooldown !== undefined ? room.skillCooldown : expedition.skillCooldown;
  return panel('room', room.name || NODE_NAMES[nodeKind(room)] || '探索房间', [
    p('room-description', describe(room)),
    kind === 'chest' ? p('chest-hint', '宝箱就静置在舞台中央，选择「接受」即可开箱，材料会散落在它脚下。', 'em-note em-chest-hint') : null,
    combat ? h('div', 'enemies', { class: 'em-enemies em-exp-enemies' }, enemies.map((enemy, index) => {
      const def = find(catalog(view, 'enemies'), enemy.kind || enemy.id) || enemy;
      return h('article', enemy.id || String(index), { class: 'em-enemy em-exp-enemy' }, [
        image(ui, definitionImage(def, 'enemy_bone_walker_body')),
        h('h3', 'name', {}, [def.name || '魔潮敌人']),
        vitalBar('hp-' + index, '生命', enemy.hp, enemy.maxHp, 'enemy')
      ]);
    })) : null,
    h('div', 'room-options', { class: 'em-room-options' }, list(room.options).map((option, index) => h('div', 'option-' + index, { class: 'em-card em-exp-option' }, [
      h('h3', 'name', {}, [option.name || option.label || '选择 ' + (index + 1)]),
      p('description', describe(option)),
      costs(ui, 'cost', option.cost),
      p('reason', option.reason || option.message || ''),
      button('room-option-' + index, option.label || option.name || '确认选择', 'roomOption', { index }, { primary: index === 0, disabled: !!view.busy || view.paused || option.disabled || option.available === false, reason: option.reason })
    ]))),
    combat ? h('div', 'room-skill-row', { class: 'em-choice-actions' }, [
      button('room-skill', [image(ui, 'ui_icon_skill', '', 'em-icon'), cooldown > 0 ? '探索技能 · 冷却 ' + number(cooldown) + ' 秒' : '释放探索技能'], 'roomSkill', {}, { primary: true, disabled: !!view.busy || view.paused || cooldown > 0 || expedition.defeated, class: 'em-room-skill' })
    ]) : null
  ]);
}

function defenseAlert(ui, view, canDecide, stage) {
  const core = view.run && view.run.core || {};
  const estimate = view.estimate || {};
  const decisionPoint = stage === 'map' || stage === 'nodeChoice' || stage === 'done';
  const score = typeof estimate.score === 'number' && isFinite(estimate.score) ? estimate.score : null;
  const gState = score === null ? 'unknown' : score >= 1.30 ? 'green' : score >= .90 ? 'yellow' : 'red';
  const gLabel = { unknown: '未知', green: '可探索', yellow: '高风险', red: '不建议' }[gState];
  const strength = view.nextStrength !== undefined ? view.nextStrength : estimate.strength || estimate.hpNext;
  const threat = typeof strength === 'number' ? strength >= 140 ? '偏高' : strength >= 90 ? '中等' : '较低' : '—';

  return h('footer', 'defense-alert', { class: 'em-defense-alert em-exp-alert', 'data-ui-id': 'defense-alert', 'aria-label': '防线告警' }, [
    h('div', 'alert-head', { class: 'em-alert-head' }, [
      h('span', 'alert-icon', { class: 'em-alert-icon' }, ['◈']),
      h('span', 'alert-title', { class: 'em-alert-title' }, ['防线告警 · 英雄不在场']),
      h('span', 'alert-auto', { class: 'em-alert-auto' }, ['自动防守中'])
    ]),
    h('div', 'alert-body', { class: 'em-alert-body' }, [
      h('div', 'core-box', { class: 'em-alert-core' }, [
        vitalBar('alert-core', '法核耐久', core.hp, core.maxHp, 'core')
      ]),
      h('div', 'alert-meta', { class: 'em-alert-meta' }, [
        h('div', 'gauge', { class: 'em-alert-gauge is-' + gState }, [
          h('div', 'gauge-ring', { class: 'em-gauge-ring' }, [h('span', 'gauge-score', { class: 'em-gauge-score' }, [score === null ? '—' : number(score, 2)])]),
          h('div', 'gauge-label', { class: 'em-gauge-label' }, ['稳定度', h('b', 'gauge-state', {}, [gLabel])])
        ]),
        h('div', 'threat', { class: 'em-alert-threat' }, [
          h('div', 'threat-icon', { class: 'em-threat-icon' }, ['▲']),
          h('div', 'threat-label', { class: 'em-threat-label' }, ['下一波强度', h('b', 'threat-state', {}, [threat])])
        ])
      ]),
      h('div', 'actions', { class: 'em-alert-actions em-actions' }, [
        decisionPoint && stage !== 'nodeChoice' && stage !== 'done' ? button('map-return-defense', '回防 · 耗一节点', 'returnDefense', {}, { disabled: !canDecide }) : null,
        decisionPoint && stage !== 'nodeChoice' && stage !== 'done' ? button('map-extract', '撤离', 'extract', {}, { disabled: !canDecide }) : null,
        button('ad-emergency', [image(ui, 'ui_icon_skill', '', 'em-tiny-icon'), '紧急回防'], 'ad', { scene: 'emergency' }, { primary: true, disabled: !canDecide || !decisionPoint || !view.service || !view.service.adReady || view.service.emergencyReady === false })
      ])
    ]),
    p('risk-note', '布局冻结、修复效率降低；稳定度仅为预估，不保证守住。', 'em-alert-risk')
  ]);
}
