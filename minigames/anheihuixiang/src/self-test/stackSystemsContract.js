/** 预览专用：本轮库存与药水的固定前态、真实状态观察和有界回归。 */
import { createProfile, sanitizeProfile } from '../game/player.js';
import { createEquipment, makeGem, makeRune, socketItem } from '../game/itemFactory.js';
import { stackCount, reservedCount } from '../game/stackInventory.js';
import { createRng } from '../game/rng.js';
import { saveJson } from '../core/save.js';
import { runStackSystemsRegression } from './stackSystemsRegression.js';

let regression = null;

function legacyFixture() {
    const rng = createRng(41523);
    const p = createProfile('sorceress');
    p.version = 3;
    p.tutorial = null;
    delete p.stackInventory;
    p.gold = 2468;
    p.level = 6;
    p.xp = 17;
    p.skills = { fireball: 2, frost_nova: 1, chain_lightning: 0, teleport: 0 };
    p.skillPoints = 3;
    p.maxDepth = 4;
    p.selectedDepth = 2;
    p.inventory = Array.from({ length: 50 }, () => createEquipment(rng, 1, 'normal', 'ring0'));
    const staff = createEquipment(rng, 1, 'normal', 'staff0');
    staff.name = staff.baseName;
    staff.maxSockets = 2;
    staff.sockets = [null, null];
    p.inventory[0] = staff;
    const boots = createEquipment(rng, 1, 'normal', 'boots0');
    boots.sockets = [null]; boots.maxSockets = 1;
    p.equipment.boots = boots;
    const helm = createEquipment(rng, 1, 'normal', 'helm0');
    helm.sockets = [null]; helm.maxSockets = 1;
    socketItem(helm, makeRune('Tir'), rng);
    p.equipment.helm = helm;
    p.stash = Array.from({ length: 60 }, () => createEquipment(rng, 1, 'rare', 'ring0'));
    p.inventory.push(Object.assign(makeRune('El'), { stack: 2 }), Object.assign(makeGem('ruby', 0), { stack: 3 }),
        Object.assign(makeRune('Tir'), { stack: 2 }), makeRune('Ral'));
    p.stash.push(Object.assign(makeRune('El'), { stack: 4 }), Object.assign(makeGem('ruby', 0), { stack: 2 }),
        Object.assign(makeGem('diamond', 4), { stack: 2 }));
    const second = createProfile('paladin');
    second.version = 3; second.tutorial = null; delete second.stackInventory;
    second.inventory.push(Object.assign(makeRune('El'), { stack: 9 }));
    second.gold = 975;
    saveJson('darkEchoProfiles', { version: 2, activeSlot: 0, slots: [p, second, null, null, null, null] });
    return { slots: 2, firstEl: 6, firstRuby: 5, secondEl: 9 };
}

function read(getGame) {
    const g = getGame();
    const w = g.app.store.get();
    const p = w.profile;
    const cube = w.ui.cube || [];
    const run = w.run;
    const boots = p?.equipment.boots;
    return {
        inventory: p?.inventory.length || 0, stash: p?.stash.length || 0,
        el: stackCount(p, 'rune:El'), tir: stackCount(p, 'rune:Tir'), ral: stackCount(p, 'rune:Ral'),
        ruby0: stackCount(p, 'gem:ruby:0'), ruby1: stackCount(p, 'gem:ruby:1'),
        reservedEl: reservedCount(cube, 'rune:El'), reservedRuby: reservedCount(cube, 'gem:ruby:0'),
        cube: cube.length, recipe: w.ui.cubeRecipe?.type || '',
        gold: p?.gold || 0, level: p?.level || 0, xp: p?.xp || 0, maxDepth: p?.maxDepth || 0,
        slot: w.meta.activeSlot, bootFilled: !!boots?.sockets?.[0],
        savedFirstEl: stackCount(g.world.savedProfiles[0], 'rune:El'),
        savedSecondEl: stackCount(g.world.savedProfiles[1], 'rune:El'),
        helmRune: p?.equipment.helm?.sockets?.[0]?.key || '',
        hp: run?.player.hp || 0, maxHp: run?.stats.maxLife || 0,
        mana: run?.player.mana || 0, mp: p?.potions.mp || 0, hpPotions: p?.potions.hp || 0,
        potionCd: run?.player.potionCd || 0,
    };
}

