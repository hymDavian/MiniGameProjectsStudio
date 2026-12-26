// 随机对战系统：把随机战场接进唯一主循环，处理开局、暂停与结算。
import { updateHeroCombat, startHeroRecall, attackHeroObstacle, heroInteract } from './heroCombat.js';
import { createRandomBattleWorld, updateRandomBattle, spawnBattleUnit } from './randomBattle.js';
import { generateRandomBattleMap } from '../world/randomBattleMap.js';
import { RANDOM_BATTLE, clampBattleOption } from '../config/randomBattle.js';
import { setRandomCommand, setRandomQuota, setRandomMix, recruitRandom, cancelRandomTraining, buildRandomTower, buildPointTower, useRandomKingOrder, syncPointGuards } from './randomBattleOrders.js';
import { setPointQuota, recallPointQuota, setPointGuardMode, marketBuy, useConsumable, hireMercenary } from './campaign.js';
import { setBattlePlan, rushBattleDevelop, cancelBattleDevelop, accelerateBattleDevelop } from './randomBattleDevelop.js';
import { setOfficerMode, equipGear, scrapGear } from './randomBattleHeroes.js';
import { getSharedProgress, selectedFactionId } from './progress.js';
import { placeTotemAtHero } from './factionTotems.js';
import { toggleWoodlandRoot } from './factionRoot.js';

