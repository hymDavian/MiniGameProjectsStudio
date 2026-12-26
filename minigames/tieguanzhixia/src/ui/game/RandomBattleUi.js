// 随机对战界面：大厅选营寨数量与结算面板。
// 战场 HUD（顶部资源与目标、底部图标坞、指挥与部队抽屉）与战役共用同一套，由战役界面渲染。
import { UiComponent } from '../componentBase.js';
import { RANDOM_BATTLE } from '../../config/randomBattle.js';
import { listMapArchetypes, listBiomes, listPaceOptions, listResourceStartOptions, MAP_ARCHETYPES } from '../../config/randomBattleMapPool.js';
import {
    randomResultDetailLine, listVictoryLobbyOptions, resolveLobbyVictoryRule,
    victoryRuleSummaryLine, victoryRuleDisplayName, recommendedVictoryLabel, LOBBY_VICTORY_MAP_DEFAULT,
} from '../../systems/randomBattleVictory.js';
import { listAiPersonalities, AI_PERSONALITIES } from '../../systems/randomBattleAiPersonality.js';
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
        this.mapArchetype = 'standard';
        this.biome = 'grassland';
        this.enemyPersonality = 'random';
        this.pace = 'medium';
        this.resourceStart = 'standard';
        this.victoryRule = LOBBY_VICTORY_MAP_DEFAULT;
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
                    <p class="rb-hall-faction cc-chip is-active" id="random-hall-faction" data-ui-id="random.faction">出战阵营：—</p>
                    <div class="rb-hall-grid">
                        <div class="rb-hall-groups">
                            <div class="rb-group-card">
                                <span class="rb-group-label">敌方营寨</span>
                                <div class="rb-chip-wrap" id="random-enemy-chips"></div>
                            </div>
                            <div class="rb-group-card">
                                <span class="rb-group-label">盟友营寨</span>
                                <div class="rb-chip-wrap" id="random-ally-chips"></div>
                            </div>
                            <div class="rb-group-card">
                                <span class="rb-group-label">地图类型</span>
                                <div class="rb-chip-wrap" id="random-map-chips"></div>
                            </div>
                            <div class="rb-group-card">
                                <span class="rb-group-label">地貌主题</span>
                                <div class="rb-chip-wrap" id="random-biome-chips"></div>
                            </div>
                            <div class="rb-group-card">
                                <span class="rb-group-label">节奏档</span>
                                <div class="rb-chip-wrap" id="random-pace-chips"></div>
                            </div>
                            <div class="rb-group-card">
                                <span class="rb-group-label">资源档</span>
                                <div class="rb-chip-wrap" id="random-resource-chips"></div>
                            </div>
                            <div class="rb-group-card">
                                <span class="rb-group-label">胜负条件</span>
                                <div class="rb-chip-wrap" id="random-victory-chips"></div>
                            </div>
                            <div class="rb-group-card">
                                <span class="rb-group-label">敌方性格</span>
                                <div class="rb-chip-wrap" id="random-ai-chips"></div>
                            </div>
                        </div>
                        <aside class="rb-hall-summary" aria-label="本局组合">
                            <div class="rb-summary-card">
                                <b class="rb-summary-title">本局组合</b>
                                <div class="rb-summary-line"><span>敌方 / 盟友</span><b id="random-sum-camps">—</b></div>
                                <div class="rb-summary-line"><span>地图</span><b id="random-sum-map">—</b></div>
                                <div class="rb-summary-line"><span>节奏 / 资源</span><b id="random-sum-pace">—</b></div>
                                <div class="rb-summary-line"><span>胜负</span><b id="random-sum-victory">—</b></div>
                                <div class="rb-summary-line"><span>敌方性格</span><b id="random-sum-ai">—</b></div>
                            </div>
                            <p class="cc-hint rb-summary-hint">王城被攻破即失败；开局后从底部坞台调守备、招兵与修箭塔。</p>
                            <p class="cc-note rb-summary-note" id="random-hall-note"></p>
                        </aside>
                    </div>
                </div>
                <footer class="cc-hall-foot">
                    <button class="cc-primary" id="random-begin" data-ui-id="random.begin">开始随机对战</button>
                    <span class="cc-note cc-note-alt">敌方 1—3 个营寨（主寨＋前哨＋箭塔）· 盟友 0—2 个营寨自行出兵</span>
                </footer>
            </section>
            <section class="cc-result" id="random-result" data-ui-id="random.result" hidden>
                <button class="cc-result-skip" id="random-result-skip" type="button">跳过</button>
                <span class="cc-result-crest" aria-hidden="true">♛</span>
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
            mapChips: q('random-map-chips'), biomeChips: q('random-biome-chips'), paceChips: q('random-pace-chips'), resourceChips: q('random-resource-chips'),
            victoryChips: q('random-victory-chips'), aiChips: q('random-ai-chips'),
            note: q('random-hall-note'), faction: q('random-hall-faction'),
            sumCamps: q('random-sum-camps'), sumMap: q('random-sum-map'), sumPace: q('random-sum-pace'),
            sumVictory: q('random-sum-victory'), sumAi: q('random-sum-ai'),
            result: q('random-result'),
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
        const fillOptionChips = (box, datasetKey, items, formatter) => {
            items.forEach(item => {
                const button = document.createElement('button');
                button.className = 'cc-chip';
                button.dataset[datasetKey] = item.id;
                button.type = 'button';
                button.textContent = formatter ? formatter(item) : item.name;
                box.appendChild(button);
            });
        };
        fillOptionChips(this.els.mapChips, 'mapArchetype', listMapArchetypes());
        fillOptionChips(this.els.biomeChips, 'biome', listBiomes().concat([{ id: 'random', name: '随机' }]));
        fillOptionChips(this.els.paceChips, 'pace', listPaceOptions());
        fillOptionChips(this.els.resourceChips, 'resourceStart', listResourceStartOptions());
        fillOptionChips(this.els.victoryChips, 'victoryRule', listVictoryLobbyOptions());
        fillOptionChips(this.els.aiChips, 'enemyPersonality', [{ id: 'random', name: '随机' }].concat(listAiPersonalities()));
        const onClick = event => {
            const button = event.target.closest('button');
            if (!button || !this.el.contains(button)) return;
            if (button.dataset.enemies) { this.enemies = Number(button.dataset.enemies); this.render(); return; }
            if (button.dataset.allies) { this.allies = Number(button.dataset.allies); this.render(); return; }
            if (button.dataset.mapArchetype) { this.mapArchetype = button.dataset.mapArchetype; this.render(); return; }
            if (button.dataset.biome) { this.biome = button.dataset.biome; this.render(); return; }
            if (button.dataset.pace) { this.pace = button.dataset.pace; this.render(); return; }
            if (button.dataset.resourceStart) { this.resourceStart = button.dataset.resourceStart; this.render(); return; }
            if (button.dataset.victoryRule) { this.victoryRule = button.dataset.victoryRule; this.render(); return; }
            if (button.dataset.enemyPersonality) { this.enemyPersonality = button.dataset.enemyPersonality; this.render(); return; }
            if (button.id === 'random-begin') {
                this.hallOpen = false;
                this.app.events.emit('random:start', {
                    enemies: this.enemies,
                    allies: this.allies,
                    mapArchetype: this.mapArchetype,
                    biome: this.biome,
                    pace: this.pace,
                    resourceStart: this.resourceStart,
                    victoryRule: this.victoryRule,
                    enemyPersonality: this.enemyPersonality,
                });
                this.render();
                return;
            }
            if (button.id === 'random-hall-close') { this.hallOpen = false; this.render(); return; }
            if (button.id === 'random-result-skip') { this.skipResultRitual(); return; }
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
        this._resultRevealKey = '';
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
        Array.prototype.forEach.call(this.els.mapChips.children, chip => chip.classList.toggle('is-active', chip.dataset.mapArchetype === this.mapArchetype));
        Array.prototype.forEach.call(this.els.biomeChips.children, chip => chip.classList.toggle('is-active', chip.dataset.biome === this.biome));
        Array.prototype.forEach.call(this.els.paceChips.children, chip => chip.classList.toggle('is-active', chip.dataset.pace === this.pace));
        Array.prototype.forEach.call(this.els.resourceChips.children, chip => chip.classList.toggle('is-active', chip.dataset.resourceStart === this.resourceStart));
        Array.prototype.forEach.call(this.els.victoryChips.children, chip => {
            chip.classList.toggle('is-active', chip.dataset.victoryRule === this.victoryRule);
            if (chip.dataset.victoryRule === LOBBY_VICTORY_MAP_DEFAULT) {
                const archForRec = MAP_ARCHETYPES[this.mapArchetype] || MAP_ARCHETYPES.standard;
                const recLabel = '随地图推荐（' + recommendedVictoryLabel(archForRec) + '）';
                if (chip.textContent !== recLabel) chip.textContent = recLabel;
            }
        });
        Array.prototype.forEach.call(this.els.aiChips.children, chip => chip.classList.toggle('is-active', chip.dataset.enemyPersonality === this.enemyPersonality));
        const arch = MAP_ARCHETYPES[this.mapArchetype] || MAP_ARCHETYPES.standard;
        const paceName = (listPaceOptions().find(item => item.id === this.pace) || { name: '标准' }).name;
        const resName = (listResourceStartOptions().find(item => item.id === this.resourceStart) || { name: '标准' }).name;
        const aiName = this.enemyPersonality === 'random' ? '随机' : ((AI_PERSONALITIES[this.enemyPersonality] || {}).name || this.enemyPersonality);
        const effectiveVictory = resolveLobbyVictoryRule(arch, this.victoryRule);
        const biomeName = this.biome === 'random' ? '随机' : ((listBiomes().find(item => item.id === this.biome) || {}).name || this.biome);
        putText(this.els.sumCamps, this.enemies + ' / ' + this.allies + ' 营');
        putText(this.els.sumMap, arch.name + ' · ' + biomeName);
        putText(this.els.sumPace, paceName + ' · ' + resName);
        putText(this.els.sumVictory,
            this.victoryRule === LOBBY_VICTORY_MAP_DEFAULT
                ? '随地图 → ' + victoryRuleDisplayName(effectiveVictory)
                : victoryRuleDisplayName(this.victoryRule));
        putText(this.els.sumAi, aiName);
        putText(this.els.note,
            victoryRuleSummaryLine(effectiveVictory) + (arch.hint ? ' · ' + arch.hint : ''));
        // 出战阵营随主菜单选择刷新，不在随机对战大厅另写一套选择；AI 盟友/对手配置沿用战场规则。
        const current = factionDef(this.app.progress || this.app.factionId);
        putText(this.els.faction, '出战阵营：' + (current ? (current.name || current.title || current.id) : '—'));
        if (!resultOpen) {
            this._resultRevealKey = '';
            if (this.els.result) this.els.result.classList.remove('is-reveal', 'is-ritual-skip', 'is-win', 'is-loss');
            return;
        }
        const report = world.report;
        const revealKey = String(report.seed || '') + ':' + report.result + ':' + report.seconds;
        if (this._resultRevealKey !== revealKey) {
            this._resultRevealKey = revealKey;
            this.els.result.classList.remove('is-reveal', 'is-ritual-skip');
            void this.els.result.offsetWidth;
            this.els.result.classList.add('is-reveal');
        }
        this.els.result.classList.toggle('is-win', report.result === 'victory');
        this.els.result.classList.toggle('is-loss', report.result !== 'victory');
        putText(this.els.resultTitle, report.result === 'victory' ? '随机对战 · 胜利' : '随机对战 · 失败');
        putText(this.els.resultDetail,
            randomResultDetailLine(world, report)
            + ' 用时 ' + report.seconds + ' 秒 · 击败敌兵 ' + report.kills
            + ' · 摧毁建筑 ' + report.buildings + '/' + report.enemyTotal
            + ' · 招募 ' + (report.recruited || 0) + ' · 箭塔 ' + (report.built || 0)
            + ' · 王城 ' + report.keepRate + '%'
            + ' · 敌方 ' + report.enemies + ' 营 / 盟友 ' + report.allies + ' 营'
            + (report.mapArchetype ? ' · ' + report.mapArchetype + ' / ' + (report.biome || '') : '')
            + (report.enemyPersonalities ? ' · ' + report.enemyPersonalities : '')
            + ' · 种子 ' + report.seed
            + (report.weeklyChallenge && report.result === 'victory'
                ? ' · 周常 +' + (report.weeklyScore || 0) + ' 分（本周最高 ' + (report.weeklyBest || 0) + '）'
                : report.weeklyChallenge ? ' · 周常未得分' : ''));
    }
    skipResultRitual() {
        if (this.els && this.els.result) this.els.result.classList.add('is-ritual-skip');
    }
}
