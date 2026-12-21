// @ts-check
import { GameApp } from '../core/gameApp.js';
import { EmberRenderer } from '../adapters/emberRenderer.js';
import { EmberUI } from '../ui/emberUI.js';
import { ProfileRepository } from '../adapters/profileRepository.js';
import { BUILDINGS, TECHNOLOGIES, HEROES, MODULES, deriveHome, deriveHero, deriveCodex, homeCommand, getHomeQuote, dailyGoalView } from '../systems/home/index.js';
import { createRun, commandRun, stepRun, estimateStability, quoteSettlement, beginAutoWave, restoreDefense } from '../systems/run/index.js';
import { planWave, waveCount } from '../systems/wave/index.js';
import { validateBuildPoint } from '../systems/defense/state.js';
import { worldToCell, cellToWorld, placementCheck } from '../systems/fortify/index.js';
import { nextSpeed, scaledFrameMs, maxStepsForSpeed } from './speed.js';
import { CHEST_FX_MS, CHEST_ASSET_IDS, chestLoot, hashSeed } from '../adapters/chestPerformance.js';

const isFortifyKind = kind => typeof kind === 'string' && kind.startsWith('fortify:');
const fortifyCommand = kind => kind === 'fortify:wall' ? 'buildWall' : 'buildTrap';
const fortifyPayload = (kind, gx, gy) => kind === 'fortify:wall'
    ? { gx, gy }
    : { kind: kind.slice('fortify:'.length), gx, gy };
import { packCargo } from '../systems/cargo/index.js';
import { createExpedition, chooseNode, stepRoom, roomCommand, beginReturn, completeWave } from '../systems/expedition/index.js';
import { PlatformServices } from './platformServices.js';
import { RewardCoordinator } from './rewardCoordinator.js';
import { marketOffers, exchangeCredential } from './sanctuaryMarket.js';
import { departureProfile, settlementProfile, resolveOverflow } from './profileTransactions.js';
import { buildCodexCatalog } from '../systems/codex/index.js';
import { observeRunDiscoveries, observeRoomDiscovery, observeHomeDiscovery, observeSettlementDiscoveries } from './codexDiscovery.js';
import { trackStage, trackLevelStart, trackLevelComplete, trackLevelFail, markContentReady } from '../runtime/apm.js';
import { SoundFx } from '../utils/soundFx.js';
import { BgmPlayer } from '../utils/bgmPlayer.js';

const copy = value => JSON.parse(JSON.stringify(value));
const STEP_MS = 1000 / 60;

/** Application use cases; renderer/UI never modify the domain. */
export class EmberController {
  constructor({ host, assets, catalog, getLayout }) {
    this.host = host; this.assets = assets; this.catalog = catalog; this.getLayout = getLayout;
    buildCodexCatalog(catalog);
    this.repository = new ProfileRepository();
    const loaded = this.repository.load();
    if (!loaded.ok || !loaded.profile) throw new Error(loaded.message || '无法读取营地长期纪事，请重试。');
    this.profile = loaded.profile;
    this.saveBlocked = !loaded.ok;
    this.pauses = new Set(); this.accumulator = 0; this.uiElapsed = 0; this.sequence = 0;
    this.ready = false; this.initialized = false; this.firstFrame = false; this.queue = [];
    this.view = { screen: 'menu', profile: this.profile, stats: deriveHome(this.profile), catalog,
      buildings: BUILDINGS, technologies: TECHNOLOGIES, heroes: HEROES, moduleDefinitions: MODULES,
      tab: 'hub', selectedPoint: 'ruins', selectedHero: this.profile.selectedHero,
      selectedTower: 'arrow', selectedSlot: null, selectedCollector: null, selectedWorldAnchor: null,
      battleStatus: null, loadout: [], run: null, expedition: null, result: null, speed: 1,
      paused: false, portrait: false, busy: false, message: loaded.message || '', error: '', trustedTime: 0, homeQuotes: {},
      service: {}, assetReady: true, ready: false, settings: { sound: true, music: false } };
    this.renderer = new EmberRenderer({ assets, onFrame: () => this.frameReady(), onPointer: hit => this.pointer(hit) });
    const renderWorld = this.renderer.render.bind(this.renderer);
    this.renderer.render = (world,ms) => {
      renderWorld(world,ms);
      if (world.screen==='menu') {
        this.uiElapsed += ms;
        if (this.uiElapsed>=250) { this.uiElapsed=0; this.renderUi(); }
      }
    };
    this.app = new GameApp({ host, initialWorld: this.view, renderer: this.renderer });
    this.ui = new EmberUI({ host, assets, command: (type, payload) => this.command(type, payload),
      refreshLayout: () => this.renderUi(), onFeedback: info => this.playUiFeedback(info) });
    this.platform = new PlatformServices({ onChange: () => this.refresh(), onPause: value => this.pause('platform', value) });
    this.sound = new SoundFx();
    this.bgm = new BgmPlayer();
    this.sound.setEnabled(this.view.settings.sound !== false);
    this.bgm.setEnabled(this.view.settings.sound !== false);
    this.prevKills = 0; this.prevCoreHp = null; this.prevTowerCount = 0;
    this.harvestEventCursor = 0; this.visualFxCursor = 0; this.visualFxRunId = null;
    this.rewardCoordinator = new RewardCoordinator(this);
    this.driver = { id: 'ember-run-driver', init: () => {}, update: ms => this.update(ms), teardown: () => {} };
    this.app.addSystem(this.driver);
    this.onVisibility = () => { this.pause('background', document.hidden); this.accumulator = 0; };
    this.onResize = () => this.pause('portrait', window.innerHeight > window.innerWidth);
  }

