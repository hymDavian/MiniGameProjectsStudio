/** 新手教学：两段式。首局只教移动/攻击/拾取/装备/药水；符文与熔炉在首次获得 2 枚符文后回营地触发。 */
import { newTutorial, TUTORIAL_STEPS } from './tutorialState.js';
import { createEquipment, makeRune, makeGem } from './itemFactory.js';
import { createRng } from './rng.js';
import { diagnostics } from './stageDiagnostics.js';
import { MONSTERS } from './data/monsters.js';
import { BASE_BY_KEY } from './data/items.js';
import { isWalkable, hasLineOfSight } from './dungeon.js';
import { markTutorialReceived } from './stackInventory.js';

const KEYS = ['sample', 'base', 'rune1', 'rune2', 'gem1', 'gem2', 'gem3'];
const PASSIVE_NEXT = { runeword: 'furnace', furnace: 'cube', finish: 'done' };

export class TutorialGuide {
    constructor(world) { this.w = world; this.origin = null; }
    get data() { return this.w.world.profile?.tutorial; }
    get active() { return this.data?.active === true; }
    get caster() { return ['sorceress', 'druid'].includes(this.w.world.profile?.classId); }
    find(id) {
        const p = this.w.world.profile;
        return p && [...p.inventory, ...p.stash, ...Object.values(p.equipment)].find((item) => item?.id === id);
    }
    save() { this.w.queueSave(); this.w.flushSave(true); this.w.notify(); }
    /** 旧档迁移后若 step 落到已删除/未知步骤，兜底收尾，避免教学卡死在首局。 */
    guardStuck() {
        const t = this.data;
        if (t && t.active === true && !TUTORIAL_STEPS.includes(t.step)) {
            t.step = 'done';
            t.active = false;
            t.phase = 'complete';
            t.basicsDone = true;
            t.craftDone = true;
            this.save();
        }
    }
    step(next) {
        const t = this.data;
        if (!t || t.step === next) return;
        const wasCraft = t.phase === 'craft';
        t.step = next;
        if (next === 'done') {
            if (wasCraft) t.craftDone = true;
            else t.basicsDone = true;
            t.phase = 'complete';
            t.active = false;
        }
        if (next === 'skipped') {
            t.basicsDone = true;
            t.craftDone = true;
            t.phase = 'complete';
            t.active = false;
        }
        if (next === 'attack') this.spawnGuide();
        if (next === 'potion') this.preparePotionLesson();
        this.w.emitTest('tutorial.step', {
            step: next, phase: t.phase, basicsDone: t.basicsDone === true, craftDone: t.craftDone === true,
        });
        if (next === 'done' || next === 'skipped') {
            this.w.onTutorialFinished?.(next);
            if (next === 'done') {
                const message = wasCraft
                    ? '教学完成：符文之语与熔炉都已亲手操作。'
                    : '基础教学完成；获得 2 枚符文后回营地，继续符文与熔炉教学。';
                this.w.toast(message, 'good', true);
            }
        }
        this.save();
    }
    begin() {
        const p = this.w.world.profile;
        if (!p || !this.w.world.run || p.tutorial?.step === 'done' || p.tutorial?.step === 'skipped') return;
        if (!p.tutorial) p.tutorial = newTutorial();
        this.guardStuck();
        p.tutorial.active = true;
        this.onRun(this.w.world.run);
        this.save();
    }
    next() {
        if (!this.active) return;
        const next = PASSIVE_NEXT[this.data.step];
        if (next) this.step(next);
    }
    skip() {
        if (!this.active) return;
        const r = this.w.world.run;
        if (r) r.monsters = r.monsters.filter((m) => !m.tutorialGuide);
        this.step('skipped');
        this.w.toast('教学已结束；已拾取的物品保留，可从「教学回顾」查看说明。', 'info');
    }
    onRun(run) {
        if (!this.active) return;
        this.origin = { x: run.player.x, y: run.player.y };
        if (this.data.earned) { this.restoreRewards(run); this.pickedUp(); }
        else if (this.data.step === 'attack') this.spawnGuide();
    }
    /** 首次获得 2 枚符文并回到营地：只触发一次进阶教学，不重开首局基础课。 */
    maybeStartCraftLesson(source = '') {
        const t = this.data;
        if (!t || !t.basicsDone || t.craftDone || t.phase === 'craft') return false;
        const runes = this.runeCount();
        if (runes < 2) return false;
        t.active = true;
        t.phase = 'craft';
        t.step = 'socket1';
        t.campLesson = false;
        this.w.emitTest('tutorial.craftStarted', { source, runes });
        this.w.toast('已获得 2 枚符文：打开背包，用双孔武器完成符文之语。', 'good', true);
        this.save();
        return true;
    }
    runeCount() {
        const stack = this.w.world.profile?.stackInventory || {};
        return Object.keys(stack).reduce((sum, key) => (
            key.startsWith('rune:') ? sum + Math.max(0, Number(stack[key]) || 0) : sum
        ), 0);
    }
    /**
     * 营地相关教学不在地牢里用营地面板硬切区域。
     * 第一阶段结束且已拿到 2 枚符文时，进入营地立即触发进阶课。
     */
    onEnterCamp(source = 'travel') {
        const t = this.data;
        if (!t) return { ok: false, reason: 'inactive' };
        if (this.maybeStartCraftLesson(source)) {
            return { ok: true, started: true, step: t.step };
        }
        if (!this.active) return { ok: false, reason: 'inactive' };
        if (t.step !== 'furnace' && t.step !== 'cube') {
            return { ok: false, reason: 'not_camp_step' };
        }
        if (t.step === 'furnace') this.step('cube');
        const first = t.campLesson !== true;
        if (first) {
            t.campLesson = true;
            this.save();
            this.w.toast('新手引导：在营地完成宝石合成。打开仓库·堆叠物，预留 3 颗碎裂红宝石，再到熔炉合成。', 'good', true);
            this.w.emitTest('tutorial.campLesson', { source, step: t.step, first });
        } else {
            this.w.notify();
        }
        return { ok: true, step: t.step, first };
    }

