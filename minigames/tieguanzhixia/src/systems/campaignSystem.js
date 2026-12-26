// 战役系统：把战役世界接进唯一主循环，处理开局、指标指令、暂停与结算。
import { updateHeroCombat, startHeroRecall, attackHeroObstacle, heroInteract } from './heroCombat.js';
import { createCampaignWorld, updateCampaign, setQuota, setPointQuota, setPointGuardMode, setPointBuild, recallPointQuota, recruitLocal, setPriority, setMix, setPlan, rushDevelop, cancelDevelop, cancelTraining, useKingOrder, buildTower, settleCampaign, surrenderCampaign, setCampaignCommand, skipTutorial, setTechPriority, rebuildSettlement, marketBuy, useConsumable, hireMercenary, mobilizeMilitia } from './campaign.js';

import { rosterAction } from './campaignRoster.js';
import { campaignEnemyVisible } from './campaignOrders.js';
import { tickStratagemCooldowns, castStratagem, createCampaignStratagemEffects } from './stratagemCore.js';
import { inspectTargetAt, showTargetInfo, markTarget, clearTargetMark } from './targetInfo.js';
import { getSharedProgress, selectedFactionId } from './progress.js';
import { battleTreasureById } from '../config/battleTreasures.js';
import { applyTestFixture, TEST_FIXTURE_LEVEL_ID } from './testFixture.js';
import { placeTotemAtHero } from './factionTotems.js';
import { toggleWoodlandRoot } from './factionRoot.js';

