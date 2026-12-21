import { createPlatform } from '../vendor/platform/index.js';
import { host } from './platformHost.js';
import { CHAPTERS, DESIGN_H, DESIGN_W, HALF_H, HEROES, STAMINA_MAX } from './game/config.js';
import {
  bumpQuest,
  claimAchievements,
  claimChest,
  claimCodex,
  claimPatrol,
  claimQuest,
  claimStipend,
  createAccount,
  enhanceItem,
  equipItem,
  paidRecruit,
  paidRecruitTen,
  normalizeAccount,
  noteAttempt,
  raiseStar,
  reliefFor,
  salvageItem,
  setSkillBranch,
  settleBattle,
  signIn,
  spendStamina,
  stallFree,
  stallGear,
  stallShard,
  sweepStage,
  tickAccount,
  toggleDeploy,
  unequipItem,
  unlockHero,
  unlockTalent,
  upgradeMastery,
  upgradeMedic,
  upgradeSkill,
  upgradeWall,
  upgradeWallWood,
  upgradeWallDawn,
  upgradeWallFood,
  replaceDeploy,
} from './game/account.js';
import { drainCues, playSfx, syncBgm, unlockAudio } from './game/audio.js';
import { applyArtCss, preloadArt } from './game/art.js';
import { grant } from './game/rewards.js';
import { hitTargets, paint } from './game/render.js';
import {
  buyTech,
  createBattle,
  feedHero,
  instantSortie,
  placeWork,
  repairGate,
  replaceWork,
  refreshKits,
  roguePick,
  rogueReroll,
  startNight,
  step,
  syncRoster,
  upgradeWork,
} from './game/sim.js';
import {
  dailyMod,
  dayKey,
  nextOpenStage,
  nextStageAfter,
  staminaWait,
  formatClock,
  stipendAmount,
  unlockedFeature,
} from './game/stats.js';
import { createUi } from './ui.js';

const SAVE_KEY = 'zhexianshouye.save';

function unwrap(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const data = { ...raw };
  delete data.ok;
  delete data.reason;
  delete data.msg;
  return data;
}

function findGear(account, id) {
  const bag = account.gear.bag.find((item) => item.id === id);
  if (bag) return bag;
  for (const worn of Object.values(account.gear.worn)) {
    for (const slot of ['blade', 'armor', 'trinket']) {
      if (worn?.[slot]?.id === id) return worn[slot];
    }
  }
  return null;
}

