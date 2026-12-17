import { getClass } from './data/classes.js';
import { tutorialMaterialKey } from './stackInventory.js';
import { TUTORIAL_BASICS_STEPS, TUTORIAL_CRAFT_STEPS } from './tutorialState.js';

const STEPS = [
    'welcome', 'controls', 'move', 'attack', 'pickup', 'inspect', 'affixes',
    'equip', 'potion', 'socket1', 'socket2', 'runeword', 'furnace', 'cube', 'finish',
];
const NEXT_STEPS = new Set(['welcome', 'controls', 'affixes', 'runeword', 'furnace', 'finish']);
const INVENTORY_STEPS = new Set(['inspect', 'affixes', 'equip', 'socket1', 'socket2', 'runeword']);
const CAMP_STEPS = new Set(['furnace', 'cube', 'finish']);
const HIGHLIGHT = 'de-tutorial-target';
const ITEM_KEYS = ['sample', 'base', 'rune1', 'rune2', 'gem1', 'gem2', 'gem3'];

const CSS = `
#de-root .de-tutorial-guide {
  box-sizing: border-box; display: flex; flex-direction: column; min-width: 0;
  margin: 0 0 9px; padding: 8px 10px; border: 1px solid var(--line);
  border-left: 3px solid var(--gold); border-radius: 3px;
  background: var(--panel-2); color: #e9e2d2; font-size: 12px; line-height: 1.5;
  pointer-events: auto;
}
#de-root .de-tutorial-guide[hidden] { display: none; }
#de-root .de-tutorial-guide--floating {
  position: absolute; top: 48px; left: 50%; transform: translateX(-50%);
  width: 440px; max-width: calc(100% - 300px); max-height: 210px;
  overflow-y: auto; -webkit-overflow-scrolling: touch;
  z-index: 35; margin: 0; box-shadow: 0 3px 15px rgba(0, 0, 0, .55);
}
#de-root .de-tutorial-guide__head { display: flex; align-items: center; flex: 0 0 auto; min-width: 0; }
#de-root .de-tutorial-guide__progress { color: var(--gold-bright); white-space: nowrap; font-size: 10px; margin-right: 8px; }
#de-root .de-tutorial-guide__title {
  flex: 1 1 auto; min-width: 0; margin: 0 6px 0 0; font-size: 13px; font-weight: 600;
  white-space: nowrap; text-overflow: ellipsis; overflow: hidden;
}
#de-root .de-tutorial-guide .de-btn { min-height: 28px; margin: 0 0 0 5px; padding: 3px 7px; font-size: 11px; letter-spacing: 0; flex: 0 0 auto; }
#de-root .de-tutorial-guide__goal { flex: 0 0 auto; margin: 4px 0 0; color: #fff0c2; }
#de-root .de-tutorial-guide__body { min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; }
#de-root .de-tutorial-guide--floating .de-tutorial-guide__body { min-height: 24px; }
#de-root .de-tutorial-guide__body ul { margin: 5px 0 0; padding: 0 0 0 16px; color: #c6bfaf; }
#de-root .de-tutorial-guide__body li { margin: 2px 0; }
#de-root .de-tutorial-guide__diagram {
  margin-top: 5px; padding: 4px 7px; border: 1px solid var(--line);
  background: rgba(0, 0, 0, .24); color: #e4d5ad; word-break: break-word;
}
#de-root .de-tutorial-guide__notice { margin: 4px 0 0; color: var(--gold-bright); }
#de-root .de-tutorial-guide__actions { display: flex; align-items: center; flex-wrap: wrap; flex: 0 0 auto; margin: 5px 0 0 -5px; }
#de-root .de-tutorial-guide__actions .de-btn { margin-top: 3px; }
#de-root .de-tutorial-guide__wait { margin: 3px 0 0 7px; color: var(--muted); font-size: 10px; }
#de-root .de-tutorial-guide--collapsed { padding-top: 4px; padding-bottom: 4px; }
#de-root .de-tutorial-guide--collapsed .de-tutorial-guide__goal,
#de-root .de-tutorial-guide--collapsed .de-tutorial-guide__body,
#de-root .de-tutorial-guide--collapsed .de-tutorial-guide__actions { display: none; }
#de-root .de-tutorial-launcher { white-space: nowrap; }
/* Only outline: never raise targets above panels or alter their hit areas. */
#de-root .de-tutorial-target { outline: 2px solid #f2d45c !important; outline-offset: -2px !important; }
#de-root .de-tutorial-guide button:focus, #de-root .de-tutorial-launcher:focus { outline: 2px solid #f2d45c; outline-offset: -2px; }
@media (orientation: landscape) and (max-height: 520px) {
  #de-root .de-tutorial-guide { padding: 5px 8px; font-size: 11px; line-height: 1.4; margin-bottom: 6px; }
  #de-root .de-tutorial-guide--floating { max-height: 126px; margin-bottom: 0; }
  #de-root .de-tutorial-guide__title { font-size: 12px; }
  #de-root .de-tutorial-guide__progress { font-size: 9px; margin-right: 5px; }
  #de-root .de-tutorial-guide .de-btn { min-height: 26px; padding: 3px 6px; font-size: 10px; }
  #de-root .de-tutorial-guide__goal { margin-top: 2px; }
  #de-root .de-tutorial-guide__actions { margin-top: 2px; }
  #de-root .de-tutorial-guide--collapsed { padding-top: 3px; padding-bottom: 3px; }
}
@media (orientation: portrait) {
  #de-root .de-tutorial-guide, #de-root .de-tutorial-launcher { visibility: hidden; }
}
`;

