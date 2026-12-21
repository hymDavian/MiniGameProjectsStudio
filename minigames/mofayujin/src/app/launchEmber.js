// @ts-check
import { loadWorldAssets } from '../adapters/worldAssets.js';
import { loadCatalog } from '../config/emberCatalog.js';
import { EmberController } from './emberController.js';
import { observeScene } from './sceneObservation.js';
import { registerProjectSelfTestContract } from '../self-test/projectSelfTestContract.js';

import { launchState } from './emberState.js';
export { getEmberState } from './emberState.js';

/** Scene portal is the real entry; importing the app never bypasses it. */
export async function launchEmber() {
  const host = document.getElementById('app');
  const placeholder = host.querySelector('[data-pm-preview-placeholder]');
  if (placeholder) placeholder.remove();
  document.documentElement.removeAttribute('data-pm-preview-placeholder-visible');
  document.title = '末法余烬';
  const style = document.createElement('style');
  style.textContent = 'html,body{width:100%;height:100%;overflow:hidden;background:#211a34}#app{position:absolute;left:0;top:0;width:100%;height:100%;min-height:0;display:block}#ember-game{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden}#ember-load-error{position:fixed;left:16px;right:16px;top:20%;z-index:9000;padding:24px;background:#2b2440;color:#fff;border:2px solid #ff9a4d;border-radius:16px;text-align:center}#ember-load-error button{min-width:100px;min-height:48px;margin:16px;background:#4fe0d0;border:0;border-radius:10px;color:#1c2330;font-weight:bold}';
  document.head.appendChild(style);
  let creating;
  const activate = async () => {
    if (creating || launchState.controller) return creating;
    creating = (async () => {
      const [assets,catalog] = await preparation;
      const gameRoot = document.createElement('div');
      gameRoot.id = 'ember-game'; gameRoot.dataset.emberRoot = 'true';
      host.appendChild(gameRoot);
      const controller = new EmberController({host:gameRoot,assets,catalog,getLayout:async (pointId,seed) => {
        gameRoot.style.visibility = 'hidden';
        let sceneReleased=false;
        try {
          await assets.openBattleScene(pointId); sceneReleased=true;
          await assets.preload(assets.manifest.slots.filter(slot=>slot.id.indexOf('tower_')===0 || slot.id.indexOf('enemy_')===0 || slot.id.indexOf('core_')===0).map(slot=>slot.id));
          const layout=assets.getBattleLayout(pointId);
          gameRoot.style.visibility=''; return layout;
        } catch(error) {
          if(!sceneReleased) {
            try {await assets.runtime.exit();sceneReleased=true;}
            catch(exitError){showError(exitError);}
          }
          if(sceneReleased)gameRoot.style.visibility='';
          throw error;
        }
      }});
      launchState.controller = controller;
      await controller.start(); launchState.entered = true;
      return controller;
    })().catch(error => { creating = null; showError(error); throw error; });
    return creating;
  };
  const enter = event => {
    const detail = event.detail || {};
    if (detail.type === 'exit-game' && detail.logicKey === 'entry.start' && detail.sceneId === 'scene-entry') void activate().catch(() => {});
  };
  window.addEventListener('partymaker:scene-gameplay',enter);
  const preparation = Promise.all([loadWorldAssets(),loadCatalog()]);
  try {
    const [assets] = await preparation; launchState.assets = assets;
    let frames=0;
    const refreshEntry=()=>{
      if(launchState.controller)return;
      const observation=observeScene();
      const previous=launchState.ready;
      launchState.ready=assets.ready && observation.sceneId==='scene-entry' && observation.rendered && observation.primaryButtonCount===1;
      host.setAttribute('data-ember-entry-ready',String(launchState.ready));
      if(launchState.ready && !previous)window.dispatchEvent(new CustomEvent('ember:entry.ready',{detail:{sceneId:observation.sceneId}}));
      if(!launchState.ready && ++frames<120)requestAnimationFrame(refreshEntry);
    };
    requestAnimationFrame(refreshEntry);
    window.addEventListener('resize',refreshEntry);
    window.addEventListener('partymaker:scene-enter',refreshEntry);
    window.addEventListener('pagehide',()=>{
      window.removeEventListener('resize',refreshEntry);
      window.removeEventListener('partymaker:scene-enter',refreshEntry);
    },{once:true});
    if (window.__PM_SELF_TEST_ENABLED__) registerProjectSelfTestContract();
    // Already-exited portal can only result from the real runtime input event.
    return launchState;
  } catch(error) { showError(error); return launchState; }
  function showError(error) {
    const chain=[];for(let cause=error;cause && chain.length<5;cause=cause.cause)chain.push(cause);
    const known=[['场景文档与实时修订不一致','SCENE_IDENTITY'],['场景运行时尚未就绪','SCENE_UNAVAILABLE'],['资源槽位缺少标识或重复','MANIFEST_DUPLICATE'],['未登记的资源标识','ASSET_UNREGISTERED'],['场景图片未登记到资源槽位','SCENE_ASSET_UNREGISTERED'],['图片加载失败','IMAGE_LOAD'],['图片解码失败','IMAGE_DECODE'],['图片加载超时','IMAGE_TIMEOUT']];
    const match=known.find(([message])=>chain.some(cause=>String(cause.message || '').includes(message)));
    const code=match ? match[1] : chain.some(cause=>cause.name==='TypeError') ? 'INIT_TYPE_ERROR' : chain.some(cause=>cause.name==='CatalogValidationError') ? 'CATALOG_INVALID' : 'INITIALIZATION_FAILED';
    console.error('[游戏] 初始化未完成 · '+code); launchState.ready = false; launchState.error = '游戏资源尚未准备完成';
    let box = document.getElementById('ember-load-error');
    if (!box) {
      box = document.createElement('section'); box.id = 'ember-load-error';
      box.dataset.failureCode=code;
      const title = document.createElement('h2'); title.textContent = '余烬尚未点燃';
      const text = document.createElement('p'); text.textContent = '资源加载未完成，请检查网络后重试。已有存档不会被清空。';
      const retry = document.createElement('button'); retry.textContent = '重新加载'; retry.addEventListener('click',() => window.location.reload());
      box.append(title,text,retry); document.body.appendChild(box);
    }
  }
}
