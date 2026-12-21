// 战役系统：把战役世界接进唯一主循环，处理开局、指标指令、暂停与结算。
import { updateHeroCombat } from './heroCombat.js';
import { createCampaignWorld, updateCampaign, setQuota, setPointQuota, setPointGuardMode, setPointBuild, recallPointQuota, recruitLocal, setPriority, setMix, setPlan, rushDevelop, cancelDevelop, cancelTraining, useKingOrder, buildTower, settleCampaign, surrenderCampaign, setCampaignCommand, skipTutorial, setTechPriority } from './campaign.js';

import { rosterAction } from './campaignRoster.js';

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
    }
    init(ctx) {
        this.ctx = ctx;
        this.disposers.push(ctx.events.on('campaign:start', payload => {
            const levelId = payload && payload.levelId ? payload.levelId : this.progress.lastLevel;
            this.start(levelId);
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
        this.disposers.push(ctx.events.on('campaign:extension', payload => {
            if (!ctx.state.is('playing') || !payload) return;
            ctx.store.mutate(world => { const message = rosterAction(world, this.progress, payload.action, payload); if (message) world.feedback = message; });
        }));
        this.disposers.push(ctx.events.on('campaign:retry', () => {
            const world = ctx.store.get();
            this.start(world.levelId || this.progress.lastLevel);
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
            const world = createCampaignWorld(this.config, this.progress, levelId, this.map);
            ctx.store.mutate(current => {
                Object.keys(current).forEach(key => { delete current[key]; });
                Object.assign(current, world);
            });
            ctx.events.emit('map:reset');
            this.controls.setPaused(false);
            ctx.state.setState('playing');
        } catch (error) {
            console.error('[游戏] 战役地图加载失败', error);
            if (this.destroyed || generation !== this.generation) return;
            const message = error && error.message ? '：' + error.message : '';
            ctx.store.mutate(world => { world.startError = '地图暂未就绪，请再次进入或重新加载' + message; });
            ctx.state.setState('menu');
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
            updateHeroCombat(current, frame, current.combatConfig || this.config, dt);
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
