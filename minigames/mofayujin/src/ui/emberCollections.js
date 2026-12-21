import { h, p, button, image, number, list, find, level, costs, costText, quote, catalog, describe, definitionImage } from './emberParts.js';
import { heroes, heroArt, heroState, ownedHero, homeState, homeButton, homePager, homeRead } from './emberHomeData.js';

// Presentation state only. All spending, discovery, order recovery and rights
// remain owned by the existing commands and their authoritative adapters.
const CATEGORY_NAMES = { affix: '魔潮词缀', relic: '遗物', enemy: '怪物', incident: '变局', roomEvent: '探索事件', chest: '宝箱', merchant: '探索商人', trap: '陷阱', treasure: '宝物', blueprint: '图纸', point: '地点', hero: '英雄', module: '预置模块', building: '营地建筑', tower: '防御塔' };
const EQUIPMENT_NAMES = ['法器', '护符', '披风'];
const CODEX_POLICY = '仅实际遭遇或获得的内容会记录为发现，打开目录不会增加发现数。扩池由规则自动结算，下一趟生效，无需领取。';
const SANCTUARY_POLICY = '遗物本体不跨趟保留。带回圣所凭证后可捐献解锁新遗物，只扩大随机池，不会获得跨趟遗物属性。每次消耗一枚对应凭证。';
const SMELT_POLICY = '消耗一件成功带回的宝物与20魔晶，换取对应圣所凭证；凭证只扩展遗物池。具体消耗的宝物由熔炼规则选定。唤请幻象仅轮换今日熔炼目录，不直接赠予凭证。';
const PURCHASE_POLICY = '仅在点击购置后进入圣所核验流程；未收到有效核验凭据不会发放信物。信物不从本地纪事推演恢复。待核验时可凭旧契查询，不重复开具新契。';

function pageIndex(value, count) {
  return Math.max(0, Math.min(Math.max(0, count - 1), Number.isFinite(value) ? Math.floor(value) : 0));
}
function short(value, length = 64) {
  const source = String(value || '');
  return source.length > length ? source.slice(0, length) + '…' : source;
}
function modeTabs(id, items, field, selected) {
  return h('nav', id, { class: 'em-collection-modes', 'aria-label': '子页选择' }, items.map(([mode, label]) => homeButton(id + '-' + mode, label, { [field]: mode }, { selected: selected === mode })));
}
function collection(key, heading, tabs, body) {
  return h('section', key, { class: 'em-home-module em-collection em-collection-' + key, 'data-ui-id': key + '-module', 'aria-label': heading }, [
    h('header', key + '-head', { class: 'em-collection-head' }, [h('h2', key + '-title', { class: 'em-collection-title' }, [heading]), tabs]),
    h('div', key + '-body', { class: 'em-collection-body' }, [body])
  ]);
}
function caption(key, heading, eyebrow) {
  return h('header', key, { class: 'em-collection-caption' }, [eyebrow ? p(key + '-eyebrow', eyebrow, 'em-collection-eyebrow') : null, h('h3', key + '-title', {}, [heading])]);
}
function copy(key, value, length = 64) {
  return p(key, short(value, length), 'em-note em-collection-summary');
}
function detail(key, heading, eyebrow, content, footer) {
  return h('section', key, { class: 'em-home-detail em-collection-detail', 'aria-label': heading }, [caption(key + '-caption', heading, eyebrow), h('div', key + '-copy', { class: 'em-collection-copy' }, content), h('footer', key + '-footer', { class: 'em-collection-footer' }, footer)]);
}
function focusArt(ui, key, asset, label, footer, className = '') {
  return h('div', key, { class: 'em-home-art-area em-collection-art ' + className }, [
    h('div', key + '-object', { class: 'em-collection-object' }, [image(ui, asset, label, 'em-collection-focus-image')]),
    footer ? h('footer', key + '-footer', { class: 'em-collection-art-footer' }, footer) : null
  ]);
}
function spread(key, art, content, className = '') {
  return h('div', key, { class: 'em-collection-spread ' + className }, [art, content]);
}
function quotedAction(ui, view, id, label, payload, q, explanation, disabled = false, price) {
  const full = [explanation, price || costText(q.cost), q.message].filter(Boolean).join('\n\n');
  return h('div', id + '-quote', { class: 'em-collection-quote' }, [
    h('div', id + '-price', { class: 'em-collection-price' }, [price ? p(id + '-cost', price, 'em-note') : costs(ui, id + '-cost', q.cost), homeRead(id + '-read', label + ' · 耗费与条件', full)]),
    q.message ? copy(id + '-reason', q.message, 35) : null,
    button(id, label, 'home', payload, { primary: true, disabled: !!view.busy || disabled || q.disabled, reason: q.message })
  ]);
}
function heroSkills(def) {
  return [def.passive1, def.passive2, def.skill].filter(Boolean).map(skill => typeof skill === 'object' ? [skill.name, describe(skill)].filter(Boolean).join('：') : String(skill));
}
function shardQuote(view, id) {
  // A quote for the generic recruit command is not a quote for shard payment.
  // Missing dedicated quotes remain disabled; never infer spendability here.
  return quote(view, id, undefined, 'recruit-shards');
}

