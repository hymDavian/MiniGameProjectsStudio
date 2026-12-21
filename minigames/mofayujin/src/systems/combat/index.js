// @ts-check
import { keyedRng, emit } from '../shared/index.js';
import { hasAffix } from '../wave/index.js';
import { contextFor, advanceVisuals, visual, disposeCombat } from './entities.js';
import { spawnDue, moveEnemies, resolveDeaths, stepEnvironment } from './enemies.js';
import { stepTowers, applyRepair, castSkill, stepHeroStation } from './towers.js';
import { stepTraps } from '../fortify/index.js';

export { disposeCombat };
export function useHeroSkill(run, catalog) { castSkill(run, catalog, contextFor(run, catalog)); }
export function manualRepair(run, catalog) {
    const isSmith = run.heroPresent && run.hero?.id === 'second' && !run.hero?.moving;
    const amount = (run.hero.repair || 60) * (run.modifiers.repair || 1) * (isSmith ? 1.25 : 1);
    const origin = (isSmith && Number.isFinite(run.hero?.x)) ? run.hero : run.core;
    const target = applyRepair(run, amount, origin);
    if (target) visual(run, contextFor(run, catalog), 'heal', target, 45);
    return target;
}
export function livingEnemyCount(run) { return run.enemies.filter(enemy => enemy.hp > 0 && !enemy.dying).length; }
export function waveIsClear(run) { return livingEnemyCount(run) === 0 && run.wave.queue.length === 0; }
function waveEnd(run, catalog) {
    if (run.wave.completed || !waveIsClear(run)) return;
    run.wave.completed = true;
    if (hasAffix(run, 'void_bite')) {
        const live = run.towers.filter(item => item.hp > 0).sort((a, b) => String(a.id).localeCompare(String(b.id), 'en'));
        if (live.length) {
            const rng = keyedRng(run.seed, 'void-bite', run.depth, run.waveIndex);
            const tower = live[rng.int(live.length)]; tower.hp = Math.max(1, tower.hp - 25); tower.hitTick = run.tick;
        }
    }
    emit(run, 'WaveCompleted', { waveId: run.wave.id, waveIndex: run.waveIndex });
}
/** Exactly one integer tick. No clocks, global loops, DOM or SDK imports. */
export function stepCombat(run, catalog) {
    const context = contextFor(run, catalog);
    advanceVisuals(run, context);
    run.skillCooldown = Math.max(0, run.skillCooldown - 1);
    run.autoSkillCooldown = Math.max(0, (run.autoSkillCooldown || 0) - 1);
    // R2/R4: 英雄自由拖放驻守、区域内巡逻走动、遇敌攻击与力竭回法核休整恢复
    if (run.heroPresent && run.hero) {
        const hero = run.hero;
        if (!Number.isFinite(hero.homeX)) hero.homeX = hero.x;
        if (!Number.isFinite(hero.homeY)) hero.homeY = hero.y;
        hero.attackCooldown = Math.max(0, (hero.attackCooldown || 0) - 1);
        const speed = 260 / 60; // 260 px/s
        if (hero.resting) {
            const restX = (run.core?.x ?? 1660) - 120;
            const restY = run.core?.y ?? 560;
            const rdx = restX - hero.x, rdy = restY - hero.y;
            const rdist = Math.hypot(rdx, rdy);
            const retreatSpeed = 360 / 60;
            if (rdist > retreatSpeed) {
                hero.x += (rdx / rdist) * retreatSpeed;
                hero.y += (rdy / rdist) * retreatSpeed;
            } else {
                hero.x = restX;
                hero.y = restY;
                hero.restTicks = Math.max(0, (hero.restTicks || 0) - 1);
                const maxHp = hero.maxHp || 100;
                const total = hero.maxRestTicks || 480;
                hero.hp = Math.min(maxHp, Math.round(maxHp * (1 - hero.restTicks / total)));
                if (hero.restTicks === 0) {
                    hero.resting = false;
                    hero.hp = maxHp;
                    hero.homeX = restX;
                    hero.homeY = restY;
                    emit(run, 'HeroRecovered', { heroId: hero.id, x: restX, y: restY });
                }
            }
        } else if (hero.moving && Number.isFinite(hero.targetX) && Number.isFinite(hero.targetY)) {
            const dx = hero.targetX - hero.x;
            const dy = hero.targetY - hero.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= speed) {
                hero.x = hero.targetX;
                hero.y = hero.targetY;
                hero.moving = false;
                hero.targetX = null;
                hero.targetY = null;
            } else {
                hero.x += (dx / dist) * speed;
                hero.y += (dy / dist) * speed;
            }
        } else if (run.zonesEnabled && Number.isFinite(hero.x) && Number.isFinite(hero.homeX)) {
            const stationRadius = hero.stationRadius || 280;
            const patrolRadius = hero.patrolRadius || 110;
            context.hash.queryRadius(hero.homeX, hero.homeY, stationRadius, context.candidates);
            const nearEnemies = context.candidates
                .filter(e => e.hp > 0 && !e.dying && Math.hypot(e.x - hero.homeX, e.y - hero.homeY) <= stationRadius)
                .sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y));
            const engage = nearEnemies[0];
            if (engage) {
                const attackRange = hero.id === 'third' ? 240 : hero.id === 'mage' ? 190 : 120;
                const dEnemy = Math.hypot(engage.x - hero.x, engage.y - hero.y);
                if (dEnemy > attackRange * 0.85) {
                    const step = 165 / 60;
                    const nx = hero.x + ((engage.x - hero.x) / dEnemy) * step;
                    const ny = hero.y + ((engage.y - hero.y) / dEnemy) * step;
                    if (Math.hypot(nx - hero.homeX, ny - hero.homeY) <= stationRadius * 0.85) {
                        hero.x = nx; hero.y = ny;
                    }
                }
            } else {
                // 区域内自主巡逻：到达目标点后停留片刻，再去下一个随机点
                if ((hero.patrolPauseTicks || 0) > 0) {
                    hero.patrolPauseTicks -= 1;
                } else {
                    if (!Number.isFinite(hero.patrolX) || !Number.isFinite(hero.patrolY)) {
                        const seed = (run.tick * 0.6180339 + hero.x * 0.013 + hero.y * 0.029);
                        const angle = (seed % 1) * Math.PI * 2;
                        const r = patrolRadius * (0.45 + 0.5 * Math.abs(Math.sin(seed * 3.7)));
                        hero.patrolX = Math.max(120, Math.min(1800, hero.homeX + Math.cos(angle) * r));
                        hero.patrolY = Math.max(220, Math.min(820, hero.homeY + Math.sin(angle) * r * 0.65));
                    }
                    const pdx = hero.patrolX - hero.x, pdy = hero.patrolY - hero.y;
                    const pdist = Math.hypot(pdx, pdy);
                    if (pdist <= 6) {
                        hero.patrolX = null;
                        hero.patrolY = null;
                        hero.patrolPauseTicks = 75 + Math.floor(Math.abs(Math.sin(run.tick * 0.19 + hero.x * 0.03)) * 90);
                    } else {
                        const pstep = 90 / 60;
                        hero.x += (pdx / pdist) * Math.min(pstep, pdist);
                        hero.y += (pdy / pdist) * Math.min(pstep, pdist);
                    }
                }
            }
        }
    }
    spawnDue(run, catalog, context);
    stepTraps(run, catalog, context); // 陷阱在敌人移动前按当前位置触发
    moveEnemies(run, context);
    stepTowers(run, catalog, context);
    stepHeroStation(run, catalog, context);
    if (run.autoSkillRequested && !run.heroPresent && run.autoSkillCooldown === 0 && (run.stats.autoLevel || 0) >= 3) castSkill(run, catalog, context, true);
    run.autoSkillRequested = false;
    stepEnvironment(run, catalog);
    resolveDeaths(run, catalog, context);
    if (run.core.hp <= 0 && run.modifiers.revive > 0 && !run.rogueEvents.reviveUsed) {
        run.rogueEvents.reviveUsed = true; run.modifiersDirty = true;
        run.core.hp = run.core.maxHp * .3; emit(run, 'DeathWardConsumed');
    }
    waveEnd(run, catalog);
    return { failed: run.core.hp <= 0 || (!run.zonesEnabled && run.collectors.every(collector => collector.hp <= 0)), clear: waveIsClear(run) };
}
