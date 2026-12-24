import { createCombatState, updateHeroCombat, startHeroRecall, heroInteract } from './heroCombat.js';
import { deriveDrillLayout } from '../world/campaignLayout.js';
export const SKILL_IDS = ['shield', 'skill2', 'skill3'];
export const SKILL_NAMES = ['主技能', '副技能', '专属技能'];
export function createDrillWorld(config, map = null) {
    return Object.assign({
        map, mode: 'drill', startError: '', input: { x: 0, y: 0 }, distance: 0, elapsed: 0,
        feedback: '向右靠近商路野怪，进入近战范围后会自动普攻。',
    }, createCombatState(config, map));
}
export class DrillSystem {
    constructor(config, controls, loadMap, resolveConfig = null) {
        this.id = 'iron-crown.drill';
        this.config = config;
        this.resolveConfig = typeof resolveConfig === 'function' ? resolveConfig : null;
        this.controls = controls;
        this.loadMap = loadMap;
        this.map = null;
        this.generation = 0;
        this.destroyed = false;
        this.disposers = [];
    }
    init(ctx) {
        this.ctx = ctx;
        this.disposers.push(ctx.events.on('drill:start', () => this.start()));
        this.disposers.push(ctx.events.on('drill:pause', () => {
            if (ctx.state.is('playing')) ctx.state.setState('paused');
        }));
        this.disposers.push(ctx.events.on('drill:resume', () => {
            if (ctx.state.is('paused')) ctx.state.setState('playing');
        }));
        this.disposers.push(ctx.events.on('drill:menu', () => {
            this.generation++;
            ctx.state.setState('menu');
        }));
        // 回城补给改为军令入口：与按钮点击共用同一事件。
        this.disposers.push(ctx.events.on('hero:recall', () => {
            const world = ctx.store.get();
            if (world.mode !== 'drill' || !ctx.state.is('playing')) return;
            ctx.store.mutate(item => { const message = startHeroRecall(item, this.config); if (message) item.feedback = message; });
        }));
        // 演练同样支持交互键：有野怪在普攻范围时迎战、空地空挥；与战役/随机共用 heroCombat 判定。
        this.disposers.push(ctx.events.on('hero:interact', payload => {
            const world = ctx.store.get();
            if (world.mode !== 'drill' || !ctx.state.is('playing')) return;
            ctx.store.mutate(item => { const message = heroInteract(item, this.config, payload || {}); if (message) item.feedback = message; });
        }));
        this.disposers.push(ctx.state.subscribe(state => {
            this.controls.setPaused(state !== 'playing' || ctx.store.get().hero.down);
            if (state !== 'playing') ctx.store.mutate(world => {
                world.hero.moving = false;
                world.hero.aim = null;
                world.input = { x: 0, y: 0 };
            });
        }));
        this.controls.setPaused(true);
    }
    async start() {
        const ctx = this.ctx;
        if (this.destroyed || ctx.state.is('loading')) return;
        const generation = ++this.generation;
        // 演练开始前按当前阵营/出战英雄重取战斗配置；切族、换英雄、云恢复后不残留旧英雄。
        if (this.resolveConfig) {
            try {
                const next = this.resolveConfig();
                if (next && typeof next === 'object') this.config = next;
            } catch (error) {
                console.warn('[演练] 读取当前阵营配置失败，沿用原有配置', error);
            }
        }
        try {
            if (!this.map) {
                ctx.store.mutate(world => { world.startError = ''; });
                ctx.state.setState('loading');
                // 地图是九关共用的同一份 Scene 文档：演练只保留共用基础场景，
                // 不带分关锚点与它们的碰撞体，否则别的关卡地标会变成看不见的墙。
                this.map = deriveDrillLayout(await this.loadMap());
            }
            if (this.destroyed || generation !== this.generation) return;
            ctx.store.mutate(world => {
                // 从战役切回清野演练时先清空战役专属字段，避免两套世界混用。
                Object.keys(world).forEach(key => { delete world[key]; });
                Object.assign(world, createDrillWorld(this.config, this.map));
                world.mode = 'drill';
            });
            ctx.events.emit('map:reset');
            ctx.state.setState('playing');
        } catch (error) {
            console.error('[游戏] 地图加载未完成', error);
            if (this.destroyed || generation !== this.generation) return;
            ctx.store.mutate(world => { world.startError = '地图暂未就绪，请再次进入或重新加载。'; });
            ctx.state.setState('menu');
        }
    }
    update(deltaMs) {
        const previous = this.ctx.store.get();
        if (!previous.map || previous.mode !== 'drill') return;
        const wasDown = previous.hero.down;
        const returns = previous.combat.recalls + previous.combat.revives;
        const frame = this.controls.sample();
        this.ctx.store.mutate(world => {
            if (frame.actions && frame.actions.recall && frame.actions.recall.pressed) {
                const message = startHeroRecall(world, this.config);
                if (message) world.feedback = message;
            }
            updateHeroCombat(world, frame, this.config, deltaMs / 1000);
        });
        const world = this.ctx.store.get();
        const returned = world.combat.recalls + world.combat.revives > returns;
        if (wasDown !== world.hero.down || returned) {
            this.controls.setPaused(true);
            if (!world.hero.down && this.ctx.state.is('playing')) this.controls.setPaused(false);
        }
        if (returned) this.ctx.events.emit('map:follow');
    }
    teardown() {
        this.destroyed = true;
        this.generation++;
        this.disposers.splice(0).forEach(dispose => dispose());
        this.controls.destroy();
    }
}
