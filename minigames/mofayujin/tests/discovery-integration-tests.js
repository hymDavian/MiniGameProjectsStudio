import { createProfile, deriveCodex } from '../src/systems/home/index.js';
import { observeRunDiscoveries, observeRoomDiscovery, observeHomeDiscovery, observeSettlementDiscoveries } from '../src/app/codexDiscovery.js';

/** Event bridge unit tests; fixtures are not runtime or player-operation evidence. */
export function runDiscoveryIntegrationTests(catalog) {
  const results=[];
  const test=(name,fn)=>{try{fn();results.push({name,ok:true});}catch(error){results.push({name,ok:false,error:error.message});}};
  const assert=(condition,message)=>{if(!condition)throw Error(message);};
  const makeRun=()=>({pointId:'ruins',hero:{id:'mage'},enemies:[],towers:[],modules:[],affixes:[],offers:[],relics:[],incident:null,seen:[]});
  test('Opening a menu does not discover the whole catalog',()=>{
    const p=createProfile(); const old=JSON.stringify(p);
    deriveCodex(p,catalog); assert(JSON.stringify(p)===old,'read-only view');
  });
  test('Only actual spawned kinds and published relic offers are encountered',()=>{
    const run=makeRun(); run.enemies=[{id:'1',kind:'bone_walker'}];run.offers=[catalog.relics[0].id];
    observeRunDiscoveries(run,catalog); const count=deriveCodex({...createProfile(),progress:{...createProfile().progress,seen:run.seen}},catalog).count;
    assert(count===4,'point+hero+one actual enemy+one offer');
    observeRunDiscoveries(run,catalog); assert(run.seen.length===4,'repeat frame is idempotent');
    run.enemies.push({id:'2',kind:'bone_walker'});observeRunDiscoveries(run,catalog);assert(run.seen.length===4,'instances do not multiply kinds');
  });
  test('A real room content ID is recorded but hidden alternatives are not',()=>{
    const run=makeRun(); const room=catalog.rooms.events[0];
    observeRoomDiscovery(run,{type:'event',contentId:room.id},catalog);
    assert(run.seen.length===1,'only selected content');
    observeRoomDiscovery(run,{type:'event',contentId:'missing-content'},catalog);assert(run.seen.length===1,'unknown rejected');
  });
  test('Successful home commands add only their own permanent discovery',()=>{
    const p=createProfile(); const next=observeHomeDiscovery(p,{type:'building',id:'workshop'},catalog);
    assert(next.progress.seen.length===p.progress.seen.length+1,'one facility');
    assert(p.progress.seen.length===0,'source unmodified');
    const read=observeHomeDiscovery(next,{type:'research',id:'ringCapacity'},catalog);
    assert(read.progress.seen.length===next.progress.seen.length,'research levels are not extra entries');
  });
  test('Brought-back physical loot, not pending preview, becomes permanent',()=>{
    const p=createProfile();
    const next=observeSettlementDiscoveries(p,{treasures:['item_treasure_01'],blueprints:['书库遗志'],tokens:[]},catalog);
    assert(next.progress.seen.length===2,'two real loot definitions');
    const again=observeSettlementDiscoveries(next,{treasures:['item_treasure_01'],blueprints:['书库遗志'],tokens:[]},catalog);
    assert(again.progress.seen.length===2,'same physical definitions deduplicate');
  });
  return {ok:results.every(item=>item.ok),total:results.length,results};
}
