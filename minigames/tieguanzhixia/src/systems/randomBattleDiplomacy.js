// 三方混战：两敌营关系值 + 临时结盟；启用后敌兵可互攻，结盟期间先打玩家。
import { isFieldCombatant } from './battleRules.js';

export function shouldUseTrioDiplomacy(world) {
    const meta = world && world.mapMeta;
    // 只看本局最终开关；大厅改胜负后不得再因 archetypeId==='trio' 强行打开。
    return Boolean(meta && meta.diplomacyFfa);
}

export function pairKey(fa, fb) {
    const a = String(fa || '');
    const b = String(fb || '');
    return a < b ? a + '|' + b : b + '|' + a;
}

function enemyFactions(world) {
    return (world.factions || []).filter(f => f.team === 'enemy');
}

function setRelation(world, fa, fb, score) {
    if (!world.diplomacy) return;
    world.diplomacy.relation[pairKey(fa, fb)] = Math.max(0, Math.min(100, Math.round(score)));
}

export function initRandomDiplomacy(world) {
    if (!shouldUseTrioDiplomacy(world)) return;
    const enemies = enemyFactions(world);
    if (enemies.length < 2) return;
    world.diplomacy = {
        enabled: true,
        relation: {},
        pacts: [],
        timer: 4,
    };
    for (let i = 0; i < enemies.length; i++) {
        setRelation(world, enemies[i].id, 'player', 100);
        for (let j = i + 1; j < enemies.length; j++) {
            setRelation(world, enemies[i].id, enemies[j].id, 68);
        }
    }
}

export function areAllied(world, fa, fb) {
    if (!fa || !fb || fa === fb) return fa === fb;
    if (!world.diplomacy || !world.diplomacy.enabled) return false;
    const now = world.elapsed || 0;
    return world.diplomacy.pacts.some(p => p.until > now
        && ((p.a === fa && p.b === fb) || (p.a === fb && p.b === fa)));
}

function factionTeam(world, id) {
    if (id === 'player') return 'player';
    if (id === 'neutral') return 'neutral';
    const fac = (world.factions || []).find(item => item.id === id);
    return fac ? fac.team : '';
}

/** 外交敌对判定用阵营键：玩家方多个 factionId 统一为 player。 */
export function diplomacyFactionId(world, id) {
    if (!id) return '';
    if (id === 'player' || id === 'neutral') return id;
    return factionTeam(world, id) === 'player' ? 'player' : id;
}

export function areHostile(world, fa, fb) {
    if (!fa || !fb || fa === fb) return false;
    const ta = factionTeam(world, fa);
    const tb = factionTeam(world, fb);
    if (ta === 'neutral' || tb === 'neutral') {
        if (ta === 'player' || tb === 'player') return ta !== tb;
        return false;
    }
    if (!world.diplomacy || !world.diplomacy.enabled) {
        if (fa === 'player' || fb === 'player') {
            const other = fa === 'player' ? fb : fa;
            return factionTeam(world, other) === 'enemy';
        }
        return false;
    }
    if (areAllied(world, fa, fb)) return false;
    if (fa === 'player' || fb === 'player') return true;
    const score = world.diplomacy.relation[pairKey(fa, fb)];
    return (Number.isFinite(score) ? score : 68) >= 40;
}

export function breakAlliance(world, fa, fb) {
    if (!world.diplomacy || !world.diplomacy.enabled) return;
    const key = pairKey(fa, fb);
    world.diplomacy.pacts = world.diplomacy.pacts.filter(p => pairKey(p.a, p.b) !== key);
    setRelation(world, fa, fb, 85);
}

export function noteDiplomacyDamage(world, sourceFaction, targetFaction) {
    if (!world.diplomacy || !world.diplomacy.enabled) return;
    if (!sourceFaction || !targetFaction) return;
    if (areAllied(world, sourceFaction, targetFaction)) breakAlliance(world, sourceFaction, targetFaction);
}

export function livingKeepFactions(world) {
    return (world.factions || []).filter(faction => {
        const keep = (world.structures || []).find(item => item.id === faction.keepId);
        return Boolean(keep && keep.alive);
    });
}

export function stepRandomDiplomacy(world, dt) {
    if (!world.diplomacy || !world.diplomacy.enabled || world.outcome) return;
    const d = world.diplomacy;
    const now = world.elapsed || 0;
    d.pacts = d.pacts.filter(p => p.until > now);
    d.timer -= dt;
    if (d.timer > 0) return;
    d.timer = 9;
    const enemies = enemyFactions(world).filter(f => {
        const keep = world.structures.find(item => item.id === f.keepId);
        return keep && keep.alive;
    });
    if (enemies.length < 2) return;
    const playerKeep = world.structures.find(item => item.team === 'player' && item.kind === 'keep');
    const playerHpRate = playerKeep && playerKeep.maxHp ? playerKeep.hp / playerKeep.maxHp : 1;
    const playerField = (world.allies || []).filter(unit => isFieldCombatant(unit) && unit.team === 'player').length;
    const playerPressure = playerHpRate > 0.62 || playerField >= 7;
    // 本局仍有主寨的敌营两两可结盟，覆盖大厅最多 3 营。
    for (let i = 0; i < enemies.length; i++) {
        for (let j = i + 1; j < enemies.length; j++) {
            const a = enemies[i];
            const b = enemies[j];
            if (!areAllied(world, a.id, b.id) && playerPressure && Math.random() < 0.24) {
                const duration = 70 + Math.floor(Math.random() * 50);
                d.pacts.push({ a: a.id, b: b.id, until: now + duration });
                setRelation(world, a.id, b.id, 15);
                world.feedback = a.name + ' 与 ' + b.name + ' 临时结盟 ' + duration + ' 秒，先联手压我方王城。';
                if (world.log) world.log.push({ t: now, kind: 'diplomacy', text: world.feedback });
            } else if (!playerPressure && !areAllied(world, a.id, b.id)) {
                setRelation(world, a.id, b.id, Math.min(95, (d.relation[pairKey(a.id, b.id)] || 68) + 4));
            }
        }
    }
}

export function diplomacyStatusText(world) {
    if (!world.diplomacy || !world.diplomacy.enabled) return '';
    const now = world.elapsed || 0;
    const active = world.diplomacy.pacts.filter(p => p.until > now);
    if (!active.length) return '敌营各自为战';
    return active.map(p => {
        const fa = world.factions.find(f => f.id === p.a);
        const fb = world.factions.find(f => f.id === p.b);
        const left = Math.ceil(p.until - now);
        return (fa ? fa.name : p.a) + '·' + (fb ? fb.name : p.b) + ' 结盟 ' + left + 's';
    }).join(' · ');
}