function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
}

function lesson(step, profile) {
    const cls = getClass(profile.classId);
    const caster = cls.id === 'sorceress' || cls.id === 'druid';
    const second = caster ? '火印（Ral）' : '烬纹（El）';
    const word = caster ? '萌芽' : '淬锋';
    const recipe = `2 孔武器：星砂（Tir） → ${second} → 「${word}」`;
    const lessons = {
        welcome: {
            title: '欢迎，开始你的第一课',
            goal: '认识操作，再亲手完成装备、镶嵌和宝石升级。',
            lines: ['教学物品由引导流程提供；讲解不会替你使用物品。', '随时可收起或跳过；完成或跳过后，可从顶部打开教学回顾。'],
            diagram: '操作 → 战斗与拾取 → 看词缀 / 装备 → 符文之语 → 熔炉',
            next: '开始讲解',
        },
        controls: {
            title: '认识冒险界面',
            goal: '顶部管功能，雷达找方向，底部管战斗与补给。',
            lines: [
                '顶部「背包」看装备；「角色」看属性和技能加点；「营地」出征、仓库、商店与熔炉；「?」查规则；「音效」开关声音。',
                '右上 Boss 雷达帮助辨认目标方向；红色是生命、蓝色是法力，经验条显示升级进度。',
                '自动补给：生命低于 30% 时喝一瓶红药，缺蓝时喝一瓶蓝药；红蓝药共享 900ms 冷却，需有对应药水。',
                '左摇杆移动；普攻会自动寻找有效目标，按住右下蓝色攻击球可手动指定方向。',
                '四个技能图标按住、拖拽瞄准、松手释放；技能仍受等级、法力与冷却限制。',
            ],
            diagram: '左手：移动　｜　右手：蓝球普攻 / 四技能拖拽　｜　红蓝药水：补给',
            next: '我明白了',
        },
        move: {
            title: '试着移动',
            goal: '推动左下摇杆，让角色实际走一段路。',
            lines: ['拖动左侧摇杆控制方向，松手停下；电脑也可用 WASD。', '没有自动寻路。完成实际移动后，引导才会继续。'],
            diagram: '按住左摇杆 → 拖向目标方向 → 松手停下',
        },
        attack: {
            title: '完成一次真实攻击',
            goal: '接近敌人，观察自动普攻；也可按住蓝球手动普攻。',
            lines: [
                `${cls.name}的普攻是「${cls.basic.name}」。自动普攻只攻击符合距离、照亮和视线条件的目标，不会自动移动。`,
                '按住蓝色攻击球并拖动，可手动指定普攻方向；四技能要按住图标拖拽、松手释放。',
            ],
            diagram: '自动普攻 / 蓝球手动普攻　≠　四技能：按住 → 拖拽 → 松手',
        },
        pickup: {
            title: '拾取掉落物',
            goal: '靠近地上的掉落物，点击「拾取」。',
            lines: ['手机点拾取按钮，电脑可按 F；逐件收齐本课的 7 件教学物品。', '若拾取按钮消失但尚未收齐，请继续靠近旁边的掉落；物品要在拾取范围内才能获得。'],
            diagram: '靠近掉落 → 拾取 → 装备在背包 / 符文宝石在仓库·堆叠物',
        },
        inspect: {
            title: '查看教学蓝戒指',
            goal: '打开背包，点选高亮的蓝色戒指查看详情。',
            lines: ['这枚教学戒指带有生命 +12、MF +8 两条词缀。', '点击物品才算查看；只打开背包或点击讲解，不会代替实际选择。'],
            diagram: '背包 → 蓝戒指 → 右侧详情：生命 +12 / MF +8',
        },
        affixes: {
            title: '读懂两条词缀',
            goal: '教学蓝戒指：生命 +12，MF +8。',
            lines: ['生命词缀提高生存能力；MF 是魔法装备寻找，帮助理解刷宝属性。', '装备颜色不是唯一标准；在详情中比较具体词缀，再决定是否装备。'],
            diagram: '蓝戒指　｜　生命 +12　｜　MF +8',
            next: '去装备',
        },
        equip: {
            title: '亲手装备教学戒指',
            goal: '选中教学蓝戒指，在详情中点击「装备」。',
            lines: ['查看详情不等于装备，必须点真实的装备按钮。', '双孔武器与 2 枚符文先收好；获得 2 枚符文并回营地后，再学符文与熔炉。'],
            diagram: '选蓝戒指 → 详情「装备」 → 装备栏出现戒指',
        },
        potion: {
            title: '喝一瓶药水',
            goal: '按红药键或点红药按钮，用真实药水恢复生命。',
            lines: ['红蓝药共享冷却；自动补给只在生命低于 30% 时触发。', '本步只需要亲手使用一瓶药水；药水不足时可在营地补给。'],
            diagram: '受伤 → 红药键 / 红药按钮 → 生命恢复',
        },
        socket1: {
            title: '第一孔：星砂',
            goal: '选择教学 2 孔武器，点击「镶嵌」，再选星砂（Tir）。',
            lines: ['先选武器底材，不是先选符文；背包与已装备的同一把武器都能查看孔位。', '第一孔必须是星砂（Tir），不要放入宝石或其他符文。'],
            diagram: recipe,
        },
        socket2: {
            title: `第二孔：${caster ? '火印' : '烬纹'}`,
            goal: `在同一把 2 孔武器上，再镶入${second}。`,
            lines: [`${cls.name}本课的配方是「${word}」，符文种类和先后顺序都要正确。`, '仍需亲手点武器的「镶嵌」和指定符文；讲解卡不会代你填孔。'],
            diagram: recipe,
        },
        runeword: {
            title: `认识符文之语「${word}」`,
            goal: `查看教学武器详情中的「${word}」与额外属性。`,
            lines: ['符文之语要用白色/灰色的指定武器类型；孔数必须恰好符合配方，符文种类与顺序也要正确。', `${cls.name}：${caster ? 'Tir → Ral，星砂 → 火印' : 'Tir → El，星砂 → 烬纹'}。不要把镶嵌与熔炉合成混为一谈。`],
            diagram: recipe,
            next: '认识熔炉',
        },
        furnace: {
            title: '认识堆叠物与秘法熔炉',
            goal: '仓库 → 堆叠物，连续点碎裂红宝石 3 次预留 → 熔炉合成。',
            lines: ['点「打开堆叠物」进入仓库材料页；连续点击碎裂红宝石 3 次，为熔炉预留 3 份材料。', '预留不会扣除库存；到熔炉核对配方并亲手合成后，才消耗 3 颗碎裂红宝石，得到 1 颗瑕疵红宝石。'],
            diagram: '仓库 → 堆叠物 → 碎裂红宝石连续点 3 次预留 → 熔炉 → 合成',
            next: '动手升级宝石',
        },
        cube: {
            title: '真实升级三颗红宝石',
            goal: '仓库 → 堆叠物，连续点碎裂红宝石 3 次预留 → 熔炉合成。',
            lines: ['点「打开堆叠物」，连续点击碎裂红宝石 3 次；每次预留 1 份，不扣除库存，也不用到背包选宝石。', '预留满 3 份后点「打开熔炉」，核对配方并亲手点击「合成」得到瑕疵红宝石；只看配方不会推进。'],
            diagram: '仓库 → 堆叠物 → 预留 3 份碎裂红宝石 → 熔炉合成 → 瑕疵红宝石',
        },
        finish: {
            title: '最后确认，继续冒险',
            goal: '已完成本课要求的实际操作，点击完成教学。',
            lines: ['奖励由教学玩法流程结算，本界面不发物品或重复奖励。', '以后可点顶部「教学回顾」查看这些图解，不会重新开始领取流程。'],
            diagram: '移动 / 战斗 / 拾取 → 词缀 / 装备 → 符文之语 → 宝石升级',
            next: '完成教学',
        },
    };
    return lessons[step] || {
        title: '新手引导', goal: '等待教学流程更新当前任务。',
        lines: ['当前阶段由玩法控制器决定；可收起讲解，或选择跳过。'],
    };
}

