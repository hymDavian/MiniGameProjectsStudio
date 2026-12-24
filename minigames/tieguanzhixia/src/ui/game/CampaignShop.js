// 商店只调用 shared/platform commerce.iap；TapTap 渠道把宝石包转为看广告领取（由渠道 adapter 提供同一接口）。
import { loadJson, saveJson } from '../../core/save.js';
import { platform } from '../../platformHost.js';
const isTaptap=()=>typeof window!=='undefined'&&window.__PM_PLATFORM__==='taptap';
// commerce 成功返回 {ok:true,...原结果}；未绑定/能力缺失返回 {ok:false,reason}，按明确失败抛出。
function requireOk(result, fallback='commerce_unavailable'){
 const errorFrom=(reason)=>{const error=new Error(reason||fallback);error.code=reason||fallback;error.outcomeUnknown=false;return error;};
 if(!result||result.ok===false)throw errorFrom(result&&result.reason);
 return result;
}
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const codes=['crown_gems_60','crown_gems_300','crown_gems_748','crown_gems_1472','crown_gems_3936','crown_ticket_1','crown_ticket_10','crown_title_1','crown_title_2','crown_title_3'];
const exchangeCodes=['crown_ticket_1','crown_ticket_10','crown_title_1','crown_title_2','crown_title_3'];
const makeRequest=()=> 'crown_exchange_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,12);
const assetNames={gem:'宝石',draw_ticket:'招募券',hero_fragment:'熟悉碎片',monthly_card:'月卡',title_gilded:'称号·金冠领主',title_azure:'称号·苍蓝军旗',title_legate:'称号·铁冠使节'};
const amounts=items=>(items||[]).map(x=>String(Number(x.amount)||0)+(assetNames[x.key]||'道具')).join('、');
function orderText(o){
 if(o.status==='delivered')return '已到账';
 if(o.status==='review')return '需要核验，请查询原订单';
 if(o.paymentExpired||o.status==='unpaid')return '支付有效期已结束，仍可查询原订单';
 if(o.confirmationStatus==='paid')return '已付款，到账处理中';
 if(o.confirmationError||o.confirmationStatus==='unknown')return '查询暂未确认，请保留原订单';
 if(o.paymentStarted===false)return '尚未支付，可从原商品继续';
 return '已发起支付，结果待确认';
}
function detailText(code){
 if(/^crown_gems_/.test(code))return isTaptap()?'宝石包在 TapTap 渠道通过完整观看激励视频领取，档位越高需要累计观看的次数越多；宝石可兑换招募券与称号，也能在战场用 47 宝石换 1 次国王令。通关不依赖宝石。':'宝石存放在服务器，可兑换招募券与称号，也能在战场用 47 宝石换 1 次国王令。通关不依赖宝石。';
 if(code==='crown_ticket_1'||code==='crown_ticket_10')return '招募券用于「招募」页签的卡池：单抽 1 张、十连 10 张，第 60 抽必出史诗英雄。';
 if(/^crown_title_/.test(code))return '称号只在展示位出现，不提供任何战力加成。';
 return isTaptap()?'宝石与奖励保存在本机军需，随 TapTap 云存档同步；结果可在「订单」页签查询。':'扣除与到账都由服务器处理，结果可在「订单」页签查询。';
}
const costGems=item=>Math.max(0,(item.costs||[]).reduce((sum,x)=>sum+(x.kind==='currency'&&x.key==='gem'?(Number(x.amount)||0):0),0));
// 超时/网络类结果未知，保留原请求号；本机军需/服务器明确拒绝才清掉待确认。
const UNKNOWN_FAIL={TIMEOUT:1,NETWORK_ERROR:1,REQUEST_FAILED:1,RESPONSE_INVALID:1};
function exchangeFailText(code){
 const c=String(code||'').toUpperCase();
 if(/INSUFFICIENT|NOT_ENOUGH|BALANCE/.test(c))return '宝石不足，本次没有扣款。';
 if(/NOT_OWNED|UNAVAILABLE|DISABLED|NOT_FOUND/.test(c))return '这个兑换当前不可用，本次没有扣款。';
 if(/LIMIT|MAX|EXCEED|OWNED/.test(c))return '已达到持有上限，本次没有扣款。';
 if(/IDENTITY|AUTH|SESSION|TOKEN/.test(c))return '账户身份校验失败，请刷新军需后再试，本次没有扣款。';
 return (isTaptap()?'本机军需未接受这次兑换':'服务器未接受这次兑换')+'，本次没有扣款。';
}
export class CampaignShop {
 constructor(owner){this.owner=owner;this.service=null;this.catalog=[];this.orders=[];this.busy=false;this.ready=false;this.note='商店正在准备；连接失败不影响免费战役。';this.account='';this.pending=null;this.pendingKey='';this.nativeUserId='';this.orderPage=0;this.orderSize=3;this.selected='';this.detailEl=null;this.sig={};this.tap=isTaptap();this.segment={};}
 handles(type,b){
  if(!['shop-connect','buy','exchange','shop-recover','exchange-recover','shop-orders-prev','shop-orders-next','shop-detail','shop-detail-close','shop-detail-keep'].includes(type))return false;
  if(type==='shop-detail'){this.selected=b.dataset.code||'';this.owner.render();return true;}
  if(type==='shop-detail-close'){this.selected='';this.owner.render();return true;}
  if(type==='shop-detail-keep')return true;
  if(type==='shop-orders-prev'){this.orderPage=Math.max(0,this.orderPage-1);this.owner.render();return true;}
  if(type==='shop-orders-next'){this.orderPage+=1;this.owner.render();return true;}
  if(type==='shop-connect'){this.start();return true;}
  if(type==='shop-recover'){this.recoverOrder(b.dataset.order);return true;}
  if(type==='exchange-recover'){this.exchange(true);return true;}
  if(type==='exchange-abandon'){this.owner.confirm('放弃未确认的兑换','只清除本机保留的这次请求号，不会重试扣款。若上次已到账，宝石已扣、券已发，不会重复。',()=>{this.pending=null;saveJson(this.pendingKey,null);this.note='已放弃上次未确认的兑换，可以重新选择兑换。';this.owner.render();});return true;}
  const item=this.catalog.find(x=>x.code===b.dataset.code);if(!item)return true;
  if(type==='buy')this.tap?this.owner.confirm('观看广告领取',(()=>{const seg=this.adSegments(item);const need=seg.total>1?`需要完整观看 ${seg.total} 次激励视频（当前 ${seg.done}/${seg.total}）；`:'完整观看激励视频后';return item.name+'；'+need+'到账 '+amounts(item.rewards)+'。取消不会播放广告，也不会发放奖励。';})(),()=>this.purchase(item.code)):this.owner.confirm('确认购买',item.name+'；价格 '+item.price+'；到账内容 '+amounts(item.rewards)+'。取消不会发起本次购买。',()=>this.purchase(item.code));
  else {
   if(this.pending){this.note='先恢复上一次兑换，不另建扣款请求。';this.owner.render();return true;}
   const needGems=costGems(item),haveGems=this.amount('currency','gem');
   if(this.ready&&item.kind!=='sku'&&needGems>haveGems){this.note='宝石不足：兑换「'+item.name+'」需要 '+needGems+' 宝石，当前 '+haveGems+'，还差 '+(needGems-haveGems)+'。本次没有提交兑换。';this.owner.render();return true;}
   this.owner.confirm('确认兑换',amounts(item.costs)+' → '+amounts(item.rewards)+'。券可在「招募」页签抽卡用；不需要兑换也能正常通关。',()=>this.exchange(false,item.code));
  }
  return true;
 }
 async start(){
  if(this.busy||this.owner.destroyed)return;this.busy=true;this.note=this.tap?'正在读取本机军需与记录。':'正在读取服务器商品、余额与原订单。';this.owner.render();
  try{
   this.service=platform.commerce&&platform.commerce.iap;
   if(!this.service)throw new Error('commerce_iap_unavailable');
   await requireOk(await this.service.start());
   if(this.owner.destroyed){void this.service.disconnect().catch(()=>{});return;}
   // shared/platform 的 user() 是异步；233 未登录/用户信息不可用时可能没有 uid（或 user() 失败），
   // 不阻断军需读取，交给 syncAccount 回落到 assetSession.uid。
   let user=null;
   try{user=requireOk(await this.service.user());}catch(_){user=null;}
   this.nativeUserId=user&&user.uid||'';this.syncAccount();
   const [catalog,wallet]=await Promise.all([this.service.catalog(),this.service.wallet()]);
   requireOk(catalog,'iap_catalog_unavailable');requireOk(wallet,'iap_wallet_unavailable');
   this.catalog=(catalog.items||[]).filter(x=>codes.includes(x.code));this.owner.wallet=wallet;this.ready=true;this.segment={};
   await this.readOrders();
   this.note=this.pending?'已连接；请恢复上次兑换，原请求不会重复扣款。':(this.tap?'军需已连接：宝石包可看广告领取，奖励随云存档同步。':'商店已连接：购买到账与兑换均由服务器处理。');
  }catch(_){this.ready=false;this.note=this.tap?'军需暂未连接，请重试；免费单机关卡、装备与成长不受影响。':'商店暂未连接，请重试；正式购买需在乐园内完成，免费单机关卡不受影响。';}
  finally{this.busy=false;this.owner.render();}
 }
 syncAccount(){
  const assetUser=this.owner.assetSession&&this.owner.assetSession.uid;
  this.owner.assetAccountMatches=Boolean(assetUser)&&(!this.nativeUserId||this.nativeUserId===assetUser);
  const account=this.nativeUserId||assetUser||'';if(account===this.account&&this.pendingKey)return;
  this.account=account;this.pendingKey=account?'commerceExchange:'+account:'';
  // 只保存账号隔离的兑换意图，不存余额、SID、订单原始回包或付费权益。
  const pending=this.pendingKey?loadJson(this.pendingKey,null):null;
  this.pending=pending&&exchangeCodes.includes(pending.code)&&/^[A-Za-z0-9_-]{16,80}$/.test(pending.requestId)?{code:pending.code,requestId:pending.requestId}:null;
 }
 async readOrders(){
  if(!this.service)return;try{const result=requireOk(await this.service.orders());if(this.owner.destroyed)return;this.orders=(result.items||[]).slice().sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));this.orderError=false;}
  catch(_){this.orderError=true;}
 }
 async refreshWallet(){const wallet=requireOk(await this.service.wallet());if(!this.owner.destroyed)this.owner.wallet=wallet;}
 async purchase(code){
  if(!this.service||!this.ready||this.busy)return;const item=this.catalog.find(x=>x.code===code);
  this.busy=true;this.note=this.tap?'正在打开激励视频，请完整观看后领取。':'正在处理本次购买，请勿重复点击。';this.owner.render();
  try{
   const result=requireOk(await this.service.purchase(code));
   if(this.owner.destroyed)return;
   if(result.segment)this.segment[code]={done:result.segment.done,total:result.segment.total};
   if(result.delivered){delete this.segment[code];this.note=this.tap?'广告已看完，奖励已到账。':(result.mocked?'测试购买已到账，仅为测试资产，不代表真实支付。':'购买已由服务器确认到账。');try{await this.refreshWallet();}catch(_){this.note=this.tap?'奖励已到账，余额刷新暂未成功；请刷新军需，不要重复领取。':'服务器已确认到账，余额刷新暂未成功；请刷新军需，不要重复购买。';}}
   else if(result.segment&&!result.cancelled){const{done,total}=result.segment;this.note=this.tap?`已看完第 ${done}/${total} 段，继续完整观看可领取 ${amounts(item?item.rewards:[])}。`:'购买结果尚未确认，请查询原订单，不要重复支付。';if(result.assets)this.owner.wallet=result.assets;}
   else if(result.cancelled)this.note=this.tap?'未完整观看广告，本次没有计入进度；可以重新点击同一商品。':'已取消本次购买，未发起支付；可以重新点击同一商品。';
   else if(result.order)this.note=orderText(result.order)+'；只查询原订单，不会自动重新购买。';
   else this.note='购买结果尚未确认，请查询原订单，不要重复支付。';
   if(result.order)this.rememberOrder(result.order);
   await this.readOrders();
  }catch(error){
   this.note=this.tap?(error&&error.orderId?'本次领取结果待确认，请查询原记录；不会重复发放奖励。':'领取暂未完成，请刷新军需后重试；不会重复发放奖励。'):(error&&error.orderId?'本次购买结果待确认，请查询原订单；不会自动再次支付。':'购买暂未完成，请刷新商店或查询原订单；不会自动再次支付。');
   if(error&&error.orderId){try{this.rememberOrder(requireOk(await this.service.order(error.orderId)));}catch(_){/* 原记录仍由本机军需/托管SDK保留；刷新时重新读取列表。 */}}
  }finally{this.busy=false;this.owner.render();}
 }
 rememberOrder(order){if(!order||!order.cpOrderId)return;const at=this.orders.findIndex(x=>x.cpOrderId===order.cpOrderId);if(at>=0)this.orders[at]=order;else this.orders.unshift(order);}
 async recoverOrder(id){
  if(!this.service||!id||this.busy)return;this.busy=true;this.note=this.tap?'正在核验原领取记录，不会重复发放奖励。':'正在核验原订单，不会新建订单或发起支付。';this.owner.render();
  try{const result=requireOk(await this.service.recover(id));if(this.owner.destroyed)return;if(result.order)this.rememberOrder(result.order);this.note=result.delivered?(this.tap?'原记录已确认到账。':'原订单已由服务器确认到账。'):result.order?orderText(result.order):'原记录暂未确认，稍后可再次查询。';if(result.delivered){try{await this.refreshWallet();}catch(_){this.note=this.tap?'原记录已到账，余额刷新暂未成功；不要重复领取。':'原订单已到账，余额刷新暂未成功；不要重复支付。';}}await this.readOrders();}
  catch(_){this.note=this.tap?'原记录查询暂未完成，请稍后再次查询；不会重复发放奖励。':'原订单查询暂未完成，原订单保留；请稍后再次查询，不要重复支付。';}
  finally{this.busy=false;this.owner.render();}
 }
 async exchange(recover,code){
  if(!this.service||!this.ready||this.busy)return;
  if(!recover){
   if(this.pending){this.note='先恢复上一次兑换。';this.owner.render();return;}
   if(!this.pendingKey||!exchangeCodes.includes(code)){this.note='账户准备尚未完成，未提交兑换。';this.owner.render();return;}
   this.pending={code,requestId:makeRequest()};
   if(!saveJson(this.pendingKey,this.pending)){this.pending=null;this.note='无法保存兑换意图，未提交扣款。';this.owner.render();return;}
  }
  if(!this.pending)return;const original={...this.pending};this.busy=true;this.note='正在核验同一次兑换，请勿重复提交。';this.owner.render();
  try{
   // 断线恢复仍使用同一配方和请求号；服务端原子扣宝石并发券，不自行加减余额。
   const snapshot=requireOk(await this.service.exchange(original.code,original.requestId));
   this.pending=null;saveJson(this.pendingKey,null);
   if(snapshot&&Array.isArray(snapshot.items))this.owner.wallet={revision:Number(snapshot.revision)||0,items:snapshot.items};
   this.note=this.tap?'兑换已完成，奖励已到账。':'兑换已由服务器确认到账。';
   try{await this.refreshWallet();}catch(_){if(!(snapshot&&Array.isArray(snapshot.items)))this.note=this.tap?'兑换已完成，余额刷新暂未成功；请刷新军需，不要重复兑换。':'兑换已确认，余额刷新暂未成功；请刷新军需，不要重复兑换。';}
  }catch(error){
   const code=String(error&&error.code||'');
   // 结果未知才保留原请求；本机军需/服务器明确拒绝时清掉待确认，玩家可以继续兑换，不会被锁住。
   if(!code||UNKNOWN_FAIL[code])this.note='兑换结果待确认：连接中断时原请求可能仍在处理，可点「恢复上次兑换」查询同一次请求，不要另外兑换。';
   else{this.pending=null;saveJson(this.pendingKey,null);this.note=exchangeFailText(code)+'（如已扣宝石，请刷新军需查看余额。）';}
   if(typeof console!=='undefined'&&console.warn)console.warn('[shop] exchange failed:',code||'NO_CODE');
  }
  finally{this.busy=false;this.owner.render();}
 }
 render(catalogHost,ordersHost){
  if(!catalogHost||!ordersHost||this.owner.destroyed)return;
  const busy=this.busy||this.owner.busy;
  const tile=item=>`<button type="button" class="ce-tile${this.selected===item.code?' is-active':''}" data-commerce="shop-detail" data-code="${esc(item.code)}"><b>${esc(item.name)}</b><span class="ce-tile-sub">${item.kind==='sku'?(this.tap?this.adLabel(item):'价格 '+esc(item.price)):'消耗 '+esc(amounts(item.costs))}</span><i class="ce-tile-tag">${item.kind==='sku'?(this.tap?'点开领取':'点开购买'):'点开兑换'}</i></button>`;
  const catalogHtml=`<div class="ce-shop" id="campaign-shop"><p class="cc-line" data-shop-wallet></p><p class="cc-hint" data-shop-status role="status"></p>`
   +`<div class="cc-actions"><button type="button" data-commerce="shop-connect" ${busy?'disabled':''}>${this.tap?'刷新军需与记录':'刷新商品与原订单'}</button>${this.pending?'<button type="button" data-commerce="exchange-recover" '+(busy?'disabled':'')+'>恢复上次兑换</button><button type="button" data-commerce="exchange-abandon" '+(busy?'disabled':'')+'>放弃未确认的兑换</button>':''}</div>`
   +'<p class="cc-hint">'+(this.tap?'宝石不是通关必需；宝石包通过完整观看激励视频领取，高档位需累计多次观看；招募券在「招募」页签抽卡用，称号只做展示。余额与奖励保存在本机军需并随云存档同步。':'宝石不是通关必需；招募券在「招募」页签抽卡用，称号只做展示。点方块看详情再决定，余额与到账以服务器为准。')+'</p>'
   +`<p class="cc-line">宝石包</p><div class="cc-grid ce-shop-grid">${this.catalog.filter(x=>x.kind==='sku').map(tile).join('')||'<p class="cc-hint">'+(this.tap?'尚未取得可领取的宝石包。':'尚未取得可购买的服务器商品。')+'</p>'}</div>`
   +`<p class="cc-line">宝石兑换</p><div class="cc-grid ce-shop-grid">${this.catalog.filter(x=>x.kind==='exchange').map(tile).join('')||'<p class="cc-hint">尚未取得兑换配方。</p>'}</div></div>`;
  const pages=Math.max(1,Math.ceil(this.orders.length/this.orderSize));
  if(this.orderPage>pages-1)this.orderPage=pages-1;
  const rows=this.orders.slice(this.orderPage*this.orderSize,this.orderPage*this.orderSize+this.orderSize).map(o=>`<div class="ce-item"><b>${esc(o.productName||'原商品')}</b><p>${esc(orderText(o))}</p><button type="button" data-commerce="shop-recover" data-order="${esc(o.cpOrderId)}" ${busy?'disabled':''}>${this.tap?'查询这笔记录':'查询这笔订单'}</button></div>`).join('');
  const ordersHtml=`<p class="cc-line">${this.tap?'最近领取记录':'最近订单'} ${this.orders.length} 笔</p>`
   +(rows||'<p class="cc-hint">'+(this.tap?'暂无领取记录。':'暂无服务器订单记录。')+'</p>')
   +(pages>1?`<div class="cc-pager"><button type="button" class="cc-pager-btn" data-commerce="shop-orders-prev" ${this.orderPage===0?'disabled':''}>\u2039</button><span class="cc-pager-info">${this.tap?'记录':'订单'} ${this.orderPage+1}/${pages}</span><button type="button" class="cc-pager-btn" data-commerce="shop-orders-next" ${this.orderPage>=pages-1?'disabled':''}>\u203a</button></div>`:'')
   +(this.orderError?'<p class="cc-hint">记录列表刷新暂未成功，已显示的原记录保留，可再次刷新查询。</p>':'');
  if(this.sig.catalog!==catalogHtml){const page=catalogHost.closest?catalogHost.closest('.cc-page'):null;const top=page?page.scrollTop:0;catalogHost.innerHTML=catalogHtml;this.sig.catalog=catalogHtml;if(page)page.scrollTop=top;}
  this.renderDetail(busy);
  if(this.sig.orders!==ordersHtml){ordersHost.innerHTML=ordersHtml;this.sig.orders=ordersHtml;}
  const items=this.ready&&this.owner.wallet&&this.owner.wallet.items;
  const walletEl=catalogHost.querySelector('[data-shop-wallet]');
  if(walletEl)walletEl.textContent=items?'宝石 '+this.amount('currency','gem')+' · 招募券 '+this.amount('item','draw_ticket'):'余额尚未取得';
  const statusEl=catalogHost.querySelector('[data-shop-status]');
  if(statusEl)statusEl.textContent=this.note;
 }
 // 商品详情层挂在军需面板内并用固定定位：不被页签滚动区裁切，切走页签时一起隐藏。
 detailNode(){if(this.detailEl&&this.detailEl.parentNode)return this.detailEl;const host=this.owner.hall||this.owner.root||document.body;const el=document.createElement('div');el.className='ce-shop-detail';el.hidden=true;el.setAttribute('data-commerce','shop-detail-close');el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');host.appendChild(el);this.detailEl=el;return el;}
 renderDetail(busy){
  if(this.selected&&!this.catalog.some(x=>x.code===this.selected))this.selected='';
  const el=this.detailNode();const item=this.catalog.find(x=>x.code===this.selected);
  if(!item){if(!el.hidden)el.hidden=true;return;}
  const needGems=costGems(item),haveGems=this.amount('currency','gem');
  const shortGems=item.kind==='exchange'&&this.ready?Math.max(0,needGems-haveGems):0;
  const off=busy||!this.ready||(item.kind==='exchange'&&(!this.account||this.pending||shortGems>0));
  const seg=this.tap&&item.kind==='sku'?this.adSegments(item):null;
  const adWay=seg?(seg.total>1?`获取方式：完整观看激励视频 ${seg.done}/${seg.total} 次`:'获取方式：完整观看激励视频'):'';
  const adBtn=seg?(seg.total>1?(seg.done>0?'继续看广告（'+seg.done+'/'+seg.total+'）':'看广告（1/'+seg.total+'）'):'观看广告领取'):'';
  const html=`<div class="ce-shop-detail-card" data-commerce="shop-detail-keep"><h3>${esc(item.name)}</h3>`
   +`<p class="cc-line">${item.kind==='sku'?(this.tap?adWay:'价格 '+esc(item.price)):'消耗 '+esc(amounts(item.costs))}</p>`
   +`<p class="cc-line">获得：${esc(amounts(item.rewards))}</p>`
   +`<p class="cc-hint">${esc(detailText(item.code))}</p>`
   +`<p class="cc-hint">${esc(this.note)}</p>`
   +(shortGems>0?`<p class="cc-hint">宝石不足：需要 ${needGems} 宝石，当前 ${haveGems}，还差 ${shortGems}。</p>`:'')
   +`<div class="cc-actions"><button type="button" class="ce-shop-action" data-commerce="${item.kind==='sku'?'buy':'exchange'}" data-code="${esc(item.code)}" ${off?'disabled':''}>${item.kind==='sku'?(this.tap?adBtn:'购买'):'兑换'}</button>`
   +`<button type="button" data-commerce="shop-detail-close">关闭</button></div></div>`;
  if(this.sig.detail!==html){el.innerHTML=html;this.sig.detail=html;}
  el.hidden=false;
 }
 amount(kind,key){const item=this.owner.wallet&&this.owner.wallet.items&&this.owner.wallet.items.find(x=>x.kind===kind&&x.key===key);return item?Math.max(0,Number(item.amount)||0):0;}
 // TapTap 宝石包分段广告：返回当前已看段数与总段数；本地缓存优先，回落到目录下发的进度。
 adSegments(item){const total=Math.max(1,Number(item.adWatches)||1);const cached=this.segment[item.code];const done=Math.max(0,Math.min(total,cached?Number(cached.done)||0:Number(item.adDone)||0));return{done,total};}
 adLabel(item){if(!this.tap||item.kind!=='sku')return '';const{done,total}=this.adSegments(item);return total>1?`看广告 ${done}/${total} 次`:'观看广告领取';}
 destroy(){if(this.service&&typeof this.service.disconnect==='function'){try{void this.service.disconnect().catch(()=>{});}catch(_){/* 渠道断开失败不影响销毁 */}}}
}
