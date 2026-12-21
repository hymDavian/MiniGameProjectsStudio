import { getEmberState } from './emberState.js';

const isVisible = element => {
  if (!element) return false;
  const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
  if (rect.width <= 0 || rect.height <= 0 || style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
  for (let parent=element.parentElement; parent; parent=parent.parentElement) {
    const css = getComputedStyle(parent);
    if (css.display === 'none' || css.visibility === 'hidden' || Number(css.opacity) === 0) return false;
  }
  return true;
};
export { isVisible };

// This selector was observed in the actual platform DOM (browser task
// 1c3f6ec8-42dd-472d-a375-10f5991c4d29), not inferred from Scene JSON.
export function visibleScenePortals() {
  return Array.from(document.querySelectorAll('.pm-scene-runtime__node--portal')).filter(isVisible);
}
function presentationRoot(element) {
  let node=element;
  while (node.parentElement && node.parentElement!==document.body) node=node.parentElement;
  return node;
}
function imageDrawn(root) {
  if (Array.from(root.querySelectorAll('img')).some(image=>isVisible(image)&&image.complete&&image.naturalWidth>0)) return true;
  const assets=getEmberState().assets;
  if (!assets?.ready) return false;
  return Array.from(root.querySelectorAll('div')).some(element=>{
    if (!isVisible(element)) return false;
    const background=getComputedStyle(element).backgroundImage;
    if (!background || background==='none') return false;
    return Array.from(assets.images.values()).some(image=>image.complete&&image.naturalWidth>0&&background.includes(image.src));
  });
}
function canvasDrawn(canvas) {
  if (!canvas || !canvas.width || !canvas.height) return false;
  try {
    const context=canvas.getContext('2d');
    if (!context) return false;
    const colors=new Set();let visible=0;
    for (const x of [.1,.5,.9]) for (const y of [.1,.5,.9]) {
      const p=context.getImageData(Math.floor((canvas.width-1)*x),Math.floor((canvas.height-1)*y),1,1).data;
      if(p[3]>0 && p[0]+p[1]+p[2]>15) visible++;
      colors.add(p[0]+','+p[1]+','+p[2]+','+p[3]);
    }
    return visible>0 && colors.size>1;
  } catch(error) {return false;}
}
/** Actual DOM rendering, hit testing and public document identity are distinct evidence. */
export function observeScene() {
  const runtime=window.PartyMakerSceneRuntime;
  const documentState=runtime?.getDocument?.(), runtimeState=runtime?.getState?.() || {};
  const codeRoot=document.getElementById('ember-game');
  const portals=visibleScenePortals().filter(element=>!codeRoot?.contains(element));
  const roots=new Set(portals.map(presentationRoot));
  let rendered=Array.from(roots).some(imageDrawn),portalCount=0;
  for (const portal of portals) {
    const rect=portal.getBoundingClientRect();
    const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
    if (hit && (hit===portal || portal.contains(hit))) portalCount++;
  }
  // Keep a genuine Canvas alternative for renderer revisions which use Canvas;
  // never require Canvas when the platform is actually presenting DOM sprites.
  const canvases=Array.from(document.querySelectorAll('canvas')).filter(canvas=>isVisible(canvas)&&!codeRoot?.contains(canvas));
  if (!portals.length && canvases.length) {
    for (const canvas of canvases) roots.add(presentationRoot(canvas));
    const canvas=canvases.length===1?canvases[0]:null;
    rendered=canvasDrawn(canvas);
    if (canvas && rendered && documentState?.canvas) {
      const rect=canvas.getBoundingClientRect(),doc=documentState;
      const scale=Math.min(rect.width/doc.canvas.width,rect.height/doc.canvas.height);
      for(const node of doc.nodes || []) {
        if(!node.visible || node.gameplay?.role!=='portal' || node.gameplay?.logicKey!=='entry.start') continue;
        if(doc.layers.find(layer=>layer.id===node.layerId)?.visible===false || node.appearance?.opacity===0)continue;
        const x=rect.left+(rect.width-doc.canvas.width*scale)/2+node.transform.x*scale;
        const y=rect.top+(rect.height-doc.canvas.height*scale)/2+node.transform.y*scale;
        if(document.elementFromPoint(x,y)===canvas)portalCount++;
      }
    }
  }
  const codeVisible=isVisible(codeRoot);
  // exit() hides the platform layer but retains its current document. Observe
  // that real document identity during the validated custom-renderer handoff.
  if (codeVisible) rendered=canvasDrawn(codeRoot.querySelector('canvas'));
  return {runtimeRootCount:roots.size,codeRootCount:codeVisible?1:0,
    primaryButtonCount:portalCount,rendered,sceneId:runtimeState.sceneId || documentState?.sceneId || '',
    sceneRevision:runtimeState.sceneRevision || documentState?.revision || 0,nodeCount:runtimeState.nodeCount || documentState?.nodes?.length || 0,
    viewportWidth:window.innerWidth,viewportHeight:window.innerHeight,
    orientation:window.innerWidth>=window.innerHeight?'landscape':'portrait',
    manifestOrientation:documentState?.canvas?.width>=documentState?.canvas?.height?'landscape':'portrait'};
}