export async function boot() {
  const platform = createPlatform({ host });
  await platform.ready();
  const fallback = document.getElementById('boot-fallback');
  if (fallback) fallback.textContent = '城头守夜 · 正在展开城防图…';
  await preloadArt();
  applyArtCss();
  const app = document.getElementById('app');
  if (fallback) fallback.remove();
  app.replaceChildren();

  const canvas = document.createElement('canvas');
  canvas.id = 'view';
  const sheet = document.createElement('div');
  sheet.id = 'sheet';
  const pop = document.createElement('div');
  pop.id = 'pop';
  const night = document.createElement('div');
  night.id = 'night';
  night.hidden = true;
  const speed = document.createElement('div');
  speed.id = 'speed';
  speed.hidden = true;
  const toast = document.createElement('div');
  toast.id = 'toast';
  toast.hidden = true;
  const modal = document.createElement('div');
  modal.id = 'modal';
  modal.hidden = true;
  const fx = document.createElement('div');
  fx.id = 'fx';
  app.append(canvas, sheet, night, speed, pop, toast, modal, fx);

  let account = normalizeAccount(unwrap(await platform.storage.get(SAVE_KEY)));
  if (!account.owned) account = createAccount();
  tickAccount(account, Date.now());
  const session = {
    screen: 'camp',
    tab: 'march',
    battleTab: 'hero',
    chapter: nextOpenStage(account).chapter,
    stageIndex: Math.max(0, (nextOpenStage(account).index || 1) - 1),
    heroPick: null,
    heroCard: null,
    cardPulse: 0,
    sub: null,
    pop: null,
    swapId: null,
    battle: null,
    battleSpeed: account.battleSpeed || 1,
    sweep: null,
    toast: '',
    toastUntil: 0,
    tipUntil: 0,
    rev: 1,
    busy: false,
    ranks: [],
    patrolBonus: 0,
    flags: {
      ads: platform.has('ads.rewarded'),
      achievements: platform.has('achievements'),
      leaderboard: platform.has('leaderboard'),
    },
  };

  let lastView = null;
  let chain = Promise.resolve();
  let last = performance.now();

  const ui = createUi({
    sheet,
    pop,
    night,
    speed,
    toast,
    modal,
    fx,
    getSession: () => session,
    getAccount: () => account,
    getLayout: () => lastView,
    onAction: (type, data) => { void act(type, data); },
  });

  function say(message) {
    if (!message) return;
    session.toast = message;
    session.toastUntil = performance.now() + 1500;
    session.rev += 1;
  }

  function persist() {
    // 直接把 account 引用交给异步存档链；storage.set 在微任务内同步序列化，省去主线程一次全对象深拷贝。
    chain = chain.then(() => platform.storage.set(SAVE_KEY, account)).catch(() => {});
  }

  let cachedRect = null;
  let lastChrome = null;
  const invalidateLayout = () => { cachedRect = null; lastChrome = null; };
  window.addEventListener('resize', invalidateLayout);
  window.addEventListener('orientationchange', invalidateLayout);

  function layout() {
    if (!cachedRect) cachedRect = canvas.getBoundingClientRect();
    const rect = cachedRect;
    // 弱机/中端机 WebView 光栅化整屏压力大，缓冲像素统一压到 1.5x，全屏背景与单位填充率全受益；竖屏 1.5x 文字仍可读。
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(1.5, Math.max(1, rawDpr));
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const scale = Math.min(rect.width / DESIGN_W, rect.height / DESIGN_H);
    return {
      width,
      height,
      dpr,
      scale,
      ox: (rect.width - DESIGN_W * scale) / 2,
      oy: (rect.height - DESIGN_H * scale) / 2,
      rect,
    };
  }

  function placeChrome(view) {
    const prev = lastChrome;
    if (prev && prev.ox === view.ox && prev.oy === view.oy && prev.scale === view.scale
      && prev.width === view.width && prev.height === view.height) return;
    lastChrome = { ox: view.ox, oy: view.oy, scale: view.scale, width: view.width, height: view.height };
    sheet.style.left = `${view.ox}px`;
    sheet.style.top = `${view.oy + HALF_H * view.scale}px`;
    sheet.style.width = `${DESIGN_W * view.scale}px`;
    sheet.style.height = `${(DESIGN_H - HALF_H) * view.scale}px`;
    sheet.style.fontSize = `${Math.max(13, 15 * view.scale)}px`;
    night.style.left = `${view.ox + DESIGN_W * view.scale / 2}px`;
    night.style.top = `${view.oy + (DESIGN_H - 28) * view.scale}px`;
    speed.style.left = `${view.ox + 14 * view.scale}px`;
    speed.style.top = `${view.oy + (DESIGN_H - 28) * view.scale}px`;
    speed.style.fontSize = `${Math.max(13, 15 * view.scale)}px`;
  }

  function changed(save) {
    session.rev += 1;
    if (save) persist();
  }

  function nudgeCard() {
    session.cardPulse = performance.now();
  }

  function refreshBattleKits() {
    if (session.battle && session.battle.phase === 'dawn') refreshKits(session.battle);
  }

  function openHeroCard(id, mode) {
    session.heroCard = { id, mode: mode === 'battle' ? 'battle' : 'camp', slot: null };
    session.heroPick = id;
    session.pop = null;
  }

  function settleLoot(rewards) {
    const loot = [];
    if (rewards?.coins) loot.push({ kind: 'coin', n: rewards.coins });
    if (rewards?.teeth) loot.push({ kind: 'tooth', n: rewards.teeth });
    for (const shard of rewards?.shards || []) loot.push({ kind: 'shard', n: shard.n, id: shard.id });
    for (const drop of rewards?.drops || []) {
      loot.push({
        kind: drop.sold ? 'coin' : 'gear',
        n: drop.sold ? drop.coins : 1,
        label: drop.label,
        key: drop.item?.key,
      });
    }
    if (loot.length) ui.playLoot(loot);
  }

  function beginRun(options) {
    if (!account.deployed.length) {
      say('先安排至少一名英雄上场');
      return false;
    }
    if (account.stamina <= 0) {
      say(`缺少夜巡令，${formatClock(staminaWait(account, Date.now()))} 后恢复 1 点`);
      return false;
    }
    let relief = false;
    if (!options.daily && !options.endless) {
      relief = reliefFor(account, options.stageId, options.hard);
      noteAttempt(account, options.stageId, options.hard);
    }
    if (!spendStamina(account, Date.now())) {
      say('夜巡令不够。等它恢复，或看视频补 1 点');
      return false;
    }
    session.battle = createBattle({
      account,
      stageId: options.stageId,
      hard: !!options.hard,
      daily: options.daily || '',
      endless: !!options.endless,
      relief,
      seed: (Date.now() ^ (Math.random() * 0x100000000)) >>> 0,
    });
    session.screen = 'battle';
    session.battleTab = 'hero';
    session.battleSpeed = account.battleSpeed || 1;
    session.sub = null;
    session.pop = null;
    session.swapId = null;
    bumpQuest(account, 'sortie', 1);
    return true;
  }

  async function watch(placement) {
    if (session.busy) return;
    session.busy = true;
    session.rev += 1;
    try {
      if (platform.id === 'mock') {
        const finished = await ui.mockAd();
        if (!finished) {
          say('广告没有看完，这次没有奖励');
          return;
        }
      }
      const result = await platform.ads.showRewarded({ placement });
      const pendingPatrol = session.patrolBonus;
      const ok = grant({
        placement,
        result,
        battle: session.battle,
        account,
        session,
        now: Date.now(),
      });
      if (!ok) say('这次奖励领不到');
      else {
        persist();
        if (placement === 'recruit' && session.recruitResult) {
          playSfx('recruit');
          const pulled = session.recruitResult;
          session.recruitResult = null;
          await ui.playRecruit(pulled);
        } else {
          if (session.toast) session.toastUntil = performance.now() + 1500;
          ui.playLoot(adLoot(placement, pendingPatrol));
        }
      }
    } catch {
      say('广告没有看完，这次没有奖励');
    } finally {
      session.busy = false;
      session.rev += 1;
    }
  }

  function lootFromPack(pack) {
    const loot = [];
    if (!pack) return loot;
    if (pack.coins) loot.push({ kind: 'coin', n: pack.coins });
    if (pack.teeth) loot.push({ kind: 'tooth', n: pack.teeth });
    if (pack.stamina) loot.push({ kind: 'lamp', n: pack.stamina });
    if (pack.shard) loot.push({ kind: 'shard', n: typeof pack.shard === 'number' ? pack.shard : 1, id: pack.shardId });
    return loot;
  }

  function adLoot(placement, pendingPatrol) {
    if (placement === 'stipend') return [{ kind: 'coin', n: stipendAmount(account) }];
    if (placement === 'stamina') return [{ kind: 'lamp', n: 1 }];
    if (placement === 'sign') return lootFromPack(account.day.signReward);
    if (placement === 'patrol') return pendingPatrol ? [{ kind: 'coin', n: pendingPatrol }] : [];
    if (placement === 'double' && session.battle?.rewards) {
      const rewards = session.battle.rewards;
      const loot = [];
      if (rewards.baseCoins) loot.push({ kind: 'coin', n: rewards.baseCoins });
      if (rewards.baseTeeth) loot.push({ kind: 'tooth', n: rewards.baseTeeth });
      return loot;
    }
    if (placement === 'sweep' && session.sweep) {
      const loot = [];
      if (session.sweep.coins) loot.push({ kind: 'coin', n: session.sweep.coins });
      if (session.sweep.teeth) loot.push({ kind: 'tooth', n: session.sweep.teeth });
      return loot;
    }
    if (session.toast) return [{ kind: 'coin', n: 0, label: session.toast }];
    return [];
  }

  function act(type, data) {
    unlockAudio();
    ui.pulse();
    if (type === 'back') playSfx('back');
    else if (type !== 'noop' && type !== 'starTap') playSfx('click');
    const battle = session.battle;
    if (type === 'noop') return;
    if (type === 'tab') {
      if (session.screen === 'battle') session.battleTab = data;
      else session.tab = data;
      session.sub = null;
      session.pop = null;
      session.heroCard = null;
      session.swapId = null;
      changed(false);
      return;
    }
    if (type === 'sub') {
      session.sub = data;
      session.pop = null;
      session.heroCard = null;
      changed(false);
      return;
    }
    if (type === 'cardClose') {
      session.heroCard = null;
      changed(false);
      return;
    }
    if (type === 'gearSlot') {
      if (!session.heroCard) return;
      session.heroCard.slot = session.heroCard.slot === data ? null : data;
      changed(false);
      return;
    }
    if (type === 'gearBack') {
      if (session.heroCard) session.heroCard.slot = null;
      changed(false);
      return;
    }
    if (type === 'skillBranch') {
      if (session.battle && session.battle.phase === 'night') return;
      const res = setSkillBranch(account, data.id, data.branch);
      if (!res.ok) say(res.msg);
      else {
        refreshBattleKits();
        nudgeCard();
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'skillUp') {
      if (session.battle && session.battle.phase === 'night') return;
      const res = upgradeSkill(account, data);
      if (!res.ok) say(res.msg);
      else {
        refreshBattleKits();
        nudgeCard();
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'back') {
      session.sub = null;
      changed(false);
      return;
    }
    if (type === 'chapter') {
      session.chapter = Math.max(1, Math.min(CHAPTERS.length, data));
      session.stageIndex = 0;
      changed(false);
      return;
    }
    if (type === 'stageStep') {
      const next = (session.stageIndex || 0) + data;
      if (next < 0 || next > 4) return;
      session.stageIndex = next;
      changed(false);
      return;
    }
    if (type === 'stage') {
      if (beginRun({ stageId: data, hard: false })) playSfx('start');
      changed(true);
      return;
    }
    if (type === 'locked') {
      say('还没打开');
      return;
    }
    if (type === 'hero') {
      if (session.screen === 'battle' && battle?.phase === 'night') {
        session.pop = { kind: 'inspect', id: data.id, x: 20, y: 410 };
      } else {
        openHeroCard(data.id, data.mode || (session.screen === 'battle' ? 'battle' : 'camp'));
      }
      changed(false);
      return;
    }
    if (type === 'work') {
      session.pop = { kind: 'work', index: data, x: 20, y: 420 };
      changed(false);
      return;
    }
    if (type === 'chest') {
      session.pop = { kind: 'chest', chapter: data, x: 20, y: 400 };
      changed(false);
      return;
    }
    if (type === 'hideTip') {
      session.tipUntil = 0;
      changed(false);
      return;
    }
    if (type === 'starTap') {
      const rewards = battle?.rewards;
      if (rewards) say(rewards.notes[data]);
      return;
    }
    if (type === 'home') {
      session.battle = null;
      session.screen = 'camp';
      session.sub = null;
      session.pop = null;
      session.heroCard = null;
      session.swapId = null;
      changed(true);
      return;
    }
    if (type === 'revive' || type === 'double' || type === 'staminaAd' || type === 'stipendAd' || type === 'recruitAd' || type === 'signAd' || type === 'patrolAd' || type === 'stallAd' || type === 'stallRefreshAd' || type === 'sweepAd' || type === 'rogueRerollAd' || type === 'roguePick2Ad') {
      const placement = {
        revive: 'revive',
        double: 'double',
        staminaAd: 'stamina',
        stipendAd: 'stipend',
        recruitAd: 'recruit',
        signAd: 'sign',
        patrolAd: 'patrol',
        stallAd: 'stall',
        stallRefreshAd: 'stallRefresh',
        sweepAd: 'sweep',
        rogueRerollAd: 'rogue_reroll',
        roguePick2Ad: 'rogue_pick2',
      }[type];
      void watch(placement);
      return;
    }
    if (type === 'freeRevive') {
      if (session.flags.ads) return;
      if (account.freeReviveDay === dayKey(Date.now())) {
        say('今天的免费立刻出击已经用过');
        return;
      }
      if (!instantSortie(battle)) return;
      account.freeReviveDay = dayKey(Date.now());
      changed(true);
      return;
    }
    if (type === 'sortie') {
      if (beginRun({ stageId: data.id, hard: data.hard })) playSfx('start');
      changed(true);
      return;
    }
    if (type === 'dailyGo') {
      const stage = nextOpenStage(account);
      changed(beginRun({ stageId: stage.id, daily: dailyMod(account.day.key) }));
      return;
    }
    if (type === 'endlessGo') {
      changed(beginRun({ stageId: '1-1', endless: true }));
      return;
    }
    if (type === 'night') {
      if (!battle || !startNight(battle)) say(battle?.heroes.length ? '现在还不能入夜' : '先安排至少一名英雄上场');
      else playSfx('start');
      changed(true);
      return;
    }
    if (type === 'speed') {
      if (!battle || battle.phase !== 'night') return;
      const order = [1, 2, 3];
      const cur = session.battleSpeed || 1;
      session.battleSpeed = order[(order.indexOf(cur) + 1) % order.length];
      account.battleSpeed = session.battleSpeed;
      changed(true);
      return;
    }
    if (type === 'feed') {
      const res = feedHero(battle, data);
      if (!res.ok) say(res.msg);
      changed(true);
      return;
    }
    if (type === 'roguePick') {
      const res = roguePick(battle, data);
      if (!res.ok) return;
      changed(true);
      return;
    }
    if (type === 'repair') {
      const res = repairGate(battle);
      if (!res.ok) say(res.msg);
      changed(false);
      return;
    }
    if (type === 'place') {
      const res = placeWork(battle, data.index, data.kind);
      if (!res.ok) say(res.msg);
      else session.pop = null;
      changed(false);
      return;
    }
    if (type === 'upgrade') {
      const res = upgradeWork(battle, data);
      if (!res.ok) say(res.msg);
      changed(false);
      return;
    }
    if (type === 'replace') {
      const res = replaceWork(battle, data.index, data.kind);
      if (!res.ok) say(res.msg);
      else session.pop = null;
      changed(false);
      return;
    }
    if (type === 'tech') {
      session.pop = { kind: 'tech', id: data, x: 20, y: 410 };
      changed(false);
      return;
    }
    if (type === 'techBuy') {
      const res = buyTech(battle, data);
      if (!res.ok && res.msg && res.msg !== '已经有了') say(res.msg);
      else session.pop = null;
      changed(false);
      return;
    }
    if (type === 'deploy' || type === 'undeploy') {
      const list = data.mode === 'battle' ? battle.deploy : account.deployed;
      if (data.mode === 'battle' && battle.phase !== 'dawn') return;
      if (type === 'undeploy' && !list.includes(data.id)) return;
      if (type === 'deploy' && list.includes(data.id)) return;
      const result = toggleDeploy(list, data.id);
      if (result === 'last') say('场上至少要留一名英雄');
      else if (result === 'full') {
        session.swapId = data.id;
        say('点上方要换下的人');
      } else {
        session.swapId = null;
        if (data.mode === 'battle') syncRoster(battle);
        nudgeCard();
      }
      changed(data.mode !== 'battle' && result !== 'last' && result !== 'full');
      return;
    }
    if (type === 'mastery') {
      const res = upgradeMastery(account, data);
      if (res.needShard) {
        session.sub = { name: 'mastery', pick: true, options: res.options };
      } else if (!res.ok) say(res.msg);
      else session.sub = { name: 'mastery' };
      changed(!!res.ok);
      return;
    }
    if (type === 'wall') {
      const res = upgradeWall(account);
      say(res.msg);
      changed(!!res.ok);
      return;
    }
    if (type === 'medic') {
      const res = upgradeMedic(account);
      if (!res.ok) say(res.msg);
      changed(!!res.ok);
      return;
    }
    if (type === 'wallWood') {
      const res = upgradeWallWood(account);
      say(res.msg);
      changed(!!res.ok);
      return;
    }
    if (type === 'wallDawn') {
      const res = upgradeWallDawn(account);
      say(res.msg);
      changed(!!res.ok);
      return;
    }
    if (type === 'wallFood') {
      const res = upgradeWallFood(account);
      say(res.msg);
      changed(!!res.ok);
      return;
    }
    if (type === 'talent') {
      const res = unlockTalent(account, data);
      if (!res.ok) say(res.msg);
      changed(!!res.ok);
      return;
    }
    if (type === 'star') {
      const res = raiseStar(account, data);
      if (!res.ok) say(res.msg);
      else {
        refreshBattleKits();
        nudgeCard();
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'recruitPay' || type === 'recruitTen') {
      if (session.busy) return;
      const res = type === 'recruitTen' ? paidRecruitTen(account) : paidRecruit(account);
      if (!res.ok) {
        say(res.msg);
        return;
      }
      playSfx('recruit');
      changed(true);
      session.busy = true;
      session.rev += 1;
      void ui.playRecruit(res).finally(() => {
        session.busy = false;
        session.rev += 1;
      });
      return;
    }
    if (type === 'unlockHero') {
      const res = unlockHero(account, data);
      if (!res.ok) say(res.msg);
      else {
        playSfx('recruit');
        refreshBattleKits();
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'sign') {
      const res = signIn(account, Date.now());
      say(res.msg);
      if (res.ok) ui.playLoot(lootFromPack(res.pack));
      changed(!!res.ok);
      return;
    }
    if (type === 'stipend') {
      const res = claimStipend(account);
      if (!res.ok) say(res.msg);
      else {
        say(`${res.amount} 夜巡币`);
        ui.playLoot([{ kind: 'coin', n: res.amount }]);
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'patrol') {
      const res = claimPatrol(account, Date.now());
      if (!res.ok) say(res.msg);
      else {
        session.patrolBonus = res.coins;
        say(`${res.coins} 夜巡币`);
        ui.playLoot([{ kind: 'coin', n: res.coins }]);
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'quest') {
      const res = claimQuest(account, data);
      if (!res.ok) say(res.msg);
      else {
        say(res.msg);
        const loot = [{ kind: 'coin', n: 30 }];
        if (res.msg && res.msg.includes('兽牙')) loot.push({ kind: 'tooth', n: 1 });
        ui.playLoot(loot);
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'stallFree') {
      const res = stallFree(account);
      say(res.msg);
      if (res.ok) ui.playLoot([{ kind: 'coin', n: 20 }]);
      changed(!!res.ok);
      return;
    }
    if (type === 'stallGear') {
      const res = stallGear(account);
      say(res.msg);
      if (res.ok) ui.playLoot([{ kind: 'gear', n: 1, label: res.msg }]);
      changed(!!res.ok);
      return;
    }
    if (type === 'stallShard') {
      const res = stallShard(account, data);
      say(res.msg);
      if (res.ok) ui.playLoot([{ kind: 'shard', n: res.n, id: res.id }]);
      changed(!!res.ok);
      return;
    }
    if (type === 'sweep') {
      const res = sweepStage(account, data);
      if (!res.ok) say(res.msg);
      else {
        session.sweep = res;
        session.pop = { kind: 'sweep', x: 20, y: 400 };
        settleLoot(res);
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'claimChest') {
      const res = claimChest(account, data.chapter, data.hard, data.stars);
      if (!res.ok) say(res.msg);
      else {
        playSfx('chest');
        if (res.msg) say(res.msg);
        ui.playLoot(res.loot || []);
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'codex') {
      const res = claimCodex(account, data.kind, data.id);
      if (res.ok) ui.playLoot([{ kind: 'coin', n: 10 }]);
      changed(!!res.ok);
      return;
    }
    if (type === 'equip') {
      const res = equipItem(account, data.heroId, data.itemId);
      if (!res.ok) say(res.msg);
      else {
        refreshBattleKits();
        nudgeCard();
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'unequip') {
      const res = unequipItem(account, data.heroId, data.slot);
      if (!res.ok) say(res.msg);
      else {
        refreshBattleKits();
        nudgeCard();
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'enhance') {
      const item = findGear(account, data);
      const res = item ? enhanceItem(account, item) : { ok: false };
      if (!res.ok) say(res.msg);
      else {
        refreshBattleKits();
        nudgeCard();
      }
      changed(!!res.ok);
      return;
    }
    if (type === 'salvage') {
      const res = salvageItem(account, data);
      say(res.msg);
      changed(!!res.ok);
      return;
    }
    if (type === 'rank') {
      session.sub = { name: 'rank' };
      session.pop = null;
      changed(false);
      if (session.flags.leaderboard) {
        platform.leaderboard.list('zhexianshouye.endless', 0, 10).then((res) => {
          session.ranks = res?.entries || [];
          session.rev += 1;
        }).catch(() => {});
      }
    }
  }

  function tweakLineup(hit) {
    const battle = session.battle;
    const inBattle = session.screen === 'battle';
    if (inBattle && battle.phase !== 'dawn') return;
    const list = inBattle ? battle.deploy : account.deployed;
    if (!session.swapId) {
      if (!hit.id) return;
      if (hit.off) {
        const result = toggleDeploy(list, hit.id);
        if (result === 'last') say('场上至少要留一名英雄');
        else {
          session.swapId = null;
          if (inBattle) syncRoster(battle);
        }
        changed(!inBattle && result !== 'last');
        return;
      }
      openHeroCard(hit.id, inBattle ? 'battle' : 'camp');
      changed(false);
      return;
    }
    if (!hit.id) {
      say('点上方要换下的人');
      return;
    }
    replaceDeploy(list, hit.index, session.swapId);
    session.swapId = null;
    if (inBattle) syncRoster(battle);
    changed(!inBattle);
  }

  canvas.addEventListener('pointerup', (event) => {
    unlockAudio();
    if (!lastView || session.busy) return;
    const point = {
      x: (event.clientX - lastView.rect.left - lastView.ox) / lastView.scale,
      y: (event.clientY - lastView.rect.top - lastView.oy) / lastView.scale,
    };
    if (point.y > HALF_H && session.screen !== 'battle') return;
    const battle = session.battle;
    const hits = hitTargets(session.screen === 'battle' ? 'battle' : 'camp', account, battle);
    let best = null;
    let bestD = Infinity;
    for (const hit of hits) {
      const gap = Math.hypot(hit.x - point.x, hit.y - point.y);
      if (gap <= hit.r && gap < bestD) {
        best = hit;
        bestD = gap;
      }
    }
    if (!best) {
      if (session.pop || session.heroCard) {
        session.pop = null;
        session.heroCard = null;
        changed(false);
      }
      return;
    }
    if (best.kind === 'lineup') {
      tweakLineup(best);
      return;
    }
    if (best.kind === 'lamps') {
      session.pop = { kind: 'lamps', x: best.x - 40, y: best.y - 20 };
      changed(false);
      return;
    }
    if (best.kind === 'gate') {
      session.tab = 'wall';
      session.sub = null;
      changed(false);
      return;
    }
    if (best.kind === 'work' && battle) {
      if (battle.phase === 'night') {
        const work = battle.buildings[best.index];
        session.pop = { kind: 'inspect', id: work?.kind, x: best.x, y: best.y };
      } else {
        session.pop = { kind: 'work', index: best.index, x: best.x, y: best.y };
      }
      changed(false);
      return;
    }
    if (best.kind === 'hero') {
      session.pop = { kind: 'inspect', id: best.id, x: best.x, y: best.y };
      changed(false);
    }
  });

  app.addEventListener('pointerdown', (event) => {
    unlockAudio();
    if (session.heroCard && !event.target.closest('.hero-card') && !event.target.closest('.tabs') && !event.target.closest('#pop') && !event.target.closest('#modal')) {
      session.heroCard = null;
      session.rev += 1;
    }
    if (!session.pop) return;
    if (event.target.closest('#pop') || event.target.closest('#modal') || event.target.closest('#night') || event.target.closest('#speed')) return;
    session.pop = null;
    session.rev += 1;
  });

  const FEATURE_HINTS = [
    ['gear', '装备页已解锁：给英雄穿武器、护甲、饰品'],
    ['patrol', '巡逻已解锁：离线也能攒夜巡币'],
    ['sweep', '扫荡已解锁：三星关卡可快速重刷'],
    ['daily3', '每日三事已解锁：完成日常领币和兽牙'],
    ['stall', '货摊已解锁：可买装备和定向英雄碎片'],
    ['talent', '天赋已解锁：三条路线强化全队'],
    ['daily', '每日挑战已解锁：带词缀的额外一关'],
    ['hard', '困难难度已解锁：奖励更好，敌人更强'],
    ['endless', '无尽已解锁：看能守住多少夜'],
  ];

  function checkFeatureHints() {
    for (const [feat, text] of FEATURE_HINTS) {
      const key = `feat:${feat}`;
      if (account.seen.includes(key)) continue;
      if (!unlockedFeature(account, feat)) continue;
      account.seen.push(key);
      say(text);
      persist();
      return; // 一帧只提示一条，避免刷屏
    }
  }

  function harvest() {
    const got = claimAchievements(account);
    if (!got.ids.length) return;
    if (session.flags.achievements) {
      for (const id of got.ids) void platform.achievements.unlock(id);
    }
    say(`成就：${got.msgs[0]}`);
    persist();
  }

  const ctx = canvas.getContext('2d', { alpha: false });
  let idleFrame = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (tickAccount(account, Date.now())) {
      session.rev += 1;
      persist();
    }
    // 成就领取 / 特性提示不依赖每帧触发，降频到约每 0.33 秒一次，减少主线程遍历。
    idleFrame = (idleFrame + 1) % 20;
    if (idleFrame === 0) {
      harvest();
      checkFeatureHints();
    }
    if (session.toast && now > session.toastUntil) {
      session.toast = '';
      session.rev += 1;
    }
    if (session.tipUntil && now > session.tipUntil) {
      session.tipUntil = 0;
      session.rev += 1;
    }
    const battle = session.battle;
    if (battle && !session.busy) {
      const prev = battle.phase;
      const rate = battle.phase === 'night' ? (session.battleSpeed || 1) : 1;
      step(battle, dt * rate);
      drainCues(battle);
      if (prev !== 'result' && battle.phase === 'result') {
        const before = account.endlessBest;
        const frontier = nextOpenStage(account);
        const rewards = settleBattle(account, battle, Math.random, Date.now());
        if (!battle.endless && !battle.daily && battle.result === 'win'
          && frontier.id === battle.stageId && rewards.stars.every(Boolean)) {
          const next = nextStageAfter(battle.stageId);
          if (next) {
            session.chapter = next.chapter;
            session.stageIndex = next.index - 1;
          }
        }
        session.screen = 'result';
        session.sub = null;
        session.pop = null;
        session.heroCard = null;
        settleLoot(rewards);
        if (!battle.endless && battle.result === 'lose') session.tipUntil = performance.now() + 1000;
        if (battle.endless && battle.cleared > before && session.flags.leaderboard) {
          void platform.leaderboard.submit('zhexianshouye.endless', battle.cleared);
        }
        harvest();
        session.rev += 1;
        persist();
      }
    }
    lastView = layout();
    placeChrome(lastView);
    paint(ctx, lastView, session.screen, account, session.battle);
    syncBgm(session.screen, session.battle);
    ui.sync();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  persist();

  // 调试出口仅在本地开发模式暴露；正式提审包不挂载。
  if (import.meta.env.DEV) {
    window.__ZHEXIAN__ = {
      get account() { return account; },
      get session() { return session; },
      startBattle() { return beginRun({ stageId: '1-1' }); },
      startNight() { if (session.battle) return startNight(session.battle); return false; },
      skipNight() {
        const current = session.battle;
        if (!current || current.phase !== 'night') return;
        current.queue = [];
        for (const enemy of current.enemies) enemy.hp = 0;
      },
      give(kind, amount = 100) {
        if (kind === 'coin') account.bank += amount;
        if (kind === 'tooth') account.teeth += amount;
        if (kind === 'stamina') account.stamina = Math.min(STAMINA_MAX, account.stamina + amount);
        session.rev += 1;
        persist();
      },
    };
  }
}

boot().catch((error) => {
  console.error('[城头守夜] 启动失败', error);
  const fallback = document.getElementById('boot-fallback');
  if (fallback) fallback.textContent = '城头守夜没能启动，请刷新后再试';
});
