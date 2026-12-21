import { h, p, button, image, number, list, find, level, quote, costs, costText, describe, definitionImage, materialIcon, MATERIAL_NAMES } from './emberParts.js';
import { BUILDINGS, TECH_GROUPS, TECH_NAMES, inventory, moduleDefinitions, modules, moduleKind, homeState, homeButton, homePager, homeRead, requirementText } from './emberHomeData.js';
import { BUILDINGS as FACILITY_DEFINITIONS, MODULES } from '../systems/home/definitions.js';
import { HOME_BALANCE, MATERIALS, TECHNOLOGIES } from '../systems/home/index.js';

// These are presentation pages, not a second economic model. Every purchase
// consumes the controller's real quote and still dispatches the original command.
const MODES = {
  workshop: [['upgrade', '设施'], ['craft', '制造'], ['links', '装备']],
  library: [['upgrade', '设施'], ['links', '研究']],
  greenhouse: [['upgrade', '设施'], ['idle', '离塔产出']],
  altar: [['upgrade', '设施'], ['donate', '捐献'], ['links', '英雄']],
  warehouse: [['upgrade', '设施'], ['stock', '库存'], ['exchange', '兑换'], ['idle', '离塔产出']],
  ringWorkshop: [['upgrade', '设施'], ['links', '戒指']],
  trainingGround: [['upgrade', '设施'], ['links', '训练']]
};
const EXCHANGE_AMOUNTS = [1, 5, 25].map(count => count * HOME_BALANCE.exchangeInput);
const FACILITY_HELP = '带回材料 → 建造设施 → 研究戒指与塔阵 → 制造模块 → 出发。经营升级只影响下一趟，不增加战场防线容量。';
const MODULE_HELP = '模块按件携带。部署到防线后即报废，拆塔不会还原；未部署的模块成功撤离可以带回。';
function boundedIndex(value, count) { return Math.max(0, Math.min(Math.max(0, count - 1), Number.isSafeInteger(value) ? value : 0)); }
function brief(value, limit = 38) {
  const content = String(value || '');
  return content.length > limit ? content.slice(0, limit - 1) + '…' : content;
}
function rawQuote(view, key) {
  const value = view.homeQuotes?.[key];
  return value && typeof value === 'object' ? value : null;
}
function quoteReady(view, key) {
  const raw = rawQuote(view, key);
  return !!raw && raw.ok === true && raw.enabled !== false && raw.available !== false && raw.maxed !== true;
}
function note(key, value, important = false) {
  return p(key, value, 'em-fac-note' + (important ? ' em-fac-notice' : ''));
}
function heading(key, name, subline, reader) {
  return h('header', key, { class: 'em-fac-heading' }, [h('div', key + '-copy', {}, [h('h2', key + '-name', {}, [name]), note(key + '-subline', subline)]), reader]);
}
function actionRow(key, children) { return h('div', key, { class: 'em-fac-action-row' }, children); }
function passage(key, value, extra) {
  return h('div', key, { class: 'em-fac-passage' }, [note(key + '-text', brief(value)), extra]);
}
function pageContent(key, children) { return h('section', key, { class: 'em-fac-page' }, children); }
function quoteAction(ui, view, key, label, payload, quoteKey, reason = '') {
  const q = quote(view, quoteKey);
  return h('footer', key + '-action', { class: 'em-fac-transaction' }, [
    costs(ui, key + '-cost', q.cost),
    button(key, label, 'home', payload, { primary: true, disabled: !!view.busy || !quoteReady(view, quoteKey), reason: reason || q.message || (!rawQuote(view, quoteKey) ? '耗费核算尚未就绪' : '') })
  ]);
}
function facilityDefinition(view, id) {
  return find(view.buildings, id) || find(FACILITY_DEFINITIONS, id);
}
function facilityBenefit(view, id, current) {
  const stats = view.stats || {};
  if (id === 'greenhouse') return current ? '草药 ' + number(current * HOME_BALANCE.herbPerMinutePerLevel) + ' / 分钟；离塔期间最多累计 ' + number(HOME_BALANCE.idleMaxMs / 3600000) + ' 小时。' : '建造后开始累计离塔产出；不会追溯建造前的产出。';
  if (id === 'warehouse') return '每种材料独立容量 ' + number(stats.storageCapacity ?? stats.warehouseCapacity ?? stats.warehouse ?? view.storage?.capacity) + '；金属 ' + number(level(view.profile?.buildings?.greenhouse) > 0 ? current * HOME_BALANCE.metalPerMinutePerWarehouse : 0) + ' / 分钟（需温室）。';
  if (id === 'ringWorkshop') return '当前戒指 ' + number(stats.capacity) + ' 格，材料单格堆叠 ' + number(stats.stack) + '。扩容与堆叠由对应科技决定。';
  if (id === 'trainingGround') {
    const training = rawQuote(view, 'train:' + (view.profile?.selectedHero || 'mage'));
    return '当前训练等级上限 ' + number(training?.maxLevel) + '；训练与英雄当前等级、材料余额分别校验。';
  }
  if (id === 'altar') return '招募、重伤恢复与遗物捐献。捐献只扩大下一趟的随机遗物池，不保留遗物本体。';
  if (id === 'library') return current ? '已开放图书馆科技；高阶研究与探索地点仍需满足各自前置。' : '建造后开放图书馆科技，探索地点仍按各自蓝图与设施前置解锁。';
  return current ? '已开放三种预置模块制造与英雄装备升级；模块容量按经营核算校验。' : '建造后开放预置模块制造与英雄装备升级。';
}
function facilityOrbit(ui, view, selected) {
  return h('nav', 'facility-orbit', { class: 'em-fac-orbit', 'aria-label': '选择地下设施' }, BUILDINGS.map(([id, name, art], index) => {
    const current = level(view.profile?.buildings?.[id]);
    return homeButton('facility-select-' + id, [image(ui, definitionImage(facilityDefinition(view, id), 'home_module_' + art), '', 'em-fac-selector-art'), h('span', 'label', {}, [name])], { facilityId: id, facilityMode: 'upgrade' }, {
      selected: selected === id, class: 'em-fac-orbit-item em-fac-orbit-' + index,
      ariaLabel: name + '，' + (current ? '等级' + current : '未建造')
    });
  }));
}
function upgradePage(ui, view, def, current, q, quoteKey) {
  const raw = rawQuote(view, quoteKey);
  const max = raw?.maxLevel ?? def.maxLevel;
  const maxed = typeof max === 'number' && current >= max;
  const requirements = requirementText(view, quoteKey, def);
  return pageContent('facility-upgrade', [
    passage('facility-benefit', facilityBenefit(view, def.id, current)),
    note('facility-upgrade-status', brief(maxed ? '已达设施上限；功能仍可使用。' : q.message || (requirements ? '完整前置见右上说明。' : '耗费由经营系统实时核算。'), 24), !quoteReady(view, quoteKey)),
    maxed ? h('footer', 'facility-maxed', { class: 'em-fac-transaction' }, [note('facility-maxed-note', '已完成全部设施升级'), button('building-' + def.id, '设施已满级', 'home', { type: 'building', id: def.id }, { disabled: true, reason: q.message || '已达到设施上限' })]) : quoteAction(ui, view, 'building-' + def.id, current ? '升级至 ' + (current + 1) + ' 级' : '建造' + def.name, { type: 'building', id: def.id }, quoteKey)
  ]);
}
function craftPage(ui, view, state) {
  const definitions = moduleDefinitions(view);
  const all = MODULES.map(base => Object.assign({}, base, find(definitions, base.id) || {}));
  const index = boundedIndex(state.facilityCraftIndex, all.length);
  const def = all[index];
  const key = 'craft:' + def.id;
  const q = quote(view, key);
  const raw = rawQuote(view, key);
  const owned = modules(view).filter(item => moduleKind(item) === def.id).length;
  return pageContent('facility-craft', [
    h('div', 'craft-presentation', { class: 'em-fac-item-line' }, [image(ui, definitionImage(def, 'module_icon_' + def.id), '', 'em-fac-item-art'), h('div', 'copy', {}, [h('h3', 'name', {}, [def.name]), note('craft-size', '占 ' + number(raw?.slots ?? def.slots) + ' 格 · 库存 ' + owned + ' 件')]), homePager('craft-page', index, all.length, 'facilityCraftIndex')]),
    passage('craft-condition', q.message || (raw?.usedSlots !== undefined ? '模块已占 ' + number(raw.usedSlots) + ' / ' + number(raw.capacity) + ' 格；部署后报废。' : MODULE_HELP)),
    quoteAction(ui, view, 'craft-' + def.id, '制造模块', { type: 'craft', id: def.id, kind: def.id }, key)
  ]);
}
function idlePage(ui, view) {
  const key = rawQuote(view, 'idle:idle') ? 'idle:idle' : 'idle';
  const raw = rawQuote(view, key);
  const q = quote(view, key);
  const reward = raw?.reward || {};
  const rewardRows = MATERIALS.filter(id => typeof reward[id] === 'number');
  const info = [
    q.message,
    '离塔产出由营地历书计算，最多结算 ' + number((raw?.maxElapsedMs ?? HOME_BALANCE.idleMaxMs) / 3600000) + ' 小时。首次领取仅建立计时，不追溯奖励。',
    '温室生产草药；温室已建成时，仓库同时生产金属，按整分钟结算。升级温室或仓库会结算旧等级区间，并以当前历书时刻建立新起算点；历书不可用时暂停累计，不追溯升级后收益。',
    '容量不足时本次不领取、不扣费。'
  ].filter(Boolean).join('\n\n');
  return pageContent('facility-idle', [
    h('div', 'idle-rewards', { class: 'em-fac-rewards', 'aria-label': '离塔可领取产出' }, rewardRows.length ? rewardRows.map(id => h('div', id, { class: 'em-fac-reward' }, [image(ui, materialIcon(id), '', 'em-fac-item-art'), h('span', 'amount', {}, [(MATERIAL_NAMES[id] || id) + ' ' + number(reward[id])])])) : [note('idle-empty', raw ? '当前没有可领取材料，或尚未建立计时。' : '正在等候离塔产出核算。')]),
    passage('idle-state', q.message || (typeof raw?.elapsedMs === 'number' ? '本次累计 ' + number(Math.max(0, raw.elapsedMs) / 60000) + ' 分钟。' : '历书不可用时不会推演产出。'), homeRead('idle-instructions', '离塔产出与仓库容量', info)),
    actionRow('idle-action', [button('claim-idle', '领取离塔产出', 'home', { type: 'idle', id: 'idle' }, { primary: true, disabled: !!view.busy || !quoteReady(view, key), reason: q.message || (!raw ? '等待离塔产出核算' : '') })])
  ]);
}
function warehouseCapacity(view) { return view.stats?.storageCapacity ?? view.stats?.warehouseCapacity ?? view.stats?.warehouse ?? view.storage?.capacity; }
function stockPage(ui, view, state) {
  const stock = inventory(view);
  const ids = MATERIALS.concat(Object.keys(stock).filter(id => !MATERIALS.includes(id) && typeof stock[id] === 'number'));
  const index = boundedIndex(state.facilityStockIndex, ids.length);
  const id = ids[index];
  return pageContent('facility-stock', [
    h('div', 'stock-selected', { class: 'em-fac-item-line' }, [image(ui, materialIcon(id), '', 'em-fac-item-art'), h('div', 'copy', {}, [h('h3', 'name', {}, [MATERIAL_NAMES[id] || id]), note('amount', '库存 ' + number(stock[id]), true)]), homePager('stock-page', index, ids.length, 'facilityStockIndex')]),
    note('stock-capacity', '每种材料容量 ' + number(warehouseCapacity(view)) + '。各类材料不共享容量。'),
    actionRow('stock-actions', [homeButton('warehouse-open-exchange', '兑换材料', { facilityMode: 'exchange' }), homeRead('warehouse-policy', '仓库收支', '各类材料分别受仓库容量限制。离塔产出与兑换容量不足时会被经营核算拒绝；远行带回的超额物资需要明确确认，不会在此自动丢弃。')])
  ]);
}
function exchangePage(ui, view, state) {
  const from = MATERIALS.includes(state.facilityExchangeFrom) ? state.facilityExchangeFrom : MATERIALS[0];
  const to = MATERIALS.includes(state.facilityExchangeTo) ? state.facilityExchangeTo : MATERIALS[1];
  const amount = EXCHANGE_AMOUNTS.includes(state.facilityExchangeAmount) ? state.facilityExchangeAmount : EXCHANGE_AMOUNTS[0];
  const nextMaterial = id => MATERIALS[(MATERIALS.indexOf(id) + 1) % MATERIALS.length];
  const key = 'exchange:' + from + ':' + to + ':' + amount;
  const raw = rawQuote(view, key);
  const q = quote(view, key);
  const instructions = ['点击左右材料图标切换材料；投入必须为 ' + HOME_BALANCE.exchangeInput + ' 的整数倍。', '当前基础兑换比例 ' + HOME_BALANCE.exchangeInput + ' : ' + HOME_BALANCE.exchangeOutput + '。兑换需要已建造仓库，并受库存与目标材料容量限制。', q.message, raw ? '本次费用：' + costText(q.cost) + '\n本次所得：' + costText(raw.reward) : '正在等候此组合的耗费核算。'].filter(Boolean).join('\n\n');
  if (state.facilityExchangeStep === 'confirm') return pageContent('facility-exchange-confirm', [
    h('div', 'exchange-preview', { class: 'em-fac-item-line' }, [image(ui, materialIcon(to), '', 'em-fac-item-art'), h('div', 'copy', {}, [h('h3', 'name', {}, [MATERIAL_NAMES[from] + ' → ' + MATERIAL_NAMES[to]]), note('exchange-result', raw?.reward ? '换得 ' + costText(raw.reward) : '正在等候兑换所得')]), homeRead('exchange-instructions', '材料兑换', instructions)]),
    note('exchange-status', brief(q.message || (from === to ? '不可兑换相同材料，请返回重新选择。' : raw ? '耗费已就绪；确认后由经营系统再次校验。' : '兑换耗费核算待就绪，暂不可提交。')), !quoteReady(view, key)),
    h('footer', 'exchange-transaction', { class: 'em-fac-transaction' }, [costs(ui, 'exchange-cost', q.cost), actionRow('exchange-actions', [homeButton('exchange-back', '重选', { facilityExchangeStep: 'choose' }), button('exchange-confirm', '确认兑换', 'home', { type: 'exchange', from, to, amount }, { primary: true, disabled: !!view.busy || from === to || !quoteReady(view, key), reason: q.message || (!raw ? '兑换耗费核算尚未就绪' : '') })])])
  ]);
  return pageContent('facility-exchange', [
    h('div', 'exchange-pair', { class: 'em-fac-exchange-pair' }, [
      homeButton('exchange-from', [image(ui, materialIcon(from), '', 'em-fac-choice-art'), h('span', 'label', {}, ['交出 · ' + MATERIAL_NAMES[from]])], { facilityExchangeFrom: nextMaterial(from) }, { class: 'em-fac-material-choice', ariaLabel: '交出' + MATERIAL_NAMES[from] + '，点击切换材料' }),
      h('span', 'arrow', { class: 'em-fac-exchange-arrow', 'aria-hidden': 'true' }, ['→']),
      homeButton('exchange-to', [image(ui, materialIcon(to), '', 'em-fac-choice-art'), h('span', 'label', {}, ['换得 · ' + MATERIAL_NAMES[to]])], { facilityExchangeTo: nextMaterial(to) }, { class: 'em-fac-material-choice', ariaLabel: '换得' + MATERIAL_NAMES[to] + '，点击切换材料' })
    ]),
    h('div', 'exchange-amounts', { class: 'em-fac-amounts', 'aria-label': '选择投入数量，均为合规倍数' }, EXCHANGE_AMOUNTS.map(count => homeButton('exchange-amount-' + count, '投入 ' + count, { facilityExchangeAmount: count }, { selected: amount === count }))),
    actionRow('exchange-selection-actions', [homeRead('exchange-selection-instructions', '材料兑换', instructions), homeButton('exchange-review', from === to ? '请选择不同材料' : '查看耗费核算', { facilityExchangeStep: 'confirm' }, { primary: true, disabled: from === to })])
  ]);
}
function donationPage(ui, view, state) {
  const ids = HOME_BALANCE.donationRelics;
  const index = boundedIndex(state.facilityDonationIndex, ids.length);
  const id = ids[index];
  const entry = list(view.sanctuary).find(item => (item.relicId || item.id) === id);
  const def = find(view.catalog?.relics, id) || entry?.definition || entry || {};
  const count = view.profile?.progress?.donations?.[id] ?? entry?.count ?? entry?.value ?? 0;
  const unlocked = (view.profile?.progress?.relicUnlocks || []).includes(id);
  const known = count > 0 || unlocked;
  const name = known ? def.name || '遗物凭证' : '尚未带回的遗物凭证';
  const key = 'donate:' + id;
  const raw = rawQuote(view, key);
  const q = quote(view, key);
  return pageContent('facility-donation', [
    h('div', 'donation-selected', { class: 'em-fac-item-line' }, [image(ui, known ? definitionImage(def, 'ui_relic_slot_empty') : 'ui_relic_slot_empty', '', 'em-fac-item-art'), h('div', 'copy', {}, [h('h3', 'name', {}, [name]), note('stock', '可用凭证 ' + number(count) + (unlocked ? ' · 已解锁' : ''))]), homePager('donation-page', index, ids.length, 'facilityDonationIndex')]),
    passage('donation-state', unlocked ? '随机遗物池已扩展，无需再次捐献。' : q.message || '捐献后仅扩大随机池，不增加固定数值奖励。'),
    h('footer', 'donation-transaction', { class: 'em-fac-transaction' }, [note('donation-cost', unlocked ? '此项目已完成' : raw?.voucherCost?.[id] !== undefined ? '消耗对应凭证 ×' + number(raw.voucherCost[id]) : '凭证消耗以经营核算为准'), button('donate-' + id, unlocked ? '已解锁遗物池' : '捐献凭证', 'home', { type: 'donate', id }, { primary: true, disabled: !!view.busy || unlocked || !quoteReady(view, key), reason: q.message })])
  ]);
}
function linksPage(ui, view, def, current) {
  let intro = facilityBenefit(view, def.id, current);
  let links;
  if (def.id === 'altar') links = [button('altar-heroes-shortcut', '招募与重伤恢复', 'tab', { tab: 'heroes' }), button('altar-sanctuary-shortcut', '图鉴 · 遗物圣所', 'tab', { tab: 'codex' })];
  else if (def.id === 'trainingGround') links = [button('training-heroes-shortcut', '前往英雄训练', 'tab', { tab: 'heroes' })];
  else if (def.id === 'ringWorkshop') links = [button('ring-research-shortcut', '前往戒指科技', 'tab', { tab: 'research' }), button('prepare-shortcut', '戒指装包与出发', 'tab', { tab: 'prepare' })];
  else if (def.id === 'library') links = [button('library-research-shortcut', '翻开六分支科技', 'tab', { tab: 'research' }), button('library-prepare-shortcut', '探索地点与蓝图前置', 'tab', { tab: 'prepare' })];
  else {
    intro = '装备升级在英雄历练中逐槽操作；每次升级消耗经营核算中的材料。';
    links = [button('workshop-equipment-shortcut', '前往英雄装备', 'tab', { tab: 'heroes' }), button('workshop-prepare-shortcut', '携带预置模块出发', 'tab', { tab: 'prepare' })];
  }
  return pageContent('facility-links', [passage('facility-links-intro', intro), h('nav', 'facility-links-actions', { class: 'em-fac-links', 'aria-label': def.name + '相关功能' }, links), homeRead('facility-help', '经营与下一趟', FACILITY_HELP + '\n\n' + intro)]);
}

