// Load configuration before APM, SDK wrappers and game initialization.
// 配置容器兜底必须最先导入：其它模块可能在主体执行前读取项目配置。
import "./runtime/config-bootstrap.js";
import { getSelfTestRuntime } from "./runtime/selfTestRuntime.js";
import { registerProjectSelfTestContract } from "./self-test/projectSelfTestContract.js";
const paths=[
 ["src/config/game.json",new URL('./config/game.json',import.meta.url)],
 ["src/runtime/project-meta.json",new URL('./runtime/project-meta.json',import.meta.url)]
];
window.__PM_PROJECT_CONFIGS__=window.__PM_PROJECT_CONFIGS__||Object.create(null);
window.__PM_SELF_TEST_ENABLED__=typeof __PM_SELF_TEST_ENABLED__!=='undefined' ? __PM_SELF_TEST_ENABLED__ : window.__PM_SELF_TEST_ENABLED__===true;
if(typeof __PM_BUILD_ID__!=='undefined')window.__PM_BUILD_ID__=__PM_BUILD_ID__;
// 能力清单必须在异步配置加载前注册；动作/fixture 内部等待运行时 Promise。
if(window.__PM_SELF_TEST_ENABLED__){
 try{ registerProjectSelfTestContract(getSelfTestRuntime()); }
 catch(error){ console.warn('[PM-SelfTest] early registration skipped', error); }
}
Promise.all(paths.map(async function([p,url]){
 const response=await fetch(url,{cache:'no-store'});
 if(!response.ok)throw Error('CONFIG_LOAD_FAILED: '+p);
 window.__PM_PROJECT_CONFIGS__[p]=await response.json();
})).then(function(){return import('./main.js');}).catch(function(error){console.error(error);});