export class CampaignSystem {
    constructor(config, controls, loadMap, progress) {
        this.id = 'iron-crown.campaign';
        this.config = config;
        this.controls = controls;
        this.loadMap = loadMap;
        this.progress = progress;
        this.map = null;
        this.generation = 0;
        this.destroyed = false;
        this.disposers = [];
        this.settled = false;
        this.pendingFixture = false;
    }
    /**
     * 取当前阵营进度：注入对象与当前选用阵营一致时沿用（兼容测试/内存进度，也能接住原地同步）；
     * 切阵营后 selectedFaction 与注入对象不一致，就重新从 progressService 取当前阵营视图并缓存。
     * 开局时把它固定给 this.progress，本局结算/名册写入都落回开局时的阵营，不会中途切到别的族。
     */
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
        this.disposers.push(ctx.events.on('campaign:start', payload => {
            const progress = this.currentProgress();
            const levelId = payload && payload.levelId ? payload.levelId : progress.lastLevel;
            this.start(levelId);
        }));
        // 功能验证场景：走真实战役开局链路，进入第 6 关后叠加全解锁满配夹具。
        this.disposers.push(ctx.events.on('campaign:test-fixture', () => {
            this.pendingFixture = true;
            this.start(TEST_FIXTURE_LEVEL_ID);
        }));
        this.disposers.push(ctx.events.on('campaign:quota', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            ctx.store.mutate(item => setQuota(item, payload && payload.value));
        }));
        // R5-3 分点守备：矿点、关隘、林场各自一份守备额度，和死守 / 就近支援两种手段。
        this.disposers.push(ctx.events.on('campaign:post-quota', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            ctx.store.mutate(item => setPointQuota(item, payload && payload.kind, payload && payload.value));
        }));
        // 分点驻守回归机动部队：只有玩家点这个按钮才把该点驻军放回机动，其余指令都不动它们。
        this.disposers.push(ctx.events.on('campaign:post-recall', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || world.outcome) return;
            ctx.store.mutate(item => {
                const message = recallPointQuota(item, payload && payload.kind);
                if (message) item.feedback = message;
            });
        }));
        this.disposers.push(ctx.events.on('campaign:post-mode', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            ctx.store.mutate(item => setPointGuardMode(item, payload && payload.kind, payload && payload.mode));
        }));
        // R5-3 当地招募：占下的分点用自己的本地队列招兵，招出来直接在该分点旁到岗，仍占同一份总编制。
        this.disposers.push(ctx.events.on('campaign:post-recruit', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => {
                const message = recruitLocal(item, payload && payload.kind);
                if (message) item.feedback = message;
            });
        }));
        // R5-3 分点建筑偏好：占下的分点选一座工事（箭塔 / 兵营 / 拒马），由城主按阶段与盈余动工。
        this.disposers.push(ctx.events.on('campaign:post-build', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || world.outcome) return;
            ctx.store.mutate(item => {
                const message = setPointBuild(item, payload && payload.kind, payload && payload.choice);
                if (message) item.feedback = message;
            });
        }));
        this.disposers.push(ctx.events.on('campaign:command', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(current => {
                const message = setCampaignCommand(current, payload && payload.type, payload && payload.targetId);
                if (message) current.feedback = message;
            });
        }));
        this.disposers.push(ctx.events.on('campaign:priority', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            ctx.store.mutate(item => setPriority(item, payload && payload.index));
        }));
        // 每兵种四档：只调盾兵或弓手的档位，不重设整条比例。
        this.disposers.push(ctx.events.on('campaign:mix', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            ctx.store.mutate(item => setMix(item, payload && payload.kind, payload && payload.level));
        }));
        this.disposers.push(ctx.events.on('campaign:mobilize', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || world.outcome) return;
            ctx.store.mutate(item => mobilizeMilitia(item));
        }));
        // 发展纲领：玩家只选方向，城主自己排科技、建筑与主城升级。
        this.disposers.push(ctx.events.on('campaign:plan', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            ctx.store.mutate(item => {
                const message = setPlan(item, payload && payload.planId);
                if (message) item.feedback = message;
            });
        }));
        // 国王令插一票：花一次国王令把一件在建工程立刻完工，和原有增援回血共用同一个次数。
        this.disposers.push(ctx.events.on('campaign:rush', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => {
                const message = rushDevelop(item);
                if (message) item.feedback = message;
            });
        }));
        this.disposers.push(ctx.events.on('campaign:tech-priority', payload => {
            if (!ctx.state.is('playing')) return;
            ctx.store.mutate(world => { const message = setTechPriority(world, payload && payload.id); if (message) world.feedback = message; });
        }));
        // 手动退单：取消一件在建工程或一条训练订单，按原价退回，不吞订单也不重复扣费。
        this.disposers.push(ctx.events.on('campaign:cancel', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => {
                const message = cancelDevelop(item);
                if (message) item.feedback = message;
            });
        }));
        this.disposers.push(ctx.events.on('campaign:cancel-training', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => {
                const message = cancelTraining(item);
                if (message) item.feedback = message;
            });
        }));
        this.disposers.push(ctx.events.on('campaign:tutorial-skip', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            ctx.store.mutate(item => skipTutorial(item));
        }));
        // 强引导：玩家在引导里点对了指定界面入口（更多 / 发展 / 台账），由界面回报一次计数。
        this.disposers.push(ctx.events.on('campaign:guide-action', payload => {
            const world = ctx.store.get();
            const step = payload && payload.step;
            if (world.mode !== 'campaign' || !step || !world.tutorial || world.tutorial.done) return;
            ctx.store.mutate(item => {
                item.stats.guide = item.stats.guide || {};
                item.stats.guide[step] = (item.stats.guide[step] || 0) + 1;
            });
        }));
        this.disposers.push(ctx.events.on('campaign:order', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            const message = useKingOrder(world);
            if (message) world.feedback = message;
        }));
        // 计策栏：共用国王令次数，效果按 id 分发；冷却失败不扣次数。
        this.disposers.push(ctx.events.on('campaign:stratagem', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            const id = payload && payload.id;
            const effects = createCampaignStratagemEffects({ useKingOrder, rushDevelop, isVisible: campaignEnemyVisible });
            const message = castStratagem(world, id, effects);
            if (message) world.feedback = message;
            ctx.events.emit('campaign:stratagem-result', { id, ok: !message, message, state: world.stratagem });
        }));
        // 目标信息卡：画布点选可见目标后弹卡，三项战术标记真实接入部队索敌与军令。
        this.disposers.push(ctx.events.on('target:inspect', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || world.outcome) return;
            const info = inspectTargetAt(world, payload && payload.x, payload && payload.y);
            showTargetInfo(world, info);
            ctx.events.emit('target:changed', info);
        }));
        this.disposers.push(ctx.events.on('target:mark', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            const action = payload && payload.action;
            if (action === 'clear') {
                clearTargetMark(world);
                world.targetInfo = null;
            } else {
                const info = (payload && payload.info) || world.targetInfo;
                const message = markTarget(world, info, action);
                if (message) world.feedback = message;
            }
            ctx.events.emit('target:changed', world.targetInfo || null);
        }));
        this.disposers.push(ctx.events.on('campaign:build', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            const message = buildTower(world);
            if (message) world.feedback = message;
        }));
        this.disposers.push(ctx.events.on('campaign:surrender', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign') return;
            const message = surrenderCampaign(world);
            if (message) world.feedback = message;
        }));
        // 聚落建筑被拆后重修：按原科技成本一半即时落成。
        this.disposers.push(ctx.events.on('campaign:rebuild', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => { const message = rebuildSettlement(item, payload && payload.id); if (message) item.feedback = message; });
        }));
        // 中立商店购买与雇佣兵营地雇佣：与其他局内指令同一入口。
        this.disposers.push(ctx.events.on('campaign:market-buy', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => { const message = marketBuy(item, payload && payload.item); if (message) item.feedback = message; });
        }));
        this.disposers.push(ctx.events.on('campaign:use-item', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => { const message = useConsumable(item, payload && payload.item); if (message) item.feedback = message; });
        }));
        // 抽屉宝物格：只读说明，不消耗、不改数值（宝物在拾取时已生效）。按宝物 id 读，兼容旧格位索引。
        this.disposers.push(ctx.events.on('campaign:treasure-info', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            const ids = world.roster && Array.isArray(world.roster.treasures) ? world.roster.treasures : [];
            const def = battleTreasureById((payload && payload.id) || ids[Number(payload && payload.slot) || 0]);
            if (!def) return;
            ctx.store.mutate(item => { item.feedback = '本局宝物「' + def.name + '」：' + def.brief + '（只在本局生效，不进持久背包）。'; });
        }));
        this.disposers.push(ctx.events.on('campaign:merc-hire', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => { const message = hireMercenary(item, payload && payload.merc); if (message) item.feedback = message; });
        }));
        // 回城补给是军令入口：由功能按钮或 L 键触发，不占英雄技能槽。
        this.disposers.push(ctx.events.on('hero:recall', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing')) return;
            ctx.store.mutate(item => { const message = startHeroRecall(item, item.combatConfig || this.config); if (message) item.feedback = message; });
        }));
        this.disposers.push(ctx.events.on('hero:place-totem', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => { const message = placeTotemAtHero(item); if (message) item.feedback = message; });
        }));
        this.disposers.push(ctx.events.on('hero:toggle-root', () => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing') || world.outcome) return;
            ctx.store.mutate(item => { const message = toggleWoodlandRoot(item); if (message) item.feedback = message; });
        }));
        // 交互攻击挡路岩石/路障：UI 只发 {id}，这里统一校验并写 feedback（成功=开始一次攻击，失败=原因）。
        this.disposers.push(ctx.events.on('hero:attack-obstacle', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing')) return;
            ctx.store.mutate(item => {
                const message = attackHeroObstacle(item, item.combatConfig || this.config, payload && payload.id);
                if (message) item.feedback = message;
            });
        }));
        // 统一交互（按下即响应）：有敌在普攻范围则迎战，否则岩石/空挥，全部走 heroCombat 同一判定。
        this.disposers.push(ctx.events.on('hero:interact', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'campaign' || !ctx.state.is('playing')) return;
            ctx.store.mutate(item => {
                const message = heroInteract(item, item.combatConfig || this.config, payload || {});
                if (message) item.feedback = message;
            });
        }));
        this.disposers.push(ctx.events.on('campaign:extension', payload => {
            if (!ctx.state.is('playing') || !payload) return;
            ctx.store.mutate(world => { const message = rosterAction(world, this.progress, payload.action, payload); if (message) world.feedback = message; });
        }));
        this.disposers.push(ctx.events.on('campaign:retry', () => {
            const world = ctx.store.get();
            this.start(world.levelId || this.currentProgress().lastLevel);
        }));
        this.disposers.push(ctx.events.on('campaign:menu', () => {
            this.generation++;
            ctx.state.setState('menu');
        }));
        this.disposers.push(ctx.state.subscribe(state => {
            if (ctx.store.get().mode !== 'campaign') return;
            this.controls.setPaused(state !== 'playing');
            if (state !== 'playing') ctx.store.mutate(world => {
                world.hero.moving = false;
                world.hero.aim = null;
                world.input = { x: 0, y: 0 };
            });
        }));
    }
    async start(levelId) {
        const ctx = this.ctx;
        if (this.destroyed || ctx.state.is('loading')) return;
        const generation = ++this.generation;
        this.settled = false;
        try {
            if (!this.map) {
                ctx.store.mutate(world => { world.startError = ''; });
                ctx.state.setState('loading');
                this.map = await this.loadMap();
            }
            if (this.destroyed || generation !== this.generation) return;
            // 开局重新取当前阵营进度（切阵营后 this.progress 可能是旧族对象），并固定成本局进度。
            const progress = this.currentProgress();
            this.progress = progress;
            const world = createCampaignWorld(this.config, progress, levelId, this.map);
            ctx.store.mutate(current => {
                Object.keys(current).forEach(key => { delete current[key]; });
                Object.assign(current, world);
                if (this.pendingFixture) {
                    applyTestFixture(current);
                    this.pendingFixture = false;
                }
            });
            ctx.events.emit('map:reset');
            this.controls.setPaused(false);
            ctx.state.setState('playing');
        } catch (error) {
            console.error('[游戏] 战役地图加载失败', error);
            if (this.destroyed || generation !== this.generation) return;
            const message = error && error.message ? '：' + error.message : '';
            ctx.store.mutate(world => { world.startError = '地图暂未就绪，请再次进入或重新加载' + message; });
            this.state.setState('menu');
            this.pendingFixture = false;
        }
    }
    update(deltaMs) {
        const ctx = this.ctx;
        const world = ctx.store.get();
        if (world.mode !== 'campaign' || !world.map) return;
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
            tickStratagemCooldowns(current, dt);
            updateCampaign(current, this.config, dt);
        });
        if (!this.settled && world.outcome) {
            this.settled = true;
            const report = settleCampaign(world, this.progress);
            if (report) {
                ctx.events.emit('campaign:settled', report);
                this.controls.setPaused(true);
                ctx.state.setState('paused');
            }
        }
    }
    teardown() {
        this.destroyed = true;
        this.generation++;
        this.disposers.splice(0).forEach(dispose => dispose());
    }
}
