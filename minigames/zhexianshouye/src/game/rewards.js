import {
  doubleRewards,
  doubleSign,
  doubleSweep,
  videoRecruit,
  videoStamina,
  videoStipend,
  stallRefresh,
  stallVideo,
} from './account.js';
import { instantSortie, rogueReroll } from './sim.js';

/** 激励视频只有 ok 为 true 才发奖。 */
export function grant(ctx) {
  const { placement, result, battle, account, session, now = Date.now(), rng = Math.random } = ctx;
  if (!result || result.ok !== true || !account) return false;

  if (placement === 'revive') {
    if (!battle) return false;
    return instantSortie(battle);
  }
  if (placement === 'double') {
    return doubleRewards(account, battle);
  }
  if (placement === 'sweep') {
    return doubleSweep(account, session?.sweep);
  }
  if (placement === 'stamina') {
    return videoStamina(account, now);
  }
  if (placement === 'stipend') {
    return videoStipend(account) !== false;
  }
  if (placement === 'recruit') {
    const pulled = videoRecruit(account, rng);
    if (!pulled.ok) return false;
    if (session) {
      session.toast = pulled.msg;
      session.recruitResult = pulled;
    }
    return true;
  }
  if (placement === 'sign') {
    return doubleSign(account, account.day?.signReward, now);
  }
  if (placement === 'patrol') {
    const pending = session?.patrolBonus;
    if (!pending || account.day.ads.patrol >= 2) return false;
    account.bank += pending;
    account.day.ads.patrol += 1;
    session.patrolBonus = 0;
    return true;
  }
  if (placement === 'stall') {
    const sold = stallVideo(account, rng, now);
    if (!sold.ok) return false;
    if (session) session.toast = sold.msg;
    return true;
  }
  if (placement === 'stallRefresh') {
    const refreshed = stallRefresh(account, rng);
    if (!refreshed.ok) return false;
    if (session) session.toast = refreshed.msg;
    return true;
  }
  if (placement === 'rogue_reroll') {
    if (!battle || (battle.rogueAds?.reroll || 0) >= 2) return false;
    battle.rogueAds.reroll = (battle.rogueAds?.reroll || 0) + 1;
    rogueReroll(battle);
    return true;
  }
  if (placement === 'rogue_pick2') {
    if (!battle || battle.roguePick2 || !battle.rogueOffers?.length || (battle.rogueAds?.pick2 || 0) >= 1) return false;
    battle.rogueAds.pick2 = (battle.rogueAds?.pick2 || 0) + 1;
    battle.roguePick2 = true;
    return true;
  }
  return false;
}
