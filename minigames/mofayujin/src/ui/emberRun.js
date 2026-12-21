import { h, p, title, panel, button, image, number, text, list, find, level, materials, costs, costText, ring, stability, catalog, describe, definitionImage, meter, cargo } from './emberParts.js';

import { hud, battle } from './emberBattle.js';
export { hud, towerDefinition } from './emberBattle.js';
export function defense(ui, view) {
  const run = view.run || {};
  const phase = run.phase;
  if (phase === 'choice') return choices(ui, view);
  if (phase === 'relicChoice') return relics(ui, view);
  if (phase === 'incident') return incident(ui, view);
  if (phase === 'settling') return h('section', 'settling', { class: 'em-screen' }, [hud(ui, view), h('main', 'commit-progress', { class: 'em-run-scroll' }, [panel('settlement-pending', '正在封存本趟收获', [p('status', '封存完成后才会返回。请勿离开页面；若保存失败，可凭同一笔纪事重试。'), view.error ? button('retry-settlement', '重试封存', 'retrySettlement', {}, { primary: true, disabled: !!view.busy }) : null])])]);
  return battle(ui, view);
}
function choices(ui, view) {
  const pack = view.pack || {};
  const estimate = view.estimate || {};
  const first = !!(view.profile && view.profile.progress && view.profile.progress.runs === 0);
  const known = typeof estimate.score === 'number' && isFinite(estimate.score);
  const canExplore = known && estimate.score >= 1.05 && !first;
  return h('section', 'choice', { class: 'em-screen', 'data-ui-id': 'choice-screen' }, [hud(ui, view), h('main', 'choice-content', { class: 'em-run-scroll' }, [
    panel('choice-panel', '采集收工 · 此刻决定去留', [p('frozen', '决策期间波次暂停，没有倒计时。稳定度只是预估，不保证一定守住。'),
      h('div', 'choice-cards', { class: 'em-choice-cards' }, [panel('cargo-preview', '一 · 戒指能带走什么', [ring(ui, 'pack', pack.used, pack.capacity !== undefined ? pack.capacity : view.stats && view.stats.capacity), cargo(ui, 'cargo', pack.packed || pack.cargo || view.run.cargo), pack.unpacked ? panel('not-packed', '未装入', [cargo(ui, 'unpacked', pack.unpacked)]) : null]),
        panel('continue-preview', '二 · 继续的代价', [p('next-depth', '下一深度 ' + number(view.run.depth + 1), 'em-emphasis'), p('strength', '下一波强度 ' + number(view.nextStrength !== undefined ? view.nextStrength : estimate.strength || estimate.hpNext)), stability(ui, view, 'choice-stability'), p('cost', '法核不会自动恢复；继续将抽取新词缀与本趟遗物，已有防线继续消耗。')]),
        panel('explore-preview', '三 · 英雄离场远征', [image(ui, 'node_event', '', 'em-large-icon'), p('opportunity', view.explorePreview && view.explorePreview.description || '英雄离场进入独立地下节点冒险，实时移动战斗并搜寻宝物、图纸与碎片。'), p('cost', '每推进一节点，防线将自动多守一波；离场期间失去英雄光环、技能与手修，布局冻结。'), !canExplore ? p('threshold', first ? '教学首次远行仅开放撤离，回营地完成任意整备后即可在第二趟解锁离场远征。' : !known ? '尚未掌握防线虚实，暂不能离场。' : '需防线足够稳固；当前 ' + number(estimate.score, 2), 'em-note em-warn') : p('threshold', '当前防线稳固程度达标，可立即派英雄离场探索。')])]),
      first ? p('tutorial-extract', '第一次请先撤离：回塔升级戒指与塔基础，再带着成长重新出发。', 'em-note em-warn') : null])]),choiceActions(view,first,canExplore,known)]);
}
function choiceActions(view,first,canExplore,known){
  return h('footer','choice-actions',{class:'em-action-footer em-choice-footer'},[
    button('extract','撤离 · 带走已装入收获','extract',{}, {primary:true,disabled:!!view.busy}),
    !first?button('continue','继续下一批','continue',{}, {disabled:!!view.busy}):null,
    !first?button('explore','英雄离场远征','explore',{}, {disabled:!!view.busy || !canExplore,reason:!known?'防线虚实未知':'防线稳固程度不足'}):null
  ]);
}
function relics(ui, view) {
  const run = view.run;
  const full = (run.relics || []).length >= 6;
  return h('section', 'relic-choice', { class: 'em-screen' }, [hud(ui, view), h('main', 'relic-content', { class: 'em-run-scroll' }, [panel('relic-options', '遗物三选一 · 只在本趟生效', [p('rule', full ? '已持有六件；请选择一件熔炼成临时戒指格。撤离后遗物与临时格失效。' : '选取后立即加入本趟。遗物本体不能带回塔内。'), h('div', 'relic-cards', { class: 'em-choice-cards' }, list(run.offers).map(offer => {
    const def = typeof offer === 'string' ? find(catalog(view, 'relics'), offer) || { id: offer } : Object.assign({}, find(catalog(view, 'relics'), offer.id) || {}, offer);
    return h('article', def.id, { class: 'em-card' }, [image(ui, definitionImage(def, def.id), '', 'em-relic-image'), h('h3', 'name', {}, [def.name || '遗物']), p('effect', describe(def)), p('series', def.seriesName || def.categoryName || '本趟遗物'), button('relic-' + def.id, full ? '熔炼 · 临时戒指格' : '选取此遗物', 'relic', { id: def.id, smelt: full }, { primary: true, disabled: !!view.busy })]);
  })), costs(ui, 'reroll-cost', view.rerollCost), p('reroll-rule', '再卜一签消耗当前临时材料的 15%，每次决策次数由规则核定。'), button('reroll', '消耗材料再卜一签', 'reroll', {}, { disabled: !!view.busy || !!run.rerollUsed || view.canReroll === false })])])]);
}
function incident(ui, view) {
  const run = view.run;
  const raw = run.incident || {};
  const def = Object.assign({}, find(catalog(view, 'incidents'), raw.id) || {}, raw);
  return h('section', 'incident', { class: 'em-screen' }, [hud(ui, view), h('main', 'incident-content', { class: 'em-run-scroll' }, [panel('incident-panel', def.name || '变局来临', [image(ui, definitionImage(def, 'incident_01'), '', 'em-illustration'), p('description', describe(def)), h('div', 'incident-options', { class: 'em-room-options' }, list(def.options).map((option, index) => h('div', 'option-' + index, { class: 'em-card' }, [h('h3', 'title', {}, [option.name || option.label || '选择 ' + (index + 1)]), p('description', describe(option)), costs(ui, 'cost', option.cost), button('incident-' + index, option.label || option.name || '接受选择', 'incident', { index }, { disabled: !!view.busy || option.disabled || option.available === false, reason: option.reason })]))), p('skip-reminder', '每个变局均提供可拒绝或付代价离开的选项，选择前请看清收益与代价。')])])]);
}
export function result(ui, view) {
  const quote = view.result && (view.result.quote || view.result) || {};
  const success = quote.reason === 'extract' || quote.reason === 'EXTRACT' || quote.success === true;
  const lost = quote.lost || quote.losses || {};
  const remains = view.rescueAvailable !== undefined ? view.rescueAvailable : hasCargo(lost);
  const rescue = !success && remains && view.service && view.service.adReady && !quote.rescued && !quote.rescueUsed;
  return h('section', 'result', { class: 'em-screen', 'data-ui-id': 'result-screen' }, [h('header', 'result-header', { class: 'em-top' }, [h('h1', 'title', {}, [success ? '携余烬归来' : '远行止步']), h('span', 'game-status', { class: 'em-badge', 'data-ui-id': 'game-status' }, [success ? '撤离结算' : '失败结算']), button('result-settings', '设置', null, {}, { local: 'settings' })]), h('main', 'result-content', { class: 'em-content' }, [h('div', 'result-columns', { class: 'em-columns' }, [panel('result-summary', '本趟结算', [h('div','result-illustration',{class:'em-result-illustration '+(success?'em-result-success':'em-result-failure'),'data-ui-id':'result-illustration','data-result-variant':success?'success':'failure'},[image(ui, success ? 'brand_result_ok' : 'brand_result_fail', success ? '撤离成功结算插画' : '远行失败结算插画', 'em-result-art')]), p('reason', '止步缘由：' + reasonText(quote.reason), 'em-emphasis'), p('depth', '抵达深度 ' + number(quote.depth)), p('seed-label', '远征纪闻'), p('seed', quote.seed || view.run && view.run.seed || '暂无纪闻', 'em-seed'), p('safe-inventory', '塔内原有库存不受本趟失败影响。'), p('return-help', '回塔后先看经营与科技：升级戒指容量、塔基础强化，再制造预置模块。', 'em-note em-warn'),
    ], 'em-result-hero'),
    panel('result-ledger', '物资去向 · 逐项列明', [title('packed-title', '已装入戒指的收获'), cargo(ui, 'packed', quote.gained || quote.packed || quote.cargo || quote.delta && quote.delta.inventory || { materials: quote.materials, tokens: quote.tokens, modules: quote.returnedModules }), title('treasures-title', '宝物与图纸'), cargo(ui, 'treasures', { treasures: quote.treasures, blueprints: quote.blueprints, shards: quote.shards }), title('unpacked-title', '未装入 / 仓库溢出'), cargo(ui, 'unpacked', quote.unpacked || quote.pack && quote.pack.unpacked || quote.overflow, '没有未装入物资'), title('scrapped-title', '报废模块与防线'), cargo(ui, 'scrapped', { modules: quote.scrappedModules || quote.scrapped || [] }, '无报废模块'), title('protection-title', '失败护持'), cargo(ui, 'protection', quote.protected || quote.protection, '没有受护材料'), title('salvage-title', '残骸回收'), cargo(ui, 'salvage', quote.salvage || quote.recovered, '没有回收材料'), !success ? panel('losses', '本趟剩余损失', [cargo(ui, 'lost', lost), rescue ? button('ad-rescue', '召回一件遗物', 'ad', { scene: 'rescue' }, { disabled: !!view.busy, primary: true }) : p('rescue-unavailable', remains ? '召回暂不可用，或本趟已使用。' : '没有可召回的剩余损失。')]) : null])])]),resultActions(view,quote)]);
}
function resultActions(view,quote){
  return h('footer','result-actions',{class:'em-action-footer'},[
    button('back-home','回塔 · 把收获变成成长','backHome',{}, {primary:true,disabled:!!view.busy || !!view.overflow}),
    button('copy-seed','复制纪闻','copySeed',{seed:quote.seed}),
    button('share','分享纪闻','share',{seed:quote.seed},{disabled:!!view.busy || !!(view.service && view.service.shareReady===false)})
  ]);
}
function hasCargo(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.keys(value).some(key => Array.isArray(value[key]) ? value[key].length > 0 : typeof value[key] === 'number' ? value[key] > 0 : value[key] && typeof value[key] === 'object' ? hasCargo(value[key]) : false);
}
function reasonText(reason) { return ({ extract: '主动撤离', EXTRACT: '主动撤离', core: '法核崩解', CORE: '法核崩解', failed: '防线失守', FAIL: '防线失守', collectors: '采集器全部损毁', interrupted: '远行中断' })[reason] || '远行结束'; }