export class RandomBattleSystem {
    constructor(config, controls, progress) {
        this.id = 'iron-crown.random-battle';
        this.config = config;
        this.controls = controls;
        this.progress = progress;
        this.options = {
            enemies: RANDOM_BATTLE.enemyRange.default,
            allies: RANDOM_BATTLE.allyRange.default,
            mapArchetype: 'standard',
            biome: 'grassland',
            enemyPersonality: 'random',
            pace: 'medium',
            victoryRule: 'map-default',
        };
        this.generation = 0;
        this.destroyed = false;
        this.disposers = [];
        this.settled = false;
    }
    /** 与 CampaignSystem 同一口径：注入进度与当前选用阵营一致则沿用，否则从 progressService 重新取当前阵营视图。 */
    currentProgress() {
        const injected = this.progress;
        try {
            if (injected && typeof injected === 'object' && injected.factionId === selectedFactionId()) return injected;
            const current = getSharedProgress();
            if (current && typeof current === 'object') { this.progress = current; return current; }
        } catch (_) { /* 无存储环境（纯单测）回退注入进度 */ }
        return injected;
    }
    init(ctx) {
        this.ctx = ctx;
        this.disposers.push(ctx.events.on('random:start', payload => this.start(payload || {})));
        this.disposers.push(ctx.events.on('random:restart', () => this.start(this.options)));
        this.disposers.push(ctx.events.on('random:menu', () => {
            this.generation++;
            ctx.state.setState('menu');
        }));
        // 战场里的每一条战斗操作都走这里：只在随机对战进行中生效，结果写回同一条反馈。
        const command = (name, handler) => {
            this.disposers.push(ctx.events.on(name, payload => {
                const world = ctx.store.get();
                if (world.mode !== 'random' || !ctx.state.is('playing') || world.outcome) return;
                ctx.store.mutate(current => {
                    const message = handler(current, payload || {});
                    if (message) current.feedback = message;
                });
            }));
        };
        command('random:command', (world, payload) => setRandomCommand(world, payload.type, payload.targetId));
        command('random:quota', (world, payload) => setRandomQuota(world, payload.value));
        command('random:mix', (world, payload) => setRandomMix(world, payload.kind, payload.level));
        command('random:recruit', (world, payload) => recruitRandom(world, payload.kind));
        command('random:cancel-train', world => cancelRandomTraining(world));
        command('random:build', world => buildRandomTower(world));
        // 分点工事（只搬箭塔）：占下的点位旁修一座箭塔，塔跟着点位走。
        command('random:point-tower', (world, payload) => buildPointTower(world, payload.pointId, payload.kind));
        command('random:order', world => useRandomKingOrder(world, spawnBattleUnit));
        // 野外点位的驻守额度与方法：直接复用战役那一套规则函数，只把反馈写回随机战场。
        command('random:post-quota', (world, payload) => {
            const message = setPointQuota(world, payload.kind, payload.value);
            // 额度改完立刻从机动部队调人上岗，玩家点＋/− 马上能看到驻军变化。
            syncPointGuards(world);
            return message;
        });
        command('random:post-recall', (world, payload) => recallPointQuota(world, payload.kind));
        command('random:post-mode', (world, payload) => setPointGuardMode(world, payload.kind, payload.mode));
        // 城主自动发展：改纲领、用国王令插一票、花金币加速、退单，都只动随机战场自己的发展队列。
        command('random:plan', (world, payload) => setBattlePlan(world, payload.planId));
        command('random:rush', world => rushBattleDevelop(world));
        command('random:accelerate', world => accelerateBattleDevelop(world));
        command('random:cancel-develop', world => cancelBattleDevelop(world));
        // 英雄队伍与装备：带队官换岗、装卸装备、丢弃。
        command('random:officer-mode', (world, payload) => setOfficerMode(world, payload.mode));
        command('random:gear-equip', (world, payload) => equipGear(world, payload.id, payload.target));
        command('random:gear-scrap', (world, payload) => scrapGear(world, payload.id));
        // 中立功能建筑：商店购买与雇佣兵营地雇佣沿用战役同一份函数。
        command('random:market-buy', (world, payload) => marketBuy(world, payload.item));
        command('random:use-item', (world, payload) => useConsumable(world, payload.item));
        command('random:merc-hire', (world, payload) => hireMercenary(world, payload.merc));
        // 回城补给军令入口（与战役同一事件名）。
        this.disposers.push(ctx.events.on('hero:recall', () => {
            const world = ctx.store.get();
            if (world.mode !== 'random' || !ctx.state.is('playing')) return;
            ctx.store.mutate(item => { const message = startHeroRecall(item, item.combatConfig || this.config); if (message) item.feedback = message; });
        }));
        this.disposers.push(ctx.events.on('hero:place-totem', () => {
            const world = ctx.store.get();
            if (world.mode !== 'random' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => { const message = placeTotemAtHero(item); if (message) item.feedback = message; });
        }));
        this.disposers.push(ctx.events.on('hero:toggle-root', () => {
            const world = ctx.store.get();
            if (world.mode !== 'random' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => { const message = toggleWoodlandRoot(item); if (message) item.feedback = message; });
        }));
        // 交互攻击落石路障：同样由 UI 发 {id}，系统校验并写 feedback（随机战敌方建筑仍由英雄自动攻击）。
        this.disposers.push(ctx.events.on('hero:attack-obstacle', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'random' || !ctx.state.is('playing')) return;
            ctx.store.mutate(item => {
                const message = attackHeroObstacle(item, item.combatConfig || this.config, payload && payload.id);
                if (message) item.feedback = message;
            });
        }));
        // 统一交互（按下即响应）：有敌在普攻范围则迎战，否则岩石/空挥，全部走 heroCombat 同一判定。
        this.disposers.push(ctx.events.on('hero:interact', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'random' || !ctx.state.is('playing')) return;
            ctx.store.mutate(item => {
                const message = heroInteract(item, item.combatConfig || this.config, payload || {});
                if (message) item.feedback = message;
            });
        }));
        this.disposers.push(ctx.state.subscribe(state => {
            if (ctx.store.get().mode !== 'random') return;
            this.controls.setPaused(state !== 'playing');
            if (state !== 'playing') ctx.store.mutate(world => {
                world.hero.moving = false;
                world.hero.aim = null;
                world.input = { x: 0, y: 0 };
            });
        }));
    }
    start(payload) {
        const ctx = this.ctx;
        if (this.destroyed || ctx.state.is('loading')) return;
        this.generation++;
        this.settled = false;
        this.options = {
            enemies: clampBattleOption(payload.enemies, RANDOM_BATTLE.enemyRange),
            allies: clampBattleOption(payload.allies, RANDOM_BATTLE.allyRange),
            mapArchetype: payload.mapArchetype || 'standard',
            biome: payload.biome || 'grassland',
            enemyPersonality: payload.enemyPersonality || 'random',
            pace: payload.pace || 'medium',
            resourceStart: payload.resourceStart || 'standard',
            victoryRule: payload.victoryRule || 'map-default',
        };
        const seed = Number.isFinite(payload.seed) ? Math.floor(payload.seed) : (Date.now() % 1000000007);
        try {
            const generated = generateRandomBattleMap(seed, this.options);
            if (!generated) {
                ctx.store.mutate(world => { world.startError = '随机地形生成失败，请再试一次。'; });
                ctx.state.setState('menu');
                return;
            }
            // 开局重新取当前阵营进度（切阵营后缓存的旧族对象不能再用）。
            const progress = this.currentProgress();
            this.progress = progress;
            const world = createRandomBattleWorld(this.config, progress, this.options, generated.map);
            ctx.store.mutate(current => {
                Object.keys(current).forEach(key => { delete current[key]; });
                Object.assign(current, world);
            });
            ctx.events.emit('map:reset');
            this.controls.setPaused(false);
            ctx.state.setState('playing');
        } catch (error) {
            // 开局异常只回到大厅并记下原因，不把半成品世界留在场上。
            console.error('[随机对战] 开局失败 ' + (error && error.stack ? error.stack : error));
            ctx.store.mutate(world => { world.startError = '随机战场开局失败：' + (error && error.message ? error.message : '未知错误'); });
            ctx.state.setState('menu');
        }
    }
    update(deltaMs) {
        const ctx = this.ctx;
        const world = ctx.store.get();
        if (world.mode !== 'random' || !world.map) return;
        if (!ctx.state.is('playing')) return;
        const dt = deltaMs / 1000;
        const frame = this.controls.sample();
        ctx.store.mutate(current => {
            if (current.outcome) return;
            if (frame.actions && frame.actions.recall && frame.actions.recall.pressed) {
                const message = startHeroRecall(current, current.combatConfig || this.config);
                if (message) current.feedback = message;
            }
            updateHeroCombat(current, frame, current.combatConfig || this.config, dt);
            updateRandomBattle(current, this.config, dt);
        });
        const after = ctx.store.get();
        this.controls.setPaused(after.hero.down);
        if (after.outcome && !this.settled) {
            this.settled = true;
            this.controls.setPaused(true);
            ctx.state.setState('paused');
        }
    }
    teardown() {
        this.destroyed = true;
        this.generation++;
        this.disposers.splice(0).forEach(dispose => dispose());
    }
}
