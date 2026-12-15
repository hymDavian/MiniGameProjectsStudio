/** 事件 / 条件 / 动作 触发器引擎 */
import { getDb } from '../data/gameData.js';

function resolveVar(state, ref, event) {
  if (ref == null) return null;
  if (typeof ref !== 'object') return ref;
  if (ref.var === 'gold') return state.gold | 0;
  if (ref.var === 'wood') return state.wood | 0;
  if (ref.var === 'score') return state.score | 0;
  if (ref.var === 'chapter') return state.chapter | 0;
  if (ref.var?.startsWith?.('flag.')) return state.flags?.[ref.var.slice(5)];
  if (ref.flag) return state.flags?.[ref.flag];
  if (event && ref.event) return event[ref.event];
  return ref.value ?? null;
}

function cmp(op, a, b) {
  switch (op) {
    case '==': return a == b;
    case '!=': return a != b;
    case '>': return a > b;
    case '>=': return a >= b;
    case '<': return a < b;
    case '<=': return a <= b;
    default: return false;
  }
}

function matchEvent(trigEvent, type, payload) {
  if (trigEvent.type !== type) return false;
  const f = trigEvent.filter || {};
  if (f.boss != null && !!payload.boss !== !!f.boss) return false;
  if (f.unitId && payload.unitId !== f.unitId && payload.unit?.id !== f.unitId) return false;
  if (f.kind && payload.kind !== f.kind) return false;
  if (f.abilityId && payload.abilityId !== f.abilityId) return false;
  if (f.itemId && payload.itemId !== f.itemId) return false;
  if (f.chapter != null && payload.chapter !== f.chapter) return false;
  if (f.min != null && (payload.value ?? payload.gold ?? 0) < f.min) return false;
  return true;
}

function checkCondition(state, cond, event, helpers) {
  switch (cond.type) {
    case 'compare':
      return cmp(cond.op, resolveVar(state, cond.left, event), resolveVar(state, cond.right, event));
    case 'flagIs':
      return !!state.flags?.[cond.key] === !!cond.value;
    case 'chapterIs':
      if (typeof cond.chapter === 'string' || typeof state.chapter === 'string') {
        return String(state.chapter) === String(cond.chapter);
      }
      return (state.chapter | 0) === (cond.chapter | 0);
    case 'unitAlive': {
      const u = state.heroes?.[cond.heroId || cond.unitId] || helpers.findUnit?.(state, cond.unitId);
      return !!u?.alive;
    }
    case 'hasItem': {
      const n = state.bag?.[cond.itemId] || 0;
      return n >= (cond.count || 1);
    }
    case 'selectedIs':
      return state.selected === cond.heroId;
    case 'chance': {
      const p = (cond.percent || 0) / 100;
      return helpers.rand(state) < p;
    }
    default:
      return true;
  }
}

function runActions(state, actions, event, helpers) {
  for (const act of actions || []) {
    switch (act.type) {
      case 'log':
        helpers.pushLog(state, act.text || '');
        break;
      case 'setFlag':
        state.flags[act.key] = act.value;
        helpers.syncQuest?.(state);
        helpers.emit?.(state, 'questFlag', { key: act.key, value: act.value });
        break;
      case 'giveItem': {
        const id = act.itemId;
        const n = act.count || 1;
        if (act.to === 'autoEquip') {
          for (let i = 0; i < n; i++) helpers.tryAutoEquip?.(state, id, state.selected);
        } else {
          helpers.bagAdd?.(state.bag, id, n);
        }
        break;
      }
      case 'removeItem':
        helpers.bagTake?.(state.bag, act.itemId, act.count || 1);
        break;
      case 'addGold':
        state.gold = (state.gold || 0) + (act.amount || 0);
        helpers.emit?.(state, 'goldChanged', { gold: state.gold });
        helpers.syncQuest?.(state);
        break;
      case 'addWood':
        state.wood = (state.wood || 0) + (act.amount || 0);
        break;
      case 'joinHero': {
        const h = state.heroes?.[act.heroId];
        if (h) {
          h.joined = true;
          h.alive = true;
          h.hp = h.maxHp;
          state.flags.kaneJoined = state.flags.kaneJoined || act.heroId === 'kane';
          state.flags.orinJoined = state.flags.orinJoined || act.heroId === 'orin';
          helpers.pushLog(state, `${h.name} 加入队伍`);
          helpers.syncQuest?.(state);
        }
        break;
      }
      case 'startChapter':
        helpers.startChapter?.(state, act.chapter | 0);
        break;
      case 'openDialogue':
        state.dialogue = {
          id: act.dialogueId || 'trigger',
          title: act.title || '',
          choices: act.choices || [{ id: 'ok', label: '继续' }],
        };
        break;
      case 'openPanel':
        state.panel = act.panel || null;
        break;
      case 'revive':
        helpers.reviveHero?.(state, state.heroes?.[act.heroId], act.ratio ?? 0.5, '触发器');
        break;
      case 'teleport': {
        const u = state.heroes?.[act.heroId] || helpers.findUnit?.(state, act.unitId);
        if (u) { u.x = act.x; u.z = act.z; u.tx = act.x; u.tz = act.z; }
        break;
      }
      case 'setResult':
        state.result = act.result;
        state.phase = act.result;
        break;
      case 'markCheckpoint':
        helpers.markCheckpoint?.(state);
        break;
      case 'castAbility': {
        const caster = state.heroes?.[act.casterId] || state.heroes?.[state.selected];
        if (caster) helpers.castAbility?.(state, caster, act.abilityId);
        break;
      }
      case 'dealDamage': {
        const t = helpers.findUnit?.(state, act.targetId) || state.enemies?.find((e) => e.alive);
        if (t) helpers.dealDamage?.(state, t, act.amount || 1, state.heroes?.[state.selected], act.school || 'phys');
        break;
      }
      case 'applyBuff': {
        const t = state.heroes?.[act.heroId] || helpers.findUnit?.(state, act.targetId);
        if (t) helpers.applyBuff?.(state, t, act.buffId, {});
        break;
      }
      case 'fx':
        helpers.event?.(state, 'fx', act.x || 0, act.z || 0, { vfx: act.vfxId });
        break;
      case 'enableTrigger':
        state.triggerOff = state.triggerOff || {};
        delete state.triggerOff[act.triggerId];
        break;
      case 'disableTrigger':
        state.triggerOff = state.triggerOff || {};
        state.triggerOff[act.triggerId] = true;
        break;
      default:
        break;
    }
  }
}

export function emit(state, type, payload = {}, helpers) {
  if (!state || state.result) return;
  const list = getDb().triggers || [];
  for (const trg of list) {
    if (!trg.enabled) continue;
    if (state.triggerOff?.[trg.id]) continue;
    if (trg.initiallyOn === false && !state.triggerOn?.[trg.id]) continue;
    const hit = (trg.events || []).some((ev) => matchEvent(ev, type, payload));
    if (!hit) continue;
    const ok = (trg.conditions || []).every((c) => checkCondition(state, c, payload, helpers));
    if (!ok) continue;
    runActions(state, trg.actions, payload, helpers);
  }
}

export function initTriggers(state) {
  state.triggerOff = state.triggerOff || {};
  state.triggerOn = state.triggerOn || {};
  for (const trg of getDb().triggers || []) {
    if (trg.initiallyOn === false) state.triggerOff[trg.id] = true;
  }
}
