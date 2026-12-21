import { h, p, button, image, number, materialIcon, meter } from './emberParts.js';
import { homeState, homeButton, inventory } from './emberHomeData.js';
import { departureView } from './emberDeparture.js';
import { facilitiesView, researchView } from './emberFacilities.js';
import { heroesView, codexView, shopView } from './emberCollections.js';

const TITLES={hub:'地下营地',prepare:'远行地图',home:'地下经营',research:'符文研究',heroes:'英雄历练',codex:'魔潮图鉴',shop:'补给商店'};
const ENTRIES=[
 {id:'home',name:'地下经营',sub:'让营地生长',icon:'home_module_workshop',shape:'forge'},
 {id:'research',name:'符文研究',sub:'解开下一页',icon:'home_module_library',shape:'book'},
 {id:'heroes',name:'英雄历练',sub:'与你并肩',icon:'hero_mage_avatar',shape:'crest'},
 {id:'codex',name:'魔潮图鉴',sub:'收藏每次发现',icon:'node_event',shape:'scroll'},
 {id:'shop',name:'补给商店',sub:'旅途的保障',icon:'home_module_warehouse',shape:'pouch'},
 {id:'prepare',name:'踏入余烬',sub:'选择目的地',icon:'node_shortcut',shape:'portal'}
];
/** One full-bleed illustration with independent destinations; never a table of tabs. */
export function menu(ui,view){
 const state=homeState(ui),tab=TITLES[view.tab]?view.tab:'hub';
 const body=tab==='prepare'?departureView(ui,view):tab==='home'?facilitiesView(ui,view):tab==='research'?researchView(ui,view):tab==='heroes'?heroesView(ui,view):tab==='codex'?codexView(ui,view):tab==='shop'?shopView(ui,view):hub(ui,view);
 return h('section','menu',{class:'em-screen em-home-screen '+(tab==='hub'?'is-hub':'is-subpage'),'data-ui-id':'ember-menu','data-home-page':tab},[
  h('header','home-header',{class:'em-home-header'},[
   tab==='hub'?h('h1','wordmark',{class:'em-home-wordmark','data-ui-id':'home-wordmark'},[image(ui,'home_wordmark_ember','末法余烬','em-wordmark-art')]):h('div','breadcrumb',{class:'em-home-breadcrumb'},[
    button('home-back','‹ 营地','tab',{tab:'hub'},{class:'em-home-back'}),h('h1','page-title',{},[TITLES[tab]])]),
   h('div','wallet',{class:'em-home-wallet','aria-label':'营地资源'},['metal','wood','herb','crystal'].map(id=>h('span',id,{class:'em-home-currency','aria-label':({metal:'金属',wood:'木材',herb:'草药',crystal:'魔晶'}[id])+' '+number(inventory(view)[id] || 0)},[
    image(ui,materialIcon(id),'','em-tiny-icon'),h('span','amount',{'data-ui-id':'wallet-'+id},[number(inventory(view)[id] || 0)])]))),
   button('settings-open',[image(ui,'ui_icon_settings','','em-tiny-icon')],null,{}, {local:'settings',class:'em-home-settings',ariaLabel:'设置'})
  ]),
  h('main','home-body-'+tab,{class:'em-home-body','data-ui-id':tab+'-content'},[body]),
  state.readingText ? reading(ui,state) : null
 ]);
}
function hub(ui,view){
 const firstReturn = view.profile?.progress?.runs === 1;
 const firstRun = !view.profile?.progress?.runs;
 return h('div','hub',{class:'em-home-hub','data-ui-id':'home-hub','aria-label':'营地功能图案'},[
  firstReturn ? p('camp-tutorial', '首趟已归来：先到「地下经营」或「符文研究」升级戒指容量与塔基础，再出发。', 'em-home-tutorial-line') : null,
  firstRun ? p('camp-first-run', '第一步：点中央「踏入余烬」传送门 → 防线已自动布好 → 开始防守并采到三成 → 撤离回塔。', 'em-home-tutorial-line') : null,
  ...ENTRIES.map(entry=>{
   const isPortal = entry.id === 'prepare';
   const node=button(entry.id==='home'?'home-tab':entry.id+'-tab',[
    h('span','aura',{class:'em-entry-aura','aria-hidden':'true'},[]),
    image(ui,entry.icon,'','em-entry-art'),h('span','name',{class:'em-entry-name'},[entry.name]),h('span','subtitle',{class:'em-entry-sub'},[entry.sub])
   ],'tab',{tab:entry.id},{class:'em-hub-entry em-entry-'+entry.shape+(firstRun && isPortal ? ' is-first-step' : ''),ariaLabel:entry.name});
   node.attrs['data-hub-system']=entry.id;return node;
  }),
  dailyGoalsView(ui,view),
  p('camp-goal',view.profile?.progress?.runs ? '余烬归来，新的远行从这里开始' : '准备好了，就从传送门出发','em-home-camp-line')
 ]);
}
function dailyGoalsView(ui,view){
 const goals=Array.isArray(view.dailyGoals)?view.dailyGoals:[];
 if(!goals.length)return null;
 return h('div','daily-goals',{class:'em-daily-goals','aria-label':'每日目标'},[
  h('span','daily-goals-title',{class:'em-daily-goals-title'},['每日目标']),
  ...goals.map(g=>h('div','goal-'+g.id,{class:'em-daily-goal'},[
   h('div','goal-head',{class:'em-daily-goal-head'},[p('goal-name',g.name,'em-note'),p('goal-reward','碎片×'+number(g.reward),'em-emphasis')]),
   meter('goal-meter-'+g.id,g.name,g.progress,g.target),
   button('goal-claim-'+g.id,g.claimed?'已领取':(g.done?'领取':'继续推进'),'home',{type:'claimGoal',id:g.id},{primary:g.done&&!g.claimed,disabled:g.claimed||!g.done,class:'em-home-mini'})
  ]))
 ]);
}
function reading(ui,state){
 return h('section','home-reading',{class:'em-home-reading',role:'dialog','aria-modal':'true','aria-label':state.readingTitle || '详细说明'},[
  h('div','reading-card',{class:'em-home-reading-card'},[
   h('header','head',{class:'em-home-reading-head'},[h('h2','title',{},[state.readingTitle || '详细说明']),homeButton('home-reading-close','×',{readingText:'',readingTitle:''},{ariaLabel:'关闭说明'})]),
   h('div','prose',{class:'em-home-prose','data-scroll-kind':'narrative'},[p('text',state.readingText)])
  ])
 ]);
}
