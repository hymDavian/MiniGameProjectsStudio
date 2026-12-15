/* global SCARLET_DB */
(function () {
  'use strict';

  const clone = (o) => JSON.parse(JSON.stringify(o));

  /**
   * 段位定义：必须与 tools/gen-gameData.mjs 的 SECTIONS 完全一致。
   * kind: 'obj' 对象表 / 'arr' 数组表
   */
  const SECTIONS = [
    { key: 'meta', kind: 'obj' },
    { key: 'units', kind: 'obj' },
    { key: 'enemies', kind: 'obj' },
    { key: 'items', kind: 'obj' },
    { key: 'abilities', kind: 'obj' },
    { key: 'buffs', kind: 'obj' },
    { key: 'affixes', kind: 'obj' },
    { key: 'achievements', kind: 'obj' },
    { key: 'balance', kind: 'obj' },
    { key: 'difficulty', kind: 'obj' },
    { key: 'assets', kind: 'obj' },
    { key: 'recipes', kind: 'arr' },
    { key: 'shop', kind: 'arr' },
    { key: 'triggers', kind: 'arr' },
  ];

  /**
   * 页签：form = 逐条表单（老式）；doc = 整段 JSON 树（新式，零 schema 维护）。
   * 所有页签都是"改完立刻生效"的数据，不需要改代码。
   */
  const TABS = [
    { key: 'units', label: '单位', kind: 'form' },
    { key: 'enemies', label: '敌人', kind: 'doc' },
    { key: 'items', label: '物品', kind: 'form' },
    { key: 'abilities', label: '技能', kind: 'form' },
    { key: 'buffs', label: '魔法效果', kind: 'form' },
    { key: 'affixes', label: '词条', kind: 'doc' },
    { key: 'achievements', label: '成就', kind: 'doc' },
    { key: 'balance', label: '数值', kind: 'doc' },
    { key: 'difficulty', label: '难度', kind: 'doc' },
    { key: 'assets', label: '资源', kind: 'doc' },
    { key: 'triggers', label: '触发器', kind: 'arr' },
  ];

  const IDB_NAME = 'scarlet-object-editor';
  const IDB_STORE = 'handles';
  const IDB_KEY = 'dataDir';

  function emptyDb() {
    const o = {};
    for (const s of SECTIONS) o[s.key] = s.kind === 'arr' ? [] : {};
    return o;
  }

  function fallbackDb() {
    const base = emptyDb();
    if (window.SCARLET_DB) return Object.assign(base, clone(window.SCARLET_DB));
    return base;
  }

  let db = fallbackDb();
  let dirty = false;
  let dataDirHandle = null;
  let tabKey = 'units';
  let selectedId = null;
  let onlyTodo = false;

  const el = {
    tabs: document.getElementById('tabs'),
    tree: document.getElementById('tree-list'),
    search: document.getElementById('search'),
    empty: document.getElementById('empty'),
    editor: document.getElementById('editor'),
    title: document.getElementById('edit-title'),
    grid: document.getElementById('prop-grid'),
    extra: document.getElementById('extra'),
    status: document.getElementById('save-status'),
  };

  const tabDef = () => TABS.find((t) => t.key === tabKey) || TABS[0];
  const isArr = (key) => (SECTIONS.find((s) => s.key === key) || {}).kind === 'arr';

  const FIELDS = {
    units: [
      ['id', 'ID', 'text', true], ['name', '名称', 'text'],
      ['kind', '类型', 'select', false, ['hero', 'enemy']], ['category', '分类', 'text'],
      ['role', '定位', 'select', false, ['str', 'agi', 'int', 'none']], ['color', '颜色', 'text'],
      ['maxHp', '生命', 'number'], ['maxMana', '法力', 'number'], ['atk', '攻击', 'number'],
      ['def', '防御', 'number'], ['asp', '攻速', 'number'], ['str', '力量', 'number'],
      ['agi', '敏捷', 'number'], ['int', '智力', 'number'],
      ['armor', '装甲', 'select', false, ['heavy', 'medium', 'unarmored']],
      ['skills', '技能栏(JSON数组)', 'json'], ['gold', '掉落金', 'number'], ['xp', '经验', 'number'],
      ['boss', 'Boss', 'bool'], ['tier', '等级档', 'number'],
    ],
    items: [
      ['id', 'ID', 'text', true], ['name', '名称', 'text'], ['category', '分类', 'text'],
      ['slot', '装备槽', 'select', false, ['', 'weapon', 'shield', 'armor', 'boots', 'ring', 'relic']],
      ['consumable', '消耗品', 'bool'], ['infinite', '无限使用', 'bool'], ['mat', '材料', 'bool'],
      ['onUseAbility', '使用时技能', 'text'], ['passiveAbilities', '被动技能(JSON)', 'json'],
      ['statMods', '属性加成(JSON)', 'json'], ['affixRules', '词条规则(JSON)', 'json'],
      ['goldCost', '购入价', 'number'], ['sellPrice', '出售价', 'number'],
    ],
    abilities: [
      ['id', 'ID', 'text', true], ['name', '名称', 'text'],
      ['kind', '种类', 'select', false, ['active', 'passive', 'item']], ['category', '分类', 'text'],
      ['ult', '大招', 'bool'], ['mana', '蓝耗', 'number'], ['cd', '冷却(tick)', 'number'],
      ['cast', '施法/索敌(JSON)', 'json'], ['effects', '效果列表(JSON)', 'json'],
    ],
    buffs: [
      ['id', 'ID', 'text', true], ['name', '名称', 'text'], ['duration', '持续(tick)', 'number'],
      ['stack', '叠层', 'select', false, ['refresh', 'stack', 'ignore']],
      ['mods', '属性修正(JSON)', 'json'], ['hostile', '负面', 'bool'],
    ],
    triggers: [
      ['id', 'ID', 'text', true], ['name', '名称', 'text'], ['folder', '文件夹', 'text'],
      ['comment', '注释', 'text'], ['enabled', '允许', 'bool'], ['initiallyOn', '初始打开', 'bool'],
      ['events', '事件(JSON)', 'json'], ['conditions', '条件(JSON)', 'json'], ['actions', '动作(JSON)', 'json'],
    ],
  };

  function setStatus(text, ok) {
    if (!el.status) return;
    el.status.textContent = text;
    el.status.style.color = ok === false ? '#ff8a80' : ok === true ? '#8dffb0' : '#9aa891';
  }

  function markDirty() {
    dirty = true;
    setStatus('有未保存更改', null);
  }

  // ---------- 路径读写 ----------

  function getByPath(path) {
    let cur = db;
    for (const k of path) {
      if (cur == null) return undefined;
      cur = cur[k];
    }
    return cur;
  }

  function setByPath(path, value) {
    if (!path.length) { db = value; markDirty(); return; }
    let cur = db;
    for (let i = 0; i < path.length - 1; i++) {
      const k = path[i];
      if (cur[k] == null) cur[k] = typeof path[i + 1] === 'number' ? [] : {};
      cur = cur[k];
    }
    cur[path[path.length - 1]] = value;
    markDirty();
  }

  function deleteByPath(path) {
    if (!path.length) return;
    const parent = getByPath(path.slice(0, -1));
    const key = path[path.length - 1];
    if (Array.isArray(parent)) parent.splice(key, 1);
    else delete parent[key];
    markDirty();
  }

  // ---------- JSON 树编辑 ----------

  function typeOf(v) {
    if (Array.isArray(v)) return 'array';
    if (v === null) return 'null';
    return typeof v;
  }

  function blankLike(v) {
    const t = typeOf(v);
    if (t === 'array') return [];
    if (t === 'object') return {};
    if (t === 'number') return 0;
    if (t === 'boolean') return false;
    return '';
  }

  function renderTree(path, holder) {
    const container = document.createElement('div');
    container.className = 'json-node';
    const value = getByPath(path);
    const t = typeOf(value);
    const label = path.length ? String(path[path.length - 1]) : '(根)';

    if (t === 'object' || t === 'array') {
      // 带 state 字段的条目（资源槽）打标记，配合"只看待生产"做 CSS 过滤
      if (t === 'object' && typeof value.state === 'string') container.dataset.state = value.state;
      const head = document.createElement('div');
      head.className = 'json-head';
      const caret = document.createElement('button');
      caret.type = 'button';
      caret.className = 'json-caret';
      caret.textContent = '▾';
      head.appendChild(caret);
      const name = document.createElement('span');
      name.className = 'json-key';
      name.textContent = label;
      head.appendChild(name);
      const count = document.createElement('span');
      count.className = 'json-count';
      count.textContent = t === 'array' ? `[${value.length}]` : `{${Object.keys(value).length}}`;
      head.appendChild(count);
      if (path.length) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'json-del';
        del.textContent = '删除';
        del.onclick = () => { deleteByPath(path); renderAll(); };
        head.appendChild(del);
      }
      container.appendChild(head);

      const kids = document.createElement('div');
      kids.className = 'json-kids';
      container.appendChild(kids);

      if (t === 'array') {
        value.forEach((_, i) => renderTree(path.concat(i), kids));
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'json-add';
        add.textContent = '+ 新增一项';
        add.onclick = () => {
          const arr = getByPath(path);
          arr.push(arr.length ? blankLike(arr[arr.length - 1]) : '');
          markDirty();
          renderAll();
        };
        kids.appendChild(add);
      } else {
        for (const k of Object.keys(value)) {
          if (k.startsWith('__')) continue;
          renderTree(path.concat(k), kids);
        }
        if (!path.length) {
          const add = document.createElement('button');
          add.type = 'button';
          add.className = 'json-add';
          add.textContent = '+ 新增键';
          add.onclick = () => {
            const key = prompt('新键名（英文/数字，用来给代码读）');
            if (!key) return;
            const obj = getByPath(path);
            if (obj[key] !== undefined) { alert('已存在'); return; }
            obj[key] = '';
            markDirty();
            renderAll();
          };
          kids.appendChild(add);
        }
      }

      // 子项超过 8 个时默认折叠：资源槽/物品这类长表如果不折叠，整页会拉到几千像素。
      const childCount = t === 'array' ? value.length : Object.keys(value).filter((k) => !k.startsWith('__')).length;
      if (childCount > 8 && path.length) {
        kids.hidden = true;
        caret.textContent = '▸';
      }

      caret.onclick = () => {
        kids.hidden = !kids.hidden;
        caret.textContent = kids.hidden ? '▸' : '▾';
      };
    } else {
      const row = document.createElement('div');
      row.className = 'json-row';
      const name = document.createElement('span');
      name.className = 'json-key';
      name.textContent = label;
      row.appendChild(name);

      let input;
      if (t === 'boolean') {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = value;
        input.onchange = () => setByPath(path, input.checked);
      } else {
        input = document.createElement('input');
        input.type = t === 'number' ? 'number' : 'text';
        input.value = value == null ? '' : value;
        input.className = 'json-input';
        input.onchange = () => {
          const raw = input.value;
          if (t === 'number') setByPath(path, raw === '' ? 0 : Number(raw));
          else setByPath(path, raw === '' ? null : raw);
        };
      }
      row.appendChild(input);

      if (path.length) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'json-del';
        del.textContent = '×';
        del.onclick = () => { deleteByPath(path); renderAll(); };
        row.appendChild(del);
      }
      container.appendChild(row);
    }

    holder.appendChild(container);
    return container;
  }

  // ---------- 列表（左侧树） ----------

  function currentList() {
    const key = tabDef().key;
    const store = db[key];
    if (isArr(key)) return (store || []).map((o, i) => ({ id: String(i), label: o.name || o.id || `#${i}`, obj: o, index: i }));
    return Object.keys(store || {}).map((id) => ({ id, label: (store[id] && store[id].name) || id, obj: store[id] }));
  }

  function renderSidebar() {
    const q = (el.search.value || '').trim().toLowerCase();
    const def = tabDef();
    el.tree.innerHTML = '';

    if (def.kind === 'doc') {
      // 文档型：列出顶层键，点一下滚到对应分支
      const store = db[def.key] || {};
      const keys = Object.keys(store).filter((k) => !k.startsWith('_'));
      const filtered = keys.filter((k) => !q || k.toLowerCase().includes(q));
      const h = document.createElement('div');
      h.className = 'folder';
      h.textContent = `${def.label} · ${filtered.length} 个分组`;
      el.tree.appendChild(h);
      for (const k of filtered) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = k;
        b.onclick = () => {
          const target = document.getElementById(`json-anchor-${k}`);
          if (target) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
        };
        el.tree.appendChild(b);
      }
      return;
    }

    const list = currentList().filter((r) => !q || r.id.toLowerCase().includes(q) || String(r.label).toLowerCase().includes(q));
    for (const r of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${r.label}  (${r.id})`;
      b.className = r.id === selectedId ? 'active' : '';
      b.onclick = () => { selectedId = r.id; renderSidebar(); renderEditor(); };
      el.tree.appendChild(b);
    }
  }

  // ---------- 表单编辑（units/items/abilities/buffs/triggers） ----------

  function fieldValue(obj, key, type) {
    const v = obj[key];
    if (type === 'json') {
      return JSON.stringify(
        v ?? (['effects', 'events', 'conditions', 'actions', 'skills', 'passiveAbilities'].includes(key) ? [] : {}),
        null, 2,
      );
    }
    if (type === 'bool') return !!v;
    if (v == null) return '';
    return v;
  }

  function parseField(type, raw, key) {
    if (type === 'number') return raw === '' ? undefined : Number(raw);
    if (type === 'bool') return !!raw;
    if (type === 'json') {
      try {
        return JSON.parse(raw || (['effects', 'events', 'conditions', 'actions', 'skills', 'passiveAbilities'].includes(key) ? '[]' : '{}'));
      } catch {
        alert(`JSON 无效: ${key}`);
        throw new Error('bad json');
      }
    }
    if (key === 'slot' && raw === '') return null;
    return raw;
  }

  function renderForm() {
    const def = tabDef();
    const store = db[def.key] || {};
    const obj = selectedId == null ? null : (isArr(def.key) ? store[Number(selectedId)] : store[selectedId]);
    if (!obj) {
      el.editor.hidden = true;
      el.empty.hidden = false;
      return;
    }
    el.empty.hidden = true;
    el.editor.hidden = false;
    el.title.textContent = `${obj.name || obj.id} · ${def.label}`;
    el.grid.innerHTML = '';
    for (const [key, label, type, locked, options] of FIELDS[def.key] || []) {
      const lab = document.createElement('label');
      lab.textContent = label;
      let input;
      if (type === 'bool') {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !!obj[key];
      } else if (type === 'select') {
        input = document.createElement('select');
        for (const opt of options) {
          const o = document.createElement('option');
          o.value = opt;
          o.textContent = opt === '' ? '(无)' : opt;
          if (String(obj[key] ?? '') === String(opt)) o.selected = true;
          input.appendChild(o);
        }
      } else if (type === 'json') {
        input = document.createElement('textarea');
        input.value = fieldValue(obj, key, type);
      } else {
        input = document.createElement('input');
        input.type = type === 'number' ? 'number' : 'text';
        input.value = fieldValue(obj, key, type);
        if (locked) input.readOnly = true;
      }
      const commit = () => {
        try {
          const next = clone(obj);
          const val = type === 'bool' ? input.checked : parseField(type, input.value, key);
          if (val === undefined) delete next[key];
          else next[key] = val;
          if (isArr(def.key)) store[Number(selectedId)] = next;
          else {
            if (next.id !== selectedId && store[selectedId]) delete store[selectedId];
            store[next.id] = next;
            if (key === 'id' && next.id) selectedId = next.id;
          }
          markDirty();
          if (key === 'name' || key === 'id') renderSidebar();
        } catch { /* keep */ }
      };
      input.addEventListener('change', commit);
      if (type === 'json' || type === 'text') input.addEventListener('blur', commit);
      el.grid.appendChild(lab);
      el.grid.appendChild(input);
    }
    el.extra.innerHTML = '';
    if (def.key === 'abilities') {
      el.extra.innerHTML = '<h3>效果管线提示</h3><p class="hint">effects：damage / heal / applyBuff / stun / slow / permStat / log。</p>';
    } else if (def.key === 'triggers') {
      el.extra.innerHTML = '<h3>ECA 提示</h3><p class="hint">事件 unitDeath / goldChanged；条件 flagIs / chapterIs；动作 giveItem / setFlag。</p>';
    } else if (def.key === 'items') {
      el.extra.innerHTML = '<h3>物品效果</h3><p class="hint">主动填 onUseAbility；被动用 statMods / passiveAbilities。装备底材可配 affixRules（allowedGroups + magic/rare/legendary 条数与 tierRange）。</p>';
    }
  }

  // ---------- 文档编辑（JSON 树） ----------

  function renderDoc() {
    const def = tabDef();
    el.empty.hidden = true;
    el.editor.hidden = false;
    el.title.textContent = `${def.label} · data/${def.key}.json`;
    el.grid.innerHTML = '';
    el.grid.style.display = 'block';
    el.extra.innerHTML = '';

    const holder = document.createElement('div');
    holder.className = 'json-root';
    const store = db[def.key] || (db[def.key] = {});

    // 资源页：工单汇总条 + 只看待生产（批量补素材时按条勾 state）
    if (def.key === 'assets') {
      const items = (store.items && typeof store.items === 'object') ? store.items : {};
      const all = Object.values(items).filter((v) => v && typeof v === 'object');
      const cnt = (s) => all.filter((v) => v.state === s).length;
      const bar = document.createElement('div');
      bar.className = 'asset-summary';
      bar.innerHTML = `<span>共 ${all.length} 项</span><span class="ok">已交付 ${cnt('done')}</span><span class="wip">制作中 ${cnt('wip')}</span><span class="todo">待生产 ${cnt('todo')}</span>`;
      const lab = document.createElement('label');
      lab.className = 'asset-filter';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = onlyTodo;
      cb.onchange = () => { onlyTodo = !!cb.checked; renderEditor(); };
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(' 只看待生产'));
      bar.appendChild(lab);
      el.grid.appendChild(bar);
      if (onlyTodo) holder.className = 'json-root only-todo';
    }

    for (const k of Object.keys(store)) {
      if (k.startsWith('_')) continue;
      const node = renderTree([def.key, k], holder);
      node.id = `json-anchor-${k}`;
    }
    el.grid.appendChild(holder);

    const hints = {
      enemies: '改 forms 影响所有野怪面板；campKinds 控制侧袋群落的人数/倍率/精英光环。',
      affixes: '每个词条：group 决定可出现的装备部位组，tiers 决定各阶数值区间，stat 是运行时字段名。',
      achievements: 'badges 与 achievements 两段；condition.type 由 AchievementKit 解释。',
      balance: '全局数值。camera 段可调镜头距离（sizeBase 越小角色越大）。',
      difficulty: 'order 决定顺序与解锁链；scaling 是乘区；areaLevel 是章节基准等级。',
      assets: '资源工单表。state 改 done 即视为已就位；todo 会走程序化兜底。',
    };
    if (hints[def.key]) {
      el.extra.innerHTML = `<h3>说明</h3><p class="hint">${hints[def.key]}</p>`;
    }
  }

  function renderEditor() {
    const def = tabDef();
    el.grid.style.display = '';
    if (def.kind === 'doc') renderDoc();
    else renderForm();
  }

  function renderAll() {
    renderSidebar();
    renderEditor();
  }

  function blankObj() {
    const def = tabDef();
    const id = `${def.key.slice(0, 3)}_${Date.now().toString(36)}`;
    if (def.key === 'triggers') {
      return {
        id, name: '新触发器', enabled: true, initiallyOn: true, folder: '未分类',
        events: [{ type: 'mapInit' }], conditions: [], actions: [{ type: 'log', text: '新触发器' }],
      };
    }
    if (def.key === 'units') {
      return { id, name: '新单位', kind: 'enemy', category: 'enemy', role: 'none', maxHp: 40, atk: 5, def: 0, asp: 20, armor: 'medium', skills: [] };
    }
    if (def.key === 'items') {
      return {
        id, name: '新物品', category: 'misc', slot: null, onUseAbility: null, passiveAbilities: [], statMods: {},
        affixRules: { allowedGroups: ['offense', 'defense'], magic: { count: 1, tierRange: [1, 2] }, rare: { count: 2, tierRange: [1, 3] } },
      };
    }
    if (def.key === 'abilities') {
      return {
        id, name: '新技能', kind: 'active', category: 'custom', mana: 10, cd: 60,
        cast: { target: 'self', shape: 'none' },
        effects: [{ type: 'log', text: '{caster} 施放技能', scope: 'once' }],
      };
    }
    return { id, name: '新魔法效果', duration: 100, stack: 'refresh', mods: { atk: 1 }, hostile: false };
  }

  // ---------- 读写磁盘 ----------

  function isHttp() {
    return location.protocol === 'http:' || location.protocol === 'https:';
  }

  async function loadFromJsonFiles() {
    if (!isHttp()) {
      db = fallbackDb();
      setStatus('已加载内置快照（file://）。写盘请点绑定目录/保存', true);
      return;
    }
    const next = emptyDb();
    let loaded = 0;
    await Promise.all(SECTIONS.map(async ({ key, kind }) => {
      try {
        const res = await fetch(`../data/${key}.json`, { cache: 'no-store' });
        if (!res.ok) return;
        next[key] = await res.json();
        loaded += 1;
      } catch { /* keep default */ }
    }));
    // 保留老快照里存在、但 JSON 暂缺的段
    if (window.SCARLET_DB) {
      for (const s of SECTIONS) {
        const old = window.SCARLET_DB[s.key];
        const isEmpty = s.kind === 'arr' ? !(next[s.key] || []).length : !Object.keys(next[s.key] || {}).length;
        if (isEmpty && old != null) next[s.key] = clone(old);
      }
    }
    db = next;
    dirty = false;
    setStatus(loaded ? `已加载 data/*.json（${loaded}/${SECTIONS.length}）` : 'JSON 未读到，已用内置快照', loaded > 0);
  }

  function idbOpen() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGetHandle() {
    try {
      const dbx = await idbOpen();
      return await new Promise((resolve, reject) => {
        const tx = dbx.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch { return null; }
  }

  async function idbSetHandle(handle) {
    const dbx = await idbOpen();
    await new Promise((resolve, reject) => {
      const tx = dbx.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function ensurePermission(handle, mode = 'readwrite') {
    if (!handle) return false;
    const opts = { mode };
    try {
      if (await handle.queryPermission(opts) === 'granted') return true;
      if (await handle.requestPermission(opts) === 'granted') return true;
    } catch { /* ignore */ }
    return false;
  }

  async function bindDataDir() {
    if (!window.showDirectoryPicker) {
      setStatus('请用 Chrome/Edge，并尽量用「打开编辑器.bat」走 http', false);
      return null;
    }
    const handle = await window.showDirectoryPicker({ id: 'scarlet-data', mode: 'readwrite' });
    dataDirHandle = handle;
    await idbSetHandle(handle);
    setStatus(`已绑定：${handle.name}（请选游戏工程根目录，内含 data/ 与 object-editor/）`, true);
    return handle;
  }

  const stripDoc = (v) => {
    if (Array.isArray(v)) return v;
    if (!v || typeof v !== 'object') return v;
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      if (k.startsWith('_')) continue;
      out[k] = val;
    }
    return out;
  };

  /** 必须与 tools/gen-gameData.mjs 生成的产物一致 */
  function generateGameDataJs(data) {
    const j = (v) => JSON.stringify(v, null, 2);
    const parts = ['/** 物编权威数据 — 由 data/*.json 生成（object-editor 保存或 tools/gen-gameData.mjs），请勿手改 */', ''];
    for (const { key } of SECTIONS) {
      parts.push(`export const ${key} = ${j(stripDoc(data[key]))};`, '');
    }
    parts.push(
      'export function getDb() {',
      `  return { ${SECTIONS.map((s) => s.key).join(', ')} };`,
      '}',
      '',
    );
    return parts.join('\n');
  }

  function generateDbSnapshotJs(data) {
    return `/** 物编快照：file:// 可直接打开；保存时会一并覆盖 */\nwindow.SCARLET_DB = ${JSON.stringify(data, null, 2)};\n`;
  }

  async function writeTextFile(dirHandle, name, text) {
    const fileHandle = await dirHandle.getFileHandle(name, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(text);
    await writable.close();
  }

  async function resolveDirs(root) {
    let dataDir = root;
    let editorDir = null;
    if (root.name === 'data') {
      dataDir = root;
    } else {
      try { dataDir = await root.getDirectoryHandle('data', { create: true }); } catch { dataDir = root; }
      try { editorDir = await root.getDirectoryHandle('object-editor', { create: true }); } catch { editorDir = null; }
    }
    return { dataDir, editorDir };
  }

  async function saveAll() {
    try {
      let dir = dataDirHandle;
      if (!dir || !(await ensurePermission(dir))) dir = await bindDataDir();
      if (!dir) return;

      const { dataDir, editorDir } = await resolveDirs(dir);
      for (const { key } of SECTIONS) {
        await writeTextFile(dataDir, `${key}.json`, JSON.stringify(db[key], null, 2) + '\n');
      }
      await writeTextFile(dataDir, 'gameData.js', generateGameDataJs(db));

      if (editorDir) {
        await writeTextFile(editorDir, 'db.js', generateDbSnapshotJs(db));
      } else if (dataDir.name === 'data') {
        await writeTextFile(dataDir, 'editor-db-snapshot.json', JSON.stringify(db, null, 2) + '\n');
        setStatus('已写 data/*；若要同步 object-editor/db.js，请绑定工程根目录', true);
      }
      window.SCARLET_DB = clone(db);
      dirty = false;
      setStatus(`已保存 ${SECTIONS.length} 段 + gameData.js（${new Date().toLocaleTimeString()}）`, true);
    } catch (err) {
      console.error(err);
      setStatus(`保存失败：${err.message || err}`, false);
    }
  }

  // ---------- 事件 ----------

  el.tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    tabKey = btn.dataset.tab;
    selectedId = null;
    [...el.tabs.querySelectorAll('button')].forEach((b) => b.classList.toggle('active', b === btn));
    renderAll();
  });
  el.search.addEventListener('input', renderSidebar);

  document.getElementById('btn-new').onclick = () => {
    const def = tabDef();
    if (def.kind === 'doc') {
      const key = prompt('新增顶层键名');
      if (!key) return;
      db[def.key][key] = {};
      markDirty();
      renderAll();
      return;
    }
    const o = blankObj();
    if (isArr(def.key)) { db[def.key].push(o); selectedId = String(db[def.key].length - 1); }
    else { db[def.key][o.id] = o; selectedId = o.id; }
    markDirty();
    renderAll();
  };

  document.getElementById('btn-dup').onclick = () => {
    if (selectedId == null) return;
    const def = tabDef();
    if (def.kind === 'doc') return;
    const src = isArr(def.key) ? db[def.key][Number(selectedId)] : db[def.key][selectedId];
    if (!src) return;
    const n = clone(src);
    n.id = `${src.id}_copy`;
    n.name = `${src.name || src.id} 副本`;
    if (isArr(def.key)) { db[def.key].push(n); selectedId = String(db[def.key].length - 1); }
    else { db[def.key][n.id] = n; selectedId = n.id; }
    markDirty();
    renderAll();
  };

  document.getElementById('btn-del').onclick = () => {
    if (selectedId == null) { return; }
    const def = tabDef();
    if (def.kind === 'doc') return;
    if (!confirm(`删除 ${selectedId}？`)) return;
    if (isArr(def.key)) db[def.key].splice(Number(selectedId), 1);
    else delete db[def.key][selectedId];
    selectedId = null;
    markDirty();
    renderAll();
  };

  document.getElementById('btn-bind').onclick = () => { bindDataDir(); };
  document.getElementById('btn-save').onclick = () => { saveAll(); };

  window.addEventListener('beforeunload', (e) => {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = '';
  });

  // 页签按钮按 TABS 生成（避免 index.html 与脚本不同步）
  el.tabs.innerHTML = '';
  for (const t of TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tab = t.key;
    b.textContent = t.label;
    if (t.key === tabKey) b.classList.add('active');
    el.tabs.appendChild(b);
  }

  renderAll();
  setStatus('正在刷新数据…');

  (async function boot() {
    try {
      await loadFromJsonFiles();
      dataDirHandle = await idbGetHandle();
      if (dataDirHandle) {
        try {
          const q = await dataDirHandle.queryPermission({ mode: 'readwrite' });
          if (q === 'granted') setStatus(`数据已就绪；目录已绑定：${dataDirHandle.name}`, true);
          else setStatus('数据已就绪；保存前需点「绑定目录」或「保存」授权', true);
        } catch {
          setStatus('数据已就绪', true);
        }
      }
      renderAll();
    } catch (err) {
      console.error(err);
      setStatus(`启动异常：${err.message || err}`, false);
      renderAll();
    }
  })();
})();