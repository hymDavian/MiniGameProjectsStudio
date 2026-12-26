import { escortGuardActive } from './campaignEscort.js';
import { evacuateStatus } from './campaignEvacuate.js';
import { trialBoss } from './campaignTrial.js';
import { fortifyBuildDone, fortifyOwned, fortifyStructure } from './campaignFortify.js';
import { multiholdAllOwned } from './campaignMultihold.js';
import { economyProgressText, economyThresholdMet } from './campaignEconomyGoal.js';

// 唯一胜利条件：仅本关目标完成才返回true；建筑伤害事件不能直接判胜。
export function updateCampaignObjective(world) {
    const objective = world.objective;
    const total = world.level.waves.at.length;
    const spawnedWaves = world.waves.index || 0;
    let clearedWaves = 0;
    for (let waveNo = 1; waveNo <= total; waveNo++) {
        if (waveNo > spawnedWaves) break;
        if (!world.enemies.some(enemy => enemy.alive && enemy.waveId === waveNo)) clearedWaves++;
    }
    world.waves.cleared = clearedWaves;
    const repelled = spawnedWaves >= total && clearedWaves >= total && !world.waves.pending;
    // 末波敌将关由关卡配置决定（人族第 9 关 enemy.commanders=1），不再写死 levelId === 9。
    const needsCommander = Boolean(world.level && world.level.enemy && Number(world.level.enemy.commanders) > 0);
    const keep = world.structures.find(item => item.kind === 'keep');
    objective.done = false;
    if (!keep || !keep.alive) return false;
    if (objective.type === 'destroy') {
        const target = world.structures.find(item => item.kind === objective.target);
        const name = objective.target === 'nest' ? '敌方主寨' : '敌军前哨';
        objective.progress = target ? target.maxHp - target.hp : 0;
        objective.done = Boolean(target && !target.alive) && (!needsCommander || Boolean(world.chapter && world.chapter.commanderDefeated));
        objective.text = `目标：摧毁${name}（${target ? Math.max(0, Math.ceil(target.hp)) + '/' + Math.round(target.maxHp) : '目标缺失'}）`;
        if (needsCommander) objective.text += world.chapter && world.chapter.commanderDefeated ? ' · 末波敌将已击败' : ' · 还须击败末波敌将（第' + total + '波出动）';
    } else if (objective.type === 'survive') {
        objective.progress = Math.min(world.elapsed, objective.seconds);
        objective.done = world.elapsed >= objective.seconds && repelled;
        objective.text = `目标：保住王城 ${objective.seconds} 秒（已 ${Math.floor(objective.progress)} 秒）并击退 ${total} 波（${world.waves.cleared}/${total}）`;
    } else if (objective.type === 'capture') {
        const mine = world.structures.find(item => item.kind === 'mine');
        objective.progress = objective.heldSeconds || 0;
        objective.done = Boolean(mine && mine.team === 'player' && mine.garrison > 0 && !mine.contested && objective.progress >= objective.seconds && repelled);
        if (!mine || mine.team !== 'player') {
            objective.text = `目标：部队占领矿点（${Math.floor((mine ? mine.capture : 0) * 100)}%），驻军守住 ${objective.seconds} 秒并击退反扑`;
        } else {
            const state = mine.contested ? '交战中，计时暂停' : mine.garrison > 0 ? '驻军守矿' : '缺驻军，计时暂停';
            objective.text = `目标：${state} ${Math.floor(Math.min(objective.progress, objective.seconds))}/${objective.seconds} 秒 · 已击退 ${world.waves.cleared}/${total} 波`;
        }
    } else if (objective.type === 'trial') {
        const boss = trialBoss(world);
        objective.done = Boolean(world.trial && world.trial.defeated);
        if (objective.done) {
            objective.text = '目标：试炼教官已击败';
        } else if (!boss) {
            objective.text = '目标：试炼教官未生成';
        } else if (!boss.alive) {
            objective.text = '目标：试炼教官已击败';
            objective.done = true;
        } else {
            const allies = (world.allies || []).filter(unit => unit.alive && unit.kind !== 'worker').length;
            objective.text = `目标：击败试炼教官（${Math.ceil(boss.health)}/${Math.round(boss.maxHealth)}） · 编制 ${allies}/${world.cap} · 不可招兵`;
        }
    } else if (objective.type === 'evacuate') {
        const status = evacuateStatus(world);
        objective.progress = status.met ? 1 : Math.max(0, 1 - Math.min(1, status.dist / 2800));
        objective.done = Boolean(status.dest && status.met);
        if (!status.dest) {
            objective.text = '目标：撤离点未配置';
        } else if (status.met) {
            objective.text = `目标：已抵达${status.dest.name}`;
        } else {
            const need = status.min || 2;
            objective.text = `目标：英雄带兵撤至${status.dest.name}（${status.presence}/${need} 人在撤离圈 · 距${Number.isFinite(status.dist) ? Math.round(status.dist) : '—'}）`
                + (status.urgent ? ` · 王城已陷落，${Math.ceil(status.graceLeft)} 秒内须撤出` : ' · 不必攻寨');
        }
    } else if (objective.type === 'fortify') {
        const point = fortifyStructure(world);
        const built = fortifyBuildDone(world);
        const owned = fortifyOwned(world);
        objective.progress = objective.heldSeconds || 0;
        objective.done = Boolean(
            point && owned && built
            && (objective.heldSeconds || 0) >= objective.seconds
            && repelled
        );
        if (!point) {
            objective.text = '目标：关隘未配置';
        } else if (!owned) {
            const pct = Math.floor((Number(point.capture) || 0) * 100);
            objective.text = `目标：占领商路关隘（${pct}%）→ 选工事变施工 → 顶住反扑 ${objective.seconds} 秒`;
        } else if (!built) {
            objective.text = '目标：关隘已占领 · 在分点建筑面板为关隘选定箭塔/兵营/拒马并落成工事';
        } else {
            const held = Math.floor(Math.min(objective.progress, objective.seconds));
            objective.text = `目标：关隘工事已落成 · 驻军守备 ${held}/${objective.seconds} 秒 · 已击退 ${world.waves.cleared}/${total} 波`;
        }
    } else if (objective.type === 'multihold') {
        objective.progress = objective.heldSeconds || 0;
        objective.done = multiholdAllOwned(world)
            && (objective.heldSeconds || 0) >= objective.seconds
            && repelled;
        const held = Math.floor(Math.min(objective.progress, objective.seconds || 0));
        objective.text = multiholdAllOwned(world)
            ? `目标：矿点+关隘同时驻军守备 ${held}/${objective.seconds} 秒 · 已击退 ${world.waves.cleared}/${total} 波`
            : `目标：同时占领矿点与商路关隘，再双点驻军计时（${held}/${objective.seconds} 秒）`;
    } else if (objective.type === 'raid') {
        const defeated = Boolean(world.raid && world.raid.defeated);
        objective.done = defeated;
        objective.text = defeated
            ? '目标：边防统领已击败'
            : `目标：击败${(world.raid && world.raid.bossLabel) || '首领'}（不必拆敌寨）`;
    } else if (objective.type === 'economy') {
        const met = economyThresholdMet(world);
        objective.done = met && repelled;
        objective.text = `目标：战备档位（${economyProgressText(world)}）· 已击退 ${world.waves.cleared}/${total} 波`;
    } else if (objective.type === 'ambush') {
        const outpost = world.structures.find(item => item.kind === 'outpost');
        const alarm = world.ambush ? Math.floor(world.ambush.alarm) : 0;
        const max = world.ambush ? world.ambush.max : 100;
        objective.done = Boolean(outpost && !outpost.alive);
        objective.progress = outpost ? outpost.maxHp - outpost.hp : 0;
        objective.text = `目标：拆敌军前哨（${outpost ? Math.ceil(outpost.hp) + '/' + Math.round(outpost.maxHp) : '—'}） · 警报 ${alarm}/${max}`;
    } else if (objective.type === 'escort') {
        const wagon = world.escort;
        const dist = wagon ? Math.round(Math.hypot(wagon.destX - wagon.x, wagon.destY - wagon.y)) : 0;
        objective.progress = wagon ? Math.max(0, wagon.maxHp - wagon.hp) : 0;
        objective.done = Boolean(wagon && wagon.alive && wagon.arrived);
        if (!wagon || !wagon.alive) {
            objective.text = '目标：辎重车被毁（战败）';
        } else if (wagon.arrived) {
            objective.text = `目标：辎重车已抵达${wagon.destName || '关隘'}`;
        } else {
            const escorting = escortGuardActive(world);
            objective.text = `目标：护送辎重车至${wagon.destName || '关隘'}（剩余约 ${dist}） · 车辆 ${Math.ceil(wagon.hp)}/${Math.round(wagon.maxHp)}`
                + (escorting ? ' · 护送中' : ' · 需英雄或士兵贴近车队');
        }
    }
    return objective.done;
}
export function campaignVictoryCause(world) {
    if (world.objective.type === 'multihold') return '矿点与关隘双线守备达成，反扑已击退。';
    if (world.objective.type === 'raid') return '边防统领已击败，首领战告捷。';
    if (world.objective.type === 'economy') return '战备档位达成，整肃完成。';
    if (world.objective.type === 'ambush') return '夜袭得手，前哨已拔除。';
    if (world.objective.type === 'fortify') return '关隘工事建成并守住反扑，商路巩固完成。';
    if (world.objective.type === 'trial') return '通过遗迹试炼，试炼教官已击败。';
    if (world.objective.type === 'evacuate') return '部队安全撤至商路遗迹，突围完成。';
    if (world.objective.type === 'escort') return '辎重车安全抵达关隘，补给送抵前线。';
    if (world.objective.type === 'capture') return '矿点驻军守备达成，全部反扑已击退。';
    if (world.objective.type === 'survive') return '坚守时间达成，全部来袭已击退，王城仍然屹立。';
    return world.objective.target === 'nest' ? '敌方主寨已摧毁。' : '敌军前哨已摧毁。';
}