    update(run) {
        if (!this.active) return;
        this.guardStuck();
        if (!this.active) return;
        if (this.data.step === 'move' && this.origin
            && Math.hypot(run.player.x - this.origin.x, run.player.y - this.origin.y) >= 24) this.step('attack');
    }
    spawnGuide() {
        const r = this.w.world.run;
        if (!r || !this.active || this.data.earned || r.monsters.some((m) => m.tutorialGuide && !m.dead)) return;
        const p = r.player;
        const offsets = [[112, 0], [-112, 0], [0, 112], [0, -112], [80, 64], [-80, -64]];
        const spot = offsets.find(([dx, dy]) => isWalkable(r.map, p.x + dx, p.y + dy, 16)
            && hasLineOfSight(r.map, p.x, p.y, p.x + dx, p.y + dy));
        // 出生房中心也合法，极窄出生点不让教学卡死。
        const x = p.x + (spot ? spot[0] : 0);
        const y = p.y + (spot ? spot[1] : 0);
        const m = this.w.createMonster(MONSTERS[0], x, y, 1, 'normal', r.rng);
        Object.assign(m, { name: '引导怪 · 灰烬试炼', tutorialGuide: true, hp: 10, maxHp: 10,
            damage: 0, defense: 0, exp: 0, gold: 0, speed: 0, aggroRange: 0, aggroed: false, dodge: 0 });
        r.monsters.push(m);
    }
    preparePotionLesson() {
        const r = this.w.world.run;
        const p = r?.player;
        if (!p || !r?.stats) return;
        // 让红药有真实用途：只把当前生命压到 60%，仍由玩家亲自使用药水。
        p.hp = Math.max(1, Math.round((r.stats.maxLife || 1) * 0.6));
        this.w.addFloating(p.x, p.y - 28, '试炼余波', '#ff8a6a', 0.7, false, { category: 'status' });
        this.w.effect?.('spark', p.x, p.y, '#ff8a6a', 0.5, 20);
    }
    drankPotion(kind) {
        if (!this.active || this.data.step !== 'potion') return;
        if (kind !== 'hp' && kind !== 'mp') return;
        this.step('done');
    }
    makeRewards() {
        const t = this.data;
        const rng = createRng(t.seed);
        const sample = createEquipment(rng, 1, 'magic', 'ring0');
        sample.name = '生息的学徒戒指';
        sample.req = 1;
        sample.affixes = [
            { kind: 'prefix', label: '生息的', stat: 'life', value: 12, tier: 1 },
            { kind: 'suffix', label: '寻宝', stat: 'magicFind', value: 8, tier: 1 },
        ];
        sample.mods = [];
        sample.sockets = [];
        sample.maxSockets = 0;
        const key = this.caster ? 'staff0' : 'sword0';
        const base = createEquipment(rng, 1, 'normal', key);
        Object.assign(base, { name: BASE_BY_KEY[key].name, ethereal: false, sockets: [null, null], maxSockets: 2,
            baseDamage: BASE_BY_KEY[key].damage.slice() });
        const items = [sample, base, makeRune('Tir'), makeRune(this.caster ? 'Ral' : 'El'),
            makeGem('ruby', 0), makeGem('ruby', 0), makeGem('ruby', 0)];
        items.forEach((item, i) => {
            if (!t.ids[KEYS[i]]) t.ids[KEYS[i]] = `guide_${Date.now().toString(36)}_${i}_${Math.floor(Math.random() * 100000)}`;
            item.id = t.ids[KEYS[i]];
        });
        return items;
    }
    restoreRewards(run) {
        const t = this.data;
        const items = this.makeRewards();
        const base = this.find(t.ids.base);
        const used = base?.sockets?.filter(Boolean).length || 0;
        items.forEach((item, i) => {
            if (t.received?.[KEYS[i]] || t.consumed?.[KEYS[i]]) return;
            if ((i === 2 && used >= 1) || (i === 3 && used >= 2) || (i >= 4 && t.crafted)) return;
            if (this.find(item.id) || run.groundItems.some((g) => g.item.id === item.id)) return;
            // 只恢复未被消费、尚未拾取的教学掉落；不会刷新正常掉落。
            this.w.dropGroundItem(run, item, run.player.x, run.player.y);
        });
    }
    dropRewards(run, monster) {
        if (!monster.tutorialGuide) return false;
        if (!this.active || this.data.earned) return true;
        const t = this.data;
        t.earned = true;
        const items = this.makeRewards();
        items.forEach((item) => this.w.dropGroundItem(run, item, monster.x, monster.y));
        if (diagnostics) items.forEach((item) => diagnostics.item('tutorial', run.depth, item, 'tutorial'));
        this.step('pickup');
        this.w.toast('试炼掉落：蓝色戒指、双孔白武器、2 枚符文、3 颗碎裂红宝石。走近拾取！', 'good', true);
        return true;
    }
    pickedUp(item = null) {
        if (item) markTutorialReceived(this.w.world.profile, item);
        if (this.active && this.data.step === 'pickup'
            && KEYS.every((key) => this.data.received?.[key] || !!this.find(this.data.ids[key]))) this.step('equip');
    }
    inspect(id) {
        // 词缀阅读已从首局移除；保留入口给教学回顾与旧档调用，不再推进步骤。
    }
    equipped(id) {
        if (this.active && this.data.step === 'equip' && id === this.data.ids.sample
            && Object.values(this.w.world.profile.equipment).some((i) => i?.id === id)) this.step('potion');
    }
    socketed(id) {
        if (!this.active || id !== this.data.ids.base) return;
        const base = this.find(id);
        const count = base?.sockets?.filter(Boolean).length || 0;
        if (base?.runeword?.key === (this.caster ? 'leaf' : 'steel')) this.step('runeword');
        else if (count === 1) this.step('socket2');
    }
    crafted(recipe, result, consumed) {
        if (!this.active || this.data.step !== 'cube' || recipe !== 'gemUp'
            || result?.gemKey !== 'ruby' || result.tier !== 1) return;
        const ids = ['gem1', 'gem2', 'gem3'].map((key) => this.data.ids[key]);
        if (!consumed || consumed.length !== 3 || !ids.every((id) => consumed.some((item) => (item.tutorialId || item.id) === id))) return;
        this.data.crafted = true;
        this.step('finish');
    }
    /** 两段之间也保护教学底材/符文/宝石，避免基础课结束后被误卖。 */
    protect(id) {
        const t = this.data;
        if (!t || t.craftDone) return false;
        return Object.values(t.ids).includes(id);
    }
    allowSocket(itemId, materialId) {
        if (!this.active || t_isCraft(this.data) === false) return true;
        if (!this.protect(itemId) && !this.protect(materialId)) return true;
        const t = this.data;
        const count = this.find(t.ids.base)?.sockets?.filter(Boolean).length || 0;
        const expected = count === 0 ? t.ids.rune1 : count === 1 ? t.ids.rune2 : '';
        if (['socket1', 'socket2'].includes(t.step) && itemId === t.ids.base && materialId === expected) return true;
        this.w.toast('教学镶嵌请按顺序：先星砂，再放第二枚指定符文。教学宝石留给熔炉。', 'warn');
        return false;
    }
    allowCraft(items) {
        if (!this.active || !items.some((item) => this.protect(item.tutorialId || item.id))) return true;
        const ids = ['gem1', 'gem2', 'gem3'].map((key) => this.data.ids[key]);
        if (this.data.step === 'cube' && items.length === 3 && ids.every((id) => items.some((i) => (i.tutorialId || i.id) === id))) return true;
        this.w.toast('本次教学请只放入 3 颗碎裂红宝石，符文用于武器镶嵌。', 'warn');
        return false;
    }
}

function t_isCraft(tutorial) {
    return tutorial?.phase === 'craft';
}