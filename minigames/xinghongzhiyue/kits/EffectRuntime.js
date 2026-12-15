/** 技能/物品效果管线 + Buff 汇总 */
import { getDb } from '../data/gameData.js';

export function db() { return getDb(); }

export function getAbility(id) { return db().abilities[id] || null; }
export function getBuffDef(id) { return db().buffs[id] || null; }
export function getItem(id) { return db().items[id] || null; }
export function getUnit(id) { return db().units[id] || null; }

export function itemAsLegacy(id) {
  const it = getItem(id);
  if (!it) return null;
  const mods = it.statMods || {};
  return {
    id: it.id,
    name: it.name,
    slot: it.slot ?? null,
    consumable: !!it.consumable,
    infinite: !!it.infinite,
    mat: !!it.mat,
    atk: mods.atk || 0,
    def: mods.def || 0,
    spd: mods.spd || 0,
    armor: mods.armor || null,
    magicDef: mods.magicDef || 0,
    onUseAbility: it.onUseAbility || null,
    sellPrice: it.sellPrice,
    goldCost: it.goldCost,
  };
}

export function abilityAsLegacy(id) {
  const a = getAbility(id);
  if (!a) return null;
  const cast = a.cast || {};
  const dmg = (a.effects || []).find((e) => e.type === 'damage');
  const stun = (a.effects || []).find((e) => e.type === 'stun');
  const slow = (a.effects || []).find((e) => e.type === 'slow');
  return {
    id: a.id,
    name: a.name,
    cd: a.cd || 0,
    mana: a.mana || 0,
    ult: !!a.ult,
    shape: cast.shape || 'none',
    target: cast.target || null,
    kind: cast.shape === 'line' ? 'line' : (cast.shape === 'circle' || cast.shape === 'ally_circle' ? 'circle' : undefined),
    range: cast.range,
    width: cast.width,
    radius: cast.radius,
    dmg: dmg?.amount,
    school: dmg?.school || 'phys',
    stun: stun?.duration,
    slow: slow?.mul,
    duration: getBuffDef((a.effects || []).find((e) => e.type === 'applyBuff')?.buffId)?.duration,
  };
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

function resolveCastAim(state, caster, helpers, opts = {}) {
  if (Number.isFinite(opts.aim)) return opts.aim;
  if (Number.isFinite(caster.castAim)) return caster.castAim;
  if (Number.isFinite(caster.facing)) return caster.facing;
  if (Number.isFinite(caster.lastAim)) return caster.lastAim;
  const aimUnit = caster.targetId && helpers.findUnit?.(state, caster.targetId);
  if (aimUnit && (aimUnit.x !== caster.x || aimUnit.z !== caster.z)) {
    return Math.atan2(aimUnit.z - caster.z, aimUnit.x - caster.x);
  }
  if (caster.tx != null && caster.tz != null) {
    const dx = caster.tx - caster.x;
    const dz = caster.tz - caster.z;
    if (Math.hypot(dx, dz) > 0.2) return Math.atan2(dz, dx);
  }
  if (Number.isFinite(caster.aim)) return caster.aim;
  return 0;
}

export function collectTargets(state, caster, ability, helpers, opts = {}) {
  const cast = ability.cast || { shape: 'none', affects: 'enemy' };
  const shape = cast.shape || 'none';
  const affects = cast.affects || 'enemy';
  if (shape === 'none' || cast.target === 'self') return [caster];

  const pool = [];
  if (affects === 'enemy' || affects === 'all') {
    for (const e of state.enemies || []) if (e.alive) pool.push(e);
  }
  if (affects === 'ally' || affects === 'all') {
    for (const h of helpers.joinedHeroes(state)) if (h.alive) pool.push(h);
  }

  const hits = [];
  if (shape === 'line') {
    const ang = resolveCastAim(state, caster, helpers, opts);
    const range = cast.range || 3;
    const width = cast.width || 0.8;
    for (const u of pool) {
      if (u.id === caster.id) continue;
      const dx = u.x - caster.x, dz = u.z - caster.z;
      const proj = dx * Math.cos(ang) + dz * Math.sin(ang);
      const perp = Math.abs(-dx * Math.sin(ang) + dz * Math.cos(ang));
      if (proj > 0 && proj < range && perp < width) hits.push(u);
    }
  } else if (shape === 'circle' || shape === 'ally_circle') {
    const r = cast.radius || 2;
    const cx = Number.isFinite(opts.ax) ? opts.ax : caster.x;
    const cz = Number.isFinite(opts.az) ? opts.az : caster.z;
    for (const u of pool) {
      if (shape === 'circle' && u.id === caster.id) continue;
      if (Math.hypot(u.x - cx, u.z - cz) <= r) hits.push(u);
    }
  }
  return hits.length ? hits : (cast.target === 'self' ? [caster] : []);
}

export function applyBuffTo(state, unit, buffId, opts = {}) {
  const def = getBuffDef(buffId);
  if (!unit || !def) return;
  if (!unit.buffs) unit.buffs = {};
  const duration = opts.duration ?? def.duration ?? 100;
  const lv = opts.level || 1;
  const mods = { ...(def.mods || {}) };
  if (opts.defOverride != null) mods.def = opts.defOverride;
  if (opts.scaleWithLevel) {
    for (const k of Object.keys(mods)) {
      if (typeof mods[k] === 'number' && k !== 'aspMul') mods[k] = mods[k] * lv;
    }
  }
  // 兼容旧键名，便于过渡期 unitPower
  const legacyKey = ({
    buff_dance: 'dance',
    buff_haste: 'haste',
    buff_ward: 'ward',
    buff_rally: 'rally',
    buff_avatar: 'rally',
    buff_guard: 'guard',
    buff_barrier: 'guard',
    buff_revive_fatigue: 'fatigue',
  })[buffId] || buffId;

  const entry = {
    until: state.tick + duration,
    stacks: 1,
    mods,
    buffId,
    asp: mods.aspMul,
    atk: mods.atk,
    def: mods.def,
    spd: mods.spd,
  };
  unit.buffs[legacyKey] = entry;
  unit.buffs[buffId] = entry;
}

export function runEffects(state, effects, ctx, helpers) {
  const list = effects || [];
  const caster = ctx.caster;
  const level = ctx.level || 1;
  const dmgScale = ctx.dmgScale ?? (1 + (level - 1) * 0.25);
  let onceDone = false;

  const targets = ctx.targets || [caster];
  for (const effect of list) {
    const scopeOnce = effect.scope === 'once';
    if (scopeOnce && onceDone) continue;
    const applyList = scopeOnce ? [caster] : targets;
    for (const target of applyList) {
      if (!target) continue;
      switch (effect.type) {
        case 'damage': {
          if (target.kind === 'hero' && (effect.school || 'phys')) {
            /* allow friendly fire only if affects all — normally enemies */
          }
          let amount = (effect.amount || 0) * dmgScale;
          if (effect.scaleStat && caster) {
            amount += (caster[effect.scaleStat] || 0) * (effect.scaleFactor || 0);
          }
          helpers.dealDamage(state, target, amount, caster, effect.school || 'phys');
          break;
        }
        case 'heal': {
          const amt = (effect.amount || 0) * (effect.scaleWithLevel ? level : 1);
          target.hp = Math.min(target.maxHp, (target.hp || 0) + amt);
          break;
        }
        case 'applyBuff': {
          applyBuffTo(state, target, effect.buffId, {
            duration: effect.duration,
            level: effect.scaleWithLevel ? level : 1,
            scaleWithLevel: !!effect.scaleWithLevel,
            defOverride: effect.defOverride,
          });
          break;
        }
        case 'stun':
          target.stunUntil = state.tick + (effect.duration || 20);
          break;
        case 'slow':
          target.slowUntil = state.tick + (effect.duration || 60);
          target.slowMul = effect.mul ?? 0.5;
          break;
        case 'permStat':
          if (effect.str) { target.str = (target.str || 0) + effect.str; }
          if (effect.agi) { target.agi = (target.agi || 0) + effect.agi; }
          if (effect.int) { target.int = (target.int || 0) + effect.int; }
          if (effect.atk) target.atk = (target.atk || 0) + effect.atk;
          if (effect.asp) target.asp = (target.asp || 0) + effect.asp;
          if (effect.maxMana) {
            target.maxMana = (target.maxMana || 0) + effect.maxMana;
            if (effect.fillMana) target.mana = target.maxMana;
          }
          break;
        case 'log': {
          const text = String(effect.text || '')
            .replaceAll('{caster}', caster?.name || '')
            .replaceAll('{target}', target?.name || '');
          helpers.pushLog(state, text);
          break;
        }
        case 'vfx':
          helpers.event?.(state, 'fx', target.x, target.z, { vfx: effect.id || effect.vfx, at: effect.at });
          break;
        case 'setFlag':
          state.flags[effect.key] = effect.value;
          break;
        case 'addResource':
          if (effect.gold) state.gold = (state.gold || 0) + effect.gold;
          if (effect.wood) state.wood = (state.wood || 0) + effect.wood;
          if (effect.mana && caster) caster.mana = Math.min(caster.maxMana, caster.mana + effect.mana);
          break;
        case 'statMod':
          // 被动汇总用，施法时一般不写；若出现则临时加 buff
          break;
        default:
          break;
      }
    }
    if (scopeOnce) onceDone = true;
    // Presentation is owned by the enriched `skill` event from castAbility.
    // Keep explicit effect.type === 'vfx' above; do not re-emit effect.vfx here
    // (was causing caster-only pops that hid real cast shapes).
  }
}

export function castAbility(state, caster, abilityId, helpers, opts = {}) {
  const ability = getAbility(abilityId);
  if (!ability || !caster) return false;
  const slot = opts.slot;
  const isHeroSkill = slot != null;
  const lv = isHeroSkill ? (caster.skillLv?.[slot] || 1) : 1;

  if (isHeroSkill) {
    if ((caster.skillLv?.[slot] || 0) <= 0) return false;
    if (state.tick < (caster.cds?.[slot] || 0)) return false;
    const mana = ability.mana || 0;
    if ((caster.mana || 0) < mana) return false;
    caster.mana -= mana;
    caster.cds[slot] = state.tick + (ability.cd || 0);
  }

  const cast = ability.cast || {};
  const aim = resolveCastAim(state, caster, helpers, opts);
  caster.castAim = aim;
  caster.facing = aim;
  caster.lastAim = aim;
  const targets = collectTargets(state, caster, ability, helpers, opts);
  const taggedVfx = (ability.effects || []).find((e) => e.vfx)?.vfx
    || (ability.effects || []).find((e) => e.type === 'vfx')?.id
    || null;
  helpers.event?.(state, 'skill', caster.x, caster.z, {
    skill: abilityId,
    hero: caster.id,
    shape: cast.shape || 'none',
    target: cast.target || null,
    range: cast.range || null,
    width: cast.width || null,
    radius: cast.radius || null,
    aim,
    vfx: taggedVfx,
  });
  runEffects(state, ability.effects, {
    caster,
    targets,
    level: lv,
    dmgScale: 1 + (lv - 1) * 0.25,
  }, helpers);
  caster.castAim = undefined;

  helpers.emit?.(state, 'abilityCast', { abilityId, unitId: caster.id, caster });
  return true;
}

export function useItemAbility(state, hero, itemId, helpers) {
  const it = getItem(itemId);
  if (!it || !hero?.alive) return false;
  const ab = it.onUseAbility;
  if (!ab) return false;
  return castAbility(state, hero, ab, helpers, {});
}

export function gearStatsFromEquip(equip) {
  let atk = 0, def = 0, spd = 0, armor = null, magicDef = 0, eliteMul = 0;
  let hp = 0, crit = 0, critMul = 0, lifesteal = 0;
  const slots = ['weapon', 'shield', 'armor', 'boots', 'ring', 'relic'];
  for (const slot of slots) {
    const id = equip?.[slot];
    if (!id) continue;
    const it = getItem(id);
    if (!it) continue;
    const m = it.statMods || {};
    atk += m.atk || 0;
    def += m.def || 0;
    spd += m.spd || 0;
    if (m.armor) armor = m.armor;
    magicDef += m.magicDef || 0;
    eliteMul += m.eliteMul || 0;
    hp += m.hp || 0;
    crit += m.crit || 0;
    critMul += m.critMul || 0;
    lifesteal += m.lifesteal || 0;
  }
  // 上限：暴击率最多 60%，吸血最多 30%，避免堆满后战斗变成无伤清场
  return {
    atk, def, spd, armor, magicDef, eliteMul,
    hp: Math.round(hp),
    crit: Math.min(0.6, crit),
    critMul: Math.min(1.2, critMul),
    lifesteal: Math.min(0.3, lifesteal),
  };
}

export function sumBuffMods(unit) {
  const out = { atk: 0, def: 0, spd: 0, aspMul: 1 };
  const seen = new Set();
  for (const [key, b] of Object.entries(unit?.buffs || {})) {
    if (!b || typeof b !== 'object' || seen.has(b)) continue;
    seen.add(b);
    if (b.mods) {
      out.atk += b.mods.atk || 0;
      out.def += b.mods.def || 0;
      out.spd += b.mods.spd || 0;
      if (b.mods.aspMul && b.mods.aspMul !== 1) out.aspMul *= b.mods.aspMul;
      continue;
    }
    // 旧格式兼容（无 mods）
    if (key === 'dance' || b.asp) out.aspMul *= (b.asp || 1);
    if (key === 'haste' || b.spd) out.spd += b.spd || 0;
    if (key === 'ward' || key === 'guard') out.def += b.def || 0;
    if (key === 'rally') out.atk += b.atk || 0;
    else {
      out.atk += b.atk || 0;
      out.def += b.def || 0;
      out.spd += b.spd || 0;
    }
  }
  return out;
}
