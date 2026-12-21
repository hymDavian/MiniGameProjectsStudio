import { createCombatState, updateHeroCombat } from './heroCombat.js';
import { deriveDrillLayout } from '../world/campaignLayout.js';
export const SKILL_IDS = ['shield', 'dash', 'recall'];
export const SKILL_NAMES = ['盾击', '突进', '回城'];
export function createDrillWorld(config, map = null) {
    return Object.assign({
        map, startError: '', input: { x: 0, y: 0 }, distance: 0, elapsed: 0,
        feedback: '向右靠近商路野怪，进入近战范围后会自动普攻。',
    }, createCombatState(config, map));
}
export class DrillSystem {
    constructor(config, controls, loadMap) {
        this.id = 'iron-crown.drill';
        this.config = config;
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
        this.disposers.push(ctx.state.subscribe(state => {
            this.controls.setPaused(state !== 'playing' || ctx.store.get().hero.down);
            if (state !== 'playing') ctx.store.mutate(world => {
                world.hero.moving = false;
                world.input = { x: 0, y: 0 };
            });
        }));
        this.controls.setPaused(true);
    }
    async start() {
        const ctx = this.ctx;
        if (this.destroyed || ctx.state.is('loading')) return;
        const generation = ++this.generation;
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
        this.ctx.store.mutate(world => updateHeroCombat(world, frame, this.config, deltaMs / 1000));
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