function layout() {
    const grid = document.querySelector('[data-ui-id="stash.stack.grid"]');
    const scroll = document.querySelector('[data-ui-id="stash.stack.scroll"]');
    const items = grid ? Array.from(grid.querySelectorAll('[data-material-key]')) : [];
    const rect = scroll?.getBoundingClientRect();
    const footer = document.querySelector('.de-stack-footer');
    const footerRect = footer?.getBoundingClientRect();
    const footerInViewport = !!footerRect && footerRect.top >= 0 && footerRect.bottom <= innerHeight
        && Array.from(footer.querySelectorAll('button')).every((button) => {
            const r = button.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !!hit && button.contains(hit);
        });
    return { footerInViewport, rows: items.length, zeroDisabled: items.filter((button) => button.title.includes('总数 0')).every((button) => button.disabled),
        hasScroll: !!scroll && scroll.scrollHeight > scroll.clientHeight,
        minHitHeight: items.length ? Math.min(...items.map((button) => button.getBoundingClientRect().height)) : 0,
        inViewport: !!rect && rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight };
}

export function createStackSystemsTestContract(getGame) {
    return {
        observations: {
            'stack.summary': () => read(getGame),
            'stack.layout': layout,
            'stack.regression': () => regression || { assertions: 0, failures: -1, failedCases: 'not_run' },
            'stack.regression.failures': () => String(regression?.failures ?? -1),
            'stack.regression.cases': () => regression?.failedCases || '',
            'stack.el': () => String(read(getGame).el),
            'stack.ruby0': () => String(read(getGame).ruby0),
            'stack.ruby1': () => String(read(getGame).ruby1),
            'stack.cube': () => String(read(getGame).cube),
            'stack.reserved.el': () => String(read(getGame).reservedEl),
            'stack.bootfilled': () => read(getGame).bootFilled ? 'yes' : 'no',
            'stack.rows': () => String(layout().rows),
            'stack.zero_disabled': () => layout().zeroDisabled ? 'yes' : 'no',
            'stack.layout.fit': () => layout().inViewport && layout().minHitHeight >= 44 ? 'yes' : 'no',
            'stack.footer.fit': () => layout().footerInViewport ? 'yes' : 'no',
            'stack.inventory.full': () => read(getGame).inventory === 50 ? 'yes' : 'no',
            'stack.legacy.intact': () => {
                const s = read(getGame);
                return s.gold === 2468 && s.level === 6 && s.xp === 17 && s.maxDepth === 4
                    && s.stash === 60 && s.helmRune === 'Tir' ? 'yes' : 'no';
            },
            'potions.mp': () => String(read(getGame).mp),
        },
        fixtures: {
            'stack.legacy': legacyFixture,
            'stack.potion': () => {
                const g = getGame();
                const p = sanitizeProfile(createProfile('sorceress'));
                p.tutorial = null;
                g.world.world.profile = p;
                g.world.startRun(p, 1);
                g.world.world.run.monsters = [];
                g.world.world.run.player.mana = 0;
                g.world.world.run.player.facing = { x: 0, y: -1 };
                g.app.state.setState('playing');
                return { mp: p.potions.mp };
            },
        },
        actions: {
            'stack.regression.run': () => { regression = runStackSystemsRegression(); return regression; },
        },
        targets: {
            'stack.tabs': '[data-ui-id="stash.tabs"]',
            'stack.grid': '[data-ui-id="stash.stack.grid"]',
            'stack.general': '[data-ui-id="stash.tab.general"]',
            'stack.materials': '[data-ui-id="stash.tab.stack"]',
            'stack.el': '[data-ui-id="stash.material.rune:El"]',
            'stack.ruby': '[data-ui-id="stash.material.gem:ruby:0"]',
            'stack.furnace': '[data-ui-id="stash.gotoCube"]',
        },
    };
}
