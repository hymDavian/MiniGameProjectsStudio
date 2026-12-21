import { registerPreviewSelfTestAdapter, emitPreviewSelfTestEvent } from '../runtime/selfTestAdapter.js';
import { getEmberState } from '../app/emberState.js';
import { observeScene, isVisible, visibleScenePortals } from '../app/sceneObservation.js';
const controller = () => getEmberState().controller;
const run = () => controller()?.view.run;
const visible = isVisible;
const count = selector => Array.from(document.querySelectorAll(selector)).filter(visible).length;
function sceneIntegration() {
  const state = getEmberState(), actual = observeScene();
  const consumer = state.assets?.consumerScene;
  return {
    ...actual,
    placeholderCount: count('[data-pm-preview-placeholder]'),
    primaryButtonCount: state.entered ? count(controller()?.view.tab==='hub' ? '[data-ui-id="prepare-tab"]' : '[data-ui-id="start-run"]') : actual.primaryButtonCount,
    consumerSceneId: consumer?.sceneId || '', consumerSceneRevision: consumer?.sceneRevision || 0, consumerNodeCount: consumer?.nodeCount || 0,
  };
}
function battleSurface() {
  const app=controller(), active=run(), snapshot=active?.sceneData;
  const nodes=snapshot?.document?.nodes || [];
  const assets=getEmberState().assets;
  const enemies=(active?.enemies || []).filter(enemy=>enemy.hp>0);
  return {sceneId:snapshot?.sceneId || '',sceneRevision:snapshot?.sceneRevision || 0,nodeCount:nodes.length,
    groundNodes:nodes.filter(node=>node.gameplay?.tags?.includes('battle-ground')).length,
    atmosphereId:active?.background?.imageId || '',
    loadedGround:!!active && !!assets?.byId?.['ground_board_'+active.pointId] && !!assets.image('ground_board_'+active.pointId),
    activeEnemies:enemies.length,
    firstEnemyX:Math.round(enemies[0]?.x || 0),firstEnemyY:Math.round(enemies[0]?.y || 0),
    canvasVisible:!!app?.renderer?.canvas && visible(app.renderer.canvas)};
}
function homeLayout() {
  const root=document.querySelector('.em-home-screen'),safe=document.querySelector('.ember-ui .em-safe');
  if(!root || !safe)return {page:'',illegalScrollCount:0,smallControlCount:0,clippedControlCount:0,imageErrorCount:0,imagePendingCount:0,measurementTruncated:false};
  const bounds=safe.getBoundingClientRect(),nodes=Array.from(root.querySelectorAll('*')).slice(0,3000);
  const shown=element=>isVisible(element) && element.getClientRects().length && !element.closest('[hidden],[aria-hidden="true"]');
  const outside=(r,b)=>r.left<b.left-1 || r.right>b.right+1 || r.top<b.top-1 || r.bottom>b.bottom+1;
  const illegal=[],small=[],clipped=[];
  for(const element of nodes){
    if(!shown(element))continue;
    const style=getComputedStyle(element);
    if(/^(auto|scroll|overlay)$/.test(style.overflowY) && element.scrollHeight>element.clientHeight+1 && !element.matches('[data-scroll-kind="inventory"],[data-scroll-kind="narrative"]'))illegal.push(element);
    if(!element.matches('button,input,select,a[href]'))continue;
    const r=element.getBoundingClientRect();
    if(r.width<44 || r.height<44)small.push(element);
    if(element.closest('[data-scroll-kind="inventory"],[data-scroll-kind="narrative"]'))continue;
    let clippedBy=outside(r,bounds);
    for(let parent=element.parentElement;parent && parent!==root;parent=parent.parentElement){
      const css=getComputedStyle(parent),b=parent.getBoundingClientRect();
      if(/hidden|clip/.test(css.overflowX) && (r.left<b.left-1 || r.right>b.right+1))clippedBy=true;
      if(/hidden|clip/.test(css.overflowY) && (r.top<b.top-1 || r.bottom>b.bottom+1))clippedBy=true;
    }
    if(clippedBy)clipped.push(element);
  }
  const name=element=>element.getAttribute('data-ui-id') || element.className;
  return {page:root.getAttribute('data-home-page'),illegalScrollCount:illegal.length,smallControlCount:small.length,clippedControlCount:clipped.length,
    imageErrorCount:Array.from(root.querySelectorAll('img')).filter(im=>im.complete&&!im.naturalWidth).length,
    imagePendingCount:Array.from(root.querySelectorAll('img')).filter(im=>!im.complete).length,
    measurementTruncated:root.querySelectorAll('*').length>3000,
    illegalScrollIds:illegal.slice(0,4).map(name).join(','),smallControlIds:small.slice(0,5).map(name).join(','),clippedControlIds:clipped.slice(0,5).map(name).join(',')};
}
/** Real pointer input only: hit-test the visible foreground before dispatch. */
function pointerAt(x,y,expected) {
  const hit = document.elementFromPoint(x,y);
  if (!hit || (expected ? hit!==expected&&!expected.contains(hit) : !(hit instanceof HTMLCanvasElement))) return {ok:false,message:'操作位置被遮挡。'};
  const options = {bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:1,isPrimary:true,pointerType:'mouse',button:0,buttons:1};
  if (typeof PointerEvent !== 'undefined') {
    hit.dispatchEvent(new PointerEvent('pointerdown',options));
    hit.dispatchEvent(new PointerEvent('pointerup',{...options,buttons:0}));
  } else {
    hit.dispatchEvent(new MouseEvent('mousedown',options));
    hit.dispatchEvent(new MouseEvent('mouseup',{...options,buttons:0}));
  }
  hit.dispatchEvent(new MouseEvent('click',{...options,buttons:0}));
  return {ok:true};
}
export function createProjectSelfTestContract() {
  return {version:'ember-1',observations:{
    'app.ready': () => {
      if (controller()?.ready) return {ready:true};
      const state=getEmberState(), actual=observeScene();
      return {ready:!!state.assets?.ready && actual.sceneId==='scene-entry' && actual.rendered && actual.primaryButtonCount===1};
    },
    'game.state': () => controller()?.view.screen || 'entry',
    'home.page': () => controller()?.view.tab || '',
    'home.departure': () => !!controller()?.ui.local.home?.departureOpen,
    'home.reading': () => !!controller()?.ui.local.home?.readingText,
    'home.layout': homeLayout,
    'game.phase': () => run()?.phase || 'entry',
    'game.towers': () => run()?.towers.length || 0,
    'game.depth': () => run()?.depth || 0,
    'game.wave': () => run()?.waveIndex || 0,
    'game.core': () => Math.floor(run()?.core.hp || 0),
    'game.enemies': () => run()?.enemies.filter(enemy => enemy.hp > 0).length || 0,
    'game.collected': () => run()?.collectors.filter(collector => collector.closed).length || 0,
    'game.result': () => controller()?.view.result?.reason || '',
    'profile.runs': () => controller()?.profile.progress.runs || 0,
    'profile.revision': () => controller()?.profile.revision || 0,
    'profile.capacity': () => controller()?.view.stats.capacity || 0,
    'explore.stage': () => controller()?.view.expedition?.stage || '',
    'explore.waves': () => controller()?.view.expedition?.completedWaves || 0,
    'scene.integration': sceneIntegration,
    'battle.surface': battleSurface,
    'battle.moving': () => battleSurface().activeEnemies > 0,
  },actions:{
    'input.slot': ({index=0}) => {
      const app = controller(), slot = run()?.slots[index];
      if (!app || !slot) return {ok:false,message:'塔位不存在。'};
      const point = app.renderer.worldToClient(slot.x,slot.y);
      return pointerAt(point.clientX,point.clientY);
    },
    'input.collector': ({index=0}) => {
      const app=controller(),site=run()?.collectors[index];
      if(!app || !site)return {ok:false,message:'采集器不存在。'};
      const point=app.renderer.worldToClient(site.x,site.y);
      return pointerAt(point.clientX,point.clientY);
    },
    'input.entry': () => {
      const portals=visibleScenePortals();
      if(portals.length===1){
        const rect=portals[0].getBoundingClientRect();
        return pointerAt(rect.left+rect.width/2,rect.top+rect.height/2,portals[0]);
      }
      if(portals.length>1)return {ok:false,message:'发现重复的可见场景入口。'};
      const runtime = window.PartyMakerSceneRuntime;
      const document = runtime?.getDocument?.();
      const node = document?.nodes?.find(item => item.gameplay?.logicKey === 'entry.start');
      const canvases = Array.from(window.document.querySelectorAll('canvas')).filter(visible);
      if (!node || canvases.length !== 1) return {ok:false,message:'场景入口尚未就绪。'};
      const rect = canvases[0].getBoundingClientRect();
      const scale = Math.min(rect.width/document.canvas.width,rect.height/document.canvas.height);
      return pointerAt(rect.left + (rect.width-document.canvas.width*scale)/2+node.transform.x*scale,
        rect.top+(rect.height-document.canvas.height*scale)/2+node.transform.y*scale);
    },
  },events:['entry.ready','app.ready','run.started','command.accepted','batch.complete','run.ended','home.entered','phase.changed','explore.started','explore.node.complete'],
  targets:{'app.root':'#app','game.start':'[data-ui-id="start-run"]','game.extract':'[data-ui-id="extract"]','game.home':'[data-ui-id="back-home"]'}};
}
let registered = false;
export function registerProjectSelfTestContract() {
  if (registered) return true;
  try {
    registered = registerPreviewSelfTestAdapter(createProjectSelfTestContract());
    if (registered) for (const name of createProjectSelfTestContract().events) window.addEventListener('ember:'+name,event => emitPreviewSelfTestEvent(name,event.detail));
    return registered;
  } catch(error) {
    console.warn('[游戏] 预览观察暂不可用'); return false;
  }
}
