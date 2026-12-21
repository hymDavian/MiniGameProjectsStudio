import { discover, discoverProfile } from '../systems/codex/index.js';

const observed = new WeakMap();
/** Record an actual encounter only; this never iterates the unseen catalog to award progress. */
export function observeRunDiscoveries(run, catalog) {
  if (!run) return;
  let keys=observed.get(run);
  if (!keys) {keys=new Set();observed.set(run,keys);}
  const record=(category,id)=>{
    if (typeof id!=='string' || keys.has(category+':'+id)) return;
    const result=discover(run,category,id,catalog);
    if (result.ok) keys.add(category+':'+id);
  };
  record('point',run.pointId); record('hero',run.hero.id);
  for (const enemy of run.enemies) record('enemy',enemy.kind);
  for (const tower of run.towers) {
    record('tower',tower.kind);
    if (tower.moduleId) {
      const module=run.modules.find(item=>item.id===tower.moduleId);
      if (module) record('module',module.kind);
    }
  }
  for (const id of run.affixes) record('affix',typeof id==='string'?id:id.id);
  for (const id of [...run.offers,...run.relics]) record('relic',typeof id==='string'?id:id.id);
  if (run.incident) record('incident',run.incident.id);
}
export function observeRoomDiscovery(run,room,catalog) {
  if (!room || !room.contentId) return;
  const category=room.type==='event'?'roomEvent':room.type;
  if (['roomEvent','chest','merchant','trap'].includes(category)) discover(run,category,room.contentId,catalog);
}
/** Only invoked on a successful permanent transaction; viewing cards does not discover them. */
export function observeHomeDiscovery(profile,command,catalog) {
  const category={building:'building',craft:'module',recruit:'hero',selectHero:'hero',unlock:'point'}[command.type];
  return category?discoverProfile(profile,category,command.id,catalog):profile;
}
/** Physical loot is discovered after successful settlement, not by previews of hidden rewards. */
export function observeSettlementDiscoveries(profile,quote,catalog) {
  let next=profile;
  for (const item of quote.treasures || []) next=discoverProfile(next,'treasure',typeof item==='string'?item:item.kind || item.id,catalog);
  for (const item of quote.blueprints || []) next=discoverProfile(next,'blueprint',typeof item==='string'?item:item.id,catalog);
  for (const token of quote.tokens || []) if (token.type==='recruit') next=discoverProfile(next,'hero',token.heroId,catalog);
  return next;
}