export function heroesView(ui, view) {
  const state = homeState(ui), definitions = heroes(view);
  const def = definitions.find(item => item.id === state.heroId) || definitions.find(item => item.id === view.selectedHero) || definitions[0];
  const index = definitions.indexOf(def), hero = heroState(view, def.id) || {}, owned = ownedHero(view, def.id);
  const current = level(hero) || (owned ? 1 : 0), injured = !!(hero.injury || hero.injuryRuns || hero.injured);
  const allowed = owned ? ['profile', 'train', 'heal', 'equip'] : ['profile', 'recruit-shards', 'recruit-materials'];
  const mode = allowed.includes(state.heroMode) ? state.heroMode : 'profile';
  const slot = pageIndex(state.heroSlot, EQUIPMENT_NAMES.length);
  const equipment = hero.equipment || [], skills = heroSkills(def);
  const fullProfile = [describe(def), owned ? '等级 ' + current + ' / 10；' + (injured ? '重伤：后续光环减弱，可在祭坛治疗。' : '英雄状态良好。') : '尚未招募。可使用3枚共享英雄碎片或200金属招募，以经营规则核验为准。', skills.length ? skills.join('\n') : '两项被动与一项主动，出战与探索共用。', def.skillCooldown ? '主动技能冷却：' + def.skillCooldown + '秒。' : '', '法器、护符、披风是三个数值强化槽；不提供装备掉落、穿脱或替换系统。'].filter(Boolean).join('\n\n');
  const avatarPage = pageIndex(state.heroAvatarPage, Math.ceil(definitions.length / 3));
  const art = h('div', 'hero-art-' + def.id, { class: 'em-home-art-area em-collection-art em-hero-art' }, [
    image(ui, 'hero_' + heroArt(def, index) + '_portrait', def.name, 'em-hero-focus-portrait'),
    h('div', 'hero-equipment', { class: 'em-hero-equip-orbit', 'aria-label': '三个数值强化槽' }, EQUIPMENT_NAMES.map((name, equipmentSlot) => homeButton('hero-equipment-' + def.id + '-' + equipmentSlot, [
      image(ui, 'ui_relic_slot_empty', '', 'em-hero-slot-image'),
      h('span', 'slot-name', { class: 'em-hero-slot-name' }, [name]),
      h('span', 'slot-level', { class: 'em-hero-slot-level' }, [owned ? '等级 ' + level(equipment[equipmentSlot]) : '未招募'])
    ], { heroMode: 'equip', heroSlot: equipmentSlot }, { class: 'em-hero-equipment-slot em-hero-equipment-slot-' + equipmentSlot, selected: mode === 'equip' && slot === equipmentSlot, disabled: !owned, ariaLabel: name + (owned ? '，强化等级' + level(equipment[equipmentSlot]) + '，点击查看强化' : '，招募后可强化') }))),
    h('footer', 'hero-avatars', { class: 'em-hero-avatars', 'aria-label': '切换培养英雄' }, [
      ...definitions.slice(avatarPage * 3, avatarPage * 3 + 3).map((item, avatarIndex) => homeButton('hero-profile-' + item.id, [image(ui, item.avatarAsset || 'hero_' + heroArt(item, avatarPage * 3 + avatarIndex) + '_avatar', '', 'em-hero-avatar-image'), h('span', 'name', {}, [item.name])], { heroId: item.id, heroMode: 'profile', heroSlot: 0 }, { selected: def.id === item.id, class: 'em-hero-avatar', ariaLabel: '查看' + item.name + (ownedHero(view, item.id) ? '' : '，尚未招募') })),
      definitions.length > 3 ? homePager('hero-avatar-page', avatarPage, Math.ceil(definitions.length / 3), 'heroAvatarPage') : null
    ])
  ]);
  let content;
  if (mode === 'train') {
    const q = quote(view, def.id, def.trainCost, 'train');
    const raw = view.homeQuotes?.['train:' + def.id];
    content = detail('hero-training', '训练升级', def.name + ' · 等级 ' + current + ' / 10', [copy('training-shared', '守线与探索共用成长。训练场决定当前等级上限。'), raw?.maxLevel ? p('training-limit', '当前训练上限 ' + number(raw.maxLevel) + ' 级', 'em-emphasis') : null], [quotedAction(ui, view, 'train-' + def.id, current >= 10 ? '等级已满' : '训练升级', { type: 'train', id: def.id }, q, '训练英雄，守线与探索共用成长；当前上限以训练场与经营核算为准。', current >= 10)]);
  } else if (mode === 'heal') {
    const q = quote(view, def.id, def.healCost, 'heal');
    content = detail('hero-treatment', '祭坛治疗', def.name, [p('hero-health', injured ? '重伤 · 光环减弱' : '状态良好', 'em-emphasis'), copy('hero-injury', injured ? '重伤会影响后续远行的光环，可在祭坛消耗草药治疗。' : '没有需要治疗的重伤，不会重复消耗材料。')], [quotedAction(ui, view, 'heal-' + def.id, '祭坛治疗', { type: 'heal', id: def.id }, q, '治疗耗费由重伤程度、疗愈术与经营核算核定。', !injured)]);
  } else if (mode === 'equip') {
    const q = quote(view, def.id + ':' + slot, undefined, 'equip');
    const maxLevel = view.homeQuotes?.['equip:' + def.id + ':' + slot]?.maxLevel;
    content = detail('hero-equipment-detail', EQUIPMENT_NAMES[slot] + '强化', def.name + ' · 数值强化槽', [p('equipment-level', '当前等级 ' + level(equipment[slot]) + (maxLevel ? ' / ' + number(maxLevel) : ''), 'em-emphasis'), copy('equipment-policy', '只强化当前数值槽，不涉及掉落、穿脱或更换装备。点击立绘旁的另外两个槽可切换。')], [quotedAction(ui, view, 'equip-' + def.id + '-' + slot, '强化装备', { type: 'equip', id: def.id, slot }, q, '法器、护符、披风分别保存强化等级。强化耗费与上限以工坊经营核算为准。')]);
  } else if (mode === 'recruit-shards' || mode === 'recruit-materials') {
    const shards = mode === 'recruit-shards';
    const q = shards ? shardQuote(view, def.id) : quote(view, def.id, undefined, 'recruit-materials');
    content = detail('hero-recruitment', shards ? '碎片招募' : '材料招募', def.name + ' · 尚未招募', [copy('recruit-rule', '选择一种方式招募同一位英雄，不会同时扣除两种费用。需由祭坛与当前经营规则核验。'), p('recruit-holding', shards ? '共享英雄碎片：' + number(view.profile?.shards || 0) : '材料方式：金属', 'em-emphasis')], [quotedAction(ui, view, (shards ? 'recruit-shards-' : 'recruit-materials-') + def.id, shards ? '使用碎片招募' : '使用金属招募', { type: 'recruit', id: def.id, payment: shards ? 'shards' : 'materials', ...(shards ? {} : { material: 'metal' }) }, q, '可选3枚共享英雄碎片或200金属招募；当前耗费、祭坛与余额在执行经营命令时核验。')]);
  } else {
    content = detail('hero-profile', def.name, owned ? '等级 ' + current + ' / 10 · ' + (injured ? '重伤' : '状态良好') : '尚未招募', [copy('hero-role', describe(def) || '守线与探索共用成长。'), copy('hero-skills', skills.join(' · ') || '两项被动与一项主动，出战与探索共用。', 54)], [h('div', 'hero-profile-actions', { class: 'em-collection-inline' }, [homeRead('hero-profile-read-' + def.id, def.name + ' · 完整档案', fullProfile), homeButton('hero-open-growth-' + def.id, owned ? '前往训练' : '选择招募', { heroMode: owned ? 'train' : 'recruit-shards' }, { primary: true })])]);
  }
  return collection('heroes', '英雄历练', modeTabs('hero-mode', owned ? [['profile', '档案'], ['train', '训练'], ['heal', '治疗']] : [['profile', '档案'], ['recruit-shards', '碎片招募'], ['recruit-materials', '材料招募']], 'heroMode', mode), spread('hero-chamber', art, content, 'em-hero-chamber'));
}