/** Display only. All progress, items, validation and rewards belong to TutorialGuide. */
export function mountTutorialUI({ host, store, events, ui, state }) {
    const doc = host.ownerDocument;
    const win = doc.defaultView;
    const style = doc.createElement('style');
    style.setAttribute('data-ui-id', 'tutorial.styles');
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);

    // These nodes survive GameUI's innerHTML replacements. Never retain panel children.
    const card = doc.createElement('section');
    card.className = 'de-tutorial-guide';
    card.setAttribute('data-ui-id', 'tutorial.guide');
    card.setAttribute('aria-label', '新手引导');
    card.hidden = true;
    const launcher = doc.createElement('button');
    launcher.type = 'button';
    launcher.className = 'de-hud-btn de-tutorial-launcher';
    launcher.setAttribute('data-ui-id', 'tutorial.launcher');
    launcher.setAttribute('aria-controls', 'de-tutorial-guide');
    card.id = 'de-tutorial-guide';

    const local = {
        collapsed: false, reviewing: false, reviewIndex: 0, notice: '',
        profile: null, markupKey: '', stepKey: '', layoutDirty: true, scrollSeq: 0,
    };
    let disposed = false;
    let queued = false;
    let highlighted = [];
    let targets = [];

    function tutorialOf(world) {
        const tutorial = world.profile && world.profile.tutorial;
        return tutorial && tutorial.version === 1 ? tutorial : null;
    }

    function isComplete(tutorial) {
        return !!tutorial && (tutorial.step === 'done' || tutorial.step === 'skipped');
    }

    function pickedCount(world, tutorial) {
        if (!tutorial || !world.profile) return 0;
        const p = world.profile;
        const owned = p.inventory.concat(p.stash || [], Object.values(p.equipment || {}));
        const ids = tutorial.ids || {};
        return ITEM_KEYS.filter((key) => tutorial.received?.[key] || tutorial.consumed?.[key]
            || (ids[key] && owned.some((item) => item && item.id === ids[key]))).length;
    }

    function reservedGemCount(world, tutorial) {
        const ids = (tutorial && tutorial.ids) || {};
        const cube = (world.ui && world.ui.cube) || [];
        // Material reservation IDs are not reward IDs; count each reward at most once.
        return ['gem1', 'gem2', 'gem3'].filter((key) => ids[key]
            && cube.some((entry) => entry && typeof entry === 'object'
                && entry.tutorialId === ids[key])).length;
    }

    function canShow(world) {
        const tutorial = world.profile && world.profile.tutorial;
        // 进阶课在营地开始；基础课仍只在地牢展示，避免首局被营地面板打断。
        const campStep = world.area === 'camp' && tutorial?.active === true
            && (CAMP_STEPS.has(tutorial.step) || tutorial.phase === 'craft');
        return !!world.profile && (world.area !== 'camp' || campStep)
            && state.state !== 'menu' && state.state !== 'gameOver';
    }

    function button(action, label, uiId, primary = false) {
        return `<button type="button" class="de-btn de-btn--small${primary ? ' de-btn--primary' : ''}" data-tutorial-action="${action}"${uiId ? ` data-ui-id="${uiId}"` : ''}>${esc(label)}</button>`;
    }

    function markup(step, profile, world, tutorial) {
        const info = lesson(step, profile);
        const list = local.reviewing ? STEPS
            : (tutorial?.phase === 'craft' ? TUTORIAL_CRAFT_STEPS : TUTORIAL_BASICS_STEPS);
        const index = list.indexOf(step);
        const progress = `${local.reviewing ? '回顾' : (tutorial?.phase === 'craft' ? '营地课' : '基础课')} ${index < 0 ? '…' : index + 1}/${list.length}`;
        const actions = [];
        if (local.reviewing) {
            actions.push(button('previous', '上一页', 'tutorial.previous'));
            actions.push(button('next', local.reviewIndex === STEPS.length - 1 ? '关闭回顾' : '下一页', 'tutorial.next', true));
        } else {
            const campArea = world.area === 'camp';
            const campStep = step === 'furnace' || step === 'cube';
            if (INVENTORY_STEPS.has(step)) actions.push(button('inventory', '打开背包', 'tutorial.inventory'));
            if (campStep && campArea) {
                actions.push(button('stack', '打开堆叠物', 'tutorial.stack'));
                actions.push(button('furnace', '打开熔炉', 'tutorial.furnace'));
            }
            if (!campStep || campArea) actions.push(button('locate', '定位', 'tutorial.locate'));
            if (campStep && !campArea) {
                // 地牢里不直接打开营地面板：避免战斗中被切成营地。
                actions.push(button('camp', '返回营地继续', 'tutorial.camp', true));
            } else if (NEXT_STEPS.has(step)) {
                actions.push(button('next', info.next || '下一步', 'tutorial.next', true));
            } else {
                actions.push('<span class="de-tutorial-guide__wait">等待实际操作推进</span>');
            }
        }
        let notice = local.notice;
        if (!local.reviewing && step === 'pickup') {
            notice = `教学物品已拾取 ${pickedCount(world, tutorial)}/7；收齐后进入背包教学。`;
        }
        if (!local.reviewing && (step === 'furnace' || step === 'cube')) {
            if (world.area === 'camp') {
                const placed = reservedGemCount(world, tutorial);
                notice = notice || `教学材料已预留 ${placed}/3；${placed === 3
                    ? '请打开熔炉，核对真实配方后合成。'
                    : '请在仓库·堆叠物继续点击碎裂红宝石，每次预留 1 份。'}`;
            } else {
                notice = notice || '宝石合成使用营地仓库与熔炉。点「返回营地继续」后，会在营地立即进入这一步，不会打断战斗部署。';
            }
        }
        return `<header class="de-tutorial-guide__head">
  <span class="de-tutorial-guide__progress">${progress}</span>
  <h3 class="de-tutorial-guide__title" data-ui-id="tutorial.title" title="${esc(info.goal)}">${esc(info.title)}</h3>
  ${button('toggle', local.collapsed ? '展开' : '收起', 'tutorial.toggle')}
  ${button('skip', local.reviewing ? '关闭' : '跳过', 'tutorial.skip')}
</header>
<div class="de-tutorial-guide__body" id="de-tutorial-body">
  <p class="de-tutorial-guide__goal">${esc(info.goal)}</p>
  <ul>${info.lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
  ${info.diagram ? `<div class="de-tutorial-guide__diagram">${esc(info.diagram)}</div>` : ''}
  ${notice ? `<p class="de-tutorial-guide__notice" role="status">${esc(notice)}</p>` : ''}
  ${local.reviewing ? '<p class="de-tutorial-guide__notice">静态图解回顾，不推进教学、不发放奖励。</p>' : ''}
</div>
<div class="de-tutorial-guide__actions">${actions.join('')}</div>`;
    }

    function clearHighlights() {
        highlighted.forEach((node) => node.classList.remove(HIGHLIGHT));
        highlighted = [];
        targets = [];
    }

    function refreshItemTags(world, tutorial) {
        const ids = (tutorial && tutorial.ids) || {};
        const equipment = (world.profile && world.profile.equipment) || {};
        const nodes = ui.el.querySelectorAll('[data-action="selectItem"], [data-action="socket"], [data-action="selectEquip"]');
        for (const node of nodes) {
            let itemId = node.dataset.itemId;
            if (node.dataset.action === 'socket') itemId = node.dataset.tutorialId;
            else if (node.dataset.action === 'selectEquip') {
                const item = equipment[node.dataset.slot];
                itemId = item && item.id;
            }
            const key = itemId && ITEM_KEYS.find((name) => ids[name] === itemId);
            if (key) {
                if (node.dataset.tutorialItem !== key) node.setAttribute('data-tutorial-item', key);
            } else if (node.hasAttribute('data-tutorial-item')) node.removeAttribute('data-tutorial-item');
        }
    }

    function refreshHighlights(world, tutorial, step) {
        const next = [];
        const primary = [];
        const ids = tutorial.ids || {};
        const equipment = world.profile.equipment || {};
        const query = (selector) => Array.from(ui.el.querySelectorAll(selector));
        const add = (nodes, preferred = false) => nodes.forEach((node) => {
            if (next.indexOf(node) === -1) next.push(node);
            if (preferred && primary.indexOf(node) === -1) primary.push(node);
        });
        const byUI = (id, preferred = false) => add(query(`[data-ui-id="${id}"]`), preferred);
        // Compare dataset values, not inventory grid indices or unescaped CSS IDs.
        const byItem = (id, preferred = false) => {
            if (!id) return;
            add(query('[data-action="selectItem"]').filter((node) => node.dataset.itemId === id), preferred);
            add(query('[data-action="selectEquip"]').filter((node) => {
                const item = equipment[node.dataset.slot];
                return item && item.id === id;
            }), preferred);
        };
        const actionFor = (action, id, preferred = false) => {
            if (id) add(query(`[data-action="${action}"]`).filter((node) => node.dataset.itemId === id), preferred);
        };
        const selected = ui.selectedItem(world);
        const selectedId = selected && selected.item.id;

        if (step === 'controls') {
            ['hud.inventoryBtn', 'hud.characterBtn', 'hud.campBtn', 'hud.helpBtn', 'hud.soundBtn',
                'hud.radar', 'controls.lifeBar', 'controls.manaBar', 'hud.xpBar',
                'controls.hpPotion', 'controls.mpPotion'].forEach((id) => byUI(id));
        } else if (step === 'move') byUI('controls.moveStick');
        else if (step === 'potion') {
            byUI('controls.hpPotion', true);
            byUI('controls.mpPotion');
        }
        else if (step === 'attack') {
            byUI('controls.aimStick');
            add(query('[data-mobile-skill]'));
        } else if (step === 'pickup') byUI('controls.pickupBtn');
        else if (step === 'inspect' || step === 'affixes' || step === 'equip') {
            byItem(ids.sample, step !== 'affixes');
            if (selectedId === ids.sample && ids.sample) {
                if (step === 'equip') actionFor('equip', ids.sample, true);
                else byUI('inventory.detail', step === 'affixes');
            }
        } else if (step === 'socket1' || step === 'socket2' || step === 'runeword') {
            const runeId = step === 'socket1' ? ids.rune1 : ids.rune2;
            byItem(ids.base, true);
            if (selectedId === ids.base && ids.base) {
                if (step === 'runeword') byUI('inventory.detail', true);
                else {
                    actionFor('socketMenu', ids.base, true);
                    add(query('[data-action="socket"]').filter((node) => node.dataset.itemId === ids.base
                        && !!runeId && node.dataset.tutorialId === runeId), true);
                }
            }
        } else if (step === 'furnace' || step === 'cube') {
            if (reservedGemCount(world, tutorial) === 3) {
                byUI('camp.tab.cube', true);
                byUI('camp.recipe');
                add(query('[data-ui-id="camp.craftBtn"]:not(:disabled)'), true);
            } else {
                byUI('camp.tab.stash');
                const materialKey = tutorialMaterialKey(world.profile, 'gem1');
                add(query('[data-action="cubeAddMaterial"]').filter((node) =>
                    node.dataset.materialKey === materialKey
                    && node.dataset.uiId === `stash.material.${materialKey}`), true);
            }
        }
        // Diff the classes: store ticks must not repeatedly touch unchanged targets.
        highlighted.forEach((node) => { if (next.indexOf(node) === -1) node.classList.remove(HIGHLIGHT); });
        next.forEach((node) => { if (!node.classList.contains(HIGHLIGHT)) node.classList.add(HIGHLIGHT); });
        highlighted = next;
        // Prefer the last specific action (equip/socket/craft) over its source item.
        targets = primary.reverse().concat(next.filter((node) => primary.indexOf(node) === -1));
    }

    function positionFloating() {
        if (!local.layoutDirty || !card.classList.contains('de-tutorial-guide--floating')) return;
        const rect = ui.el.getBoundingClientRect();
        let top = 8;
        ['.de-hud__buttons', '.de-location', '.de-resources'].forEach((selector) => {
            const node = ui.refs.hud.querySelector(selector);
            if (!node) return;
            const bounds = node.getBoundingClientRect();
            if (bounds.width && bounds.height) top = Math.max(top, bounds.bottom - rect.top + 6);
        });
        // 营地有独立横幅与站点提示；宝石教学卡避开横幅，仍留在操作区上方。
        const world = store.get();
        if (world.area === 'camp') top = Math.max(top, 84);
        // Keep the entire card above the lower joystick/skill/potion area, including
        // 844x390 and 667x375. Extra explanation scrolls inside the compact card.
        const reserve = world.area === 'camp' ? 170 : 220;
        card.style.top = `${Math.round(top)}px`;
        card.style.maxHeight = `${Math.max(38, Math.min(210, rect.height - top - reserve))}px`;
        local.layoutDirty = false;
    }

    function scrollToTarget() {
        if (card.hidden || local.reviewing || local.collapsed) return false;
        const layer = ui.refs.panelLayer;
        const target = targets.find((node) => layer.contains(node) && node.getClientRects().length);
        if (!target) return false;
        try { target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' }); }
        catch { target.scrollIntoView(false); }
        return true;
    }

    function render() {
        if (disposed) return;
        const world = store.get();
        const profile = world.profile;
        if (local.profile !== profile || state.state === 'menu') {
            local.profile = profile;
            local.reviewing = false;
            local.reviewIndex = 0;
            local.collapsed = false;
            local.notice = '';
            local.markupKey = '';
            local.stepKey = '';
            local.layoutDirty = true;
        }
        const tutorial = tutorialOf(world);
        refreshItemTags(world, tutorial);
        const active = !!tutorial && tutorial.active === true && !isComplete(tutorial);
        const label = isComplete(tutorial) ? '教学回顾' : '新手引导';
        if (launcher.textContent !== label) {
            launcher.textContent = label;
            local.layoutDirty = true;
        }
        // 入口已迁入「操作与规则」面板，不再挂在主屏幕 HUD 按钮行；launcher 节点仅保留给事件绑定与回收。
        const buttons = ui.refs.hud && ui.refs.hud.querySelector('.de-hud__buttons');
        if (buttons && launcher.parentNode === buttons) buttons.removeChild(launcher);
        launcher.hidden = true;
        card.hidden = !canShow(world) || (!active && !local.reviewing);
        launcher.setAttribute('aria-expanded', card.hidden ? 'false' : 'true');
        if (card.hidden) {
            clearHighlights();
            return;
        }
        if (active) local.reviewing = false;
        const step = local.reviewing ? STEPS[local.reviewIndex] : tutorial.step;
        const cube = (world.ui && world.ui.cube) || [];
        const contentKey = [step, tutorial?.phase || '', profile.classId, local.collapsed, local.reviewing, local.notice,
            step === 'pickup' && !local.reviewing ? pickedCount(world, tutorial) : '',
            world.ui && world.ui.campAccess, world.screen, JSON.stringify(cube),
            JSON.stringify((tutorial && tutorial.ids) || {})].join('|');
        if (contentKey !== local.markupKey) {
            card.innerHTML = markup(step, profile, world, tutorial);
            const toggle = card.querySelector('[data-ui-id="tutorial.toggle"]');
            toggle.setAttribute('aria-expanded', local.collapsed ? 'false' : 'true');
            toggle.setAttribute('aria-controls', 'de-tutorial-body');
            local.markupKey = contentKey;
        }
        card.classList.toggle('de-tutorial-guide--collapsed', local.collapsed);
        // Full-width, ordinary layout row immediately below the current panel head.
        // Always query it afresh: GameUI may just have replaced the whole panel.
        const panel = ui.refs.panelLayer.querySelector('.de-panel');
        const head = panel && panel.querySelector('.de-panel__head');
        if (head) {
            if (card.parentNode !== panel || head.nextElementSibling !== card) {
                panel.insertBefore(card, head.nextSibling);
            }
            card.classList.remove('de-tutorial-guide--floating');
            card.style.top = '';
            card.style.maxHeight = '';
        } else {
            if (card.parentNode !== ui.el) {
                ui.el.appendChild(card);
                local.layoutDirty = true;
            }
            if (!card.classList.contains('de-tutorial-guide--floating')) local.layoutDirty = true;
            card.classList.add('de-tutorial-guide--floating');
            positionFloating();
        }
        if (local.reviewing) clearHighlights();
        else refreshHighlights(world, tutorial, step);
        const stepKey = `${local.reviewing ? 'review' : 'active'}:${step}`;
        if (local.stepKey !== stepKey) {
            local.stepKey = stepKey;
            // Never scroll merely because another item was selected or re-rendered.
            // 面板重建会在下一帧恢复滚动位置；把教学定位也放到下一帧，避免被恢复覆盖。
            const seq = (local.scrollSeq = local.scrollSeq + 1);
            const move = () => {
                if (disposed || seq !== local.scrollSeq) return;
                scrollToTarget();
            };
            if (typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(move);
            else move();
        }
    }

    function scheduleRender() {
        if (disposed || queued) return;
        queued = true;
        Promise.resolve().then(() => {
            queued = false;
            if (!disposed) render();
        });
    }

    function openFurnace() {
        ui.local.campTab = 'cube';
        events.emit('game:openPanel', { panel: 'camp' });
    }

    function openStack() {
        ui.local.campTab = 'stash';
        ui.local.stashTab = 'stack';
        events.emit('game:openPanel', { panel: 'camp' });
    }

    function locate() {
        const world = store.get();
        const tutorial = tutorialOf(world);
        if (!tutorial || !tutorial.active || local.reviewing) return;
        local.notice = '';
        if (INVENTORY_STEPS.has(tutorial.step) && world.ui.openPanel !== 'inventory') {
            events.emit('game:openPanel', { panel: 'inventory' });
        } else if (tutorial.step === 'furnace' || tutorial.step === 'cube') {
            if (reservedGemCount(world, tutorial) === 3) openFurnace();
            else openStack();
        }
        render();
        if (!scrollToTarget()) {
            local.notice = '请按当前任务操作；若目标尚未显示，可先打开对应面板或点选高亮物品。';
            render();
        }
    }

    function onCardClick(event) {
        const target = event.target.closest('[data-tutorial-action]');
        if (!target || !card.contains(target)) return;
        event.preventDefault();
        event.stopPropagation();
        const action = target.dataset.tutorialAction;
        const world = store.get();
        const tutorial = tutorialOf(world);
        local.notice = '';
        if (action === 'toggle') local.collapsed = !local.collapsed;
        else if (local.reviewing) {
            // Static review never emits begin/next/skip, and cannot grant rewards.
            if (action === 'previous') local.reviewIndex = Math.max(0, local.reviewIndex - 1);
            else if (action === 'next') {
                if (local.reviewIndex < STEPS.length - 1) local.reviewIndex++;
                else local.reviewing = false;
            } else if (action === 'skip') local.reviewing = false;
        } else if (tutorial && tutorial.active && !isComplete(tutorial)) {
            if (action === 'next' && NEXT_STEPS.has(tutorial.step)) events.emit('tutorial:next');
            else if (action === 'skip') events.emit('tutorial:skip');
            else if (action === 'inventory') events.emit('game:openPanel', { panel: 'inventory' });
            else if (action === 'furnace') openFurnace();
            else if (action === 'stack') openStack();
            else if (action === 'camp') events.emit('game:guideNext', { action: 'camp' });
            else if (action === 'locate') locate();
        }
        render();
    }

    function openReview() {
        const world = store.get();
        if (!canShow(world)) return;
        const tutorial = tutorialOf(world);
        local.collapsed = false;
        local.notice = '';
        if (isComplete(tutorial)) {
            local.reviewing = !local.reviewing;
            local.reviewIndex = 0;
        } else if (!tutorial || !tutorial.active) {
            // Legacy null saves opt in only through this explicit user action.
            events.emit('tutorial:begin');
        }
        render();
    }

    function onLauncherClick(event) {
        event.preventDefault();
        event.stopPropagation();
        openReview();
    }

    function onHostClick(event) {
        // GameUI's handler is on ui.el, below host in the bubble path. Its selection
        // and detail replacement have already happened before inspection is emitted.
        const target = event.target.closest('[data-action]');
        if (target && (target.dataset.action === 'selectItem' || target.dataset.action === 'selectEquip')) {
            const world = store.get();
            const tutorial = tutorialOf(world);
            if (!local.reviewing && canShow(world) && tutorial && tutorial.active && !isComplete(tutorial)
                && world.ui.openPanel === 'inventory') {
                const equipment = world.profile.equipment || {};
                const item = target.dataset.action === 'selectEquip' ? equipment[target.dataset.slot] : null;
                const itemId = target.dataset.action === 'selectEquip' ? item && item.id : target.dataset.itemId;
                if (itemId) events.emit('tutorial:inspect', { itemId });
            }
        }
        // socketMenu/campTab/selection do not notify store; repair their local render.
        scheduleRender();
    }

    function onResize() {
        local.layoutDirty = true;
        scheduleRender();
    }

    card.addEventListener('click', onCardClick);
    launcher.addEventListener('click', onLauncherClick);
    host.addEventListener('click', onHostClick);
    win.addEventListener('resize', onResize);
    win.addEventListener('orientationchange', onResize);
    const unsubscribeReview = events.on('tutorial:openReview', openReview);
    const unsubscribeStore = store.subscribe(render);
    const unsubscribeState = state.subscribe(() => {
        local.layoutDirty = true;
        render();
    });
    // Also cover panel replacements made outside a click or store notification.
    // Child-list only; highlighting classes cannot trigger an observation loop.
    const observer = win.MutationObserver ? new win.MutationObserver(scheduleRender) : null;
    if (observer) observer.observe(ui.refs.panelLayer, { childList: true, subtree: true });
    render();

    return function dispose() {
        if (disposed) return;
        disposed = true;
        unsubscribeReview();
        unsubscribeStore();
        unsubscribeState();
        if (observer) observer.disconnect();
        host.removeEventListener('click', onHostClick);
        card.removeEventListener('click', onCardClick);
        launcher.removeEventListener('click', onLauncherClick);
        win.removeEventListener('resize', onResize);
        win.removeEventListener('orientationchange', onResize);
        clearHighlights();
        if (ui.el) {
            for (const node of ui.el.querySelectorAll('[data-tutorial-item]')) node.removeAttribute('data-tutorial-item');
        }
        [card, launcher, style].forEach((node) => {
            if (node.parentNode) node.parentNode.removeChild(node);
        });
    };
}
