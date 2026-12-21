// @ts-check
import { restoreDefense, commandRun } from '../systems/run/index.js';
const CAPS = { rescue:1, emergency:1, research:3, predict:1, smelt:2 };
const clone = value => JSON.parse(JSON.stringify(value));
/** Ads never interrupt harvesting or force a decision; an explicit labelled click owns each request. */
export class RewardCoordinator {
  constructor(controller) { this.controller=controller; this.busy=false; this.pending=null; }
  async request(scene) {
    const app=this.controller, run=app.view.run;
    if (!CAPS[scene] || this.busy) return;
    const time=await app.platform.trustedTime();
    if (!time.available) { app.message('无法确认今日次数，请连通营地传讯后再唤请幻象。',true); return; }
    const profile=app.profile, daily=profile.daily.day===time.day ? clone(profile.daily) : {day:time.day,rift:0,ads:{}};
    const count=daily.ads[scene] || 0, total=daily.ads.total || 0;
    if (total>=10 || count>=CAPS[scene]) { app.message('今日该奖励次数已用完。'); return; }
    const allowed=this.allowed(scene,run);
    if (!allowed.ok) { app.message(allowed.message,true); return; }
    const scope=scene==='research'||scene==='smelt'?time.day:run?.id;
    const id=`reward:${scene}:${scope}:${count}`;
    if (profile.receipts.includes(id)) { app.message('本次奖励已发放。'); return; }
    this.busy=true;
    try {
      const receipt=this.pending?.id===id ? this.pending.receipt : await app.platform.showAd(scene,id);
      if (!receipt.ok) { app.message(receipt.message || '幻象未显现，未发放奖励。'); return; }
      this.pending={id,receipt};
      const next=clone(app.profile);
      next.daily=daily; next.daily.ads[scene]=count+1; next.daily.ads.total=total+1;
      let post=()=>{};
      if (scene==='research') {
        if (!next.research) { app.message('研究状态已变化，本次凭据保留，请重试。',true); return; }
        next.research.completesAt=Math.floor(time.now+Math.max(0,next.research.completesAt-time.now)/2);
      } else if (scene==='rescue') {
        const saved=this.rescue(next,app.view.result);
        if (!saved) { app.message('没有可召回的剩余物资。'); return; }
      } else if (scene==='emergency') {
        post=()=>{ run.phase='nodeChoice'; restoreDefense(run); app.view.expedition=null; };
      } else if (scene==='predict') {
        post=()=>commandRun(run,{type:'predict',epoch:run.phaseEpoch},app.catalog);
      } else if (scene==='smelt') {
        // The committed daily smelt counter deterministically rotates actual market offers.
        post=()=>{};
      }
      const committed=await app.repository.commit(next,id);
      if (!committed.ok) { app.message('奖励凭据已保留，纪事未确认，请重试领取。',true); return; }
      app.profile=committed.profile; post();
      if (run) { run.adClaims=run.adClaims || {}; run.adClaims[scene]=true; }
      this.pending=null; app.emit('reward.granted',{scene}); app.message('奖励已领取。');
    } finally { this.busy=false; app.renderUi(); }
  }
  allowed(scene,run) {
    const app=this.controller;
    if (scene==='research') return app.view.screen==='menu'&&app.profile.research ? {ok:true}:{ok:false,message:'请先开始一项研究。'};
    if (scene==='smelt') return app.view.screen==='menu' && app.view.service.smeltReady ? {ok:true}:{ok:false,message:'当前没有可轮换的熔炼目录，不会唤请幻象或消耗次数。'};
    if (!run) return {ok:false,message:'请先开始一趟远行。'};
    if (run.adClaims?.[scene]) return {ok:false,message:'本趟该奖励已领取。'};
    if (scene==='rescue') return app.view.screen==='result'&&app.view.result?.reason!=='extract' ? {ok:true}:{ok:false,message:'仅失败结算可召回一件。'};
    if (scene==='emergency') return app.view.expedition&&['map','nodeChoice','done'].includes(app.view.expedition.stage) ? {ok:true}:{ok:false,message:'请在节点决策时紧急回防。'};
    if (scene==='predict') return ['prepare','relicChoice','incident'].includes(run.phase)&&!run.predictUsed ? {ok:true}:{ok:false,message:'预测只在战前准备可用，不打断采集或撤离窗口。'};
    return {ok:false,message:'奖励入口暂不可用。'};
  }
  rescue(profile,quote) {
    const lost=quote?.lost;
    if (!lost) return false;
    if (lost.treasures?.length) {
      const item=lost.treasures[lost.treasures.length-1];
      const id=typeof item==='string'?item:item.id;
      profile.treasures[id]=(profile.treasures[id] || 0)+1; return true;
    }
    const keys=Object.keys(lost.materials || {}).sort((a,b)=>(lost.materials[b] || 0)-(lost.materials[a] || 0));
    if (!keys.length || !(lost.materials[keys[0]]>0)) return false;
    const key=keys[0], cap=this.controller.view.stats.warehouse;
    const amount=Math.min(lost.materials[key],this.controller.view.stats.stack,Math.max(0,cap-profile.materials[key]));
    if (!amount) return false;
    profile.materials[key]+=amount; return true;
  }
}