export function facilitiesView(ui, view) {
  const state = homeState(ui);
  const selected = BUILDINGS.find(item => item[0] === state.facilityId) || BUILDINGS[0];
  const [id, name, art] = selected;
  const def = facilityDefinition(view, id) || { id, name };
  const current = level(view.profile?.buildings?.[id]);
  const modes = MODES[id];
  const mode = modes.some(item => item[0] === state.facilityMode) ? state.facilityMode : 'upgrade';
  const quoteKey = 'building:' + id;
  const raw = rawQuote(view, quoteKey);
  const q = quote(view, quoteKey);
  const max = raw?.maxLevel ?? def.maxLevel;
  let help = [describe(def), facilityBenefit(view, id, current), requirementText(view, quoteKey, def), q.message, '下一等级费用：' + costText(q.cost), FACILITY_HELP].filter(Boolean).join('\n\n');
  if (mode === 'craft') {
    const crafted = MODULES[boundedIndex(state.facilityCraftIndex, MODULES.length)];
    const craftDef = find(moduleDefinitions(view), crafted.id) || crafted;
    const craftQuote = quote(view, 'craft:' + crafted.id);
    help = [craftDef.name, describe(craftDef), craftQuote.message, '本次制造费用：' + costText(craftQuote.cost), MODULE_HELP].filter(Boolean).join('\n\n');
  } else if (mode === 'donate') {
    const relicId = HOME_BALANCE.donationRelics[boundedIndex(state.facilityDonationIndex, HOME_BALANCE.donationRelics.length)];
    const relic = find(view.catalog?.relics, relicId);
    const discovered = (view.profile?.progress?.donations?.[relicId] || 0) > 0 || (view.profile?.progress?.relicUnlocks || []).includes(relicId);
    help = [discovered ? relic?.name || '遗物凭证' : '尚未带回的遗物凭证', discovered ? describe(relic) : '实际获得并成功带回后，才显示这件遗物的名称与图像。', quote(view, 'donate:' + relicId).message, '只消耗对应的独立遗物捐献凭证，不消耗普通材料，不保留遗物本体。解锁只扩大下一趟随机池；今日熔炼兑换可在魔潮图鉴的圣所页查看。'].filter(Boolean).join('\n\n');
  }
  const content = mode === 'craft' ? craftPage(ui, view, state) : mode === 'idle' ? idlePage(ui, view) : mode === 'stock' ? stockPage(ui, view, state) : mode === 'exchange' ? exchangePage(ui, view, state) : mode === 'donate' ? donationPage(ui, view, state) : mode === 'links' ? linksPage(ui, view, def, current) : upgradePage(ui, view, def, current, q, quoteKey);
  return h('div', 'facilities-view', { class: 'em-home-module em-facilities', 'data-ui-id': 'home-facilities', 'data-facility-id': id, 'data-facility-mode': mode }, [
    h('section', 'facility-art-area', { class: 'em-home-art-area em-fac-art-area', 'aria-label': '地下空间设施选择' }, [
      h('div', 'facility-stage', { class: 'em-fac-art-stage', 'aria-hidden': 'true' }, [image(ui, definitionImage(def, 'home_module_' + art), '', 'em-fac-feature-art')]),
      facilityOrbit(ui, view, id),
      p('facility-location', '地下空间 · 七座设施', 'em-fac-location')
    ]),
    h('aside', 'facility-detail', { class: 'em-home-detail em-fac-detail', 'aria-label': name + '详情' }, [
      heading('facility-heading', def.name || name, current ? '等级 ' + current + ' / ' + number(max) : '尚未建造', homeRead('facility-full-details', name, help)),
      h('nav', 'facility-modes', { class: 'em-fac-mode-nav', 'aria-label': name + '功能页' }, modes.map(([key, label]) => homeButton('facility-mode-' + key, label, { facilityMode: key }, { selected: mode === key }))),
      content
    ])
  ]);
}

