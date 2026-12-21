import { getGameLayout } from './runtime/gameLayout.js';
// Load configuration before APM, SDK wrappers and game initialization.
const paths=[
 ["src/config/game.json",new URL('./config/game.json',import.meta.url)],
 ["src/runtime/project-meta.json",new URL('./runtime/project-meta.json',import.meta.url)],
 ["src/config/layout.json",new URL('./config/layout.json',import.meta.url)]
];
window.__PM_PROJECT_CONFIGS__=Object.create(null);
window.__PM_SELF_TEST_ENABLED__=typeof __PM_SELF_TEST_ENABLED__!=='undefined' ? __PM_SELF_TEST_ENABLED__ : window.__PM_SELF_TEST_ENABLED__===true;
if(typeof __PM_BUILD_ID__!=='undefined')window.__PM_BUILD_ID__=__PM_BUILD_ID__;
Promise.all(paths.map(async function([p,url]){
 const response=await fetch(url,{cache:'no-store'});
 if(!response.ok)throw Error('CONFIG_LOAD_FAILED: '+p);
 window.__PM_PROJECT_CONFIGS__[p]=await response.json();
})).then(function(){getGameLayout();return import('./main.js');}).catch(function(error){console.error(error);});
