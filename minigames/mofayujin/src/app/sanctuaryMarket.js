// Sanctuary exchanges grant discovery credentials only, never permanent relic stats.
export const MARKET_COST = Object.freeze({crystal:20,treasure:1});
const IDS=['ember_crown','long_clock','citadel_core','phoenix_ember'];
function hash(text) {let n=2166136261;for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619);return n>>>0;}
export function marketOffers(profile,catalog,day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return [];
  const pool=IDS.filter(id=>!profile.progress.relicUnlocks.includes(id));
  if (!pool.length) return [];
  const refresh=profile.daily.day===day ? profile.daily.ads.smelt || 0 : 0;
  const start=(hash(day)+refresh)%pool.length;
  return Array.from({length:Math.min(3,pool.length)},(_,i)=>{
    const id=pool[(start+i)%pool.length],definition=catalog.relics.find(item=>item.id===id);
    return {id,definition,cost:MARKET_COST,available:profile.materials.crystal>=20&&Object.values(profile.treasures || {}).some(n=>n>0)};
  });
}
export function exchangeCredential(profile,catalog,day,id) {
  const offer=marketOffers(profile,catalog,day).find(item=>item.id===id);
  if (!offer || !offer.available) return {ok:false,message:'当前兑换条件不足，或该遗物已解锁。'};
  const treasure=Object.keys(profile.treasures).sort().find(key=>profile.treasures[key]>0);
  if (!treasure) return {ok:false,message:'需要一件带回的宝物。'};
  const next=JSON.parse(JSON.stringify(profile));
  next.materials.crystal-=20; next.treasures[treasure]-=1;
  next.progress.donations[id]=(next.progress.donations[id] || 0)+1;
  return {ok:true,profile:next,message:'已熔炼宝物换得圣所凭证，可捐献解锁遗物。'};
}