function directoryView(ui, view, state) {
  const data = view.codex || {}, entries = Array.isArray(data.entries) ? data.entries : [];
  const groups = new Map();
  entries.forEach(entry => {
    const category = entry.category || 'other';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(entry);
  });
  const categories = Array.from(groups, ([id, items]) => ({ id, name: CATEGORY_NAMES[id] || (id === 'other' ? '其他' : id), items }));
  const pages = Math.ceil(categories.length / 5), currentPage = pageIndex(state.codexPage, pages);
  const visible = categories.slice(currentPage * 5, currentPage * 5 + 5);
  const category = visible.find(item => item.id === state.codexCategory) || visible[0];
  const items = category?.items || [], currentEntry = pageIndex(state.codexEntry, items.length), entry = items[currentEntry];
  const discovered = entry?.discovered === true;
  const entryName = entry ? (discovered ? entry.name : '尚未发现') : '等待发现目录';
  const entryText = entry ? (discovered ? entry.description : '远行中实际遭遇或获得后记录。尚未发现的条目不显示真实名称与效果。') : '发现目录尚未就绪，请稍后查看。';
  const index = h('section', 'codex-directory', { class: 'em-book-index', 'aria-label': '分类目录，每页最多五类' }, [
    h('div', 'codex-index-heading', { class: 'em-book-index-heading' }, [p('codex-count', '已发现 ' + number(data.count) + ' / ' + number(data.total), 'em-collection-eyebrow'), h('h3', 'directory-label', {}, ['发现目录'])]),
    h('nav', 'codex-category-tabs', { class: 'em-book-bookmarks', 'aria-label': '当前书页分类' }, visible.map((item, index) => {
      const known = item.items.find(record => record.discovered === true);
      const found = item.items.filter(record => record.discovered === true).length;
      return homeButton('codex-' + item.id, [image(ui, known?.assetId || 'item_blueprint', '', 'em-book-category-icon'), h('span', 'name', {}, [short(item.name, 6)]), h('span', 'count', { class: 'em-book-category-count' }, [found + ' / ' + item.items.length])], { codexCategory: item.id, codexEntry: 0 }, { selected: item.id === category?.id, class: 'em-book-bookmark em-book-bookmark-' + index, ariaLabel: item.name + '，已发现' + found + '，共' + item.items.length + '条' });
    })),
    homePager('codex-category-page', currentPage, pages, 'codexPage')
  ]);
  const record = h('section', 'codex-record', { class: 'em-book-record', 'aria-label': '当前图鉴条目' }, [
    h('div', 'codex-record-focus', { class: 'em-book-record-focus' }, [
      h('div', 'codex-entry-art', { class: 'em-book-entry-art ' + (discovered ? '' : 'is-undiscovered') }, [image(ui, discovered ? entry.assetId || 'ui_relic_slot_empty' : 'ui_relic_slot_empty', discovered ? entryName : '尚未发现的条目', 'em-book-entry-image')]),
      h('div', 'codex-entry-copy', { class: 'em-book-entry-copy' }, [caption('codex-entry-heading', entryName, category?.name || '魔潮图鉴'), copy('codex-entry-description', entryText, 62)])
    ]),
    h('footer', 'codex-entry-footer', { class: 'em-book-entry-footer' }, [homeRead('codex-entry-read', entryName + ' · 完整记录与规则', entryText + '\n\n' + CODEX_POLICY), homePager('codex-entry-page', currentEntry, items.length, 'codexEntry')])
  ]);
  return h('div', 'codex-book', { class: 'em-book-spread' }, [index, record]);
}
function milestonesView(ui, view, state) {
  const data = view.codex || {}, milestones = Array.isArray(data.milestones) ? data.milestones : [];
  const thresholds = [10, 25, 45, 70], index = pageIndex(state.milestonePage, thresholds.length), threshold = thresholds[index];
  const milestone = milestones.find(item => item.count === threshold);
  const unlocked = !!milestone && milestone.enabled !== false && milestone.unlocked === true;
  const reached = milestone?.reached === true;
  const claimed = milestone?.claimed === true;
  const rewardShards = Number(milestone?.rewardShards) || 0;
  const status = unlocked ? '随机池已扩展 · 下一趟生效' : reached ? '已达门槛 · 以规则结算为准' : '继续远行发现新内容';
  const rewardText = rewardShards > 0 ? (claimed ? `里程碑碎片 ×${rewardShards} 已入账` : `首次达标赠英雄碎片 ×${rewardShards}`) : '';
  const explanation = milestone?.description || '扩池内容由图鉴规则提供。';
  const rewardLine = rewardText ? p('milestone-reward', rewardText, 'em-collection-eyebrow') : null;
  return spread('codex-milestones', focusArt(ui, 'milestone-art', 'item_blueprint', '图鉴里程碑', [p('milestone-total', '已发现 ' + number(data.count) + ' / ' + number(data.total), 'em-emphasis'), homePager('codex-milestone-page', index, thresholds.length, 'milestonePage')], 'em-milestone-art'), detail('milestone-detail', threshold + '条发现', '图鉴里程碑 ' + (index + 1) + ' / ' + thresholds.length, [p('milestone-state', status, 'em-emphasis'), rewardLine, copy('milestone-description', explanation, 78)].filter(Boolean), [homeRead('milestone-read-' + threshold, threshold + '条发现 · 扩池说明', explanation + '\n\n' + status + (rewardText ? '\n\n' + rewardText : '') + '\n\n' + CODEX_POLICY)]));
}
function sanctuaryView(ui, view, state) {
  const profile = view.profile || {};
  const tokens = profile.progress?.donations || profile.sanctuaryTokens || profile.tokens || {};
  const entries = list(view.sanctuary || tokens), index = pageIndex(state.sanctuaryPage, entries.length), entry = entries[index];
  const def = entry ? find(catalog(view, 'relics'), entry.relicId || entry.id) || entry : null;
  const name = def?.name || '圣所凭证';
  const q = def ? quote(view, def.id, undefined, 'donate') : null;
  const raw = def ? view.homeQuotes?.['donate:' + def.id] : null;
  const voucherCount = raw?.voucherCost?.[def?.id] ?? raw?.donation ?? 1;
  return spread('sanctuary', focusArt(ui, 'sanctuary-art', def ? definitionImage(def, def.id) : 'home_module_altar', def ? name : '遗物圣所', [p('sanctuary-held', entry ? '可用凭证 ' + number(entry.count !== undefined ? entry.count : entry.value) : '尚无带回的圣所凭证', 'em-emphasis'), homePager('sanctuary-voucher-page', index, entries.length, 'sanctuaryPage')]), detail('sanctuary-detail', def ? name : '遗物圣所', '只捐献成功带回的凭证', [copy('sanctuary-rule', '凭证只解锁新遗物、扩大随机池；遗物本体与属性不跨趟保留。'), def ? copy('sanctuary-description', describe(def), 50) : copy('sanctuary-empty', '先在远行中带回独立凭证，或前往今日熔炼兑换。')], def ? [quotedAction(ui, view, 'donate-' + def.id, '捐献凭证', { type: 'donate', id: def.id }, q, SANCTUARY_POLICY, false, '对应圣所凭证 ×' + number(voucherCount))] : [h('div', 'sanctuary-empty-actions', { class: 'em-collection-inline' }, [homeRead('sanctuary-policy', '圣所捐献规则', SANCTUARY_POLICY), homeButton('sanctuary-open-smelt', '查看熔炼', { bookMode: 'smelt' })]) ]));
}
function smeltView(ui, view, state) {
  const offers = list(view.market), index = pageIndex(state.smeltPage, offers.length), offer = offers[index];
  const def = offer?.definition || {}, name = def.name || offer?.id || '今日熔炼';
  const price = offer ? '宝物 ×' + number(offer.cost?.treasure ?? 1) + ' · 魔晶 ' + number(offer.cost?.crystal ?? 20) : '宝物 ×1 · 魔晶 20';
  const service = view.service || {};
  return spread('smelt', focusArt(ui, 'smelt-art', definitionImage(def, 'ui_icon_ring'), name, [p('smelt-item-number', offers.length ? '凭证目录 ' + (index + 1) + ' / ' + offers.length : '今日暂无可兑换项目', 'em-emphasis'), homePager('smelt-offer-page', index, offers.length, 'smeltPage')]), detail('smelt-detail', name, '每次兑换一件圣所凭证', [p('smelt-cost', price, 'em-emphasis'), copy('smelt-rule', offer ? (offer.available ? '可兑换。宝物换为独立凭证，只扩展遗物池。' : '材料不足或当前项目不可兑换。') : '目录需待营地历书日期就绪；也可能相关遗物均已解锁。')], [
    h('div', 'smelt-actions', { class: 'em-collection-inline' }, [homeRead('smelt-policy', '今日熔炼 · 耗费与规则', price + '\n\n' + SMELT_POLICY), offer ? button('smelt-' + offer.id, '熔炼兑换凭证', 'smeltExchange', { id: offer.id }, { primary: true, disabled: !!view.busy || !offer.available }) : null, button('ad-smelt', '重炼目录', 'ad', { scene: 'smelt' }, { disabled: !!view.busy || !service.adReady || service.smeltReady === false, reason: !service.adReady ? '显影法阵暂不可用' : '' })])
  ]));
}
export function codexView(ui, view) {
  const state = homeState(ui), mode = ['directory', 'milestones', 'sanctuary', 'smelt'].includes(state.bookMode) ? state.bookMode : 'directory';
  const body = mode === 'milestones' ? milestonesView(ui, view, state) : mode === 'sanctuary' ? sanctuaryView(ui, view, state) : mode === 'smelt' ? smeltView(ui, view, state) : directoryView(ui, view, state);
  return collection('codex', '魔潮图鉴', modeTabs('book-mode', [['directory', '目录'], ['milestones', '里程碑'], ['sanctuary', '圣所'], ['smelt', '熔炼']], 'bookMode', mode), body);
}