  async start() {
    this.renderUi();
    await this.app.start();
    this.sound.preload(); // 预热常用采样；失败时静默回退合成音
    this.app.state.setState('menu');
    this.initialized = true;
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    this.onResize(); if (this.firstFrame) this.frameReady();
    // Optional services do not block the local playable startup.
    this.platform.start().then(() => this.refresh()).catch(() => this.message('圣所传讯暂未连通，普通远行不受影响。'));
    return this;
  }
  frameReady() {
    this.firstFrame = true;
    if (!this.initialized || this.ready) return;
    this.ready = true; this.view.ready = true;
    try { markContentReady(); } catch (error) { console.warn('[游戏] 就绪统计未发送'); }
    this.emit('app.ready'); this.renderUi();
  }
  emit(name, data = {}) {
    this.app.events.emit(name, data);
    window.dispatchEvent(new CustomEvent('ember:' + name, { detail: data }));
  }
  message(text, error = false) {
    this.view.message = error ? '' : text; this.view.error = error ? text : ''; this.renderUi();
  }
  refresh() { if (!this.destroyed) this.renderUi(); }
  pause(reason, value) {
    if (value) this.pauses.add(reason); else this.pauses.delete(reason);
    this.accumulator = 0; this.queue.length = 0;
    this.view.portrait = this.pauses.has('portrait'); this.view.paused = this.pauses.size > 0;
    this.renderUi();
  }
  renderUi() {
    this.view.profile = this.profile;
    this.view.codex = deriveCodex(this.profile,this.catalog);
    this.view.loadoutUsed = this.view.loadout.reduce((sum,id)=>sum+(MODULES.find(def=>def.id===this.profile.modules.find(item=>item.id===id)?.kind)?.slots || 0),0);
    this.view.stats = deriveHome(this.profile);
    this.view.service = this.platform ? this.platform.snapshot() : {};
    if (this.view.service.assetsAvailable) this.view.stats.capacity+=this.view.service.paid.capacityBonus || 0;
    const trusted = this.view.service.trusted;
    this.clockNow = trusted && trusted.available ? Math.floor(trusted.now) : 0;
    this.view.trustedTime = this.clockNow;
    this.view.paid=this.view.service.assetsAvailable ? this.view.service.paid : {capacityBonus:0,insuranceCards:0,monthlyUntil:null};
    this.view.market=marketOffers(this.profile,this.catalog,trusted?.day);
    this.view.catalog={...this.catalog,enemies:this.catalog.balance.enemies};
    this.view.service.smeltReady=this.view.screen==='menu' && this.profile.progress.relicUnlocks.length===0 && !!trusted?.available;
    this.view.service.dailyReady = !!trusted?.available && this.profile.progress.unlockedPoints.includes('rift');
    this.view.daily = {used:trusted?.day===this.profile.daily.day && this.profile.daily.rift>0};
    this.view.homeQuotes = {};
    this.view.dailyGoals = dailyGoalView(this.profile, trusted?.day);
    for (const g of this.view.dailyGoals) this.view.homeQuotes['claimGoal:'+g.id] = getHomeQuote(this.profile,{type:'claimGoal',id:g.id},this.clockNow,trusted?.day);
    this.view.todayAffixes = this.catalog.affixes.filter(def=>!def.penalty).slice(0,3);
    for (const definition of BUILDINGS) this.view.homeQuotes['building:' + definition.id] = getHomeQuote(this.profile, { type:'building', id:definition.id }, this.clockNow || 0);
    for (const definition of TECHNOLOGIES) this.view.homeQuotes['research:' + definition.id] = getHomeQuote(this.profile, { type:'research', id:definition.id }, this.clockNow || 0);
    for (const kind of ['frost_ring','skycannon','pillar']) this.view.homeQuotes['craft:' + kind] = getHomeQuote(this.profile, {type:'craft', id:kind}, this.clockNow || 0);
    for (const definition of HEROES) for (const type of ['train','heal','recruit']) this.view.homeQuotes[type + ':' + definition.id] = getHomeQuote(this.profile, {type, id:definition.id}, this.clockNow || 0);
    this.view.homeQuotes.idle = getHomeQuote(this.profile,{type:'idle'},this.clockNow);
    this.view.homeQuotes['idle:idle']=this.view.homeQuotes.idle;
    for (const id of ['ember_crown','long_clock','citadel_core','phoenix_ember']) this.view.homeQuotes['donate:'+id]=getHomeQuote(this.profile,{type:'donate',id},this.clockNow);
    for (const point of ['forest','library','rift','crypt']) this.view.homeQuotes['unlock:'+point] = getHomeQuote(this.profile,{type:'unlock',id:point},this.clockNow);
    for (const from of ['metal','wood','herb','crystal']) for (const to of ['metal','wood','herb','crystal']) if(from!==to) for(const amount of [4,20,100]) {
      this.view.homeQuotes['exchange:'+from+':'+to+':'+amount]=getHomeQuote(this.profile,{type:'exchange',from,to,amount},this.clockNow);
    }
    this.view.heroStats=HEROES.filter(hero=>this.profile.heroes[hero.id]).reduce((stats,hero)=>{stats[hero.id]=deriveHero(this.profile,hero.id);return stats;},{});
    for (const hero of HEROES) {
      this.view.homeQuotes['recruit-shards:'+hero.id]=getHomeQuote(this.profile,{type:'recruit',id:hero.id,payment:'shards'},this.clockNow);
      this.view.homeQuotes['recruit:'+hero.id]=this.view.homeQuotes['recruit-shards:'+hero.id];
      this.view.homeQuotes['recruit-materials:'+hero.id] = getHomeQuote(this.profile,{type:'recruit',id:hero.id,payment:'materials'},this.clockNow);
      for (let slot=0;slot<3;slot++) this.view.homeQuotes['equip:'+hero.id+':'+slot] = getHomeQuote(this.profile,{type:'equip',id:hero.id,slot},this.clockNow);
    }
    if (this.view.run) {
      const run = this.view.run;
      this.view.estimate = estimateStability(run, this.catalog);
      this.view.pack = packCargo(run);
      this.view.defenseQuotes = {};
      for (const tower of this.catalog.towers) this.view.defenseQuotes['build:'+tower.id] = {cost:tower.levels[0].cost};
      for (const tower of run.towers) {
        this.view.defenseQuotes['upgrade:'+tower.slotId] = {cost:this.catalog.towers.find(def=>def.id===tower.kind)?.levels[tower.level]?.cost || {}};
        // Read-only preview of sellTower's real ledger formula. Never credit a
        // wallet here, and never substitute catalog manufacture/build prices.
        const rows = (run.costLedger || []).filter(row=>row.id===tower.id || row.towerId===tower.id);
        const rate = this.catalog.balance.sellRate ?? .5;
        const keys = ['metal','wood','crystal'];
        const validMoney = value => value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).every(key=>keys.includes(key) && Number.isSafeInteger(value[key]) && value[key]>=0);
        const valid = Number.isFinite(rate) && rate>=0 && rate<=1 && rows.length>0 && rows.every(row=>validMoney(row.cost) && (row.refunded==null || validMoney(row.refunded)) && keys.every(key=>(row.refunded?.[key] ?? 0)<=(row.cost[key] ?? 0)));
        const refund = valid ? keys.reduce((amount,key)=>{
          amount[key]=rows.reduce((sum,row)=>sum+(row.costType==='module' ? 0 : Math.floor(((row.cost[key] ?? 0)-(row.refunded?.[key] ?? 0))*rate)),0);
          return amount;
        },{}) : null;
        this.view.defenseQuotes['sell:'+tower.slotId] = { refund, module: tower.moduleId!=null, available: valid && tower.hp>0 && !tower.destroyed };
      }
      const aliveEnemies = (run.enemies || []).filter(enemy=>enemy.hp>0 && !enemy.dead).length;
      const pendingEnemies = Math.max(run.wave?.queue?.length || 0, run.wave?.spawnQueue?.length || 0, run.spawnQueue?.length || 0);
      const harvestPaused = run.zonesEnabled
        ? (run.collectors || []).some(c => c.active && c.threatened)
        : (aliveEnemies>0 || pendingEnemies>0 || run.harvestBlocked===true || run.wave?.suppressHarvest===true && !run.wave.completed);
      // 开放战场：敌人从左侧自由涌出趋核，不再有固定路向与闸门支路。
      const incomingDirection = '左侧 → 法核';
      const extractSeconds = run.phase === 'extractDefense' ? Math.ceil(Math.max(0, run.extractDefense?.remainingTicks || 0) / 60) : 0;
      const totalWaves = waveCount(run, this.catalog);
      const hasNextWave = run.phase === 'prepare' || (run.phase === 'defense' && (run.batchWaveIndex || 0) < totalWaves);
      let nextWaveCount = 0;
      let nextWaveSeconds = 0;
      let nextWaveThreat = '';
      if (hasNextWave && run.phase !== 'extractDefense') {
        try {
          const nextPlan = planWave(run, this.catalog);
          nextWaveCount = nextPlan.entries ? nextPlan.entries.length : 0;
          const eliteCount = nextPlan.entries ? nextPlan.entries.filter(e => e.elite).length : 0;
          nextWaveThreat = eliteCount > 0 ? `${nextWaveCount}只(含${eliteCount}精英)` : `${nextWaveCount}只`;
        } catch (e) { nextWaveThreat = ''; }
        nextWaveSeconds = run.phase === 'prepare' ? 0 : Math.ceil(Math.max(0, (run.nextWaveTick || 0) - (run.tick || 0)) / 60);
      }
      const activeCol = run.zonesEnabled
        ? (run.collectors || []).find(c => c && c.active && !c.closed && c.hp > 0)
        : (run.collectors || []).find(c => c && !c.closed && c.hp > 0);
      const activeHarvestPct = activeCol ? Math.round(Math.max(0, Math.min(1, activeCol.progress || 0)) * 100) : null;
      this.view.battleStatus = Object.freeze({ skillCooldownSeconds: Math.ceil(Math.max(0,run.skillCooldown || 0)/60), aliveEnemies, pendingEnemies, harvestPaused, incomingDirection, extractSeconds, hasNextWave, nextWaveCount, nextWaveSeconds, nextWaveThreat, activeHarvestPct });
      const selected = this.view.selectedCollector!=null ? run.collectors.find(item=>item.id===this.view.selectedCollector) : this.view.selectedSlot!=null ? run.slots.find(item=>item.id===this.view.selectedSlot) : this.view.selectedBuildPoint;
      const anchor = selected && this.renderer.worldToClient(selected.x,selected.y);
      this.view.selectedWorldAnchor = anchor && Number.isFinite(anchor.clientX) && Number.isFinite(anchor.clientY)
        ? Object.freeze({ clientX:anchor.clientX, clientY:anchor.clientY, kind:this.view.selectedCollector!=null ? 'collector' : this.view.selectedSlot!=null ? 'slot' : 'buildPoint', id:selected.id ?? 'bp' }) : null;
    } else {
      this.view.pack=null; this.view.estimate=null; this.view.battleStatus=null;
      this.view.selectedWorldAnchor=null;
    }
    this.ui.render(this.view);
    this.updateBgm();
  }
  pointer(hit) {
    this.sound.unlock(); // 首次手势解锁音频上下文，后续短音才不会被自动播放拦截
    if (!hit || this.pauses.size || !this.view.run || this.view.busy) return;
    if (hit.type === 'heroDrop') { this.command('stationHero', { x: hit.x, y: hit.y }); return; }
    if (hit.anchorId != null) { this.command('stationHero', { anchorId: hit.anchorId }); return; }
    if (hit.slotId!=null) { this.command('selectSlot', { slotId: hit.slotId }); return; }
    // 空采集槽位：直接提交放置命令，造价与失败原因由规则层回执。
    if (hit.collectorSlotId!=null) { this.command('placeCollector', { slotId: hit.collectorSlotId }); return; }
    // Inspect this exact collector; a scene tap never closes a harvest.
    if (hit.collectorId!=null) { this.command('selectCollector', { collectorId: hit.collectorId }); return; }
    // 建塔只走底部塔坞拖放：点空地不打开建造气泡、不生成落点。
  }
  async command(type, payload = {}) {
    if (this.destroyed) return;
    // 开箱过场期间冻结玩法命令，只留暂停/设置/倍速这类外壳操作。
    if (this.view.chestFx && !['pause','settings','speed'].includes(type)) return;
    const serial=['home','selectHero','startRun','smeltExchange','ad','purchase','recoverOrder','useInsurance','extract','retrySettlement','overflow'].includes(type);
    if (serial && this.commandInFlight) return;
    if (serial) this.commandInFlight=true;
    try {
      if (type === 'pause') { this.sound.play('ui_back'); this.pause('manual', !this.pauses.has('manual')); return; }
      if (type === 'speed') {
        this.sound.play('speed');
        this.view.speed = nextSpeed(this.view.speed);
        this.accumulator = 0; // 换挡瞬间丢弃半步余量，避免突然多跑一帧
        this.renderUi();
        return;
      }
      if (type === 'settings') {
        Object.assign(this.view.settings, payload);
        if (payload.sound !== undefined) { this.sound.setEnabled(payload.sound !== false); this.bgm.setEnabled(payload.sound !== false); this.sound.play('ui_click'); }
        if (payload.volume !== undefined) { this.sound.setVolume(payload.volume); this.bgm.setVolume(payload.volume); }
        this.renderUi(); return;
      }
      if (type === 'tab') {
        if (!['hub','prepare','home','research','heroes','codex','shop'].includes(payload.tab)) return;
        if (payload.tab==='prepare' && this.view.tab!=='prepare' && this.ui.local.home) this.ui.local.home.departureOpen=false;
        if(this.ui.local.home){this.ui.local.home.departureSheet='';this.ui.local.home.readingText='';}
        this.view.tab = payload.tab; this.renderUi(); return;
      }
      if (type === 'copySeed' || type === 'share') { await this.copySeed(); return; }
      if (type === 'retrySettlement') { await this.settle(); return; }
      if (type === 'overflow') { await this.acceptOverflow(payload); return; }
      if (type === 'backHome') { this.backHome(); return; }
      if (this.view.busy || this.rewardCoordinator.busy || this.saveBlocked) { if (this.saveBlocked) this.message('纪事尚未恢复，暂不能提交消耗操作。', true); return; }
      if (type === 'home') { await this.home(payload); return; }
      if (type === 'useInsurance') { await this.useInsurance(); return; }
      if (type === 'smeltExchange') {
        if (this.view.screen!=='menu') return;
        const time=await this.platform.trustedTime();
        const result=exchangeCredential(this.profile,this.catalog,time.day,payload.id);
        if (!result.ok) {this.message(result.message,true);return;}
        const saved=await this.repository.commit(result.profile,'smelt:'+time.day+':'+payload.id+':'+this.profile.revision);
        if(saved.ok){this.profile=saved.profile;this.message(result.message);}else this.message(saved.message,true);
        return;
      }
      if (type === 'selectHero') { await this.home({ type:'selectHero', id:payload.id }); return; }
      if (type === 'selectPoint') { this.view.selectedPoint = payload.id; if(this.ui.local.home)this.ui.local.home.departureOpen=true; this.ui.local.revision++; this.renderUi(); return; }
      if (type === 'toggleModule') {
        const at = this.view.loadout.indexOf(payload.id);
        if (at < 0) this.view.loadout.push(payload.id); else this.view.loadout.splice(at,1);
        this.renderUi(); return;
      }
      if (type === 'startRun') { this.sound.play('start'); await this.startRun(payload); return; }
      if (type === 'purchase') { await this.purchase(payload.code); return; }
      if (type === 'recoverOrder') { await this.platform.recover(payload.id); this.renderUi(); return; }
      if (type === 'ad') { await this.ad(payload.scene); return; }
      if (!this.view.run || this.pauses.size) return;
      if (type === 'selectTower') { this.view.selectedTower = payload.kind; this.renderUi(); return; }
      if (type === 'selectSlot') {
        if (!this.view.run.slots.some(item=>item.id===payload.slotId)) return;
        this.view.selectedSlot = payload.slotId; this.view.selectedBuildPoint = null; this.view.selectedCollector = null;
        this.ui.openBattlePanel('build'); this.renderUi(); return;
      }
      if (type === 'selectCollector') {
        if (!this.view.run.collectors.some(item=>item.id===payload.collectorId)) return;
        this.view.selectedCollector = payload.collectorId; this.view.selectedSlot = null; this.view.selectedBuildPoint = null;
        this.ui.openBattlePanel('collector'); this.renderUi(); return;
      }
      if (type === 'dragEnd') {
        const preview = this.view.dragPreview;
        this.view.dragPreview = null;
        if (payload.cancelled) { this.renderUi(); return; }
        const hit = this.renderer.hitTest(payload.clientX, payload.clientY);
        if (hit && Number.isFinite(hit.x) && Number.isFinite(hit.y)) {
          if (isFortifyKind(payload.kind)) {
            // 工事走格子校验；格子坐标由渲染器换算后随预览携带。
            const gx = preview?.gx, gy = preview?.gy;
            if (preview?.valid !== false && Number.isInteger(gx) && Number.isInteger(gy)) {
              this.command(fortifyCommand(payload.kind), fortifyPayload(payload.kind, gx, gy));
            } else {
              this.message('该格不可放置工事，或超出战场网格', true);
            }
          } else {
            const check = validateBuildPoint(this.view.run, hit.x, hit.y);
            if (check.ok && preview?.valid !== false) {
              this.command('build', { x: check.x, y: check.y, kind: payload.kind || this.view.selectedTower });
            } else if (!check.ok) {
              this.message(check.message, true);
            } else {
              this.message('该位置不可放置防御塔', true);
            }
          }
        } else {
          this.message('该位置不在可建造范围内', true);
        }
        return;
      }
      if (type === 'dragStart' || type === 'dragMove') {
        const hit = this.renderer.hitTest(payload.clientX, payload.clientY);
        if (hit && Number.isFinite(hit.x) && Number.isFinite(hit.y)) {
          if (isFortifyKind(payload.kind)) {
            const cell = worldToCell(hit.x, hit.y);
            const check = cell && placementCheck(this.view.run, cell.gx, cell.gy);
            const center = cell && cellToWorld(cell.gx, cell.gy);
            this.view.dragPreview = {
              fortify: true, kind: payload.kind,
              gx: cell ? cell.gx : null, gy: cell ? cell.gy : null,
              x: center ? center.x : hit.x, y: center ? center.y : hit.y,
              valid: !!(check && check.ok)
            };
          } else {
            const check = validateBuildPoint(this.view.run, hit.x, hit.y);
            this.view.dragPreview = { x: Math.round(hit.x / 20) * 20, y: Math.round(hit.y / 20) * 20, kind: payload.kind, valid: check.ok };
          }
        } else {
          this.view.dragPreview = { kind: payload.kind, valid: false, fortify: isFortifyKind(payload.kind) };
        }
        this.renderUi();
        return;
      }
      if (type === 'extract') {
        if (this.view.run.phase === 'extractDefense') { this.message('正在撤离防守中，守住法核倒计时结束即可安全撤离。'); return; }
        const allowed = ['prepare', 'defense', 'choice', 'map', 'nodeChoice'].includes(this.view.run.phase);
        if (!allowed) { this.message('请先完成当前状态，再申请撤离。', true); return; }
        this.queue.push({ type: 'extract', epoch: this.view.run.phaseEpoch, seq: ++this.sequence });
        this.drain(); this.ui.openBattlePanel(''); this.renderUi(); return;
      }
      if (type === 'explore') { this.startExplore(); return; }
      if (type === 'exploreContinue') { this.view.expedition.stage = 'map'; this.renderUi(); return; }
      if (type === 'node' || type === 'returnDefense' || type === 'roomOption' || type === 'roomSkill') { this.exploreCommand(type, payload); return; }
      const mapped = type === 'startDefense' ? 'start' : type;
      if (['build','upgrade','sell','deploy','buildWall','removeWall','buildTrap','removeTrap','unlockPlatform','selectZone','placeCollector','stationHero','activateMapMechanic','start','close','continue','relic','reroll','incident','skill','repair','predict'].indexOf(mapped) >= 0) {
        this.queue.push({ type:mapped, ...payload, kind:payload.kind || this.view.selectedTower,
          slotId:payload.slotId || this.view.selectedSlot, epoch:this.view.run.phaseEpoch, seq:++this.sequence });
        this.drain(); this.renderUi();
      }
    } catch (error) { console.error('[游戏] 操作未完成', error); this.message('操作未完成，请重试；已有库存未被清空。', true); }
    finally { if (serial) this.commandInFlight=false; }
  }
  drain() {
    const run = this.view.run;
    while (run && this.queue.length) {
      const command = this.queue.shift();
      const oldPhase = run.phase;
      const result = commandRun(run, command, this.catalog);
      if (!result.ok) this.view.error = result.message || '当前阶段无法执行这项操作。';
      else {
        observeRunDiscoveries(run,this.catalog);
        this.view.error = ''; this.emit('command.accepted', {type:command.type, phase:run.phase});
        this.onCommandSound(command, run);
        // 进入撤离防守即结束探索切片；英雄已在生命周期内收回锚点。
        if (run.phase === 'extractDefense') this.view.expedition = null;
        if (command.type === 'close') {
          const pendingCount = (run.enemies || []).filter(e => e.hp > 0 && !e.dying).length + (run.wave?.queue?.length || 0);
          if (run.phase === 'defense' && pendingCount > 0) this.ui.battleFeedback('已提前封存采集，清完场上残敌后即可进入下一阶段');
        }
        if (command.type === 'continue') this.track('choice_made', {choice:'continue',depth:run.depth});
      }
      // 命令可能直接结算采集（close / extract），同样触发漂浮奖励。
      if (result.ok) this.detectHarvestFx(run);
      if (oldPhase !== run.phase) { this.accumulator = 0; this.queue.length = 0; this.phaseChanged(oldPhase); break; }
    }
  }
  update(ms) {
    if (this.view.chestFx && !this.pauses.size && !this.view.busy) this.tickChestFx(ms);
    if (this.pauses.size || this.view.busy || !this.view.run) { this.accumulator = 0; return; }
    if (this.view.chestFx) return; // 过场期间冻结模拟，守波等演出结束再开始
    const run = this.view.run;
    this.accumulator += scaledFrameMs(ms, this.view.speed);
    let steps = 0;
    const maxSteps = maxStepsForSpeed(this.view.speed);
    while (this.accumulator >= STEP_MS && steps++ < maxSteps) {
      this.drain(); const before = run.phase;
      const expedition = this.view.expedition;
      if (expedition && expedition.stage === 'room') {
        stepRoom(expedition, 1);
        if (expedition.stage === 'awaitWave') this.startSliceWave();
      } else if (run.phase === 'defense' || run.phase === 'autoWave' || run.phase === 'extractDefense') {
        stepRun(run,1,this.catalog);
        observeRunDiscoveries(run,this.catalog);
        this.detectSoundFx(run);
        this.detectHarvestFx(run);
      }
      this.accumulator -= STEP_MS;
      if (run.phase !== before) { this.accumulator = 0; this.phaseChanged(before); break; }
    }
    if (run.phase === 'autoWaveDone') this.finishSlice();
    if (run.phase === 'settling' && !this.view.busy && !this.pendingSettlement) void this.settle();
    this.uiElapsed += ms;
    if (this.uiElapsed >= 100) { this.uiElapsed = 0; this.renderUi(); }
  }
  /** 按当前界面/战局选 BGM 场景；同曲不重启，未知状态回退营地。 */
  updateBgm() {
    if (!this.bgm) return;
    let scene = 'hub';
    if (this.view.screen === 'result') scene = 'result';
    else if (this.view.expedition) scene = 'explore';
    else if (this.view.screen === 'playing') {
      const phase = this.view.run?.phase;
      if (phase === 'defense' || phase === 'autoWave' || phase === 'extractDefense') {
        scene = this.view.run?.pointId === 'rift' ? 'boss' : 'battle';
      } else {
        scene = 'hub';
      }
    }
    this.bgm.play(scene);
  }
  /** 纯 UI 操作的点击反馈；玩法命令由各回执播专属音效，避免叠成一片。 */
  playUiFeedback(info = {}) {
    const navTypes = ['tab','settings','backHome','selectHero','selectPoint','toggleModule',
      'selectTower','selectSlot','selectCollector','copySeed','share','retrySettlement'];
    if (!info.type || info.local || navTypes.includes(info.type)) this.sound.play('ui_click');
  }
  /** 命令回执播音 + 在落点派生一层瞬时特效（点地与拖放两条路径都走 drain）。 */
  onCommandSound(command, run) {
    const type = command.type, renderer = this.renderer;
    if (type === 'build') {
      this.sound.play('build');
      if (Number.isFinite(command.x)) renderer.burst('build', command.x, command.y);
      this.prevTowerCount = (run.towers || []).filter(t => t.hp > 0).length;
    } else if (type === 'upgrade') {
      this.sound.play('build');
      const tower = (run.towers || []).find(t => t.slotId === command.slotId);
      if (tower) renderer.burst('upgrade', tower.x, tower.y);
    } else if (type === 'buildWall') {
      this.sound.play('wall');
      const p = cellToWorld(command.gx, command.gy);
      if (p) renderer.burst('wall', p.x, p.y);
    } else if (type === 'buildTrap') {
      const slow = /slow|root/.test(command.kind || '');
      this.sound.play(slow ? 'frost' : 'crit');
      const p = cellToWorld(command.gx, command.gy);
      if (p) renderer.burst(slow ? 'trapSlow' : 'trapDamage', p.x, p.y);
    } else if (type === 'skill') {
      this.sound.play('skill');
      if (run.hero) renderer.burst('skill', Number(run.hero.x) || 0, Number(run.hero.y) || 0);
    } else if (type === 'repair') {
      this.sound.play('heal');
      if (run.core) renderer.burst('heal', run.core.x, run.core.y);
    } else if (type === 'relic' || type === 'reroll') {
      this.sound.play('draw');
    } else if (type === 'start') {
      this.sound.play('wave');
      if (run.core) renderer.burst('wave', run.core.x, run.core.y);
    } else if (type === 'sell') this.sound.play('ui_back');
  }
  /** 由规则层快照差值派生音效：击杀、法核受击；不读规则内随机数。 */
  detectSoundFx(run) {
    const kills = run.kills || 0;
    if (kills > this.prevKills) this.sound.play('kill');
    this.prevKills = kills;
    const coreHp = Math.round(run.core?.hp ?? this.prevCoreHp ?? 0);
    if (this.prevCoreHp != null && coreHp < this.prevCoreHp) {
      this.sound.play('core_hit');
      if (run.core) this.renderer.burst('core_hit', run.core.x, run.core.y);
    }
    this.prevCoreHp = coreHp;
    this.detectVisualFx(run);
  }
  /** 规则层的关键视觉事件再派生一层大特效；按 entitySeq 游标去重，不入存档。 */
  detectVisualFx(run) {
    if (this.visualFxRunId !== run.id) { this.visualFxRunId = run.id; this.visualFxCursor = 0; }
    let cursor = this.visualFxCursor || 0;
    for (const fx of run.effects || []) {
      const seq = Number(String(fx.id || '').split(':').pop());
      if (!(seq > cursor)) continue;
      cursor = seq;
      if (fx.kind === 'death') this.renderer.burst('death', fx.x, fx.y, { radius: (fx.radius || 30) * 2.6 });
      else if (fx.kind === 'skill') this.renderer.burst('skill', fx.x, fx.y, { radius: fx.radius });
    }
    this.visualFxCursor = cursor;
  }
  /** 采集收益入账事件 → 漂浮奖励图文。用 eventSeq 游标去重，events 滚动也不漏播。 */
  detectHarvestFx(run) {
    const events = run.events || [];
    let cursor = this.harvestEventCursor || 0;
    for (const event of events) {
      const seq = Number(event.id && String(event.id).split(':').pop());
      if (!(seq > cursor) || event.type !== 'HarvestGained') continue;
      cursor = seq;
      const data = event.data || {};
      this.sound.play('coin');
      const now = Date.now();
      if (now - (this.lastCoinBurst || 0) > 240 && Number.isFinite(data.x) && Number.isFinite(data.y)) {
        this.lastCoinBurst = now;
        this.renderer.burst('coin', data.x, data.y, { radius: 60 });
      }
      const pos = this.renderer.worldToClient(data.x, data.y);
      if (!pos) continue;
      this.ui.floatHarvestReward({ kind: data.kind, amount: data.amount, rare: data.rare, x: pos.clientX, y: pos.clientY });
    }
    this.harvestEventCursor = cursor;
  }
  phaseChanged(previous) {
    const run = this.view.run;
    if (!run) return;
    if (run.phase === 'choice') {
      this.track('choice_shown',{depth:run.depth}); this.emit('batch.complete',{depth:run.depth});
    }
    this.emit('phase.changed', {previous, phase:run.phase}); this.renderUi();
  }
  track(stage, data) { try { trackStage(stage,data); } catch (error) { console.warn('[游戏] 统计暂未发送'); } }
  async home(command) {
    if (this.view.screen !== 'menu') return;
    const time=await this.platform.trustedTime(); this.clockNow=time.available?Math.floor(time.now):0;
    const result = homeCommand(this.profile, command, this.clockNow || 0, time.available ? time.day : null);
    if (command.type==='idle' && result.ok && time.available && this.view.paid.monthlyUntil>time.now) {
      const base=getHomeQuote(this.profile,command,this.clockNow).reward.herb || 0;
      result.profile.materials.herb=Math.min(deriveHome(result.profile).warehouse,result.profile.materials.herb+Math.floor(base*.5));
    }
    if (!result.ok) { this.message(result.message || '条件尚未满足。', true); return; }
    result.profile=observeHomeDiscovery(result.profile,command,this.catalog);
    const receipt = await this.repository.commit(result.profile, 'home-' + (++this.sequence) + '-' + this.profile.revision);
    if (!receipt.ok) { this.message(receipt.message || '纪事未保存，请重试。', true); return; }
    this.profile = receipt.profile; this.view.selectedHero = this.profile.selectedHero;
    this.emit('home.changed',{type:command.type}); this.message(result.message || '营地整备已落定。');
  }
  async startRun(payload) {
    if (this.view.screen !== 'menu') return;
    const daily = payload.daily === true;
    const pointId = daily ? 'rift' : this.view.selectedPoint;
    if (!this.profile.progress.unlockedPoints.includes(pointId)) { this.message('该点位尚未解锁，请查看所需条件。', true); return; }
    const clock = await this.platform.trustedTime(); this.clockNow = clock.now || 0;
    if (daily && !clock.available) { this.message('每日裂隙需待营地历书就绪，普通点位仍可出发。',true); return; }
    if (clock.available && this.profile.progress.runs===1 && !(this.profile.tech.ringCapacity || this.profile.tech.towerPower)) {
      this.view.tab='research'; this.message('先完成一次戒指扩容或塔阵强化，再开始下一趟。',true); return;
    }
    const stats = deriveHome(this.profile), hero = deriveHero(this.profile,this.profile.selectedHero);
    const paid=this.platform.snapshot();
    if (paid.assetsAvailable) stats.capacity+=paid.paid.capacityBonus || 0;
    const prepared = departureProfile(this.profile,this.view.loadout,daily ? clock : null,stats.capacity);
    if (!prepared.ok) { this.message(prepared.message,true); return; }
    this.view.busy = true; this.renderUi();
    try {
      const seed = daily ? clock.seed : payload.seed || this.makeSeed();
      const layout = await this.getLayout(pointId,seed);
      const runId = 'run-' + seed + '-' + this.profile.revision;
      const receipt = await this.repository.commit(prepared.profile,'departure-' + runId);
      if (!receipt.ok) { this.message(receipt.message || '出发纪事未保存，请重试。',true); return; }
      const snapshot = copy(this.profile); this.profile = receipt.profile;
      this.view.run = createRun({id:runId,seed,pointId,profile:snapshot,stats,hero,layout,modules:prepared.modules,catalog:this.catalog});
      this.prevKills = this.view.run.kills || 0;
      this.prevCoreHp = Math.round(this.view.run.core?.hp ?? 0);
      this.prevTowerCount = (this.view.run.towers || []).filter(t => t.hp > 0).length;
      this.harvestEventCursor = 0; this.visualFxCursor = 0; this.visualFxRunId = null;
      this.view.run.codexCatalog=this.catalog;
      observeRunDiscoveries(this.view.run,this.catalog);
      this.view.run.daily = daily; this.view.run.sceneId = layout.sceneId;
      this.view.run.sceneRevision = layout.sceneRevision; this.view.run.nodeCount = layout.nodeCount;
      this.view.run.consumerSceneId = layout.sceneId; this.view.run.consumerSceneRevision = layout.sceneRevision; this.view.run.consumerNodeCount = layout.nodeCount;
      // Public document identity only; release diagnostics do not expose account or run state.
      this.host.dataset.sceneId=String(layout.sceneId);
      this.host.dataset.sceneRevision=String(layout.sceneRevision);
      this.host.dataset.sceneNodeCount=String(layout.nodeCount);
      this.view.screen = 'playing'; this.view.expedition = null; this.view.result = null;
      this.view.selectedSlot = null; this.view.selectedCollector = null; this.view.selectedWorldAnchor = null;
      this.view.loadout = []; this.view.error = ''; this.view.message = '';
      this.pendingSettlement = null; this.accumulator = 0; this.queue.length = 0;
      this.view.speed = 1; // 新的一趟从常速开始，避免忘记自己还开着 3 倍
      this.view.chestFx = null;
      this.app.state.setState('playing');
      try { trackLevelStart(pointId); } catch(error) { console.warn('[游戏] 出发统计未发送'); }
      this.emit('run.started',{seed,pointId});
    } finally { this.view.busy = false; this.renderUi(); }
  }
  makeSeed() {
    const values = new Uint32Array(2);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(values);
    else { values[0] = Math.floor(performance.now()*1000); values[1] = this.profile.revision + ++this.sequence; }
    return 'EMBER-' + values[0].toString(36).toUpperCase() + '-' + values[1].toString(36).toUpperCase();
  }
  startExplore() {
    const run = this.view.run;
    if (run.phase !== 'choice' || this.profile.progress.runs < 1) return;
    const estimate = estimateStability(run,this.catalog);
    if (!estimate.known || estimate.score < 1.3) { this.message('防线稳固程度不足，暂不能离场。',true); return; }
    this.expeditionOrdinal = (this.expeditionOrdinal || 0)+1;
    this.view.expedition = createExpedition(run.seed + '-explore-' + run.depth + '-' + this.expeditionOrdinal,{...run.hero,recruitedHeroes:Object.keys(this.profile.heroes),heroYield:(this.profile.tech.heroYield || 0)*.12});
    run.heroPresent = false; run.phase = 'map'; run.phaseEpoch += 1;
    this.accumulator = 0; this.emit('explore.started'); this.renderUi();
  }
  exploreCommand(type,payload) {
    const exp = this.view.expedition, run = this.view.run;
    if (!exp || !run || this.view.chestFx) return;
    const chestRoom = exp.stage === 'room' && exp.room && exp.room.type === 'chest' ? exp.room : null;
    const chosen = chestRoom && type === 'roomOption' ? (exp.room.options || [])[payload && payload.index] : null;
    let result;
    if (type === 'node') result = chooseNode(exp,payload.id,run.depth);
    else if (type === 'returnDefense') result = beginReturn(exp);
    else result = roomCommand(exp,{...payload,type:type === 'roomSkill' ? 'skill' : 'option',availableMaterials:run.temporary,availableShards:run.cargo.shards});
    if (!result.ok) { this.message(result.message || '该节点现在不可操作。',true); return; }
    if (result.exp && result.exp !== exp) this.view.expedition = result.exp;
    if (type==='node') {
      this.sound.play('event');
      if (this.view.expedition?.stage === 'room') this.renderer.burst('level', 480, 270, { radius: 150 }); // 房间坐标，舞台内映射
      observeRoomDiscovery(run,this.view.expedition.room,this.catalog);
      this.preloadChestArt();
    }
    if (type === 'roomSkill') { this.sound.play('skill'); this.renderer.burst('skill', 480, 270, { radius: 120 }); }
    if (result.cost) {
      for (const id of Object.keys(result.cost.materials || {})) run.temporary[id] = Math.max(0,(run.temporary[id] || 0)-result.cost.materials[id]);
      run.cargo.shards = Math.max(0,run.cargo.shards-(result.cost.shards || 0));
    }
    // 「接受」才开箱；两个绕过选项不触发演出。
    if (chestRoom && chosen && !chosen.skip && this.view.expedition.stage === 'awaitWave') {
      this.startChestFx(chestRoom, this.view.expedition.pending);
    }
    if (this.view.expedition.stage === 'awaitWave') this.startSliceWave();
    this.renderUi();
  }
  /** 进入宝箱节点时提前解码贴图，避免开箱瞬间才去拉图。 */
  preloadChestArt() {
    if (this.view.expedition?.room?.type !== 'chest' || !this.assets?.preload) return;
    const ids = [...new Set([...CHEST_ASSET_IDS, ...chestLoot(this.view.expedition.pending).map(item => item.icon)])]
      .filter(id => this.assets.byId && this.assets.byId[id]);
    if (ids.length) void this.assets.preload(ids).catch(() => {});
  }
  startChestFx(room, reward) {
    const exp = this.view.expedition;
    const loot = chestLoot(reward);
    const ids = [...new Set([...CHEST_ASSET_IDS, ...loot.map(item => item.icon)])]
      .filter(id => this.assets.byId && this.assets.byId[id]);
    if (ids.length && this.assets.preload) void this.assets.preload(ids).catch(() => {});
    this.view.chestFx = {
      id: 'chest:' + exp.sliceToken + ':' + room.id,
      roomName: room.name || '远古宝箱',
      elapsedMs: 0, durationMs: CHEST_FX_MS,
      seed: hashSeed(String(exp.seed) + ':' + exp.sliceToken + ':' + room.id),
      loot
    };
    this.accumulator = 0;
    this.renderer.burst('chest', 480, 270, { radius: 170, ttl: 900 }); // 房间坐标，舞台中心
    try { this.sound.play('chest'); } catch (error) { /* 音效不影响演出 */ }
  }
  tickChestFx(ms) {
    const fx = this.view.chestFx;
    if (!fx) return;
    fx.elapsedMs = Math.min(fx.durationMs, fx.elapsedMs + Math.max(0, ms));
    if (fx.elapsedMs < fx.durationMs) return;
    this.view.chestFx = null;
    this.startSliceWave(); // 演出落幕才推这一波防守
    this.renderUi();
  }
  startSliceWave() {
    const exp = this.view.expedition, run = this.view.run;
    if (!exp || !run || exp.stage !== 'awaitWave' || this.view.chestFx) return;
    const token = exp.wave && exp.wave.sliceToken;
    if (!token || this.activeSliceToken === token) return;
    const result = beginAutoWave(run,token,1 + (exp.wave.budgetBonusBps || 0)/10000,this.catalog);
    if (!result.ok) { this.message(result.message || '防守波正在结算。',true); return; }
    this.activeSliceToken = token; this.accumulator = 0;
    this.sound.play('wave');
    if (run.core) this.renderer.burst('wave', run.core.x, run.core.y);
    this.renderUi();
  }
  finishSlice() {
    const exp = this.view.expedition, run = this.view.run;
    if (!exp || !run || exp.stage !== 'awaitWave' || !this.activeSliceToken) return;
    const result = completeWave(exp,true,this.activeSliceToken);
    this.activeSliceToken = null;
    if (!result.ok) { this.message(result.message || '节点已结算。',true); return; }
    this.mergeReward(result.reward);
    if (result.injury) run.heroInjury = true;
    if (result.returned) { restoreDefense(run); this.view.expedition = null; }
    else { run.phase = 'nodeChoice'; run.phaseEpoch += 1; }
    this.emit('explore.node.complete',{waves:exp.completedWaves}); this.renderUi();
  }
  mergeReward(reward) {
    if (!reward) return;
    const cargo = this.view.run.cargo;
    for (const id of Object.keys(reward.materials || {})) cargo.materials[id] = (cargo.materials[id] || 0) + reward.materials[id];
    for (const key of ['treasures','blueprints','tokens']) cargo[key].push(...(reward[key] || []));
    cargo.shards += reward.shards || 0;
    if ((reward.shards || 0) > 0) this.sound.play('shard');
  }
  async settle() {
    const run = this.view.run;
    if (!run || this.view.busy) return;
    if (this.view.expedition?.injury) run.heroInjury=true;
    const clock = await this.platform.trustedTime();
    const settlementDay = clock.available ? clock.day : null;
    const quote = this.pendingSettlement || run.result || quoteSettlement(run,this.profile,run.reason || 'extract');
    this.pendingSettlement = quote; this.view.busy = true; this.renderUi();
    try {
      const result = settlementProfile(this.profile,quote,run,settlementDay);
      if (!result.ok) { this.view.overflow = {quote,amount:result.overflow}; this.message(result.message,true); return; }
      result.profile=observeSettlementDiscoveries(result.profile,quote,this.catalog);
      const receipt = await this.repository.commit(result.profile,quote.id || 'settle-' + run.id);
      if (!receipt.ok) { this.message(receipt.message || '封存纪事失败，请重试，不会重复收取。',true); return; }
      this.profile = receipt.profile; this.view.result = quote; this.view.screen = 'result';
      this.view.expedition = null; this.view.chestFx = null; this.view.overflow = null; this.pendingSettlement = null;
      this.app.state.setState('result'); this.accumulator = 0; this.queue.length = 0;
      const success = quote.reason === 'extract';
      this.sound.play(success ? 'victory' : 'defeat');
      if (success) this.renderer.burst('victory', 960, 540, { radius: 220, ttl: 1100 });
      try { (success ? trackLevelComplete : trackLevelFail)(run.pointId); } catch(error) { console.warn('[游戏] 结算统计未发送'); }
      this.track('run_result',{result:success?'extract':'failure',depth:run.depth});
      this.emit('run.ended',{reason:quote.reason,depth:run.depth});
    } finally { this.view.busy = false; this.renderUi(); }
  }
  async acceptOverflow(payload) {
    if (!this.pendingSettlement || !this.view.overflow || payload.confirmed !== true) return;
    const stats = deriveHome(this.profile);
    const remaining = {};
    for (const id of Object.keys(this.profile.materials)) remaining[id]=Math.max(0,stats.warehouse-this.profile.materials[id]);
    this.pendingSettlement = resolveOverflow(this.pendingSettlement,payload.keep || this.pendingSettlement.materials,remaining);
    await this.settle();
  }
  backHome() {
    if (this.view.screen !== 'result' || this.view.busy) return;
    this.view.run = null; this.view.expedition = null; this.view.screen = 'menu'; this.view.tab = 'hub';
    this.prevKills = 0; this.prevCoreHp = null; this.prevTowerCount = 0;
    this.pauses.delete('manual'); this.app.state.setState('menu'); this.emit('home.entered'); this.renderUi();
  }
  async copySeed() {
    const seed = this.view.run && this.view.run.seed || this.view.result && this.view.result.seed;
    if (!seed) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(seed); this.message('纪闻已复制；凭相同路线与养成可重历本趟。'); return; } catch(error) { /* Fall through to visible text. */ }
    }
    this.message('本趟纪闻编号：' + seed);
  }
  async useInsurance() {
    const run=this.view.run;
    if (!run || run.phase!=='prepare' || run.insuranceConsumed) return;
    this.view.busy=true; this.renderUi();
    try {
      run.insuranceRequestId=run.insuranceRequestId || 'insurance:'+run.id;
      const result=await this.platform.consumeInsurance(run.insuranceRequestId);
      if (result.ok) { run.insuranceConsumed=true; run.insuranceCard=true; run.stats.insuranceBonus=.1; this.sound.play('shield_up'); this.message('已为本趟启用归魂护符，失败材料护持上限仍为35%。'); }
      else this.message('归魂护符消耗未确认，请查询原操作后再试。',true);
    } finally { this.view.busy=false; this.renderUi(); }
  }
  async purchase(code) {
    if (this.view.screen !== 'menu') return;
    this.view.busy = true; this.renderUi();
    try { const result = await this.platform.purchase(code); this.message(result.ok ? '信物已生效，按圣所核验结果发放。' : result.cancelled ? '已取消购置。' : '文书待确认，可查询旧契。'); }
    finally { this.view.busy = false; this.renderUi(); }
  }
  async ad(scene) {
    await this.rewardCoordinator.request(scene);
  }
  destroy() {
    this.destroyed = true; this.ready = false;
    document.removeEventListener('visibilitychange',this.onVisibility);
    window.removeEventListener('resize',this.onResize); window.removeEventListener('orientationchange',this.onResize);
    this.platform.destroy(); this.ui.destroy(); this.app.destroy();
  }
}