function researchOrbit(ui, selected) {
  return h('nav', 'research-branches', { class: 'em-fac-orbit em-research-orbit', 'aria-label': '六分支科技书页' }, TECH_GROUPS.map(([id, name], index) => homeButton('research-branch-' + id, [image(ui, 'tech_' + id + '_lv1', '', 'em-fac-selector-art'), h('span', 'label', {}, [name])], { researchBranch: id, researchIndex: 0 }, { selected: selected === id, class: 'em-fac-orbit-item em-fac-orbit-' + index, ariaLabel: '翻开' + name + '分支' })));
}
export function researchView(ui, view) {
  const state = homeState(ui);
  const branch = TECH_GROUPS.find(item => item[0] === state.researchBranch) || TECH_GROUPS[0];
  const [branchId, branchName, ids] = branch;
  const index = boundedIndex(state.researchIndex, ids.length);
  const id = ids[index];
  const def = find(view.technologies, id) || find(TECHNOLOGIES, id) || { id, name: TECH_NAMES[id] };
  const key = 'research:' + id;
  const raw = rawQuote(view, key);
  const q = quote(view, key);
  const current = level(view.profile?.technologies?.[id] ?? view.profile?.tech?.[id]);
  const max = raw?.maxLevel ?? def.maxLevel;
  const maxed = typeof max === 'number' && current >= max;
  const waiting = raw?.phase === 'waiting';
  const complete = raw?.phase === 'complete';
  const activeId = raw?.activeId || view.profile?.research?.id;
  const activeBranch = TECH_GROUPS.find(group => group[2].includes(activeId));
  const activeIndex = activeBranch ? activeBranch[2].indexOf(activeId) : 0;
  const activeDef = find(view.technologies, activeId) || find(TECHNOLOGIES, activeId);
  const activeQuote = activeId ? rawQuote(view, 'research:' + activeId) : null;
  const requirements = requirementText(view, key, def);
  const status = maxed ? '此节点已达研究上限。' : complete ? '研究已完成，领取后才会更新科技等级。' : waiting ? '研究剩余 ' + number(typeof raw.remainingMs === 'number' ? Math.ceil(raw.remainingMs / 1000) : undefined) + ' 秒' : q.message || (raw?.durationMs ? '研究用时 ' + number(Math.ceil(raw.durationMs / 1000)) + ' 秒' : '等候研究耗费核算。');
  const info = [describe(def), '当前等级 ' + current + ' / ' + number(max), requirements, q.message, '本次费用：' + costText(q.cost), status, '每次只能进行一项科技。进度与完成状态以营地历书与经营核算为准，页面不会用本机时钟推演。升级只影响下一趟。'].filter(Boolean).join('\n\n');
  const adReady = !!view.service?.adReady && !!activeId && activeQuote?.phase === 'waiting' && typeof activeQuote.remainingMs === 'number' && activeQuote.remainingMs > 0;
  return h('div', 'research-view', { class: 'em-home-module em-research', 'data-ui-id': 'research-view', 'data-research-branch': branchId, 'data-research-id': id }, [
    h('section', 'research-art-area', { class: 'em-home-art-area em-fac-art-area', 'aria-label': '选择科技分支' }, [
      h('div', 'research-book', { class: 'em-fac-art-stage em-research-book', 'aria-hidden': 'true' }, [image(ui, 'tech_' + branchId + '_lv' + Math.min(3, index + 1), '', 'em-fac-feature-art')]),
      researchOrbit(ui, branchId), p('research-location', '六分支 · ' + branchName + '书页', 'em-fac-location')
    ]),
    h('aside', 'research-detail', { class: 'em-home-detail em-fac-detail', 'aria-label': '单项科技详情' }, [
      heading('research-heading', def.name || TECH_NAMES[id], branchName + ' · 等级 ' + current + ' / ' + number(max), homeRead('research-full-details', def.name || TECH_NAMES[id], info)),
      h('div', 'research-navigation', { class: 'em-research-navigation' }, [homePager('research-page', index, ids.length, 'researchIndex'), activeId && activeId !== id && activeBranch ? homeButton('research-open-active', brief(activeDef?.name || TECH_NAMES[activeId] || '当前研究', 9) + (activeQuote?.phase === 'complete' ? ' · 待领取' : ' · 进行中'), { researchBranch: activeBranch[0], researchIndex: activeIndex }, { class: 'em-research-active', ariaLabel: '查看当前研究' }) : note('research-page-label', '一次只研究一个节点')]),
      pageContent('research-node', [
        passage('research-effect', describe(def) || '此节点的效果说明待目录就绪。'),
        h('div', 'research-conditions', { class: 'em-fac-passage' }, [note('research-state', brief(status), !maxed && !complete && !quoteReady(view, key)), homeButton('research-requirements', '前置', { readingTitle: (def.name || TECH_NAMES[id]) + ' · 前置与状态', readingText: [requirements || '前置以当前经营核算校验。', status, q.message].filter(Boolean).join('\n\n') }, { class: 'em-home-mini', ariaLabel: '查看完整前置与研究状态' })]),
        h('footer', 'research-transaction', { class: 'em-fac-transaction em-research-transaction' }, [costs(ui, 'research-cost', q.cost), actionRow('research-actions', [
          button('research-' + id, maxed ? '已达上限' : complete ? '领取研究成果' : waiting ? '研究进行中' : '开始研究', 'home', { type: 'research', id }, { primary: true, disabled: !!view.busy || maxed || waiting || !quoteReady(view, key), reason: q.message || (!raw ? '研究耗费核算尚未就绪' : '') }),
          button('ad-research', '加速', 'ad', { scene: 'research' }, { disabled: !!view.busy || !adReady, reason: adReady ? '由圣所核验后加速，不会自动显现' : '需显影法阵就绪且确有进行中的研究', ariaLabel: '幻象研究加速' })
        ])])
      ])
    ])
  ]);
}
