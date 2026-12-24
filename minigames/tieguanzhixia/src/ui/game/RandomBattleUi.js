// 随机对战界面：大厅选营寨数量与结算面板。
// 战场 HUD（顶部资源与目标、底部图标坞、指挥与部队抽屉）与战役共用同一套，由战役界面渲染。
import { UiComponent } from '../componentBase.js';
import { RANDOM_BATTLE } from '../../config/randomBattle.js';
import { publicAsset } from '../publicAsset.js';
import { factionDef } from './factionData.js';

const putText = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };

export class RandomBattleUi extends UiComponent {
    constructor(app) {
        super('iron-crown.random-battle-ui', {});
        this.app = app;
        this.hallOpen = false;
        this.enemies = RANDOM_BATTLE.enemyRange.default;
        this.allies = RANDOM_BATTLE.allyRange.default;
    }
    createElement() {
        const element = document.createElement('div');
        element.className = 'rb-layer';
        element.innerHTML = `
            <section class="cc-hall" id="random-hall" data-ui-id="random.hall" hidden>
                <header class="cc-hall-top">
                    <span class="cc-crest" aria-hidden="true">&#9822;</span>
                    <b class="cc-hall-name">随机对战</b>
                    <p class="cc-hall-summary" id="random-hall-summary">每次开局都会重新生成地形与营寨</p>
                    <button class="cc-close" id="random-hall-close" type="button" aria-label="返回主菜单">\u2715</button>
                </header>
                <div class="rb-hall-body">
                    <p class="cc-line" id="random-hall-faction" data-ui-id="random.faction">出战阵营：—</p>
                    <p class="cc-hint">带部队推掉敌方全部建筑就赢；王城被攻破就输。开局后从底部图标坞下达军令、调守备、招兵与修箭塔。</p>
                    <div class="cc-mix-row">
                        <span class="cc-mix-name">敌方营寨</span>
                        <span class="cc-mix-levels" id="random-enemy-chips"></span>
                    </div>
                    <div class="cc-mix-row">
                        <span class="cc-mix-name">盟友营寨</span>
                        <span class="cc-mix-levels" id="random-ally-chips"></span>
                    </div>
                    <p class="cc-note" id="random-hall-note"></p>
                </div>
                <footer class="cc-hall-foot">
                    <button class="cc-primary" id="random-begin" data-ui-id="random.begin">开始随机对战</button>
                    <span class="cc-note cc-note-alt">敌方 1—3 个营寨（主寨＋前哨＋箭塔）· 盟友 0—2 个营寨自行出兵</span>
                </footer>
            </section>
            <section class="cc-result" id="random-result" data-ui-id="random.result" hidden>
                <h2 id="random-result-title">随机对战结束</h2>
                <p class="cc-result-cause" id="random-result-detail"></p>
                <div class="cc-result-actions">
                    <button class="cc-primary" id="random-again" data-ui-id="random.again">再来一局（换新地形）</button>
                    <button class="cc-ghost" id="random-return" data-ui-id="random.return">返回主菜单</button>
                </div>
            </section>`;
        return element;
    }
    mount(parent) {
        super.mount(parent);
        const hallEl = this.el.querySelector('#random-hall');
        if (hallEl) hallEl.style.backgroundImage = 'url("' + publicAsset('images/bg/generated_20261220_113716_45ef49.webp') + '")';
        const q = id => this.el.querySelector('#' + id);
        this.els = {
            hall: q('random-hall'), enemyChips: q('random-enemy-chips'), allyChips: q('random-ally-chips'),
            note: q('random-hall-note'), faction: q('random-hall-faction'), result: q('random-result'),
            resultTitle: q('random-result-title'), resultDetail: q('random-result-detail'),
        };
        const addChip = (box, attribute, from, to) => {
            for (let n = from; n <= to; n++) {
                const button = document.createElement('button');
                button.className = 'cc-chip';
                button.id = 'random-' + attribute + '-' + n;
                button.dataset[attribute] = String(n);
                button.textContent = n + ' 个';
                box.appendChild(button);
            }
        };
        addChip(this.els.enemyChips, 'enemies', RANDOM_BATTLE.enemyRange.min, RANDOM_BATTLE.enemyRange.max);
        addChip(this.els.allyChips, 'allies', RANDOM_BATTLE.allyRange.min, RANDOM_BATTLE.allyRange.max);
        const onClick = event => {
            const button = event.target.closest('button');
            if (!button || !this.el.contains(button)) return;
            if (button.dataset.enemies) { this.enemies = Number(button.dataset.enemies); this.render(); return; }
            if (button.dataset.allies) { this.allies = Number(button.dataset.allies); this.render(); return; }
            if (button.id === 'random-begin') {
                this.hallOpen = false;
                this.app.events.emit('random:start', { enemies: this.enemies, allies: this.allies });
                this.render();
                return;
            }
            if (button.id === 'random-hall-close') { this.hallOpen = false; this.render(); return; }
            if (button.id === 'random-again') { this.app.events.emit('random:restart'); return; }
            if (button.id === 'random-return') { this.app.events.emit('random:menu'); return; }
        };
        this.el.addEventListener('click', onClick);
        this.disposers.push(() => this.el.removeEventListener('click', onClick));
        this.disposers.push(this.app.events.on('random:open-hall', () => { this.hallOpen = true; this.els.result.hidden = true; this.render(); }));
        // 切族/云存档恢复后刷新大厅的“出战阵营”读数（大厅本身不重选阵营，沿用主菜单选择）。
        this.disposers.push(this.app.events.on('faction:changed', () => this.render()));
        this.disposers.push(this.app.store.subscribe(() => this.render()));
        this.disposers.push(this.app.state.subscribe(() => this.render()));
        return this;
    }
    render() {
        if (!this.el || !this.els) return;
        const world = this.app.store.get();
        const state = this.app.state.state;
        const random = world.mode === 'random';
        const inBattle = random && (state === 'playing' || state === 'paused');
        const resultOpen = Boolean(inBattle && world.outcome && world.report);
        this.els.hall.hidden = !(this.hallOpen && state === 'menu' && !inBattle);
        this.els.result.hidden = !resultOpen;
        const root = document.documentElement;
        root.classList.toggle('rb-mode', random);
        root.classList.toggle('rb-hall-open', this.hallOpen && state === 'menu');
        root.classList.toggle('rb-result-open', resultOpen);
        Array.prototype.forEach.call(this.els.enemyChips.children, chip => chip.classList.toggle('is-active', Number(chip.dataset.enemies) === this.enemies));
        Array.prototype.forEach.call(this.els.allyChips.children, chip => chip.classList.toggle('is-active', Number(chip.dataset.allies) === this.allies));
        putText(this.els.note, '敌方 ' + this.enemies + ' 个营寨（主寨＋前哨＋箭塔）· 盟友 ' + this.allies + ' 个营寨会自行出兵助战。');
        // 出战阵营随主菜单选择刷新，不在随机对战大厅另写一套选择；AI 盟友/对手配置沿用战场规则。
        const current = factionDef(this.app.progress || this.app.factionId);
        putText(this.els.faction, '出战阵营：' + (current ? (current.name || current.title || current.id) : '—'));
        if (!resultOpen) return;
        const report = world.report;
        putText(this.els.resultTitle, report.result === 'victory' ? '随机对战 · 胜利' : '随机对战 · 失败');
        putText(this.els.resultDetail,
            (report.result === 'victory' ? '敌方建筑全部被摧毁。' : '我方王城被攻破。')
            + ' 用时 ' + report.seconds + ' 秒 · 击败敌兵 ' + report.kills
            + ' · 摧毁建筑 ' + report.buildings + '/' + report.enemyTotal
            + ' · 招募 ' + (report.recruited || 0) + ' · 箭塔 ' + (report.built || 0)
            + ' · 王城 ' + report.keepRate + '%'
            + ' · 敌方 ' + report.enemies + ' 营 / 盟友 ' + report.allies + ' 营 · 地形种子 ' + report.seed);
    }
}