function shopStatus(service) {
  return service.shopReady === true ? '信物货单已就绪，购置经圣所核验后生效。' : '商店暂不开放：信物货单或核验文书暂不可用。普通远行和经营不受影响。';
}
function productView(ui, view, state) {
  const service = view.service || {}, products = list(service.shopItems), index = pageIndex(state.shopPage, products.length), product = products[index];
  const busy = !!view.busy || !!service.commerceBusy;
  const name = product?.name || (product ? '商会信物' : '补给商店');
  const price = product ? product.priceText || (typeof product.price === 'number' && isFinite(product.price) ? '信物标价 ' + product.price + '（以核验页为准）' : '标价以购置核验页为准') : '暂无可购置信物，不会展示虚标价格。';
  const explanation = [product && describe(product), price, shopStatus(service), service.formalPaymentLabel || '正式支付待关联', service.message, PURCHASE_POLICY].filter(Boolean).join('\n\n');
  return spread('shop-product', focusArt(ui, 'shop-product-art', definitionImage(product, 'ui_icon_ring'), name, [homePager('shop-product-page', index, products.length, 'shopPage')], 'em-shop-product-art'), detail('shop-product-detail', name, service.shopReady === true ? '信物货单目录' : '货单或核验文书暂不可用', [copy('product-description', product ? describe(product) || '信物内容与效力以货单目录和核验页为准。' : '暂无可购置信物；普通远行和地下经营不受影响。', 65), p('payment-setup', short(service.formalPaymentLabel || '正式支付待关联', 32), 'em-note em-warn'), service.message ? copy('shop-message', service.message, 35) : null], [
    h('div', 'product-price', { class: 'em-collection-purchase-row' }, [p('shop-price', short(price, 42), 'em-emphasis'), homeRead('shop-product-read', name + ' · 信物与核验说明', explanation), product ? button('purchase-' + product.code, service.environment === 'sandbox' ? '预览试购' : '购置信物', 'purchase', { code: product.code }, { primary: true, disabled: service.shopReady !== true || !product.code || busy, reason: busy ? '核验文书处理中' : service.shopReady === true ? '' : '货单或核验文书暂不可用' }) : null])
  ]));
}
function rightsView(ui, view, state) {
  const service = view.service || {}, paid = service.paid || view.paid || {};
  const rights = [
    { name: '戒指额外容量', asset: 'ui_icon_ring', value: number(paid.capacityBonus) + ' 格', description: '额外容量来自已生效信物，以圣所核验结果为准。' },
    { name: '可用归魂护符', asset: 'item_blueprint', value: number(paid.insuranceCards) + ' 张', description: '护符数量来自信物；使用时仍由归魂流程核验，不在此处推演发放。' },
    { name: '温室契印', asset: 'home_module_greenhouse', value: paid.monthlyUntil ? '契印有效' : '暂无契印', description: paid.monthlyUntil ? '温室契印有效期由圣所历书核验。' : '暂无温室契印。' }
  ];
  const index = pageIndex(state.rightPage, rights.length), item = rights[index];
  const status = service.assetsAvailable ? '信物已核验到账。' : '信物核验暂不可用，不会从本地纪事推演恢复。';
  return spread('shop-rights', focusArt(ui, 'shop-right-art', item.asset, item.name, [homePager('shop-right-page', index, rights.length, 'rightPage')]), detail('shop-right-detail', item.name, '信物 ' + (index + 1) + ' / ' + rights.length, [p('paid-value', item.value, 'em-emphasis'), copy('paid-status', status, 55), copy('paid-description', item.description, 60)], [homeRead('paid-rights-read', item.name + ' · 信物说明', item.value + '\n\n' + item.description + '\n\n' + status + '\n\n' + PURCHASE_POLICY)]));
}
function ordersView(ui, view, state) {
  const service = view.service || {}, orders = list(service.pendingOrders), index = pageIndex(state.orderPage, orders.length), order = orders[index];
  const id = order?.orderId || order?.cpOrderId;
  const busy = !!view.busy || !!service.commerceBusy;
  const label = order?.label || '文书待核验';
  return spread('pending-orders', focusArt(ui, 'pending-order-art', 'item_blueprint', order ? '待核验文书' : '暂无待核验文书', [p('pending-order-count', '待核验文书 ' + orders.length + ' 份', 'em-emphasis'), homePager('pending-order-page', index, orders.length, 'orderPage')]), detail('pending-order-detail', order?.name || (order ? '商会信物' : '暂无待核验文书'), '仅查询旧契，不开新购置', [copy('order-state', order ? label : '未发现需要恢复的旧契。', 60), order ? p('order-reference', '文书：' + short(id || '编号暂不可用', 26), 'em-note em-order-reference') : null], [
    h('div', 'order-actions', { class: 'em-collection-inline' }, [homeRead('pending-order-read', '文书核验说明', (order ? (order.name || '商会信物') + '\n旧契编号：' + (id || '暂不可用') + '\n' + label + '\n\n' : '') + PURCHASE_POLICY + (service.message ? '\n\n' + service.message : '')), order ? button('recover-order-' + id, '查询旧契', 'recoverOrder', { id }, { primary: true, disabled: busy || !id, reason: !id ? '缺少旧契编号，暂不能查询' : busy ? '文书处理中' : '' }) : null])
  ]));
}
export function shopView(ui, view) {
  const state = homeState(ui), mode = ['products', 'rights', 'orders'].includes(state.shopMode) ? state.shopMode : 'products';
  const count = list(view.service?.pendingOrders).length;
  return collection('shop', view.service?.shopLabel || '补给商店', modeTabs('shop-mode', [['products', '货单'], ['rights', '信物'], ['orders', '文书' + (count ? ' · ' + count : '')]], 'shopMode', mode), mode === 'rights' ? rightsView(ui, view, state) : mode === 'orders' ? ordersView(ui, view, state) : productView(ui, view, state));
}
