import { EMBER_FRAME_SPECS } from './emberFrameMetrics.js';
const uiImageCrops=Object.keys(EMBER_FRAME_SPECS).reduce((result,key)=>{
  const spec=EMBER_FRAME_SPECS[key];result[spec.sourceId]=spec.id;return result;
},{});
/** Shared, presentation-only helpers. No gameplay constants or profile writes. */
export function h(tag, key, attrs, children) {
  return { tag, key, attrs: attrs || {}, children: (children || []).filter(x => x !== null && x !== undefined && x !== false) };
}
export function text(value) { return value === undefined || value === null ? '—' : String(value); }
export function number(value, digits = 0) {
  return typeof value === 'number' && isFinite(value) ? (digits ? value.toFixed(digits) : String(Math.floor(value))) : '—';
}
export function list(source) {
  if (Array.isArray(source)) return source;
  return source && typeof source === 'object' ? Object.keys(source).map(id => {
    const value = source[id];
    return value && typeof value === 'object' ? Object.assign({ id }, value) : { id, value };
  }) : [];
}
export function find(source, id) { return list(source).find(x => x.id === id); }
export function level(value) { return typeof value === 'number' ? value : value && (value.level || value.rank) || 0; }
export const MATERIAL_NAMES = { metal: '金属', wood: '木材', herb: '草药', crystal: '魔晶', shards: '英雄碎片', blueprints: '图纸', tokens: '圣所凭证' };
export function materialIcon(id) { return id === 'shards' ? 'item_hero_shard' : id === 'blueprints' ? 'item_blueprint' : MATERIAL_NAMES[id] && id !== 'tokens' ? 'mat_' + id : 'ui_icon_ring'; }
export function image(ui, id, label = '', cls = 'em-icon') {
  const url = id && (uiImageCrops[id] && ui.assetUrl(uiImageCrops[id]) || ui.assetUrl(id));
  return url ? h('img', 'image-' + id, { src: url, alt: label, class: cls, draggable: 'false', 'data-asset-id': id }) : h('span', 'image-missing-' + id, { class: cls + ' em-image-missing', role: 'img', 'aria-label': label || '资源待就绪', 'data-asset-id': id || '' }, ['待载']);
}
export function p(key, value, cls = 'em-note') { return h('p', key, { class: cls }, [text(value)]); }
export function title(key, value) { return h('h2', key, { class: 'em-section-title' }, [value]); }
export function panel(key, heading, children, cls = '') {
  return h('section', key, { class: 'em-panel ' + cls, 'aria-label': heading }, heading ? [title(key + '-title', heading)].concat(children) : children);
}
export function button(id, label, type, payload = {}, options = {}) {
  return h('button', id, {
    type: 'button', class: 'em-button ' + (options.primary ? 'em-primary ' : '') + (options.class || ''),
    'data-ui-id': id, 'aria-label': options.ariaLabel || (typeof label === 'string' ? label : undefined),
    'aria-pressed': options.selected === undefined ? undefined : String(!!options.selected),
    disabled: !!options.disabled, title: options.reason || '', command: type ? { type, payload } : undefined,
    local: options.local, drag: options.drag
  }, Array.isArray(label) ? label : [text(label)]);
}
export function costText(cost) {
  if (cost && cost.materials) cost = cost.materials;
  if (typeof cost === 'string') return cost;
  if (!cost || typeof cost !== 'object') return '耗费待核算';
  const entries = Object.keys(cost).filter(id => typeof cost[id] === 'number' && cost[id] > 0);
  return entries.length ? entries.map(id => (MATERIAL_NAMES[id] || id) + ' ' + number(cost[id])).join(' · ') : '无需材料';
}
export function costs(ui, key, cost) {
  if (cost && cost.materials) cost = cost.materials;
  if (!cost || typeof cost !== 'object') return p(key, costText(cost));
  const entries = Object.keys(cost).filter(id => typeof cost[id] === 'number' && cost[id] > 0);
  return h('div', key, { class: 'em-cost', 'aria-label': '费用' }, entries.length ? entries.map(id => h('span', id, {}, [image(ui, materialIcon(id), '', 'em-tiny-icon'), (MATERIAL_NAMES[id] || id) + ' ' + number(cost[id])])) : ['无需材料']);
}
/** Quotes may be an object, bare cost, or a refusal message. Quote owner validates again. */
export function quote(view, id, fallback, namespace) {
  const quotes = view.homeQuotes || {};
  const raw = quotes[(namespace ? namespace + ':' : '') + id] !== undefined ? quotes[(namespace ? namespace + ':' : '') + id] : quotes[id];
  if (typeof raw === 'string') return { cost: undefined, message: raw, disabled: true };
  if (raw && typeof raw === 'object') {
    const structured = 'cost' in raw || 'costs' in raw || 'ok' in raw || 'enabled' in raw || 'message' in raw || 'reason' in raw;
    const cost = structured ? raw.cost || raw.costs : raw;
    return { cost: raw.shards ? Object.assign({}, cost || {}, { shards: raw.shards }) : cost, message: raw.message || raw.reason || '', disabled: raw.ok === false || raw.enabled === false || raw.available === false || raw.maxed === true };
  }
  return { cost: fallback, message: fallback ? '' : '费用尚未就绪', disabled: !fallback };
}
export function homeAction(ui, view, key, label, payload, fallback, options = {}) {
  const q = quote(view, options.quoteId || payload.id || payload.type, fallback, options.namespace);
  return h('div', key, { class: 'em-action' }, [costs(ui, key + '-cost', q.cost), q.message ? p(key + '-reason', q.message) : null,
    button(key, label, 'home', payload, { primary: options.primary, disabled: !!view.busy || !!options.disabled || q.disabled, reason: options.reason || q.message })]);
}
export function materials(ui, key, values) {
  return h('div', key, { class: 'em-materials' }, Object.keys(MATERIAL_NAMES).filter(id => values && values[id] !== undefined && typeof values[id] === 'number').map(id => h('span', id, {}, [image(ui, materialIcon(id), '', 'em-tiny-icon'), h('span', id + '-value', {}, [(MATERIAL_NAMES[id] || id) + ' ' + number(values[id])])])));
}
export function meter(key, label, value, maximum, kind = 'core') {
  const valid = typeof value === 'number' && typeof maximum === 'number' && maximum > 0;
  const percent = valid ? Math.max(0, Math.min(100, value / maximum * 100)) : 0;
  return h('div', key, { class: 'em-meter-wrap' }, [h('div', key + '-label', { class: 'em-meter-label' }, [label + ' ' + number(value) + ' / ' + number(maximum)]),
    h('div', key + '-bar', { class: 'em-meter em-meter-' + kind, role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': valid ? maximum : undefined, 'aria-valuenow': valid ? value : undefined }, [h('span', key + '-track', { class: 'em-meter-track' }, [h('span', key + '-fill', { class: 'em-meter-fill', style: { width: percent + '%' } }, [])])])]);
}
export function ring(ui, key, used, capacity) {
  const count = typeof capacity === 'number' ? Math.max(0, Math.min(32, Math.floor(capacity))) : 0;
  return h('div', key, { class: 'em-ring', 'aria-label': '戒指已用 ' + number(used) + ' / ' + number(capacity) + ' 格' }, [p(key + '-label', '戒指占用 ' + number(used) + ' / ' + number(capacity) + ' 格', 'em-emphasis')].concat(Array.from({ length: count }, (_, index) => h('span', 'ring-' + index, { class: 'em-ring-cell' }, [image(ui, index < used ? 'ui_ring_slot_used' : 'ui_ring_slot_empty', index < used ? '已占用' : '空格', 'em-ring-image')]))));
}
export function stability(ui, view, key = 'stability') {
  const estimate = view.estimate || {};
  const known = typeof estimate.score === 'number' && isFinite(estimate.score);
  const state = !known ? 'unknown' : estimate.score >= 1.30 ? 'green' : estimate.score >= .90 ? 'yellow' : 'red';
  const label = { unknown: '预估未知', green: '可探索', yellow: '高风险', red: '不建议离场' }[state];
  return h('div', key, { class: 'em-stability' }, [image(ui, 'ui_light_' + (state === 'unknown' ? 'yellow' : state), '', 'em-light'), h('span', 'label', {}, ['稳定度 ' + (known ? number(estimate.score, 2) : '—') + ' · ' + label])]);
}
export function catalog(view, name) { return list(view.catalog && view.catalog[name]); }
export function definitionImage(def, fallback) { return def && (def.assetId || def.asset || def.icon || def.imageId || def.image) || fallback; }
export function describe(def) { return def && (def.description || def.desc || def.effectText || def.effect) || ''; }
export function cargo(ui, key, value, empty = '暂无物资') {
  const data = value || {};
  const children = [materials(ui, key + '-materials', data.materials || data)];
  ['treasures', 'blueprints', 'tokens', 'modules'].forEach(kind => {
    list(data[kind]).forEach((entry, i) => {
      const item = typeof entry === 'string' ? { id: entry } : entry;
      const icon = definitionImage(item, kind === 'blueprints' ? 'item_blueprint' : kind === 'treasures' ? 'item_treasure_01' : kind === 'modules' ? 'module_icon_' + (item.kind || item.id) : 'ui_icon_ring');
      children.push(h('div', kind + '-' + (item.id || i), { class: 'em-loot' }, [image(ui, icon), text(item.name || ({ treasures: '宝物', blueprints: '图纸', tokens: '圣所凭证', modules: '模块' }[kind])), item.count !== undefined ? ' ×' + number(item.count) : '']));
    });
  });
  if (typeof data.shards === 'number' && data.shards > 0) children.push(p(key + '-shards', '英雄碎片 ' + number(data.shards)));
  return h('div', key, { class: 'em-cargo' }, children.length > 1 || Object.keys(data.materials || data).length ? children : [p(key + '-empty', empty)]);
}

/** Keyed DOM reconciliation keeps active controls, scroll containers and pointer captures. */
export function reconcile(parent, nodes) {
  nodes = nodes.filter(node => node !== null && node !== undefined && node !== false);
  const previous = parent.__emberChildren || [];
  const indexed = new Map(previous.map(record => [record.key, record]));
  const next = [];
  nodes.forEach((node, index) => {
    const primitive = typeof node !== 'object';
    const key = primitive ? '$text-' + index : node.key;
    const tag = primitive ? '#text' : node.tag;
    let record = indexed.get(key);
    if (record && record.tag !== tag) { parent.removeChild(record.el); indexed.delete(key); record = null; }
    if (!record) record = { key, tag, el: primitive ? parent.ownerDocument.createTextNode('') : parent.ownerDocument.createElement(tag), attrs: {} };
    indexed.delete(key);
    const el = record.el;
    if (primitive) {
      if (el.nodeValue !== String(node)) el.nodeValue = String(node);
    } else {
      const attrs = node.attrs;
      const old = record.attrs;
      Object.keys(old).forEach(name => { if (!(name in attrs)) setAttribute(el, name, undefined, old[name]); });
      Object.keys(attrs).forEach(name => { if (attrs[name] !== old[name] || name === 'command' || name === 'local' || name === 'drag') setAttribute(el, name, attrs[name], old[name]); });
      record.attrs = attrs;
      reconcile(el, node.children);
      if (node.tag === 'select' && attrs.value !== undefined) setAttribute(el, 'value', attrs.value);
    }
    const anchor = parent.childNodes[index];
    if (anchor !== el) parent.insertBefore(el, anchor || null);
    next.push(record);
  });
  indexed.forEach(record => { if (record.el.parentNode === parent) parent.removeChild(record.el); });
  parent.__emberChildren = next;
}
function setAttribute(el, name, value, old) {
  if (name === 'command' || name === 'local' || name === 'drag') { el['__ember' + name] = value; return; }
  if (name === 'style') {
    Object.keys(old || {}).forEach(key => { if (!value || !(key in value)) el.style[key] = ''; });
    Object.keys(value || {}).forEach(key => { if (!old || old[key] !== value[key]) el.style[key] = value[key]; });
    return;
  }
  if (name === 'disabled' || name === 'checked') { el[name] = !!value; return; }
  if (name === 'value') { if (el.ownerDocument.activeElement !== el && el.value !== String(value)) el.value = value; return; }
  if (value === undefined || value === null || value === false) el.removeAttribute(name);
  else if (el.getAttribute(name) !== String(value)) el.setAttribute(name, String(value));
}
